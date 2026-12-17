import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createApartmentDiorama,
  type ApartmentScene,
  type InteractiveInteriorDoor,
} from './apartment';
import { SoundEngine } from './audio';
import {
  ACTIVE_SKILL_ORDER,
  ACTIVE_SKILL_SPECS,
  ALL_VALUABLE_KINDS,
  BAG_VOLUME_CAPACITY,
  CATEGORY_META,
  CLEANING_TOOL_ORDER,
  CLEANING_TOOLS,
  DEFAULT_SKILLS,
  evaluateCleaningMatch,
  getCarryCapacity,
  getColorSenseActiveTier,
  getInteractReach,
  getMagnetMaxPullCount,
  getMagnetPullRadius,
  getMagnetPullSpeed,
  getMoveSpeed,
  hasAnyUnlockableSkill,
  loadSave,
  persistSave,
  resolveEffectiveCategory,
  SKILL_DEFINITIONS,
  STAGES,
  STAIN_DEFINITIONS,
  TRASH_DEFINITIONS,
  VALUABLE_DEFINITIONS,
} from './stages';
import {
  createDoorNoticeTexture,
  createTextureLibrary,
  type TextureLibrary,
} from './textures';
import {
  createTrashModelFactory,
  type CleaningToolRig,
  type CockroachRig,
  type GokijetRig,
  type SortingStationRig,
  type TrashModelFactory,
  type TrashPrototype,
} from './trashModels';
import type {
  ActiveSkillId,
  ActiveSkillRuntimeHud,
  ChemicalResidue,
  CleaningToolId,
  FeedbackToast,
  GameHudState,
  GamePhase,
  HeldItemHud,
  HoldThoughtHud,
  LookTargetHud,
  PersistentSave,
  SkillId,
  SkillLevels,
  SortPopupHud,
  StageConfig,
  StainDefinition,
  StainPlacementSpec,
  TrashCategory,
  TrashDefinition,
  TrashKind,
  ValuableDefinition,
  ValuableKind,
  ValuableStatusHud,
  WeatherMode,
} from './types';

type ItemState =
  | 'inside_bag'
  | 'pile'
  | 'holding'
  | 'in_hand'
  | 'thrown'
  | 'flying_in'
  | 'bouncing_back'
  | 'magnet_pulling'
  | 'sorted';

interface StuffedBagInstance {
  id: number;
  mesh: THREE.Group;
  hitMeshes: THREE.Object3D[];
  pos: THREE.Vector3;
  baseRotY: number;
  radius: number;
  height: number;
  tightness: 'loose' | 'tight';
  openDurationSec: number;
  opened: boolean;
  containedItems: TrashInstance[];
}

type ValuableState =
  | 'world'
  | 'holding'
  | 'in_hand'
  | 'thrown'
  | 'flying_to_box'
  | 'flying_to_bin'
  | 'recovered'
  | 'trashed';

interface ValuableInstance {
  id: number;
  def: ValuableDefinition;
  mesh: THREE.Group;
  hitMeshes: THREE.Object3D[];
  state: ValuableState;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  baseRotY: number;
  flyStart: THREE.Vector3;
  flyEnd: THREE.Vector3;
  flyProgress: number;
  flyDuration: number;
}

type CarriedEntry =
  | { entryType: 'trash'; item: TrashInstance }
  | { entryType: 'valuable'; item: ValuableInstance };

interface ActiveSkillTimer {
  activeRem: number;
  cooldownRem: number;
}

interface TrashInstancedBatch {
  proto: TrashPrototype;
  meshes: THREE.InstancedMesh[];
}

interface TrashInstance {
  id: number;
  def: TrashDefinition;
  effectiveCategory: TrashCategory;
  variantSeed: number;
  protoKey: string;
  instanceIndex: number;
  ringIndex: number;
  baseScale: number;
  minYOffset: number;
  /** Temporary scene-graph mesh ONLY while held in hands or flying through the air */
  handGroup: THREE.Group | null;
  state: ItemState;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  baseRotY: number;
  tiltX: number;
  tiltZ: number;
  // Exact geometry-measured bounds (world-space AABB in resting orientation)
  halfW: number;
  halfD: number;
  exactHeight: number;
  centerOffsetX: number;
  centerOffsetZ: number;
  supportY: number;
  // Spatial hash grid bookkeeping (zero-GC)
  gridMinX: number;
  gridMaxX: number;
  gridMinZ: number;
  gridMaxZ: number;
  inGrid: boolean;
  lastQueryStamp: number;
  flyStart: THREE.Vector3;
  flyEnd: THREE.Vector3;
  flyProgress: number;
  flyDuration: number;
  flyTargetBin: TrashCategory | null;
  flyCreditBin: TrashCategory | null;
  flyIsCorrect: boolean;
  scaleCurrent: number;
}

interface SealedBagFlight {
  mesh: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface SprayMistParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface RoachInstance {
  id: number;
  rig: CockroachRig;
  state: 'alive' | 'dying' | 'dead';
  aiMode: 'hiding' | 'darting' | 'fleeing';
  pos: THREE.Vector3;
  yaw: number;
  targetX: number;
  targetZ: number;
  speed: number;
  hideTimer: number;
  moveTimer: number;
  legPhase: number;
  hp: number;
  deathTimer: number;
  startleCooldown: number;
}

interface StainInstance {
  id: number;
  spec: StainPlacementSpec;
  def: StainDefinition;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  senseMesh: THREE.Mesh;
  senseMat: THREE.MeshBasicMaterial;
  pos: THREE.Vector3;
  normal: THREE.Vector3;
  baseRadius: number;
  spreadScale: number;
  cleanProgress: number;
  cleaned: boolean;
  residue: ChemicalResidue;
  rustReactLevel: number;
}

interface SparkleFlash {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const EYE_HEIGHT = 1.56;
const PLAYER_RADIUS = 0.24;

// First-person hand slot offsets in camera local space (Left Hand, Right Hand, + extra carry slots)
const HAND_SLOT_OFFSETS: Array<[number, number, number]> = [
  [-0.3, -0.26, -0.54], // Slot 0: Left Hand
  [0.3, -0.26, -0.54],  // Slot 1: Right Hand
  [0.0, -0.32, -0.62],  // Slot 2: Center Cradled (Lv1)
  [-0.22, -0.1, -0.66], // Slot 3: Stacked Left (Lv2)
  [0.22, -0.1, -0.66],  // Slot 4: Stacked Right (Lv3)
];

export class CleaningGameEngine {
  private container: HTMLElement;
  private onStateChange: (state: GameHudState) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private loopStartMs = 0;
  private lastFrameMs = 0;

  private textures!: TextureLibrary;
  private apartment!: ApartmentScene;
  private factory!: TrashModelFactory;
  private sound = new SoundEngine();

  private keyLight!: THREE.DirectionalLight;
  private windowSpillLight!: THREE.PointLight;
  private doorSpillLight!: THREE.PointLight;
  private doorSpillMaxIntensity = 0.45;
  private corridorLight!: THREE.PointLight;
  private hemiLight!: THREE.HemisphereLight;
  private headlampSpot!: THREE.SpotLight;
  private headlampFill!: THREE.PointLight;
  private headlampTarget = new THREE.Object3D();
  private headlampOn = false;

  // Outdoor 3D rain streaks for rain / heavy_rain stages
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private rainMat!: THREE.LineBasicMaterial;
  private readonly rainDropCount = 420;

  // First-person camera hands rig
  private handsRoot = new THREE.Group();
  private leftHandMesh!: THREE.Group;
  private rightHandMesh!: THREE.Group;
  private handColorRings: THREE.Mesh[] = [];

  // Dynamic outdoor stations per stage
  private stations = new Map<TrashCategory, SortingStationRig>();
  private stationPositions = new Map<TrashCategory, THREE.Vector3>();
  private binProxies: THREE.Object3D[] = [];
  private binFillVolume = new Map<TrashCategory, number>();
  private binSealedCount = new Map<TrashCategory, number>();
  private totalBagsSealed = 0;

  // GPU-Instanced Trash, Stuffed Bags, Room-Owner Lost Valuables, 2D Spatial Grid, Gokijet, Cockroaches
  private trashItems: TrashInstance[] = [];
  private trashBatches = new Map<string, TrashInstancedBatch>();
  private ringBatches = new Map<TrashCategory, THREE.InstancedMesh>();
  private activeTrashItems = new Set<TrashInstance>();
  private spatialGrid = new Map<number, TrashInstance[]>();
  private spatialQueryStamp = 0;
  private actualTotalItems = STAGES[0].totalItems;

  private stuffedBags: StuffedBagInstance[] = [];
  private stuffedBagHitMeshes: THREE.Object3D[] = [];
  private openingBag: StuffedBagInstance | null = null;
  private bagOpenProgress = 0;
  private bagRustleAcc = 0;

  private valuables: ValuableInstance[] = [];
  private valuableHitMeshes: THREE.Object3D[] = [];
  private gameOverReasonJa: string | null = null;
  private gameOverItemNameJa: string | null = null;

  private gokijet!: GokijetRig;
  private gokijetMeshes: THREE.Object3D[] = [];
  private gokijetPos = new THREE.Vector3(-1.12, 0.34, 3.28);
  private roaches: RoachInstance[] = [];
  private roachMeshes: THREE.Object3D[] = [];
  private roachesDefeated = 0;
  private sealedBags: THREE.Group[] = [];
  private sealedBagFlights: SealedBagFlight[] = [];
  private particles: BurstParticle[] = [];
  private sprayParticles: SprayMistParticle[] = [];
  private hoverHalo!: THREE.Mesh;

  // First-person player state (with vertical jump/climb kinematics & closed-door start)
  private playerPos = new THREE.Vector3(-0.12, EYE_HEIGHT, 3.72);
  private playerFeetY = 0;
  private playerVelY = 0;
  private isGrounded = true;
  private yaw = 0; // 0 = looking along -Z toward the apartment door
  private pitch = 0.0;
  private walkBobPhase = 0;
  private isPointerLocked = false;
  private isDragLooking = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private dragLookMoved = 0;
  private uiModalOpen = false;

  // Interactive Entrance Door (starts CLOSED!)
  private doorOpen = false;
  private doorOpenProgress = 0;
  private doorRevealedOnce = false;
  private lookedDoor = false;
  private lookedInteriorDoor: InteractiveInteriorDoor | null = null;

  // Active LMB-Hold + RMB-Stack + Spray + Keepsake state
  private holdingTrash: TrashInstance | null = null;
  private holdingValuable: ValuableInstance | null = null;
  private holdingGokijet = false;
  private isSpraying = false;
  private sprayEmitAcc = 0;
  private spraySoundAcc = 0;
  private heldItems: CarriedEntry[] = [];
  private activeHandIndex = 0;
  private lastStackedCategory: TrashCategory | null = null;
  private magnetTargetCategory: TrashCategory | null = null;
  private magnetScanAcc = 0;

  private lookedTrash: TrashInstance | null = null;
  private lookedStuffedBag: StuffedBagInstance | null = null;
  private lookedValuable: ValuableInstance | null = null;
  private lookedKeepsakeBox = false;
  private lookedBin: TrashCategory | null = null;
  private lookedGokijet = false;
  private lookedRoach: RoachInstance | null = null;
  private lookedToolkit = false;
  private lookedCleaningDock = false;
  private lookedStain: StainInstance | null = null;
  private lookedStainBlocked = false;
  private lastRaycastMs = 0;
  private lastHudEmitMs = 0;

  // Interior Stain Cleaning System (Independent Cleaning Mode + 5 Chemical Tools)
  private cleaningMode = false;
  private activeCleaningTool: CleaningToolId = 'neutral_mop';
  private isCleaningAction = false;
  private cleaningToolkitGroup!: THREE.Group;
  private cleaningToolkitMeshes: THREE.Object3D[] = [];
  private cleaningToolRigs!: Record<CleaningToolId, CleaningToolRig>;
  private stainPlaneGeo!: THREE.PlaneGeometry;
  private stainSenseRingGeo!: THREE.RingGeometry;
  private stains: StainInstance[] = [];
  private stainHitMeshes: THREE.Object3D[] = [];
  private sparkleFlashes: SparkleFlash[] = [];
  private toolSwapAnim = 0;
  private cleanSoundAcc = 0;
  private cleanParticleAcc = 0;
  private cleanHintCooldown = 0;
  private stainsCleanedSinceSp = 0;
  private stainsAllClearBonusAwarded = false;
  private readonly _stainColorWhite = new THREE.Color(0xffffff);
  private readonly _stainColorPurple = new THREE.Color(0xa855f7);
  private readonly _unitZ = new THREE.Vector3(0, 0, 1);

  // Persistent progression & active skill runtime timers
  private saveData: PersistentSave;
  private skillPoints = 0;
  private skills: SkillLevels;
  private skillTimers: Record<ActiveSkillId, ActiveSkillTimer> = {
    colorSense: { activeRem: 0, cooldownRem: 0 },
    magnet: { activeRem: 0, cooldownRem: 0 },
    autoSort: { activeRem: 0, cooldownRem: 0 },
  };

  // Stage run state
  private phase: GamePhase = 'title';
  private stage: StageConfig = STAGES[0];
  private clearedItems = 0;
  private combo = 0;
  private maxCombo = 0;
  private correctCount = 0;
  private mistakeCount = 0;
  private elapsedSec = 0;
  private feedbackCounter = 0;
  private feedback: FeedbackToast | null = null;
  private feedbackTimer = 0;
  private sortPopupCounter = 0;
  private sortPopup: SortPopupHud | null = null;
  private sortPopupTimer = 0;
  private holdIdleSec = 0;
  private holdThought: HoldThoughtHud | null = null;

  // Zero-GC scratch helpers
  private raycaster = new THREE.Raycaster();
  private centerNdc = new THREE.Vector2(0, 0);
  private _vecA = new THREE.Vector3();
  private _vecB = new THREE.Vector3();
  private _vecC = new THREE.Vector3();
  private _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private _quat = new THREE.Quaternion();
  private _scaleVec = new THREE.Vector3();
  private _matItem = new THREE.Matrix4();
  private _matPart = new THREE.Matrix4();
  private _matZero = new THREE.Matrix4().makeScale(0, 0, 0);
  private _matRing = new THREE.Matrix4();
  private _ringQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  private _rayBox = new THREE.Box3();
  private _rayHitPt = new THREE.Vector3();

  private keysPressed = new Set<string>();
  private frameId = 0;
  private disposed = false;
  private webglError: string | null = null;

  constructor(container: HTMLElement, onStateChange: (state: GameHudState) => void) {
    this.container = container;
    this.onStateChange = onStateChange;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.saveData = loadSave();
    this.skillPoints = this.saveData.skillPoints;
    this.skills = { ...this.saveData.skills };

    try {
      this.initThree();
      this.initSceneObjects();
      this.bindEvents();
      this.loadStage(STAGES[0].id, 'title');
      this.startLoop();
    } catch (err) {
      this.webglError =
        err instanceof Error ? err.message : 'WebGLの初期化に失敗しました。';
      this.emitHud();
    }
  }

  private initThree() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ecbf0);
    this.scene.fog = new THREE.FogExp2(0x161412, 0.022);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.24;
    pmrem.dispose();

    // First-person camera with attached gloved cleaner hands & Shift-toggleable headlamp
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.06, 48);
    this.scene.add(this.camera);

    // Camera-mounted LED Headlamp (toggled with Shift)
    this.headlampSpot = new THREE.SpotLight(0xfff8e7, 0, 14.5, Math.PI / 4.8, 0.54, 1.25);
    this.headlampSpot.position.set(0, 0.08, -0.04);
    this.headlampTarget.position.set(0, -0.06, -5.0);
    this.camera.add(this.headlampTarget);
    this.headlampSpot.target = this.headlampTarget;
    this.camera.add(this.headlampSpot);

    this.headlampFill = new THREE.PointLight(0xfff3d4, 0, 3.8, 1.6);
    this.headlampFill.position.set(0, 0.02, -0.25);
    this.camera.add(this.headlampFill);

    // Room ceiling light is OFF! Only dim natural daylight + window & doorway spills + headlamp
    this.hemiLight = new THREE.HemisphereLight(0xaac4e0, 0x221d17, 0.24);
    this.scene.add(this.hemiLight);

    // Natural sunlight slanting through the back balcony window
    this.keyLight = new THREE.DirectionalLight(0xffebc8, 1.35);
    this.keyLight.position.set(1.5, 4.6, -5.6);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 20;
    const d = 6.8;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    // Soft daylight spill directly from the balcony window (-Z)
    this.windowSpillLight = new THREE.PointLight(0xd9ecff, 1.15, 4.4, 1.75);
    this.windowSpillLight.position.set(0.05, 1.48, -2.32);
    this.scene.add(this.windowSpillLight);

    // Soft exterior daylight spilling through the open entrance doorway (+Z)
    this.doorSpillLight = new THREE.PointLight(0xdceaff, 1.05, 3.8, 1.75);
    this.doorSpillLight.position.set(-0.1, 1.78, 2.98);
    this.scene.add(this.doorSpillLight);

    // Bright exterior shared corridor daylight so outside sorting bins & Gokijet are clearly visible
    this.corridorLight = new THREE.PointLight(0xeef6ff, 2.1, 11, 1.35);
    this.corridorLight.position.set(0, 2.55, 4.55);
    this.scene.add(this.corridorLight);
  }

  private initSceneObjects() {
    this.textures = createTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.apartment = createApartmentDiorama(this.textures, STAGES[0].layoutId);
    this.scene.add(this.apartment.group);

    this.factory = createTrashModelFactory(this.textures);

    // Outdoor Gokijet spray can (starts on cleaner's crate outside entrance)
    this.gokijet = this.factory.createGokijetMesh();
    this.gokijet.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.userData.isGokijet = true;
        this.gokijetMeshes.push(obj);
      }
    });
    this.scene.add(this.gokijet.group);

    // Outdoor Cleaning Toolkit Caddy (beside Gokijet crate at corridor dock)
    this.cleaningToolkitGroup = this.factory.createCleaningToolkitMesh();
    this.cleaningToolkitGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.userData.isCleaningToolkit = true;
        this.cleaningToolkitMeshes.push(obj);
      }
    });
    this.scene.add(this.cleaningToolkitGroup);

    // Shared geometries for interactive wall/floor stains & Color Sense indicators
    this.stainPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.stainSenseRingGeo = new THREE.RingGeometry(0.45, 0.54, 28);

    // Attach first-person gloved cleaner hands to camera
    this.leftHandMesh = this.factory.createGlovedHand('left');
    this.leftHandMesh.position.set(-0.34, -0.32, -0.44);
    this.leftHandMesh.rotation.set(0.24, 0.2, -0.14);
    this.handsRoot.add(this.leftHandMesh);

    this.rightHandMesh = this.factory.createGlovedHand('right');
    this.rightHandMesh.position.set(0.34, -0.32, -0.44);
    this.rightHandMesh.rotation.set(0.24, -0.2, 0.14);
    this.handsRoot.add(this.rightHandMesh);

    // Pre-build 5 first-person handheld Cleaning Tools attached to handsRoot
    const toolRigMap = {} as Record<CleaningToolId, CleaningToolRig>;
    for (const toolId of CLEANING_TOOL_ORDER) {
      const rig = this.factory.createCleaningToolMesh(toolId);
      rig.group.visible = false;
      rig.group.position.set(0.24, -0.3, -0.44);
      this.handsRoot.add(rig.group);
      toolRigMap[toolId] = rig;
    }
    this.cleaningToolRigs = toolRigMap;

    // Pre-allocated additive sparkle burst flash planes for 100% stain completion
    for (let i = 0; i < 8; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        map: this.textures.sparkleBurst,
        color: 0xfffbeb,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const sMesh = new THREE.Mesh(this.stainPlaneGeo, sMat);
      sMesh.visible = false;
      sMesh.renderOrder = 7;
      this.scene.add(sMesh);
      this.sparkleFlashes.push({
        mesh: sMesh,
        mat: sMat,
        life: 0,
        maxLife: 0.65,
        baseScale: 1,
        active: false,
      });
    }

    this.camera.add(this.handsRoot);

    // Pre-allocated camera-space category rings for Color Sense on held & stacked items
    const handRingGeo = this.factory.getCategoryRingGeometry();
    for (let i = 0; i < 6; i++) {
      const hrMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
      });
      const hrMesh = new THREE.Mesh(handRingGeo, hrMat);
      hrMesh.visible = false;
      hrMesh.renderOrder = 6;
      this.handsRoot.add(hrMesh);
      this.handColorRings.push(hrMesh);
    }

    // Target highlight halo
    const haloGeo = new THREE.RingGeometry(0.15, 0.21, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hoverHalo = new THREE.Mesh(haloGeo, haloMat);
    this.hoverHalo.rotation.x = -Math.PI / 2;
    this.hoverHalo.visible = false;
    this.hoverHalo.renderOrder = 3;
    this.scene.add(this.hoverHalo);

    // Pre-allocated burst particle pool
    const pGeo = new THREE.OctahedronGeometry(0.042, 0);
    for (let i = 0; i < 42; i++) {
      const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        active: false,
      });
    }

    // Pre-allocated pressurized Gokijet aerosol mist puff pool
    const mistGeo = new THREE.SphereGeometry(0.036, 8, 6);
    for (let i = 0; i < 38; i++) {
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0xe0f7ff,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(mistGeo, mistMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sprayParticles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.34,
        active: false,
      });
    }

    // Outdoor 3D rain streak system (balcony window + exterior corridor)
    this.initRainSystem();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initRainSystem() {
    this.rainPositions = new Float32Array(this.rainDropCount * 6);
    for (let i = 0; i < this.rainDropCount; i++) {
      this.resetRainDrop(i, true);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xaec6dc,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  private resetRainDrop(index: number, randomY: boolean) {
    const isBack = index < this.rainDropCount * 0.45;
    const x = isBack ? -4.2 + Math.random() * 8.4 : -5.6 + Math.random() * 11.2;
    const z = isBack ? -4.8 + Math.random() * 1.75 : 6.32 + Math.random() * 2.15;
    const y = randomY ? Math.random() * 4.8 : 4.2 + Math.random() * 1.4;
    const streakLen = 0.28 + Math.random() * 0.16;
    const slantX = 0.04;
    const base = index * 6;
    this.rainPositions[base] = x;
    this.rainPositions[base + 1] = y;
    this.rainPositions[base + 2] = z;
    this.rainPositions[base + 3] = x + slantX;
    this.rainPositions[base + 4] = y - streakLen;
    this.rainPositions[base + 5] = z;
  }

  private applyWeatherLighting(weather: WeatherMode) {
    if (weather === 'heavy_rain') {
      this.scene.background = new THREE.Color(0x131922);
      this.scene.fog = new THREE.FogExp2(0x090c11, 0.068);
      this.scene.environmentIntensity = 0.025;
      this.hemiLight.color.setHex(0x4c5d75);
      this.hemiLight.groundColor.setHex(0x0c0b0a);
      this.hemiLight.intensity = 0.035;
      this.keyLight.color.setHex(0x6d829e);
      this.keyLight.intensity = 0.045;
      this.windowSpillLight.color.setHex(0x526b88);
      this.windowSpillLight.intensity = 0.09;
      this.doorSpillLight.color.setHex(0x5d7694);
      this.doorSpillMaxIntensity = 0.15;
      this.corridorLight.color.setHex(0x88a2bd);
      this.corridorLight.intensity = 0.45;
      this.rainLines.visible = true;
      this.rainMat.opacity = 0.52;
    } else if (weather === 'rain') {
      this.scene.background = new THREE.Color(0x212a36);
      this.scene.fog = new THREE.FogExp2(0x0d1117, 0.056);
      this.scene.environmentIntensity = 0.04;
      this.hemiLight.color.setHex(0x647892);
      this.hemiLight.groundColor.setHex(0x11100e);
      this.hemiLight.intensity = 0.05;
      this.keyLight.color.setHex(0x889cb8);
      this.keyLight.intensity = 0.09;
      this.windowSpillLight.color.setHex(0x6e89a8);
      this.windowSpillLight.intensity = 0.14;
      this.doorSpillLight.color.setHex(0x7590ad);
      this.doorSpillMaxIntensity = 0.22;
      this.corridorLight.color.setHex(0x9fb8d1);
      this.corridorLight.intensity = 0.58;
      this.rainLines.visible = true;
      this.rainMat.opacity = 0.36;
    } else if (weather === 'overcast') {
      this.scene.background = new THREE.Color(0x3a4350);
      this.scene.fog = new THREE.FogExp2(0x12151a, 0.044);
      this.scene.environmentIntensity = 0.065;
      this.hemiLight.color.setHex(0x7d8ea6);
      this.hemiLight.groundColor.setHex(0x171512);
      this.hemiLight.intensity = 0.075;
      this.keyLight.color.setHex(0xa8b6c7);
      this.keyLight.intensity = 0.18;
      this.windowSpillLight.color.setHex(0x90a8c2);
      this.windowSpillLight.intensity = 0.24;
      this.doorSpillLight.color.setHex(0x96adc4);
      this.doorSpillMaxIntensity = 0.3;
      this.corridorLight.color.setHex(0xbcd0e3);
      this.corridorLight.intensity = 0.78;
      this.rainLines.visible = false;
    } else {
      // dim_day (Stage 1): still noticeably dim interior so headlamp is useful in corners
      this.scene.background = new THREE.Color(0x738599);
      this.scene.fog = new THREE.FogExp2(0x15171a, 0.032);
      this.scene.environmentIntensity = 0.12;
      this.hemiLight.color.setHex(0x9ab0c7);
      this.hemiLight.groundColor.setHex(0x1c1814);
      this.hemiLight.intensity = 0.13;
      this.keyLight.color.setHex(0xe3d8c5);
      this.keyLight.intensity = 0.48;
      this.windowSpillLight.color.setHex(0xb8cde0);
      this.windowSpillLight.intensity = 0.5;
      this.doorSpillLight.color.setHex(0xc2d4e6);
      this.doorSpillMaxIntensity = 0.46;
      this.corridorLight.color.setHex(0xd4e2f0);
      this.corridorLight.intensity = 1.12;
      this.rainLines.visible = false;
    }
    this.apartment.setWeatherVisuals(weather);
  }

  private clearTrashBatches() {
    for (const item of this.trashItems) {
      if (item.handGroup && item.handGroup.parent) {
        item.handGroup.parent.remove(item.handGroup);
      }
      item.handGroup = null;
    }
    for (const batch of this.trashBatches.values()) {
      for (const m of batch.meshes) {
        this.scene.remove(m);
        m.dispose();
      }
    }
    this.trashBatches.clear();
    for (const rm of this.ringBatches.values()) {
      this.scene.remove(rm);
      rm.dispose();
    }
    this.ringBatches.clear();
    this.trashItems = [];
    this.activeTrashItems.clear();
    this.spatialGrid.clear();
  }

  // === Public API for React HUD ===
  public loadStage(stageId: string, nextPhase: GamePhase = 'playing') {
    const found = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    this.stage = found;
    this.phase = nextPhase;

    // Rebuild apartment layout if switching between 1R / Loft / Bath-Toilet / Oshiire layouts
    if (this.apartment.layoutId !== found.layoutId) {
      this.scene.remove(this.apartment.group);
      this.apartment.dispose();
      this.apartment = createApartmentDiorama(this.textures, found.layoutId);
      this.scene.add(this.apartment.group);
    } else {
      // Clear recovered valuables from keepsake box slot root & reset interior doors
      while (this.apartment.keepsakeBoxSlotRoot.children.length > 0) {
        this.apartment.keepsakeBoxSlotRoot.remove(this.apartment.keepsakeBoxSlotRoot.children[0]);
      }
      for (const idoor of this.apartment.interiorDoors) {
        idoor.open = false;
        idoor.progress = 0;
        idoor.applyProgress(0);
      }
    }

    // Clear previous GPU-instanced trash batches, stuffed bags, valuables, spatial grid, stations, roaches
    this.clearTrashBatches();
    this.holdingTrash = null;
    this.holdingValuable = null;
    this.holdingGokijet = false;
    this.isSpraying = false;
    this.heldItems = [];
    this.activeHandIndex = 0;
    this.lastStackedCategory = null;
    this.magnetTargetCategory = null;
    this.gameOverReasonJa = null;
    this.gameOverItemNameJa = null;

    for (const sb of this.stuffedBags) {
      this.scene.remove(sb.mesh);
    }
    this.stuffedBags = [];
    this.stuffedBagHitMeshes = [];
    this.openingBag = null;
    this.bagOpenProgress = 0;

    for (const v of this.valuables) {
      if (v.mesh.parent) v.mesh.parent.remove(v.mesh);
    }
    this.valuables = [];
    this.valuableHitMeshes = [];

    for (const r of this.roaches) {
      this.scene.remove(r.rig.group);
    }
    this.roaches = [];
    this.roachMeshes = [];
    this.roachesDefeated = 0;

    for (const st of this.stations.values()) {
      this.scene.remove(st.group);
    }
    this.stations.clear();
    this.stationPositions.clear();
    this.binProxies = [];
    this.binFillVolume.clear();
    this.binSealedCount.clear();
    this.totalBagsSealed = 0;

    for (const bag of this.sealedBags) {
      this.scene.remove(bag);
    }
    this.sealedBags = [];
    this.sealedBagFlights = [];

    // Reset active skill timers ready for fresh stage
    for (const sk of ACTIVE_SKILL_ORDER) {
      this.skillTimers[sk].activeRem = 0;
      this.skillTimers[sk].cooldownRem = 0;
    }

    // Reset Cleaning Mode & place exterior Cleaning Toolkit on corridor dock pad
    this.cleaningMode = false;
    this.activeCleaningTool = 'neutral_mop';
    this.isCleaningAction = false;
    this.toolSwapAnim = 0;
    this.cleanSoundAcc = 0;
    this.cleanParticleAcc = 0;
    this.cleanHintCooldown = 0;
    this.stainsCleanedSinceSp = 0;
    this.stainsAllClearBonusAwarded = false;
    for (const toolId of CLEANING_TOOL_ORDER) {
      this.cleaningToolRigs[toolId].group.visible = false;
    }
    this.cleaningToolkitGroup.visible = true;
    this.cleaningToolkitGroup.position.copy(this.apartment.cleaningDockPos);
    this.cleaningToolkitGroup.rotation.set(0, 0.18, 0);
    this.cleaningToolkitGroup.scale.setScalar(1);
    this.apartment.setCleaningDockHighlight(false);
    for (const sf of this.sparkleFlashes) {
      sf.active = false;
      sf.mesh.visible = false;
    }

    // Reset outdoor Gokijet onto cleaner's crate right outside the doorway
    this.scene.add(this.gokijet.group);
    this.gokijetPos.set(-1.12, 0.34, 3.28);
    this.gokijet.group.position.copy(this.gokijetPos);
    this.gokijet.group.rotation.set(0, 0.55, 0);
    this.gokijet.group.scale.setScalar(1.15);

    // Reset stats & player jump/headlamp state
    this.clearedItems = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.correctCount = 0;
    this.mistakeCount = 0;
    this.elapsedSec = 0;
    this.lookedTrash = null;
    this.lookedStuffedBag = null;
    this.lookedValuable = null;
    this.lookedKeepsakeBox = false;
    this.lookedBin = null;
    this.lookedGokijet = false;
    this.lookedRoach = null;
    this.lookedDoor = false;
    this.lookedInteriorDoor = null;
    this.lookedToolkit = false;
    this.lookedCleaningDock = false;
    this.lookedStain = null;
    this.lookedStainBlocked = false;
    this.feedback = null;
    this.feedbackTimer = 0;
    this.sortPopup = null;
    this.sortPopupTimer = 0;
    this.holdIdleSec = 0;
    this.holdThought = null;
    this.hoverHalo.visible = false;
    this.headlampOn = false;
    this.headlampSpot.intensity = 0;
    this.headlampFill.intensity = 0;

    // Reset entrance door to CLOSED so player reads the owner's lost-item notice before opening!
    this.doorOpen = false;
    this.doorOpenProgress = 0;
    this.doorRevealedOnce = false;
    this.apartment.setDoorOpenProgress(0);
    this.applyWeatherLighting(found.weather);
    this.doorSpillLight.intensity = 0.04;

    // Spawn player outside in front of the closed entrance door
    this.playerFeetY = 0;
    this.playerVelY = 0;
    this.isGrounded = true;
    this.playerPos.set(-0.12, EYE_HEIGHT, 3.72);
    this.yaw = 0;
    this.pitch = 0.0;
    this.applyCameraTransform();

    this.apartment.updateDustLevel(found.dustOpacity);
    this.spawnOutdoorSortingBins(found.activeCategories);
    this.spawnPackedTrashPile(found);
    this.spawnValuablesAndDoorNotice(found);
    this.spawnCockroaches(found);
    this.spawnStageStains(found);
    this.applyColorSenseVisuals();
    this.emitHud();
  }

  public startGame() {
    this.phase = 'playing';
    this.elapsedSec = 0;
    this.uiModalOpen = false;
    this.doorOpen = false;
    this.doorOpenProgress = 0;
    this.doorRevealedOnce = false;
    this.apartment.setDoorOpenProgress(0);
    this.doorSpillLight.intensity = 0.08;
    this.playerFeetY = 0;
    this.playerVelY = 0;
    this.isGrounded = true;
    this.playerPos.set(-0.12, EYE_HEIGHT, 3.72);
    this.yaw = 0;
    this.pitch = 0.0;
    this.applyCameraTransform();
    this.requestPointerLockSafe();
    this.pushFeedback(
      'info',
      'まずは玄関ドアをクリック（またはEキー）で開けよう！',
      'Rキーでライト点灯 · 左クリックでホールド＆スタック / 右クリックで投げる',
    );
    this.emitHud();
  }

  public restartStage() {
    this.loadStage(this.stage.id, 'playing');
    this.requestPointerLockSafe();
  }

  public setUiModalOpen(open: boolean) {
    this.uiModalOpen = open;
    if (open && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  public requestPointerLockSafe() {
    if (this.uiModalOpen || this.phase === 'title') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-look works seamlessly if pointer lock is unavailable
    }
  }

  public setMuted(muted: boolean) {
    this.sound.setMuted(muted);
  }

  public toggleHeadlamp() {
    if (this.phase === 'title') return;
    this.headlampOn = !this.headlampOn;
    this.sound.playHeadlampToggle(this.headlampOn);
    this.emitHud();
  }

  public selectHandSlot(index: number) {
    if (this.heldItems.length === 0) return;
    this.activeHandIndex = ((index % this.heldItems.length) + this.heldItems.length) % this.heldItems.length;
    this.emitHud();
  }

  public selectCleaningTool(toolId: CleaningToolId) {
    if (!this.cleaningMode || this.phase !== 'playing') return;
    if (this.activeCleaningTool === toolId) return;
    this.cleaningToolRigs[this.activeCleaningTool].group.visible = false;
    this.activeCleaningTool = toolId;
    const nextRig = this.cleaningToolRigs[toolId];
    nextRig.group.visible = true;
    nextRig.group.position.set(0.24, -0.52, -0.44);
    this.toolSwapAnim = 1;
    this.sound.playToolSwap();
    this.emitHud();
  }

  public enterCleaningMode() {
    if (this.phase !== 'playing' || this.cleaningMode) return;
    if (
      this.holdingTrash ||
      this.holdingValuable ||
      this.holdingGokijet ||
      this.heldItems.length > 0
    ) {
      this.sound.playWrong();
      this.pushFeedback(
        'wrong',
        'ゴミやツールを持ったままでは清掃モードに入れません',
        '先に手元のゴミやゴキジェットを片付けてからキットを取ろう',
      );
      this.emitHud();
      return;
    }
    this.cleaningMode = true;
    this.isCleaningAction = false;
    this.cleaningToolkitGroup.visible = false;
    this.apartment.setCleaningDockHighlight(true);
    for (const id of CLEANING_TOOL_ORDER) {
      this.cleaningToolRigs[id].group.visible = id === this.activeCleaningTool;
    }
    this.cleaningToolRigs[this.activeCleaningTool].group.position.set(0.24, -0.5, -0.44);
    this.toolSwapAnim = 1;
    this.sound.playToolSwap();
    this.applyColorSenseVisuals();
    this.pushFeedback(
      'info',
      '清掃モード開始！ 1〜5キー / ホイールで洗剤・ツール切替',
      '左長押しで汚れを掃除 · Fキーまたは廊下の定位置クリックで片付けへ戻る',
    );
    this.emitHud();
  }

  public exitCleaningMode(silent = false) {
    if (!this.cleaningMode) return;
    this.cleaningMode = false;
    this.isCleaningAction = false;
    for (const id of CLEANING_TOOL_ORDER) {
      this.cleaningToolRigs[id].group.visible = false;
    }
    this.cleaningToolkitGroup.visible = true;
    this.apartment.setCleaningDockHighlight(false);
    if (!silent) {
      this.sound.playToolSwap();
      this.pushFeedback(
        'info',
        '片付けモードに戻りました',
        '清掃ツールキットを廊下の定位置に収納した',
      );
    }
    this.applyColorSenseVisuals();
    this.emitHud();
  }

  public activateSkill(skillId: ActiveSkillId): boolean {
    if (this.phase !== 'playing') return false;
    const lv = this.skills[skillId];
    const def = SKILL_DEFINITIONS.find((s) => s.id === skillId);
    if (!def || lv <= 0) {
      this.pushFeedback(
        'info',
        `${def?.nameJa ?? 'スキル'} は未解放です`,
        'Tabキーのスキル画面からSPを使って解放できます',
      );
      this.emitHud();
      return false;
    }

    const timer = this.skillTimers[skillId];
    if (timer.activeRem > 0) return false;
    if (timer.cooldownRem > 0) {
      this.sound.playWrong();
      this.pushFeedback(
        'info',
        `${def.nameJa} チャージ中（残り ${Math.ceil(timer.cooldownRem)}秒）`,
      );
      this.emitHud();
      return false;
    }

    if (skillId === 'magnet') {
      const targetCat = this.resolveMagnetTargetCategory(true);
      if (!targetCat) {
        this.sound.playWrong();
        this.pushFeedback(
          'info',
          '吸い寄せられるゴミが周囲にありません',
          'ゴミ袋を開封するか、残りのゴミに近づいてから発動しよう！',
        );
        this.emitHud();
        return false;
      }
      this.magnetTargetCategory = targetCat;
    }

    const spec = ACTIVE_SKILL_SPECS[skillId][lv];
    timer.activeRem = spec.durationSec;
    timer.cooldownRem = 0;
    this.sound.playSkillActivate();
    this.applyColorSenseVisuals();

    if (skillId === 'magnet' && this.magnetTargetCategory) {
      const meta = CATEGORY_META[this.magnetTargetCategory];
      const pullRadius = getMagnetPullRadius(this.skills);
      const maxPull = getMagnetMaxPullCount(this.skills);
      this.pushFeedback(
        'bag_full',
        `すいとり吸引発動！周囲${pullRadius.toFixed(1)}mの「${meta.nameJa}」を吸着中`,
        `同時${maxPull}個 · ${spec.durationSec}秒 · 探し物は自動で保護されます`,
      );
    } else if (skillId === 'autoSort') {
      this.pushFeedback(
        'bag_full',
        `自動仕分け発動！（${spec.durationSec}秒）`,
        'どのゴミ箱に投げても正しい分別へ自動振り分け！（※探し物はNG）',
      );
    } else {
      this.pushFeedback(
        'bag_full',
        `スキル発動：${def.nameJa}（${spec.durationSec}秒）`,
        `${spec.powerLabel} · 終了後チャージ ${spec.cooldownSec}秒`,
      );
    }
    this.emitHud();
    return true;
  }

  /**
   * Resolve Magnet target category priority:
   * 1. Currently held trash item
   * 2. Front-most stacked item (next item to be emitted on bin click / RMB)
   * 3. Nearest pile trash item to the player (when allowNearestFallback is true)
   */
  private resolveMagnetTargetCategory(allowNearestFallback: boolean): TrashCategory | null {
    if (this.holdingTrash) {
      return this.holdingTrash.effectiveCategory;
    }
    if (this.heldItems.length > 0) {
      const frontIdx = Math.min(this.activeHandIndex, this.heldItems.length - 1);
      const frontEntry = this.heldItems[frontIdx];
      if (frontEntry && frontEntry.entryType === 'trash') {
        return frontEntry.item.effectiveCategory;
      }
    }
    if (!allowNearestFallback) return null;

    let nearest: TrashInstance | null = null;
    let bestDistSq = Infinity;
    const refX = this.playerPos.x;
    const refY = this.playerFeetY + 0.6;
    const refZ = this.playerPos.z;
    for (let i = 0; i < this.trashItems.length; i++) {
      const it = this.trashItems[i];
      if (it.state !== 'pile') continue;
      const dx = it.pos.x - refX;
      const dy = it.pos.y - refY;
      const dz = it.pos.z - refZ;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        nearest = it;
      }
    }
    return nearest ? nearest.effectiveCategory : null;
  }

  public unlockSkill(skillId: SkillId): boolean {
    const def = SKILL_DEFINITIONS.find((s) => s.id === skillId);
    if (!def) return false;
    const curLv = this.skills[skillId];
    if (curLv >= def.maxLevel) return false;
    const cost = def.costs[curLv];
    if (this.skillPoints < cost) return false;

    this.skillPoints -= cost;
    this.skills = {
      ...this.skills,
      [skillId]: curLv + 1,
    };
    this.saveData = {
      ...this.saveData,
      skillPoints: this.skillPoints,
      skills: { ...this.skills },
    };
    persistSave(this.saveData);
    this.sound.playSkillUnlock();
    this.applyColorSenseVisuals();
    this.pushFeedback(
      'bag_full',
      `スキル解放：${def.nameJa} Lv.${curLv + 1}`,
      def.levelLabels[curLv + 1],
    );
    this.emitHud();
    return true;
  }

  public resetSkillsAndPoints() {
    this.skillPoints = 0;
    this.skills = { ...DEFAULT_SKILLS };
    for (const sk of ACTIVE_SKILL_ORDER) {
      this.skillTimers[sk].activeRem = 0;
      this.skillTimers[sk].cooldownRem = 0;
    }
    this.saveData = {
      ...this.saveData,
      skillPoints: 0,
      skills: { ...this.skills },
    };
    persistSave(this.saveData);
    this.applyColorSenseVisuals();
    this.emitHud();
  }

  // === Outdoor Bin Spawner (Right outside the open entrance door!) ===
  private spawnOutdoorSortingBins(categories: TrashCategory[]) {
    const count = categories.length;
    // Neat accessible row right outside the entrance door along z = 4.75
    const spacing = count <= 4 ? 1.2 : count <= 7 ? 1.06 : 0.94;
    const startX = -((count - 1) * spacing) / 2;

    categories.forEach((cat, idx) => {
      const rig = this.factory.createSortingStation(cat);
      const bx = startX + idx * spacing;
      const bz = 4.92;
      rig.group.position.set(bx, 0, bz);
      // Face -Z toward the apartment doorway so every sign is readable as you walk out!
      rig.group.rotation.y = Math.PI;
      this.scene.add(rig.group);

      this.stations.set(cat, rig);
      this.stationPositions.set(cat, new THREE.Vector3(bx, 0, bz));
      this.binProxies.push(rig.hitProxy);
      this.binFillVolume.set(cat, 0);
      this.binSealedCount.set(cat, 0);
    });
  }

  // === 2D Spatial Hash Grid Helpers (Cell Size = 0.50m, Zero-GC Integer Keys) ===
  private spatialCellKey(gx: number, gz: number): number {
    return ((gx + 64) << 8) | (gz + 64);
  }

  private addToSpatialGrid(item: TrashInstance) {
    if (item.inGrid) this.removeFromSpatialGrid(item);
    const cx = item.pos.x + item.centerOffsetX;
    const cz = item.pos.z + item.centerOffsetZ;
    const minGX = Math.floor((cx - item.halfW) * 2);
    const maxGX = Math.floor((cx + item.halfW) * 2);
    const minGZ = Math.floor((cz - item.halfD) * 2);
    const maxGZ = Math.floor((cz + item.halfD) * 2);
    item.gridMinX = minGX;
    item.gridMaxX = maxGX;
    item.gridMinZ = minGZ;
    item.gridMaxZ = maxGZ;
    item.inGrid = true;

    for (let gx = minGX; gx <= maxGX; gx++) {
      for (let gz = minGZ; gz <= maxGZ; gz++) {
        const key = this.spatialCellKey(gx, gz);
        let bucket = this.spatialGrid.get(key);
        if (!bucket) {
          bucket = [];
          this.spatialGrid.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  private removeFromSpatialGrid(item: TrashInstance) {
    if (!item.inGrid) return;
    for (let gx = item.gridMinX; gx <= item.gridMaxX; gx++) {
      for (let gz = item.gridMinZ; gz <= item.gridMaxZ; gz++) {
        const bucket = this.spatialGrid.get(this.spatialCellKey(gx, gz));
        if (!bucket) continue;
        const idx = bucket.indexOf(item);
        if (idx >= 0) {
          bucket[idx] = bucket[bucket.length - 1];
          bucket.pop();
        }
      }
    }
    item.inGrid = false;
  }

  private querySpatialGrid(minX: number, maxX: number, minZ: number, maxZ: number): TrashInstance[] {
    const out: TrashInstance[] = [];
    this.spatialQueryStamp += 1;
    const stamp = this.spatialQueryStamp;
    const minGX = Math.floor(minX * 2);
    const maxGX = Math.floor(maxX * 2);
    const minGZ = Math.floor(minZ * 2);
    const maxGZ = Math.floor(maxZ * 2);

    for (let gx = minGX; gx <= maxGX; gx++) {
      for (let gz = minGZ; gz <= maxGZ; gz++) {
        const bucket = this.spatialGrid.get(this.spatialCellKey(gx, gz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const it = bucket[i];
          if (it.lastQueryStamp !== stamp) {
            it.lastQueryStamp = stamp;
            out.push(it);
          }
        }
      }
    }
    return out;
  }

  // === GPU-Instanced Matrix Updaters ===
  private syncItemInstanceTransform(item: TrashInstance, markDirty = true) {
    const batch = this.trashBatches.get(item.protoKey);
    const ringMesh = this.ringBatches.get(item.effectiveCategory);

    if (item.state !== 'pile') {
      if (batch) {
        for (let i = 0; i < batch.meshes.length; i++) {
          batch.meshes[i].setMatrixAt(item.instanceIndex, this._matZero);
          if (markDirty) batch.meshes[i].instanceMatrix.needsUpdate = true;
        }
      }
      if (ringMesh) {
        ringMesh.setMatrixAt(item.ringIndex, this._matZero);
        if (markDirty) ringMesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    const isLooked = item === this.lookedTrash;
    const sc = item.baseScale * item.scaleCurrent;
    this._euler.set(item.tiltX, item.baseRotY, item.tiltZ, 'XYZ');
    this._quat.setFromEuler(this._euler);
    this._scaleVec.set(sc, sc, sc);
    this._vecA.set(item.pos.x, item.pos.y + item.minYOffset + (isLooked ? 0.014 : 0), item.pos.z);
    this._matItem.compose(this._vecA, this._quat, this._scaleVec);

    if (batch) {
      const parts = batch.proto.parts;
      for (let i = 0; i < parts.length; i++) {
        this._matPart.multiplyMatrices(this._matItem, parts[i].localMatrix);
        batch.meshes[i].setMatrixAt(item.instanceIndex, this._matPart);
        if (markDirty) batch.meshes[i].instanceMatrix.needsUpdate = true;
      }
    }

    if (ringMesh) {
      const ringR = Math.max(Math.max(item.halfW, item.halfD) * 1.12, 0.14);
      const ringY = item.pos.y + Math.min(item.exactHeight * 0.42, 0.08) + 0.025;
      this._vecB.set(item.pos.x + item.centerOffsetX, ringY, item.pos.z + item.centerOffsetZ);
      this._scaleVec.set(ringR, ringR, ringR);
      this._matRing.compose(this._vecB, this._ringQuat, this._scaleVec);
      ringMesh.setMatrixAt(item.ringIndex, this._matRing);
      if (markDirty) ringMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private ensureItemHandGroup(item: TrashInstance): THREE.Group {
    if (!item.handGroup) {
      item.handGroup = this.factory.createTrashMesh(item.def.kind, item.variantSeed);
    }
    return item.handGroup;
  }

  private releaseItemHandGroup(item: TrashInstance) {
    if (item.handGroup) {
      if (item.handGroup.parent) item.handGroup.parent.remove(item.handGroup);
      item.handGroup = null;
    }
  }

  // Fast exact 8-corner rotated bounding-box measurement from prototype localBox
  private measureRotatedProtoBounds(
    localBox: THREE.Box3,
    tiltX: number,
    rotY: number,
    tiltZ: number,
    scale: number,
  ) {
    this._euler.set(tiltX, rotY, tiltZ, 'XYZ');
    this._quat.setFromEuler(this._euler);
    this._scaleVec.set(scale, scale, scale);
    this._vecA.set(0, 0, 0);
    this._matItem.compose(this._vecA, this._quat, this._scaleVec);

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    const xs = [localBox.min.x, localBox.max.x];
    const ys = [localBox.min.y, localBox.max.y];
    const zs = [localBox.min.z, localBox.max.z];

    for (let ix = 0; ix < 2; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        for (let iz = 0; iz < 2; iz++) {
          this._vecB.set(xs[ix], ys[iy], zs[iz]).applyMatrix4(this._matItem);
          if (this._vecB.x < minX) minX = this._vecB.x;
          if (this._vecB.x > maxX) maxX = this._vecB.x;
          if (this._vecB.y < minY) minY = this._vecB.y;
          if (this._vecB.y > maxY) maxY = this._vecB.y;
          if (this._vecB.z < minZ) minZ = this._vecB.z;
          if (this._vecB.z > maxZ) maxZ = this._vecB.z;
        }
      }
    }

    return {
      minYOffset: -minY,
      halfW: Math.max((maxX - minX) * 0.5, 0.032),
      halfD: Math.max((maxZ - minZ) * 0.5, 0.032),
      exactHeight: Math.max(maxY - minY, 0.028),
      centerOffsetX: (minX + maxX) * 0.5,
      centerOffsetZ: (minZ + maxZ) * 0.5,
    };
  }

  // === Multi-Room Floor-to-Ceiling Trash + Stuffed Bags Spawner (1,200+ Instanced Items!) ===
  private spawnPackedTrashPile(stage: StageConfig) {
    const seedNum = stage.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 2026);
    const rand = seededRandom(seedNum);
    const isExtreme = stage.totalItems >= 500;
    // Two types of stuffed bags: loose (7-8 items, quick open) and tight (12-14 items, slow open)
    const bagPlan: Array<{ tightness: 'loose' | 'tight'; count: number; openSec: number }> = [];
    let bagItemsQuota = 0;
    for (let b = 0; b < stage.stuffedBagCount; b++) {
      const isTight = b % 2 === 1;
      const count = isTight ? 12 + (b % 3) : 7 + (b % 2);
      bagPlan.push({
        tightness: isTight ? 'tight' : 'loose',
        count,
        openSec: isTight ? 3.5 : 1.55,
      });
      bagItemsQuota += count;
    }
    const looseQuota = Math.max(36, stage.totalItems);

    // Build balanced pool covering all active categories
    const allKinds = Object.keys(TRASH_DEFINITIONS) as TrashKind[];
    const byEffective = new Map<TrashCategory, TrashKind[]>();
    for (const cat of stage.activeCategories) byEffective.set(cat, []);
    for (const kind of allKinds) {
      const eff = resolveEffectiveCategory(TRASH_DEFINITIONS[kind], stage.activeCategories);
      byEffective.get(eff)?.push(kind);
    }

    const pickBalancedKinds = (count: number): TrashKind[] => {
      const out: TrashKind[] = [];
      for (let i = 0; i < count; i++) {
        const targetCat = stage.activeCategories[i % stage.activeCategories.length];
        const candidates = byEffective.get(targetCat);
        if (candidates && candidates.length > 0) {
          out.push(candidates[Math.floor(rand() * candidates.length)]);
        } else {
          out.push(allKinds[i % allKinds.length]);
        }
      }
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    };

    const looseKinds = pickBalancedKinds(looseQuota);
    const bagContainedKinds = pickBalancedKinds(bagItemsQuota);

    // Phase A quota: solid floor-to-above-eye-level wall right behind the closed entrance door!
    const entranceQuota = Math.min(
      isExtreme ? 130 : Math.max(48, Math.floor(looseQuota * 0.44)),
      looseQuota,
    );
    const entranceKinds = looseKinds.slice(0, entranceQuota).sort(
      (a, b) => TRASH_DEFINITIONS[b].volume - TRASH_DEFINITIONS[a].volume + (rand() - 0.5) * 12,
    );
    const interiorKinds = looseKinds.slice(entranceQuota).sort(
      (a, b) => TRASH_DEFINITIONS[b].volume - TRASH_DEFINITIONS[a].volume + (rand() - 0.5) * 16,
    );
    const orderedLooseKinds = [...entranceKinds, ...interiorKinds];

    const entranceWallCols: Array<[number, number]> = [
      [-0.58, 2.52], [-0.24, 2.54], [0.1, 2.54], [0.42, 2.51],
      [-0.52, 2.16], [-0.18, 2.18], [0.16, 2.18], [0.44, 2.15],
    ];

    // Pre-computed valid placement cells across ALL rooms of the active apartment layout!
    interface GridCell {
      x: number;
      z: number;
      baseY: number;
      ceilingY: number;
      isBackZone: boolean;
    }
    const allRoomCells: GridCell[] = [];
    const backRoomCells: GridCell[] = [];
    const cellStep = isExtreme ? 0.27 : 0.31;

    for (const zone of this.apartment.spawnZones) {
      for (let gx = zone.minX + 0.08; gx <= zone.maxX - 0.08; gx += cellStep) {
        for (let gz = zone.minZ + 0.08; gz <= zone.maxZ - 0.08; gz += cellStep) {
          const furnY = this.getFurnitureSurfaceY(gx, gz, 0.08, zone.baseY);
          if (furnY === null) continue;
          const cell: GridCell = {
            x: gx,
            z: gz,
            baseY: furnY,
            ceilingY: zone.ceilingY,
            isBackZone: zone.isBackZone || gz < -0.55,
          };
          allRoomCells.push(cell);
          if (cell.isBackZone) backRoomCells.push(cell);
        }
      }
    }

    const doorwayCeilingCap = 2.2;
    const protoCounts = new Map<string, number>();
    const protoMap = new Map<string, TrashPrototype>();
    const ringCounts = new Map<TrashCategory, number>();
    for (const cat of stage.activeCategories) ringCounts.set(cat, 0);

    const registerTrashItem = (
      kind: TrashKind,
      variantSeed: number,
      state: ItemState,
      posX: number,
      posY: number,
      posZ: number,
      rotY: number,
      tiltX: number,
      tiltZ: number,
      baseScale: number,
      bounds: ReturnType<CleaningGameEngine['measureRotatedProtoBounds']>,
    ): TrashInstance => {
      const def = TRASH_DEFINITIONS[kind];
      const effectiveCategory = resolveEffectiveCategory(def, stage.activeCategories);
      const proto = this.factory.getTrashPrototype(kind, variantSeed);
      const instanceIndex = protoCounts.get(proto.key) ?? 0;
      protoCounts.set(proto.key, instanceIndex + 1);
      protoMap.set(proto.key, proto);

      const ringIndex = ringCounts.get(effectiveCategory) ?? 0;
      ringCounts.set(effectiveCategory, ringIndex + 1);

      const item: TrashInstance = {
        id: this.trashItems.length,
        def,
        effectiveCategory,
        variantSeed,
        protoKey: proto.key,
        instanceIndex,
        ringIndex,
        baseScale,
        minYOffset: bounds.minYOffset,
        handGroup: null,
        state,
        pos: new THREE.Vector3(posX, posY, posZ),
        vel: new THREE.Vector3(),
        baseRotY: rotY,
        tiltX,
        tiltZ,
        halfW: bounds.halfW,
        halfD: bounds.halfD,
        exactHeight: bounds.exactHeight,
        centerOffsetX: bounds.centerOffsetX,
        centerOffsetZ: bounds.centerOffsetZ,
        supportY: posY,
        gridMinX: 0,
        gridMaxX: 0,
        gridMinZ: 0,
        gridMaxZ: 0,
        inGrid: false,
        lastQueryStamp: 0,
        flyStart: new THREE.Vector3(),
        flyEnd: new THREE.Vector3(),
        flyProgress: 0,
        flyDuration: 0.32,
        flyTargetBin: null,
        flyCreditBin: null,
        flyIsCorrect: false,
        scaleCurrent: 1,
      };
      this.trashItems.push(item);
      if (state === 'pile') {
        this.addToSpatialGrid(item);
      }
      return item;
    };

    // --- 1. Place Loose Trash Items across Entrance Wall & All Rooms ---
    for (let i = 0; i < orderedLooseKinds.length; i++) {
      const kind = orderedLooseKinds[i];
      const variantSeed = i + 1;
      const proto = this.factory.getTrashPrototype(kind, variantSeed);

      const rotY = rand() * Math.PI * 2;
      const tiltX = (rand() - 0.5) * 0.1;
      const tiltZ = (rand() - 0.5) * 0.1;
      const baseScale = isExtreme
        ? 0.96 + ((variantSeed * 17) % 10) * 0.012
        : 1.08 + ((variantSeed * 17) % 10) * 0.014;

      const bounds = this.measureRotatedProtoBounds(proto.localBox, tiltX, rotY, tiltZ, baseScale);
      const { halfW, halfD, exactHeight, centerOffsetX, centerOffsetZ } = bounds;

      let foundSpot = false;
      let bestX = -0.1;
      let bestZ = 1.95;
      let bestY = 0;
      let bestScore = Infinity;

      const isEntranceWallItem = i < entranceQuota;
      const attempts = isExtreme ? 24 : 18;

      for (let attempt = 0; attempt < attempts; attempt++) {
        let cx: number;
        let cz: number;
        let zoneBaseY = 0;
        let zoneCapY = this.apartment.ceilingY - 0.18;

        if (isEntranceWallItem && attempt < (isExtreme ? 16 : 14)) {
          const col = entranceWallCols[(i + attempt) % entranceWallCols.length];
          cx = THREE.MathUtils.clamp(col[0] + (rand() - 0.5) * 0.15, -0.78, 0.58);
          cz = THREE.MathUtils.clamp(col[1] + (rand() - 0.5) * 0.12, 1.94, 2.58 - halfD * 0.45);
          zoneBaseY = 0;
          zoneCapY = doorwayCeilingCap;
        } else if (allRoomCells.length > 0) {
          const cell = allRoomCells[Math.floor(rand() * allRoomCells.length)];
          cx = cell.x + (rand() - 0.5) * 0.2;
          cz = cell.z + (rand() - 0.5) * 0.2;
          zoneBaseY = cell.baseY;
          zoneCapY = cz > 1.92 && cx > -1.0 && cx < 0.8 ? doorwayCeilingCap : cell.ceilingY;
        } else {
          continue;
        }

        const furnY = this.getFurnitureSurfaceY(
          cx + centerOffsetX,
          cz + centerOffsetZ,
          Math.max(halfW, halfD),
          zoneBaseY,
        );
        if (furnY === null) continue;

        const stackedY = this.computeSupportY(
          cx + centerOffsetX,
          cz + centerOffsetZ,
          halfW,
          halfD,
          furnY,
          null,
          zoneCapY,
        );

        if (stackedY + exactHeight > zoneCapY) continue;
        if (!isExtreme) {
          const maxAllowedY = furnY + (stage.pileMaxLayers - 1) * 0.22;
          if (stackedY > maxAllowedY && attempt < attempts - 4) continue;
        }

        const score = (stackedY - furnY) + rand() * 0.12;
        if (score < bestScore) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
          bestY = stackedY;
          foundSpot = true;
          if (bestScore < 0.03) break;
        }
      }

      // Full-room fallback scan on extreme mode so every single gap up to ceiling gets packed!
      if (!foundSpot && isExtreme && allRoomCells.length > 0) {
        const startIdx = (i * 17) % allRoomCells.length;
        for (let k = 0; k < allRoomCells.length; k += 2) {
          const cell = allRoomCells[(startIdx + k) % allRoomCells.length];
          const cx = cell.x;
          const cz = cell.z;
          const furnY = this.getFurnitureSurfaceY(
            cx + centerOffsetX,
            cz + centerOffsetZ,
            Math.max(halfW, halfD),
            cell.baseY,
          );
          if (furnY === null) continue;
          const capY = cz > 1.92 && cx > -1.0 && cx < 0.8 ? doorwayCeilingCap : cell.ceilingY;
          const stackedY = this.computeSupportY(
            cx + centerOffsetX,
            cz + centerOffsetZ,
            halfW,
            halfD,
            furnY,
            null,
            capY,
          );
          if (stackedY + exactHeight <= capY) {
            bestX = cx;
            bestZ = cz;
            bestY = stackedY;
            foundSpot = true;
            break;
          }
        }
      }

      if (!foundSpot) continue;

      registerTrashItem(
        kind,
        variantSeed,
        'pile',
        bestX,
        bestY,
        bestZ,
        rotY,
        tiltX,
        tiltZ,
        baseScale,
        bounds,
      );
    }

    // --- 2. Spawn Stuffed Tied Garbage Bags (パンパンのゴミ袋) piled in Back Rooms / Loft / Oshiire! ---
    if (stage.stuffedBagCount > 0) {
      const candidatePool = backRoomCells.length > 0 ? backRoomCells : allRoomCells;
      let bagKindCursor = 0;
      for (let b = 0; b < stage.stuffedBagCount; b++) {
        let bx = 0;
        let by = 0;
        let bz = -1.6;
        let placed = false;

        for (let attempt = 0; attempt < 24; attempt++) {
          if (candidatePool.length === 0) break;
          const cell = candidatePool[Math.floor(rand() * candidatePool.length)];
          const cx = cell.x + (rand() - 0.5) * 0.16;
          const cz = cell.z + (rand() - 0.5) * 0.16;
          // Stack cleanly atop existing loose trash or other stuffed bags in the back!
          let sy = this.computeSupportY(cx, cz, 0.28, 0.28, cell.baseY, null, cell.ceilingY);
          for (const prevBag of this.stuffedBags) {
            const distXZ = Math.hypot(cx - prevBag.pos.x, cz - prevBag.pos.z);
            if (distXZ < 0.48 && prevBag.pos.y >= cell.baseY - 0.2 && prevBag.pos.y < cell.ceilingY) {
              sy = Math.max(sy, prevBag.pos.y + prevBag.height * 0.82);
            }
          }
          if (sy + 0.64 <= cell.ceilingY) {
            bx = cx;
            by = sy;
            bz = cz;
            placed = true;
            break;
          }
        }
        if (!placed) continue;

        const spec = bagPlan[b] ?? { tightness: 'loose' as const, count: 8, openSec: 1.55 };
        // Pre-allocate 7-14 hidden instanced trash items inside this bag so opening bursts them out!
        const contained: TrashInstance[] = [];
        for (let k = 0; k < spec.count; k++) {
          const kind = bagContainedKinds[bagKindCursor % Math.max(1, bagContainedKinds.length)];
          bagKindCursor += 1;
          const vSeed = 5000 + b * 20 + k;
          const proto = this.factory.getTrashPrototype(kind, vSeed);
          const rotY = rand() * Math.PI * 2;
          const tiltX = (rand() - 0.5) * 0.12;
          const tiltZ = (rand() - 0.5) * 0.12;
          const sc = 1.04;
          const bounds = this.measureRotatedProtoBounds(proto.localBox, tiltX, rotY, tiltZ, sc);
          const inner = registerTrashItem(
            kind,
            vSeed,
            'inside_bag',
            bx,
            by + 0.25,
            bz,
            rotY,
            tiltX,
            tiltZ,
            sc,
            bounds,
          );
          contained.push(inner);
        }

        const bagMesh = this.factory.createStuffedTrashBagMesh(b, spec.tightness);
        const rotY = rand() * Math.PI * 2;
        bagMesh.position.set(bx, by, bz);
        bagMesh.rotation.y = rotY;
        const bagId = this.stuffedBags.length;
        const hitMeshes: THREE.Object3D[] = [];
        bagMesh.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.userData.stuffedBagId = bagId;
            hitMeshes.push(obj);
            this.stuffedBagHitMeshes.push(obj);
          }
        });
        this.scene.add(bagMesh);

        this.stuffedBags.push({
          id: bagId,
          mesh: bagMesh,
          hitMeshes,
          pos: new THREE.Vector3(bx, by, bz),
          baseRotY: rotY,
          radius: spec.tightness === 'tight' ? 0.34 : 0.31,
          height: spec.tightness === 'tight' ? 0.66 : 0.62,
          tightness: spec.tightness,
          openDurationSec: spec.openSec,
          opened: false,
          containedItems: contained,
        });
      }
    }

    this.actualTotalItems = this.trashItems.length;

    // Allocate GPU InstancedMesh batches (~65 draw calls TOTAL even for 1,200+ items!)
    for (const [key, count] of protoCounts.entries()) {
      const proto = protoMap.get(key)!;
      const meshes: THREE.InstancedMesh[] = proto.parts.map((part) => {
        const inst = new THREE.InstancedMesh(part.geometry, part.material, count);
        inst.frustumCulled = false;
        inst.castShadow = !this.isSoftwareGl && proto.castShadow;
        inst.receiveShadow = !this.isSoftwareGl;
        this.scene.add(inst);
        return inst;
      });
      this.trashBatches.set(key, { proto, meshes });
    }

    // Allocate 10 GPU InstancedMesh batches for active Color Sense Lv1+ category rings
    const ringGeo = this.factory.getCategoryRingGeometry();
    const colorTier = getColorSenseActiveTier(
      this.skills,
      this.skillTimers.colorSense.activeRem > 0,
    );
    for (const [cat, count] of ringCounts.entries()) {
      if (count <= 0) continue;
      const rMesh = new THREE.InstancedMesh(
        ringGeo,
        this.factory.getCategoryRingMaterial(cat),
        count,
      );
      rMesh.frustumCulled = false;
      rMesh.renderOrder = 4;
      rMesh.visible = colorTier >= 1;
      this.scene.add(rMesh);
      this.ringBatches.set(cat, rMesh);
    }

    // Populate initial instance matrices in one fast pass
    for (let i = 0; i < this.trashItems.length; i++) {
      this.syncItemInstanceTransform(this.trashItems[i], false);
    }
    for (const batch of this.trashBatches.values()) {
      for (const m of batch.meshes) m.instanceMatrix.needsUpdate = true;
    }
    for (const rm of this.ringBatches.values()) {
      rm.instanceMatrix.needsUpdate = true;
    }
  }

  // === Room-Owner's Randomly Selected Lost Valuables + Entrance Door Notice ===
  private spawnValuablesAndDoorNotice(stage: StageConfig) {
    // True random selection each run so players always check the notice taped on the entrance door!
    const pool = [...ALL_VALUABLE_KINDS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosenKinds = pool.slice(0, Math.min(stage.valuableCount, pool.length));

    const zones = this.apartment.spawnZones;
    chosenKinds.forEach((kind, idx) => {
      const def = VALUABLE_DEFINITIONS[kind];
      const mesh = this.factory.createValuableMesh(kind);

      // Spread valuables across distinct rooms (main room, loft, bathroom, toilet, oshiire!)
      const zone = zones[(idx + 1) % zones.length] ?? zones[0];
      let vx = (zone.minX + zone.maxX) * 0.5;
      let vz = (zone.minZ + zone.maxZ) * 0.5;
      let vy = zone.baseY;

      for (let attempt = 0; attempt < 18; attempt++) {
        const cx = zone.minX + 0.22 + Math.random() * Math.max(0.2, zone.maxX - zone.minX - 0.44);
        const cz = zone.minZ + 0.22 + Math.random() * Math.max(0.2, zone.maxZ - zone.minZ - 0.44);
        const furnY = this.getFurnitureSurfaceY(cx, cz, 0.16, zone.baseY);
        if (furnY === null) continue;
        const supY = this.computeSupportY(cx, cz, 0.16, 0.16, furnY, null, zone.ceilingY);
        if (supY + 0.3 < zone.ceilingY) {
          vx = cx;
          vy = supY + 0.01;
          vz = cz;
          break;
        }
      }

      const rotY = Math.random() * Math.PI * 2;
      mesh.position.set(vx, vy, vz);
      mesh.rotation.y = rotY;
      const hitMeshes: THREE.Object3D[] = [];
      mesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.userData.valuableId = idx;
          hitMeshes.push(obj);
          this.valuableHitMeshes.push(obj);
        }
      });
      this.scene.add(mesh);

      this.valuables.push({
        id: idx,
        def,
        mesh,
        hitMeshes,
        state: 'world',
        pos: new THREE.Vector3(vx, vy, vz),
        vel: new THREE.Vector3(),
        baseRotY: rotY,
        flyStart: new THREE.Vector3(),
        flyEnd: new THREE.Vector3(),
        flyProgress: 0,
        flyDuration: 0.34,
      });
    });

    this.refreshDoorNotice();
  }

  private refreshDoorNotice() {
    const defs = this.valuables.map((v) => v.def);
    const recoveredSet = new Set<string>(
      this.valuables.filter((v) => v.state === 'recovered').map((v) => v.def.kind),
    );
    const tex = createDoorNoticeTexture(
      defs,
      recoveredSet,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.apartment.setDoorNoticeTexture(tex);
  }

  private clearStains() {
    for (const s of this.stains) {
      this.scene.remove(s.mesh);
      this.scene.remove(s.senseMesh);
      s.mat.dispose();
      s.senseMat.dispose();
    }
    this.stains = [];
    this.stainHitMeshes = [];
  }

  private spawnStageStains(stage: StageConfig) {
    this.clearStains();
    const specs = stage.stains ?? [];
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const def = STAIN_DEFINITIONS[spec.kind];
      const normal = new THREE.Vector3(spec.nx, spec.ny, spec.nz).normalize();
      const pos = new THREE.Vector3(spec.x, spec.y, spec.z);

      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.stainTextures[spec.kind],
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        roughness:
          spec.kind === 'oil_grease'
            ? 0.28
            : spec.kind === 'water_scale'
              ? 0.54
              : spec.kind === 'rust'
                ? 0.72
                : 0.94,
        metalness: spec.kind === 'rust' ? 0.18 : 0.02,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      });

      const baseRadius = spec.radius ?? def.defaultRadius;
      const mesh = new THREE.Mesh(this.stainPlaneGeo, mat);
      mesh.position.copy(pos).addScaledVector(normal, 0.009);
      const orientQuat = new THREE.Quaternion().setFromUnitVectors(this._unitZ, normal);
      const spinQuat = new THREE.Quaternion().setFromAxisAngle(
        normal,
        (i * 1.37) % (Math.PI * 2),
      );
      mesh.quaternion.multiplyQuaternions(spinQuat, orientQuat);
      mesh.scale.set(baseRadius * 2, baseRadius * 2, 1);
      mesh.renderOrder = 2;
      mesh.userData.stainId = i;
      this.scene.add(mesh);

      const properTool = CLEANING_TOOLS[def.properTool];
      const senseMat = new THREE.MeshBasicMaterial({
        color: properTool.colorNum,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const senseMesh = new THREE.Mesh(this.stainSenseRingGeo, senseMat);
      senseMesh.position.copy(pos).addScaledVector(normal, 0.018);
      senseMesh.quaternion.copy(orientQuat);
      senseMesh.scale.set(baseRadius * 2.05, baseRadius * 2.05, 1);
      senseMesh.visible = false;
      senseMesh.renderOrder = 5;
      this.scene.add(senseMesh);

      this.stains.push({
        id: i,
        spec,
        def,
        mesh,
        mat,
        senseMesh,
        senseMat,
        pos,
        normal,
        baseRadius,
        spreadScale: 1,
        cleanProgress: 0,
        cleaned: false,
        residue: 'none',
        rustReactLevel: 0,
      });
      this.stainHitMeshes.push(mesh);
    }
  }

  private isStainBlockedByTrash(stain: StainInstance): boolean {
    const effRadius = stain.baseRadius * stain.spreadScale;
    const isFloor = Math.abs(stain.normal.y) > 0.55;
    const checkX = isFloor ? stain.pos.x : stain.pos.x + stain.normal.x * 0.24;
    const checkY = stain.pos.y;
    const checkZ = isFloor ? stain.pos.z : stain.pos.z + stain.normal.z * 0.24;
    const queryR = effRadius + 0.42;

    const nearby = this.querySpatialGrid(
      checkX - queryR,
      checkX + queryR,
      checkZ - queryR,
      checkZ + queryR,
    );
    for (let i = 0; i < nearby.length; i++) {
      const it = nearby[i];
      if (it.state !== 'pile') continue;
      const itemR = Math.max(it.halfW, it.halfD);
      const dx = it.pos.x + it.centerOffsetX - checkX;
      const dz = it.pos.z + it.centerOffsetZ - checkZ;
      const reachR = isFloor ? effRadius * 0.86 + itemR : effRadius * 0.68 + itemR;
      if (dx * dx + dz * dz > reachR * reachR) continue;
      if (isFloor) {
        if (it.pos.y <= checkY + 0.36 && it.pos.y + it.exactHeight >= checkY - 0.14) {
          return true;
        }
      } else {
        if (
          it.pos.y <= checkY + effRadius * 0.68 &&
          it.pos.y + it.exactHeight >= checkY - effRadius * 0.68
        ) {
          return true;
        }
      }
    }

    for (const bag of this.stuffedBags) {
      if (bag.opened) continue;
      const dx = bag.pos.x - checkX;
      const dz = bag.pos.z - checkZ;
      const r = effRadius * 0.8 + bag.radius;
      if (dx * dx + dz * dz <= r * r) {
        if (bag.pos.y <= checkY + effRadius + 0.3 && bag.pos.y + bag.height >= checkY - 0.25) {
          return true;
        }
      }
    }

    for (const val of this.valuables) {
      if (val.state !== 'world') continue;
      const dx = val.pos.x - checkX;
      const dz = val.pos.z - checkZ;
      const r = effRadius * 0.78 + 0.18;
      if (dx * dx + dz * dz <= r * r && Math.abs(val.pos.y - checkY) <= 0.35) {
        return true;
      }
    }

    return false;
  }

  private spawnSparkleFlash(pos: THREE.Vector3, normal: THREE.Vector3, size: number) {
    const slot = this.sparkleFlashes.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.62;
    slot.baseScale = Math.max(0.7, size);
    slot.mesh.position.copy(pos).addScaledVector(normal, 0.035);
    slot.mesh.quaternion.setFromUnitVectors(this._unitZ, normal);
    slot.mesh.scale.setScalar(slot.baseScale * 0.35);
    slot.mat.opacity = 1;
    slot.mesh.visible = true;
  }

  private applyColorSenseVisuals() {
    const tier = getColorSenseActiveTier(this.skills, this.skillTimers.colorSense.activeRem > 0);
    const showRoomRings = tier >= 1;
    const xRay = tier >= 2;
    for (const rm of this.ringBatches.values()) {
      rm.visible = showRoomRings && !this.cleaningMode;
      const mat = rm.material as THREE.MeshBasicMaterial;
      mat.depthTest = !xRay;
      mat.opacity = xRay ? 0.88 : 0.94;
      mat.needsUpdate = true;
    }
    for (const st of this.stains) {
      st.senseMesh.visible = !st.cleaned && showRoomRings;
      st.senseMat.depthTest = !xRay;
      st.senseMat.opacity = xRay ? 0.92 : 0.82;
      st.senseMat.needsUpdate = true;
    }
  }

  private getFurnitureSurfaceY(
    x: number,
    z: number,
    radius: number,
    minFloorY = 0,
  ): number | null {
    let surface = minFloorY;
    for (const obs of this.apartment.obstacles) {
      if (
        x + radius * 0.6 > obs.minX &&
        x - radius * 0.6 < obs.maxX &&
        z + radius * 0.6 > obs.minZ &&
        z - radius * 0.6 < obs.maxZ
      ) {
        // Elevated decks (Loft / Oshiire middle shelf) only affect items starting on/above that deck!
        if (obs.isElevatedDeck) {
          if (minFloorY >= (obs.minY ?? obs.topY - 0.15) - 0.12) {
            if (!obs.allowTrashOnTop) return null;
            surface = Math.max(surface, obs.topY);
          }
          continue;
        }
        // Floor-level furniture only blocks items on the lower floor, never items up on the Loft!
        if (minFloorY > obs.topY + 0.25) continue;
        if (!obs.allowTrashOnTop) return null;
        surface = Math.max(surface, obs.topY);
      }
    }
    return surface;
  }

  private computeSupportY(
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    furnitureY: number,
    excludeItem: TrashInstance | null,
    maxCeilingY = Infinity,
  ): number {
    let y = furnitureY;
    const nearby = this.querySpatialGrid(
      cx - halfW - 0.3,
      cx + halfW + 0.3,
      cz - halfD - 0.3,
      cz + halfD + 0.3,
    );
    const nestXZ = this.stage.totalItems >= 500 ? 0.84 : 0.9;
    const nestY = this.stage.totalItems >= 500 ? 0.91 : 0.95;

    for (let i = 0; i < nearby.length; i++) {
      const other = nearby[i];
      if (other === excludeItem || other.state !== 'pile') continue;
      if (other.pos.y < furnitureY - 0.25 || other.pos.y >= maxCeilingY) continue;
      if (excludeItem && other.pos.y > excludeItem.pos.y + 0.03) continue;
      const ox = other.pos.x + other.centerOffsetX;
      const oz = other.pos.z + other.centerOffsetZ;
      if (
        Math.abs(cx - ox) < (halfW + other.halfW) * nestXZ &&
        Math.abs(cz - oz) < (halfD + other.halfD) * nestXZ
      ) {
        const top = other.pos.y + other.exactHeight * nestY;
        if (top > y) y = top;
      }
    }
    return y;
  }

  // O(1) Localized Pile Support Recalculation (respects Loft / Oshiire shelf floors!)
  private recalculatePileSupportsNear(cx: number, cz: number, radius = 0.78) {
    const local = this.querySpatialGrid(cx - radius, cx + radius, cz - radius, cz + radius);
    const pile = local.filter((t) => t.state === 'pile');
    pile.sort((a, b) => a.pos.y - b.pos.y);

    const nestXZ = this.stage.totalItems >= 500 ? 0.84 : 0.9;
    const nestY = this.stage.totalItems >= 500 ? 0.91 : 0.95;

    for (let i = 0; i < pile.length; i++) {
      const item = pile[i];
      const ix = item.pos.x + item.centerOffsetX;
      const iz = item.pos.z + item.centerOffsetZ;
      // Keep items on elevated decks (Loft / Oshiire middle shelf) anchored to their deck floor!
      let minFloor = 0;
      for (const obs of this.apartment.obstacles) {
        if (
          obs.isElevatedDeck &&
          obs.allowTrashOnTop &&
          item.pos.y >= obs.topY - 0.08 &&
          ix >= obs.minX &&
          ix <= obs.maxX &&
          iz >= obs.minZ &&
          iz <= obs.maxZ
        ) {
          minFloor = Math.max(minFloor, obs.topY);
        }
      }
      const furnY = this.getFurnitureSurfaceY(ix, iz, Math.max(item.halfW, item.halfD), minFloor) ?? minFloor;
      let newY = furnY;

      const under = this.querySpatialGrid(
        ix - item.halfW - 0.3,
        ix + item.halfW + 0.3,
        iz - item.halfD - 0.3,
        iz + item.halfD + 0.3,
      );
      for (let j = 0; j < under.length; j++) {
        const lower = under[j];
        if (lower === item || lower.state !== 'pile' || lower.supportY >= item.pos.y + 0.02) continue;
        if (lower.pos.y < minFloor - 0.15) continue;
        const lx = lower.pos.x + lower.centerOffsetX;
        const lz = lower.pos.z + lower.centerOffsetZ;
        if (
          Math.abs(ix - lx) < (item.halfW + lower.halfW) * nestXZ &&
          Math.abs(iz - lz) < (item.halfD + lower.halfD) * nestXZ
        ) {
          const top = lower.supportY + lower.exactHeight * nestY;
          if (top > newY) newY = top;
        }
      }

      if (Math.abs(item.supportY - newY) > 0.004 || item.pos.y > newY + 0.005) {
        item.supportY = newY;
        this.activeTrashItems.add(item);
      } else {
        item.supportY = newY;
      }
    }
  }

  // === Stylized Animated Cockroach Spawner (Starts tucked quietly in dark cover spots!) ===
  private spawnCockroaches(stage: StageConfig) {
    const rand = seededRandom(stage.totalItems * 97 + stage.roachCount * 13 + 77);
    for (let i = 0; i < stage.roachCount; i++) {
      const rig = this.factory.createCockroachMesh();
      // Pick an initial dark cover spot along a wall baseboard, furniture edge, or trash pile shadow
      const cover = this.findCoverSpot(
        -1.5 + rand() * 3.0,
        -2.1 + rand() * 4.0,
        false,
        rand,
      );
      const rx = cover[0];
      const rz = cover[1];
      const yaw = rand() * Math.PI * 2;
      rig.group.position.set(rx, 0.003, rz);
      rig.group.rotation.y = yaw;
      rig.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.userData.roachId = i;
          this.roachMeshes.push(obj);
        }
      });
      this.scene.add(rig.group);

      this.roaches.push({
        id: i,
        rig,
        state: 'alive',
        aiMode: 'hiding',
        pos: new THREE.Vector3(rx, 0.003, rz),
        yaw,
        targetX: rx,
        targetZ: rz,
        speed: 0.88 + rand() * 0.38,
        hideTimer: 2.2 + rand() * 5.2,
        moveTimer: 0,
        legPhase: rand() * Math.PI * 2,
        hp: 1.0,
        deathTimer: 0,
        startleCooldown: 0,
      });
    }
  }

  private isRoachFloorClear(x: number, z: number): boolean {
    const b = this.apartment.interiorBounds;
    if (x < b.minX + 0.14 || x > b.maxX - 0.14 || z < b.minZ + 0.14 || z > b.maxZ - 0.18) {
      return false;
    }
    // Keep roaches inside actual walkable ground-floor zones
    let insideGroundZone = false;
    for (const zn of this.apartment.spawnZones) {
      if (!zn.allowRoach || zn.baseY > 0.08) continue;
      if (x >= zn.minX - 0.12 && x <= zn.maxX + 0.12 && z >= zn.minZ - 0.12 && z <= zn.maxZ + 0.12) {
        insideGroundZone = true;
        break;
      }
    }
    if (!insideGroundZone) return false;

    for (const obs of this.apartment.obstacles) {
      if (obs.isElevatedDeck) continue;
      if (x > obs.minX - 0.1 && x < obs.maxX + 0.1 && z > obs.minZ - 0.1 && z < obs.maxZ + 0.1) {
        return false;
      }
    }
    return true;
  }

  // Finds a dark hiding spot tucked beside a floor-level trash pile, furniture shadow, or wall baseboard
  private findCoverSpot(
    fromX: number,
    fromZ: number,
    awayFromPlayer: boolean,
    rng: () => number = Math.random,
  ): [number, number] {
    const candidates: Array<[number, number]> = [];

    // 1. Dark shadows along wall baseboards & furniture edges (main room + extra wings)
    const staticShadows: Array<[number, number]> = [
      [-1.52, 1.55], [-1.52, 0.45], [-1.52, -0.35], [-2.08, -1.2], [-2.08, -2.15],
      [2.08, 2.2], [2.08, 1.38], [1.65, 0.85], [1.65, 0.12], [1.05, -0.75],
      [1.05, -1.65], [1.05, -2.35], [-0.55, -2.46], [0.42, -2.46], [-1.45, -2.46],
      [-0.62, -0.45], [0.66, -0.45], [0.02, -0.9], [0.02, 0.02], [1.55, 2.38],
      [-1.55, 2.38],
      // East Bath / Toilet & West Oshiire shadow spots (automatically filtered if not present)
      [2.85, 1.85], [3.65, 1.85], [2.85, 0.65], [2.85, -1.55], [3.65, -1.75],
      [-2.75, -1.4], [-3.25, -0.6], [-2.75, 0.3],
    ];
    for (const s of staticShadows) {
      const sx = s[0] + (rng() - 0.5) * 0.16;
      const sz = s[1] + (rng() - 0.5) * 0.16;
      if (this.isRoachFloorClear(sx, sz)) candidates.push([sx, sz]);
    }

    // 2. Under / tucked beside floor-level trash piles (classic cockroach hiding spots!)
    const floorTrash = this.trashItems.filter((t) => t.state === 'pile' && t.pos.y < 0.22);
    const sampleCount = Math.min(floorTrash.length, 14);
    for (let i = 0; i < sampleCount; i++) {
      const it = floorTrash[Math.floor(rng() * floorTrash.length)];
      const ang = rng() * Math.PI * 2;
      const edgeR = Math.max(it.halfW, it.halfD) * 0.72;
      const tx = it.pos.x + it.centerOffsetX + Math.cos(ang) * edgeR;
      const tz = it.pos.z + it.centerOffsetZ + Math.sin(ang) * edgeR;
      if (this.isRoachFloorClear(tx, tz)) candidates.push([tx, tz]);
    }

    if (candidates.length === 0) return [fromX, fromZ];

    let best = candidates[0];
    let bestScore = -Infinity;
    for (const c of candidates) {
      const distFromSelf = Math.hypot(c[0] - fromX, c[1] - fromZ);
      if (distFromSelf < 0.35) continue;
      let score = rng() * 0.75;
      if (awayFromPlayer) {
        const distFromPlayer = Math.hypot(c[0] - this.playerPos.x, c[1] - this.playerPos.z);
        score += distFromPlayer * 1.4 - Math.abs(distFromSelf - 1.7) * 0.35;
      } else {
        score -= Math.abs(distFromSelf - 1.25) * 0.85;
      }
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  private disturbRoachesNear(x: number, z: number, radius: number) {
    let startledAny = false;
    for (const r of this.roaches) {
      if (r.state !== 'alive') continue;
      const d = Math.hypot(r.pos.x - x, r.pos.z - z);
      if (d <= radius && r.startleCooldown <= 0) {
        const dest = this.findCoverSpot(r.pos.x, r.pos.z, true);
        r.aiMode = 'fleeing';
        r.targetX = dest[0];
        r.targetZ = dest[1];
        r.moveTimer = 1.6 + Math.random() * 0.9;
        r.hideTimer = 0;
        r.startleCooldown = 1.2;
        startledAny = true;
      }
    }
    if (startledAny) {
      this.sound.playRoachScuttle();
    }
  }

  // === Interactive Entrance Door & Interior Room Doors ===
  private toggleEntranceDoor() {
    this.doorOpen = !this.doorOpen;
    this.sound.playDoorToggle(this.doorOpen);

    if (this.doorOpen && !this.doorRevealedOnce) {
      this.doorRevealedOnce = true;
      const spillLimit = this.actualTotalItems >= 500 ? 6 : 3;
      const doorwayLoose = this.querySpatialGrid(-0.75, 0.55, 2.25, 2.65)
        .filter((it) => it.state === 'pile' && it.pos.z > 2.3 && it.pos.y > 0.72)
        .sort((a, b) => b.pos.y - a.pos.y)
        .slice(0, spillLimit);
      for (const it of doorwayLoose) {
        this.removeFromSpatialGrid(it);
        it.pos.z = Math.min(it.pos.z + 0.3 + Math.random() * 0.2, 3.04);
        it.vel.y = 0.65;
        this.addToSpatialGrid(it);
        this.activeTrashItems.add(it);
      }
      if (doorwayLoose.length > 0) {
        this.recalculatePileSupportsNear(-0.1, 2.55, 1.15);
      }
      this.disturbRoachesNear(-0.1, 2.2, 2.1);
      const valNames = this.valuables.map((v) => v.def.shortJa).join('・');
      this.pushFeedback(
        'info',
        this.actualTotalItems >= 500
          ? `天井まで限界パンパン（全${this.actualTotalItems}個）のゴミ壁が…！`
          : `部屋主の探し物【${valNames}】を誤って捨てないよう注意！`,
        'Rキーでライト点灯 · 探し物はドア外の「拾い物回収BOX」へ',
      );
    }
    this.emitHud();
  }

  private toggleInteriorDoor(door: InteractiveInteriorDoor) {
    door.open = !door.open;
    if (door.id.startsWith('oshiire')) {
      this.sound.playFusumaSlide();
    } else {
      this.sound.playDoorToggle(door.open);
    }
    this.emitHud();
  }

  // === Stuffed Tied Garbage Bag Rip-Open ===
  private ripOpenStuffedBag(bag: StuffedBagInstance) {
    if (bag.opened) return;
    bag.opened = true;
    bag.mesh.visible = false;
    this.openingBag = null;
    this.bagOpenProgress = 0;
    this.lookedStuffedBag = null;

    this.sound.playBagRipOpen();
    this.spawnBurst(bag.pos.x, bag.pos.y + 0.28, bag.pos.z, 0x94a3b8, 12);
    this.spawnBurst(bag.pos.x, bag.pos.y + 0.34, bag.pos.z, 0xfbbf24, 6);

    const bounds = this.apartment.interiorBounds;
    const count = bag.containedItems.length;
    bag.containedItems.forEach((item, idx) => {
      const ang = (idx / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.55;
      const spread = 0.16 + Math.random() * 0.22;
      const sx = THREE.MathUtils.clamp(
        bag.pos.x + Math.cos(ang) * spread,
        bounds.minX + 0.22,
        bounds.maxX - 0.22,
      );
      const sz = THREE.MathUtils.clamp(
        bag.pos.z + Math.sin(ang) * spread,
        bounds.minZ + 0.22,
        bounds.maxZ - 0.22,
      );
      item.state = 'pile';
      item.pos.set(sx, bag.pos.y + 0.22 + idx * 0.14, sz);
      item.vel.set(0, 1.35 + Math.random() * 0.65, 0);
      item.supportY = bag.pos.y;
      item.scaleCurrent = 1;
      this.addToSpatialGrid(item);
      this.activeTrashItems.add(item);
      this.syncItemInstanceTransform(item, true);
    });

    this.recalculatePileSupportsNear(bag.pos.x, bag.pos.z, 1.05);
    this.disturbRoachesNear(bag.pos.x, bag.pos.z, 1.45);
    this.pushFeedback(
      'info',
      `ゴミ袋を開封！中から ${count}個 のゴミが出てきた！`,
      '出てきたゴミを分別して外のゴミ箱へ運ぼう',
    );
    this.emitHud();
  }

  // === First-Person Click-Hold / Click-Stack / RMB-Throw & Pop ===
  private clearHoldThought() {
    this.holdIdleSec = 0;
    if (this.holdThought) {
      this.holdThought = null;
    }
  }

  private holdLookedTrash() {
    if (!this.lookedTrash || this.lookedTrash.state !== 'pile') return;
    if (this.holdingTrash || this.holdingValuable || this.holdingGokijet) return;

    const item = this.lookedTrash;
    const prevX = item.pos.x + item.centerOffsetX;
    const prevZ = item.pos.z + item.centerOffsetZ;
    item.state = 'holding';
    this.lookedTrash = null;
    this.clearHoldThought();

    this.removeFromSpatialGrid(item);
    this.activeTrashItems.delete(item);
    this.syncItemInstanceTransform(item, true);

    const handGrp = this.ensureItemHandGroup(item);
    this.handsRoot.add(handGrp);
    handGrp.position.set(0.02, -0.25, -0.58);
    handGrp.scale.setScalar(0.56);
    this.holdingTrash = item;

    this.sound.playPickup(item.effectiveCategory);
    this.recalculatePileSupportsNear(prevX, prevZ, 0.78);
    this.disturbRoachesNear(prevX, prevZ, 1.05);
    this.emitHud();
  }

  private holdLookedValuable() {
    if (!this.lookedValuable || this.lookedValuable.state !== 'world') return;
    if (this.holdingTrash || this.holdingValuable || this.holdingGokijet) return;

    const val = this.lookedValuable;
    const prevX = val.pos.x;
    const prevZ = val.pos.z;
    val.state = 'holding';
    this.lookedValuable = null;
    this.holdingValuable = val;
    this.clearHoldThought();

    this.handsRoot.add(val.mesh);
    val.mesh.position.set(0.02, -0.24, -0.56);
    val.mesh.scale.setScalar(0.8);

    this.sound.playPickup('nonburnable');
    this.disturbRoachesNear(prevX, prevZ, 1.0);
    this.pushFeedback(
      'valuable',
      `探し物「${val.def.nameJa}」をホールド中！`,
      'ゴミ箱に捨てると即ゲームオーバー！ドア右の「拾い物回収BOX」へ入れよう',
    );
    this.emitHud();
  }

  private holdGokijet() {
    if (this.holdingTrash || this.holdingValuable || this.holdingGokijet) return;
    this.holdingGokijet = true;
    this.lookedGokijet = false;
    this.clearHoldThought();
    this.handsRoot.add(this.gokijet.group);
    this.gokijet.group.scale.setScalar(1.0);
    this.sound.playPickup('nonburnable');
    this.pushFeedback(
      'info',
      'ゴキジェットを装備中',
      '右クリック長押しで噴射 · 左クリックで足元に置く',
    );
    this.emitHud();
  }

  private stackHoldingTrash() {
    if (!this.holdingTrash && !this.holdingValuable) return;
    const capacity = getCarryCapacity(this.skills);
    if (this.heldItems.length >= capacity) {
      this.sound.playWrong();
      this.pushFeedback(
        'info',
        `スタック上限です（最大 ${capacity}個）`,
        '右クリックでスローイングするか、Tabのスキルで所持上限をアップしよう',
      );
      this.emitHud();
      return;
    }

    this.clearHoldThought();

    if (this.holdingValuable) {
      const val = this.holdingValuable;
      this.holdingValuable = null;
      val.state = 'in_hand';
      this.heldItems.push({ entryType: 'valuable', item: val });
      this.activeHandIndex = this.heldItems.length - 1;
      this.sound.playStack();
      this.emitHud();
      return;
    }

    const item = this.holdingTrash!;
    this.holdingTrash = null;
    item.state = 'in_hand';
    this.heldItems.push({ entryType: 'trash', item });
    this.activeHandIndex = this.heldItems.length - 1;
    this.lastStackedCategory = item.effectiveCategory;
    this.sound.playStack();
    this.emitHud();
  }

  private popLastStackedToHold() {
    if (this.holdingTrash || this.holdingValuable || this.holdingGokijet) return;
    if (this.heldItems.length === 0) return;

    const idx = Math.min(this.activeHandIndex, this.heldItems.length - 1);
    const entry = this.heldItems.splice(idx, 1)[0];
    this.activeHandIndex = Math.max(0, Math.min(this.activeHandIndex, this.heldItems.length - 1));
    this.clearHoldThought();

    if (entry.entryType === 'trash') {
      const item = entry.item;
      item.state = 'holding';
      const handGrp = this.ensureItemHandGroup(item);
      this.handsRoot.add(handGrp);
      this.holdingTrash = item;
      this.sound.playPickup(item.effectiveCategory);
    } else {
      const val = entry.item;
      val.state = 'holding';
      this.handsRoot.add(val.mesh);
      this.holdingValuable = val;
      this.sound.playPickup('nonburnable');
    }
    this.emitHud();
  }

  private throwHoldingItem() {
    if (!this.holdingTrash && !this.holdingValuable) return;
    this.updateCrosshairTarget();
    this.clearHoldThought();

    const camForward = this._vecC
      .set(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .normalize();

    if (this.holdingTrash) {
      const item = this.holdingTrash;
      this.holdingTrash = null;

      if (this.lookedBin) {
        this.tryDropSpecificTrashIntoBin(item, this.lookedBin);
        return;
      }

      const handGrp = this.ensureItemHandGroup(item);
      handGrp.getWorldPosition(this._vecA);
      this.scene.add(handGrp);
      handGrp.position.copy(this._vecA);
      handGrp.scale.setScalar(0.92);

      item.state = 'thrown';
      item.pos.copy(this._vecA);
      item.vel.set(
        camForward.x * 7.6,
        Math.max(camForward.y * 7.6 + 1.85, 0.8),
        camForward.z * 7.6,
      );
      this.activeTrashItems.add(item);
      this.sound.playStack();
      this.emitHud();
      return;
    }

    if (this.holdingValuable) {
      const val = this.holdingValuable;
      this.holdingValuable = null;

      if (this.lookedKeepsakeBox) {
        this.tryDropValuableIntoKeepsakeBox(val);
        return;
      }
      if (this.lookedBin) {
        this.tryDropValuableIntoBin(val, this.lookedBin);
        return;
      }

      val.mesh.getWorldPosition(this._vecA);
      this.scene.add(val.mesh);
      val.mesh.position.copy(this._vecA);
      val.mesh.scale.setScalar(0.95);

      val.state = 'thrown';
      val.pos.copy(this._vecA);
      val.vel.set(
        camForward.x * 6.9,
        Math.max(camForward.y * 6.9 + 1.75, 0.7),
        camForward.z * 6.9,
      );
      this.sound.playStack();
      this.emitHud();
    }
  }

  private tryDropSpecificTrashIntoBin(item: TrashInstance, targetBin: TrashCategory) {
    const handGrp = this.ensureItemHandGroup(item);
    handGrp.getWorldPosition(this._vecA);
    this.scene.add(handGrp);
    handGrp.position.copy(this._vecA);
    handGrp.scale.setScalar(0.95);

    const binPos = this.stationPositions.get(targetBin);
    if (!binPos) return;

    const autoSortActive = this.skillTimers.autoSort.activeRem > 0;
    const isCorrect = autoSortActive || item.effectiveCategory === targetBin;
    item.state = 'flying_in';
    item.flyStart.copy(this._vecA);
    item.flyEnd.set(binPos.x, 0.84, binPos.z);
    item.flyProgress = 0;
    item.flyDuration = isCorrect ? 0.26 : 0.23;
    item.flyTargetBin = targetBin;
    item.flyCreditBin = autoSortActive ? item.effectiveCategory : targetBin;
    item.flyIsCorrect = isCorrect;
    this.activeTrashItems.add(item);

    this.emitHud();
  }

  private tryDropValuableIntoKeepsakeBox(val: ValuableInstance) {
    val.mesh.getWorldPosition(this._vecA);
    this.scene.add(val.mesh);
    val.mesh.position.copy(this._vecA);
    val.mesh.scale.setScalar(0.95);

    val.state = 'flying_to_box';
    val.flyStart.copy(this._vecA);
    val.flyEnd.set(
      this.apartment.keepsakeBoxPos.x,
      this.apartment.keepsakeBoxPos.y + 0.36,
      this.apartment.keepsakeBoxPos.z,
    );
    val.flyProgress = 0;
    val.flyDuration = 0.3;
    this.emitHud();
  }

  private tryDropValuableIntoBin(val: ValuableInstance, targetBin: TrashCategory) {
    const binPos = this.stationPositions.get(targetBin);
    if (!binPos) return;
    val.mesh.getWorldPosition(this._vecA);
    this.scene.add(val.mesh);
    val.mesh.position.copy(this._vecA);
    val.mesh.scale.setScalar(0.95);

    val.state = 'flying_to_bin';
    val.flyStart.copy(this._vecA);
    val.flyEnd.set(binPos.x, 0.84, binPos.z);
    val.flyProgress = 0;
    val.flyDuration = 0.26;
    this.emitHud();
  }

  private triggerOwnerRageGameOver(val: ValuableInstance) {
    val.state = 'trashed';
    val.mesh.visible = false;
    this.phase = 'gameover';
    this.isSpraying = false;
    this.openingBag = null;
    this.bagOpenProgress = 0;
    this.gameOverItemNameJa = val.def.nameJa;
    this.gameOverReasonJa = val.def.angryLineJa;

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.sound.playOwnerRageGameOver();
    this.spawnBurst(val.flyEnd.x, val.flyEnd.y, val.flyEnd.z, 0xef4444, 22);
    this.emitHud();
  }

  private tryDropStackedIntoBin(targetBin: TrashCategory) {
    if (this.heldItems.length === 0) {
      this.pushFeedback(
        'info',
        'ゴミを持っていません',
        '左クリック長押しでホールドして運ぶか、ホールド中に右クリックでスタックしよう',
      );
      this.emitHud();
      return;
    }
    const idx = Math.min(this.activeHandIndex, this.heldItems.length - 1);
    const entry = this.heldItems.splice(idx, 1)[0];
    this.activeHandIndex = Math.max(0, Math.min(this.activeHandIndex, this.heldItems.length - 1));
    if (entry.entryType === 'trash') {
      this.tryDropSpecificTrashIntoBin(entry.item, targetBin);
    } else {
      this.tryDropValuableIntoBin(entry.item, targetBin);
    }
  }

  private tryDropStackedIntoKeepsakeBox() {
    if (this.heldItems.length === 0) {
      this.pushFeedback(
        'valuable',
        '拾い物回収BOX（探し物専用）',
        '玄関ドアの張り紙に書かれた探し物を見つけたらここに入れよう',
      );
      this.emitHud();
      return;
    }
    let idx = Math.min(this.activeHandIndex, this.heldItems.length - 1);
    if (this.heldItems[idx].entryType !== 'valuable') {
      const anyValIdx = this.heldItems.findIndex((e) => e.entryType === 'valuable');
      if (anyValIdx === -1) {
        this.sound.playWrong();
        this.pushFeedback(
          'info',
          '拾い物回収BOXにはゴミを入れられません',
          'ここは部屋主の「探し物」専用ボックスです',
        );
        this.emitHud();
        return;
      }
      idx = anyValIdx;
    }
    const entry = this.heldItems.splice(idx, 1)[0];
    this.activeHandIndex = Math.max(0, Math.min(this.activeHandIndex, this.heldItems.length - 1));
    if (entry.entryType === 'valuable') {
      this.tryDropValuableIntoKeepsakeBox(entry.item);
    }
  }

  private clampDropPoint(rawX: number, rawZ: number): [number, number] {
    if (this.playerPos.z <= 2.8) {
      const b = this.apartment.interiorBounds;
      return [
        THREE.MathUtils.clamp(rawX, b.minX + 0.18, b.maxX - 0.18),
        THREE.MathUtils.clamp(rawZ, b.minZ + 0.18, b.maxZ - 0.18),
      ];
    }
    return [
      THREE.MathUtils.clamp(rawX, -4.8, 4.8),
      THREE.MathUtils.clamp(rawZ, 3.02, 5.55),
    ];
  }

  private dropTrashToFloor(item: TrashInstance, offsetScale = 0.72) {
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const [dropX, dropZ] = this.clampDropPoint(
      this.playerPos.x + forwardX * offsetScale + (Math.random() - 0.5) * 0.12,
      this.playerPos.z + forwardZ * offsetScale + (Math.random() - 0.5) * 0.12,
    );

    this.releaseItemHandGroup(item);
    item.state = 'pile';
    item.pos.set(dropX, Math.max(this.playerFeetY + 0.52, 0.45), dropZ);
    item.vel.set(0, -0.5, 0);
    item.scaleCurrent = 1;
    this.addToSpatialGrid(item);
    this.activeTrashItems.add(item);
    this.recalculatePileSupportsNear(dropX, dropZ, 0.85);
    this.syncItemInstanceTransform(item, true);
    this.emitHud();
  }

  private dropValuableToFloor(val: ValuableInstance) {
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const [dx, dz] = this.clampDropPoint(
      this.playerPos.x + forwardX * 0.68,
      this.playerPos.z + forwardZ * 0.68,
    );
    const aptY = this.apartment.getApartmentSupportY(dx, dz, this.playerFeetY + 0.25, 0.1);
    const furnY = this.getFurnitureSurfaceY(dx, dz, 0.1, aptY) ?? aptY;
    const dy = Math.max(aptY, furnY);

    this.scene.add(val.mesh);
    val.state = 'world';
    val.pos.set(dx, dy + 0.015, dz);
    val.mesh.position.copy(val.pos);
    val.mesh.rotation.set(0, val.baseRotY, 0);
    val.mesh.scale.setScalar(1.0);
    this.emitHud();
  }

  private dropStackedItemToFloor() {
    if (this.heldItems.length === 0) return;
    const idx = Math.min(this.activeHandIndex, this.heldItems.length - 1);
    const entry = this.heldItems.splice(idx, 1)[0];
    this.activeHandIndex = Math.max(0, Math.min(this.activeHandIndex, this.heldItems.length - 1));
    if (entry.entryType === 'trash') {
      this.dropTrashToFloor(entry.item);
    } else {
      this.dropValuableToFloor(entry.item);
    }
  }

  private dropGokijetToWorld() {
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const [dx, dz] = this.clampDropPoint(
      this.playerPos.x + forwardX * 0.68,
      this.playerPos.z + forwardZ * 0.68,
    );
    let dy = 0;
    if (Math.abs(dx - -1.12) < 0.34 && Math.abs(dz - 3.28) < 0.3) {
      dy = 0.34;
    } else {
      const aptY = this.apartment.getApartmentSupportY(dx, dz, this.playerFeetY + 0.25, 0.08);
      const furnY = this.getFurnitureSurfaceY(dx, dz, 0.08, aptY) ?? aptY;
      dy = Math.max(aptY, furnY);
    }

    this.scene.add(this.gokijet.group);
    this.gokijetPos.set(dx, dy, dz);
    this.gokijet.group.position.copy(this.gokijetPos);
    this.gokijet.group.rotation.set(0, this.yaw, 0);
    this.gokijet.group.scale.setScalar(1.15);
    this.emitHud();
  }

  private checkStageClear() {
    if (this.phase !== 'playing') return;
    const roachesLeft = this.roaches.filter((r) => r.state === 'alive').length;
    const valuablesLeft = this.valuables.filter((v) => v.state !== 'recovered').length;
    const stainsLeft = this.stains.filter((s) => !s.cleaned).length;

    if (
      this.clearedItems >= this.actualTotalItems &&
      roachesLeft === 0 &&
      valuablesLeft === 0 &&
      stainsLeft === 0
    ) {
      for (const cat of this.stage.activeCategories) {
        const remVol = this.binFillVolume.get(cat) ?? 0;
        if (remVol > 0) {
          this.sealBagAndAwardSp(cat, remVol >= 40);
          this.binFillVolume.set(cat, 0);
          this.stations.get(cat)?.setFillRatio(0);
        }
      }
      this.phase = 'cleared';
      this.isSpraying = false;
      this.isCleaningAction = false;
      this.openingBag = null;
      this.bagOpenProgress = 0;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.sound.playStageClear();
      this.spawnBurst(this.playerPos.x, this.playerPos.y, this.playerPos.z - 1, 0xfacc15, 22);
      this.pushFeedback(
        'bag_full',
        '完全清掃完了！ゴミ・探し物・ゴキブリ・汚れすべてピカピカ！',
        '獲得したスキルポイントで次の案件に向けて強化しよう',
      );
      this.emitHud();
    } else if (this.clearedItems >= this.actualTotalItems && valuablesLeft > 0) {
      this.pushFeedback(
        'valuable',
        `ゴミ分別完了！残り探し物 ${valuablesLeft}個 を回収BOXへ！`,
        'ドア外の「拾い物回収BOX」に入れると清掃完了に近づきます',
      );
      this.emitHud();
    } else if (this.clearedItems >= this.actualTotalItems && roachesLeft > 0) {
      this.pushFeedback(
        'info',
        `ゴミ分別完了！残りゴキブリ ${roachesLeft}匹 を退治しよう`,
        'ドア外のゴキジェットを左クリックで装備、右クリック長押しで噴射！',
      );
      this.emitHud();
    } else if (
      this.clearedItems >= this.actualTotalItems &&
      valuablesLeft === 0 &&
      roachesLeft === 0 &&
      stainsLeft > 0
    ) {
      this.pushFeedback(
        'info',
        `ゴミ・探し物・害虫クリア！残り汚れ ${stainsLeft}箇所 を落とそう`,
        '廊下の「清掃ツールキット」を取って壁・床の汚れを掃除すると完全クリア！',
      );
      this.emitHud();
    }
  }

  private resolveItemArrival(item: TrashInstance) {
    const bin = item.flyTargetBin!;
    const creditBin = item.flyCreditBin ?? bin;
    const binPos = this.stationPositions.get(bin)!;
    const creditStation = this.stations.get(creditBin) ?? this.stations.get(bin)!;

    if (item.flyIsCorrect) {
      item.state = 'sorted';
      this.releaseItemHandGroup(item);
      this.activeTrashItems.delete(item);
      this.syncItemInstanceTransform(item, true);

      this.clearedItems += 1;
      this.correctCount += 1;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      this.sound.playCorrect(this.combo);
      this.spawnBurst(binPos.x, 0.84, binPos.z, CATEGORY_META[creditBin].colorNum, 10);
      this.triggerSortPopup('success');

      const prevVol = this.binFillVolume.get(creditBin) ?? 0;
      let nextVol = prevVol + item.def.volume;

      while (nextVol >= BAG_VOLUME_CAPACITY) {
        nextVol -= BAG_VOLUME_CAPACITY;
        this.sealBagAndAwardSp(creditBin);
      }
      this.binFillVolume.set(creditBin, nextVol);
      creditStation.setFillRatio(nextVol / BAG_VOLUME_CAPACITY);

      if (this.clearedItems >= this.actualTotalItems) {
        this.checkStageClear();
      }
    } else {
      this.combo = 0;
      this.mistakeCount += 1;
      this.sound.playWrong();
      this.spawnBurst(binPos.x, 0.84, binPos.z, 0xef4444, 8);
      this.triggerSortPopup('miss');

      item.state = 'bouncing_back';
      item.flyStart.copy(item.pos);
      const landX = THREE.MathUtils.clamp(binPos.x + (Math.random() - 0.5) * 0.5, -4.5, 4.5);
      const landZ = 3.85 + Math.random() * 0.25;
      item.flyEnd.set(landX, 0, landZ);
      item.supportY = 0;
      item.flyProgress = 0;
      item.flyDuration = 0.36;
    }

    this.emitHud();
  }

  private triggerSortPopup(kind: 'success' | 'miss') {
    this.sortPopupCounter += 1;
    this.sortPopup = { id: this.sortPopupCounter, kind };
    this.sortPopupTimer = 0.9;
  }

  private sealBagAndAwardSp(category: TrashCategory, grantSp = true) {
    const prevCount = this.binSealedCount.get(category) ?? 0;
    this.binSealedCount.set(category, prevCount + 1);
    this.totalBagsSealed += 1;

    const spGain = grantSp ? 1 + this.skills.spBonus : 0;
    if (spGain > 0) {
      this.skillPoints += spGain;
      this.saveData = {
        ...this.saveData,
        skillPoints: this.skillPoints,
      };
      persistSave(this.saveData);
    }

    const start = (this.stationPositions.get(category) ?? new THREE.Vector3(0, 0, 4.9)).clone();
    start.y = 0.55;
    const bagMesh = this.factory.createSealedBag(category);
    bagMesh.position.copy(start);
    this.scene.add(bagMesh);
    this.sealedBags.push(bagMesh);

    const idx = this.totalBagsSealed - 1;
    const col = idx % 5;
    const layer = Math.floor(idx / 5);
    const end = new THREE.Vector3(-2.28 - col * 0.48, layer * 0.4, 3.24);
    this.sealedBagFlights.push({ mesh: bagMesh, start, end, progress: 0 });

    this.sound.playBagSealed();
    this.spawnBurst(start.x, 0.85, start.z, 0xfacc15, 14);
  }

  private spawnBurst(x: number, y: number, z: number, hexColor: number, count: number) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.36 + Math.random() * 0.28;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      p.mesh.scale.setScalar(1);
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(hexColor);
      mat.emissive.setHex(hexColor);
      mat.emissiveIntensity = 0.45;
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 1.9;
      p.vel.set(Math.cos(ang) * spd, 1.4 + Math.random() * 2.0, Math.sin(ang) * spd);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private pushFeedback(type: FeedbackToast['type'], message: string, subMessage?: string) {
    this.feedbackCounter += 1;
    this.feedback = { id: this.feedbackCounter, type, message, subMessage };
    this.feedbackTimer =
      type === 'wrong' || type === 'bag_full' || type === 'valuable' ? 3.2 : 2.1;
  }

  // === Input Events ===
  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handlePointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.isPointerLocked) {
      this.keysPressed.clear();
    }
    this.emitHud();
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.phase === 'title' || this.phase === 'gameover' || this.uiModalOpen) return;

    const handsFree = !this.holdingTrash && !this.holdingValuable && !this.holdingGokijet;

    if (e.button === 0) {
      if (this.phase === 'playing') {
        this.updateCrosshairTarget();

        if (this.cleaningMode) {
          if (this.lookedDoor) {
            this.toggleEntranceDoor();
          } else if (this.lookedInteriorDoor) {
            this.toggleInteriorDoor(this.lookedInteriorDoor);
          } else if (this.lookedCleaningDock) {
            this.exitCleaningMode();
          } else {
            this.isCleaningAction = true;
            if (this.lookedStain && this.lookedStainBlocked) {
              this.sound.playWrong();
              this.pushFeedback(
                'wrong',
                'ゴミをどかしてから掃除しよう！',
                '汚れの上にあるゴミやゴミ袋を先に片付けてください（Fキーで片付けモードへ）',
              );
              this.cleanHintCooldown = 1.4;
            }
            this.emitHud();
          }
        } else if (this.holdingTrash || this.holdingValuable) {
          // While holding trash/valuable: second LMB click stacks it cleanly (or drops into bin/box if stack is full)
          const capacity = getCarryCapacity(this.skills);
          if (this.heldItems.length < capacity) {
            this.stackHoldingTrash();
          } else if (this.holdingTrash && this.lookedBin) {
            const item = this.holdingTrash;
            this.holdingTrash = null;
            this.clearHoldThought();
            this.tryDropSpecificTrashIntoBin(item, this.lookedBin);
          } else if (this.holdingValuable && this.lookedKeepsakeBox) {
            const val = this.holdingValuable;
            this.holdingValuable = null;
            this.clearHoldThought();
            this.tryDropValuableIntoKeepsakeBox(val);
          } else {
            this.stackHoldingTrash();
          }
        } else if (this.holdingGokijet) {
          if (this.lookedDoor) {
            this.toggleEntranceDoor();
          } else if (this.lookedInteriorDoor) {
            this.toggleInteriorDoor(this.lookedInteriorDoor);
          } else {
            this.holdingGokijet = false;
            this.isSpraying = false;
            this.dropGokijetToWorld();
          }
        } else if (handsFree) {
          if (this.lookedDoor) {
            this.toggleEntranceDoor();
          } else if (this.lookedInteriorDoor) {
            this.toggleInteriorDoor(this.lookedInteriorDoor);
          } else if (this.lookedToolkit) {
            this.enterCleaningMode();
          } else if (this.lookedStuffedBag && !this.lookedStuffedBag.opened) {
            this.openingBag = this.lookedStuffedBag;
            this.bagOpenProgress = 0;
            this.bagRustleAcc = 0;
            this.sound.playBagRustle();
            this.emitHud();
          } else if (this.lookedValuable) {
            this.holdLookedValuable();
          } else if (this.lookedGokijet) {
            this.holdGokijet();
          } else if (this.lookedTrash) {
            this.holdLookedTrash();
          } else if (this.lookedKeepsakeBox && this.heldItems.length > 0) {
            this.tryDropStackedIntoKeepsakeBox();
          } else if (this.lookedBin && this.heldItems.length > 0) {
            this.tryDropStackedIntoBin(this.lookedBin);
          } else if (this.lookedStain) {
            this.pushFeedback(
              'info',
              `${this.lookedStain.def.nameJa}を発見！`,
              '玄関外（廊下左）の「清掃ツールキット」を取ると掃除できます',
            );
            this.emitHud();
          }
        }
      }
      if (!this.isPointerLocked) {
        this.isDragLooking = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.dragLookMoved = 0;
        this.requestPointerLockSafe();
      }
      return;
    }

    if (e.button === 2 && this.phase === 'playing') {
      e.preventDefault();
      if (this.cleaningMode) {
        return;
      }
      if (this.holdingGokijet) {
        this.isSpraying = true;
        this.emitHud();
      } else if (this.holdingTrash || this.holdingValuable) {
        // Throw actively held item forward along camera aim!
        this.throwHoldingItem();
      } else if (this.heldItems.length > 0) {
        // Empty-handed RMB: pop last stacked item into active Hold (rapid RMB = pop & throw chain!)
        this.popLastStackedToHold();
      }
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase === 'title' || this.phase === 'gameover' || this.uiModalOpen) return;

    if (this.isPointerLocked) {
      const sens = 0.0022;
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.28, 1.24);
      this.applyCameraTransform();
    } else if (this.isDragLooking) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.dragLookMoved += Math.abs(dx) + Math.abs(dy);
      const sens = 0.0042;
      this.yaw -= dx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.28, 1.24);
      this.applyCameraTransform();
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.isDragLooking = false;
      if (this.isCleaningAction) {
        this.isCleaningAction = false;
        this.emitHud();
      }
      if (this.openingBag) {
        this.openingBag.mesh.scale.setScalar(1);
        this.openingBag = null;
        this.bagOpenProgress = 0;
        this.emitHud();
      }
    }
    if (e.button === 2) {
      if (this.isSpraying) {
        this.isSpraying = false;
        this.emitHud();
      }
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    if (this.cleaningMode) {
      const curIdx = CLEANING_TOOL_ORDER.indexOf(this.activeCleaningTool);
      const nextIdx =
        (curIdx + dir + CLEANING_TOOL_ORDER.length) % CLEANING_TOOL_ORDER.length;
      this.selectCleaningTool(CLEANING_TOOL_ORDER[nextIdx]);
      return;
    }
    if (this.heldItems.length <= 1) return;
    this.selectHandSlot(this.activeHandIndex + dir);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.uiModalOpen) return;
    this.keysPressed.add(e.code);

    if (this.phase === 'title' || this.phase === 'gameover') return;

    // R key: Always toggle Headlamp ON / OFF (Shift also toggles outside Cleaning Mode)
    if (
      (e.code === 'KeyR' ||
        (!this.cleaningMode && (e.code === 'ShiftLeft' || e.code === 'ShiftRight'))) &&
      !e.repeat
    ) {
      this.toggleHeadlamp();
      return;
    }

    // Space: Jump (climb onto trash mountains & loft stairs!)
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.isGrounded) {
        this.playerVelY = 5.35;
        this.isGrounded = false;
        this.sound.playJump();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    // Z / X / C Keys: Activate Timed Skills in BOTH Normal & Cleaning Modes!
    if (!e.repeat && (e.code === 'KeyZ' || e.code === 'KeyX' || e.code === 'KeyC')) {
      const sIdx = e.code === 'KeyZ' ? 0 : e.code === 'KeyX' ? 1 : 2;
      const skillId = ACTIVE_SKILL_ORDER[sIdx];
      if (skillId) {
        this.activateSkill(skillId);
      }
      return;
    }

    // Cleaning Mode: 1-5 switch tools, Shift+1-3 triggers skills, F/G exits Cleaning Mode
    if (this.cleaningMode) {
      if (!e.repeat && /^Digit[1-5]$/.test(e.code)) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        if (e.shiftKey) {
          const skillId = ACTIVE_SKILL_ORDER[idx];
          if (skillId) this.activateSkill(skillId);
        } else {
          const toolId = CLEANING_TOOL_ORDER[idx];
          if (toolId) this.selectCleaningTool(toolId);
        }
        return;
      }
      if (!e.repeat && (e.code === 'KeyF' || e.code === 'KeyG')) {
        this.exitCleaningMode();
        return;
      }
      if (!e.repeat && e.code === 'KeyE') {
        if (this.lookedDoor) {
          this.toggleEntranceDoor();
        } else if (this.lookedInteriorDoor) {
          this.toggleInteriorDoor(this.lookedInteriorDoor);
        } else if (this.lookedCleaningDock) {
          this.exitCleaningMode();
        }
        return;
      }
      return;
    }

    // Normal Mode: 1 - 9 Keys Activate Timed Skills
    if (!e.repeat && /^Digit[1-9]$/.test(e.code)) {
      const idx = Number(e.code.replace('Digit', '')) - 1;
      const skillId = ACTIVE_SKILL_ORDER[idx];
      if (skillId) {
        this.activateSkill(skillId);
      }
      return;
    }

    if (e.code === 'KeyQ') {
      this.selectHandSlot(this.activeHandIndex - 1);
    } else if (e.code === 'KeyE') {
      if (this.lookedDoor) {
        this.toggleEntranceDoor();
      } else if (this.lookedInteriorDoor) {
        this.toggleInteriorDoor(this.lookedInteriorDoor);
      } else if (this.lookedToolkit) {
        this.enterCleaningMode();
      } else if (this.lookedKeepsakeBox && this.heldItems.length > 0) {
        this.tryDropStackedIntoKeepsakeBox();
      } else if (this.lookedBin && this.heldItems.length > 0) {
        this.tryDropStackedIntoBin(this.lookedBin);
      } else {
        this.selectHandSlot(this.activeHandIndex + 1);
      }
    } else if (e.code === 'KeyG') {
      this.dropStackedItemToFloor();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglError = 'WebGLコンテキストが中断されました。復帰を待機中…';
    this.emitHud();
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.emitHud();
  };

  private applyCameraTransform() {
    this._euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
    this.camera.position.copy(this.playerPos);
  }

  private updateCrosshairTarget() {
    if (this.phase !== 'playing') {
      this.lookedTrash = null;
      this.lookedStuffedBag = null;
      this.lookedValuable = null;
      this.lookedKeepsakeBox = false;
      this.lookedBin = null;
      this.lookedGokijet = false;
      this.lookedRoach = null;
      this.lookedDoor = false;
      this.lookedInteriorDoor = null;
      this.lookedToolkit = false;
      this.lookedCleaningDock = false;
      this.lookedStain = null;
      this.lookedStainBlocked = false;
      return;
    }

    const reach = getInteractReach(this.skills);
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    this.raycaster.far = reach;

    let bestDist = Infinity;
    let nextBin: TrashCategory | null = null;
    let nextTrash: TrashInstance | null = null;
    let nextBag: StuffedBagInstance | null = null;
    let nextValuable: ValuableInstance | null = null;
    let nextKeepsakeBox = false;
    let nextGokijet = false;
    let nextRoach: RoachInstance | null = null;
    let nextDoor = false;
    let nextInteriorDoor: InteractiveInteriorDoor | null = null;
    let nextToolkit = false;
    let nextCleaningDock = false;
    let nextStain: StainInstance | null = null;

    const resetNonWinner = () => {
      nextBin = null;
      nextTrash = null;
      nextBag = null;
      nextValuable = null;
      nextKeepsakeBox = false;
      nextGokijet = false;
      nextRoach = null;
      nextDoor = false;
      nextInteriorDoor = null;
      nextToolkit = false;
      nextCleaningDock = false;
      nextStain = null;
    };

    // 0A. Entrance Door (also occludes interior items when closed!)
    const doorHits = this.raycaster.intersectObjects(this.apartment.doorHitMeshes, false);
    if (doorHits.length > 0 && doorHits[0].distance < bestDist) {
      bestDist = doorHits[0].distance;
      resetNonWinner();
      nextDoor = true;
    }

    // 0B. Interior Room Doors (Oshiire Fusuma, Bathroom, Toilet)
    for (const idoor of this.apartment.interiorDoors) {
      const hits = this.raycaster.intersectObjects(idoor.hitMeshes, false);
      if (hits.length > 0 && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
        resetNonWinner();
        nextInteriorDoor = idoor;
      }
    }

    if (this.cleaningMode) {
      // Cleaning Mode: Dock pad (to return kit) + interactive stains only (prevents accidental trash pickup!)
      const dockHits = this.raycaster.intersectObjects(this.apartment.cleaningDockProxies, false);
      if (dockHits.length > 0 && dockHits[0].distance < bestDist) {
        bestDist = dockHits[0].distance;
        resetNonWinner();
        nextCleaningDock = true;
      }

      if (this.stainHitMeshes.length > 0) {
        const stainHits = this.raycaster.intersectObjects(this.stainHitMeshes, false);
        for (const h of stainHits) {
          if (h.distance >= bestDist) break;
          const sid = h.object.userData.stainId as number | undefined;
          if (sid === undefined) continue;
          const st = this.stains[sid];
          if (st && !st.cleaned) {
            bestDist = h.distance;
            resetNonWinner();
            nextStain = st;
            break;
          }
        }
      }
    } else {
      // Normal Sorting Mode
      // 1. Outdoor sorting bins
      const binHits = this.raycaster.intersectObjects(this.binProxies, false);
      if (binHits.length > 0 && binHits[0].distance < bestDist) {
        bestDist = binHits[0].distance;
        resetNonWinner();
        nextBin = binHits[0].object.userData.binCategory as TrashCategory;
      }

      // 1B. Outdoor Keepsake Recovery Box (拾い物回収BOX)
      const boxHits = this.raycaster.intersectObjects(this.apartment.keepsakeBoxProxies, false);
      if (boxHits.length > 0 && boxHits[0].distance < bestDist) {
        bestDist = boxHits[0].distance;
        resetNonWinner();
        nextKeepsakeBox = true;
      }

      // 1C. Outdoor Cleaning Toolkit Caddy
      if (this.cleaningToolkitGroup.visible) {
        const kitHits = this.raycaster.intersectObjects(this.cleaningToolkitMeshes, false);
        if (kitHits.length > 0 && kitHits[0].distance < bestDist) {
          bestDist = kitHits[0].distance;
          resetNonWinner();
          nextToolkit = true;
        }
      }

      // 2. Outdoor Gokijet spray can
      if (!this.holdingGokijet) {
        const gokiHits = this.raycaster.intersectObjects(this.gokijetMeshes, false);
        if (gokiHits.length > 0 && gokiHits[0].distance < bestDist) {
          bestDist = gokiHits[0].distance;
          resetNonWinner();
          nextGokijet = true;
        }
      }

      // 3. Living cockroaches
      const roachHits = this.raycaster.intersectObjects(this.roachMeshes, false);
      for (const h of roachHits) {
        if (h.distance >= bestDist) break;
        const rid = h.object.userData.roachId as number | undefined;
        if (rid === undefined) continue;
        const r = this.roaches[rid];
        if (r && r.state === 'alive') {
          bestDist = h.distance;
          resetNonWinner();
          nextRoach = r;
          break;
        }
      }

      const handsFree = !this.holdingTrash && !this.holdingValuable && !this.holdingGokijet;

      // 4. Room-Owner Lost Valuables
      if (handsFree && this.valuableHitMeshes.length > 0) {
        const valHits = this.raycaster.intersectObjects(this.valuableHitMeshes, false);
        for (const h of valHits) {
          if (h.distance >= bestDist) break;
          const vid = h.object.userData.valuableId as number | undefined;
          if (vid === undefined) continue;
          const v = this.valuables[vid];
          if (v && v.state === 'world') {
            bestDist = h.distance;
            resetNonWinner();
            nextValuable = v;
            break;
          }
        }
      }

      // 5. Stuffed Tied Garbage Bags
      if (handsFree && this.stuffedBagHitMeshes.length > 0) {
        const bagHits = this.raycaster.intersectObjects(this.stuffedBagHitMeshes, false);
        for (const h of bagHits) {
          if (h.distance >= bestDist) break;
          const bid = h.object.userData.stuffedBagId as number | undefined;
          if (bid === undefined) continue;
          const b = this.stuffedBags[bid];
          if (b && !b.opened) {
            bestDist = h.distance;
            resetNonWinner();
            nextBag = b;
            break;
          }
        }
      }

      // 6. Spatial-grid exact Box3 raycast against nearby loose trash
      if (handsFree) {
        const ray = this.raycaster.ray;
        const queryR = reach + 0.55;
        const nearby = this.querySpatialGrid(
          this.camera.position.x - queryR,
          this.camera.position.x + queryR,
          this.camera.position.z - queryR,
          this.camera.position.z + queryR,
        );
        for (let i = 0; i < nearby.length; i++) {
          const item = nearby[i];
          if (item.state !== 'pile') continue;
          const cx = item.pos.x + item.centerOffsetX;
          const cz = item.pos.z + item.centerOffsetZ;
          this._rayBox.min.set(cx - item.halfW * 0.96, item.pos.y, cz - item.halfD * 0.96);
          this._rayBox.max.set(cx + item.halfW * 0.96, item.pos.y + item.exactHeight, cz + item.halfD * 0.96);
          const hit = ray.intersectBox(this._rayBox, this._rayHitPt);
          if (hit) {
            const d = this.camera.position.distanceTo(hit);
            if (d <= reach && d < bestDist) {
              bestDist = d;
              resetNonWinner();
              nextTrash = item;
            }
          }
        }
      }

      // 7. Inspect exposed stains even in Normal Mode (so player notices stains & grabs the toolkit)
      if (handsFree && this.stainHitMeshes.length > 0) {
        const stainHits = this.raycaster.intersectObjects(this.stainHitMeshes, false);
        for (const h of stainHits) {
          if (h.distance >= bestDist) break;
          const sid = h.object.userData.stainId as number | undefined;
          if (sid === undefined) continue;
          const st = this.stains[sid];
          if (st && !st.cleaned) {
            bestDist = h.distance;
            resetNonWinner();
            nextStain = st;
            break;
          }
        }
      }
    }

    const nextStainBlocked = nextStain ? this.isStainBlockedByTrash(nextStain) : false;

    const prevTrash = this.lookedTrash;
    const changed =
      nextTrash !== this.lookedTrash ||
      nextBag !== this.lookedStuffedBag ||
      nextValuable !== this.lookedValuable ||
      nextKeepsakeBox !== this.lookedKeepsakeBox ||
      nextBin !== this.lookedBin ||
      nextGokijet !== this.lookedGokijet ||
      nextRoach !== this.lookedRoach ||
      nextDoor !== this.lookedDoor ||
      nextInteriorDoor !== this.lookedInteriorDoor ||
      nextToolkit !== this.lookedToolkit ||
      nextCleaningDock !== this.lookedCleaningDock ||
      nextStain !== this.lookedStain ||
      nextStainBlocked !== this.lookedStainBlocked;

    this.lookedTrash = nextTrash;
    this.lookedStuffedBag = nextBag;
    this.lookedValuable = nextValuable;
    this.lookedKeepsakeBox = nextKeepsakeBox;
    this.lookedBin = nextBin;
    this.lookedGokijet = nextGokijet;
    this.lookedRoach = nextRoach;
    this.lookedDoor = nextDoor;
    this.lookedInteriorDoor = nextInteriorDoor;
    this.lookedToolkit = nextToolkit;
    this.lookedCleaningDock = nextCleaningDock;
    this.lookedStain = nextStain;
    this.lookedStainBlocked = nextStainBlocked;

    if (prevTrash !== nextTrash) {
      if (prevTrash && prevTrash.state === 'pile') this.activeTrashItems.add(prevTrash);
      if (nextTrash && nextTrash.state === 'pile') this.activeTrashItems.add(nextTrash);
    }

    for (const [cat, st] of this.stations.entries()) {
      st.setHighlight(cat === nextBin);
    }

    if (changed) {
      this.emitHud();
    }
  }

  // === Main Animation Loop (Modern performance.now() timing — zero deprecated THREE.Clock) ===
  private startLoop() {
    this.loopStartMs = performance.now();
    this.lastFrameMs = this.loopStartMs;
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(Math.max((now - this.lastFrameMs) / 1000, 0), 0.05);
      this.lastFrameMs = now;
      const elapsed = (now - this.loopStartMs) / 1000;

      this.updateSimulation(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateSimulation(dt: number, elapsed: number) {
    // 1. Timer, Active Skill Duration/Cooldowns & feedback fade
    if (this.phase === 'playing' && !this.uiModalOpen) {
      this.elapsedSec += dt;

      let skillStateChanged = false;
      for (const sid of ACTIVE_SKILL_ORDER) {
        const timer = this.skillTimers[sid];
        if (timer.activeRem > 0) {
          timer.activeRem -= dt;
          if (timer.activeRem <= 0) {
            timer.activeRem = 0;
            const lv = this.skills[sid];
            const spec = ACTIVE_SKILL_SPECS[sid][lv];
            timer.cooldownRem = spec?.cooldownSec ?? 12;
            skillStateChanged = true;

            if (sid === 'colorSense') {
              this.applyColorSenseVisuals();
            } else if (sid === 'magnet') {
              this.magnetTargetCategory = null;
              // Gently drop any items still mid-suction back into pile
              for (const item of Array.from(this.activeTrashItems)) {
                if (item.state === 'magnet_pulling') {
                  this.releaseItemHandGroup(item);
                  item.state = 'pile';
                  item.vel.set(0, -0.4, 0);
                  item.scaleCurrent = 1;
                  this.addToSpatialGrid(item);
                  this.recalculatePileSupportsNear(item.pos.x, item.pos.z, 0.7);
                  this.syncItemInstanceTransform(item, true);
                }
              }
            }
          }
        } else if (timer.cooldownRem > 0) {
          timer.cooldownRem = Math.max(0, timer.cooldownRem - dt);
          if (timer.cooldownRem === 0) {
            skillStateChanged = true;
          }
        }
      }
      if (skillStateChanged) {
        this.emitHud();
      }
    }

    if (this.feedback && this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0) {
        this.feedback = null;
        this.emitHud();
      }
    }

    if (this.sortPopup && this.sortPopupTimer > 0) {
      this.sortPopupTimer -= dt;
      if (this.sortPopupTimer <= 0) {
        this.sortPopup = null;
        this.emitHud();
      }
    }

    // 1B. Outdoor 3D Rain Streaks Animation
    if (this.rainLines.visible) {
      const fallSpeed = this.stage.weather === 'heavy_rain' ? 11.5 : 8.2;
      const driftX = 0.55;
      for (let i = 0; i < this.rainDropCount; i++) {
        const base = i * 6;
        this.rainPositions[base] += driftX * dt;
        this.rainPositions[base + 1] -= fallSpeed * dt;
        this.rainPositions[base + 3] += driftX * dt;
        this.rainPositions[base + 4] -= fallSpeed * dt;
        if (this.rainPositions[base + 1] < -0.2) {
          this.resetRainDrop(i, false);
        }
      }
      const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
    }

    // 2. Camera & Movement
    if (this.phase === 'title') {
      this.playerPos.set(-0.2 + Math.sin(elapsed * 0.25) * 0.28, 1.54, 4.08);
      this.yaw = Math.sin(elapsed * 0.25) * 0.1;
      this.pitch = 0.01;
      this.handsRoot.visible = false;
      this.applyCameraTransform();
    } else if (this.phase === 'gameover') {
      this.handsRoot.visible = false;
      this.applyCameraTransform();
    } else {
      this.handsRoot.visible = true;
      this.updateFirstPersonMovement(dt, elapsed);

      const nowMs = performance.now();
      if (nowMs - this.lastRaycastMs > 32) {
        this.lastRaycastMs = nowMs;
        this.updateCrosshairTarget();
      }
      const hasAnimatingGauge =
        this.openingBag !== null ||
        this.isCleaningAction ||
        ACTIVE_SKILL_ORDER.some(
          (sid) =>
            this.skillTimers[sid].activeRem > 0 || this.skillTimers[sid].cooldownRem > 0,
        );
      const hudIntervalMs = hasAnimatingGauge ? 35 : 220;
      if (nowMs - this.lastHudEmitMs > hudIntervalMs && this.phase === 'playing') {
        this.lastHudEmitMs = nowMs;
        this.emitHud();
      }
    }

    // 3. Entrance door, interior doors (Oshiire Fusuma, Bath, Toilet), curtains, lights
    const targetDoor = this.doorOpen ? 1 : 0;
    this.doorOpenProgress = THREE.MathUtils.damp(this.doorOpenProgress, targetDoor, 7.5, dt);
    this.apartment.setDoorOpenProgress(this.doorOpenProgress);
    this.doorSpillLight.intensity = THREE.MathUtils.lerp(
      0.03,
      this.doorSpillMaxIntensity,
      this.doorOpenProgress,
    );

    for (const idoor of this.apartment.interiorDoors) {
      const target = idoor.open ? 1 : 0;
      if (Math.abs(idoor.progress - target) > 0.001) {
        idoor.progress = THREE.MathUtils.damp(idoor.progress, target, 9.5, dt);
        if (Math.abs(idoor.progress - target) <= 0.002) idoor.progress = target;
        idoor.applyProgress(idoor.progress);
      }
    }

    this.apartment.curtainLeft.rotation.y = Math.sin(elapsed * 1.1) * 0.06;
    this.apartment.curtainRight.rotation.y = -Math.sin(elapsed * 1.1 + 0.6) * 0.06;

    const targetSpot = this.headlampOn ? 7.4 : 0;
    const targetFill = this.headlampOn ? 1.35 : 0;
    this.headlampSpot.intensity = THREE.MathUtils.damp(this.headlampSpot.intensity, targetSpot, 18, dt);
    this.headlampFill.intensity = THREE.MathUtils.damp(this.headlampFill.intensity, targetFill, 18, dt);

    // 3B. Stuffed Garbage Bag Hold-to-Open Gauge (loose vs tight open duration!)
    if (this.openingBag && this.phase === 'playing' && !this.uiModalOpen) {
      const bag = this.openingBag;
      const reach = getInteractReach(this.skills);
      const dist = this.camera.position.distanceTo(bag.pos);
      if (bag.opened || dist > reach + 0.65) {
        bag.mesh.scale.setScalar(1);
        this.openingBag = null;
        this.bagOpenProgress = 0;
        this.emitHud();
      } else {
        this.bagOpenProgress = Math.min(1, this.bagOpenProgress + dt / bag.openDurationSec);
        this.bagRustleAcc += dt;
        if (this.bagRustleAcc >= 0.24) {
          this.bagRustleAcc = 0;
          this.sound.playBagRustle();
        }
        const bulge = 1 + Math.sin(elapsed * 26) * 0.045 + this.bagOpenProgress * 0.09;
        bag.mesh.scale.set(bulge, 1 / Math.sqrt(bulge), bulge);
        bag.mesh.rotation.y = bag.baseRotY + Math.sin(elapsed * 32) * 0.06;
        if (this.bagOpenProgress >= 1) {
          this.ripOpenStuffedBag(bag);
        }
      }
    }

    // 3C. Magnet Active Skill — Same-Category Vacuum Suction (Max 2m radius, 2->4->6 items)!
    if (
      this.phase === 'playing' &&
      !this.uiModalOpen &&
      this.skillTimers.magnet.activeRem > 0
    ) {
      // Priority: Held item > Front stacked item > Existing/Nearest item
      const liveTarget = this.resolveMagnetTargetCategory(false);
      if (liveTarget) {
        this.magnetTargetCategory = liveTarget;
      } else if (!this.magnetTargetCategory) {
        this.magnetTargetCategory = this.resolveMagnetTargetCategory(true);
      }

      this.magnetScanAcc += dt;
      if (this.magnetScanAcc >= 0.12 && this.magnetTargetCategory) {
        this.magnetScanAcc = 0;
        const maxPull = getMagnetMaxPullCount(this.skills);
        const pullRadius = getMagnetPullRadius(this.skills);
        const pullRadiusSq = pullRadius * pullRadius;

        let pullingCount = 0;
        for (const it of this.activeTrashItems) {
          if (it.state === 'magnet_pulling') pullingCount += 1;
        }
        if (pullingCount < maxPull) {
          const refX = this.playerPos.x;
          const refY = this.playerFeetY + 0.55;
          const refZ = this.playerPos.z;
          const nearby = this.querySpatialGrid(
            refX - pullRadius,
            refX + pullRadius,
            refZ - pullRadius,
            refZ + pullRadius,
          );
          const candidates = nearby
            .filter((it) => {
              if (it.state !== 'pile' || it.effectiveCategory !== this.magnetTargetCategory) {
                return false;
              }
              const dx = it.pos.x - refX;
              const dy = it.pos.y - refY;
              const dz = it.pos.z - refZ;
              const distXZ = Math.hypot(dx, dz);
              if (distXZ <= 0.68) return false;
              return dx * dx + dy * dy + dz * dz <= pullRadiusSq;
            })
            .sort(
              (a, b) =>
                a.pos.distanceToSquared(this.playerPos) - b.pos.distanceToSquared(this.playerPos),
            );

          for (const cand of candidates) {
            if (pullingCount >= maxPull) break;
            const px = cand.pos.x + cand.centerOffsetX;
            const pz = cand.pos.z + cand.centerOffsetZ;
            this.removeFromSpatialGrid(cand);
            cand.state = 'magnet_pulling';
            this.syncItemInstanceTransform(cand, true);

            const handGrp = this.ensureItemHandGroup(cand);
            this.scene.add(handGrp);
            handGrp.position.copy(cand.pos);
            handGrp.scale.setScalar(0.85);
            this.activeTrashItems.add(cand);
            this.recalculatePileSupportsNear(px, pz, 0.72);
            this.sound.playMagnetZip();
            pullingCount += 1;
          }
        }
      }
    }

    // 4. Interior Stain Cleaning Simulation & Toolkit Hover Polish (no auto-fade!)
    if (this.cleanHintCooldown > 0) {
      this.cleanHintCooldown = Math.max(0, this.cleanHintCooldown - dt);
    }
    if (this.cleaningToolkitGroup.visible) {
      const kitHoverScale = this.lookedToolkit ? 1.06 : 1.0;
      this.cleaningToolkitGroup.scale.setScalar(
        THREE.MathUtils.damp(this.cleaningToolkitGroup.scale.x, kitHoverScale, 12, dt),
      );
    }
    if (this.phase === 'playing' && !this.uiModalOpen) {
      this.updateCleaningModeVisualsAndAction(dt, elapsed);
    }

    // 5. Update outdoor swelling trash bags smoothly
    for (const st of this.stations.values()) {
      st.updateVisuals(dt);
    }

    // 6. Active-Item-Only Simulation
    if (this.activeTrashItems.size > 0) {
      const pullSpeed = getMagnetPullSpeed(this.skills);
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const magnetTargetX = this.playerPos.x + forwardX * 0.42;
      const magnetTargetZ = this.playerPos.z + forwardZ * 0.42;
      const bounds = this.apartment.interiorBounds;

      for (const item of Array.from(this.activeTrashItems)) {
        if (
          item.state === 'sorted' ||
          item.state === 'holding' ||
          item.state === 'in_hand' ||
          item.state === 'inside_bag'
        ) {
          this.activeTrashItems.delete(item);
          continue;
        }

        if (item.state === 'pile') {
          let movingY = false;
          if (item.pos.y > item.supportY + 0.004 || item.vel.y !== 0) {
            movingY = true;
            item.vel.y -= 14.5 * dt;
            item.pos.y += item.vel.y * dt;
            if (item.pos.y <= item.supportY) {
              item.pos.y = item.supportY;
              item.vel.y = Math.abs(item.vel.y) > 1.2 ? -item.vel.y * 0.22 : 0;
            }
            const pdx = item.pos.x + item.centerOffsetX - this.playerPos.x;
            const pdz = item.pos.z + item.centerOffsetZ - this.playerPos.z;
            const minFallClear = PLAYER_RADIUS + Math.max(item.halfW, item.halfD) * 0.85;
            const pDistSq = pdx * pdx + pdz * pdz;
            if (
              item.pos.y <= this.playerFeetY + 0.45 &&
              pDistSq < minFallClear * minFallClear &&
              pDistSq > 0.0001
            ) {
              const pDist = Math.sqrt(pDistSq);
              const push = (minFallClear - pDist) * 0.4;
              this.removeFromSpatialGrid(item);
              item.pos.x = THREE.MathUtils.clamp(item.pos.x + (pdx / pDist) * push, bounds.minX + 0.16, bounds.maxX - 0.16);
              item.pos.z = THREE.MathUtils.clamp(item.pos.z + (pdz / pDist) * push, bounds.minZ + 0.16, 2.95);
              this.addToSpatialGrid(item);
            }
          }

          const isLooked = item === this.lookedTrash;
          const targetSc = isLooked ? 1.045 : 1.0;
          item.scaleCurrent = THREE.MathUtils.damp(item.scaleCurrent, targetSc, 14, dt);
          const scaleSettled = Math.abs(item.scaleCurrent - targetSc) < 0.002;
          if (scaleSettled) item.scaleCurrent = targetSc;

          this.syncItemInstanceTransform(item, true);

          if (!movingY && scaleSettled && !isLooked) {
            this.activeTrashItems.delete(item);
          }
        } else if (item.state === 'magnet_pulling') {
          const handGrp = this.ensureItemHandGroup(item);
          const dx = magnetTargetX - item.pos.x;
          const dy = this.playerFeetY + 0.56 - item.pos.y;
          const dz = magnetTargetZ - item.pos.z;
          const dist = Math.hypot(dx, dy, dz);
          const step = pullSpeed * dt;

          if (dist <= Math.max(0.56, step)) {
            // Suction ONLY gathers items cleanly near the player's feet (no auto-stacking!)
            this.activeTrashItems.delete(item);
            this.dropTrashToFloor(item, 0.56);
          } else {
            item.pos.x += (dx / dist) * step;
            item.pos.y += (dy / dist) * step;
            item.pos.z += (dz / dist) * step;
            handGrp.position.copy(item.pos);
            handGrp.rotation.y += dt * (1.8 + pullSpeed * 1.4);
            handGrp.rotation.x += dt * (1.0 + pullSpeed * 0.9);
            const sc = THREE.MathUtils.clamp(0.66 + dist * 0.12, 0.66, 0.94);
            handGrp.scale.setScalar(sc);
          }
        } else if (item.state === 'thrown') {
          const handGrp = this.ensureItemHandGroup(item);
          item.vel.y -= 15.5 * dt;
          item.pos.addScaledVector(item.vel, dt);

          // Check collision with any outdoor sorting bin opening along flight path!
          let caughtBin: TrashCategory | null = null;
          if (item.pos.z > 3.9 && item.pos.y >= 0.12 && item.pos.y <= 1.32) {
            for (const [cat, bp] of this.stationPositions.entries()) {
              if (Math.hypot(item.pos.x - bp.x, item.pos.z - bp.z) < 0.58) {
                caughtBin = cat;
                break;
              }
            }
          }

          if (caughtBin) {
            const autoSortActive = this.skillTimers.autoSort.activeRem > 0;
            item.flyTargetBin = caughtBin;
            item.flyCreditBin = autoSortActive ? item.effectiveCategory : caughtBin;
            item.flyIsCorrect = autoSortActive || item.effectiveCategory === caughtBin;
            this.resolveItemArrival(item);
            continue;
          }

          // Constrain horizontally to room or corridor bounds with soft wall bounce
          if (item.pos.z < 2.8) {
            if (item.pos.x < bounds.minX + 0.16) {
              item.pos.x = bounds.minX + 0.16;
              item.vel.x = Math.abs(item.vel.x) * 0.35;
            } else if (item.pos.x > bounds.maxX - 0.16) {
              item.pos.x = bounds.maxX - 0.16;
              item.vel.x = -Math.abs(item.vel.x) * 0.35;
            }
            if (item.pos.z < bounds.minZ + 0.16) {
              item.pos.z = bounds.minZ + 0.16;
              item.vel.z = Math.abs(item.vel.z) * 0.35;
            }
            if (!this.doorOpen && item.pos.z > 2.68) {
              item.pos.z = 2.68;
              item.vel.z = -Math.abs(item.vel.z) * 0.35;
            }
          } else {
            if (item.pos.x < -5.2) {
              item.pos.x = -5.2;
              item.vel.x = Math.abs(item.vel.x) * 0.35;
            } else if (item.pos.x > 5.2) {
              item.pos.x = 5.2;
              item.vel.x = -Math.abs(item.vel.x) * 0.35;
            }
            if (item.pos.z > 5.85) {
              item.pos.z = 5.85;
              item.vel.z = -Math.abs(item.vel.z) * 0.35;
            }
          }

          // Ceiling bounce
          const ceilY = this.apartment.getCeilingHeightAt(item.pos.x, item.pos.z, Math.max(0, item.pos.y - 0.2));
          if (item.pos.y > ceilY - 0.16) {
            item.pos.y = ceilY - 0.16;
            if (item.vel.y > 0) item.vel.y = -item.vel.y * 0.25;
          }

          handGrp.position.copy(item.pos);
          handGrp.rotation.x += dt * 7.5;
          handGrp.rotation.z += dt * 5.2;

          // Check landing support surface
          const aptY = this.apartment.getApartmentSupportY(item.pos.x, item.pos.z, Math.max(0, item.pos.y), 0.12);
          const furnY = this.getFurnitureSurfaceY(item.pos.x, item.pos.z, Math.max(item.halfW, item.halfD), aptY) ?? aptY;
          const supY = this.computeSupportY(
            item.pos.x + item.centerOffsetX,
            item.pos.z + item.centerOffsetZ,
            item.halfW,
            item.halfD,
            Math.max(aptY, furnY),
            item,
          );

          if (item.pos.y <= supY + 0.02 && item.vel.y <= 0) {
            this.releaseItemHandGroup(item);
            item.state = 'pile';
            item.pos.y = supY;
            item.supportY = supY;
            item.vel.set(0, 0, 0);
            item.scaleCurrent = 1;
            this.addToSpatialGrid(item);
            this.recalculatePileSupportsNear(item.pos.x, item.pos.z, 0.8);
            this.syncItemInstanceTransform(item, true);
            this.activeTrashItems.delete(item);
          }
        } else if (item.state === 'flying_in') {
          const handGrp = this.ensureItemHandGroup(item);
          item.flyProgress += dt / item.flyDuration;
          const t = Math.min(item.flyProgress, 1);
          const arcH = Math.sin(t * Math.PI) * 0.55;
          this._vecB.lerpVectors(item.flyStart, item.flyEnd, t);
          this._vecB.y += arcH;
          item.pos.copy(this._vecB);
          handGrp.position.copy(this._vecB);
          handGrp.rotation.x += dt * 7.0;
          handGrp.rotation.z += dt * 5.0;
          const sc = item.flyIsCorrect ? THREE.MathUtils.lerp(0.95, 0.38, t * t) : 0.95;
          handGrp.scale.setScalar(sc);
          if (t >= 1) this.resolveItemArrival(item);
        } else if (item.state === 'bouncing_back') {
          const handGrp = this.ensureItemHandGroup(item);
          item.flyProgress += dt / item.flyDuration;
          const t = Math.min(item.flyProgress, 1);
          const arcH = Math.sin(t * Math.PI) * 0.72;
          this._vecB.lerpVectors(item.flyStart, item.flyEnd, t);
          this._vecB.y += arcH;
          item.pos.copy(this._vecB);
          handGrp.position.copy(this._vecB);
          handGrp.rotation.x += dt * 8.0;
          handGrp.scale.setScalar(1.0);
          if (t >= 1) {
            this.releaseItemHandGroup(item);
            item.state = 'pile';
            item.pos.copy(item.flyEnd);
            item.vel.set(0, 0, 0);
            item.scaleCurrent = 1;
            this.addToSpatialGrid(item);
            this.recalculatePileSupportsNear(item.pos.x, item.pos.z, 0.8);
            this.syncItemInstanceTransform(item, true);
          }
        }
      }
    }

    // 6B. Room-Owner Valuables Flight & Ballistic Throw (Recovery Box / Accidental Trash Bin)
    for (const val of this.valuables) {
      if (val.state === 'thrown') {
        val.vel.y -= 15.5 * dt;
        val.pos.addScaledVector(val.vel, dt);
        val.mesh.position.copy(val.pos);
        val.mesh.rotation.y += dt * 6.5;

        // Check Keepsake Box catch
        const kb = this.apartment.keepsakeBoxPos;
        if (
          Math.hypot(val.pos.x - kb.x, val.pos.z - kb.z) < 0.56 &&
          val.pos.y >= 0.04 &&
          val.pos.y <= 1.05
        ) {
          val.flyEnd.set(kb.x, kb.y + 0.36, kb.z);
          val.state = 'flying_to_box';
          val.flyStart.copy(val.pos);
          val.flyProgress = 0.92;
          val.flyDuration = 0.1;
          continue;
        }

        // Check Trash Bin catch (Angry Owner Game Over!)
        if (val.pos.z > 3.9 && val.pos.y >= 0.12 && val.pos.y <= 1.32) {
          let hitBinPos: THREE.Vector3 | null = null;
          for (const bp of this.stationPositions.values()) {
            if (Math.hypot(val.pos.x - bp.x, val.pos.z - bp.z) < 0.56) {
              hitBinPos = bp;
              break;
            }
          }
          if (hitBinPos) {
            val.flyEnd.set(hitBinPos.x, 0.84, hitBinPos.z);
            this.triggerOwnerRageGameOver(val);
            continue;
          }
        }

        // Constrain & land safely as 'world'
        const b = this.apartment.interiorBounds;
        if (val.pos.z < 2.8) {
          val.pos.x = THREE.MathUtils.clamp(val.pos.x, b.minX + 0.18, b.maxX - 0.18);
          val.pos.z = THREE.MathUtils.clamp(val.pos.z, b.minZ + 0.18, this.doorOpen ? 2.95 : 2.66);
        } else {
          val.pos.x = THREE.MathUtils.clamp(val.pos.x, -5.0, 5.0);
          val.pos.z = THREE.MathUtils.clamp(val.pos.z, 2.92, 5.75);
        }

        const aptY = this.apartment.getApartmentSupportY(val.pos.x, val.pos.z, Math.max(0, val.pos.y), 0.1);
        const furnY = this.getFurnitureSurfaceY(val.pos.x, val.pos.z, 0.12, aptY) ?? aptY;
        const supY = this.computeSupportY(val.pos.x, val.pos.z, 0.14, 0.14, Math.max(aptY, furnY), null);

        if (val.pos.y <= supY + 0.02 && val.vel.y <= 0) {
          val.state = 'world';
          val.pos.y = supY + 0.015;
          val.vel.set(0, 0, 0);
          val.mesh.position.copy(val.pos);
          val.mesh.rotation.set(0, val.baseRotY, 0);
          val.mesh.scale.setScalar(1.0);
        }
      } else if (val.state === 'flying_to_box' || val.state === 'flying_to_bin') {
        val.flyProgress += dt / val.flyDuration;
        const t = Math.min(val.flyProgress, 1);
        const arcH = Math.sin(t * Math.PI) * 0.45;
        this._vecB.lerpVectors(val.flyStart, val.flyEnd, t);
        this._vecB.y += arcH;
        val.mesh.position.copy(this._vecB);
        val.mesh.rotation.y += dt * 6;

        if (t >= 1) {
          if (val.state === 'flying_to_box') {
            val.state = 'recovered';
            const recIdx = this.valuables.filter((v) => v.state === 'recovered').length - 1;
            this.apartment.keepsakeBoxSlotRoot.add(val.mesh);
            val.mesh.position.set((recIdx - 1) * 0.15, 0.04, (recIdx % 2 === 0 ? -0.05 : 0.06));
            val.mesh.rotation.set(0, 0.25 * recIdx, 0);
            val.mesh.scale.setScalar(0.82);

            this.skillPoints += 1;
            this.saveData = { ...this.saveData, skillPoints: this.skillPoints };
            persistSave(this.saveData);

            this.sound.playValuableRecovered();
            this.spawnBurst(
              this.apartment.keepsakeBoxPos.x,
              this.apartment.keepsakeBoxPos.y + 0.38,
              this.apartment.keepsakeBoxPos.z,
              0xfbbf24,
              16,
            );
            this.refreshDoorNotice();
            this.pushFeedback(
              'valuable',
              `探し物「${val.def.nameJa}」を回収BOXに確保！ (+1 SP)`,
              '玄関ドアの張り紙にも「回収済」が記録されました',
            );
            this.checkStageClear();
            this.emitHud();
          } else {
            this.triggerOwnerRageGameOver(val);
          }
        }
      } else if (val.state === 'world') {
        const hoverSc = val === this.lookedValuable ? 1.09 : 1.0;
        val.mesh.scale.setScalar(THREE.MathUtils.damp(val.mesh.scale.x, hoverSc, 14, dt));
      }
    }

    // 7A. Position actively LMB-held trash, valuable, or Gokijet spray can
    if (this.holdingTrash) {
      const grp = this.ensureItemHandGroup(this.holdingTrash);
      grp.position.x = THREE.MathUtils.damp(grp.position.x, 0.02, 18, dt);
      grp.position.y = THREE.MathUtils.damp(grp.position.y, -0.18, 18, dt);
      grp.position.z = THREE.MathUtils.damp(grp.position.z, -0.58, 18, dt);
      grp.rotation.set(0.14, elapsed * 0.8, 0.04);
      grp.scale.setScalar(THREE.MathUtils.damp(grp.scale.x, 0.62, 16, dt));
    }

    if (this.holdingValuable) {
      const grp = this.holdingValuable.mesh;
      grp.position.x = THREE.MathUtils.damp(grp.position.x, 0.02, 18, dt);
      grp.position.y = THREE.MathUtils.damp(grp.position.y, -0.17, 18, dt);
      grp.position.z = THREE.MathUtils.damp(grp.position.z, -0.52, 18, dt);
      grp.rotation.set(0.16, elapsed * 0.9, 0.04);
      grp.scale.setScalar(THREE.MathUtils.damp(grp.scale.x, 0.86, 16, dt));
    }

    if (this.holdingGokijet) {
      const shakeX = this.isSpraying ? (Math.random() - 0.5) * 0.008 : 0;
      const shakeY = this.isSpraying ? (Math.random() - 0.5) * 0.008 : 0;
      this.gokijet.group.position.x = THREE.MathUtils.damp(this.gokijet.group.position.x, 0.25 + shakeX, 18, dt);
      this.gokijet.group.position.y = THREE.MathUtils.damp(this.gokijet.group.position.y, -0.34 + shakeY, 18, dt);
      this.gokijet.group.position.z = THREE.MathUtils.damp(this.gokijet.group.position.z, -0.46, 18, dt);
      this.gokijet.group.rotation.set(-0.08, 0.06, 0.04);
      this.gokijet.group.scale.setScalar(THREE.MathUtils.damp(this.gokijet.group.scale.x, 0.92, 16, dt));
    } else {
      const hoverScale = this.lookedGokijet ? 1.24 : 1.15;
      this.gokijet.group.scale.setScalar(THREE.MathUtils.damp(this.gokijet.group.scale.x, hoverScale, 14, dt));
    }

    // 7B. Position RMB-stacked 3D items (both trash & valuables) neatly in hand slots
    this.heldItems.forEach((entry, idx) => {
      const grp =
        entry.entryType === 'trash' ? this.ensureItemHandGroup(entry.item) : entry.item.mesh;
      const slot = HAND_SLOT_OFFSETS[Math.min(idx, HAND_SLOT_OFFSETS.length - 1)];
      const isActive = idx === this.activeHandIndex;
      const targetX = slot[0];
      const targetY = slot[1] + (isActive ? 0.04 : 0);
      const targetZ = slot[2] + (isActive ? 0.02 : 0);
      grp.position.x = THREE.MathUtils.damp(grp.position.x, targetX, 14, dt);
      grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 14, dt);
      grp.position.z = THREE.MathUtils.damp(grp.position.z, targetZ, 14, dt);
      grp.rotation.set(0.18, elapsed * 0.65 + idx * 1.1, 0.06);
      const baseSc = entry.entryType === 'valuable' ? 0.68 : 0.52;
      const targetSc = isActive ? baseSc : baseSc * 0.85;
      grp.scale.setScalar(THREE.MathUtils.damp(grp.scale.x, targetSc, 14, dt));
    });

    // 7C. Gokijet spray stream
    if (this.holdingGokijet && this.isSpraying && this.phase === 'playing') {
      this.updateGokijetSpray(dt);
    }

    // 7D. Cockroaches AI
    this.updateCockroaches(dt, elapsed);

    // Target floor ring below looked object & Color Sense rings on held/stacked items
    const colorTier = getColorSenseActiveTier(this.skills, this.skillTimers.colorSense.activeRem > 0);
    const showHandRings = this.phase === 'playing' && colorTier >= 1;
    if (this.handColorRings.length >= 6) {
      // Slot 0: actively held trash item
      const holdRing = this.handColorRings[0];
      if (showHandRings && this.holdingTrash && this.holdingTrash.handGroup) {
        const grp = this.holdingTrash.handGroup;
        const rScale = THREE.MathUtils.clamp(
          Math.max(this.holdingTrash.halfW, this.holdingTrash.halfD) * grp.scale.x * 1.15,
          0.085,
          0.14,
        );
        holdRing.visible = true;
        holdRing.position.set(
          grp.position.x,
          grp.position.y + Math.min(this.holdingTrash.exactHeight * 0.45 * grp.scale.y, 0.08),
          grp.position.z,
        );
        holdRing.scale.setScalar(rScale);
        (holdRing.material as THREE.MeshBasicMaterial).color.setHex(
          CATEGORY_META[this.holdingTrash.effectiveCategory].colorNum,
        );
      } else {
        holdRing.visible = false;
      }

      // Slots 1..5: stacked trash items in hands
      for (let i = 0; i < 5; i++) {
        const stackRing = this.handColorRings[i + 1];
        const entry = i < this.heldItems.length ? this.heldItems[i] : null;
        const grp =
          showHandRings && entry && entry.entryType === 'trash' ? entry.item.handGroup : null;
        if (entry && entry.entryType === 'trash' && grp) {
          const item = entry.item;
          const rScale = THREE.MathUtils.clamp(
            Math.max(item.halfW, item.halfD) * grp.scale.x * 1.18,
            0.068,
            0.115,
          );
          stackRing.visible = true;
          stackRing.position.set(
            grp.position.x,
            grp.position.y + Math.min(item.exactHeight * 0.45 * grp.scale.y, 0.065),
            grp.position.z,
          );
          stackRing.scale.setScalar(rScale);
          (stackRing.material as THREE.MeshBasicMaterial).color.setHex(
            CATEGORY_META[item.effectiveCategory].colorNum,
          );
        } else {
          stackRing.visible = false;
        }
      }
    }
    if (this.lookedTrash && this.phase === 'playing') {
      this.hoverHalo.visible = true;
      this.hoverHalo.position.set(
        this.lookedTrash.pos.x + this.lookedTrash.centerOffsetX,
        this.lookedTrash.pos.y + 0.018,
        this.lookedTrash.pos.z + this.lookedTrash.centerOffsetZ,
      );
      const haloMat = this.hoverHalo.material as THREE.MeshBasicMaterial;
      haloMat.color.setHex(
        colorTier >= 1 ? CATEGORY_META[this.lookedTrash.effectiveCategory].colorNum : 0xfef08a,
      );
      const footprint = Math.max(this.lookedTrash.halfW, this.lookedTrash.halfD);
      this.hoverHalo.scale.setScalar(Math.max(footprint / 0.19, 0.45));
    } else if (this.lookedValuable && this.phase === 'playing') {
      this.hoverHalo.visible = true;
      this.hoverHalo.position.set(
        this.lookedValuable.pos.x,
        this.lookedValuable.pos.y + 0.016,
        this.lookedValuable.pos.z,
      );
      (this.hoverHalo.material as THREE.MeshBasicMaterial).color.setHex(0xf59e0b);
      this.hoverHalo.scale.setScalar(0.85);
    } else if (this.lookedStuffedBag && !this.lookedStuffedBag.opened && this.phase === 'playing') {
      this.hoverHalo.visible = true;
      this.hoverHalo.position.set(
        this.lookedStuffedBag.pos.x,
        this.lookedStuffedBag.pos.y + 0.02,
        this.lookedStuffedBag.pos.z,
      );
      (this.hoverHalo.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
      this.hoverHalo.scale.setScalar(1.35);
    } else if (this.lookedGokijet && this.phase === 'playing') {
      this.hoverHalo.visible = true;
      this.hoverHalo.position.set(this.gokijetPos.x, this.gokijetPos.y + 0.015, this.gokijetPos.z);
      (this.hoverHalo.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      this.hoverHalo.scale.setScalar(0.65);
    } else {
      this.hoverHalo.visible = false;
    }

    // 8. Sealed bag flights to exterior stack
    for (let i = this.sealedBagFlights.length - 1; i >= 0; i--) {
      const f = this.sealedBagFlights[i];
      f.progress += dt / 0.55;
      const t = Math.min(f.progress, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      this._vecC.lerpVectors(f.start, f.end, eased);
      this._vecC.y += Math.sin(t * Math.PI) * 1.05;
      f.mesh.position.copy(this._vecC);
      f.mesh.rotation.y = eased * Math.PI * 1.5;
      if (t >= 1) {
        f.mesh.position.copy(f.end);
        this.sealedBagFlights.splice(i, 1);
      }
    }

    // 9. Particle bursts & aerosol spray mist clouds
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 7.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      const rem = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(rem);
    }

    for (const sp of this.sprayParticles) {
      if (!sp.active) continue;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.vel.multiplyScalar(0.95);
      const t = sp.life / sp.maxLife;
      sp.mesh.scale.setScalar(0.55 + t * 2.4);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.58;
    }

    // 10. Sparkle completion flash planes
    for (const sf of this.sparkleFlashes) {
      if (!sf.active) continue;
      sf.life += dt;
      const t = sf.life / sf.maxLife;
      if (t >= 1) {
        sf.active = false;
        sf.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      sf.mesh.scale.setScalar(sf.baseScale * (0.35 + easeOut * 1.15));
      sf.mat.opacity = t < 0.22 ? t / 0.22 : Math.max(0, 1 - (t - 0.22) / 0.78);
    }
  }

  private emitCleaningMist(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    hexColor: number,
    speed: number,
    spread: number,
  ) {
    const slot = this.sprayParticles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.24 + Math.random() * 0.16;
    slot.mesh.position.copy(origin);
    slot.mesh.visible = true;
    slot.mesh.scale.setScalar(0.45);
    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(hexColor);
    slot.vel.set(
      dir.x * speed + (Math.random() - 0.5) * spread,
      dir.y * speed + (Math.random() - 0.5) * spread,
      dir.z * speed + (Math.random() - 0.5) * spread,
    );
  }

  private updateCleaningModeVisualsAndAction(dt: number, elapsed: number) {
    // Animate left/right hands nicely when in Cleaning Mode
    if (this.cleaningMode) {
      this.leftHandMesh.position.y = THREE.MathUtils.damp(this.leftHandMesh.position.y, -0.44, 14, dt);
      this.rightHandMesh.position.y = THREE.MathUtils.damp(this.rightHandMesh.position.y, -0.35, 14, dt);
    } else {
      this.leftHandMesh.position.y = THREE.MathUtils.damp(this.leftHandMesh.position.y, -0.32, 14, dt);
      this.rightHandMesh.position.y = THREE.MathUtils.damp(this.rightHandMesh.position.y, -0.32, 14, dt);
      return;
    }

    const rig = this.cleaningToolRigs[this.activeCleaningTool];
    if (!rig) return;
    this.toolSwapAnim = Math.max(0, this.toolSwapAnim - dt * 5.2);

    const isSprayer =
      this.activeCleaningTool === 'alkaline_spray' ||
      this.activeCleaningTool === 'chlorine_spray';
    const isScraper = this.activeCleaningTool === 'rust_scraper';

    let targetX = 0.24;
    let targetY = -0.31 - this.toolSwapAnim * 0.16;
    let targetZ = -0.44;
    let targetRotX = 0.04;
    let targetRotY = -0.08;
    let targetRotZ = 0.04;

    if (this.isCleaningAction) {
      if (isSprayer) {
        targetX = 0.2 + Math.sin(elapsed * 22) * 0.008;
        targetY = -0.27 + Math.cos(elapsed * 26) * 0.006;
        targetZ = -0.49 + Math.sin(elapsed * 20) * 0.012;
        targetRotX = -0.14;
        targetRotY = 0.04;
      } else if (isScraper) {
        const stroke = Math.sin(elapsed * 22);
        targetX = 0.14 + Math.cos(elapsed * 11) * 0.045;
        targetY = -0.26 + Math.abs(stroke) * 0.025;
        targetZ = -0.52 + stroke * 0.065;
        targetRotX = -0.26 + stroke * 0.14;
        targetRotY = 0.12;
      } else {
        // Mop / Brush rhythmic figure-8 scrubbing
        targetX = 0.12 + Math.sin(elapsed * 16) * 0.095;
        targetY = -0.26 + Math.sin(elapsed * 32) * 0.032;
        targetZ = -0.52 + Math.cos(elapsed * 16) * 0.045;
        targetRotX = -0.18;
        targetRotY = Math.sin(elapsed * 16) * 0.18;
        targetRotZ = Math.cos(elapsed * 16) * 0.12;
      }
    }

    rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, targetX, 18, dt);
    rig.group.position.y = THREE.MathUtils.damp(rig.group.position.y, targetY, 18, dt);
    rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, targetZ, 18, dt);
    rig.group.rotation.x = THREE.MathUtils.damp(rig.group.rotation.x, targetRotX, 18, dt);
    rig.group.rotation.y = THREE.MathUtils.damp(rig.group.rotation.y, targetRotY, 18, dt);
    rig.group.rotation.z = THREE.MathUtils.damp(rig.group.rotation.z, targetRotZ, 18, dt);

    if (!this.isCleaningAction) return;

    const toolDef = CLEANING_TOOLS[this.activeCleaningTool];
    const stain = this.lookedStain;

    // Emit ambient spray mist when holding trigger on spray bottles even slightly off-stain
    this.cleanParticleAcc += dt;
    if (isSprayer && this.cleanParticleAcc >= 0.035 && (!stain || stain.cleaned)) {
      this.cleanParticleAcc = 0;
      rig.tipAnchor.getWorldPosition(this._vecA);
      this._vecC.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      this.emitCleaningMist(
        this._vecA,
        this._vecC,
        this.activeCleaningTool === 'chlorine_spray' ? 0xecfccb : 0xfef3c7,
        4.2,
        0.7,
      );
    }

    if (!stain || stain.cleaned) return;

    // Trash occlusion guard
    const blocked = this.isStainBlockedByTrash(stain);
    this.lookedStainBlocked = blocked;
    if (blocked) {
      if (this.cleanHintCooldown <= 0) {
        this.cleanHintCooldown = 1.4;
        this.sound.playWrong();
        this.pushFeedback(
          'wrong',
          'ゴミをどかしてから掃除しよう！',
          '汚れの上にあるゴミやゴミ袋を先に片付けてください（Fキーで片付けモードへ）',
        );
        this.emitHud();
      }
      return;
    }

    const match = evaluateCleaningMatch(
      stain.spec.kind,
      this.activeCleaningTool,
      stain.residue,
    );

    // 1. "まぜるな危険！" Acid + Chlorine Danger Mix Block!
    if (match.outcome === 'danger_mix') {
      if (this.cleanHintCooldown <= 0) {
        this.cleanHintCooldown = 1.6;
        this.sound.playHazardWarning();
        this.pushFeedback(
          'wrong',
          'まぜるな危険！酸性洗剤と塩素系洗剤は同時に使えません！',
          match.hintJa ?? '一度「1: 中性洗剤＋モップ」で拭き取って洗い流してから使おう',
        );
        this.emitHud();
      }
      if (this.cleanParticleAcc >= 0.05) {
        this.cleanParticleAcc = 0;
        this.emitCleaningMist(stain.pos, stain.normal, 0xbef264, 1.35, 0.9);
      }
      return;
    }

    // Neutral mop rinses acid / chlorine residue safely!
    if (this.activeCleaningTool === 'neutral_mop' && stain.residue !== 'none') {
      stain.residue = 'none';
      if (match.outcome !== 'optimal' && this.cleanHintCooldown <= 0) {
        this.cleanHintCooldown = 1.4;
        this.pushFeedback(
          'info',
          '中性洗剤で洗剤残りをしっかり拭き取った！',
          'これで安全に別の洗剤へ切り替えられます',
        );
      }
    }

    const isEffective = match.outcome === 'optimal';

    // Audio cadence
    this.cleanSoundAcc += dt;
    const soundInterval = isSprayer ? 0.13 : isScraper ? 0.14 : 0.16;
    if (this.cleanSoundAcc >= soundInterval) {
      this.cleanSoundAcc = 0;
      if (isSprayer) {
        this.sound.playCleanSpray(this.activeCleaningTool === 'chlorine_spray', isEffective);
      } else if (isScraper) {
        this.sound.playCleanScrape(isEffective);
      } else {
        this.sound.playCleanScrub(isEffective);
      }
    }

    // Apply cleaning progress or stain spread
    if (isEffective) {
      stain.cleanProgress = Math.min(1, stain.cleanProgress + match.ratePerSec * dt);
      if (this.activeCleaningTool === 'acid_brush') {
        stain.residue = 'acid';
      } else if (this.activeCleaningTool === 'chlorine_spray') {
        stain.residue = 'chlorine';
      }
      // Rust purple chemical reaction!
      if (stain.spec.kind === 'rust' && this.activeCleaningTool === 'rust_scraper') {
        stain.rustReactLevel = Math.min(1, stain.rustReactLevel + dt * 2.3);
        stain.mat.color.lerpColors(
          this._stainColorWhite,
          this._stainColorPurple,
          stain.rustReactLevel,
        );
      }
    } else {
      stain.cleanProgress = Math.min(0.9, stain.cleanProgress + match.ratePerSec * dt);
      if (match.outcome === 'spread' && match.spreadPerSec > 0) {
        stain.spreadScale = Math.min(1.36, stain.spreadScale + match.spreadPerSec * dt);
      }
      if (match.hintJa && this.cleanHintCooldown <= 0) {
        this.cleanHintCooldown = 1.9;
        this.pushFeedback(
          match.outcome === 'spread' ? 'wrong' : 'info',
          match.outcome === 'spread'
            ? '汚れが広がってしまった！洗剤の組み合わせを見直そう'
            : 'あまり落ちない…別の洗剤を試してみよう',
          match.hintJa,
        );
        this.emitHud();
      }
    }

    // Update stain visual scale & opacity
    const dissolveScale = 1 - stain.cleanProgress * 0.16;
    const visualDiam = stain.baseRadius * 2 * stain.spreadScale * dissolveScale;
    stain.mesh.scale.set(visualDiam, visualDiam, 1);
    stain.mat.opacity = Math.max(0.08, 0.95 * (1 - stain.cleanProgress * 0.86));

    // Surface VFX particles (foam / mist / purple fizz / smear splatter)
    if (this.cleanParticleAcc >= 0.048) {
      this.cleanParticleAcc = 0;
      const pColor =
        stain.spec.kind === 'rust' && isEffective
          ? 0xc084fc
          : match.outcome === 'spread'
            ? 0x4b4438
            : isEffective
              ? this.activeCleaningTool === 'chlorine_spray'
                ? 0xf7fee7
                : toolDef.colorNum
              : 0x94a3b8;

      if (isSprayer) {
        rig.tipAnchor.getWorldPosition(this._vecA);
        this._vecC.subVectors(stain.pos, this._vecA).normalize();
        this.emitCleaningMist(this._vecA, this._vecC, pColor, 4.4, 0.65);
      }
      this.emitCleaningMist(
        stain.pos,
        stain.normal,
        pColor,
        isEffective ? 1.05 : 0.65,
        0.95,
      );
      if (isEffective && Math.random() < 0.45) {
        this.spawnBurst(
          stain.pos.x + stain.normal.x * 0.04,
          stain.pos.y + stain.normal.y * 0.04,
          stain.pos.z + stain.normal.z * 0.04,
          stain.spec.kind === 'rust' ? 0xa855f7 : 0xfef9c3,
          2,
        );
      }
    }

    // 92% Completion Snap! Instant 100% clean + White-Gold Sparkle Flash + "チン！" chime
    if (stain.cleanProgress >= 0.92) {
      stain.cleanProgress = 1;
      stain.cleaned = true;
      stain.mesh.visible = false;
      stain.senseMesh.visible = false;

      this.sound.playCleanSparkleDing();
      this.spawnSparkleFlash(stain.pos, stain.normal, stain.baseRadius * 2.4);
      this.spawnBurst(
        stain.pos.x + stain.normal.x * 0.08,
        stain.pos.y + stain.normal.y * 0.08,
        stain.pos.z + stain.normal.z * 0.08,
        0xfef08a,
        12,
      );
      this.spawnBurst(
        stain.pos.x + stain.normal.x * 0.08,
        stain.pos.y + stain.normal.y * 0.08,
        stain.pos.z + stain.normal.z * 0.08,
        0xffffff,
        8,
      );

      this.stainsCleanedSinceSp += 1;
      const remainingStains = this.stains.filter((s) => !s.cleaned).length;
      if (this.stainsCleanedSinceSp >= 3) {
        this.stainsCleanedSinceSp -= 3;
        const spGain = 1 + this.skills.spBonus;
        this.skillPoints += spGain;
        this.saveData = { ...this.saveData, skillPoints: this.skillPoints };
        persistSave(this.saveData);
        this.pushFeedback(
          'correct',
          `${stain.def.nameJa} ピカピカ！ +${spGain} SP獲得`,
          `残り汚れ ${remainingStains}箇所`,
        );
      } else {
        this.pushFeedback(
          'correct',
          `${stain.def.nameJa} をキレイに落とした！`,
          remainingStains > 0
            ? `残り汚れ ${remainingStains}箇所`
            : 'すべての汚れを清掃完了！',
        );
      }

      if (remainingStains === 0 && !this.stainsAllClearBonusAwarded) {
        this.stainsAllClearBonusAwarded = true;
        const bonusSp = 2 + this.skills.spBonus;
        this.skillPoints += bonusSp;
        this.saveData = { ...this.saveData, skillPoints: this.skillPoints };
        persistSave(this.saveData);
        this.pushFeedback(
          'bag_full',
          `室内の汚れをすべてピカピカにした！ +${bonusSp} SPボーナス`,
          'Fキーで片付けモードに戻って残りの作業を確認しよう',
        );
      }

      this.lookedStain = null;
      this.lookedStainBlocked = false;
      this.checkStageClear();
      this.emitHud();
    }
  }

  private updateGokijetSpray(dt: number) {
    this.spraySoundAcc += dt;
    if (this.spraySoundAcc >= 0.095) {
      this.spraySoundAcc = 0;
      this.sound.playSprayBurst();
    }

    this.sprayEmitAcc += dt;
    const camForward = this._vecC.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    while (this.sprayEmitAcc >= 0.016) {
      this.sprayEmitAcc -= 0.016;
      const slot = this.sprayParticles.find((p) => !p.active);
      if (slot) {
        this.gokijet.nozzleTip.getWorldPosition(this._vecA);
        slot.active = true;
        slot.life = 0;
        slot.maxLife = 0.28 + Math.random() * 0.14;
        slot.mesh.position.copy(this._vecA);
        slot.mesh.visible = true;
        slot.mesh.scale.setScalar(0.5);
        (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(0xe0f7ff);
        slot.vel.set(
          camForward.x * 6.8 + (Math.random() - 0.5) * 0.85,
          camForward.y * 6.8 + (Math.random() - 0.5) * 0.85,
          camForward.z * 6.8 + (Math.random() - 0.5) * 0.85,
        );
      }
    }

    for (const r of this.roaches) {
      if (r.state !== 'alive') continue;
      this._vecB.subVectors(r.pos, this.camera.position);
      const dist = this._vecB.length();
      if (dist <= 2.85 && dist > 0.05) {
        this._vecB.divideScalar(dist);
        const alignment = this._vecB.dot(camForward);
        if (alignment >= 0.87) {
          r.hp -= dt * 3.1;
          if (r.aiMode !== 'fleeing') {
            const dest = this.findCoverSpot(r.pos.x, r.pos.z, true);
            r.aiMode = 'fleeing';
            r.targetX = dest[0];
            r.targetZ = dest[1];
            r.moveTimer = 1.6;
            r.hideTimer = 0;
          }
          if (Math.random() < 0.25) {
            this.spawnBurst(r.pos.x, r.pos.y + 0.04, r.pos.z, 0xbae6fd, 2);
          }
          if (r.hp <= 0) {
            r.state = 'dying';
            r.deathTimer = 0;
            this.roachesDefeated += 1;
            this.sound.playRoachDefeat();
            this.spawnBurst(r.pos.x, r.pos.y + 0.06, r.pos.z, 0x38bdf8, 12);

            const rem = this.roaches.filter((x) => x.state === 'alive').length;
            if (rem === 0) {
              this.skillPoints += 1;
              this.saveData = { ...this.saveData, skillPoints: this.skillPoints };
              persistSave(this.saveData);
              this.pushFeedback(
                'bag_full',
                '室内のゴキブリを全滅！ +1 スキルポイント獲得',
                'あとはゴミ分別と探し物回収を完了しよう',
              );
              this.checkStageClear();
            } else {
              this.pushFeedback(
                'correct',
                `ゴキブリを撃退！（残り ${rem}匹）`,
                'ゴミの陰や奥の部屋もヘッドランプで照らして探そう',
              );
            }
            this.emitHud();
          }
        }
      }
    }
  }

  private updateCockroaches(dt: number, elapsed: number) {
    const camForward = this._vecC.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const canSeePlayer = this.phase === 'playing' && (this.doorOpen || this.playerPos.z < 2.75);

    for (const r of this.roaches) {
      if (r.state === 'dead') continue;

      if (r.state === 'dying') {
        r.deathTimer += dt;
        const flip = Math.min(r.deathTimer / 0.22, 1);
        r.rig.bodyGroup.rotation.z = flip * Math.PI;
        r.rig.bodyGroup.position.y = 0.015 + Math.sin(flip * Math.PI) * 0.032;
        const twitch = r.deathTimer < 0.9 ? Math.sin(r.deathTimer * 48) * 0.55 * (1 - r.deathTimer / 0.9) : 0;
        r.rig.legs.forEach((leg, idx) => {
          leg.rotation.y = (idx % 2 === 0 ? 1 : -1) * twitch;
        });
        if (r.deathTimer > 1.6) {
          const fade = Math.max(0, 1 - (r.deathTimer - 1.6) / 0.6);
          r.rig.group.scale.setScalar(fade);
          if (fade <= 0.01) {
            r.state = 'dead';
            r.rig.group.visible = false;
          }
        }
        continue;
      }

      if (r.startleCooldown > 0) r.startleCooldown -= dt;

      if (canSeePlayer && r.aiMode !== 'fleeing' && r.startleCooldown <= 0) {
        this._vecA.subVectors(r.pos, this.camera.position);
        const dist = this._vecA.length();
        let startled = false;

        if (this.headlampOn && dist < 4.5 && dist > 0.1) {
          this._vecA.divideScalar(dist);
          if (this._vecA.dot(camForward) > 0.89) {
            startled = true;
          }
        } else if (dist < 1.12) {
          startled = true;
        }

        if (startled) {
          const dest = this.findCoverSpot(r.pos.x, r.pos.z, true);
          r.aiMode = 'fleeing';
          r.targetX = dest[0];
          r.targetZ = dest[1];
          r.moveTimer = 1.6 + Math.random() * 0.9;
          r.hideTimer = 0;
          r.startleCooldown = 1.4;
          this.sound.playRoachScuttle();
        }
      }

      if (r.aiMode === 'hiding') {
        const slowPulse = Math.sin(elapsed * 2.4 + r.id * 1.9);
        const antJitter = slowPulse > 0.72 ? Math.sin(elapsed * 18 + r.id) * 0.2 : 0;
        r.rig.antennaL.rotation.y = antJitter;
        r.rig.antennaR.rotation.y = -antJitter * 0.85;
        r.rig.legs.forEach((leg) => {
          leg.rotation.y = THREE.MathUtils.damp(leg.rotation.y, 0, 14, dt);
        });

        r.hideTimer -= dt;
        if (r.hideTimer <= 0) {
          const dest = this.findCoverSpot(r.pos.x, r.pos.z, false);
          r.aiMode = 'darting';
          r.targetX = dest[0];
          r.targetZ = dest[1];
          r.moveTimer = 0.9 + Math.random() * 1.05;
        }
      } else {
        r.rig.antennaL.rotation.y = Math.sin(elapsed * 22 + r.id) * 0.34;
        r.rig.antennaR.rotation.y = -Math.sin(elapsed * 22 + r.id + 0.7) * 0.34;

        const dx = r.targetX - r.pos.x;
        const dz = r.targetZ - r.pos.z;
        const dist = Math.hypot(dx, dz);
        r.moveTimer -= dt;

        if (dist < 0.08 || r.moveTimer <= 0) {
          r.aiMode = 'hiding';
          r.hideTimer = 3.2 + Math.random() * 4.8;
        } else {
          const desiredYaw = Math.atan2(-dx, -dz);
          let diff = desiredYaw - r.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          r.yaw += diff * Math.min(1, dt * 15);

          const curSpd = r.aiMode === 'fleeing' ? r.speed * 1.85 : r.speed * 1.05;
          const stepX = r.pos.x + (dx / dist) * curSpd * dt;
          const stepZ = r.pos.z + (dz / dist) * curSpd * dt;
          if (this.isRoachFloorClear(stepX, stepZ)) {
            r.pos.x = stepX;
            r.pos.z = stepZ;
          } else {
            r.aiMode = 'hiding';
            r.hideTimer = 3.0 + Math.random() * 4.2;
          }

          r.legPhase += dt * curSpd * 42;
          r.rig.legs.forEach((leg, idx) => {
            const phase = r.legPhase + (idx % 2 === 0 ? 0 : Math.PI) + Math.floor(idx / 2) * 0.8;
            leg.rotation.y = Math.sin(phase) * 0.48;
          });
        }
      }

      r.rig.group.position.copy(r.pos);
      r.rig.group.rotation.y = r.yaw;
    }
  }

  private getPlayerSupportHeight(x: number, z: number, currentFeetY: number): number {
    // 1. Apartment floors, loft mezzanine, stairs, oshiire shelf, and walkable furniture
    let supportY = this.apartment.getApartmentSupportY(x, z, currentFeetY, PLAYER_RADIUS);

    // 2. Outdoor cleaner's crate
    if (Math.abs(x - -1.12) < 0.25 + PLAYER_RADIUS * 0.5 && Math.abs(z - 3.28) < 0.21 + PLAYER_RADIUS * 0.5) {
      if (0.34 <= currentFeetY + 0.34 && 0.34 > supportY) {
        supportY = 0.34;
      }
    }

    // 3. Unopened stuffed garbage bags (walkable / jumpable!)
    for (const bag of this.stuffedBags) {
      if (bag.opened) continue;
      const topY = bag.pos.y + bag.height * 0.86;
      if (topY > currentFeetY + 0.34) continue;
      const r = bag.radius + PLAYER_RADIUS * 0.6;
      if (Math.hypot(x - bag.pos.x, z - bag.pos.z) <= r && topY > supportY) {
        supportY = topY;
      }
    }

    // 4. Spatial-grid exact Box3 tops of nearby loose trash
    const nearby = this.querySpatialGrid(x - 0.55, x + 0.55, z - 0.55, z + 0.55);
    for (let i = 0; i < nearby.length; i++) {
      const item = nearby[i];
      if (item.state !== 'pile') continue;
      const topY = item.pos.y + item.exactHeight;
      if (topY > currentFeetY + 0.32) continue;
      const cx = item.pos.x + item.centerOffsetX;
      const cz = item.pos.z + item.centerOffsetZ;
      const hx = item.halfW + PLAYER_RADIUS * 0.68;
      const hz = item.halfD + PLAYER_RADIUS * 0.68;
      if (Math.abs(x - cx) <= hx && Math.abs(z - cz) <= hz) {
        if (topY > supportY) {
          supportY = topY;
        }
      }
    }

    return supportY;
  }

  private updateFirstPersonMovement(dt: number, elapsed: number) {
    if (this.uiModalOpen) return;

    let moveForward = 0;
    let moveRight = 0;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) moveForward += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) moveForward -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) moveRight += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) moveRight -= 1;

    const moving = moveForward !== 0 || moveRight !== 0;
    if (moving) {
      const len = Math.hypot(moveForward, moveRight);
      moveForward /= len;
      moveRight /= len;

      const speed = getMoveSpeed(this.skills);
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const dx = (-sinY * moveForward + cosY * moveRight) * speed * dt;
      const dz = (-cosY * moveForward - sinY * moveRight) * speed * dt;

      const [nx, nz] = this.resolveFullPlayerCollision(
        this.playerPos.x + dx,
        this.playerPos.z + dz,
        this.playerFeetY,
      );
      this.playerPos.x = nx;
      this.playerPos.z = nz;
      if (this.isGrounded) {
        this.walkBobPhase += dt * (8.5 + this.skills.speed * 0.9);
      }
    }

    // Idle-holding inner thought: standing still while holding trash/valuable displays flavor text + category!
    if (
      this.phase === 'playing' &&
      !this.uiModalOpen &&
      (this.holdingTrash || this.holdingValuable)
    ) {
      if (!moving && this.isGrounded) {
        this.holdIdleSec += dt;
        if (this.holdIdleSec >= 1.05 && !this.holdThought) {
          if (this.holdingTrash) {
            const catMeta = CATEGORY_META[this.holdingTrash.effectiveCategory];
            this.holdThought = {
              itemNameJa: this.holdingTrash.def.nameJa,
              flavorJa: this.holdingTrash.def.flavorJa,
              categoryLabelJa: catMeta.nameJa,
              categoryColorHex: catMeta.colorHex,
              isValuable: false,
            };
          } else if (this.holdingValuable) {
            this.holdThought = {
              itemNameJa: this.holdingValuable.def.nameJa,
              flavorJa: this.holdingValuable.def.flavorJa,
              categoryLabelJa: '部屋主の探し物（拾い物回収BOXへ）',
              categoryColorHex: '#F59E0B',
              isValuable: true,
            };
          }
          this.emitHud();
        }
      } else {
        this.holdIdleSec = 0;
        if (this.holdThought) {
          this.holdThought = null;
          this.emitHud();
        }
      }
    } else {
      this.holdIdleSec = 0;
      if (this.holdThought) {
        this.holdThought = null;
        this.emitHud();
      }
    }

    // Vertical Jump / Gravity / Stand-on-Trash & Multi-Level Loft kinematics
    const supportY = this.getPlayerSupportHeight(this.playerPos.x, this.playerPos.z, this.playerFeetY);
    const localCeiling = this.apartment.getCeilingHeightAt(
      this.playerPos.x,
      this.playerPos.z,
      this.playerFeetY,
    );

    if (!this.isGrounded || this.playerFeetY > supportY + 0.015) {
      this.isGrounded = false;
      this.playerVelY -= 15.8 * dt;
      this.playerFeetY += this.playerVelY * dt;

      const maxFeetY = Math.max(0, localCeiling - 0.82);
      if (this.playerFeetY > maxFeetY) {
        this.playerFeetY = maxFeetY;
        if (this.playerVelY > 0) this.playerVelY = 0;
      }

      if (this.playerFeetY <= supportY && this.playerVelY <= 0) {
        this.playerFeetY = supportY;
        this.playerVelY = 0;
        this.isGrounded = true;
      }
    } else {
      this.playerFeetY = THREE.MathUtils.damp(this.playerFeetY, supportY, 18, dt);
      this.playerVelY = 0;
      this.isGrounded = true;
    }

    const bob = moving && this.isGrounded ? Math.sin(this.walkBobPhase) * 0.03 : 0;
    const targetEyeY = Math.min(this.playerFeetY + EYE_HEIGHT, localCeiling - 0.16) + bob;
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, targetEyeY, 16, dt);

    const swayX = moving && this.isGrounded ? Math.cos(this.walkBobPhase * 0.5) * 0.018 : Math.sin(elapsed * 1.8) * 0.004;
    const swayY = moving && this.isGrounded ? Math.abs(Math.sin(this.walkBobPhase * 0.5)) * -0.016 : Math.cos(elapsed * 1.8) * 0.004;
    this.handsRoot.position.x = THREE.MathUtils.damp(this.handsRoot.position.x, swayX, 12, dt);
    this.handsRoot.position.y = THREE.MathUtils.damp(this.handsRoot.position.y, swayY, 12, dt);

    this.applyCameraTransform();
  }

  private resolveFullPlayerCollision(rawX: number, rawZ: number, feetY: number): [number, number] {
    const canPassDoor = this.doorOpen && this.doorOpenProgress > 0.55;
    let [x, z] = this.apartment.constrainPlayerPosition(rawX, rawZ, PLAYER_RADIUS, feetY, canPassDoor);

    let blockedByTrash = false;
    const nearbyTrash = this.querySpatialGrid(x - 0.72, x + 0.72, z - 0.72, z + 0.72);
    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;

      // 1. Loose trash collision
      for (let i = 0; i < nearbyTrash.length; i++) {
        const item = nearbyTrash[i];
        if (item.state !== 'pile') continue;
        const itemTop = item.pos.y + item.exactHeight;
        if (item.pos.y > feetY + 1.55) continue;
        if (itemTop <= feetY + 0.28) continue;

        const cx = item.pos.x + item.centerOffsetX;
        const cz = item.pos.z + item.centerOffsetZ;
        const hx = item.halfW * 0.94;
        const hz = item.halfD * 0.94;

        const qx = THREE.MathUtils.clamp(x, cx - hx, cx + hx);
        const qz = THREE.MathUtils.clamp(z, cz - hz, cz + hz);
        const dx = x - qx;
        const dz = z - qz;
        const dSq = dx * dx + dz * dz;

        if (dSq < PLAYER_RADIUS * PLAYER_RADIUS) {
          blockedByTrash = true;
          pushed = true;
          if (dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const overlap = PLAYER_RADIUS - d;
            x += (dx / d) * overlap;
            z += (dz / d) * overlap;
          } else {
            const penX = hx + PLAYER_RADIUS - Math.abs(x - cx);
            const penZ = hz + PLAYER_RADIUS - Math.abs(z - cz);
            if (penX < penZ) {
              x = cx + (x >= cx ? hx + PLAYER_RADIUS : -(hx + PLAYER_RADIUS));
            } else {
              z = cz + (z >= cz ? hz + PLAYER_RADIUS : -(hz + PLAYER_RADIUS));
            }
          }
        }
      }

      // 1B. Unopened stuffed garbage bags collision
      for (const bag of this.stuffedBags) {
        if (bag.opened) continue;
        const bagTop = bag.pos.y + bag.height;
        if (bag.pos.y > feetY + 1.55 || bagTop <= feetY + 0.3) continue;
        const dx = x - bag.pos.x;
        const dz = z - bag.pos.z;
        const minDist = bag.radius * 0.92 + PLAYER_RADIUS;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 0.0001) {
          pushed = true;
          const d = Math.sqrt(dSq);
          x = bag.pos.x + (dx / d) * minDist;
          z = bag.pos.z + (dz / d) * minDist;
        }
      }

      // 2. Outdoor sorting bin stands
      for (const bp of this.stationPositions.values()) {
        const dx = x - bp.x;
        const dz = z - bp.z;
        const minDist = 0.42 + PLAYER_RADIUS;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 0.0001) {
          pushed = true;
          const d = Math.sqrt(dSq);
          x = bp.x + (dx / d) * minDist;
          z = bp.z + (dz / d) * minDist;
        }
      }

      [x, z] = this.apartment.constrainPlayerPosition(x, z, PLAYER_RADIUS, feetY, canPassDoor);
      if (!pushed) break;
    }

    if (blockedByTrash && this.doorOpen && !this.feedback && this.clearedItems < 4) {
      this.pushFeedback(
        'info',
        'ゴミがぎっしり詰まって進めない！',
        '左クリック長押しでホールドして退かすか、Spaceでジャンプして乗ろう',
      );
      this.emitHud();
    }

    return [x, z];
  }

  private emitHud() {
    const toHudTrash = (it: TrashInstance): HeldItemHud => ({
      id: it.id,
      isValuable: false,
      kind: it.def.kind,
      nameJa: it.def.nameJa,
      effectiveCategory: it.effectiveCategory,
      sizeLabelJa: it.def.sizeLabelJa,
      volume: it.def.volume,
    });

    const toHudValuable = (v: ValuableInstance): HeldItemHud => ({
      id: 100000 + v.id,
      isValuable: true,
      valuableKind: v.def.kind,
      nameJa: v.def.nameJa,
      sizeLabelJa: v.def.sizeLabelJa,
      volume: 0,
    });

    const heldItemsHud: HeldItemHud[] = this.heldItems.map((entry) =>
      entry.entryType === 'trash' ? toHudTrash(entry.item) : toHudValuable(entry.item),
    );

    const holdingTrashHud: HeldItemHud | null = this.holdingValuable
      ? toHudValuable(this.holdingValuable)
      : this.holdingTrash
        ? toHudTrash(this.holdingTrash)
        : null;

    const roachesRemaining = this.roaches.filter((r) => r.state === 'alive').length;
    const stuffedBagsRemaining = this.stuffedBags.filter((b) => !b.opened).length;
    const valuablesHud: ValuableStatusHud[] = this.valuables.map((v) => ({
      kind: v.def.kind,
      nameJa: v.def.nameJa,
      shortJa: v.def.shortJa,
      recovered: v.state === 'recovered',
    }));
    const valuablesRecovered = valuablesHud.filter((v) => v.recovered).length;
    const colorTier = getColorSenseActiveTier(this.skills, this.skillTimers.colorSense.activeRem > 0);

    const stainsTotal = this.stains.length;
    const stainsCleaned = this.stains.filter((s) => s.cleaned).length;
    const stainsRemaining = Math.max(0, stainsTotal - stainsCleaned);

    const activeSkillsHud: ActiveSkillRuntimeHud[] = ACTIVE_SKILL_ORDER.map((sid, idx) => {
      const def = SKILL_DEFINITIONS.find((d) => d.id === sid)!;
      const lv = this.skills[sid];
      const spec = ACTIVE_SKILL_SPECS[sid][lv];
      const timer = this.skillTimers[sid];
      const cleaningKeys = ['Z', 'X', 'C'];
      return {
        id: sid,
        hotkey: this.cleaningMode ? (cleaningKeys[idx] ?? '') : (def.hotkeyLabel ?? ''),
        nameJa: def.nameJa.replace('（発動スキル）', ''),
        level: lv,
        isActive: timer.activeRem > 0,
        activeRemainingSec: timer.activeRem,
        activeDurationSec: spec.durationSec,
        cooldownRemainingSec: timer.cooldownRem,
        cooldownDurationSec: spec.cooldownSec,
        targetCategoryLabel:
          sid === 'magnet'
            ? (() => {
                const cat = this.magnetTargetCategory ?? this.resolveMagnetTargetCategory(false);
                return cat ? CATEGORY_META[cat].shortJa : undefined;
              })()
            : undefined,
      };
    });

    let lookTarget: LookTargetHud | null = null;
    if (this.lookedDoor) {
      lookTarget = {
        kind: 'door',
        nameJa: this.doorOpen ? '203号室 玄関ドア（開）' : '203号室 玄関ドア（閉）',
        actionHintJa: this.doorOpen
          ? '左クリックまたはEキーでドアを閉める'
          : '左クリックまたはEキーでドアを開ける（探し物リスト貼付あり）',
      };
    } else if (this.lookedInteriorDoor) {
      lookTarget = {
        kind: 'interior_door',
        nameJa: `${this.lookedInteriorDoor.nameJa}（${this.lookedInteriorDoor.open ? '開' : '閉'}）`,
        actionHintJa: this.lookedInteriorDoor.open
          ? '左クリックまたはEキーで閉める'
          : '左クリックまたはEキーで開ける',
      };
    } else if (this.lookedToolkit && !this.cleaningMode) {
      lookTarget = {
        kind: 'cleaning_toolkit',
        nameJa: '清掃ツールキット（5種の洗剤・モップ・スクレーパー）',
        actionHintJa: '左クリックまたはEキーで清掃モードに入る',
      };
    } else if (this.lookedCleaningDock && this.cleaningMode) {
      lookTarget = {
        kind: 'cleaning_dock',
        nameJa: '清掃ツールキット定位置',
        actionHintJa: '左クリック / E / Fキーでキットを戻して片付けモードへ',
      };
    } else if (this.lookedStain && !this.lookedStain.cleaned) {
      const st = this.lookedStain;
      const pct = Math.round(st.cleanProgress * 100);
      const properTool = CLEANING_TOOLS[st.def.properTool];
      lookTarget = {
        kind: 'stain',
        nameJa: st.def.nameJa,
        stainKind: st.spec.kind,
        stainProgressPct: pct,
        stainBlocked: this.lookedStainBlocked,
        stainResidue: st.residue,
        stainRecommendedTool: colorTier >= 1 ? st.def.properTool : undefined,
        actionHintJa: this.lookedStainBlocked
          ? 'ゴミをどかしてから掃除しよう'
          : this.cleaningMode
            ? st.residue === 'acid'
              ? '【酸性洗剤付着中】塩素系はまぜるな危険！左長押しで掃除'
              : st.residue === 'chlorine'
                ? '【塩素系付着中】酸性洗剤はまぜるな危険！左長押しで掃除'
                : colorTier >= 1
                  ? `適正ツール：${properTool.nameJa} · 左クリック長押しで掃除`
                  : `${st.def.hintJa} · 左クリック長押しで掃除`
            : '廊下の「清掃ツールキット」を取ると掃除できます',
      };
    } else if (this.lookedKeepsakeBox) {
      lookTarget = {
        kind: 'keepsake_box',
        nameJa: '拾い物回収BOX（部屋主の探し物専用）',
        actionHintJa: this.holdingValuable
          ? '右クリックで回収BOXへ投げ入れる！'
          : this.heldItems.some((e) => e.entryType === 'valuable')
            ? '左クリックで回収BOXへ入れる'
            : '玄関ドアに貼られた探し物を見つけたらここに入れよう',
      };
    } else if (this.lookedBin) {
      const meta = CATEGORY_META[this.lookedBin];
      const pct = Math.round(((this.binFillVolume.get(this.lookedBin) ?? 0) / BAG_VOLUME_CAPACITY) * 100);
      const holdingDanger =
        this.holdingValuable !== null ||
        (this.heldItems.length > 0 &&
          this.heldItems[Math.min(this.activeHandIndex, this.heldItems.length - 1)]?.entryType ===
            'valuable');
      lookTarget = {
        kind: 'bin',
        nameJa: `${meta.nameJa} ゴミ箱`,
        category: this.lookedBin,
        bagFillPct: pct,
        actionHintJa: holdingDanger
          ? '【危険！】探し物をゴミ箱に捨てると部屋主が激怒してゲームオーバー！'
          : this.holdingTrash
            ? '右クリックでゴミ箱へスローイング！'
            : this.heldItems.length > 0
              ? '右クリックで取り出してスローイング'
              : 'ゴミをここへ投げ入れよう',
      };
    } else if (this.lookedGokijet && !this.holdingGokijet) {
      lookTarget = {
        kind: 'gokijet',
        nameJa: 'ゴキジェット PRO',
        actionHintJa: '左クリックで装備 → 右クリックで噴射！',
      };
    } else if (this.lookedRoach) {
      lookTarget = {
        kind: 'cockroach',
        nameJa: this.lookedRoach.aiMode === 'hiding' ? 'ゴキブリ（物陰に潜伏中）' : 'ゴキブリ（害虫）',
        actionHintJa: this.holdingGokijet
          ? '右クリック長押しでゴキジェット噴射！'
          : 'ドア外のゴキジェットを装備して駆除しよう',
      };
    } else if (this.lookedValuable) {
      lookTarget = {
        kind: 'valuable',
        nameJa: `【探し物】${this.lookedValuable.def.nameJa}`,
        sizeLabelJa: this.lookedValuable.def.sizeLabelJa,
        actionHintJa: '左クリックでホールド → ドア右の「拾い物回収BOX」へ！',
      };
    } else if (this.lookedStuffedBag && !this.lookedStuffedBag.opened) {
      const isTight = this.lookedStuffedBag.tightness === 'tight';
      lookTarget = {
        kind: 'stuffed_bag',
        nameJa: isTight
          ? `固く縛られた大盛りゴミ袋（中に${this.lookedStuffedBag.containedItems.length}個）`
          : `パンパンのゴミ袋（中に${this.lookedStuffedBag.containedItems.length}個）`,
        actionHintJa: isTight
          ? '左クリック長押し（長め）で固い結び目をほどこう！'
          : '左クリック長押しで袋の口を開けよう！',
      };
    } else if (this.lookedTrash) {
      const def = this.lookedTrash.def;
      lookTarget = {
        kind: 'trash',
        nameJa: def.nameJa,
        category: colorTier >= 1 ? this.lookedTrash.effectiveCategory : undefined,
        sizeLabelJa: def.sizeLabelJa,
        actionHintJa: '左クリックでホールド',
      };
    }

    const binFillMap: Partial<Record<TrashCategory, number>> = {};
    const binSealedMap: Partial<Record<TrashCategory, number>> = {};
    for (const cat of this.stage.activeCategories) {
      binFillMap[cat] = Math.round(((this.binFillVolume.get(cat) ?? 0) / BAG_VOLUME_CAPACITY) * 100);
      binSealedMap[cat] = this.binSealedCount.get(cat) ?? 0;
    }

    const bagOpenLabelJa = this.openingBag
      ? this.openingBag.tightness === 'tight'
        ? '固い結び目をほどいています…'
        : 'ゴミ袋を開封中…'
      : null;

    this.onStateChange({
      phase: this.phase,
      stageId: this.stage.id,
      isPointerLocked: this.isPointerLocked,
      doorOpen: this.doorOpen,
      totalItems: this.actualTotalItems,
      clearedItems: this.clearedItems,
      remainingItems: Math.max(0, this.actualTotalItems - this.clearedItems),
      stuffedBagsTotal: this.stuffedBags.length,
      stuffedBagsRemaining,
      bagOpenProgress: this.bagOpenProgress,
      bagOpenLabelJa,
      valuables: valuablesHud,
      valuablesRecovered,
      valuablesTotal: valuablesHud.length,
      gameOverReasonJa: this.gameOverReasonJa,
      gameOverItemNameJa: this.gameOverItemNameJa,
      roachesTotal: this.stage.roachCount,
      roachesRemaining,
      headlampOn: this.headlampOn,
      holdingTrash: holdingTrashHud,
      holdingGokijet: this.holdingGokijet,
      isSpraying: this.isSpraying,
      cleaningMode: this.cleaningMode,
      activeCleaningTool: this.activeCleaningTool,
      isCleaningAction: this.isCleaningAction,
      stainsTotal,
      stainsCleaned,
      stainsRemaining,
      totalBagsSealed: this.totalBagsSealed,
      binFillMap,
      binSealedMap,
      heldItems: heldItemsHud,
      activeHandIndex: this.activeHandIndex,
      carryCapacity: getCarryCapacity(this.skills),
      lastStackedCategory: this.lastStackedCategory,
      activeSkills: activeSkillsHud,
      hasUnlockableSkill: hasAnyUnlockableSkill(this.skills, this.skillPoints),
      lookTarget,
      skillPoints: this.skillPoints,
      skills: { ...this.skills },
      combo: this.combo,
      maxCombo: this.maxCombo,
      correctCount: this.correctCount,
      mistakeCount: this.mistakeCount,
      elapsedSec: this.elapsedSec,
      feedback: this.feedback,
      sortPopup: this.sortPopup,
      holdThought: this.holdThought,
      webglError: this.webglError,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('contextmenu', this.handleContextMenu);
      dom.removeEventListener('mousedown', this.handleMouseDown);
      dom.removeEventListener('wheel', this.handleWheel);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);

    this.clearTrashBatches();
    this.clearStains();
    for (const sf of this.sparkleFlashes) {
      sf.mat.dispose();
    }
    this.sparkleFlashes = [];
    this.stainPlaneGeo?.dispose();
    this.stainSenseRingGeo?.dispose();
    for (const hr of this.handColorRings) {
      (hr.material as THREE.Material).dispose();
    }
    this.handColorRings = [];
    this.rainLines?.geometry.dispose();
    this.rainMat?.dispose();
    this.apartment?.dispose();
    this.factory?.dispose();
    this.textures?.dispose();
    this.sound.dispose();

    if (this.scene?.environment) {
      this.scene.environment.dispose();
    }
    this.renderer?.dispose();
    if (dom && dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
