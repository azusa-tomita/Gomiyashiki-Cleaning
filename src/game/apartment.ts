import * as THREE from 'three';
import type { TextureLibrary } from './textures';

export interface FurnitureObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  allowTrashOnTop: boolean;
  blocksPlayer: boolean;
}

export interface GrimeDecal {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  baseOpacity: number;
  currentOpacity: number;
}

export interface ApartmentScene {
  group: THREE.Group;
  obstacles: FurnitureObstacle[];
  grimeDecals: GrimeDecal[];
  curtainLeft: THREE.Mesh;
  curtainRight: THREE.Mesh;
  ceilingLightMat: THREE.MeshStandardMaterial;
  doorPivot: THREE.Group;
  doorHitMeshes: THREE.Object3D[];
  setDoorOpenProgress: (t: number) => void;
  updateDustLevel: (opacityMultiplier: number) => void;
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

export function createApartmentDiorama(textures: TextureLibrary): ApartmentScene {
  const group = new THREE.Group();
  const obstacles: FurnitureObstacle[] = [];
  const grimeDecals: GrimeDecal[] = [];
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
  const metalChromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xaab2bc, roughness: 0.36, metalness: 0.8 }),
  );
  const whiteApplianceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4cebd, roughness: 0.48, metalness: 0.06 }),
  );
  const aluminumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x858e99, roughness: 0.42, metalness: 0.72 }),
  );
  const steelDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x384350, roughness: 0.48, metalness: 0.52 }),
  );

  const wallH = ROOM_CEILING_Y;
  const wallThick = 0.14;

  // === 1. INTERIOR 1R FLOOR & GENKAN ===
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
  ceilingFixture.position.set(0.05, wallH - 0.035, -0.2);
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
    new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      roughness: 0.08,
      metalness: 0.05,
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

  // Curtain rail & swaying white lace curtains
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

  const skyBack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.0, 5.2)),
    trackMat(new THREE.MeshBasicMaterial({ map: textures.balconySky })),
  );
  skyBack.position.set(0.05, 1.8, -5.2);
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
  acGroup.position.set(1.62, 2.26, -2.62);
  group.add(acGroup);

  // === 4. LEFT WALL (x = -2.4) & RIGHT WALL (x = +2.4) ===
  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallThick, wallH, 5.74)), wallMat);
  leftWall.position.set(-2.4, wallH / 2, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallThick, wallH, 5.74)), wallMat);
  rightWall.position.set(2.4, wallH / 2, 0);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Baseboards
  const baseLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.09, 5.6)), baseboardMat);
  baseLeft.position.set(-2.32, 0.045, 0);
  group.add(baseLeft);
  const baseRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.09, 5.6)), baseboardMat);
  baseRight.position.set(2.32, 0.045, 0);
  group.add(baseRight);

  // === 5. FRONT WALL (z = +2.8) WITH WIDE OPEN ENTRANCE DOORWAY ===
  // Left section: x = -2.4 .. -0.78 (width 1.62)
  const frontLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, wallH, wallThick)), wallMat);
  frontLeft.position.set(-1.59, wallH / 2, 2.8);
  frontLeft.receiveShadow = true;
  group.add(frontLeft);

  // Right section: x = +0.58 .. +2.4 (width 1.82)
  const frontRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, wallH, wallThick)), wallMat);
  frontRight.position.set(1.49, wallH / 2, 2.8);
  frontRight.receiveShadow = true;
  group.add(frontRight);

  // Door lintel above open doorway (x = -0.78 .. +0.58, height 2.24..wallH)
  const doorHeaderH = wallH - DOORWAY_LINTEL_Y;
  const doorHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, doorHeaderH, wallThick)), wallMat);
  doorHeader.position.set(-0.1, DOORWAY_LINTEL_Y + doorHeaderH / 2, 2.8);
  group.add(doorHeader);

  // Steel Door Frame Jambs
  const jambL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 2.26, 0.19)), steelDoorMat);
  jambL.position.set(-0.76, 1.13, 2.8);
  group.add(jambL);
  const jambR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 2.26, 0.19)), steelDoorMat);
  jambR.position.set(0.56, 1.13, 2.8);
  group.add(jambR);

  // Interactive Hinged Apartment Steel Door (starts CLOSED at angle 0, swings outward to +1.85 rad!)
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

  // Exterior molded inset steel trim
  const doorTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2c3642, roughness: 0.56, metalness: 0.45 }),
  );
  const doorInsetTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.78, 0.014)),
    doorTrimMat,
  );
  doorInsetTop.position.set(-doorWidth / 2, 1.54, 0.036);
  doorInsetTop.userData.isDoor = true;
  doorPivot.add(doorInsetTop);
  doorHitMeshes.push(doorInsetTop);

  const doorInsetBot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.72, 0.014)),
    doorTrimMat,
  );
  doorInsetBot.position.set(-doorWidth / 2, 0.58, 0.036);
  doorInsetBot.userData.isDoor = true;
  doorPivot.add(doorInsetBot);
  doorHitMeshes.push(doorInsetBot);

  // Peephole (ドアスコープ) + mail slot flap
  const peephole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 12)),
    metalChromeMat,
  );
  peephole.rotation.x = Math.PI / 2;
  peephole.position.set(-doorWidth / 2, 1.56, 0.042);
  doorPivot.add(peephole);

  const mailSlot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.065, 0.02)),
    metalChromeMat,
  );
  mailSlot.position.set(-doorWidth / 2, 1.06, 0.042);
  mailSlot.userData.isDoor = true;
  doorPivot.add(mailSlot);
  doorHitMeshes.push(mailSlot);

  // Lever handles (both exterior & interior) + lock plate near left edge of door
  const lockPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.24, 0.085)),
    metalChromeMat,
  );
  lockPlate.position.set(-doorWidth + 0.14, 1.04, 0);
  lockPlate.userData.isDoor = true;
  doorPivot.add(lockPlate);
  doorHitMeshes.push(lockPlate);

  const doorHandleOuter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.15, 0.028, 0.055)),
    metalChromeMat,
  );
  doorHandleOuter.position.set(-doorWidth + 0.2, 1.01, 0.068);
  doorHandleOuter.userData.isDoor = true;
  doorPivot.add(doorHandleOuter);
  doorHitMeshes.push(doorHandleOuter);

  const doorHandleInner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.15, 0.028, 0.055)),
    metalChromeMat,
  );
  doorHandleInner.position.set(-doorWidth + 0.2, 1.01, -0.068);
  doorHandleInner.userData.isDoor = true;
  doorPivot.add(doorHandleInner);
  doorHitMeshes.push(doorHandleInner);

  doorPivot.rotation.y = 0; // Starts closed!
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

  // Small Cleaner's Tool Crate outside entrance left for Gokijet spray can
  const toolCrate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.38)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 })),
  );
  toolCrate.position.set(-1.12, 0.17, 3.28);
  toolCrate.castShadow = true;
  toolCrate.receiveShadow = true;
  group.add(toolCrate);

  // 203 Room Number Plate next to entrance outside
  const plateMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.32, 0.16)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.doorPlate, roughness: 0.35 })),
  );
  plateMesh.position.set(-1.05, 1.62, 2.92);
  group.add(plateMesh);

  // === 6. EXTERIOR SHARED APARTMENT CORRIDOR (玄関の外・共用廊下) ===
  const corridorFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.6, 0.14, 3.55)),
    corridorFloorMat,
  );
  corridorFloor.position.set(0, -0.07, 4.55);
  corridorFloor.receiveShadow = true;
  group.add(corridorFloor);

  // Corridor roof overhang
  const corridorRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11.6, 0.14, 3.65)),
    ceilingMat,
  );
  corridorRoof.position.set(0, wallH + 0.06, 4.55);
  group.add(corridorRoof);

  // Corridor waist-high concrete parapet + aluminum safety rail at z = 6.22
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

  // End-of-corridor side walls
  const corEndL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, wallH + 0.1, 3.55)), exteriorWallMat);
  corEndL.position.set(-5.78, wallH / 2, 4.55);
  group.add(corEndL);
  const corEndR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, wallH + 0.1, 3.55)), exteriorWallMat);
  corEndR.position.set(5.78, wallH / 2, 4.55);
  group.add(corEndR);

  // Sunny afternoon sky outside the exterior corridor railing
  const skyFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(18, 7.5)),
    trackMat(new THREE.MeshBasicMaterial({ map: textures.balconySky })),
  );
  skyFront.rotation.y = Math.PI;
  skyFront.position.set(0, 2.2, 8.6);
  group.add(skyFront);

  // === 7. INTERIOR 1R FURNITURE ===
  // Mini Unit Kitchen (Left wall, z = 0.55..1.65)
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

  // Compact 2-Door Refrigerator + Microwave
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

  // Closet Doors
  const closet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.15, 1.38)), woodLightMat);
  closet.position.set(-2.3, 1.075, -1.68);
  group.add(closet);

  // Woven Area Rug + Low Wooden Table (Center)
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
  rugMesh.position.set(0.02, 0.008, -0.45);
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  const tableTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.05, 0.68)), woodDarkMat);
  tableTop.position.set(0.02, 0.36, -0.45);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(tableTop);
  for (const [lx, lz] of [
    [-0.44, -0.72],
    [0.48, -0.72],
    [-0.44, -0.18],
    [0.48, -0.18],
  ]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.022, 0.34, 10)), woodDarkMat);
    leg.position.set(lx, 0.17, lz);
    group.add(leg);
  }
  obstacles.push({
    minX: -0.52,
    maxX: 0.56,
    minZ: -0.8,
    maxZ: -0.1,
    topY: 0.39,
    allowTrashOnTop: true,
    blocksPlayer: true,
  });

  // Single Bed (Right-back corner)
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

  // TV Stand & TV
  const tvStand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.38, 0.92)), woodDarkMat);
  tvStand.position.set(2.05, 0.19, 0.52);
  group.add(tvStand);
  const tvScreen = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.045, 0.44, 0.74)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.2, metalness: 0.3 })),
  );
  tvScreen.position.set(2.05, 0.65, 0.52);
  group.add(tvScreen);
  obstacles.push({
    minX: 1.78,
    maxX: 2.36,
    minZ: -0.02,
    maxZ: 1.04,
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
    [2.31, 0.65, 1.55, -Math.PI / 2, 1.5],
    [2.31, 1.35, -0.35, -Math.PI / 2, 1.65],
    [2.31, 0.72, -1.75, -Math.PI / 2, 1.4],
    [-2.31, 0.75, -0.88, Math.PI / 2, 1.4],
    [-2.31, 1.55, 1.85, Math.PI / 2, 1.5],
    [-1.45, 0.82, 2.71, Math.PI, 1.35],
    [1.35, 0.95, 2.71, Math.PI, 1.45],
    [-1.65, 0.78, -2.71, 0, 1.4],
    [1.65, 1.25, -2.71, 0, 1.3],
  ];
  for (const [wx, wy, wz, ry, sc] of wallGrimePlacements) {
    const wg = new THREE.Mesh(grimeGeo, wallGrimeMat);
    wg.position.set(wx, wy, wz);
    wg.rotation.y = ry;
    wg.scale.set(sc, sc * 0.85, 1);
    wg.renderOrder = 1;
    group.add(wg);
  }

  // === Player Walkable Collision Resolver (Room + Doorway + Exterior Corridor) ===
  function constrainPlayerPosition(
    rawX: number,
    rawZ: number,
    r: number,
    playerFeetY = 0,
    doorOpen = true,
  ): [number, number] {
    let x = rawX;
    let z = rawZ;

    // 1. Exterior corridor vs doorway vs interior room wall separation at z = 2.8
    const wallMinZ = 2.8 - 0.09 - r;
    const wallMaxZ = 2.8 + 0.09 + r;
    const inDoorX = doorOpen && x >= DOORWAY.minX + r * 0.45 && x <= DOORWAY.maxX - r * 0.45;

    if (z <= 2.8) {
      // Inside room side
      x = THREE.MathUtils.clamp(x, -2.32 + r, 2.32 - r);
      z = Math.max(z, -2.72 + r);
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

    // Clamp doorway jambs if inside threshold band
    if (z > wallMinZ && z < wallMaxZ) {
      x = THREE.MathUtils.clamp(x, DOORWAY.minX + r * 0.45, DOORWAY.maxX - r * 0.45);
    }

    // 2. Push smoothly out of solid interior furniture AABBs (unless player jumped onto walkable furniture)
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

  return {
    group,
    obstacles,
    grimeDecals,
    curtainLeft,
    curtainRight,
    ceilingLightMat,
    doorPivot,
    doorHitMeshes,
    setDoorOpenProgress: (t: number) => {
      const clamped = THREE.MathUtils.clamp(t, 0, 1);
      // Swings smoothly outward into the corridor (+Z) to the right of the doorway
      doorPivot.rotation.y = clamped * 1.85;
    },
    updateDustLevel: (opacityMultiplier: number) => {
      for (const d of grimeDecals) {
        d.baseOpacity = opacityMultiplier;
        d.currentOpacity = opacityMultiplier;
        (d.mesh.material as THREE.MeshStandardMaterial).opacity = opacityMultiplier;
      }
    },
    constrainPlayerPosition,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
