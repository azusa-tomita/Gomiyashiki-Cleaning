import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import type { ApartmentLayoutId, WeatherMode } from './types';

export interface FurnitureObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  topY: number;
  allowTrashOnTop: boolean;
  blocksPlayer: boolean;
  /** True for elevated decks like Loft where player can walk BOTH underneath and on top */
  isElevatedDeck?: boolean;
}

export interface SolidWallBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  doorId?: string;
}

export interface InteractiveInteriorDoor {
  id: string;
  nameJa: string;
  open: boolean;
  progress: number;
  hitMeshes: THREE.Object3D[];
  applyProgress: (t: number) => void;
}

export interface TrashSpawnZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  ceilingY: number;
  isBackZone: boolean;
  allowRoach: boolean;
}

export interface GrimeDecal {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  baseOpacity: number;
  currentOpacity: number;
}

export interface ApartmentScene {
  layoutId: ApartmentLayoutId;
  group: THREE.Group;
  obstacles: FurnitureObstacle[];
  grimeDecals: GrimeDecal[];
  spawnZones: TrashSpawnZone[];
  ceilingY: number;
  interiorBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  curtainLeft: THREE.Mesh;
  curtainRight: THREE.Mesh;
  ceilingLightMat: THREE.MeshStandardMaterial;
  doorPivot: THREE.Group;
  doorHitMeshes: THREE.Object3D[];
  interiorDoors: InteractiveInteriorDoor[];
  keepsakeBoxPos: THREE.Vector3;
  keepsakeBoxProxies: THREE.Object3D[];
  keepsakeBoxSlotRoot: THREE.Group;
  setDoorOpenProgress: (t: number) => void;
  setDoorNoticeTexture: (tex: THREE.Texture) => void;
  setWeatherVisuals: (weather: WeatherMode) => void;
  updateDustLevel: (opacityMultiplier: number) => void;
  getCeilingHeightAt: (x: number, z: number, playerFeetY: number) => number;
  getApartmentSupportY: (x: number, z: number, currentFeetY: number, playerRadius: number) => number;
  constrainPlayerPosition: (
    x: number,
    z: number,
    playerRadius: number,
    playerFeetY?: number,
    doorOpen?: boolean,
  ) => [number, number];
  dispose: () => void;
}

export const ROOM_CEILING_Y = 3.05;
export const LOFT_CEILING_Y = 3.92;
export const DOORWAY_LINTEL_Y = 2.24;

export const ROOM_BOUNDS = {
  minX: -2.28,
  maxX: 2.28,
  minZ: -2.68,
  maxZ: 2.68,
};

export const DOORWAY = {
  minX: -0.68,
  maxX: 0.48,
  z: 2.8,
};

export const CORRIDOR_BOUNDS = {
  minX: -5.4,
  maxX: 5.4,
  minZ: 2.85,
  maxZ: 5.95,
};

export function createApartmentDiorama(
  textures: TextureLibrary,
  layoutId: ApartmentLayoutId = 'studio_1r',
): ApartmentScene {
  const hasLoft = layoutId === 'loft_1r' || layoutId === 'oshiire_mega';
  const hasBathToilet = layoutId === 'bath_toilet_1k' || layoutId === 'oshiire_mega';
  const hasOshiire = layoutId === 'oshiire_mega';

  const wallH = hasLoft ? LOFT_CEILING_Y : ROOM_CEILING_Y;
  const wallThick = 0.14;

  const group = new THREE.Group();
  const obstacles: FurnitureObstacle[] = [];
  const wallBoxes: SolidWallBox[] = [];
  const grimeDecals: GrimeDecal[] = [];
  const interiorDoors: InteractiveInteriorDoor[] = [];
  const spawnZones: TrashSpawnZone[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Shared calibrated PBR materials (aged, yellowed, gritty hoard-room patina)
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.woodFloor, roughness: 0.82, metalness: 0.02 }),
  );
  const genkanMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.genkanTile, roughness: 0.88, metalness: 0.04 }),
  );
  const bathTileMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.bathTile, roughness: 0.62, metalness: 0.04 }),
  );
  const corridorFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.corridorConcrete, roughness: 0.88, metalness: 0.03 }),
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.wallpaper, roughness: 0.96, metalness: 0.0 }),
  );
  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbeb399, roughness: 0.96, metalness: 0.0 }),
  );
  const exteriorWallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.exteriorWall, roughness: 0.86, metalness: 0.04 }),
  );
  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b3826, roughness: 0.72, metalness: 0.03 }),
  );
  const woodLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b7952, roughness: 0.72, metalness: 0.03 }),
  );
  const woodDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4f3823, roughness: 0.68, metalness: 0.04 }),
  );
  const fusumaMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.fusumaPaper, roughness: 0.9, metalness: 0.0 }),
  );
  const metalChromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xaab2bc, roughness: 0.36, metalness: 0.8 }),
  );
  const whiteApplianceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4cebd, roughness: 0.48, metalness: 0.06 }),
  );
  const ceramicPorcelainMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.28, metalness: 0.04 }),
  );
  const aluminumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x858e99, roughness: 0.42, metalness: 0.72 }),
  );
  const steelDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x384350, roughness: 0.48, metalness: 0.52 }),
  );

  // Helper to add a solid architectural wall box + collision box simultaneously
  const addWallBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    doorId?: string,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(cx, cy, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
    wallBoxes.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      minY: cy - h / 2,
      maxY: cy + h / 2,
      doorId,
    });
    return mesh;
  };

  // === 1. INTERIOR MAIN FLOOR & GENKAN ===
  const mainFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.08, 5.6)), floorMat);
  mainFloor.position.set(0, -0.04, 0);
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  const genkanFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.085, 1.05)), genkanMat);
  genkanFloor.position.set(-0.35, -0.036, 2.27);
  genkanFloor.receiveShadow = true;
  group.add(genkanFloor);

  const kamachi = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.46, 0.05, 0.09)), woodDarkMat);
  kamachi.position.set(-0.35, 0.004, 1.72);
  kamachi.receiveShadow = true;
  group.add(kamachi);

  // === 2. CEILING & POWERED-OFF JAPANESE ROUND LED CEILING LIGHT ===
  const ceiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.95, 0.1, 5.75)), ceilingMat);
  ceiling.position.set(0, wallH + 0.05, 0);
  group.add(ceiling);

  const ceilingLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e737b,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.55,
    }),
  );
  const ceilingFixture = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.07, 24)),
    ceilingLightMat,
  );
  ceilingFixture.position.set(0.05, wallH - 0.035, 0.35);
  group.add(ceilingFixture);

  // === 3. BACK WALL (z = -2.8) + BALCONY SLIDING GLASS DOOR ===
  const backLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, wallH, wallThick)), wallMat);
  backLeft.position.set(-1.7, wallH / 2, -2.8);
  backLeft.receiveShadow = true;
  group.add(backLeft);

  const backRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, wallH, wallThick)), wallMat);
  backRight.position.set(1.75, wallH / 2, -2.8);
  backRight.receiveShadow = true;
  group.add(backRight);

  const backHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, wallH - 2.08, wallThick)), wallMat);
  backHeader.position.set(0.05, 2.08 + (wallH - 2.08) / 2, -2.8);
  group.add(backHeader);

  const backSill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.12, 0.18)), aluminumMat);
  backSill.position.set(0.05, 0.06, -2.8);
  group.add(backSill);

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  for (let i = 0; i < 2; i++) {
    const px = i === 0 ? -0.47 : 0.57;
    const pz = i === 0 ? -2.78 : -2.83;
    const pane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.02, 1.94)), glassMat);
    pane.position.set(px, 1.09, pz);
    group.add(pane);
    const stileL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 1.98, 0.04)), aluminumMat);
    stileL.position.set(px - 0.51, 1.09, pz);
    group.add(stileL);
    const stileR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 1.98, 0.04)), aluminumMat);
    stileR.position.set(px + 0.51, 1.09, pz);
    group.add(stileR);
  }

  // Curtain rail & swaying lace curtains
  const curtainRail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 2.38, 10)), aluminumMat);
  curtainRail.rotation.z = Math.PI / 2;
  curtainRail.position.set(0.05, 2.18, -2.67);
  group.add(curtainRail);

  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0c6ae,
      roughness: 0.95,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    }),
  );
  const curtainGeo = trackGeo(new THREE.PlaneGeometry(0.42, 1.96, 6, 10));
  const cPos = curtainGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    cPos.setZ(i, Math.sin(cPos.getX(i) * 24) * 0.035);
  }
  curtainGeo.computeVertexNormals();

  const curtainLeft = new THREE.Mesh(curtainGeo, curtainMat);
  curtainLeft.position.set(-0.92, 1.18, -2.65);
  group.add(curtainLeft);

  const curtainRight = new THREE.Mesh(curtainGeo, curtainMat);
  curtainRight.position.set(1.02, 1.18, -2.65);
  group.add(curtainRight);

  // Balcony & sunny skyline outside back window
  const balconyDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 0.14, 1.1)),
    corridorFloorMat,
  );
  balconyDeck.position.set(0.05, -0.07, -3.4);
  group.add(balconyDeck);

  const balconyRailTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.05, 0.06)), aluminumMat);
  balconyRailTop.position.set(0.05, 1.02, -3.9);
  group.add(balconyRailTop);
  for (let rx = -2.0; rx <= 2.1; rx += 0.34) {
    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 1.02, 0.025)), aluminumMat);
    bar.position.set(rx, 0.51, -3.9);
    group.add(bar);
  }

  const skyBackMat = trackMat(new THREE.MeshBasicMaterial({ map: textures.balconySky, color: 0xbac3ce }));
  const skyBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(11.0, 6.2)),
    skyBackMat,
  );
  skyBack.position.set(0.05, 2.0, -5.2);
  group.add(skyBack);

  // Wall-Mounted Air Conditioner
  const acGroup = new THREE.Group();
  acGroup.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.27, 0.22)), whiteApplianceMat));
  const acVent = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.74, 0.05, 0.04)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.7 })),
  );
  acVent.position.set(0, -0.075, 0.1);
  acGroup.add(acVent);
  const acLouver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 0.028, 0.045)), whiteApplianceMat);
  acLouver.position.set(0, -0.1, 0.115);
  acLouver.rotation.x = 0.45;
  acGroup.add(acLouver);
  acGroup.position.set(1.62, hasLoft ? 3.22 : 2.26, -2.62);
  group.add(acGroup);

  // === 4A. LEFT WALL (x = -2.4) — Either solid OR opens into West Oshiire Closet ===
  if (!hasOshiire) {
    addWallBox(-2.4, wallH / 2, 0, wallThick, wallH, 5.74, wallMat);
    const baseLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.09, 5.6)), baseboardMat);
    baseLeft.position.set(-2.32, 0.045, 0);
    group.add(baseLeft);
    // Decorative flat closet panel
    const closet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.15, 1.38)), woodLightMat);
    closet.position.set(-2.3, 1.075, -1.68);
    group.add(closet);
  } else {
    // Oshiire opening on West wall: z = -2.55 .. -0.65 (width 1.90m, height 2.12m)
    // Solid segments: z = -2.87 .. -2.55 and z = -0.65 .. +2.87 + upper lintel
    addWallBox(-2.4, wallH / 2, -2.71, wallThick, wallH, 0.32, wallMat);
    addWallBox(-2.4, wallH / 2, 1.11, wallThick, wallH, 3.52, wallMat);
    const oshHeaderH = wallH - 2.12;
    addWallBox(-2.4, 2.12 + oshHeaderH / 2, -1.6, wallThick, oshHeaderH, 1.94, wallMat);

    // Oshiire interior room: x = -3.88 .. -2.40, z = -2.62 .. -0.58, height = 2.24m
    const oshFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.08, 2.1)), woodLightMat);
    oshFloor.position.set(-3.16, -0.04, -1.6);
    oshFloor.receiveShadow = true;
    group.add(oshFloor);
    const oshCeil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.1, 2.18)), ceilingMat);
    oshCeil.position.set(-3.16, 2.22, -1.6);
    group.add(oshCeil);
    addWallBox(-3.94, 1.12, -1.6, 0.12, 2.34, 2.24, wallMat); // West back wall of Oshiire
    addWallBox(-3.16, 1.12, -2.66, 1.66, 2.34, 0.12, wallMat); // North wall of Oshiire
    addWallBox(-3.16, 1.12, -0.54, 1.66, 2.34, 0.12, wallMat); // South wall of Oshiire

    // Oshiire wooden middle shelf (中段 y = 1.04m)
    const midShelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.44, 0.06, 2.02)), woodLightMat);
    midShelf.position.set(-3.16, 1.04, -1.6);
    midShelf.receiveShadow = true;
    midShelf.castShadow = true;
    group.add(midShelf);
    obstacles.push({
      minX: -3.88,
      maxX: -2.44,
      minZ: -2.6,
      maxZ: -0.6,
      minY: 1.0,
      topY: 1.08,
      allowTrashOnTop: true,
      blocksPlayer: false,
      isElevatedDeck: true,
    });

    // Interactive Sliding Fusuma Pair (押し入れふすま)
    const fusumaGroup = new THREE.Group();
    const fPanelA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 2.1, 0.98)), fusumaMat);
    fPanelA.position.set(-2.39, 1.05, -2.06);
    fPanelA.castShadow = true;
    fPanelA.userData.interiorDoorId = 'oshiire_fusuma';
    fusumaGroup.add(fPanelA);

    const fPanelB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 2.1, 0.98)), fusumaMat);
    fPanelB.position.set(-2.44, 1.05, -1.14);
    fPanelB.castShadow = true;
    fPanelB.userData.interiorDoorId = 'oshiire_fusuma';
    fusumaGroup.add(fPanelB);
    group.add(fusumaGroup);

    // Collision blocker when Fusuma is closed
    wallBoxes.push({
      minX: -2.48,
      maxX: -2.32,
      minZ: -2.55,
      maxZ: -0.65,
      minY: 0,
      maxY: 2.12,
      doorId: 'oshiire_fusuma',
    });

    interiorDoors.push({
      id: 'oshiire_fusuma',
      nameJa: '押し入れのふすま',
      open: false,
      progress: 0,
      hitMeshes: [fPanelA, fPanelB],
      applyProgress: (t: number) => {
        // Slide both panels outward/stack behind one side cleanly!
        fPanelA.position.z = THREE.MathUtils.lerp(-2.06, -2.14, t);
        fPanelB.position.z = THREE.MathUtils.lerp(-1.14, -2.08, t);
        // Slightly tuck open panel so almost full 1.1m opening is accessible
        fPanelA.position.x = -2.39;
        fPanelB.position.x = -2.45;
      },
    });

    // Oshiire spawn zones (lower bay + upper middle shelf!)
    spawnZones.push(
      {
        id: 'oshiire_lower',
        minX: -3.72,
        maxX: -2.6,
        minZ: -2.45,
        maxZ: -0.75,
        baseY: 0,
        ceilingY: 0.96,
        isBackZone: true,
        allowRoach: true,
      },
      {
        id: 'oshiire_upper',
        minX: -3.72,
        maxX: -2.6,
        minZ: -2.45,
        maxZ: -0.75,
        baseY: 1.08,
        ceilingY: 2.12,
        isBackZone: true,
        allowRoach: false,
      },
    );
  }

  // === 4B. RIGHT WALL (x = +2.4) — Solid OR Separate Bath & Toilet Wing (East) ===
  if (!hasBathToilet) {
    addWallBox(2.4, wallH / 2, 0, wallThick, wallH, 5.74, wallMat);
    const baseRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.09, 5.6)), baseboardMat);
    baseRight.position.set(2.32, 0.045, 0);
    group.add(baseRight);
  } else {
    // Partition wall at x = 2.4 with two wide walkable doorways:
    // Bath opening: z = -1.42 .. -0.46 (width 0.96m)
    // Toilet opening: z = +0.92 .. +1.86 (width 0.94m)
    addWallBox(2.4, wallH / 2, -2.14, wallThick, wallH, 1.44, wallMat); // z: -2.86..-1.42
    addWallBox(2.4, wallH / 2, 0.23, wallThick, wallH, 1.38, wallMat);  // z: -0.46..+0.92
    addWallBox(2.4, wallH / 2, 2.36, wallThick, wallH, 1.0, wallMat);   // z: +1.86..+2.86
    const bathHeaderH = wallH - 2.16;
    addWallBox(2.4, 2.16 + bathHeaderH / 2, -0.94, wallThick, bathHeaderH, 0.98, wallMat);
    addWallBox(2.4, 2.16 + bathHeaderH / 2, 1.39, wallThick, bathHeaderH, 0.96, wallMat);

    // Door frames (Bath & Toilet)
    const bathFrameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.06, 1.02)), aluminumMat);
    bathFrameTop.position.set(2.4, 2.16, -0.94);
    group.add(bathFrameTop);
    const toiletFrameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.06, 1.0)), woodDarkMat);
    toiletFrameTop.position.set(2.4, 2.16, 1.39);
    group.add(toiletFrameTop);

    // Interactive hinged Bathroom Door (frosted plastic door, swings inward into bath)
    const bathDoorPivot = new THREE.Group();
    bathDoorPivot.position.set(2.45, 0, -1.4);
    const bathDoorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 2.12, 0.92)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xcbe0e5,
          roughness: 0.42,
          metalness: 0.08,
          transparent: true,
          opacity: 0.78,
        }),
      ),
    );
    bathDoorPanel.position.set(0, 1.06, 0.46);
    bathDoorPanel.userData.interiorDoorId = 'bath_door';
    bathDoorPivot.add(bathDoorPanel);
    const bathHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.18, 0.04)), aluminumMat);
    bathHandle.position.set(0, 1.02, 0.82);
    bathHandle.userData.interiorDoorId = 'bath_door';
    bathDoorPivot.add(bathHandle);
    group.add(bathDoorPivot);

    wallBoxes.push({
      minX: 2.34,
      maxX: 2.48,
      minZ: -1.42,
      maxZ: -0.46,
      minY: 0,
      maxY: 2.16,
      doorId: 'bath_door',
    });
    interiorDoors.push({
      id: 'bath_door',
      nameJa: '浴室ドア',
      open: false,
      progress: 0,
      hitMeshes: [bathDoorPanel, bathHandle],
      applyProgress: (t: number) => {
        bathDoorPivot.rotation.y = t * 1.65;
      },
    });

    // Interactive hinged Toilet Door (wood door, swings inward into toilet)
    const toiletDoorPivot = new THREE.Group();
    toiletDoorPivot.position.set(2.45, 0, 1.84);
    const toiletDoorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 2.12, 0.9)),
      woodLightMat,
    );
    toiletDoorPanel.position.set(0, 1.06, -0.45);
    toiletDoorPanel.userData.interiorDoorId = 'toilet_door';
    toiletDoorPivot.add(toiletDoorPanel);
    const toiletHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.04, 0.12)), metalChromeMat);
    toiletHandle.position.set(0, 1.02, -0.78);
    toiletHandle.userData.interiorDoorId = 'toilet_door';
    toiletDoorPivot.add(toiletHandle);
    group.add(toiletDoorPivot);

    wallBoxes.push({
      minX: 2.34,
      maxX: 2.48,
      minZ: 0.92,
      maxZ: 1.86,
      minY: 0,
      maxY: 2.16,
      doorId: 'toilet_door',
    });
    interiorDoors.push({
      id: 'toilet_door',
      nameJa: 'トイレドア',
      open: false,
      progress: 0,
      hitMeshes: [toiletDoorPanel, toiletHandle],
      applyProgress: (t: number) => {
        toiletDoorPivot.rotation.y = -t * 1.65;
      },
    });

    // East Wing Floor, Ceiling, Outer Walls & Bath/Toilet Dividing Wall (x: 2.40 .. 4.55)
    const eastFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.08, 5.6)), bathTileMat);
    eastFloor.position.set(3.5, -0.04, 0);
    eastFloor.receiveShadow = true;
    group.add(eastFloor);

    const eastCeil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 0.1, 5.75)), ceilingMat);
    eastCeil.position.set(3.5, 2.68, 0);
    group.add(eastCeil);

    addWallBox(4.56, 1.35, 0, wallThick, 2.8, 5.74, bathTileMat); // Outer East wall
    addWallBox(3.5, 1.35, -2.8, 2.25, 2.8, wallThick, bathTileMat); // Back wall of Bath
    addWallBox(3.5, 1.35, 2.8, 2.25, 2.8, wallThick, wallMat); // Front wall of Toilet
    addWallBox(3.5, 1.35, 0.22, 2.2, 2.8, 0.14, bathTileMat); // Divider between Bath & Toilet

    // --- Bathroom Fixtures: Deep Japanese Bathtub + Showerhead ---
    const tubWallFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.56, 0.09)), ceramicPorcelainMat);
    tubWallFront.position.set(3.92, 0.28, -1.68);
    group.add(tubWallFront);
    const tubWallLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.56, 1.04)), ceramicPorcelainMat);
    tubWallLeft.position.set(3.45, 0.28, -2.18);
    group.add(tubWallLeft);
    const tubBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 0.12, 1.0)), ceramicPorcelainMat);
    tubBase.position.set(3.95, 0.06, -2.18);
    group.add(tubBase);
    const tubRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.06, 1.06)), ceramicPorcelainMat);
    tubRim.position.set(3.93, 0.57, -2.18);
    // Keep tub hollow by just placing a slim rim strip along front & left edges
    tubRim.scale.set(0.14, 1, 1);
    tubRim.position.set(3.45, 0.57, -2.18);
    group.add(tubRim);
    const tubFaucet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.08, 0.12)), metalChromeMat);
    tubFaucet.position.set(4.42, 0.85, -1.15);
    group.add(tubFaucet);
    const showerRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 1.15, 8)), metalChromeMat);
    showerRod.position.set(4.44, 1.48, -1.15);
    group.add(showerRod);
    const showerHead = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.02, 0.16, 10)), metalChromeMat);
    showerHead.rotation.z = 0.7;
    showerHead.position.set(4.36, 1.98, -1.15);
    group.add(showerHead);

    obstacles.push({
      minX: 3.4,
      maxX: 4.5,
      minZ: -2.72,
      maxZ: -1.62,
      topY: 0.58,
      allowTrashOnTop: true,
      blocksPlayer: true,
    });

    // --- Separate Toilet Fixtures: Ceramic Flush Toilet + Paper Holder ---
    const toiletBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.16, 0.38, 14)), ceramicPorcelainMat);
    toiletBase.position.set(3.96, 0.19, 1.52);
    group.add(toiletBase);
    const toiletSeat = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.21, 0.06, 14)), ceramicPorcelainMat);
    toiletSeat.position.set(3.96, 0.41, 1.52);
    group.add(toiletSeat);
    const toiletTank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.54, 0.42)), ceramicPorcelainMat);
    toiletTank.position.set(4.32, 0.68, 1.52);
    group.add(toiletTank);
    const tpRoll = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10)), ceramicPorcelainMat);
    tpRoll.rotation.x = Math.PI / 2;
    tpRoll.position.set(3.98, 0.72, 2.66);
    group.add(tpRoll);

    obstacles.push({
      minX: 3.7,
      maxX: 4.5,
      minZ: 1.24,
      maxZ: 1.82,
      topY: 0.95,
      allowTrashOnTop: false,
      blocksPlayer: true,
    });

    // Spawn zones for Bath & Toilet rooms!
    spawnZones.push(
      {
        id: 'bathroom',
        minX: 2.68,
        maxX: 4.26,
        minZ: -2.52,
        maxZ: -0.02,
        baseY: 0,
        ceilingY: 2.48,
        isBackZone: true,
        allowRoach: true,
      },
      {
        id: 'toilet_room',
        minX: 2.68,
        maxX: 4.22,
        minZ: 0.48,
        maxZ: 2.48,
        baseY: 0,
        ceilingY: 2.48,
        isBackZone: true,
        allowRoach: true,
      },
    );
  }

  // === 4C. LOFT MEZZANINE DECK & WALKABLE STAIRS (Layouts: loft_1r, oshiire_mega) ===
  if (hasLoft) {
    // Loft Deck spanning back of main room: x = -2.36 .. +2.36, z = -2.76 .. -1.04, topY = 1.98m
    const loftDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.68, 0.12, 1.72)), woodLightMat);
    loftDeck.position.set(0, 1.92, -1.9);
    loftDeck.castShadow = true;
    loftDeck.receiveShadow = true;
    group.add(loftDeck);

    // Support pillars under loft corners
    for (const px of [-2.22, 2.22]) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 1.88, 0.1)), woodDarkMat);
      post.position.set(px, 0.94, -1.1);
      group.add(post);
    }

    // Loft front guardrail (leaves stair landing open at x = -1.62 .. -0.68)
    const railLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.06, 0.06)), woodDarkMat);
    railLeft.position.set(-1.98, 2.66, -1.06);
    group.add(railLeft);
    const railRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.04, 0.06, 0.06)), woodDarkMat);
    railRight.position.set(0.84, 2.66, -1.06);
    group.add(railRight);
    for (const bx of [-2.26, -1.66, -0.64, 0.12, 0.88, 1.62, 2.28]) {
      const baluster = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.72, 0.05)), woodDarkMat);
      baluster.position.set(bx, 2.32, -1.06);
      group.add(baluster);
    }

    obstacles.push({
      minX: -2.35,
      maxX: 2.35,
      minZ: -2.75,
      maxZ: -1.04,
      minY: 1.84,
      topY: 1.98,
      allowTrashOnTop: true,
      blocksPlayer: false,
      isElevatedDeck: true,
    });

    // Guardrail collision on top of loft (only blocks player when feet >= 1.6)
    wallBoxes.push(
      { minX: -2.35, maxX: -1.62, minZ: -1.12, maxZ: -1.0, minY: 1.98, maxY: 2.85 },
      { minX: -0.68, maxX: 2.35, minZ: -1.12, maxZ: -1.0, minY: 1.98, maxY: 2.85 },
    );

    // 7 Walkable Wooden Loft Stairs ascending from z = +0.50 -> z = -1.02 at x = -1.52 .. -0.78
    const stepCount = 7;
    const stepW = 0.74;
    const stepD = 0.24;
    const stairX = -1.15;
    for (let s = 0; s < stepCount; s++) {
      const topY = ((s + 1) / stepCount) * 1.96;
      const sz = 0.56 - s * 0.23;
      const tread = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(stepW, 0.06, stepD)), woodLightMat);
      tread.position.set(stairX, topY - 0.03, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      group.add(tread);
      obstacles.push({
        minX: stairX - stepW / 2,
        maxX: stairX + stepW / 2,
        minZ: sz - stepD / 2,
        maxZ: sz + stepD / 2,
        minY: Math.max(0, topY - 0.16),
        topY,
        allowTrashOnTop: false,
        blocksPlayer: false,
        isElevatedDeck: true,
      });
    }
    // Two angled side stringers for visual craftsmanship
    for (const sx of [stairX - stepW / 2 - 0.03, stairX + stepW / 2 + 0.03]) {
      const stringer = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.12, 2.58)), woodDarkMat);
      stringer.position.set(sx, 0.98, -0.2);
      stringer.rotation.x = Math.atan2(1.96, 1.62);
      group.add(stringer);
    }

    // Loft upper spawn zone!
    spawnZones.push({
      id: 'loft_deck',
      minX: -2.14,
      maxX: 2.14,
      minZ: -2.56,
      maxZ: -1.2,
      baseY: 1.98,
      ceilingY: wallH - 0.18,
      isBackZone: true,
      allowRoach: false,
    });
  }

  // Main living room spawn zones (split into front & back so under-loft has proper ceiling!)
  if (hasLoft) {
    spawnZones.push(
      {
        id: 'main_under_loft',
        minX: -2.12,
        maxX: 2.12,
        minZ: -2.54,
        maxZ: -1.08,
        baseY: 0,
        ceilingY: 1.76,
        isBackZone: true,
        allowRoach: true,
      },
      {
        id: 'main_front',
        minX: -2.12,
        maxX: 2.12,
        minZ: -1.02,
        maxZ: 2.52,
        baseY: 0,
        ceilingY: wallH - 0.18,
        isBackZone: false,
        allowRoach: true,
      },
    );
  } else {
    spawnZones.push({
      id: 'main_room',
      minX: -2.12,
      maxX: 2.12,
      minZ: -2.54,
      maxZ: 2.52,
      baseY: 0,
      ceilingY: wallH - 0.18,
      isBackZone: false,
      allowRoach: true,
    });
  }

  // === 5. FRONT WALL (z = +2.8) WITH INTERACTIVE HINGED STEEL ENTRANCE DOOR ===
  const frontLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, wallH, wallThick)), wallMat);
  frontLeft.position.set(-1.59, wallH / 2, 2.8);
  frontLeft.receiveShadow = true;
  group.add(frontLeft);

  const frontRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, wallH, wallThick)), wallMat);
  frontRight.position.set(1.49, wallH / 2, 2.8);
  frontRight.receiveShadow = true;
  group.add(frontRight);

  const doorHeaderH = wallH - DOORWAY_LINTEL_Y;
  const doorHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, doorHeaderH, wallThick)), wallMat);
  doorHeader.position.set(-0.1, DOORWAY_LINTEL_Y + doorHeaderH / 2, 2.8);
  group.add(doorHeader);

  const jambL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 2.26, 0.19)), steelDoorMat);
  jambL.position.set(-0.76, 1.13, 2.8);
  group.add(jambL);
  const jambR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 2.26, 0.19)), steelDoorMat);
  jambR.position.set(0.56, 1.13, 2.8);
  group.add(jambR);

  // Hinged Apartment Steel Door (starts CLOSED at angle 0, swings outward to +1.85 rad!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.56, 0, 2.86);
  const doorHitMeshes: THREE.Object3D[] = [];

  const doorWidth = 1.32;
  const doorHeight = 2.24;
  const doorPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(doorWidth, doorHeight, 0.065)),
    steelDoorMat,
  );
  doorPanel.position.set(-doorWidth / 2, doorHeight / 2, 0);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPanel.userData.isDoor = true;
  doorPivot.add(doorPanel);
  doorHitMeshes.push(doorPanel);

  const doorTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2c3642, roughness: 0.56, metalness: 0.45 }),
  );
  const doorInsetTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.78, 0.014)), doorTrimMat);
  doorInsetTop.position.set(-doorWidth / 2, 1.54, 0.036);
  doorInsetTop.userData.isDoor = true;
  doorPivot.add(doorInsetTop);
  doorHitMeshes.push(doorInsetTop);

  const doorInsetBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.72, 0.014)), doorTrimMat);
  doorInsetBot.position.set(-doorWidth / 2, 0.58, 0.036);
  doorInsetBot.userData.isDoor = true;
  doorPivot.add(doorInsetBot);
  doorHitMeshes.push(doorInsetBot);

  const peephole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 12)),
    metalChromeMat,
  );
  peephole.rotation.x = Math.PI / 2;
  peephole.position.set(-doorWidth / 2, 1.92, 0.042);
  doorPivot.add(peephole);

  // Room-owner's "Lost Valuables Notice" taped right onto the entrance door!
  const doorNoticeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const doorNoticeMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.62, 0.76)),
    doorNoticeMat,
  );
  doorNoticeMesh.position.set(-doorWidth / 2, 1.48, 0.048);
  doorNoticeMesh.userData.isDoor = true;
  doorPivot.add(doorNoticeMesh);
  doorHitMeshes.push(doorNoticeMesh);

  const mailSlot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.065, 0.02)), metalChromeMat);
  mailSlot.position.set(-doorWidth / 2, 0.96, 0.042);
  mailSlot.userData.isDoor = true;
  doorPivot.add(mailSlot);
  doorHitMeshes.push(mailSlot);

  const lockPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.24, 0.085)), metalChromeMat);
  lockPlate.position.set(-doorWidth + 0.14, 1.04, 0);
  lockPlate.userData.isDoor = true;
  doorPivot.add(lockPlate);
  doorHitMeshes.push(lockPlate);

  const doorHandleOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.028, 0.055)), metalChromeMat);
  doorHandleOuter.position.set(-doorWidth + 0.2, 1.01, 0.068);
  doorHandleOuter.userData.isDoor = true;
  doorPivot.add(doorHandleOuter);
  doorHitMeshes.push(doorHandleOuter);

  const doorHandleInner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.028, 0.055)), metalChromeMat);
  doorHandleInner.position.set(-doorWidth + 0.2, 1.01, -0.068);
  doorHandleInner.userData.isDoor = true;
  doorPivot.add(doorHandleInner);
  doorHitMeshes.push(doorHandleInner);

  doorPivot.rotation.y = 0;
  group.add(doorPivot);

  // Exterior wall facade facing the corridor (z = +2.89)
  const extWallLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.1, wallH + 0.12, 0.06)), exteriorWallMat);
  extWallLeft.position.set(-3.33, (wallH + 0.12) / 2, 2.88);
  extWallLeft.receiveShadow = true;
  group.add(extWallLeft);

  const extWallRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.3, wallH + 0.12, 0.06)), exteriorWallMat);
  extWallRight.position.set(3.23, (wallH + 0.12) / 2, 2.88);
  extWallRight.receiveShadow = true;
  group.add(extWallRight);

  const extDoorHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, doorHeaderH + 0.14, 0.06)), exteriorWallMat);
  extDoorHeader.position.set(-0.1, DOORWAY_LINTEL_Y + (doorHeaderH + 0.14) / 2, 2.88);
  group.add(extDoorHeader);

  // Cleaner's Tool Crate outside entrance left for Gokijet spray can
  const toolCrate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.38)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 })),
  );
  toolCrate.position.set(-1.12, 0.17, 3.28);
  toolCrate.castShadow = true;
  toolCrate.receiveShadow = true;
  group.add(toolCrate);

  // === Outdoor Keepsake Retrieval Box (拾い物回収BOX) on the RIGHT side of the entrance door ===
  const keepsakeBoxPos = new THREE.Vector3(1.72, 0.2, 3.28);
  const keepsakeBoxProxies: THREE.Object3D[] = [];
  const keepsakeBoxSlotRoot = new THREE.Group();
  keepsakeBoxSlotRoot.position.set(keepsakeBoxPos.x, 0.14, keepsakeBoxPos.z);
  group.add(keepsakeBoxSlotRoot);

  const boxGroup = new THREE.Group();
  boxGroup.position.set(keepsakeBoxPos.x, 0, keepsakeBoxPos.z);
  const boxBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45, metalness: 0.05 }),
  );
  const boxTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.15 }),
  );
  // Open-top keepsake box walls
  const kFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.06, 0.46)), boxBodyMat);
  kFloor.position.y = 0.03;
  boxGroup.add(kFloor);
  const kFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.36, 0.045)), boxBodyMat);
  kFront.position.set(0, 0.18, 0.21);
  boxGroup.add(kFront);
  const kBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.36, 0.045)), boxBodyMat);
  kBack.position.set(0, 0.18, -0.21);
  boxGroup.add(kBack);
  const kLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.36, 0.46)), boxBodyMat);
  kLeft.position.set(-0.29, 0.18, 0);
  boxGroup.add(kLeft);
  const kRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.36, 0.46)), boxBodyMat);
  kRight.position.set(0.29, 0.18, 0);
  boxGroup.add(kRight);
  // Golden rim + front sign plaque + upright backboard sign so it's unmistakable
  const kRimF = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.045, 0.07)), boxTrimMat);
  kRimF.position.set(0, 0.37, 0.21);
  boxGroup.add(kRimF);
  const kRimB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.045, 0.07)), boxTrimMat);
  kRimB.position.set(0, 0.37, -0.21);
  boxGroup.add(kRimB);
  const kPlaque = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.56, 0.28)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.keepsakeBoxLabel, roughness: 0.4 })),
  );
  kPlaque.position.set(0, 0.19, 0.238);
  boxGroup.add(kPlaque);

  const kSignPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.34, 0.03)), boxTrimMat);
  kSignPost.position.set(0, 0.56, -0.22);
  boxGroup.add(kSignPost);
  const kSignFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.58, 0.29)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.keepsakeBoxLabel, roughness: 0.4 })),
  );
  kSignFace.position.set(0, 0.56, -0.2);
  boxGroup.add(kSignFace);

  const kProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.76, 0.85, 0.62)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  kProxy.position.set(0, 0.42, 0);
  kProxy.userData.isKeepsakeBox = true;
  boxGroup.add(kProxy);
  keepsakeBoxProxies.push(kProxy);
  group.add(boxGroup);

  // 203 Room Number Plate next to entrance outside
  const plateMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.32, 0.16)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.doorPlate, roughness: 0.35 })),
  );
  plateMesh.position.set(-1.05, 1.62, 2.92);
  group.add(plateMesh);

  // === 6. EXTERIOR SHARED APARTMENT CORRIDOR ===
  const corridorFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.6, 0.14, 3.55)),
    corridorFloorMat,
  );
  corridorFloor.position.set(0, -0.07, 4.55);
  corridorFloor.receiveShadow = true;
  group.add(corridorFloor);

  const corridorRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.6, 0.14, 3.65)),
    ceilingMat,
  );
  corridorRoof.position.set(0, wallH + 0.06, 4.55);
  group.add(corridorRoof);

  const parapet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.6, 0.92, 0.14)),
    exteriorWallMat,
  );
  parapet.position.set(0, 0.46, 6.24);
  parapet.receiveShadow = true;
  group.add(parapet);

  const corridorRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.6, 0.055, 0.06)),
    aluminumMat,
  );
  corridorRail.position.set(0, 1.24, 6.24);
  group.add(corridorRail);

  for (let rx = -5.4; rx <= 5.4; rx += 1.2) {
    const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.36, 0.05)), aluminumMat);
    post.position.set(rx, 1.08, 6.24);
    group.add(post);
  }

  const corEndL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, wallH + 0.1, 3.55)), exteriorWallMat);
  corEndL.position.set(-5.78, wallH / 2, 4.55);
  group.add(corEndL);
  const corEndR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, wallH + 0.1, 3.55)), exteriorWallMat);
  corEndR.position.set(5.78, wallH / 2, 4.55);
  group.add(corEndR);

  const skyFrontMat = trackMat(new THREE.MeshBasicMaterial({ map: textures.balconySky, color: 0xbac3ce }));
  const skyFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(18, 7.5)),
    skyFrontMat,
  );
  skyFront.rotation.y = Math.PI;
  skyFront.position.set(0, 2.2, 8.6);
  group.add(skyFront);

  // === 7. INTERIOR FURNITURE ===
  // Mini Unit Kitchen (Left wall, z = 0.32..1.64)
  const kBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.82, 1.32)), whiteApplianceMat);
  kBase.position.set(-2.02, 0.41, 0.98);
  kBase.castShadow = true;
  kBase.receiveShadow = true;
  group.add(kBase);

  const kCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.045, 1.35)), metalChromeMat);
  kCounter.position.set(-2.01, 0.84, 0.98);
  group.add(kCounter);

  const kSink = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.42, 0.02, 0.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x7b8490, roughness: 0.3, metalness: 0.8 })),
  );
  kSink.position.set(-2.01, 0.865, 1.24);
  group.add(kSink);

  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.22, 0.86, 1.24),
    new THREE.Vector3(-2.22, 1.12, 1.24),
    new THREE.Vector3(-2.08, 1.15, 1.24),
    new THREE.Vector3(-2.02, 1.07, 1.24),
  ]);
  group.add(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(faucetCurve, 14, 0.015, 8, false)), metalChromeMat),
  );

  const backsplash = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.36, 0.68)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.kitchenTile, roughness: 0.45 })),
  );
  backsplash.rotation.y = Math.PI / 2;
  backsplash.position.set(-2.32, 1.2, 0.98);
  group.add(backsplash);

  const upperCab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.56, 1.32)), whiteApplianceMat);
  upperCab.position.set(-2.14, 1.98, 0.98);
  group.add(upperCab);

  obstacles.push({
    minX: -2.4,
    maxX: -1.62,
    minZ: 0.25,
    maxZ: 1.72,
    topY: 0.87,
    allowTrashOnTop: false,
    blocksPlayer: true,
  });

  // Compact 2-Door Refrigerator + Microwave (skipped in oshiire_mega or shifted to front-right so oshiire stays wide open!)
  if (!hasOshiire) {
    const fridgeBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 1.38, 0.6)), whiteApplianceMat);
    fridgeBody.position.set(-2.01, 0.69, -0.25);
    fridgeBody.castShadow = true;
    group.add(fridgeBody);

    const micro = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.44, 0.28, 0.48)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.35 })),
    );
    micro.position.set(-2.02, 1.52, -0.25);
    group.add(micro);

    obstacles.push({
      minX: -2.4,
      maxX: -1.62,
      minZ: -0.62,
      maxZ: 0.12,
      topY: 1.66,
      allowTrashOnTop: false,
      blocksPlayer: true,
    });
  }

  // Woven Area Rug + Low Wooden Table (nudged right if Loft stairs occupy left-center)
  const tableX = hasLoft ? 0.42 : 0.02;
  const tableZ = hasLoft ? -0.08 : -0.45;
  const rugMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.75, 1.32)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.rug,
        roughness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
  );
  rugMesh.rotation.x = -Math.PI / 2;
  rugMesh.position.set(tableX, 0.008, tableZ);
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  const tableTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.05, 0.68)), woodDarkMat);
  tableTop.position.set(tableX, 0.36, tableZ);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(tableTop);
  for (const [lx, lz] of [
    [tableX - 0.46, tableZ - 0.27],
    [tableX + 0.46, tableZ - 0.27],
    [tableX - 0.46, tableZ + 0.27],
    [tableX + 0.46, tableZ + 0.27],
  ]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.022, 0.34, 10)), woodDarkMat);
    leg.position.set(lx, 0.17, lz);
    group.add(leg);
  }
  obstacles.push({
    minX: tableX - 0.54,
    maxX: tableX + 0.54,
    minZ: tableZ - 0.35,
    maxZ: tableZ + 0.35,
    topY: 0.39,
    allowTrashOnTop: true,
    blocksPlayer: true,
  });

  // Single Bed (placed cleanly so East bathroom doorway is NEVER blocked!)
  if (!hasBathToilet) {
    const bedFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.24, 1.98)), woodLightMat);
    bedFrame.position.set(1.74, 0.12, -1.55);
    bedFrame.receiveShadow = true;
    group.add(bedFrame);
    const headboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.76, 0.08)), woodLightMat);
    headboard.position.set(1.74, 0.38, -2.52);
    group.add(headboard);
    const mattress = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.98, 0.18, 1.9)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.88 })),
    );
    mattress.position.set(1.74, 0.33, -1.54);
    mattress.receiveShadow = true;
    group.add(mattress);
    const blanket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.01, 0.09, 1.24)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x5c7c89, roughness: 0.92 })),
    );
    blanket.position.set(1.74, 0.43, -1.2);
    blanket.receiveShadow = true;
    group.add(blanket);
    const pillow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.11, 0.34)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xebe7de, roughness: 0.9 })),
    );
    pillow.position.set(1.74, 0.46, -2.22);
    group.add(pillow);

    obstacles.push({
      minX: 1.18,
      maxX: 2.34,
      minZ: -2.6,
      maxZ: -0.52,
      topY: 0.48,
      allowTrashOnTop: true,
      blocksPlayer: true,
    });
  } else {
    // Rotated bed tucked neatly against the back window wall (z = -2.58 .. -1.62) leaving East bath door wide open!
    const bedFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.24, 0.96)), woodLightMat);
    bedFrame.position.set(0.82, 0.12, -2.14);
    bedFrame.receiveShadow = true;
    group.add(bedFrame);
    const mattress = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.82, 0.18, 0.9)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.88 })),
    );
    mattress.position.set(0.82, 0.33, -2.14);
    mattress.receiveShadow = true;
    group.add(mattress);
    const blanket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.18, 0.09, 0.92)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x5c7c89, roughness: 0.92 })),
    );
    blanket.position.set(0.54, 0.43, -2.14);
    group.add(blanket);

    obstacles.push({
      minX: -0.15,
      maxX: 1.8,
      minZ: -2.62,
      maxZ: -1.64,
      topY: 0.48,
      allowTrashOnTop: true,
      blocksPlayer: true,
    });
  }

  // TV Stand & TV (sits on the solid pillar between Bath & Toilet doors when hasBathToilet!)
  const tvZ = hasBathToilet ? 0.22 : 0.52;
  const tvStand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.38, 0.92)), woodDarkMat);
  tvStand.position.set(2.05, 0.19, tvZ);
  group.add(tvStand);
  const tvScreen = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.045, 0.44, 0.74)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.2, metalness: 0.3 })),
  );
  tvScreen.position.set(2.05, 0.65, tvZ);
  group.add(tvScreen);
  obstacles.push({
    minX: 1.78,
    maxX: 2.36,
    minZ: tvZ - 0.52,
    maxZ: tvZ + 0.52,
    topY: 0.92,
    allowTrashOnTop: false,
    blocksPlayer: true,
  });

  // Shoe Box (下駄箱) at Genkan Left
  const shoeRack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.82, 0.7)), woodLightMat);
  shoeRack.position.set(-2.1, 0.41, 2.3);
  group.add(shoeRack);
  obstacles.push({
    minX: -2.4,
    maxX: -1.8,
    minZ: 1.88,
    maxZ: 2.75,
    topY: 0.84,
    allowTrashOnTop: false,
    blocksPlayer: true,
  });

  // === 8. DYNAMIC FLOOR GRIME DECALS ===
  const grimeSpots: Array<[number, number, number]> = [
    [-0.95, -1.65, 1.15],
    [0.12, -1.75, 1.2],
    [-0.98, -0.45, 1.25],
    [0.95, 0.35, 1.15],
    [-0.65, 0.85, 1.3],
    [0.45, 1.15, 1.25],
    [1.15, 1.65, 1.05],
    [-1.15, 0.15, 1.0],
    [0.75, -0.65, 1.05],
    [-0.1, 0.45, 1.15],
  ];
  if (hasBathToilet) {
    grimeSpots.push([3.2, -0.9, 1.1], [3.3, 1.4, 1.05]);
  }
  const grimeGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  for (let i = 0; i < grimeSpots.length; i++) {
    const [gx, gz, scale] = grimeSpots[i];
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.grimePatch,
        transparent: true,
        opacity: 0.65,
        roughness: 0.98,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const decal = new THREE.Mesh(grimeGeo, mat);
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = (i * 1.1) % (Math.PI * 2);
    decal.scale.set(scale, scale, 1);
    decal.position.set(gx, 0.015, gz);
    decal.renderOrder = 1;
    group.add(decal);
    grimeDecals.push({
      mesh: decal,
      x: gx,
      z: gz,
      baseOpacity: 0.85,
      currentOpacity: 0.85,
    });
  }

  // Heavy permanent mold & stain patches clinging to interior walls
  const wallGrimeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.grimePatch,
      transparent: true,
      opacity: 0.78,
      roughness: 0.99,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const wallGrimePlacements: Array<[number, number, number, number, number]> = [
    [-1.45, 0.82, 2.71, Math.PI, 1.35],
    [1.35, 0.95, 2.71, Math.PI, 1.45],
    [-1.65, 0.78, -2.71, 0, 1.4],
    [1.65, 1.25, -2.71, 0, 1.3],
  ];
  if (!hasBathToilet) {
    wallGrimePlacements.push(
      [2.31, 0.65, 1.55, -Math.PI / 2, 1.5],
      [2.31, 1.35, -0.35, -Math.PI / 2, 1.65],
      [2.31, 0.72, -1.75, -Math.PI / 2, 1.4],
    );
  }
  if (!hasOshiire) {
    wallGrimePlacements.push(
      [-2.31, 0.75, -0.88, Math.PI / 2, 1.4],
      [-2.31, 1.55, 1.85, Math.PI / 2, 1.5],
    );
  }
  for (const [wx, wy, wz, ry, sc] of wallGrimePlacements) {
    const wg = new THREE.Mesh(grimeGeo, wallGrimeMat);
    wg.position.set(wx, wy, wz);
    wg.rotation.y = ry;
    wg.scale.set(sc, sc * 0.85, 1);
    wg.renderOrder = 1;
    group.add(wg);
  }

  const interiorBounds = {
    minX: hasOshiire ? -3.84 : -2.32,
    maxX: hasBathToilet ? 4.46 : 2.32,
    minZ: -2.72,
    maxZ: 2.72,
  };

  function getCeilingHeightAt(x: number, z: number, playerFeetY: number): number {
    if (z > 2.42 && z < 3.16) return DOORWAY_LINTEL_Y;
    if (hasOshiire && x < -2.35) {
      return playerFeetY < 0.95 ? 1.02 : 2.18;
    }
    if (hasBathToilet && x > 2.35) {
      return 2.62;
    }
    if (hasLoft && z < -1.0 && playerFeetY < 1.55) {
      return 1.84;
    }
    return wallH;
  }

  function getApartmentSupportY(
    x: number,
    z: number,
    currentFeetY: number,
    playerRadius: number,
  ): number {
    let supportY = 0;

    // 1. Walkable furniture, loft deck, loft stairs, oshiire middle shelf
    for (const obs of obstacles) {
      if (!obs.allowTrashOnTop && !obs.isElevatedDeck) continue;
      const pad = obs.isElevatedDeck ? playerRadius * 0.35 : playerRadius * 0.5;
      if (
        x >= obs.minX - pad &&
        x <= obs.maxX + pad &&
        z >= obs.minZ - pad &&
        z <= obs.maxZ + pad
      ) {
        if (obs.topY <= currentFeetY + 0.36 && obs.topY > supportY) {
          supportY = obs.topY;
        }
      }
    }

    // 2. Outdoor cleaner's crate
    if (
      Math.abs(x - -1.12) < 0.25 + playerRadius * 0.5 &&
      Math.abs(z - 3.28) < 0.21 + playerRadius * 0.5
    ) {
      if (0.34 <= currentFeetY + 0.34 && 0.34 > supportY) {
        supportY = 0.34;
      }
    }

    return supportY;
  }

  // === Multi-Room Player Walkable Collision Resolver ===
  function constrainPlayerPosition(
    rawX: number,
    rawZ: number,
    r: number,
    playerFeetY = 0,
    doorOpen = true,
  ): [number, number] {
    let x = rawX;
    let z = rawZ;

    // 1. Exterior corridor vs doorway vs interior room front wall at z = 2.8
    const wallMinZ = 2.8 - 0.09 - r;
    const wallMaxZ = 2.8 + 0.09 + r;
    const inDoorX = doorOpen && x >= DOORWAY.minX + r * 0.45 && x <= DOORWAY.maxX - r * 0.45;

    if (z <= 2.8) {
      // Inside apartment perimeter
      x = THREE.MathUtils.clamp(x, interiorBounds.minX + r, interiorBounds.maxX - r);
      z = Math.max(z, interiorBounds.minZ + r);
      if (!inDoorX && z > wallMinZ) {
        z = wallMinZ;
      }
    } else {
      // Outside corridor side
      x = THREE.MathUtils.clamp(x, CORRIDOR_BOUNDS.minX + r, CORRIDOR_BOUNDS.maxX - r);
      z = Math.min(z, CORRIDOR_BOUNDS.maxZ - r);
      if (!inDoorX && z < wallMaxZ) {
        z = wallMaxZ;
      }
    }

    if (z > wallMinZ && z < wallMaxZ) {
      x = THREE.MathUtils.clamp(x, DOORWAY.minX + r * 0.45, DOORWAY.maxX - r * 0.45);
    }

    // 2. Push smoothly out of interior architectural wall segments & closed interior doors
    const playerHeadY = playerFeetY + 1.55;
    for (const wb of wallBoxes) {
      if (wb.doorId) {
        const door = interiorDoors.find((d) => d.id === wb.doorId);
        if (door && door.progress > 0.55) continue;
      }
      if (playerFeetY >= wb.maxY - 0.08 || playerHeadY <= wb.minY + 0.05) continue;
      const minX = wb.minX - r;
      const maxX = wb.maxX + r;
      const minZ = wb.minZ - r;
      const maxZ = wb.maxZ + r;
      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        const dLeft = Math.abs(x - minX);
        const dRight = Math.abs(maxX - x);
        const dBack = Math.abs(z - minZ);
        const dFront = Math.abs(maxZ - z);
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) x = minX;
        else if (m === dRight) x = maxX;
        else if (m === dBack) z = minZ;
        else z = maxZ;
      }
    }

    // 3. Push smoothly out of solid interior furniture AABBs (unless player climbed onto walkable top)
    for (const obs of obstacles) {
      if (!obs.blocksPlayer) continue;
      if (obs.allowTrashOnTop && playerFeetY >= obs.topY - 0.22) continue;
      const minX = obs.minX - r;
      const maxX = obs.maxX + r;
      const minZ = obs.minZ - r;
      const maxZ = obs.maxZ + r;
      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        const dLeft = Math.abs(x - minX);
        const dRight = Math.abs(maxX - x);
        const dBack = Math.abs(z - minZ);
        const dFront = Math.abs(maxZ - z);
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) x = minX;
        else if (m === dRight) x = maxX;
        else if (m === dBack) z = minZ;
        else z = maxZ;
      }
    }

    return [x, z];
  }

  let currentNoticeTex: THREE.Texture | null = null;

  return {
    layoutId,
    group,
    obstacles,
    grimeDecals,
    spawnZones,
    ceilingY: wallH,
    interiorBounds,
    curtainLeft,
    curtainRight,
    ceilingLightMat,
    doorPivot,
    doorHitMeshes,
    interiorDoors,
    keepsakeBoxPos,
    keepsakeBoxProxies,
    keepsakeBoxSlotRoot,
    setDoorOpenProgress: (t: number) => {
      const clamped = THREE.MathUtils.clamp(t, 0, 1);
      doorPivot.rotation.y = clamped * 1.85;
    },
    setDoorNoticeTexture: (tex: THREE.Texture) => {
      if (currentNoticeTex) {
        currentNoticeTex.dispose();
      }
      currentNoticeTex = tex;
      doorNoticeMat.map = tex;
      doorNoticeMat.needsUpdate = true;
    },
    setWeatherVisuals: (weather: WeatherMode) => {
      const tintHex =
        weather === 'heavy_rain'
          ? 0x1a212d
          : weather === 'rain'
            ? 0x2f3b4c
            : weather === 'overcast'
              ? 0x56606f
              : 0xaab4c0;
      skyBackMat.color.setHex(tintHex);
      skyFrontMat.color.setHex(tintHex);
    },
    updateDustLevel: (opacityMultiplier: number) => {
      for (const d of grimeDecals) {
        d.baseOpacity = opacityMultiplier;
        d.currentOpacity = opacityMultiplier;
        (d.mesh.material as THREE.MeshStandardMaterial).opacity = opacityMultiplier;
      }
    },
    getCeilingHeightAt,
    getApartmentSupportY,
    constrainPlayerPosition,
    dispose: () => {
      if (currentNoticeTex) {
        currentNoticeTex.dispose();
        currentNoticeTex = null;
      }
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
