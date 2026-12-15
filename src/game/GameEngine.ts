import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createApartmentDiorama,
  DOORWAY_LINTEL_Y,
  ROOM_BOUNDS,
  ROOM_CEILING_Y,
  type ApartmentScene,
} from './apartment';
import { SoundEngine } from './audio';
import {
  BAG_VOLUME_CAPACITY,
  CATEGORY_META,
  getCarryCapacity,
  getInteractReach,
  getMoveSpeed,
  loadSave,
  persistSave,
  resolveEffectiveCategory,
  SKILL_DEFINITIONS,
  STAGES,
  TRASH_DEFINITIONS,
} from './stages';
import { createTextureLibrary, type TextureLibrary } from './textures';
import {
  createTrashModelFactory,
  type CockroachRig,
  type GokijetRig,
  type SortingStationRig,
  type TrashModelFactory,
  type TrashPrototype,
} from './trashModels';
import type {
  FeedbackToast,
  GameHudState,
  GamePhase,
  HeldItemHud,
  LookTargetHud,
  PersistentSave,
  SkillId,
  SkillLevels,
  StageConfig,
  TrashCategory,
  TrashDefinition,
  TrashKind,
} from './types';

type ItemState = 'pile' | 'holding' | 'in_hand' | 'flying_in' | 'bouncing_back' | 'sorted';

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
  private clock = new THREE.Clock();

  private textures!: TextureLibrary;
  private apartment!: ApartmentScene;
  private factory!: TrashModelFactory;
  private sound = new SoundEngine();

  private keyLight!: THREE.DirectionalLight;
  private windowSpillLight!: THREE.PointLight;
  private doorSpillLight!: THREE.PointLight;
  private corridorLight!: THREE.PointLight;
  private hemiLight!: THREE.HemisphereLight;
  private headlampSpot!: THREE.SpotLight;
  private headlampFill!: THREE.PointLight;
  private headlampTarget = new THREE.Object3D();
  private headlampOn = false;

  // First-person camera hands rig
  private handsRoot = new THREE.Group();
  private leftHandMesh!: THREE.Group;
  private rightHandMesh!: THREE.Group;

  // Dynamic outdoor stations per stage
  private stations = new Map<TrashCategory, SortingStationRig>();
  private stationPositions = new Map<TrashCategory, THREE.Vector3>();
  private binProxies: THREE.Object3D[] = [];
  private binFillVolume = new Map<TrashCategory, number>();
  private binSealedCount = new Map<TrashCategory, number>();
  private totalBagsSealed = 0;

  // GPU-Instanced Trash, 2D Spatial Hash Grid, Gokijet, Cockroaches & effects
  private trashItems: TrashInstance[] = [];
  private trashBatches = new Map<string, TrashInstancedBatch>();
  private ringBatches = new Map<TrashCategory, THREE.InstancedMesh>();
  private activeTrashItems = new Set<TrashInstance>();
  private spatialGrid = new Map<number, TrashInstance[]>();
  private spatialQueryStamp = 0;
  private actualTotalItems = STAGES[0].totalItems;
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

  // Active LMB-Hold + RMB-Stack + Spray state
  private holdingTrash: TrashInstance | null = null;
  private holdingGokijet = false;
  private isSpraying = false;
  private sprayEmitAcc = 0;
  private spraySoundAcc = 0;
  private heldItems: TrashInstance[] = [];
  private activeHandIndex = 0;
  private lookedTrash: TrashInstance | null = null;
  private lookedBin: TrashCategory | null = null;
  private lookedGokijet = false;
  private lookedRoach: RoachInstance | null = null;
  private lastRaycastMs = 0;
  private lastHudEmitMs = 0;
  private lastGrimeMs = 0;

  // Persistent progression & skills
  private saveData: PersistentSave;
  private skillPoints = 0;
  private skills: SkillLevels;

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
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
    const d = 5.5;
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
    this.apartment = createApartmentDiorama(this.textures);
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

    // Attach first-person gloved cleaner hands to camera
    this.leftHandMesh = this.factory.createGlovedHand('left');
    this.leftHandMesh.position.set(-0.34, -0.32, -0.44);
    this.leftHandMesh.rotation.set(0.24, 0.2, -0.14);
    this.handsRoot.add(this.leftHandMesh);

    this.rightHandMesh = this.factory.createGlovedHand('right');
    this.rightHandMesh.position.set(0.34, -0.32, -0.44);
    this.rightHandMesh.rotation.set(0.24, -0.2, 0.14);
    this.handsRoot.add(this.rightHandMesh);
    this.camera.add(this.handsRoot);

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

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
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

    // Clear previous GPU-instanced trash batches, spatial grid, stations, roaches, and sealed bags
    this.clearTrashBatches();
    this.holdingTrash = null;
    this.holdingGokijet = false;
    this.isSpraying = false;
    this.heldItems = [];
    this.activeHandIndex = 0;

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
    this.lookedBin = null;
    this.lookedGokijet = false;
    this.lookedRoach = null;
    this.lookedDoor = false;
    this.feedback = null;
    this.feedbackTimer = 0;
    this.hoverHalo.visible = false;
    this.headlampOn = false;
    this.headlampSpot.intensity = 0;
    this.headlampFill.intensity = 0;

    // Reset entrance door to CLOSED so opening it dramatically reveals the towering trash wall!
    this.doorOpen = false;
    this.doorOpenProgress = 0;
    this.doorRevealedOnce = false;
    this.apartment.setDoorOpenProgress(0);
    this.doorSpillLight.intensity = 0.08;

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
    this.spawnCockroaches(found);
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
      '部屋は真っ暗です · Shiftでヘッドランプ点灯 / 左長押しでホールド',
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
    this.skills = {
      capacity: 0,
      speed: 0,
      colorSense: 0,
      reach: 0,
      spBonus: 0,
    };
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
      const ringR = Math.max(Math.max(item.halfW, item.halfD) * 0.96, 0.12);
      this._vecB.set(item.pos.x + item.centerOffsetX, item.pos.y + 0.015, item.pos.z + item.centerOffsetZ);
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

  // === Packed Floor-to-Ceiling 1R Trash Pile Spawner (Supports 1,200+ Items via InstancedMesh + Spatial Grid!) ===
  private spawnPackedTrashPile(stage: StageConfig) {
    const seedNum = stage.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 2026);
    const rand = seededRandom(seedNum);
    const isExtreme = stage.totalItems >= 500;

    // Build balanced pool covering all active categories
    const allKinds = Object.keys(TRASH_DEFINITIONS) as TrashKind[];
    const byEffective = new Map<TrashCategory, TrashKind[]>();
    for (const cat of stage.activeCategories) byEffective.set(cat, []);
    for (const kind of allKinds) {
      const eff = resolveEffectiveCategory(TRASH_DEFINITIONS[kind], stage.activeCategories);
      byEffective.get(eff)?.push(kind);
    }

    const kinds: TrashKind[] = [];
    for (let i = 0; i < stage.totalItems; i++) {
      const targetCat = stage.activeCategories[i % stage.activeCategories.length];
      const candidates = byEffective.get(targetCat);
      if (candidates && candidates.length > 0) {
        kinds.push(candidates[Math.floor(rand() * candidates.length)]);
      } else {
        kinds.push(allKinds[i % allKinds.length]);
      }
    }
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }

    // Phase A quota: solid floor-to-above-eye-level wall right behind the closed entrance door!
    const entranceQuota = Math.min(
      isExtreme ? 130 : Math.max(54, Math.floor(stage.totalItems * 0.52)),
      stage.totalItems,
    );
    const entranceKinds = kinds.slice(0, entranceQuota).sort(
      (a, b) => TRASH_DEFINITIONS[b].volume - TRASH_DEFINITIONS[a].volume + (rand() - 0.5) * 12,
    );
    const interiorKinds = kinds.slice(entranceQuota).sort(
      (a, b) => TRASH_DEFINITIONS[b].volume - TRASH_DEFINITIONS[a].volume + (rand() - 0.5) * 16,
    );
    const orderedKinds = [...entranceKinds, ...interiorKinds];

    // Phase A: 8 tightly interlocking columns right behind the closed door (z=2.54 & z=2.16)
    const entranceWallCols: Array<[number, number]> = [
      [-0.58, 2.52],
      [-0.24, 2.54],
      [0.1, 2.54],
      [0.42, 2.51],
      [-0.52, 2.16],
      [-0.18, 2.18],
      [0.16, 2.18],
      [0.44, 2.15],
    ];

    // Phase B: Pre-computed room-wide valid columns for extreme ceiling-packing + organic mounds
    const roomGridCells: Array<[number, number]> = [];
    for (let gx = -2.04; gx <= 2.04; gx += 0.27) {
      for (let gz = -2.44; gz <= 2.46; gz += 0.27) {
        if (this.getFurnitureSurfaceY(gx, gz, 0.08) !== null) {
          roomGridCells.push([gx, gz]);
        }
      }
    }

    const interiorMounds: Array<{ x: number; z: number; spreadX: number; spreadZ: number }> = [
      { x: -0.08, z: 1.62, spreadX: 0.98, spreadZ: 0.44 },
      { x: 0.02, z: -0.45, spreadX: 0.92, spreadZ: 0.82 },
      { x: -0.92, z: -1.18, spreadX: 0.68, spreadZ: 0.94 },
      { x: -0.82, z: 0.72, spreadX: 0.72, spreadZ: 0.78 },
      { x: 1.02, z: 0.82, spreadX: 0.78, spreadZ: 0.84 },
      { x: 1.55, z: -1.38, spreadX: 0.6, spreadZ: 0.92 },
      { x: 0.05, z: -1.88, spreadX: 1.05, spreadZ: 0.58 },
      { x: 1.18, z: 1.92, spreadX: 0.65, spreadZ: 0.55 },
    ];

    const doorwayCeilingCap = 2.2;
    const interiorCeilingCap = isExtreme ? 2.9 : stage.totalItems >= 200 ? 2.55 : 2.34;

    // Count instances per prototype & category as we pack valid placements
    const protoCounts = new Map<string, number>();
    const protoMap = new Map<string, TrashPrototype>();
    const ringCounts = new Map<TrashCategory, number>();
    for (const cat of stage.activeCategories) ringCounts.set(cat, 0);

    for (let i = 0; i < orderedKinds.length; i++) {
      const kind = orderedKinds[i];
      const def = TRASH_DEFINITIONS[kind];
      const effectiveCategory = resolveEffectiveCategory(def, stage.activeCategories);
      const variantSeed = i + 1;
      const proto = this.factory.getTrashPrototype(kind, variantSeed);

      const rotY = rand() * Math.PI * 2;
      const tiltX = (rand() - 0.5) * 0.1;
      const tiltZ = (rand() - 0.5) * 0.1;
      // Slightly denser scale on extreme 1,200-item stage so wall-to-wall floor-to-ceiling fits tightly
      const baseScale = isExtreme
        ? 0.96 + ((variantSeed * 17) % 10) * 0.012
        : 1.08 + ((variantSeed * 17) % 10) * 0.014;

      const bounds = this.measureRotatedProtoBounds(proto.localBox, tiltX, rotY, tiltZ, baseScale);
      const { minYOffset, halfW, halfD, exactHeight, centerOffsetX, centerOffsetZ } = bounds;

      let foundSpot = false;
      let bestX = -0.1;
      let bestZ = 1.95;
      let bestY = 0;
      let bestScore = Infinity;

      const isEntranceWallItem = i < entranceQuota;
      const attempts = isExtreme ? 26 : 18;

      for (let attempt = 0; attempt < attempts; attempt++) {
        let cx: number;
        let cz: number;

        if (isEntranceWallItem && attempt < (isExtreme ? 16 : 14)) {
          const col = entranceWallCols[(i + attempt) % entranceWallCols.length];
          cx = THREE.MathUtils.clamp(col[0] + (rand() - 0.5) * 0.15, -0.78, 0.58);
          cz = THREE.MathUtils.clamp(col[1] + (rand() - 0.5) * 0.12, 1.94, 2.58 - halfD * 0.45);
        } else if (isExtreme && roomGridCells.length > 0) {
          // Sample across the entire room floor/bed/table grid so the hoard rises wall-to-wall up to the ceiling!
          const cell = roomGridCells[Math.floor(rand() * roomGridCells.length)];
          cx = THREE.MathUtils.clamp(
            cell[0] + (rand() - 0.5) * 0.24,
            ROOM_BOUNDS.minX + halfW + 0.04,
            ROOM_BOUNDS.maxX - halfW - 0.04,
          );
          cz = THREE.MathUtils.clamp(
            cell[1] + (rand() - 0.5) * 0.24,
            ROOM_BOUNDS.minZ + halfD + 0.04,
            2.58 - halfD * 0.45,
          );
        } else {
          const mound = interiorMounds[(i + attempt) % interiorMounds.length];
          const rx = (rand() + rand() - 1) * mound.spreadX;
          const rz = (rand() + rand() - 1) * mound.spreadZ;
          cx = THREE.MathUtils.clamp(
            mound.x + rx,
            ROOM_BOUNDS.minX + halfW + 0.06,
            ROOM_BOUNDS.maxX - halfW - 0.06,
          );
          cz = THREE.MathUtils.clamp(
            mound.z + rz,
            ROOM_BOUNDS.minZ + halfD + 0.06,
            2.56 - halfD * 0.45,
          );
        }

        const furnY = this.getFurnitureSurfaceY(cx + centerOffsetX, cz + centerOffsetZ, Math.max(halfW, halfD));
        if (furnY === null) continue;

        const stackedY = this.computeSupportY(
          cx + centerOffsetX,
          cz + centerOffsetZ,
          halfW,
          halfD,
          furnY,
          null,
        );

        const capY = cz > 1.92 ? doorwayCeilingCap : interiorCeilingCap;
        if (stackedY + exactHeight > capY) continue;
        if (!isExtreme) {
          const maxAllowedY = furnY + (stage.pileMaxLayers - 1) * 0.22;
          if (stackedY > maxAllowedY && attempt < attempts - 4) continue;
        }

        const score = stackedY + rand() * 0.09;
        if (score < bestScore) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
          bestY = stackedY;
          foundSpot = true;
          if (bestScore < 0.025) break;
        }
      }

      // Deterministic full-room fallback scan on extreme mode so every single gap up to 2.90m gets packed!
      if (!foundSpot && isExtreme) {
        const startIdx = (i * 17) % roomGridCells.length;
        for (let k = 0; k < roomGridCells.length; k += 2) {
          const cell = roomGridCells[(startIdx + k) % roomGridCells.length];
          const cx = THREE.MathUtils.clamp(
            cell[0],
            ROOM_BOUNDS.minX + halfW + 0.04,
            ROOM_BOUNDS.maxX - halfW - 0.04,
          );
          const cz = THREE.MathUtils.clamp(
            cell[1],
            ROOM_BOUNDS.minZ + halfD + 0.04,
            2.56 - halfD * 0.45,
          );
          const furnY = this.getFurnitureSurfaceY(cx + centerOffsetX, cz + centerOffsetZ, Math.max(halfW, halfD));
          if (furnY === null) continue;
          const stackedY = this.computeSupportY(cx + centerOffsetX, cz + centerOffsetZ, halfW, halfD, furnY, null);
          const capY = cz > 1.92 ? doorwayCeilingCap : interiorCeilingCap;
          if (stackedY + exactHeight <= capY) {
            bestX = cx;
            bestZ = cz;
            bestY = stackedY;
            foundSpot = true;
            break;
          }
        }
      }

      // If the room is physically 100% full to the ceiling, skip gracefully so zero items ever clip the ceiling!
      if (!foundSpot) continue;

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
        minYOffset,
        handGroup: null,
        state: 'pile',
        pos: new THREE.Vector3(bestX, bestY, bestZ),
        vel: new THREE.Vector3(),
        baseRotY: rotY,
        tiltX,
        tiltZ,
        halfW,
        halfD,
        exactHeight,
        centerOffsetX,
        centerOffsetZ,
        supportY: bestY,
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
        flyIsCorrect: false,
        scaleCurrent: 1,
      };

      this.trashItems.push(item);
      this.addToSpatialGrid(item);
    }

    this.actualTotalItems = this.trashItems.length;

    // Allocate GPU InstancedMesh batches (~65 draw calls TOTAL even for 1,200 multi-part trash items!)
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

    // Allocate 10 GPU InstancedMesh batches for Skill Lv2 category color-sense aura rings
    const ringGeo = this.factory.getCategoryRingGeometry();
    for (const [cat, count] of ringCounts.entries()) {
      if (count <= 0) continue;
      const rMesh = new THREE.InstancedMesh(ringGeo, this.factory.getCategoryRingMaterial(cat), count);
      rMesh.frustumCulled = false;
      rMesh.visible = this.skills.colorSense >= 2;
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

  private applyColorSenseVisuals() {
    const showRoomRings = this.skills.colorSense >= 2;
    for (const rm of this.ringBatches.values()) {
      rm.visible = showRoomRings;
    }
  }

  private getFurnitureSurfaceY(x: number, z: number, radius: number): number | null {
    let surface = 0;
    for (const obs of this.apartment.obstacles) {
      if (
        x + radius * 0.6 > obs.minX &&
        x - radius * 0.6 < obs.maxX &&
        z + radius * 0.6 > obs.minZ &&
        z - radius * 0.6 < obs.maxZ
      ) {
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

  // O(1) Localized Pile Support Recalculation (only updates the affected neighborhood and wakes falling items!)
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
      const furnY = this.getFurnitureSurfaceY(ix, iz, Math.max(item.halfW, item.halfD)) ?? 0;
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
    if (x < -2.14 || x > 2.14 || z < -2.54 || z > 2.48) return false;
    for (const obs of this.apartment.obstacles) {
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

    // 1. Dark shadows along wall baseboards & furniture edges
    const staticShadows: Array<[number, number]> = [
      [-1.52, 1.55], [-1.52, 0.45], [-1.52, -0.35], [-2.08, -1.2], [-2.08, -2.15],
      [2.08, 2.2], [2.08, 1.38], [1.65, 0.85], [1.65, 0.12], [1.05, -0.75],
      [1.05, -1.65], [1.05, -2.35], [-0.55, -2.46], [0.42, -2.46], [-1.45, -2.46],
      [-0.62, -0.45], [0.66, -0.45], [0.02, -0.9], [0.02, 0.02], [1.55, 2.38],
      [-1.55, 2.38],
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
      if (distFromSelf < 0.35) continue; // Move to a different hiding spot
      let score = rng() * 0.75;
      if (awayFromPlayer) {
        const distFromPlayer = Math.hypot(c[0] - this.playerPos.x, c[1] - this.playerPos.z);
        score += distFromPlayer * 1.4 - Math.abs(distFromSelf - 1.7) * 0.35;
      } else {
        // Short sneaky dart (0.65m - 1.9m) between nearby hiding spots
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

  // === Interactive Entrance Door Open / Close ===
  private toggleEntranceDoor() {
    this.doorOpen = !this.doorOpen;
    this.sound.playDoorToggle(this.doorOpen);

    if (this.doorOpen && !this.doorRevealedOnce) {
      this.doorRevealedOnce = true;
      // Dramatic first-reveal spill: nudge high doorway items slightly forward onto the threshold!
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
      this.pushFeedback(
        'info',
        this.actualTotalItems >= 500
          ? `天井まで限界パンパン（全${this.actualTotalItems}個）のゴミ壁が…！`
          : '目線の上までぎっしりゴミの壁が…！',
        'Shiftでヘッドランプ点灯 · 左長押しでホールド / Spaceでゴミの上に登れる',
      );
    }
    this.emitHud();
  }

  // === First-Person Hold (LMB-Hold), Release-Drop (LMB-Up), Stack/Spray (RMB) ===
  private holdLookedTrash() {
    if (!this.lookedTrash || this.lookedTrash.state !== 'pile') return;
    if (this.holdingTrash || this.holdingGokijet) return;

    const item = this.lookedTrash;
    const prevX = item.pos.x + item.centerOffsetX;
    const prevZ = item.pos.z + item.centerOffsetZ;
    item.state = 'holding';
    this.lookedTrash = null;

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
    // Lifting a trash item flushes out any cockroach hiding underneath/beside it!
    this.disturbRoachesNear(prevX, prevZ, 1.05);
    this.emitHud();
  }

  private holdGokijet() {
    if (this.holdingTrash || this.holdingGokijet) return;
    this.holdingGokijet = true;
    this.lookedGokijet = false;
    this.handsRoot.add(this.gokijet.group);
    this.gokijet.group.scale.setScalar(1.0);
    this.sound.playPickup('nonburnable');
    this.pushFeedback(
      'info',
      'ゴキジェットをホールド中',
      '左クリックを離さずゴキブリに近づき、右クリックで噴射して倒そう！',
    );
    this.emitHud();
  }

  private stackHoldingTrash() {
    if (!this.holdingTrash) return;
    const capacity = getCarryCapacity(this.skills);
    if (this.heldItems.length >= capacity) {
      this.sound.playWrong();
      this.pushFeedback(
        'info',
        `スタック上限です（最大 ${capacity}個）`,
        '外のゴミ箱へ運んで離すか、スキルで所持上限をアップしよう',
      );
      this.emitHud();
      return;
    }

    const item = this.holdingTrash;
    this.holdingTrash = null;
    item.state = 'in_hand';
    this.heldItems.push(item);
    this.activeHandIndex = this.heldItems.length - 1;
    this.sound.playStack();
    this.pushFeedback(
      'info',
      `${item.def.nameJa} をスタック（${this.heldItems.length}/${capacity}）`,
      '続けて別のゴミを左クリック長押しでホールドできます',
    );
    this.emitHud();
  }

  private tryDropSpecificTrashIntoBin(item: TrashInstance, targetBin: TrashCategory) {
    const handGrp = this.ensureItemHandGroup(item);
    handGrp.getWorldPosition(this._vecA);
    this.scene.add(handGrp);
    handGrp.position.copy(this._vecA);
    handGrp.scale.setScalar(0.95);

    const binPos = this.stationPositions.get(targetBin);
    if (!binPos) return;

    const isCorrect = item.effectiveCategory === targetBin;
    item.state = 'flying_in';
    item.flyStart.copy(this._vecA);
    item.flyEnd.set(binPos.x, 0.84, binPos.z);
    item.flyProgress = 0;
    item.flyDuration = isCorrect ? 0.28 : 0.24;
    item.flyTargetBin = targetBin;
    item.flyIsCorrect = isCorrect;
    this.activeTrashItems.add(item);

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
    const item = this.heldItems.splice(idx, 1)[0];
    this.activeHandIndex = Math.max(0, Math.min(this.activeHandIndex, this.heldItems.length - 1));
    this.tryDropSpecificTrashIntoBin(item, targetBin);
  }

  private dropTrashToFloor(item: TrashInstance) {
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    let dropX = this.playerPos.x + forwardX * 0.72;
    let dropZ = this.playerPos.z + forwardZ * 0.72;
    if (this.playerPos.z <= 2.8) {
      dropX = THREE.MathUtils.clamp(dropX, -2.05, 2.05);
      dropZ = THREE.MathUtils.clamp(dropZ, -2.45, 2.55);
    } else {
      dropX = THREE.MathUtils.clamp(dropX, -4.8, 4.8);
      dropZ = THREE.MathUtils.clamp(dropZ, 3.02, 5.55);
    }

    this.releaseItemHandGroup(item);
    item.state = 'pile';
    item.pos.set(dropX, Math.max(this.playerFeetY + 0.65, 0.55), dropZ);
    item.vel.set(0, -0.5, 0);
    item.scaleCurrent = 1;
    this.addToSpatialGrid(item);
    this.activeTrashItems.add(item);
    this.recalculatePileSupportsNear(dropX, dropZ, 0.85);
    this.syncItemInstanceTransform(item, true);
    this.emitHud();
  }

  private dropStackedItemToFloor() {
    if (this.heldItems.length === 0) return;
    const idx = Math.min(this.activeHandIndex, this.heldItems.length - 1);
    const item = this.heldItems.splice(idx, 1)[0];
    this.activeHandIndex = Math.max(0, Math.min(this.activeHandIndex, this.heldItems.length - 1));
    this.dropTrashToFloor(item);
  }

  private dropGokijetToWorld() {
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    let dx = this.playerPos.x + forwardX * 0.68;
    let dz = this.playerPos.z + forwardZ * 0.68;
    if (this.playerPos.z <= 2.8) {
      dx = THREE.MathUtils.clamp(dx, -2.05, 2.05);
      dz = THREE.MathUtils.clamp(dz, -2.45, 2.55);
    } else {
      dx = THREE.MathUtils.clamp(dx, -4.8, 4.8);
      dz = THREE.MathUtils.clamp(dz, 3.04, 5.55);
    }
    // Rest cleanly on crate if dropped near outdoor crate, else on floor/support height
    let dy = 0;
    if (Math.abs(dx - -1.12) < 0.34 && Math.abs(dz - 3.28) < 0.3) {
      dy = 0.34;
    } else {
      const furnY = this.getFurnitureSurfaceY(dx, dz, 0.08);
      dy = furnY ?? 0;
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
    if (this.clearedItems >= this.actualTotalItems && roachesLeft === 0) {
      // Seal any remaining partial bags on stage clear!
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
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.sound.playStageClear();
      this.spawnBurst(this.playerPos.x, this.playerPos.y, this.playerPos.z - 1, 0xfacc15, 22);
      this.pushFeedback(
        'bag_full',
        '完全清掃完了！ゴミもゴキブリも一掃しました！',
        '獲得したスキルポイントで次の案件に向けて強化しよう',
      );
      this.emitHud();
    } else if (this.clearedItems >= this.actualTotalItems && roachesLeft > 0) {
      this.pushFeedback(
        'info',
        `ゴミ分別完了！残りゴキブリ ${roachesLeft}匹 を退治しよう`,
        'ドアの外のゴキジェットを左長押しで持ち、右クリックで噴射！',
      );
      this.emitHud();
    }
  }

  private resolveItemArrival(item: TrashInstance) {
    const bin = item.flyTargetBin!;
    const binPos = this.stationPositions.get(bin)!;
    const station = this.stations.get(bin)!;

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
      this.spawnBurst(binPos.x, 0.84, binPos.z, CATEGORY_META[bin].colorNum, 10);

      // Volume-based swelling! Larger trash swells the bag significantly more
      const prevVol = this.binFillVolume.get(bin) ?? 0;
      let nextVol = prevVol + item.def.volume;
      let sealedThisDrop = false;

      while (nextVol >= BAG_VOLUME_CAPACITY) {
        nextVol -= BAG_VOLUME_CAPACITY;
        this.sealBagAndAwardSp(bin);
        sealedThisDrop = true;
      }
      this.binFillVolume.set(bin, nextVol);
      station.setFillRatio(nextVol / BAG_VOLUME_CAPACITY);

      if (this.clearedItems >= this.actualTotalItems) {
        this.checkStageClear();
      } else if (!sealedThisDrop) {
        const meta = CATEGORY_META[bin];
        this.pushFeedback(
          'correct',
          `${item.def.nameJa}（${item.def.sizeLabelJa}）→ ${meta.shortJa} OK`,
          `ゴミ袋容量 ${Math.round(nextVol)}% · コンボ ${this.combo}`,
        );
      }
    } else {
      // Wrong category -> bounce out onto corridor floor in front of bin & show clear reason
      this.combo = 0;
      this.mistakeCount += 1;
      this.sound.playWrong();
      this.spawnBurst(binPos.x, 0.84, binPos.z, 0xef4444, 8);

      const correctMeta = CATEGORY_META[item.effectiveCategory];
      this.pushFeedback(
        'wrong',
        `分別ミス：${item.def.nameJa} は「${correctMeta.nameJa}」です`,
        item.def.reasonJa,
      );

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

    // Stack sealed bags neatly along the exterior wall left of the entrance door
    const idx = this.totalBagsSealed - 1;
    const col = idx % 5;
    const layer = Math.floor(idx / 5);
    const end = new THREE.Vector3(-1.55 - col * 0.48, layer * 0.4, 3.24);
    this.sealedBagFlights.push({ mesh: bagMesh, start, end, progress: 0 });

    this.sound.playBagSealed();
    this.spawnBurst(start.x, 0.85, start.z, 0xfacc15, 14);

    if (spGain > 0) {
      this.pushFeedback(
        'bag_full',
        `${CATEGORY_META[category].shortJa}ゴミ袋が満タン！ +${spGain} スキルポイント獲得`,
        'Tabキーまたは右上の「スキル」から便利機能を解放できます',
      );
    }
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
    this.feedbackTimer = type === 'wrong' || type === 'bag_full' ? 3.5 : 2.1;
  }

  // === Input Events (First-Person Pointer Lock + Right-Click Pickup + Bin Drop) ===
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
    if (this.phase === 'title' || this.uiModalOpen) return;

    // Left-Click Hold: Open/close door, or grab & hold trash/Gokijet (or click bin with stacked items to drop!)
    if (e.button === 0) {
      if (this.phase === 'playing') {
        this.updateCrosshairTarget();
        if (this.lookedDoor && !this.holdingTrash && !this.holdingGokijet) {
          this.toggleEntranceDoor();
        } else if (this.lookedGokijet && !this.holdingTrash && !this.holdingGokijet) {
          this.holdGokijet();
        } else if (this.lookedTrash && !this.holdingTrash && !this.holdingGokijet) {
          this.holdLookedTrash();
        } else if (this.lookedBin && !this.holdingTrash && !this.holdingGokijet && this.heldItems.length > 0) {
          this.tryDropStackedIntoBin(this.lookedBin);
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

    // Right-Click: While holding trash -> STACK! While holding Gokijet -> SPRAY!
    if (e.button === 2 && this.phase === 'playing') {
      e.preventDefault();
      if (this.holdingGokijet) {
        this.isSpraying = true;
        this.emitHud();
      } else if (this.holdingTrash) {
        this.stackHoldingTrash();
      } else {
        this.updateCrosshairTarget();
        if (this.lookedBin && this.heldItems.length > 0) {
          this.tryDropStackedIntoBin(this.lookedBin);
        }
      }
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase === 'title' || this.uiModalOpen) return;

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
    // Releasing Left-Click drops the currently held item (into bin if aiming at bin, else floor!)
    if (e.button === 0) {
      this.isDragLooking = false;
      this.isSpraying = false;
      if (this.phase === 'playing') {
        if (this.holdingTrash) {
          this.updateCrosshairTarget();
          const item = this.holdingTrash;
          this.holdingTrash = null;
          if (this.lookedBin) {
            this.tryDropSpecificTrashIntoBin(item, this.lookedBin);
          } else {
            this.dropTrashToFloor(item);
          }
        } else if (this.holdingGokijet) {
          this.holdingGokijet = false;
          this.dropGokijetToWorld();
        }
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
    if (this.phase !== 'playing' || this.heldItems.length <= 1) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.selectHandSlot(this.activeHandIndex + dir);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.uiModalOpen) return;
    this.keysPressed.add(e.code);

    if (this.phase === 'title') return;

    // Shift: Toggle Headlamp ON / OFF
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
      this.toggleHeadlamp();
      return;
    }

    // Space: Jump (climb onto trash mountains!)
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

    if (e.code === 'KeyQ') {
      this.selectHandSlot(this.activeHandIndex - 1);
    } else if (e.code === 'KeyE') {
      if (this.lookedDoor) {
        this.toggleEntranceDoor();
      } else if (this.lookedBin && this.heldItems.length > 0) {
        this.tryDropStackedIntoBin(this.lookedBin);
      } else {
        this.selectHandSlot(this.activeHandIndex + 1);
      }
    } else if (e.code === 'KeyG') {
      this.dropStackedItemToFloor();
    } else if (e.code.startsWith('Digit')) {
      const n = Number(e.code.replace('Digit', '')) - 1;
      if (n >= 0 && n < this.heldItems.length) {
        this.selectHandSlot(n);
      }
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
      this.lookedBin = null;
      this.lookedGokijet = false;
      this.lookedRoach = null;
      this.lookedDoor = false;
      return;
    }

    const reach = getInteractReach(this.skills);
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    this.raycaster.far = reach;

    let bestDist = Infinity;
    let nextBin: TrashCategory | null = null;
    let nextTrash: TrashInstance | null = null;
    let nextGokijet = false;
    let nextRoach: RoachInstance | null = null;
    let nextDoor = false;

    // 0. Check interactive entrance door FIRST (also occludes interior trash/roaches while closed!)
    const doorHits = this.raycaster.intersectObjects(this.apartment.doorHitMeshes, false);
    if (doorHits.length > 0 && doorHits[0].distance < bestDist) {
      bestDist = doorHits[0].distance;
      nextDoor = true;
    }

    // 1. Check outdoor sorting bins
    const binHits = this.raycaster.intersectObjects(this.binProxies, false);
    if (binHits.length > 0 && binHits[0].distance < bestDist) {
      bestDist = binHits[0].distance;
      nextBin = binHits[0].object.userData.binCategory as TrashCategory;
      nextDoor = false;
    }

    // 2. Check outdoor Gokijet spray can (if not already holding it)
    if (!this.holdingGokijet) {
      const gokiHits = this.raycaster.intersectObjects(this.gokijetMeshes, false);
      if (gokiHits.length > 0 && gokiHits[0].distance < bestDist) {
        bestDist = gokiHits[0].distance;
        nextGokijet = true;
        nextBin = null;
        nextDoor = false;
      }
    }

    // 3. Check living stylized cockroaches (only reachable if closer than closed door)
    const roachHits = this.raycaster.intersectObjects(this.roachMeshes, false);
    for (const h of roachHits) {
      if (h.distance >= bestDist) break;
      const rid = h.object.userData.roachId as number | undefined;
      if (rid === undefined) continue;
      const r = this.roaches[rid];
      if (r && r.state === 'alive') {
        bestDist = h.distance;
        nextRoach = r;
        nextBin = null;
        nextGokijet = false;
        nextDoor = false;
        break;
      }
    }

    // 4. Spatial-grid exact Box3 raycast against nearby trash ONLY (~0.02ms even with 1,200 items!)
    if (!this.holdingTrash && !this.holdingGokijet) {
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
            nextTrash = item;
            nextBin = null;
            nextGokijet = false;
            nextRoach = null;
            nextDoor = false;
          }
        }
      }
    }

    const prevTrash = this.lookedTrash;
    const changed =
      nextTrash !== this.lookedTrash ||
      nextBin !== this.lookedBin ||
      nextGokijet !== this.lookedGokijet ||
      nextRoach !== this.lookedRoach ||
      nextDoor !== this.lookedDoor;

    this.lookedTrash = nextTrash;
    this.lookedBin = nextBin;
    this.lookedGokijet = nextGokijet;
    this.lookedRoach = nextRoach;
    this.lookedDoor = nextDoor;

    // Wake previous and newly hovered trash items for smooth hover lift/scale on their InstancedMesh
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

  // === Main Animation Loop ===
  private startLoop() {
    this.clock.start();
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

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
    // 1. Timer & feedback fade
    if (this.phase === 'playing' && !this.uiModalOpen) {
      this.elapsedSec += dt;
    }

    if (this.feedback && this.feedbackTimer > 0) {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0) {
        this.feedback = null;
        this.emitHud();
      }
    }

    // 2. Title screen view standing outside in front of the closed apartment door 203
    if (this.phase === 'title') {
      this.playerPos.set(-0.2 + Math.sin(elapsed * 0.25) * 0.28, 1.54, 4.08);
      this.yaw = Math.sin(elapsed * 0.25) * 0.1;
      this.pitch = 0.01;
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
      if (nowMs - this.lastHudEmitMs > 260 && this.phase === 'playing') {
        this.lastHudEmitMs = nowMs;
        this.emitHud();
      }
    }

    // 3. Entrance door smooth swing, swaying curtains, door spill light & headlamp
    const targetDoor = this.doorOpen ? 1 : 0;
    this.doorOpenProgress = THREE.MathUtils.damp(this.doorOpenProgress, targetDoor, 7.5, dt);
    this.apartment.setDoorOpenProgress(this.doorOpenProgress);
    this.doorSpillLight.intensity = THREE.MathUtils.lerp(0.08, 1.15, this.doorOpenProgress);

    this.apartment.curtainLeft.rotation.y = Math.sin(elapsed * 1.1) * 0.06;
    this.apartment.curtainRight.rotation.y = -Math.sin(elapsed * 1.1 + 0.6) * 0.06;

    const targetSpot = this.headlampOn ? 5.8 : 0;
    const targetFill = this.headlampOn ? 1.05 : 0;
    this.headlampSpot.intensity = THREE.MathUtils.damp(this.headlampSpot.intensity, targetSpot, 18, dt);
    this.headlampFill.intensity = THREE.MathUtils.damp(this.headlampFill.intensity, targetFill, 18, dt);

    // 4. Throttled spatial floor grime fade (~4Hz instead of 60Hz O(N))
    const nowGrimeMs = performance.now();
    if (nowGrimeMs - this.lastGrimeMs > 240) {
      this.lastGrimeMs = nowGrimeMs;
      for (const decal of this.apartment.grimeDecals) {
        const nearbyItems = this.querySpatialGrid(
          decal.x - 1.15,
          decal.x + 1.15,
          decal.z - 1.15,
          decal.z + 1.15,
        );
        const nearby = Math.min(nearbyItems.length, 3);
        const targetOp = decal.baseOpacity * (0.45 + 0.55 * (nearby / 3));
        decal.currentOpacity = THREE.MathUtils.damp(decal.currentOpacity, targetOp, 6.0, 0.24);
        (decal.mesh.material as THREE.MeshStandardMaterial).opacity = decal.currentOpacity;
      }
    }

    // 5. Update outdoor swelling trash bags smoothly
    for (const st of this.stations.values()) {
      st.updateVisuals(dt);
    }

    // 6. Active-Item-Only Simulation (Zero per-frame work for 1,200 sleeping items!)
    if (this.activeTrashItems.size > 0) {
      for (const item of Array.from(this.activeTrashItems)) {
        if (item.state === 'sorted' || item.state === 'holding' || item.state === 'in_hand') {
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
            // Anti-stuck: if an avalanche item falls onto player's feet, gently slide it away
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
              item.pos.x = THREE.MathUtils.clamp(item.pos.x + (pdx / pDist) * push, -2.05, 2.05);
              item.pos.z = THREE.MathUtils.clamp(item.pos.z + (pdz / pDist) * push, -2.45, 2.95);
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

    // 7A. Position actively LMB-held trash or Gokijet spray can right in front of the player
    if (this.holdingTrash) {
      const it = this.holdingTrash;
      const grp = this.ensureItemHandGroup(it);
      grp.position.x = THREE.MathUtils.damp(grp.position.x, 0.02, 18, dt);
      grp.position.y = THREE.MathUtils.damp(grp.position.y, -0.18, 18, dt);
      grp.position.z = THREE.MathUtils.damp(grp.position.z, -0.58, 18, dt);
      grp.rotation.set(0.14, elapsed * 0.8, 0.04);
      grp.scale.setScalar(THREE.MathUtils.damp(grp.scale.x, 0.62, 16, dt));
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

    // 7B. Position RMB-stacked 3D items neatly in carry hand slots
    this.heldItems.forEach((item, idx) => {
      const grp = this.ensureItemHandGroup(item);
      const slot = HAND_SLOT_OFFSETS[Math.min(idx, HAND_SLOT_OFFSETS.length - 1)];
      const isActive = idx === this.activeHandIndex;
      const targetX = slot[0];
      const targetY = slot[1] + (isActive ? 0.04 : 0);
      const targetZ = slot[2] + (isActive ? 0.02 : 0);
      grp.position.x = THREE.MathUtils.damp(grp.position.x, targetX, 14, dt);
      grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 14, dt);
      grp.position.z = THREE.MathUtils.damp(grp.position.z, targetZ, 14, dt);
      grp.rotation.set(0.18, elapsed * 0.65 + idx * 1.1, 0.06);
      const targetSc = isActive ? 0.52 : 0.44;
      grp.scale.setScalar(THREE.MathUtils.damp(grp.scale.x, targetSc, 14, dt));
    });

    // 7C. Gokijet pressurized spray stream + cockroach hit detection
    if (this.holdingGokijet && this.isSpraying && this.phase === 'playing') {
      this.updateGokijetSpray(dt);
    }

    // 7D. Update stylized cockroaches (scuttling AI, headlamp fleeing, upside-down death)
    this.updateCockroaches(dt, elapsed);

    // Target floor ring below looked trash item (matches exact Box3 footprint!)
    if (this.lookedTrash && this.phase === 'playing') {
      this.hoverHalo.visible = true;
      this.hoverHalo.position.set(
        this.lookedTrash.pos.x + this.lookedTrash.centerOffsetX,
        this.lookedTrash.pos.y + 0.018,
        this.lookedTrash.pos.z + this.lookedTrash.centerOffsetZ,
      );
      const haloMat = this.hoverHalo.material as THREE.MeshBasicMaterial;
      haloMat.color.setHex(
        this.skills.colorSense >= 1
          ? CATEGORY_META[this.lookedTrash.effectiveCategory].colorNum
          : 0xfef08a,
      );
      const footprint = Math.max(this.lookedTrash.halfW, this.lookedTrash.halfD);
      this.hoverHalo.scale.setScalar(Math.max(footprint / 0.19, 0.45));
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
  }

  private updateGokijetSpray(dt: number) {
    this.spraySoundAcc += dt;
    if (this.spraySoundAcc >= 0.095) {
      this.spraySoundAcc = 0;
      this.sound.playSprayBurst();
    }

    // Emit pressurized aerosol mist stream from nozzle tip along camera view ray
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
        slot.vel.set(
          camForward.x * 6.8 + (Math.random() - 0.5) * 0.85,
          camForward.y * 6.8 + (Math.random() - 0.5) * 0.85,
          camForward.z * 6.8 + (Math.random() - 0.5) * 0.85,
        );
      }
    }

    // Check cone hit against all living cockroaches (range 2.8m)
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
              // Bonus +1 SP for exterminating all cockroaches in the room!
              this.skillPoints += 1;
              this.saveData = { ...this.saveData, skillPoints: this.skillPoints };
              persistSave(this.saveData);
              this.pushFeedback(
                'bag_full',
                '室内のゴキブリを全滅！ +1 スキルポイント獲得',
                'あとはゴミをすべて分別して清掃を完了しよう',
              );
              this.checkStageClear();
            } else {
              this.pushFeedback(
                'correct',
                `ゴキブリを撃退！（残り ${rem}匹）`,
                'ゴミの陰や壁際をヘッドランプで照らして探そう',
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
        // Flip upside-down with twitching legs then dissolve cleanly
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

      // Check startle triggers (Headlamp beam photophobia OR player stepping very close!)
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
        // HIDING MODE: Tense stillness tucked in dark cover! Only slow occasional antennae twitch.
        const slowPulse = Math.sin(elapsed * 2.4 + r.id * 1.9);
        const antJitter = slowPulse > 0.72 ? Math.sin(elapsed * 18 + r.id) * 0.2 : 0;
        r.rig.antennaL.rotation.y = antJitter;
        r.rig.antennaR.rotation.y = -antJitter * 0.85;
        r.rig.legs.forEach((leg) => {
          leg.rotation.y = THREE.MathUtils.damp(leg.rotation.y, 0, 14, dt);
        });

        r.hideTimer -= dt;
        if (r.hideTimer <= 0) {
          // Abruptly dart to a new dark hiding spot nearby!
          const dest = this.findCoverSpot(r.pos.x, r.pos.z, false);
          r.aiMode = 'darting';
          r.targetX = dest[0];
          r.targetZ = dest[1];
          r.moveTimer = 0.9 + Math.random() * 1.05;
        }
      } else {
        // DARTING or FLEEING MODE: Fast crisp burst to the next cover spot, then freeze again!
        r.rig.antennaL.rotation.y = Math.sin(elapsed * 22 + r.id) * 0.34;
        r.rig.antennaR.rotation.y = -Math.sin(elapsed * 22 + r.id + 0.7) * 0.34;

        const dx = r.targetX - r.pos.x;
        const dz = r.targetZ - r.pos.z;
        const dist = Math.hypot(dx, dz);
        r.moveTimer -= dt;

        if (dist < 0.08 || r.moveTimer <= 0) {
          // Arrived at cover -> snap cleanly back into quiet hiding mode!
          r.aiMode = 'hiding';
          r.hideTimer = 3.2 + Math.random() * 4.8;
        } else {
          // Smoothly rotate body toward movement direction (-Z is forward on rig)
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
            // Reached a wall/furniture shadow edge -> tuck in and hide!
            r.aiMode = 'hiding';
            r.hideTimer = 3.0 + Math.random() * 4.2;
          }

          // Fast alternating leg scuttling animation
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
    let supportY = 0;

    // 1. Walkable furniture tops (low table, bed)
    for (const obs of this.apartment.obstacles) {
      if (!obs.allowTrashOnTop) continue;
      if (
        x >= obs.minX - PLAYER_RADIUS * 0.5 &&
        x <= obs.maxX + PLAYER_RADIUS * 0.5 &&
        z >= obs.minZ - PLAYER_RADIUS * 0.5 &&
        z <= obs.maxZ + PLAYER_RADIUS * 0.5
      ) {
        if (obs.topY <= currentFeetY + 0.34 && obs.topY > supportY) {
          supportY = obs.topY;
        }
      }
    }

    // 2. Outdoor cleaner's crate
    if (Math.abs(x - -1.12) < 0.25 + PLAYER_RADIUS * 0.5 && Math.abs(z - 3.28) < 0.21 + PLAYER_RADIUS * 0.5) {
      if (0.34 <= currentFeetY + 0.34 && 0.34 > supportY) {
        supportY = 0.34;
      }
    }

    // 3. Spatial-grid query for exact Box3 tops of nearby trash items (lets you jump & stand on the mountain!)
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

      // Resolve X and Z against walls, doorway, furniture, trash, and outdoor bins at current feet height
      const [nx, nz] = this.resolveFullPlayerCollision(
        this.playerPos.x + dx,
        this.playerPos.z + dz,
        this.playerFeetY,
      );
      this.playerPos.x = nx;
      this.playerPos.z = nz;
      if (this.isGrounded) {
        this.walkBobPhase += dt * (8.5 + this.skills.speed * 1.4);
      }
    }

    // Vertical Jump / Gravity / Stand-on-Trash kinematics
    const supportY = this.getPlayerSupportHeight(this.playerPos.x, this.playerPos.z, this.playerFeetY);
    const inDoorBand = this.playerPos.z > 2.42 && this.playerPos.z < 3.16;
    const localCeiling = inDoorBand ? DOORWAY_LINTEL_Y : ROOM_CEILING_Y;

    if (!this.isGrounded || this.playerFeetY > supportY + 0.015) {
      this.isGrounded = false;
      this.playerVelY -= 15.8 * dt;
      this.playerFeetY += this.playerVelY * dt;

      // Prevent feet from carrying camera through ceiling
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
      // Smoothly step up/down across uneven trash piles
      this.playerFeetY = THREE.MathUtils.damp(this.playerFeetY, supportY, 18, dt);
      this.playerVelY = 0;
      this.isGrounded = true;
    }

    // Smooth camera eye height with automatic headroom ducking near ceiling / doorway lintel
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

    // 1. Spatial-grid Box-vs-Circle collision against ONLY nearby trash (~10-25 items instead of 1,200!)
    let blockedByTrash = false;
    const nearbyTrash = this.querySpatialGrid(x - 0.72, x + 0.72, z - 0.72, z + 0.72);
    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      for (let i = 0; i < nearbyTrash.length; i++) {
        const item = nearbyTrash[i];
        if (item.state !== 'pile') continue;
        const itemTop = item.pos.y + item.exactHeight;
        // Skip items safely overhead OR low enough to step/stand onto from current feetY!
        if (item.pos.y > feetY + 1.55) continue;
        if (itemTop <= feetY + 0.28) continue;

        const cx = item.pos.x + item.centerOffsetX;
        const cz = item.pos.z + item.centerOffsetZ;
        const hx = item.halfW * 0.94;
        const hz = item.halfD * 0.94;

        // Closest point on the trash AABB to player circle center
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

      // 2. Solid collision against outdoor sorting bin stands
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

      // Re-apply apartment walls & closed/open doorway jambs so trash can never push player into walls
      [x, z] = this.apartment.constrainPlayerPosition(x, z, PLAYER_RADIUS, feetY, canPassDoor);
      if (!pushed) break;
    }

    // Helpful first-bump hint if player tries pushing into the packed doorway wall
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
    const toHudItem = (it: TrashInstance): HeldItemHud => ({
      id: it.id,
      kind: it.def.kind,
      nameJa: it.def.nameJa,
      effectiveCategory: it.effectiveCategory,
      sizeLabelJa: it.def.sizeLabelJa,
      volume: it.def.volume,
    });

    const heldItemsHud: HeldItemHud[] = this.heldItems.map(toHudItem);
    const holdingTrashHud: HeldItemHud | null = this.holdingTrash ? toHudItem(this.holdingTrash) : null;
    const roachesRemaining = this.roaches.filter((r) => r.state === 'alive').length;

    let lookTarget: LookTargetHud | null = null;
    if (this.lookedDoor) {
      lookTarget = {
        kind: 'door',
        nameJa: this.doorOpen ? '203号室 玄関ドア（開）' : '203号室 玄関ドア（閉）',
        actionHintJa: this.doorOpen
          ? '左クリックまたはEキーでドアを閉める'
          : '左クリックまたはEキーでドアを開ける',
      };
    } else if (this.lookedBin) {
      const meta = CATEGORY_META[this.lookedBin];
      const pct = Math.round(this.binFillVolume.get(this.lookedBin) ?? 0);
      lookTarget = {
        kind: 'bin',
        nameJa: `${meta.nameJa} ゴミ箱`,
        category: this.lookedBin,
        bagFillPct: pct,
        actionHintJa: this.holdingTrash
          ? '左クリックを離して投入！'
          : this.heldItems.length > 0
            ? '左クリックでスタック中のゴミを投入'
            : 'ゴミを左長押しで運んでここで離そう',
      };
    } else if (this.lookedGokijet && !this.holdingGokijet) {
      lookTarget = {
        kind: 'gokijet',
        nameJa: 'ゴキジェット PRO',
        actionHintJa: '左クリック長押しでホールド → 右クリックで噴射！',
      };
    } else if (this.lookedRoach) {
      lookTarget = {
        kind: 'cockroach',
        nameJa: this.lookedRoach.aiMode === 'hiding' ? 'ゴキブリ（物陰に潜伏中）' : 'ゴキブリ（害虫）',
        actionHintJa: this.holdingGokijet
          ? '右クリック長押しでゴキジェット噴射！'
          : 'ドア外のゴキジェットを左長押しで持って駆除しよう',
      };
    } else if (this.lookedTrash) {
      const def = this.lookedTrash.def;
      lookTarget = {
        kind: 'trash',
        nameJa: def.nameJa,
        category: this.skills.colorSense >= 1 ? this.lookedTrash.effectiveCategory : undefined,
        sizeLabelJa: def.sizeLabelJa,
        actionHintJa: '左クリック長押しでホールド（ホールド中に右クリックでスタック）',
      };
    }

    const binFillMap: Partial<Record<TrashCategory, number>> = {};
    const binSealedMap: Partial<Record<TrashCategory, number>> = {};
    for (const cat of this.stage.activeCategories) {
      binFillMap[cat] = Math.round(this.binFillVolume.get(cat) ?? 0);
      binSealedMap[cat] = this.binSealedCount.get(cat) ?? 0;
    }

    this.onStateChange({
      phase: this.phase,
      stageId: this.stage.id,
      isPointerLocked: this.isPointerLocked,
      doorOpen: this.doorOpen,
      totalItems: this.actualTotalItems,
      clearedItems: this.clearedItems,
      remainingItems: Math.max(0, this.actualTotalItems - this.clearedItems),
      roachesTotal: this.stage.roachCount,
      roachesRemaining,
      headlampOn: this.headlampOn,
      holdingTrash: holdingTrashHud,
      holdingGokijet: this.holdingGokijet,
      isSpraying: this.isSpraying,
      totalBagsSealed: this.totalBagsSealed,
      binFillMap,
      binSealedMap,
      heldItems: heldItemsHud,
      activeHandIndex: this.activeHandIndex,
      carryCapacity: getCarryCapacity(this.skills),
      lookTarget,
      skillPoints: this.skillPoints,
      skills: { ...this.skills },
      combo: this.combo,
      maxCombo: this.maxCombo,
      correctCount: this.correctCount,
      mistakeCount: this.mistakeCount,
      elapsedSec: this.elapsedSec,
      feedback: this.feedback,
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
