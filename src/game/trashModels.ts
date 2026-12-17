import * as THREE from 'three';
import { CATEGORY_META } from './stages';
import type { TextureLibrary } from './textures';
import type { CleaningToolId, TrashCategory, TrashKind, ValuableKind } from './types';

export interface SortingStationRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  bagBody: THREE.Mesh;
  bagBulk: THREE.Mesh;
  fillBarMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  category: TrashCategory;
  targetFillRatio: number;
  currentFillRatio: number;
  setFillRatio: (ratio: number) => void;
  updateVisuals: (dt: number) => void;
  setHighlight: (active: boolean) => void;
}

export interface GokijetRig {
  group: THREE.Group;
  nozzleTip: THREE.Object3D;
}

export interface CleaningToolRig {
  group: THREE.Group;
  tipAnchor: THREE.Object3D;
}

export interface CockroachRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  legs: THREE.Object3D[];
  antennaL: THREE.Object3D;
  antennaR: THREE.Object3D;
}

export interface TrashPrototypePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  localMatrix: THREE.Matrix4;
}

export interface TrashPrototype {
  key: string;
  parts: TrashPrototypePart[];
  localBox: THREE.Box3;
  castShadow: boolean;
}

export interface TrashModelFactory {
  createTrashMesh: (kind: TrashKind, variantSeed: number) => THREE.Group;
  getTrashPrototype: (kind: TrashKind, variantSeed: number) => TrashPrototype;
  getCategoryRingGeometry: () => THREE.BufferGeometry;
  getCategoryRingMaterial: (category: TrashCategory) => THREE.MeshBasicMaterial;
  createSortingStation: (category: TrashCategory) => SortingStationRig;
  createSealedBag: (category: TrashCategory) => THREE.Group;
  createGlovedHand: (side: 'left' | 'right') => THREE.Group;
  createCategoryRing: (colorNum: number, radius: number) => THREE.Mesh;
  createGokijetMesh: () => GokijetRig;
  createCockroachMesh: () => CockroachRig;
  createStuffedTrashBagMesh: (variantSeed: number, tightness?: 'loose' | 'tight') => THREE.Group;
  createValuableMesh: (kind: ValuableKind) => THREE.Group;
  createCleaningToolkitMesh: () => THREE.Group;
  createCleaningToolMesh: (toolId: CleaningToolId) => CleaningToolRig;
  dispose: () => void;
}

export function createTrashModelFactory(textures: TextureLibrary): TrashModelFactory {
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const g = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposableGeos.push(geo);
    return geo;
  };
  const m = <T extends THREE.Material>(mat: T): T => {
    disposableMats.push(mat);
    return mat;
  };

  // === Shared Calibrated PBR Materials ===
  const matCardboard = m(new THREE.MeshStandardMaterial({ map: textures.cardboard, roughness: 0.9, metalness: 0.0 }));
  const matKraftDark = m(new THREE.MeshStandardMaterial({ color: 0x9b7246, roughness: 0.92, metalness: 0.0 }));
  const matKraftBag = m(new THREE.MeshStandardMaterial({ color: 0xc89b64, roughness: 0.88, metalness: 0.0 }));
  const matTape = m(new THREE.MeshStandardMaterial({ color: 0xd9c28b, roughness: 0.48, metalness: 0.02 }));
  const matNewspaper = m(new THREE.MeshStandardMaterial({ map: textures.newspaper, roughness: 0.93, metalness: 0.0 }));
  const matMangaCover = m(new THREE.MeshStandardMaterial({ map: textures.mangaCover, roughness: 0.42, metalness: 0.02 }));
  const matMangaSpine = m(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.02 }));
  const matPaperEdge = m(new THREE.MeshStandardMaterial({ color: 0xede8dc, roughness: 0.92, metalness: 0.0 }));
  const matTissue = m(new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.96, metalness: 0.0 }));
  const matCupNoodle = m(new THREE.MeshStandardMaterial({ map: textures.cupNoodle, roughness: 0.65, metalness: 0.02 }));
  const matCupLid = m(new THREE.MeshStandardMaterial({ color: 0xe5d9c3, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide }));
  const matWoodStick = m(new THREE.MeshStandardMaterial({ color: 0xdfbe8c, roughness: 0.85, metalness: 0.0 }));
  const matPizzaTop = m(new THREE.MeshStandardMaterial({ map: textures.pizzaBox, roughness: 0.88, metalness: 0.0 }));

  // Plastic & PET materials (glossy MeshStandardMaterial for crisp shine + fast 1,000-item instanced rendering)
  const matPetClear = m(
    new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      roughness: 0.12,
      metalness: 0.14,
      transparent: true,
      opacity: 0.64,
    }),
  );
  const matPetTeaLabel = m(new THREE.MeshStandardMaterial({ map: textures.petTeaLabel, roughness: 0.36, metalness: 0.04 }));
  const matPetWaterLabel = m(new THREE.MeshStandardMaterial({ map: textures.petWaterLabel, roughness: 0.36, metalness: 0.04 }));
  const matCapGreen = m(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.38 }));
  const matCapBlue = m(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38 }));
  const matBentoTray = m(new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.34, metalness: 0.06 }));
  const matBentoLid = m(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const matBentoSticker = m(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));
  const matShampoo = m(new THREE.MeshStandardMaterial({ map: textures.shampooLabel, roughness: 0.32, metalness: 0.05 }));
  const matShampooSide = m(new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.34, metalness: 0.04 }));
  const matSnackBag = m(new THREE.MeshStandardMaterial({ map: textures.snackBag, roughness: 0.28, metalness: 0.35 }));
  const matSnackEdge = m(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.3 }));

  // Clean multi-face material arrays so box graphics never stretch onto thin edges
  const matCardboardFaces = [matCardboard, matCardboard, matKraftDark, matKraftDark, matCardboard, matCardboard];
  const matPizzaLidFaces = [matKraftDark, matKraftDark, matPizzaTop, matKraftDark, matKraftDark, matKraftDark];
  const matMangaCoverFaces = [matMangaSpine, matMangaSpine, matMangaCover, matMangaCover, matMangaSpine, matMangaSpine];
  const matNewspaperFaces = [matPaperEdge, matPaperEdge, matNewspaper, matNewspaper, matPaperEdge, matPaperEdge];
  const matShampooFaces = [matShampooSide, matShampooSide, matShampooSide, matShampooSide, matShampoo, matShampoo];
  const matSnackFaces = [matSnackEdge, matSnackEdge, matSnackBag, matSnackBag, matSnackEdge, matSnackEdge];
  const matPet2LLabelFaces = [matPetWaterLabel, matPetWaterLabel, matPetClear, matPetClear, matPetWaterLabel, matPetWaterLabel];

  // Metals, glass, ceramic, battery
  const matCanRed = m(new THREE.MeshStandardMaterial({ map: textures.sodaCanRed, roughness: 0.24, metalness: 0.82 }));
  const matCanGreen = m(new THREE.MeshStandardMaterial({ map: textures.sodaCanGreen, roughness: 0.24, metalness: 0.82 }));
  const matFoodTin = m(new THREE.MeshStandardMaterial({ map: textures.foodTin, roughness: 0.26, metalness: 0.84 }));
  const matAlumRaw = m(new THREE.MeshStandardMaterial({ color: 0xd9e0e8, roughness: 0.2, metalness: 0.92 }));
  const matGlassGreen = m(
    new THREE.MeshStandardMaterial({
      color: 0x2e7d4b,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.84,
    }),
  );
  const matGlassAmber = m(
    new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.14,
      metalness: 0.16,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const matGlassJar = m(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.1,
      metalness: 0.14,
      transparent: true,
      opacity: 0.68,
    }),
  );
  const matBottleLabel = m(new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.82 }));
  const matCeramicWhite = m(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.18, metalness: 0.04 }));
  const matCeramicTeal = m(new THREE.MeshStandardMaterial({ color: 0x3b8291, roughness: 0.2, metalness: 0.05 }));
  const matCoffeeInside = m(new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.35 }));
  const matSpray = m(new THREE.MeshStandardMaterial({ map: textures.sprayCan, roughness: 0.26, metalness: 0.78 }));
  const matSprayNozzle = m(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
  const matPanMetal = m(new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.36, metalness: 0.82 }));
  const matPanScorch = m(new THREE.MeshStandardMaterial({ color: 0x4a3b30, roughness: 0.72, metalness: 0.45 }));
  const matBakelite = m(new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.48, metalness: 0.08 }));
  const matClockRed = m(new THREE.MeshStandardMaterial({ color: 0xc2342c, roughness: 0.28, metalness: 0.72 }));
  const matClockFace = m(new THREE.MeshStandardMaterial({ map: textures.clockFace, roughness: 0.25 }));
  const matBrass = m(new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.24, metalness: 0.9 }));
  const matBatteryBody = m(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.45 }));
  const matBattery9V = m(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.55 }));
  const matPlate = m(new THREE.MeshStandardMaterial({ map: textures.porcelainPlate, roughness: 0.16, metalness: 0.05 }));

  // Clothes materials
  const matShirtCoral = m(new THREE.MeshStandardMaterial({ color: 0xd96b6b, roughness: 0.94 }));
  const matShirtNavy = m(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.94 }));
  const matDenim = m(new THREE.MeshStandardMaterial({ map: textures.denimCloth, roughness: 0.92 }));

  const matStandMetal = m(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 }));

  // === Shared Geometries (Realistic Full Japanese Household Proportions) ===
  const geoBoxCardboard = g(new THREE.BoxGeometry(0.42, 0.25, 0.34));
  const geoCardboardFlap = g(new THREE.BoxGeometry(0.42, 0.014, 0.16));
  const geoTapeStrip = g(new THREE.BoxGeometry(0.43, 0.008, 0.055));

  const geoCupBody = g(new THREE.CylinderGeometry(0.085, 0.062, 0.16, 14));
  const geoCupRim = g(new THREE.TorusGeometry(0.085, 0.007, 8, 16));
  const geoCupLid = g(new THREE.CircleGeometry(0.084, 14));
  const geoChopstick = g(new THREE.CylinderGeometry(0.004, 0.006, 0.23, 6));

  const geoPizzaBase = g(new THREE.BoxGeometry(0.44, 0.06, 0.44));
  const geoPizzaLid = g(new THREE.BoxGeometry(0.44, 0.012, 0.44));
  const geoMangaBody = g(new THREE.BoxGeometry(0.25, 0.054, 0.33));
  const geoMangaCover = g(new THREE.BoxGeometry(0.254, 0.008, 0.334));
  const geoMangaSpine = g(new THREE.BoxGeometry(0.012, 0.058, 0.334));
  const geoPaperBagBody = g(new THREE.BoxGeometry(0.26, 0.3, 0.16));
  const geoPaperBagCuff = g(new THREE.BoxGeometry(0.27, 0.048, 0.17));

  // PET bottle lathe silhouettes
  const pet500Pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.036, 0),
    new THREE.Vector2(0.038, 0.14),
    new THREE.Vector2(0.032, 0.175),
    new THREE.Vector2(0.015, 0.205),
    new THREE.Vector2(0.015, 0.225),
    new THREE.Vector2(0, 0.225),
  ];
  const geoPet500 = g(new THREE.LatheGeometry(pet500Pts, 14));
  const geoPet500Label = g(new THREE.CylinderGeometry(0.039, 0.039, 0.085, 14, 1, true));
  const geoPetCap = g(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 12));

  const geoPet2LBody = g(new THREE.BoxGeometry(0.11, 0.24, 0.11));
  const geoPet2LNeck = g(new THREE.CylinderGeometry(0.02, 0.052, 0.065, 12));
  const geoPet2LLabel = g(new THREE.BoxGeometry(0.114, 0.11, 0.114));

  // Plastic items
  const geoBentoBase = g(new THREE.BoxGeometry(0.28, 0.048, 0.22));
  const geoBentoLid = g(new THREE.BoxGeometry(0.285, 0.026, 0.225));
  const geoSticker = g(new THREE.PlaneGeometry(0.07, 0.045));
  const geoShampooBody = g(new THREE.BoxGeometry(0.1, 0.19, 0.068));
  const geoShampooPumpNeck = g(new THREE.CylinderGeometry(0.014, 0.018, 0.04, 10));
  const geoShampooNozzle = g(new THREE.BoxGeometry(0.065, 0.014, 0.016));
  const geoSnackPillow = g(new THREE.BoxGeometry(0.22, 0.068, 0.26));
  const geoSnackSeal = g(new THREE.BoxGeometry(0.225, 0.012, 0.022));

  // Cans, jars, bottles, ceramics, appliances
  const geoCanBody = g(new THREE.CylinderGeometry(0.052, 0.052, 0.155, 16));
  const geoCanLid = g(new THREE.CylinderGeometry(0.047, 0.05, 0.012, 16));
  const geoCanTab = g(new THREE.BoxGeometry(0.02, 0.006, 0.032));
  const geoTinBody = g(new THREE.CylinderGeometry(0.065, 0.065, 0.072, 16));

  const bottlePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.05, 0.0),
    new THREE.Vector2(0.054, 0.14),
    new THREE.Vector2(0.04, 0.185),
    new THREE.Vector2(0.019, 0.225),
    new THREE.Vector2(0.019, 0.282),
    new THREE.Vector2(0.023, 0.29),
  ];
  const geoBottle = g(new THREE.LatheGeometry(bottlePoints, 16));
  const geoBottleCap = g(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 12));
  const geoBottleLabel = g(new THREE.CylinderGeometry(0.0555, 0.0555, 0.075, 16, 1, true));
  const geoJamJar = g(new THREE.CylinderGeometry(0.056, 0.058, 0.12, 14));
  const geoJamLid = g(new THREE.CylinderGeometry(0.054, 0.054, 0.02, 14));

  const geoMugBody = g(new THREE.CylinderGeometry(0.07, 0.064, 0.132, 16));
  const geoMugInner = g(new THREE.CylinderGeometry(0.058, 0.056, 0.02, 14));
  const geoMugHandle = g(new THREE.TorusGeometry(0.04, 0.01, 8, 14, Math.PI));

  const geoSprayBody = g(new THREE.CylinderGeometry(0.046, 0.046, 0.205, 16));
  const geoSprayDome = g(new THREE.SphereGeometry(0.046, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2));
  const geoSprayNozzle = g(new THREE.CylinderGeometry(0.014, 0.015, 0.028, 10));

  const geoPanRim = g(new THREE.CylinderGeometry(0.185, 0.155, 0.052, 20));
  const geoPanCenter = g(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 18));
  const geoPanHandle = g(new THREE.BoxGeometry(0.24, 0.024, 0.04));

  const geoClockBody = g(new THREE.CylinderGeometry(0.086, 0.086, 0.06, 18));
  const geoClockFace = g(new THREE.CircleGeometry(0.076, 18));
  const geoClockBell = g(new THREE.SphereGeometry(0.035, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
  const geoClockFoot = g(new THREE.CylinderGeometry(0.01, 0.012, 0.026, 8));

  const geoBatteryCell = g(new THREE.CylinderGeometry(0.02, 0.02, 0.105, 12));
  const geoBatteryCap = g(new THREE.CylinderGeometry(0.0205, 0.0205, 0.026, 12));
  const geoBatteryNub = g(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8));
  const geoBattery9V = g(new THREE.BoxGeometry(0.065, 0.105, 0.042));

  const platePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.1, 0.0),
    new THREE.Vector2(0.165, 0.026),
    new THREE.Vector2(0.175, 0.034),
    new THREE.Vector2(0.162, 0.036),
    new THREE.Vector2(0.095, 0.012),
    new THREE.Vector2(0.0, 0.012),
  ];
  const geoPlate = g(new THREE.LatheGeometry(platePoints, 20));
  const geoPlateDisc = g(new THREE.CircleGeometry(0.16, 20));

  const geoTissueSphere = g(new THREE.DodecahedronGeometry(0.068, 0));
  const geoNewspaperSheet = g(new THREE.BoxGeometry(0.32, 0.02, 0.24));
  const geoShirtFold = g(new THREE.BoxGeometry(0.32, 0.095, 0.26));
  const geoShirtSleeve = g(new THREE.BoxGeometry(0.14, 0.068, 0.16));
  const geoJeansLeg = g(new THREE.BoxGeometry(0.35, 0.085, 0.16));

  function enableShadows(grp: THREE.Group) {
    grp.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  function createTrashMesh(kind: TrashKind, variantSeed: number): THREE.Group {
    const outer = new THREE.Group();
    const root = new THREE.Group();
    outer.add(root);
    const s = 1.1 + ((variantSeed * 17) % 10) * 0.014;

    switch (kind) {
      case 'cardboard_box': {
        const body = new THREE.Mesh(geoBoxCardboard, matCardboardFaces);
        body.position.y = 0.125;
        root.add(body);
        const flapL = new THREE.Mesh(geoCardboardFlap, matKraftDark);
        flapL.position.set(0, 0.258, -0.12);
        flapL.rotation.x = -0.32;
        root.add(flapL);
        const flapR = new THREE.Mesh(geoCardboardFlap, matKraftBag);
        flapR.position.set(0, 0.258, 0.12);
        flapR.rotation.x = 0.42;
        root.add(flapR);
        const tape = new THREE.Mesh(geoTapeStrip, matTape);
        tape.position.set(0, 0.125, 0.172);
        tape.rotation.x = Math.PI / 2;
        root.add(tape);
        break;
      }
      case 'pizza_box': {
        const base = new THREE.Mesh(geoPizzaBase, matKraftDark);
        base.position.y = 0.03;
        root.add(base);
        const lid = new THREE.Mesh(geoPizzaLid, matPizzaLidFaces);
        lid.position.set(0, 0.068, -0.01);
        lid.rotation.x = -0.04;
        root.add(lid);
        break;
      }
      case 'newspaper': {
        const s1 = new THREE.Mesh(geoNewspaperSheet, matNewspaperFaces);
        s1.position.set(0, 0.012, 0);
        s1.rotation.set(0.02, 0.1, -0.03);
        root.add(s1);
        const s2 = new THREE.Mesh(geoNewspaperSheet, matNewspaperFaces);
        s2.position.set(0.015, 0.036, -0.01);
        s2.rotation.set(-0.04, 0.36, 0.06);
        root.add(s2);
        const wad = new THREE.Mesh(geoTissueSphere, matNewspaper);
        wad.scale.set(1.3, 0.72, 1.15);
        wad.position.set(-0.04, 0.072, 0.02);
        root.add(wad);
        break;
      }
      case 'manga_book': {
        const pages = new THREE.Mesh(geoMangaBody, matPaperEdge);
        pages.position.y = 0.028;
        root.add(pages);
        const coverTop = new THREE.Mesh(geoMangaCover, matMangaCoverFaces);
        coverTop.position.y = 0.056;
        root.add(coverTop);
        const coverBot = new THREE.Mesh(geoMangaCover, matMangaCoverFaces);
        coverBot.position.y = 0.004;
        root.add(coverBot);
        const spine = new THREE.Mesh(geoMangaSpine, matMangaSpine);
        spine.position.set(-0.127, 0.03, 0);
        root.add(spine);
        break;
      }
      case 'cup_noodle': {
        const cup = new THREE.Mesh(geoCupBody, matCupNoodle);
        cup.position.y = 0.08;
        root.add(cup);
        const rim = new THREE.Mesh(geoCupRim, matPaperEdge);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.16;
        root.add(rim);
        const lid = new THREE.Mesh(geoCupLid, matCupLid);
        lid.position.set(-0.03, 0.178, -0.03);
        lid.rotation.set(-Math.PI / 2 + 0.55, 0.2, 0);
        root.add(lid);
        const stick1 = new THREE.Mesh(geoChopstick, matWoodStick);
        stick1.position.set(0.02, 0.16, 0.01);
        stick1.rotation.set(0.28, 0.2, -0.35);
        root.add(stick1);
        const stick2 = new THREE.Mesh(geoChopstick, matWoodStick);
        stick2.position.set(0.035, 0.155, -0.005);
        stick2.rotation.set(0.22, 0.1, -0.45);
        root.add(stick2);
        break;
      }
      case 'paper_bag': {
        const bag = new THREE.Mesh(geoPaperBagBody, matKraftBag);
        bag.position.y = 0.15;
        root.add(bag);
        const cuff = new THREE.Mesh(geoPaperBagCuff, matKraftDark);
        cuff.position.y = 0.292;
        cuff.rotation.z = 0.05;
        root.add(cuff);
        const stick = new THREE.Mesh(geoChopstick, matWoodStick);
        stick.position.set(0.04, 0.3, 0.01);
        stick.rotation.z = -0.25;
        root.add(stick);
        break;
      }
      case 'tissue_wad': {
        for (const [ox, oy, oz, sc] of [
          [0, 0.056, 0, 1.12],
          [0.072, 0.046, 0.042, 0.88],
          [-0.068, 0.048, -0.032, 0.92],
          [0.016, 0.095, -0.02, 0.82],
        ] as const) {
          const w = new THREE.Mesh(geoTissueSphere, matTissue);
          w.position.set(ox, oy, oz);
          w.scale.set(sc * 1.1, sc * 0.85, sc);
          root.add(w);
        }
        break;
      }
      case 'pet_tea': {
        root.add(new THREE.Mesh(geoPet500, matPetClear));
        const label = new THREE.Mesh(geoPet500Label, matPetTeaLabel);
        label.position.y = 0.095;
        root.add(label);
        const cap = new THREE.Mesh(geoPetCap, matCapGreen);
        cap.position.y = 0.232;
        root.add(cap);
        break;
      }
      case 'pet_water_2l': {
        const body = new THREE.Mesh(geoPet2LBody, matPetClear);
        body.position.y = 0.12;
        root.add(body);
        const label = new THREE.Mesh(geoPet2LLabel, matPet2LLabelFaces);
        label.position.y = 0.125;
        root.add(label);
        const neck = new THREE.Mesh(geoPet2LNeck, matPetClear);
        neck.position.y = 0.27;
        root.add(neck);
        const cap = new THREE.Mesh(geoPetCap, matCapBlue);
        cap.position.y = 0.308;
        root.add(cap);
        break;
      }
      case 'bento_tray': {
        const base = new THREE.Mesh(geoBentoBase, matBentoTray);
        base.position.y = 0.024;
        root.add(base);
        const lid = new THREE.Mesh(geoBentoLid, matBentoLid);
        lid.position.set(0.01, 0.06, 0);
        lid.rotation.z = -0.06;
        root.add(lid);
        const sticker = new THREE.Mesh(geoSticker, matBentoSticker);
        sticker.rotation.x = -Math.PI / 2;
        sticker.position.set(0.07, 0.074, 0.04);
        root.add(sticker);
        break;
      }
      case 'shampoo_bottle': {
        const body = new THREE.Mesh(geoShampooBody, matShampooFaces);
        body.position.y = 0.095;
        root.add(body);
        const neck = new THREE.Mesh(geoShampooPumpNeck, matSprayNozzle);
        neck.position.y = 0.205;
        root.add(neck);
        const noz = new THREE.Mesh(geoShampooNozzle, matSprayNozzle);
        noz.position.set(0.02, 0.225, 0);
        root.add(noz);
        break;
      }
      case 'snack_bag': {
        const bag = new THREE.Mesh(geoSnackPillow, matSnackFaces);
        bag.position.y = 0.036;
        bag.scale.set(1, 0.85, 1);
        root.add(bag);
        const sealT = new THREE.Mesh(geoSnackSeal, matAlumRaw);
        sealT.position.set(0, 0.036, 0.135);
        root.add(sealT);
        const sealB = new THREE.Mesh(geoSnackSeal, matAlumRaw);
        sealB.position.set(0, 0.036, -0.135);
        root.add(sealB);
        break;
      }
      case 'aluminum_can': {
        const canMat = variantSeed % 2 === 0 ? matCanRed : matCanGreen;
        const body = new THREE.Mesh(geoCanBody, canMat);
        body.position.y = 0.078;
        if (variantSeed % 3 === 0) {
          body.scale.set(1.08, 0.84, 0.78);
          body.position.y = 0.065;
        }
        root.add(body);
        const top = new THREE.Mesh(geoCanLid, matAlumRaw);
        top.position.y = body.position.y * 2 + 0.004;
        root.add(top);
        const tab = new THREE.Mesh(geoCanTab, matAlumRaw);
        tab.position.set(0.01, top.position.y + 0.008, 0);
        root.add(tab);
        break;
      }
      case 'food_tin': {
        const body = new THREE.Mesh(geoTinBody, matFoodTin);
        body.position.y = 0.036;
        root.add(body);
        const lid = new THREE.Mesh(geoCanLid, matAlumRaw);
        lid.scale.set(1.25, 1, 1.25);
        lid.position.set(0.02, 0.075, -0.02);
        lid.rotation.x = 0.45;
        root.add(lid);
        break;
      }
      case 'glass_bottle': {
        const glassMat = variantSeed % 2 === 0 ? matGlassGreen : matGlassAmber;
        root.add(new THREE.Mesh(geoBottle, glassMat));
        const cap = new THREE.Mesh(geoBottleCap, matAlumRaw);
        cap.position.y = 0.295;
        root.add(cap);
        const label = new THREE.Mesh(geoBottleLabel, matBottleLabel);
        label.position.y = 0.092;
        root.add(label);
        break;
      }
      case 'jam_jar': {
        const body = new THREE.Mesh(geoJamJar, matGlassJar);
        body.position.y = 0.06;
        root.add(body);
        const lid = new THREE.Mesh(geoJamLid, matClockRed);
        lid.position.y = 0.128;
        root.add(lid);
        const label = new THREE.Mesh(geoBottleLabel, matBottleLabel);
        label.scale.set(1.06, 0.65, 1.06);
        label.position.y = 0.06;
        root.add(label);
        break;
      }
      case 'ceramic_mug': {
        const mugMat = variantSeed % 2 === 0 ? matCeramicWhite : matCeramicTeal;
        const body = new THREE.Mesh(geoMugBody, mugMat);
        body.position.y = 0.066;
        root.add(body);
        const coffee = new THREE.Mesh(geoMugInner, matCoffeeInside);
        coffee.position.y = 0.126;
        root.add(coffee);
        const handle = new THREE.Mesh(geoMugHandle, mugMat);
        handle.rotation.z = -Math.PI / 2;
        handle.position.set(0.07, 0.07, 0);
        root.add(handle);
        break;
      }
      case 'porcelain_plate': {
        root.add(new THREE.Mesh(geoPlate, matCeramicWhite));
        const inner = new THREE.Mesh(geoPlateDisc, matPlate);
        inner.rotation.x = -Math.PI / 2;
        inner.position.y = 0.022;
        root.add(inner);
        break;
      }
      case 'spray_can': {
        const body = new THREE.Mesh(geoSprayBody, matSpray);
        body.position.y = 0.102;
        root.add(body);
        const dome = new THREE.Mesh(geoSprayDome, matAlumRaw);
        dome.position.y = 0.205;
        root.add(dome);
        const noz = new THREE.Mesh(geoSprayNozzle, matSprayNozzle);
        noz.position.y = 0.258;
        root.add(noz);
        break;
      }
      case 'frying_pan': {
        const pan = new THREE.Mesh(geoPanRim, matPanMetal);
        pan.position.y = 0.026;
        root.add(pan);
        const scorch = new THREE.Mesh(geoPanCenter, matPanScorch);
        scorch.position.y = 0.05;
        root.add(scorch);
        const handle = new THREE.Mesh(geoPanHandle, matBakelite);
        handle.position.set(0.28, 0.05, 0);
        handle.rotation.z = 0.14;
        root.add(handle);
        break;
      }
      case 'broken_clock': {
        const body = new THREE.Mesh(geoClockBody, matClockRed);
        body.rotation.x = Math.PI / 2;
        body.position.y = 0.095;
        root.add(body);
        const face = new THREE.Mesh(geoClockFace, matClockFace);
        face.position.set(0, 0.095, 0.032);
        root.add(face);
        const bellL = new THREE.Mesh(geoClockBell, matBrass);
        bellL.position.set(-0.06, 0.168, 0);
        bellL.rotation.z = 0.45;
        root.add(bellL);
        const bellR = new THREE.Mesh(geoClockBell, matBrass);
        bellR.position.set(0.06, 0.168, 0);
        bellR.rotation.z = -0.45;
        root.add(bellR);
        const fL = new THREE.Mesh(geoClockFoot, matBrass);
        fL.position.set(-0.046, 0.015, 0);
        root.add(fL);
        const fR = new THREE.Mesh(geoClockFoot, matBrass);
        fR.position.set(0.046, 0.015, 0);
        root.add(fR);
        break;
      }
      case 'batteries': {
        for (const [bx, bz, ry] of [
          [-0.028, 0, 0.15],
          [0.028, 0.01, -0.18],
          [0.0, -0.036, 0.5],
        ] as const) {
          const cell = new THREE.Group();
          const b = new THREE.Mesh(geoBatteryCell, matBatteryBody);
          b.position.y = 0.052;
          cell.add(b);
          const c = new THREE.Mesh(geoBatteryCap, matBrass);
          c.position.y = 0.092;
          cell.add(c);
          const n = new THREE.Mesh(geoBatteryNub, matAlumRaw);
          n.position.y = 0.108;
          cell.add(n);
          cell.position.set(bx, 0, bz);
          cell.rotation.y = ry;
          root.add(cell);
        }
        break;
      }
      case 'box_battery': {
        const body = new THREE.Mesh(geoBattery9V, matBattery9V);
        body.position.y = 0.052;
        root.add(body);
        const top = new THREE.Mesh(geoBattery9V, matAlumRaw);
        top.scale.set(0.96, 0.12, 0.94);
        top.position.y = 0.108;
        root.add(top);
        const t1 = new THREE.Mesh(geoBatteryNub, matBrass);
        t1.position.set(-0.014, 0.118, 0);
        root.add(t1);
        const t2 = new THREE.Mesh(geoBatteryNub, matAlumRaw);
        t2.position.set(0.014, 0.118, 0);
        root.add(t2);
        break;
      }
      case 'folded_shirt': {
        const mat = variantSeed % 2 === 0 ? matShirtCoral : matShirtNavy;
        const body = new THREE.Mesh(geoShirtFold, mat);
        body.position.y = 0.04;
        root.add(body);
        const sl1 = new THREE.Mesh(geoShirtSleeve, mat);
        sl1.position.set(-0.14, 0.068, 0.03);
        sl1.rotation.set(0.15, 0.4, 0.25);
        root.add(sl1);
        const sl2 = new THREE.Mesh(geoShirtSleeve, mat);
        sl2.position.set(0.12, 0.072, -0.04);
        sl2.rotation.set(-0.18, -0.35, -0.2);
        root.add(sl2);
        break;
      }
      case 'old_jeans': {
        const l1 = new THREE.Mesh(geoJeansLeg, matDenim);
        l1.position.set(-0.02, 0.036, 0.04);
        l1.rotation.y = 0.22;
        root.add(l1);
        const l2 = new THREE.Mesh(geoJeansLeg, matDenim);
        l2.position.set(0.03, 0.078, -0.04);
        l2.rotation.set(0.08, -0.38, 0.1);
        root.add(l2);
        const cuff = new THREE.Mesh(geoShirtSleeve, matDenim);
        cuff.position.set(0.12, 0.055, 0.08);
        cuff.rotation.y = 0.5;
        root.add(cuff);
        break;
      }
    }

    root.scale.setScalar(s);
    enableShadows(outer);
    return outer;
  }

  // === Cached Instanced Prototypes (Renders 1,000+ multi-part trash items in ~65 draw calls!) ===
  const BULKY_SHADOW_KINDS = new Set<TrashKind>([
    'cardboard_box',
    'pizza_box',
    'old_jeans',
    'folded_shirt',
    'paper_bag',
    'pet_water_2l',
    'frying_pan',
  ]);
  const DUAL_VARIANT_KINDS = new Set<TrashKind>([
    'aluminum_can',
    'glass_bottle',
    'ceramic_mug',
    'folded_shirt',
  ]);
  const prototypeCache = new Map<string, TrashPrototype>();

  function getTrashPrototype(kind: TrashKind, variantSeed: number): TrashPrototype {
    const vIdx = DUAL_VARIANT_KINDS.has(kind) ? variantSeed % 2 : 0;
    const key = `${kind}_${vIdx}`;
    const existing = prototypeCache.get(key);
    if (existing) return existing;

    // Build canonical unit-scale mesh (scale = 1.0) so each instance can apply its own slight scale variation
    const sample = createTrashMesh(kind, vIdx);
    const inner = sample.children[0];
    if (inner) inner.scale.setScalar(1.0);
    sample.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(sample);
    if (inner && Math.abs(box.min.y) > 0.0005) {
      inner.position.y -= box.min.y;
      sample.updateMatrixWorld(true);
      box.setFromObject(sample);
    }

    const parts: TrashPrototypePart[] = [];
    sample.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        parts.push({
          geometry: mesh.geometry,
          material: mesh.material,
          localMatrix: mesh.matrixWorld.clone(),
        });
      }
    });

    const proto: TrashPrototype = {
      key,
      parts,
      localBox: box,
      castShadow: BULKY_SHADOW_KINDS.has(kind),
    };
    prototypeCache.set(key, proto);
    return proto;
  }

  // === Outdoor Swelling Municipal Trash Bag Station ===
  function createSortingStation(category: TrashCategory): SortingStationRig {
    const meta = CATEGORY_META[category];
    const group = new THREE.Group();

    const rimW = 0.62;
    const rimD = 0.56;
    const standH = 0.78;
    const postGeo = g(new THREE.CylinderGeometry(0.015, 0.015, standH, 8));
    for (const [px, pz] of [
      [-rimW / 2, -rimD / 2],
      [rimW / 2, -rimD / 2],
      [-rimW / 2, rimD / 2],
      [rimW / 2, rimD / 2],
    ]) {
      const post = new THREE.Mesh(postGeo, matStandMetal);
      post.position.set(px, standH / 2, pz);
      post.castShadow = true;
      group.add(post);
    }

    const barX = g(new THREE.BoxGeometry(rimW + 0.04, 0.024, 0.024));
    const barZ = g(new THREE.BoxGeometry(0.024, 0.024, rimD + 0.04));
    for (const y of [0.06, standH]) {
      const f = new THREE.Mesh(barX, matStandMetal);
      f.position.set(0, y, rimD / 2);
      group.add(f);
      const b = new THREE.Mesh(barX, matStandMetal);
      b.position.set(0, y, -rimD / 2);
      group.add(b);
      const l = new THREE.Mesh(barZ, matStandMetal);
      l.position.set(-rimW / 2, y, 0);
      group.add(l);
      const r = new THREE.Mesh(barZ, matStandMetal);
      r.position.set(rimW / 2, y, 0);
      group.add(r);
    }

    // Swelling translucent municipal 45L bag draped inside stand
    const bagMat = m(
      new THREE.MeshPhysicalMaterial({
        map: textures.bagTextures[category],
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.25,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
    );
    const bagBody = new THREE.Mesh(g(new THREE.DodecahedronGeometry(0.32, 2)), bagMat);
    bagBody.position.y = 0.34;
    bagBody.scale.set(0.68, 0.72, 0.68);
    bagBody.castShadow = true;
    group.add(bagBody);

    // Internal bulk filling up inside the bag
    const bulkMat = m(
      new THREE.MeshStandardMaterial({
        color: meta.colorNum,
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    const bagBulk = new THREE.Mesh(g(new THREE.DodecahedronGeometry(0.24, 1)), bulkMat);
    bagBulk.position.y = 0.16;
    bagBulk.visible = false;
    group.add(bagBulk);

    // Colored rim cuff
    const cuffMat = m(
      new THREE.MeshStandardMaterial({
        color: meta.colorNum,
        roughness: 0.4,
      }),
    );
    const cuff = new THREE.Mesh(g(new THREE.TorusGeometry(0.33, 0.028, 8, 20)), cuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = standH;
    group.add(cuff);

    // Large readable sign placard facing the entrance doorway (+Z local, rotated PI when placed)
    const signBoard = new THREE.Mesh(
      g(new THREE.PlaneGeometry(0.64, 0.44)),
      m(
        new THREE.MeshStandardMaterial({
          map: textures.bagTextures[category],
          roughness: 0.42,
        }),
      ),
    );
    signBoard.position.set(0, standH + 0.34, -rimD / 2 + 0.02);
    group.add(signBoard);

    // Sign backing board
    const signBack = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.68, 0.48, 0.03)),
      matStandMetal,
    );
    signBack.position.set(0, standH + 0.34, -rimD / 2 - 0.005);
    group.add(signBack);

    // Volume fill progress bar right on the front crossbar
    const fillBarBg = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.56, 0.055, 0.02)),
      m(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })),
    );
    fillBarBg.position.set(0, standH + 0.06, rimD / 2 + 0.02);
    group.add(fillBarBg);

    const fillBarMesh = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.52, 0.036, 0.026)),
      m(new THREE.MeshBasicMaterial({ color: meta.colorNum })),
    );
    fillBarMesh.position.set(0, standH + 0.06, rimD / 2 + 0.025);
    fillBarMesh.scale.x = 0.001;
    group.add(fillBarMesh);

    // Floor highlight ring
    const ringMat = m(
      new THREE.MeshBasicMaterial({
        color: meta.colorNum,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ringMesh = new THREE.Mesh(g(new THREE.RingGeometry(0.4, 0.5, 24)), ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.015;
    group.add(ringMesh);

    // Generous hit proxy for first-person crosshair drop
    const hitProxy = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.84, 1.45, 0.84)),
      m(new THREE.MeshBasicMaterial({ visible: false })),
    );
    hitProxy.position.y = 0.72;
    hitProxy.userData.binCategory = category;
    group.add(hitProxy);

    const rig: SortingStationRig = {
      group,
      hitProxy,
      bagBody,
      bagBulk,
      fillBarMesh,
      ringMesh,
      category,
      targetFillRatio: 0,
      currentFillRatio: 0,
      setFillRatio: (ratio: number) => {
        rig.targetFillRatio = THREE.MathUtils.clamp(ratio, 0, 1);
      },
      updateVisuals: (dt: number) => {
        rig.currentFillRatio = THREE.MathUtils.damp(
          rig.currentFillRatio,
          rig.targetFillRatio,
          8.5,
          dt,
        );
        const r = rig.currentFillRatio;
        // Swell the trash bag dramatically in width & height as trash volume increases!
        const sx = 0.62 + r * 0.72;
        const sy = 0.55 + r * 0.82;
        const sz = 0.62 + r * 0.72;
        bagBody.scale.set(sx, sy, sz);
        bagBody.position.y = 0.24 + r * 0.22;

        bagBulk.visible = r > 0.03;
        bagBulk.scale.set(0.55 + r * 0.62, 0.35 + r * 0.85, 0.55 + r * 0.62);
        bagBulk.position.y = 0.18 + r * 0.2;

        fillBarMesh.scale.x = Math.max(0.001, r);
        fillBarMesh.position.x = -(1 - r) * 0.26;
      },
      setHighlight: (active: boolean) => {
        ringMat.opacity = active ? 0.92 : 0.3;
        ringMesh.scale.setScalar(active ? 1.15 : 1.0);
        cuffMat.emissive.setHex(active ? meta.colorNum : 0x000000);
        cuffMat.emissiveIntensity = active ? 0.45 : 0;
      },
    };

    return rig;
  }

  // === Sealed Plump Tied Trash Bag ===
  const geoSealedBody = g(new THREE.DodecahedronGeometry(0.27, 2));
  const geoSealedKnot = g(new THREE.ConeGeometry(0.09, 0.13, 7));

  function createSealedBag(category: TrashCategory): THREE.Group {
    const bagGroup = new THREE.Group();
    const mat = m(
      new THREE.MeshPhysicalMaterial({
        map: textures.bagTextures[category],
        roughness: 0.35,
        clearcoat: 0.3,
        transparent: true,
        opacity: 0.94,
      }),
    );
    const body = new THREE.Mesh(geoSealedBody, mat);
    body.scale.set(1.08, 0.95, 1.04);
    body.position.y = 0.24;
    body.castShadow = true;
    bagGroup.add(body);

    const earL = new THREE.Mesh(geoSealedKnot, mat);
    earL.position.set(-0.045, 0.49, 0);
    earL.rotation.z = 0.42;
    bagGroup.add(earL);

    const earR = new THREE.Mesh(geoSealedKnot, mat);
    earR.position.set(0.045, 0.49, 0);
    earR.rotation.z = -0.42;
    bagGroup.add(earR);

    return bagGroup;
  }

  // === First-Person Gloved Cleaner Hand (軍手 + ゴムグリップ) ===
  const matGloveKnit = m(new THREE.MeshStandardMaterial({ color: 0xe7e5e0, roughness: 0.9 }));
  const matGloveRubber = m(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.48 }));
  const matSleeve = m(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85 }));

  function createGlovedHand(side: 'left' | 'right'): THREE.Group {
    const sign = side === 'left' ? -1 : 1;
    const hand = new THREE.Group();

    // Forearm work uniform sleeve
    const forearm = new THREE.Mesh(g(new THREE.CylinderGeometry(0.046, 0.054, 0.26, 12)), matSleeve);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.02, 0.18);
    hand.add(forearm);

    // Knit wrist cuff
    const cuff = new THREE.Mesh(g(new THREE.CylinderGeometry(0.044, 0.047, 0.06, 12)), matGloveKnit);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.015, 0.04);
    hand.add(cuff);

    // Palm (rubber-coated grip)
    const palm = new THREE.Mesh(g(new THREE.BoxGeometry(0.088, 0.036, 0.095)), matGloveRubber);
    palm.position.set(0, -0.01, -0.035);
    hand.add(palm);

    // Curled fingers
    const fingerGeo = g(new THREE.CylinderGeometry(0.01, 0.01, 0.065, 8));
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(fingerGeo, matGloveRubber);
      f.rotation.x = Math.PI / 2.6;
      f.position.set(-0.03 + i * 0.02, 0.008, -0.095);
      hand.add(f);
    }

    // Thumb
    const thumb = new THREE.Mesh(fingerGeo, matGloveRubber);
    thumb.rotation.set(Math.PI / 3, 0, sign * 0.65);
    thumb.position.set(-sign * 0.052, 0.008, -0.045);
    hand.add(thumb);

    return hand;
  }

  // === Shared Category Color-Sense Aura Ring Assets (1 Geometry + 10 Materials for 1,000+ items!) ===
  const geoSharedCategoryRing = g(new THREE.RingGeometry(0.76, 1.24, 20));
  const categoryRingMats = new Map<TrashCategory, THREE.MeshBasicMaterial>();
  (Object.keys(CATEGORY_META) as TrashCategory[]).forEach((cat) => {
    categoryRingMats.set(
      cat,
      m(
        new THREE.MeshBasicMaterial({
          color: CATEGORY_META[cat].colorNum,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
  });

  function getCategoryRingGeometry(): THREE.BufferGeometry {
    return geoSharedCategoryRing;
  }

  function getCategoryRingMaterial(category: TrashCategory): THREE.MeshBasicMaterial {
    return categoryRingMats.get(category)!;
  }

  function createCategoryRing(colorNum: number, radius: number): THREE.Mesh {
    const r = Math.max(radius * 1.15, 0.14);
    const ring = new THREE.Mesh(
      geoSharedCategoryRing,
      m(
        new THREE.MeshBasicMaterial({
          color: colorNum,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    ring.scale.setScalar(r);
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    return ring;
  }

  // === Gokijet Aerosol Spray Can (Outdoor Tool for Eliminating Cockroaches) ===
  const matGokijetBody = m(
    new THREE.MeshStandardMaterial({ map: textures.gokijet, roughness: 0.25, metalness: 0.65 }),
  );
  const matGokijetCap = m(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.08 }),
  );
  const matGokijetTrigger = m(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.05 }),
  );

  function createGokijetMesh(): GokijetRig {
    const group = new THREE.Group();
    // Main tall aerosol cylinder
    const body = new THREE.Mesh(g(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 18)), matGokijetBody);
    body.position.y = 0.12;
    group.add(body);
    // Metallic shoulder dome
    const dome = new THREE.Mesh(
      g(new THREE.SphereGeometry(0.038, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      matAlumRaw,
    );
    dome.position.y = 0.24;
    group.add(dome);
    // Iconic red trigger head housing
    const head = new THREE.Mesh(g(new THREE.BoxGeometry(0.052, 0.052, 0.095)), matGokijetCap);
    head.position.set(0, 0.295, -0.012);
    group.add(head);
    // Yellow squeeze trigger
    const trigger = new THREE.Mesh(g(new THREE.BoxGeometry(0.022, 0.044, 0.018)), matGokijetTrigger);
    trigger.position.set(0, 0.268, -0.045);
    trigger.rotation.x = 0.3;
    group.add(trigger);
    // Long precision spray straw nozzle pointing along -Z
    const nozzle = new THREE.Mesh(g(new THREE.CylinderGeometry(0.004, 0.005, 0.11, 8)), matAlumRaw);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0.302, -0.1);
    group.add(nozzle);

    const nozzleTip = new THREE.Object3D();
    nozzleTip.position.set(0, 0.302, -0.16);
    group.add(nozzleTip);

    enableShadows(group);
    return { group, nozzleTip };
  }

  // === Stylized Deformed 3D Cockroach (Glossy Chitin + Wiggling Antennae + Scuttling Legs) ===
  const matRoachShell = m(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b1c0e,
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
    }),
  );
  const matRoachHead = m(
    new THREE.MeshStandardMaterial({ color: 0x241008, roughness: 0.28, metalness: 0.1 }),
  );
  const matRoachEyeWhite = m(new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
  const matRoachPupil = m(new THREE.MeshBasicMaterial({ color: 0x09090b }));
  const matRoachLeg = m(new THREE.MeshStandardMaterial({ color: 0x1c0d06, roughness: 0.5 }));

  const geoRoachAbdomen = g(new THREE.SphereGeometry(1, 12, 10));
  const geoRoachLeg = g(new THREE.BoxGeometry(0.036, 0.006, 0.007));
  const geoRoachAntenna = g(new THREE.CylinderGeometry(0.002, 0.003, 0.085, 6));
  const geoRoachEye = g(new THREE.SphereGeometry(0.0085, 8, 8));
  const geoRoachPupil = g(new THREE.SphereGeometry(0.0042, 6, 6));

  const geoRoachHitProxy = g(new THREE.BoxGeometry(0.14, 0.07, 0.16));
  const matRoachHitProxy = m(new THREE.MeshBasicMaterial({ visible: false }));

  function createCockroachMesh(): CockroachRig {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    // Smaller, sneakier cockroach (~7.8cm long) while keeping stylized charm readable
    bodyGroup.scale.setScalar(0.56);
    bodyGroup.position.y = 0.013;
    group.add(bodyGroup);

    // Glossy flattened oval carapace
    const abdomen = new THREE.Mesh(geoRoachAbdomen, matRoachShell);
    abdomen.scale.set(0.042, 0.017, 0.068);
    abdomen.position.set(0, 0.002, 0.012);
    bodyGroup.add(abdomen);

    // Pronotum / cute rounded head hood (faces -Z)
    const head = new THREE.Mesh(geoRoachAbdomen, matRoachHead);
    head.scale.set(0.031, 0.015, 0.026);
    head.position.set(0, 0.0, -0.056);
    bodyGroup.add(head);

    // Stylized deformed googly eyes so it reads playful & clear in headlamp beam
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(geoRoachEye, matRoachEyeWhite);
      eye.position.set(side * 0.014, 0.009, -0.072);
      bodyGroup.add(eye);
      const pupil = new THREE.Mesh(geoRoachPupil, matRoachPupil);
      pupil.position.set(side * 0.015, 0.01, -0.079);
      bodyGroup.add(pupil);
    }

    // Two long sweeping animated antennae
    const antennaL = new THREE.Group();
    antennaL.position.set(-0.01, 0.008, -0.076);
    const antMeshL = new THREE.Mesh(geoRoachAntenna, matRoachLeg);
    antMeshL.rotation.set(Math.PI / 2.2, 0, 0.42);
    antMeshL.position.set(-0.018, 0.01, -0.038);
    antennaL.add(antMeshL);
    bodyGroup.add(antennaL);

    const antennaR = new THREE.Group();
    antennaR.position.set(0.01, 0.008, -0.076);
    const antMeshR = new THREE.Mesh(geoRoachAntenna, matRoachLeg);
    antMeshR.rotation.set(Math.PI / 2.2, 0, -0.42);
    antMeshR.position.set(0.018, 0.01, -0.038);
    antennaR.add(antMeshR);
    bodyGroup.add(antennaR);

    // 6 scuttling legs (3 left, 3 right)
    const legs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      for (const lz of [-0.032, 0.004, 0.04]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.032, -0.004, lz);
        const leg = new THREE.Mesh(geoRoachLeg, matRoachLeg);
        leg.position.set(side * 0.018, -0.006, 0);
        leg.rotation.z = -side * 0.42;
        pivot.add(leg);
        bodyGroup.add(pivot);
        legs.push(pivot);
      }
    }

    // Slightly forgiving invisible hit proxy so smaller roaches remain responsive to inspect/target
    const hitProxy = new THREE.Mesh(geoRoachHitProxy, matRoachHitProxy);
    hitProxy.position.y = 0.03;
    group.add(hitProxy);

    enableShadows(bodyGroup);
    return { group, bodyGroup, legs, antennaL, antennaR };
  }

  // === Stuffed Tied 45L Garbage Bag (パンパンのゴミ袋 — Hold-Click to Rip Open) ===
  const geoStuffedMain = g(new THREE.DodecahedronGeometry(0.28, 2));
  const geoStuffedLump = g(new THREE.DodecahedronGeometry(0.16, 1));
  const geoStuffedCollar = g(new THREE.CylinderGeometry(0.06, 0.1, 0.09, 10));
  const geoStuffedEar = g(new THREE.ConeGeometry(0.085, 0.17, 7));
  const matStuffedBag = m(
    new THREE.MeshStandardMaterial({
      map: textures.stuffedBagSkin,
      color: 0xd6decb,
      roughness: 0.42,
      metalness: 0.04,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const matStuffedBagAlt = m(
    new THREE.MeshStandardMaterial({
      map: textures.stuffedBagSkin,
      color: 0xbac7cf,
      roughness: 0.38,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const matStuffedBagTight = m(
    new THREE.MeshStandardMaterial({
      map: textures.stuffedBagSkin,
      color: 0x4b545e,
      roughness: 0.36,
      metalness: 0.08,
      transparent: true,
      opacity: 0.97,
    }),
  );
  const matStuffedTie = m(new THREE.MeshStandardMaterial({ color: 0x3f3a34, roughness: 0.88 }));
  const matStuffedTightRope = m(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72 }));

  const geoTightKnotBand = g(new THREE.TorusGeometry(0.072, 0.02, 7, 14));
  const geoTightBellyStrap = g(new THREE.TorusGeometry(0.31, 0.014, 6, 18));

  function createStuffedTrashBagMesh(
    variantSeed: number,
    tightness: 'loose' | 'tight' = 'loose',
  ): THREE.Group {
    const bag = new THREE.Group();
    const isTight = tightness === 'tight';
    const mat = isTight
      ? matStuffedBagTight
      : variantSeed % 2 === 0
        ? matStuffedBag
        : matStuffedBagAlt;

    const belly = new THREE.Mesh(geoStuffedMain, mat);
    belly.scale.set(isTight ? 1.24 : 1.14, isTight ? 0.98 : 0.9, isTight ? 1.16 : 1.06);
    belly.position.set(0, isTight ? 0.27 : 0.25, 0);
    belly.castShadow = true;
    belly.receiveShadow = true;
    bag.add(belly);

    // Protruding trash lumps pressing out from inside the overstuffed bag
    const lump1 = new THREE.Mesh(geoStuffedLump, mat);
    lump1.scale.set(isTight ? 1.2 : 1.08, 0.88, 0.98);
    lump1.position.set(0.16, 0.21, 0.13);
    lump1.rotation.set(0.3, variantSeed * 0.7, 0.2);
    bag.add(lump1);

    const lump2 = new THREE.Mesh(geoStuffedLump, mat);
    lump2.scale.set(0.98, 0.92, isTight ? 1.2 : 1.1);
    lump2.position.set(-0.15, 0.28, -0.1);
    lump2.rotation.set(-0.25, variantSeed * 1.1, -0.2);
    bag.add(lump2);

    // Pinched tied neck + twine band
    const collar = new THREE.Mesh(geoStuffedCollar, mat);
    collar.position.set(0, isTight ? 0.51 : 0.48, 0);
    bag.add(collar);

    const knotBand = new THREE.Mesh(
      isTight ? geoTightKnotBand : g(new THREE.TorusGeometry(0.065, 0.015, 6, 12)),
      isTight ? matStuffedTightRope : matStuffedTie,
    );
    knotBand.rotation.x = Math.PI / 2;
    knotBand.position.set(0, isTight ? 0.52 : 0.5, 0);
    bag.add(knotBand);

    if (isTight) {
      // Double-coiled heavy orange rope & crisscross strap around belly so players instantly spot tight bags
      const knotBand2 = new THREE.Mesh(geoTightKnotBand, matStuffedTightRope);
      knotBand2.rotation.set(Math.PI / 2 + 0.18, 0, 0.2);
      knotBand2.position.set(0, 0.55, 0);
      bag.add(knotBand2);

      const strapA = new THREE.Mesh(geoTightBellyStrap, matStuffedTightRope);
      strapA.position.set(0, 0.28, 0);
      strapA.rotation.y = 0.4;
      strapA.scale.set(1.06, 0.9, 1.0);
      bag.add(strapA);

      const strapB = new THREE.Mesh(geoTightBellyStrap, matStuffedTightRope);
      strapB.position.set(0, 0.28, 0);
      strapB.rotation.y = 0.4 + Math.PI / 2;
      strapB.scale.set(1.06, 0.9, 1.0);
      bag.add(strapB);
    }

    // Two floppy tied bunny-ear bag handles
    const earL = new THREE.Mesh(geoStuffedEar, mat);
    earL.position.set(-0.065, isTight ? 0.62 : 0.59, 0.01);
    earL.rotation.set(0.12, 0, 0.48);
    bag.add(earL);

    const earR = new THREE.Mesh(geoStuffedEar, mat);
    earR.position.set(0.065, isTight ? 0.62 : 0.59, -0.01);
    earR.rotation.set(-0.1, 0, -0.45);
    bag.add(earR);

    return bag;
  }

  // === Room-Owner's 5 Lost Valuables (Weathered / Dirty so they blend into trash!) ===
  const matDirtyLeather = m(new THREE.MeshStandardMaterial({ color: 0x3b2719, roughness: 0.78, metalness: 0.06 }));
  const matDirtyGold = m(new THREE.MeshStandardMaterial({ color: 0xb8923a, roughness: 0.38, metalness: 0.78 }));
  const matCardEdge = m(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35 }));
  const matPhotoFrameWood = m(new THREE.MeshStandardMaterial({ color: 0x6b4c32, roughness: 0.76 }));
  const matSepiaPhoto = m(new THREE.MeshStandardMaterial({ color: 0xd6c39c, roughness: 0.62 }));
  const matAlbumCloth = m(new THREE.MeshStandardMaterial({ color: 0x5c2c2c, roughness: 0.88 }));
  const matAlbumPages = m(new THREE.MeshStandardMaterial({ color: 0xd9cfa8, roughness: 0.9 }));
  const matKeyBrass = m(new THREE.MeshStandardMaterial({ color: 0xc2a24c, roughness: 0.3, metalness: 0.85 }));
  const matKeySilver = m(new THREE.MeshStandardMaterial({ color: 0xaab4be, roughness: 0.28, metalness: 0.88 }));
  const matKeyTagRed = m(new THREE.MeshStandardMaterial({ color: 0x992b2b, roughness: 0.65 }));
  const matPlushDirtyBrown = m(new THREE.MeshStandardMaterial({ color: 0x70563c, roughness: 0.96 }));
  const matPlushStain = m(new THREE.MeshStandardMaterial({ color: 0x4b3b2a, roughness: 0.98 }));
  const matPlushSnout = m(new THREE.MeshStandardMaterial({ color: 0xb39a78, roughness: 0.94 }));
  const matPlushEye = m(new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.25 }));
  const matPlushRibbon = m(new THREE.MeshStandardMaterial({ color: 0x9e3232, roughness: 0.82 }));

  function createValuableMesh(kind: ValuableKind): THREE.Group {
    const grp = new THREE.Group();

    if (kind === 'wallet') {
      // Scuffed dark brown bifold leather wallet with brass clasp & peeking card
      const base = new THREE.Mesh(g(new THREE.BoxGeometry(0.145, 0.032, 0.105)), matDirtyLeather);
      base.position.y = 0.016;
      grp.add(base);
      const foldFlap = new THREE.Mesh(g(new THREE.BoxGeometry(0.142, 0.014, 0.102)), matDirtyLeather);
      foldFlap.position.set(0, 0.036, -0.002);
      foldFlap.rotation.x = -0.06;
      grp.add(foldFlap);
      const clasp = new THREE.Mesh(g(new THREE.BoxGeometry(0.026, 0.018, 0.024)), matDirtyGold);
      clasp.position.set(0, 0.032, 0.052);
      grp.add(clasp);
      const card = new THREE.Mesh(g(new THREE.BoxGeometry(0.078, 0.004, 0.05)), matCardEdge);
      card.position.set(0.025, 0.026, -0.036);
      card.rotation.y = 0.15;
      grp.add(card);
    } else if (kind === 'photo') {
      // Dusty wooden photo frame with sepia snapshot & back prop leg
      const frame = new THREE.Mesh(g(new THREE.BoxGeometry(0.19, 0.24, 0.022)), matPhotoFrameWood);
      frame.position.set(0, 0.115, 0);
      frame.rotation.x = -0.22;
      grp.add(frame);
      const pic = new THREE.Mesh(g(new THREE.BoxGeometry(0.145, 0.19, 0.006)), matSepiaPhoto);
      pic.position.set(0, 0.115, 0.012);
      pic.rotation.x = -0.22;
      grp.add(pic);
      // Simple sepia silhouettes on the photo
      const silA = new THREE.Mesh(g(new THREE.CylinderGeometry(0.018, 0.026, 0.065, 8)), matPhotoFrameWood);
      silA.position.set(-0.024, 0.105, 0.017);
      silA.rotation.x = -0.22;
      grp.add(silA);
      const silB = new THREE.Mesh(g(new THREE.CylinderGeometry(0.016, 0.022, 0.058, 8)), matPhotoFrameWood);
      silB.position.set(0.024, 0.1, 0.017);
      silB.rotation.x = -0.22;
      grp.add(silB);
      const propLeg = new THREE.Mesh(g(new THREE.BoxGeometry(0.03, 0.15, 0.012)), matPhotoFrameWood);
      propLeg.position.set(0, 0.075, -0.052);
      propLeg.rotation.x = 0.45;
      grp.add(propLeg);
    } else if (kind === 'album') {
      // Thick cloth-bound dusty family photo album (looks deceptively like an old magazine/book!)
      const coverBot = new THREE.Mesh(g(new THREE.BoxGeometry(0.26, 0.012, 0.31)), matAlbumCloth);
      coverBot.position.y = 0.006;
      grp.add(coverBot);
      const pages = new THREE.Mesh(g(new THREE.BoxGeometry(0.245, 0.044, 0.292)), matAlbumPages);
      pages.position.set(0.005, 0.034, 0);
      grp.add(pages);
      const coverTop = new THREE.Mesh(g(new THREE.BoxGeometry(0.26, 0.012, 0.31)), matAlbumCloth);
      coverTop.position.y = 0.062;
      grp.add(coverTop);
      const spine = new THREE.Mesh(g(new THREE.BoxGeometry(0.024, 0.068, 0.31)), matAlbumCloth);
      spine.position.set(-0.124, 0.034, 0);
      grp.add(spine);
      // Tarnished gold spine trim stripes & cover emblem
      const band1 = new THREE.Mesh(g(new THREE.BoxGeometry(0.027, 0.07, 0.014)), matDirtyGold);
      band1.position.set(-0.124, 0.034, -0.085);
      grp.add(band1);
      const band2 = new THREE.Mesh(g(new THREE.BoxGeometry(0.027, 0.07, 0.014)), matDirtyGold);
      band2.position.set(-0.124, 0.034, 0.085);
      grp.add(band2);
      const plaque = new THREE.Mesh(g(new THREE.BoxGeometry(0.095, 0.004, 0.065)), matDirtyGold);
      plaque.position.set(0.015, 0.069, -0.03);
      grp.add(plaque);
    } else if (kind === 'keys') {
      // Keychain ring + 3 metal house/bike keys + worn red keychain tag
      const ring = new THREE.Mesh(g(new THREE.TorusGeometry(0.024, 0.004, 8, 16)), matKeySilver);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.012, 0);
      grp.add(ring);

      const keyAngles = [-0.45, 0.15, 0.85];
      keyAngles.forEach((ang, idx) => {
        const keyGrp = new THREE.Group();
        const mat = idx === 1 ? matKeySilver : matKeyBrass;
        const bow = new THREE.Mesh(g(new THREE.CylinderGeometry(0.016, 0.016, 0.005, 10)), mat);
        bow.position.set(0.032, 0.008, 0);
        keyGrp.add(bow);
        const blade = new THREE.Mesh(g(new THREE.BoxGeometry(0.056, 0.004, 0.012)), mat);
        blade.position.set(0.072, 0.008, 0);
        keyGrp.add(blade);
        keyGrp.rotation.y = ang;
        grp.add(keyGrp);
      });

      const fob = new THREE.Mesh(g(new THREE.BoxGeometry(0.068, 0.012, 0.034)), matKeyTagRed);
      fob.position.set(-0.052, 0.01, 0.018);
      fob.rotation.y = -0.35;
      grp.add(fob);
    } else {
      // Dirty, scuffed treasured teddy bear plushie (looks almost like cloth trash at a glance!)
      const torso = new THREE.Mesh(g(new THREE.SphereGeometry(0.088, 12, 10)), matPlushDirtyBrown);
      torso.scale.set(0.95, 1.15, 0.85);
      torso.position.set(0, 0.105, 0);
      grp.add(torso);

      const mudPatch = new THREE.Mesh(g(new THREE.SphereGeometry(0.055, 8, 8)), matPlushStain);
      mudPatch.scale.set(1.1, 0.8, 0.5);
      mudPatch.position.set(0.035, 0.09, 0.055);
      grp.add(mudPatch);

      const head = new THREE.Mesh(g(new THREE.SphereGeometry(0.074, 12, 10)), matPlushDirtyBrown);
      head.position.set(0, 0.228, 0.008);
      grp.add(head);

      const earL = new THREE.Mesh(g(new THREE.SphereGeometry(0.026, 8, 8)), matPlushDirtyBrown);
      earL.position.set(-0.056, 0.282, 0);
      grp.add(earL);
      const earR = new THREE.Mesh(g(new THREE.SphereGeometry(0.026, 8, 8)), matPlushStain);
      earR.position.set(0.056, 0.28, 0);
      grp.add(earR);

      const snout = new THREE.Mesh(g(new THREE.SphereGeometry(0.026, 8, 8)), matPlushSnout);
      snout.scale.set(1.1, 0.85, 0.9);
      snout.position.set(0, 0.214, 0.068);
      grp.add(snout);

      const eyeL = new THREE.Mesh(g(new THREE.SphereGeometry(0.009, 8, 8)), matPlushEye);
      eyeL.position.set(-0.024, 0.242, 0.066);
      grp.add(eyeL);
      const eyeR = new THREE.Mesh(g(new THREE.SphereGeometry(0.009, 8, 8)), matPlushEye);
      eyeR.position.set(0.026, 0.236, 0.066);
      grp.add(eyeR);

      const ribbon = new THREE.Mesh(g(new THREE.TorusGeometry(0.054, 0.012, 6, 12)), matPlushRibbon);
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.set(0, 0.168, 0.005);
      grp.add(ribbon);

      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(g(new THREE.CapsuleGeometry(0.024, 0.062, 4, 8)), matPlushDirtyBrown);
        arm.position.set(side * 0.088, 0.125, 0.02);
        arm.rotation.z = side * 0.65;
        grp.add(arm);

        const leg = new THREE.Mesh(g(new THREE.CapsuleGeometry(0.028, 0.056, 4, 8)), matPlushDirtyBrown);
        leg.position.set(side * 0.052, 0.036, 0.048);
        leg.rotation.x = Math.PI / 2.2;
        grp.add(leg);
      }
    }

    enableShadows(grp);
    return grp;
  }

  // === Exterior Cleaning Toolkit Caddy (清掃ツールキット) ===
  const matCaddyBody = m(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.44, metalness: 0.08 }));
  const matCaddyDark = m(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.16 }));
  const matCaddyChrome = m(new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.22, metalness: 0.88 }));
  const matCaddyPlaque = m(
    new THREE.MeshStandardMaterial({ map: textures.cleaningToolkitLabel, roughness: 0.36, metalness: 0.04 }),
  );
  const matToolNeutral = m(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.42, metalness: 0.06 }));
  const matToolSponge = m(new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.92, metalness: 0.0 }));
  const matToolAlkaline = m(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.06 }));
  const matToolCloth = m(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.9, metalness: 0.0 }));
  const matToolAcid = m(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.34, metalness: 0.08 }));
  const matToolBrushBristle = m(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.86, metalness: 0.0 }));
  const matToolChlorineBody = m(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.04 }));
  const matToolChlorineAccent = m(new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.38, metalness: 0.05 }));
  const matToolDangerYellow = m(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.08 }));
  const matToolRustBody = m(new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.34, metalness: 0.12 }));
  const matToolSteelBlade = m(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.94 }));
  const matToolRubberGrip = m(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.06 }));
  const matToolTriggerWhite = m(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.04 }));

  function createCleaningToolkitMesh(): THREE.Group {
    const caddy = new THREE.Group();

    // 4 rubber caster wheels at corners
    const wheelGeo = g(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12));
    for (const [wx, wz] of [
      [-0.22, -0.14],
      [0.22, -0.14],
      [-0.22, 0.14],
      [0.22, 0.14],
    ] as const) {
      const wheel = new THREE.Mesh(wheelGeo, matToolRubberGrip);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.028, wz);
      caddy.add(wheel);
    }

    // Main molded rolling tray base + rimmed walls
    const base = new THREE.Mesh(g(new THREE.BoxGeometry(0.56, 0.045, 0.38)), matCaddyDark);
    base.position.y = 0.072;
    caddy.add(base);

    const wallFront = new THREE.Mesh(g(new THREE.BoxGeometry(0.56, 0.22, 0.028)), matCaddyBody);
    wallFront.position.set(0, 0.195, 0.176);
    caddy.add(wallFront);
    const wallBack = new THREE.Mesh(g(new THREE.BoxGeometry(0.56, 0.22, 0.028)), matCaddyBody);
    wallBack.position.set(0, 0.195, -0.176);
    caddy.add(wallBack);
    const wallL = new THREE.Mesh(g(new THREE.BoxGeometry(0.028, 0.22, 0.38)), matCaddyBody);
    wallL.position.set(-0.266, 0.195, 0);
    caddy.add(wallL);
    const wallR = new THREE.Mesh(g(new THREE.BoxGeometry(0.028, 0.22, 0.38)), matCaddyBody);
    wallR.position.set(0.266, 0.195, 0);
    caddy.add(wallR);

    // Center divider & tall chrome carry handle arch
    const divider = new THREE.Mesh(g(new THREE.BoxGeometry(0.52, 0.17, 0.024)), matCaddyDark);
    divider.position.set(0, 0.18, 0);
    caddy.add(divider);

    const postGeo = g(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 10));
    const postL = new THREE.Mesh(postGeo, matCaddyChrome);
    postL.position.set(-0.24, 0.36, 0);
    caddy.add(postL);
    const postR = new THREE.Mesh(postGeo, matCaddyChrome);
    postR.position.set(0.24, 0.36, 0);
    caddy.add(postR);

    const handleBar = new THREE.Mesh(g(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 12)), matCaddyChrome);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0.53, 0);
    caddy.add(handleBar);

    const handleGrip = new THREE.Mesh(g(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 12)), matToolRubberGrip);
    handleGrip.rotation.z = Math.PI / 2;
    handleGrip.position.set(0, 0.53, 0);
    caddy.add(handleGrip);

    // Front readable sign plaque ("清掃ツールキット")
    const plaque = new THREE.Mesh(g(new THREE.PlaneGeometry(0.46, 0.17)), matCaddyPlaque);
    plaque.position.set(0, 0.195, 0.192);
    caddy.add(plaque);

    // 4 Color-coded chemical bottles standing neatly inside caddy
    const bottleGeo = g(new THREE.CylinderGeometry(0.036, 0.04, 0.2, 12));
    const neckGeo = g(new THREE.CylinderGeometry(0.014, 0.02, 0.045, 10));
    const headGeo = g(new THREE.BoxGeometry(0.032, 0.032, 0.068));
    const bottleSpecs: Array<[number, number, THREE.Material, THREE.Material]> = [
      [-0.17, 0.08, matToolAlkaline, matToolTriggerWhite],
      [-0.06, 0.08, matToolAcid, matToolTriggerWhite],
      [0.05, 0.08, matToolChlorineBody, matToolChlorineAccent],
      [0.16, 0.08, matToolRustBody, matToolTriggerWhite],
    ];
    for (const [bx, bz, bMat, hMat] of bottleSpecs) {
      const b = new THREE.Mesh(bottleGeo, bMat);
      b.position.set(bx, 0.195, bz);
      caddy.add(b);
      const nk = new THREE.Mesh(neckGeo, hMat);
      nk.position.set(bx, 0.315, bz);
      caddy.add(nk);
      const hd = new THREE.Mesh(headGeo, hMat);
      hd.position.set(bx, 0.345, bz + 0.012);
      caddy.add(hd);
    }

    // Upright neutral mop pole + green/yellow sponge head in back-left slot
    const mopPole = new THREE.Mesh(g(new THREE.CylinderGeometry(0.011, 0.011, 0.88, 10)), matCaddyChrome);
    mopPole.position.set(-0.16, 0.54, -0.085);
    mopPole.rotation.z = 0.08;
    caddy.add(mopPole);
    const mopHead = new THREE.Mesh(g(new THREE.BoxGeometry(0.18, 0.04, 0.085)), matToolNeutral);
    mopHead.position.set(-0.2, 0.96, -0.085);
    mopHead.rotation.z = 0.08;
    caddy.add(mopHead);
    const mopPad = new THREE.Mesh(g(new THREE.BoxGeometry(0.184, 0.028, 0.088)), matToolSponge);
    mopPad.position.set(-0.203, 0.992, -0.085);
    mopPad.rotation.z = 0.08;
    caddy.add(mopPad);

    // Folded microfiber cloth draped over right rim
    const cloth = new THREE.Mesh(g(new THREE.BoxGeometry(0.05, 0.16, 0.16)), matToolCloth);
    cloth.position.set(0.285, 0.25, -0.04);
    cloth.rotation.z = -0.1;
    caddy.add(cloth);

    // Steel scraper handle sticking up in back-right slot
    const scHandle = new THREE.Mesh(g(new THREE.BoxGeometry(0.032, 0.13, 0.02)), matToolRubberGrip);
    scHandle.position.set(0.14, 0.29, -0.09);
    scHandle.rotation.z = -0.14;
    caddy.add(scHandle);
    const scBlade = new THREE.Mesh(g(new THREE.BoxGeometry(0.078, 0.075, 0.005)), matToolSteelBlade);
    scBlade.position.set(0.155, 0.38, -0.09);
    scBlade.rotation.z = -0.14;
    caddy.add(scBlade);

    // Forgiving invisible hit proxy for easy raycast interaction
    const hitProxy = new THREE.Mesh(
      g(new THREE.BoxGeometry(0.72, 1.02, 0.54)),
      m(new THREE.MeshBasicMaterial({ visible: false })),
    );
    hitProxy.position.set(0, 0.5, 0);
    hitProxy.userData.isCleaningToolkit = true;
    caddy.add(hitProxy);

    enableShadows(caddy);
    caddy.traverse((obj) => {
      obj.userData.isCleaningToolkit = true;
    });
    return caddy;
  }

  // === 5 First-Person Handheld Cleaning Tools ===
  function createCleaningToolMesh(toolId: CleaningToolId): CleaningToolRig {
    const group = new THREE.Group();
    const tipAnchor = new THREE.Object3D();

    if (toolId === 'neutral_mop') {
      // Anodized handle pole pointing forward-down + green swivel head + dual sponge pad
      const pole = new THREE.Mesh(g(new THREE.CylinderGeometry(0.011, 0.012, 0.56, 10)), matCaddyChrome);
      pole.rotation.x = Math.PI / 2 - 0.22;
      pole.position.set(0, 0.04, -0.12);
      group.add(pole);

      const grip = new THREE.Mesh(g(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 10)), matToolNeutral);
      grip.rotation.x = Math.PI / 2 - 0.22;
      grip.position.set(0, -0.01, 0.11);
      group.add(grip);

      const joint = new THREE.Mesh(g(new THREE.BoxGeometry(0.04, 0.036, 0.045)), matCaddyDark);
      joint.position.set(0, 0.1, -0.37);
      group.add(joint);

      const plate = new THREE.Mesh(g(new THREE.BoxGeometry(0.22, 0.028, 0.095)), matToolNeutral);
      plate.position.set(0, 0.088, -0.4);
      plate.rotation.x = 0.22;
      group.add(plate);

      const sponge = new THREE.Mesh(g(new THREE.BoxGeometry(0.232, 0.032, 0.104)), matToolSponge);
      sponge.position.set(0, 0.064, -0.408);
      sponge.rotation.x = 0.22;
      group.add(sponge);

      tipAnchor.position.set(0, 0.06, -0.45);
      group.add(tipAnchor);
    } else if (toolId === 'alkaline_spray') {
      // Amber alkaline trigger spray bottle + folded yellow microfiber cloth
      const body = new THREE.Mesh(g(new THREE.CylinderGeometry(0.036, 0.044, 0.175, 16)), matToolAlkaline);
      body.position.set(0, 0.06, 0);
      group.add(body);

      const shoulder = new THREE.Mesh(g(new THREE.CylinderGeometry(0.016, 0.036, 0.045, 14)), matToolAlkaline);
      shoulder.position.set(0, 0.17, 0);
      group.add(shoulder);

      const collar = new THREE.Mesh(g(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 12)), matToolTriggerWhite);
      collar.position.set(0, 0.205, 0);
      group.add(collar);

      const head = new THREE.Mesh(g(new THREE.BoxGeometry(0.034, 0.038, 0.1)), matToolTriggerWhite);
      head.position.set(0, 0.23, -0.024);
      group.add(head);

      const nozzleTipMesh = new THREE.Mesh(g(new THREE.BoxGeometry(0.018, 0.018, 0.02)), matToolAlkaline);
      nozzleTipMesh.position.set(0, 0.232, -0.08);
      group.add(nozzleTipMesh);

      const trigger = new THREE.Mesh(g(new THREE.BoxGeometry(0.014, 0.052, 0.016)), matToolDangerYellow);
      trigger.position.set(0, 0.194, -0.048);
      trigger.rotation.x = 0.35;
      group.add(trigger);

      // Folded microfiber cloth held in left foreground side
      const cloth = new THREE.Mesh(g(new THREE.BoxGeometry(0.11, 0.032, 0.12)), matToolCloth);
      cloth.position.set(-0.14, 0.06, -0.06);
      cloth.rotation.set(0.32, 0.25, -0.18);
      group.add(cloth);

      tipAnchor.position.set(0, 0.232, -0.11);
      group.add(tipAnchor);
    } else if (toolId === 'acid_brush') {
      // Sky-blue angled-neck acid bottle + ergonomic cyan scrub brush
      const brushGrip = new THREE.Mesh(g(new THREE.BoxGeometry(0.042, 0.034, 0.18)), matToolAcid);
      brushGrip.position.set(0.015, 0.06, -0.03);
      brushGrip.rotation.x = 0.18;
      group.add(brushGrip);

      const brushHead = new THREE.Mesh(g(new THREE.BoxGeometry(0.072, 0.026, 0.11)), matToolAcid);
      brushHead.position.set(0.015, 0.092, -0.14);
      brushHead.rotation.x = 0.24;
      group.add(brushHead);

      const bristles = new THREE.Mesh(g(new THREE.BoxGeometry(0.068, 0.032, 0.104)), matToolBrushBristle);
      bristles.position.set(0.015, 0.066, -0.148);
      bristles.rotation.x = 0.24;
      group.add(bristles);

      // Companion compact acid squeeze bottle on the left
      const bottle = new THREE.Mesh(g(new THREE.CylinderGeometry(0.028, 0.034, 0.145, 14)), matToolAcid);
      bottle.position.set(-0.115, 0.06, -0.02);
      bottle.rotation.z = -0.22;
      group.add(bottle);

      const spout = new THREE.Mesh(g(new THREE.CylinderGeometry(0.008, 0.018, 0.055, 10)), matToolTriggerWhite);
      spout.position.set(-0.095, 0.152, -0.04);
      spout.rotation.set(-0.55, 0, -0.22);
      group.add(spout);

      tipAnchor.position.set(0.01, 0.08, -0.21);
      group.add(tipAnchor);
    } else if (toolId === 'chlorine_spray') {
      // White & lime-green bleach foam trigger bottle with unmistakable hazard yellow band
      const body = new THREE.Mesh(g(new THREE.BoxGeometry(0.072, 0.18, 0.054)), matToolChlorineBody);
      body.position.set(0, 0.065, 0);
      group.add(body);

      const labelBand = new THREE.Mesh(g(new THREE.BoxGeometry(0.075, 0.055, 0.057)), matToolChlorineAccent);
      labelBand.position.set(0, 0.075, 0);
      group.add(labelBand);

      const dangerBand = new THREE.Mesh(g(new THREE.BoxGeometry(0.076, 0.02, 0.058)), matToolDangerYellow);
      dangerBand.position.set(0, 0.125, 0);
      group.add(dangerBand);

      const collar = new THREE.Mesh(g(new THREE.CylinderGeometry(0.019, 0.021, 0.03, 12)), matToolChlorineAccent);
      collar.position.set(0, 0.172, 0);
      group.add(collar);

      const head = new THREE.Mesh(g(new THREE.BoxGeometry(0.038, 0.042, 0.105)), matToolChlorineAccent);
      head.position.set(0, 0.205, -0.026);
      group.add(head);

      // Wide foaming shutter muzzle
      const foamNozzle = new THREE.Mesh(g(new THREE.BoxGeometry(0.026, 0.026, 0.022)), matToolTriggerWhite);
      foamNozzle.position.set(0, 0.207, -0.086);
      group.add(foamNozzle);

      const trigger = new THREE.Mesh(g(new THREE.BoxGeometry(0.014, 0.054, 0.018)), matToolTriggerWhite);
      trigger.position.set(0, 0.168, -0.052);
      trigger.rotation.x = 0.35;
      group.add(trigger);

      tipAnchor.position.set(0, 0.207, -0.115);
      group.add(tipAnchor);
    } else {
      // rust_scraper: Steel putty scraper blade + purple rust-reaction chemical bottle
      const handle = new THREE.Mesh(g(new THREE.BoxGeometry(0.036, 0.028, 0.15)), matToolRubberGrip);
      handle.position.set(0.02, 0.06, 0.02);
      handle.rotation.x = 0.25;
      group.add(handle);

      const bolster = new THREE.Mesh(g(new THREE.BoxGeometry(0.042, 0.024, 0.03)), matToolRustBody);
      bolster.position.set(0.02, 0.082, -0.065);
      bolster.rotation.x = 0.25;
      group.add(bolster);

      // Wide metallic bevelled scraper blade
      const blade = new THREE.Mesh(g(new THREE.BoxGeometry(0.095, 0.006, 0.115)), matToolSteelBlade);
      blade.position.set(0.02, 0.102, -0.135);
      blade.rotation.x = 0.28;
      group.add(blade);

      // Companion purple rust-remover bottle on left
      const bottle = new THREE.Mesh(g(new THREE.CylinderGeometry(0.026, 0.032, 0.14, 14)), matToolRustBody);
      bottle.position.set(-0.11, 0.055, -0.02);
      bottle.rotation.z = -0.2;
      group.add(bottle);

      const noz = new THREE.Mesh(g(new THREE.BoxGeometry(0.026, 0.028, 0.065)), matToolTriggerWhite);
      noz.position.set(-0.095, 0.145, -0.045);
      noz.rotation.z = -0.2;
      group.add(noz);

      tipAnchor.position.set(0.02, 0.115, -0.195);
      group.add(tipAnchor);
    }

    enableShadows(group);
    return { group, tipAnchor };
  }

  return {
    createTrashMesh,
    getTrashPrototype,
    getCategoryRingGeometry,
    getCategoryRingMaterial,
    createSortingStation,
    createSealedBag,
    createGlovedHand,
    createCategoryRing,
    createGokijetMesh,
    createCockroachMesh,
    createStuffedTrashBagMesh,
    createValuableMesh,
    createCleaningToolkitMesh,
    createCleaningToolMesh,
    dispose: () => {
      disposableGeos.forEach((geo) => geo.dispose());
      disposableMats.forEach((mat) => mat.dispose());
    },
  };
}
