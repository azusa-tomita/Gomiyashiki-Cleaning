import * as THREE from 'three';
import { CATEGORY_META } from './stages';
import type { StainKind, TrashCategory, ValuableDefinition } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  woodFloor: THREE.CanvasTexture;
  genkanTile: THREE.CanvasTexture;
  corridorConcrete: THREE.CanvasTexture;
  wallpaper: THREE.CanvasTexture;
  exteriorWall: THREE.CanvasTexture;
  kitchenTile: THREE.CanvasTexture;
  rug: THREE.CanvasTexture;
  grimePatch: THREE.CanvasTexture;
  balconySky: THREE.CanvasTexture;
  doorPlate: THREE.CanvasTexture;
  cardboard: THREE.CanvasTexture;
  newspaper: THREE.CanvasTexture;
  mangaCover: THREE.CanvasTexture;
  cupNoodle: THREE.CanvasTexture;
  pizzaBox: THREE.CanvasTexture;
  sodaCanRed: THREE.CanvasTexture;
  sodaCanGreen: THREE.CanvasTexture;
  foodTin: THREE.CanvasTexture;
  sprayCan: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  porcelainPlate: THREE.CanvasTexture;
  petTeaLabel: THREE.CanvasTexture;
  petWaterLabel: THREE.CanvasTexture;
  snackBag: THREE.CanvasTexture;
  shampooLabel: THREE.CanvasTexture;
  denimCloth: THREE.CanvasTexture;
  gokijet: THREE.CanvasTexture;
  bathTile: THREE.CanvasTexture;
  fusumaPaper: THREE.CanvasTexture;
  keepsakeBoxLabel: THREE.CanvasTexture;
  stuffedBagSkin: THREE.CanvasTexture;
  cleaningToolkitLabel: THREE.CanvasTexture;
  sparkleBurst: THREE.CanvasTexture;
  stainTextures: Record<StainKind, THREE.CanvasTexture>;
  bagTextures: Record<TrashCategory, THREE.CanvasTexture>;
  dispose: () => void;
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const aniso = Math.min(Math.max(maxAnisotropy, 1), 8);
  const allTextures: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // 1. Heavily Grimy, Stained, Warped 1R Wood Flooring (ゴミ屋敷の汚れたフローリング)
  const woodFloor = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#73573b';
    ctx.fillRect(0, 0, 512, 512);
    const rows = 8;
    const rowH = 512 / rows;
    const tones = ['#7d5f40', '#694e33', '#846545', '#5d442c', '#74573a'];
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * 140 + ((r * 53) % 90);
      for (let seg = -1; seg < 3; seg++) {
        const x = seg * 256 + offset;
        ctx.fillStyle = tones[(r * 3 + seg + 10) % tones.length];
        ctx.fillRect(x, y, 256, rowH);
        ctx.strokeStyle = 'rgba(42, 26, 12, 0.28)';
        ctx.lineWidth = 1.2;
        for (let g = 0; g < 9; g++) {
          const gy = y + 4 + g * (rowH / 9);
          ctx.beginPath();
          ctx.moveTo(x, gy);
          ctx.bezierCurveTo(x + 85, gy + ((g % 3) - 1) * 2.5, x + 170, gy - ((g % 2) - 0.5) * 2, x + 256, gy);
          ctx.stroke();
        }
        // Heavy dark dirt packed into plank seams
        ctx.strokeStyle = 'rgba(22, 14, 7, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(x, y, 256, rowH);
      }
    }
    // Dried liquid spills (coffee, ramen broth, dark moldy patches)
    const spills = [
      [112, 136, 92, 'rgba(34, 24, 14, 0.56)'],
      [348, 224, 118, 'rgba(46, 33, 18, 0.48)'],
      [210, 396, 108, 'rgba(28, 22, 16, 0.58)'],
      [430, 74, 76, 'rgba(54, 42, 22, 0.45)'],
      [68, 412, 84, 'rgba(38, 30, 18, 0.5)'],
    ] as const;
    for (const [sx, sy, sr, col] of spills) {
      const g = ctx.createRadialGradient(sx, sy, sr * 0.12, sx, sy, sr);
      g.addColorStop(0, col);
      g.addColorStop(0.65, col.replace(/0\.\d+/, '0.26'));
      g.addColorStop(1, 'rgba(30,20,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
    // Scratches, dust specks & heel scuffs
    for (let i = 0; i < 950; i++) {
      const px = (i * 173 + 37) % 512;
      const py = (i * 257 + 19) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(18, 12, 8, 0.34)' : 'rgba(128, 114, 92, 0.22)';
      ctx.fillRect(px, py, (i % 5) + 2, (i % 3) + 1);
    }
    return reg(finalizeColorTexture(c, aniso, 3.2, 3.8));
  })();

  // 2. Muddy, Stained Genkan Ceramic Tile
  const genkanTile = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#323539';
    ctx.fillRect(0, 0, 256, 256);
    const n = 4;
    const s = 256 / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const v = 74 + ((x * 17 + y * 29) % 18);
        ctx.fillStyle = `rgb(${v + 4},${v + 1},${v - 4})`;
        ctx.fillRect(x * s + 2.5, y * s + 2.5, s - 5, s - 5);
      }
    }
    // Mud stains & dark grout grime
    for (let i = 0; i < 420; i++) {
      const px = (i * 97) % 256;
      const py = (i * 163) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(32, 24, 16, 0.36)' : 'rgba(92, 76, 54, 0.25)';
      ctx.fillRect(px, py, (i % 6) + 2, (i % 4) + 2);
    }
    return reg(finalizeColorTexture(c, aniso, 2.4, 1.8));
  })();

  // 3. Weathered Exterior Apartment Corridor Concrete Floor
  const corridorConcrete = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#7e8388';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 800; i++) {
      const px = (i * 89) % 256;
      const py = (i * 151) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(26,28,32,0.22)';
      ctx.fillRect(px, py, 3, 2);
    }
    ctx.strokeStyle = 'rgba(42, 46, 52, 0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    return reg(finalizeColorTexture(c, aniso, 6, 2.4));
  })();

  // 4. Heavily Yellowed, Water-Stained, Moldy Japanese Hoard-Room Wallpaper
  const wallpaper = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    // Nicotine-yellow top to damp brownish-gray moldy bottom
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#b5a27b');
    grad.addColorStop(0.5, '#9d8a64');
    grad.addColorStop(0.82, '#7c6949');
    grad.addColorStop(1, '#4c3f2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle aged woven vinyl texture
    ctx.fillStyle = 'rgba(52, 40, 22, 0.1)';
    for (let y = 0; y < 512; y += 6) ctx.fillRect(0, y, 512, 1);
    for (let x = 0; x < 512; x += 8) ctx.fillRect(x, 0, 1, 512);
    // Vertical brown water-leak streaks dripping down
    for (const [lx, lw, lh] of [
      [62, 14, 340],
      [194, 20, 410],
      [338, 12, 290],
      [442, 18, 380],
    ]) {
      const lg = ctx.createLinearGradient(0, 0, 0, lh);
      lg.addColorStop(0, 'rgba(66, 46, 22, 0.44)');
      lg.addColorStop(0.7, 'rgba(72, 52, 26, 0.22)');
      lg.addColorStop(1, 'rgba(72, 52, 26, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx, 0, lw, lh);
    }
    // Dark damp black-green mold blooms creeping along bottom & mid wall
    const molds = [
      [88, 468, 112],
      [256, 488, 134],
      [428, 456, 118],
      [158, 326, 78],
      [372, 272, 72],
    ] as const;
    for (const [mx, my, mr] of molds) {
      const mg = ctx.createRadialGradient(mx, my, mr * 0.08, mx, my, mr);
      mg.addColorStop(0, 'rgba(32, 34, 24, 0.68)');
      mg.addColorStop(0.55, 'rgba(48, 44, 30, 0.34)');
      mg.addColorStop(1, 'rgba(48, 44, 30, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, 512, 512);
    }
    // Peeling wallpaper vertical seam + mildew speckles
    ctx.fillStyle = 'rgba(28, 20, 12, 0.38)';
    ctx.fillRect(254, 0, 4, 512);
    for (let i = 0; i < 1100; i++) {
      const px = (i * 191 + 13) % 512;
      const py = (i * 283 + 41) % 512;
      const weight = py > 320 ? 0.44 : 0.2;
      ctx.fillStyle = `rgba(34, 30, 20, ${weight})`;
      ctx.fillRect(px, py, (i % 3) + 1, (i % 3) + 1);
    }
    return reg(finalizeColorTexture(c, aniso, 2.5, 1.5));
  })();

  // 5. Exterior Japanese Mansion Tile Wall
  const exteriorWall = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#aba69b';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 4;
    const rh = 256 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = (r + col) % 3 === 0 ? '#c2bdb3' : '#b7b2a6';
        ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    return reg(finalizeColorTexture(c, aniso, 5, 2));
  })();

  // 6. Grease-Splattered Kitchen Mosaic Tile
  const kitchenTile = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#5c5446';
    ctx.fillRect(0, 0, 256, 256);
    const s = 32;
    for (let r = 0; r < 8; r++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (r + col) % 3 === 0 ? '#cfc6ae' : '#dcd2b8';
        ctx.fillRect(col * s + 2, r * s + 2, s - 4, s - 4);
      }
    }
    // Brown oil & cooking soot stains
    const oil = ctx.createRadialGradient(128, 172, 14, 128, 172, 120);
    oil.addColorStop(0, 'rgba(92, 58, 16, 0.58)');
    oil.addColorStop(0.65, 'rgba(110, 74, 24, 0.28)');
    oil.addColorStop(1, 'rgba(110, 74, 24, 0)');
    ctx.fillStyle = oil;
    ctx.fillRect(0, 0, 256, 256);
    return reg(finalizeColorTexture(c, aniso, 2.5, 1.2));
  })();

  // 7. Heavily Soiled Matted Area Rug
  const rug = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#626658';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(20,18,12,0.22)';
    ctx.lineWidth = 2;
    for (let y = 4; y < 256; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    const stain = ctx.createRadialGradient(142, 118, 12, 142, 118, 92);
    stain.addColorStop(0, 'rgba(38, 26, 14, 0.65)');
    stain.addColorStop(1, 'rgba(38, 26, 14, 0)');
    ctx.fillStyle = stain;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#3f4238';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    return reg(finalizeColorTexture(c, aniso));
  })();

  // 8. Heavy Dark Sticky Floor/Wall Grime Decal
  const grimePatch = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
    g.addColorStop(0, 'rgba(28, 20, 11, 0.88)');
    g.addColorStop(0.5, 'rgba(46, 35, 20, 0.62)');
    g.addColorStop(1, 'rgba(58, 46, 28, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const rad = 18 + ((i * 37) % 86);
      ctx.fillStyle = 'rgba(20, 14, 8, 0.42)';
      ctx.fillRect(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, 4, 4);
    }
    return reg(finalizeColorTexture(c, aniso));
  })();

  // 9. Sunny sky backdrop
  const balconySky = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#5aa9f2');
    g.addColorStop(0.58, '#b4dcfa');
    g.addColorStop(0.84, '#fde8c8');
    g.addColorStop(1, '#e8d7c0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    for (const [cx, cy, rx, ry] of [
      [110, 62, 58, 18],
      [152, 56, 40, 15],
      [355, 48, 66, 17],
      [412, 55, 44, 14],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const bldgs = [
      [0, 155, 68, 101, '#9ca8b8'],
      [74, 132, 82, 124, '#8d9bae'],
      [162, 168, 60, 88, '#a7b2bf'],
      [228, 140, 94, 116, '#93a0b2'],
      [328, 158, 72, 98, '#a0acb9'],
      [406, 124, 106, 132, '#8b98aa'],
    ] as const;
    for (const [bx, by, bw, bh, col] of bldgs) {
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(255, 250, 235, 0.45)';
      for (let wy = by + 12; wy < 245; wy += 16) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 14) {
          ctx.fillRect(wx, wy, 7, 9);
        }
      }
    }
    return reg(finalizeColorTexture(c, aniso));
  })();

  // 10. Apartment Room Number Plate (203号室)
  const doorPlate = (() => {
    const [c, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('203', 128, 74);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('清掃対象 1R', 128, 104);
    ctx.textAlign = 'left';
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === High-Detail 512px Item Textures (Close-Up Crispness) ===
  const cardboard = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#bc905e';
    ctx.fillRect(0, 0, 512, 512);
    // Fine kraft paper fiber & corrugated flutes
    for (let y = 0; y < 512; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(92, 60, 26, 0.09)' : 'rgba(255, 240, 215, 0.05)';
      ctx.fillRect(0, y, 512, 3);
    }
    for (let i = 0; i < 600; i++) {
      const fx = (i * 137) % 512;
      const fy = (i * 223) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(84, 54, 22, 0.14)' : 'rgba(240, 214, 175, 0.12)';
      ctx.fillRect(fx, fy, 4, 2);
    }
    // Center translucent craft packing tape seam
    ctx.fillStyle = 'rgba(226, 202, 148, 0.78)';
    ctx.fillRect(0, 226, 512, 60);
    ctx.strokeStyle = 'rgba(130, 96, 46, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 226, 512, 60);
    // Crisp shipping label + barcode
    ctx.fillStyle = '#faf8f2';
    ctx.fillRect(36, 40, 198, 136);
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 40, 198, 136);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('宅配便 · 203号室', 50, 68);
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(50, 82, 168, 4);
    ctx.fillRect(50, 94, 128, 4);
    ctx.fillStyle = '#111827';
    for (let x = 52; x < 216; x += 6) {
      ctx.fillRect(x, 114, (x % 5 === 0 ? 4 : 2), 46);
    }
    // Fragile & cardboard recycle mark
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(310, 44, 158, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px sans-serif';
    ctx.fillText('取扱注意', 336, 79);
    ctx.strokeStyle = '#4b341c';
    ctx.lineWidth = 4;
    ctx.strokeRect(360, 356, 108, 108);
    ctx.fillStyle = '#4b341c';
    ctx.font = '900 26px sans-serif';
    ctx.fillText('段ボール', 364, 418);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const newspaper = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#e8e2d3';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle newsprint grain & fold shadow
    ctx.fillStyle = 'rgba(105, 92, 72, 0.08)';
    ctx.fillRect(252, 0, 10, 512);
    ctx.fillRect(0, 250, 512, 8);
    // Masthead
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(28, 26, 456, 54);
    ctx.fillStyle = '#f8f5ec';
    ctx.font = '900 32px sans-serif';
    ctx.fillText('東京日日新聞 · 朝刊', 94, 65);
    // Multi-column crisp typography lines
    ctx.fillStyle = '#374151';
    for (let row = 104; row < 480; row += 14) {
      ctx.fillRect(32, row, 210, 5);
      if (row > 260) ctx.fillRect(274, row, 206, 5);
    }
    // Halftone news photo box
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(274, 102, 206, 138);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(292, 120, 74, 96);
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(378, 136, 86, 84);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const mangaCover = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 512, 512);
    // Diagonal comic halftone burst
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(0, 140);
    ctx.lineTo(512, 80);
    ctx.lineTo(512, 260);
    ctx.lineTo(0, 340);
    ctx.closePath();
    ctx.fill();
    // Top red banner
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 512, 124);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px sans-serif';
    ctx.fillText('週刊マンガ', 92, 84);
    // Action graphic emblem
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(260, 316, 126, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('特大号', 194, 332);
    ctx.fillStyle = '#111827';
    ctx.fillRect(28, 434, 136, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('定価 340円', 38, 468);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const cupNoodle = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#d92626';
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillRect(0, 214, 512, 42);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 46, 512, 10);
    ctx.fillRect(0, 198, 512, 10);
    // Crisp repeating pattern around cylinder
    for (const ox of [32, 286]) {
      ctx.fillStyle = '#c81e1e';
      ctx.font = '900 42px sans-serif';
      ctx.fillText('カップ麺', ox, 128);
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('しょうゆ味 · 3分', ox + 10, 168);
    }
    return reg(finalizeColorTexture(c, aniso));
  })();

  const pizzaBox = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#e7dac2';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle grease stain in center
    const grease = ctx.createRadialGradient(256, 256, 20, 256, 256, 175);
    grease.addColorStop(0, 'rgba(146, 102, 45, 0.28)');
    grease.addColorStop(1, 'rgba(146, 102, 45, 0)');
    ctx.fillStyle = grease;
    ctx.fillRect(0, 0, 512, 512);
    // Italian red & green border
    ctx.strokeStyle = '#c82820';
    ctx.lineWidth = 14;
    ctx.strokeRect(28, 28, 456, 456);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 48, 416, 416);
    ctx.fillStyle = '#c82820';
    ctx.beginPath();
    ctx.arc(256, 248, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 56px sans-serif';
    ctx.fillText('PIZZA', 172, 266);
    ctx.fillStyle = '#7f1d1d';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('DELIVERY · L SIZE', 148, 424);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const makeCanTex = (bg: string, stripe: string, title: string, mark: string) => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = stripe;
    ctx.beginPath();
    ctx.moveTo(0, 86);
    ctx.lineTo(512, 36);
    ctx.lineTo(512, 134);
    ctx.lineTo(0, 184);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 0, 512, 20);
    ctx.fillRect(0, 236, 512, 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.fillText(title, 36, 146);
    ctx.fillText(title, 290, 114);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(mark, 44, 212);
    ctx.fillText(mark, 300, 212);
    return reg(finalizeColorTexture(c, aniso));
  };
  const sodaCanRed = makeCanTex('#c81e2b', '#f59e0b', 'SODA', 'アルミ缶 350ml');
  const sodaCanGreen = makeCanTex('#0f766e', '#a3e635', 'DRY', 'アルミ缶 350ml');
  const foodTin = makeCanTex('#e2e8f0', '#2563eb', 'TUNA', 'スチール缶');

  const sprayCan = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#d4d8df';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 74, 512, 142);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 356, 512, 92);
    ctx.fillStyle = '#111827';
    ctx.font = '900 46px sans-serif';
    ctx.fillText('SPRAY', 44, 166);
    ctx.fillText('SPRAY', 298, 166);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px sans-serif';
    ctx.fillText('火気厳禁', 54, 414);
    ctx.fillText('火気厳禁', 308, 414);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const clockFace = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.stroke();
    // Hour ticks
    ctx.fillStyle = '#111827';
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      ctx.fillRect(124 + Math.cos(a) * 94, 124 + Math.sin(a) * 94, 8, 8);
    }
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128, 56);
    ctx.moveTo(128, 128);
    ctx.lineTo(182, 158);
    ctx.stroke();
    return reg(finalizeColorTexture(c, aniso));
  })();

  const porcelainPlate = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#f5f7fa';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#1e40af';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(256, 256, 218, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 256, 192, 0, Math.PI * 2);
    ctx.stroke();
    // Distinct ceramic hairline crack
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(318, 178);
    ctx.lineTo(382, 98);
    ctx.stroke();
    return reg(finalizeColorTexture(c, aniso));
  })();

  const petTeaLabel = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 26, 512, 22);
    ctx.fillRect(0, 208, 512, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px sans-serif';
    ctx.fillText('緑茶', 64, 150);
    ctx.fillText('緑茶', 320, 150);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('PET 500ml', 62, 190);
    ctx.fillText('PET 500ml', 318, 190);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const petWaterLabel = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 44, 512, 74);
    ctx.fillStyle = '#0369a1';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('天然水 2L', 36, 98);
    ctx.fillText('天然水 2L', 290, 98);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('PET BOTTLE', 54, 184);
    ctx.fillText('PET BOTTLE', 308, 184);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const snackBag = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 512, 104);
    ctx.fillRect(0, 408, 512, 104);
    // Foil crinkle highlights
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 6;
    for (let x = 40; x < 512; x += 88) {
      ctx.beginPath();
      ctx.moveTo(x, 104);
      ctx.lineTo(x + 28, 408);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px sans-serif';
    ctx.fillText('ポテチ', 142, 270);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('うすしお味 · プラ', 112, 344);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const shampooLabel = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#fdf2f8';
    ctx.fillRect(48, 86, 416, 316);
    ctx.fillStyle = '#be185d';
    ctx.font = '900 48px sans-serif';
    ctx.fillText('SHAMPOO', 124, 236);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('プラ容器 450ml', 126, 316);
    return reg(finalizeColorTexture(c, aniso));
  })();

  const denimCloth = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#334e73';
    ctx.fillRect(0, 0, 512, 512);
    // Diagonal denim twill weave
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 3;
    for (let i = -512; i < 1024; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 512, 512);
      ctx.stroke();
    }
    // Pocket & orange top-stitching
    ctx.strokeStyle = '#d97706';
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, 428, 428);
    ctx.setLineDash([]);
    return reg(finalizeColorTexture(c, aniso));
  })();

  // Iconic Red & Black Japanese Insect Spray Can (ゴキジェット PRO)
  const gokijet = (() => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 512, 512);
    // Dramatic black & yellow diagonal hazard bands
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillRect(0, 388, 512, 124);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 106, 512, 24);
    ctx.fillRect(0, 372, 512, 22);
    for (const ox of [24, 276]) {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 32px sans-serif';
      ctx.fillText('ゴキジェット', ox, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px sans-serif';
      ctx.fillText('PRO', ox + 46, 238);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('秒殺ノックダウン', ox + 8, 306);
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('右クリック噴射', ox + 26, 456);
    }
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === Municipal Sorting Bag & Bin Sign Textures for all 10 Categories ===
  const bagTextures = {} as Record<TrashCategory, THREE.CanvasTexture>;
  for (const cat of Object.keys(CATEGORY_META) as TrashCategory[]) {
    const meta = CATEGORY_META[cat];
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = meta.colorHex;
    ctx.fillRect(0, 0, 256, 256);
    // Translucent plastic crinkle lines
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 4;
    for (let x = 22; x < 256; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + 12, 128, x - 6, 256);
      ctx.stroke();
    }
    // Crisp white municipal sorting placard
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillRect(16, 54, 224, 146);
    ctx.fillStyle = meta.colorHex;
    ctx.fillRect(16, 54, 224, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('指定ごみ分別 45L', 128, 72);

    ctx.fillStyle = '#111827';
    const fontSize = meta.shortJa.length >= 4 ? 36 : 46;
    ctx.font = `900 ${fontSize}px sans-serif`;
    ctx.fillText(meta.shortJa, 128, 134);

    ctx.fillStyle = meta.colorHex;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(meta.nameJa, 128, 168);

    ctx.fillStyle = '#4b5563';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(meta.descJa.slice(0, 16), 128, 190);
    ctx.textAlign = 'left';

    bagTextures[cat] = reg(finalizeColorTexture(c, aniso));
  }

  // === Wet-room Bath/Toilet Tile (Grimy pale cyan-gray Japanese bath tiles) ===
  const bathTile = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#aebec2';
    ctx.fillRect(0, 0, 256, 256);
    const step = 32;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        const shade = ((x * 7 + y * 13) % 15) - 7;
        ctx.fillStyle = `rgb(${168 + shade}, ${184 + shade}, ${188 + shade})`;
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = 'rgba(42, 46, 44, 0.58)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    // Soap scum & moldy grout patches near bottom
    const g = ctx.createLinearGradient(0, 170, 0, 256);
    g.addColorStop(0, 'rgba(38, 34, 24, 0)');
    g.addColorStop(1, 'rgba(38, 34, 24, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 170, 256, 86);
    return reg(finalizeColorTexture(c, aniso, 3, 3));
  })();

  // === Aged Japanese Fusuma Sliding Closet Door Texture (押し入れふすま) ===
  const fusumaPaper = (() => {
    const [c, ctx] = makeCanvas(256, 512);
    ctx.fillStyle = '#d4c8aa';
    ctx.fillRect(0, 0, 256, 512);
    // Subtle woven paper grain
    ctx.strokeStyle = 'rgba(130, 114, 84, 0.16)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    // Classic muted gold cloud/wave motif near lower half
    ctx.fillStyle = 'rgba(176, 152, 102, 0.22)';
    ctx.beginPath();
    ctx.ellipse(90, 360, 110, 42, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(180, 410, 95, 36, 0.08, 0, Math.PI * 2);
    ctx.fill();
    // Yellowed grime & water stains
    const stain = ctx.createRadialGradient(140, 460, 10, 140, 460, 110);
    stain.addColorStop(0, 'rgba(92, 68, 36, 0.48)');
    stain.addColorStop(1, 'rgba(92, 68, 36, 0)');
    ctx.fillStyle = stain;
    ctx.fillRect(0, 320, 256, 192);
    // Dark wood border frame
    ctx.strokeStyle = '#3b2b1a';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 498);
    // Recessed circular finger pull (引手)
    ctx.fillStyle = '#2e241b';
    ctx.beginPath();
    ctx.arc(44, 265, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a8458';
    ctx.lineWidth = 3;
    ctx.stroke();
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === Outdoor Keepsake Retrieval Box Plaque (拾い物回収BOX) ===
  const keepsakeBoxLabel = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 0, 512, 64);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 246);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('部屋主の大切な品', 256, 44);

    ctx.fillStyle = '#1c1917';
    ctx.font = '900 54px sans-serif';
    ctx.fillText('拾い物回収BOX', 256, 146);

    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('探し物は絶対に捨てずここへ！', 256, 210);
    ctx.textAlign = 'left';
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === Stuffed Tied Garbage Bag Skin (パンパンの半透明ごみ袋) ===
  const stuffedBagSkin = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#cfd6c7';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle dark silhouettes of mixed trash pressing against the inside of the bag
    const blobs: Array<[number, number, number, string]> = [
      [68, 92, 46, 'rgba(65, 78, 58, 0.34)'],
      [182, 118, 52, 'rgba(138, 72, 42, 0.28)'],
      [118, 178, 56, 'rgba(42, 64, 92, 0.32)'],
      [196, 198, 42, 'rgba(128, 96, 44, 0.3)'],
      [58, 192, 44, 'rgba(72, 54, 48, 0.35)'],
    ];
    for (const [bx, by, br, col] of blobs) {
      const g = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    // Stretched polyethylene wrinkle streaks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const sx = (i * 23) % 256;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.quadraticCurveTo(sx + ((i % 3) - 1) * 18, 128, sx - 8, 256);
      ctx.stroke();
    }
    // Grime splatters on outside
    ctx.fillStyle = 'rgba(56, 44, 24, 0.28)';
    for (let i = 0; i < 45; i++) {
      ctx.beginPath();
      ctx.arc((i * 71 + 19) % 256, (i * 113 + 31) % 256, 2 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === Cleaning Toolkit Label Plaque (室内清掃ツールキット) ===
  const cleaningToolkitLabel = (() => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 512, 66);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 246);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('プロ仕様 5種洗剤セット', 256, 45);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 50px sans-serif';
    ctx.fillText('清掃ツールキット', 256, 146);

    // 5 color-coded chemical squares
    const cols = ['#22C55E', '#F59E0B', '#0EA5E9', '#A3E635', '#A855F7'];
    cols.forEach((hex, idx) => {
      ctx.fillStyle = hex;
      ctx.fillRect(104 + idx * 66, 178, 42, 42);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 24px sans-serif';
      ctx.fillText(String(idx + 1), 125 + idx * 66, 208);
    });
    ctx.textAlign = 'left';
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === Clean Completion Sparkle Flash Texture ===
  const sparkleBurst = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);
    const halo = ctx.createRadialGradient(128, 128, 6, 128, 128, 122);
    halo.addColorStop(0, 'rgba(255, 255, 255, 1)');
    halo.addColorStop(0.28, 'rgba(254, 249, 195, 0.92)');
    halo.addColorStop(0.62, 'rgba(125, 211, 252, 0.42)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 256, 256);

    // Crisp 4-point star flare
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    for (const rot of [0, Math.PI / 4]) {
      ctx.save();
      ctx.translate(128, 128);
      ctx.rotate(rot);
      const len = rot === 0 ? 116 : 64;
      const wid = rot === 0 ? 15 : 8;
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.quadraticCurveTo(wid, -wid, len, 0);
      ctx.quadraticCurveTo(wid, wid, 0, len);
      ctx.quadraticCurveTo(-wid, wid, -len, 0);
      ctx.quadraticCurveTo(-wid, -wid, 0, -len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    return reg(finalizeColorTexture(c, aniso));
  })();

  // === 8 Visually Distinct Procedural Stain Textures (Real Cleaning Chemistry!) ===
  const makeStainTexture = (kind: StainKind): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);

    if (kind === 'dust_spill') {
      // Dusty gray-brown lint cloud + dried brown coffee/beverage ring
      const base = ctx.createRadialGradient(128, 128, 14, 128, 128, 114);
      base.addColorStop(0, 'rgba(92, 76, 56, 0.78)');
      base.addColorStop(0.55, 'rgba(116, 102, 82, 0.56)');
      base.addColorStop(1, 'rgba(116, 102, 82, 0)');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 256, 256);

      // Dried drink spill ring
      ctx.strokeStyle = 'rgba(66, 42, 18, 0.72)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(134, 124, 58, 48, 0.25, 0, Math.PI * 2);
      ctx.stroke();

      // Dust bunnies & lint specks
      for (let i = 0; i < 140; i++) {
        const a = (i * 2.3999) % (Math.PI * 2);
        const r = 10 + ((i * 29) % 92);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(182, 174, 160, 0.65)' : 'rgba(62, 52, 40, 0.55)';
        ctx.beginPath();
        ctx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'pink_mold') {
      // Slimy glistening pink/salmon yeast biofilm (赤カビ)
      const blobs: Array<[number, number, number, number]> = [
        [128, 128, 86, 0.82],
        [82, 108, 52, 0.74],
        [174, 142, 56, 0.76],
        [114, 172, 44, 0.68],
        [156, 86, 42, 0.66],
      ];
      for (const [bx, by, br, op] of blobs) {
        const g = ctx.createRadialGradient(bx, by, br * 0.12, bx, by, br);
        g.addColorStop(0, `rgba(232, 93, 134, ${op})`);
        g.addColorStop(0.6, `rgba(244, 138, 168, ${op * 0.65})`);
        g.addColorStop(1, 'rgba(244, 138, 168, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
      }
      // Wet slime edge highlights
      for (let i = 0; i < 65; i++) {
        const a = (i * 2.399) % (Math.PI * 2);
        const r = 16 + ((i * 23) % 78);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 234, 0.52)' : 'rgba(190, 42, 86, 0.58)';
        ctx.beginPath();
        ctx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5, 3, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'oil_grease') {
      // Sticky amber-brown oxidized cooking grease splatters (油汚れ)
      const core = ctx.createRadialGradient(128, 128, 12, 128, 128, 106);
      core.addColorStop(0, 'rgba(116, 62, 12, 0.92)');
      core.addColorStop(0.52, 'rgba(154, 88, 18, 0.74)');
      core.addColorStop(0.84, 'rgba(180, 114, 26, 0.34)');
      core.addColorStop(1, 'rgba(180, 114, 26, 0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, 256, 256);
      // Thick amber grease droplets & glossy specular streaks
      for (let i = 0; i < 42; i++) {
        const a = (i * 1.97) % (Math.PI * 2);
        const r = 24 + ((i * 31) % 82);
        const dx = 128 + Math.cos(a) * r;
        const dy = 128 + Math.sin(a) * r;
        const rad = 5 + (i % 10);
        ctx.fillStyle = 'rgba(132, 68, 10, 0.78)';
        ctx.beginPath();
        ctx.arc(dx, dy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(253, 224, 150, 0.48)';
        ctx.beginPath();
        ctx.arc(dx - rad * 0.28, dy - rad * 0.28, rad * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'nicotine_tar') {
      // Yellow-ochre smoky tobacco tar clouds & vertical sticky drips (ヤニ・皮脂)
      const cloud = ctx.createRadialGradient(128, 116, 14, 128, 128, 116);
      cloud.addColorStop(0, 'rgba(161, 104, 22, 0.88)');
      cloud.addColorStop(0.55, 'rgba(196, 142, 42, 0.62)');
      cloud.addColorStop(1, 'rgba(196, 142, 42, 0)');
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, 256, 256);
      // Characteristic downward tar streaks
      const drips: Array<[number, number, number, number]> = [
        [72, 64, 12, 136],
        [104, 48, 16, 164],
        [142, 54, 14, 152],
        [176, 76, 11, 124],
      ];
      for (const [x, y, w, h] of drips) {
        const dg = ctx.createLinearGradient(0, y, 0, y + h);
        dg.addColorStop(0, 'rgba(128, 76, 12, 0.72)');
        dg.addColorStop(0.75, 'rgba(154, 98, 22, 0.45)');
        dg.addColorStop(1, 'rgba(154, 98, 22, 0)');
        ctx.fillStyle = dg;
        ctx.fillRect(x, y, w, h);
      }
    } else if (kind === 'water_scale') {
      // Frosted chalky white calcium scale rings & soap scum crust (水垢・石鹸カス)
      const haze = ctx.createRadialGradient(128, 128, 10, 128, 128, 112);
      haze.addColorStop(0, 'rgba(232, 240, 246, 0.86)');
      haze.addColorStop(0.6, 'rgba(210, 224, 234, 0.56)');
      haze.addColorStop(1, 'rgba(210, 224, 234, 0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, 256, 256);
      // Mineral scale fish-scale rings (ウロコ汚れ)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 28; i++) {
        const a = (i * 2.399) % (Math.PI * 2);
        const r = 12 + ((i * 19) % 78);
        const cx = 128 + Math.cos(a) * r;
        const cy = 128 + Math.sin(a) * r;
        ctx.beginPath();
        ctx.arc(cx, cy, 8 + (i % 9), 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === 'urine_stone') {
      // Crusty ochre-yellow calcified toilet scale (尿石汚れ)
      const base = ctx.createRadialGradient(128, 128, 14, 128, 128, 108);
      base.addColorStop(0, 'rgba(186, 134, 14, 0.92)');
      base.addColorStop(0.5, 'rgba(214, 168, 34, 0.72)');
      base.addColorStop(0.85, 'rgba(226, 192, 68, 0.34)');
      base.addColorStop(1, 'rgba(226, 192, 68, 0)');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 256, 256);
      // Hard calcified ridge crust speckles
      for (let i = 0; i < 120; i++) {
        const a = (i * 2.399) % (Math.PI * 2);
        const r = 10 + ((i * 27) % 86);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(146, 94, 8, 0.76)' : 'rgba(246, 224, 118, 0.65)';
        ctx.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4 + (i % 4), 3 + (i % 3));
      }
    } else if (kind === 'black_mold') {
      // Deep root-spreading black mold colonies & spore dots (黒カビ)
      const colonies: Array<[number, number, number]> = [
        [128, 128, 76],
        [82, 144, 52],
        [168, 108, 54],
        [114, 82, 44],
        [158, 168, 46],
      ];
      for (const [mx, my, mr] of colonies) {
        const mg = ctx.createRadialGradient(mx, my, mr * 0.08, mx, my, mr);
        mg.addColorStop(0, 'rgba(12, 15, 11, 0.96)');
        mg.addColorStop(0.5, 'rgba(24, 30, 20, 0.78)');
        mg.addColorStop(1, 'rgba(30, 36, 24, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(0, 0, 256, 256);
      }
      // Spreading fuzzy spore speckles around edges
      for (let i = 0; i < 180; i++) {
        const a = (i * 2.399) % (Math.PI * 2);
        const r = 12 + ((i * 37) % 102);
        ctx.fillStyle = i % 4 === 0 ? 'rgba(42, 54, 34, 0.72)' : 'rgba(10, 12, 10, 0.88)';
        ctx.beginPath();
        ctx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.5 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 'rust': flaky reddish-orange iron oxide + transfer rings (赤サビ・もらいサビ)
      const rCore = ctx.createRadialGradient(128, 128, 14, 128, 128, 108);
      rCore.addColorStop(0, 'rgba(154, 48, 14, 0.9)');
      rCore.addColorStop(0.55, 'rgba(196, 76, 24, 0.72)');
      rCore.addColorStop(1, 'rgba(196, 76, 24, 0)');
      ctx.fillStyle = rCore;
      ctx.fillRect(0, 0, 256, 256);
      // Iconic metal can bottom transfer rust rings (もらいサビ)
      ctx.strokeStyle = 'rgba(138, 38, 10, 0.88)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(112, 126, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(182, 62, 16, 0.78)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(158, 138, 36, 0, Math.PI * 2);
      ctx.stroke();
      // Flaky corroded orange/brown specks
      for (let i = 0; i < 130; i++) {
        const a = (i * 2.399) % (Math.PI * 2);
        const r = 10 + ((i * 33) % 88);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(218, 92, 26, 0.76)' : 'rgba(108, 32, 10, 0.82)';
        ctx.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4 + (i % 4), 3 + (i % 3));
      }
    }

    return reg(finalizeColorTexture(c, aniso));
  };

  const stainTextures: Record<StainKind, THREE.CanvasTexture> = {
    dust_spill: makeStainTexture('dust_spill'),
    pink_mold: makeStainTexture('pink_mold'),
    oil_grease: makeStainTexture('oil_grease'),
    nicotine_tar: makeStainTexture('nicotine_tar'),
    water_scale: makeStainTexture('water_scale'),
    urine_stone: makeStainTexture('urine_stone'),
    black_mold: makeStainTexture('black_mold'),
    rust: makeStainTexture('rust'),
  };

  return {
    woodFloor,
    genkanTile,
    corridorConcrete,
    wallpaper,
    exteriorWall,
    kitchenTile,
    rug,
    grimePatch,
    balconySky,
    doorPlate,
    cardboard,
    newspaper,
    mangaCover,
    cupNoodle,
    pizzaBox,
    sodaCanRed,
    sodaCanGreen,
    foodTin,
    sprayCan,
    clockFace,
    porcelainPlate,
    petTeaLabel,
    petWaterLabel,
    snackBag,
    shampooLabel,
    denimCloth,
    gokijet,
    bathTile,
    fusumaPaper,
    keepsakeBoxLabel,
    stuffedBagSkin,
    cleaningToolkitLabel,
    sparkleBurst,
    stainTextures,
    bagTextures,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Generates the room-owner's handwritten-style "Lost Valuables Notice" taped onto
 * the front of the entrance door for the current stage run.
 */
export function createDoorNoticeTexture(
  valuables: ValuableDefinition[],
  recoveredKinds: Set<string>,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 640);

  // Slightly crumpled cream memo paper
  ctx.fillStyle = '#fbf4df';
  ctx.fillRect(0, 0, 512, 640);
  ctx.strokeStyle = '#d6c7a3';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 632);

  // Green masking tape at top corners
  ctx.fillStyle = 'rgba(74, 158, 92, 0.72)';
  ctx.save();
  ctx.translate(78, 22);
  ctx.rotate(-0.18);
  ctx.fillRect(-52, -16, 104, 32);
  ctx.restore();
  ctx.save();
  ctx.translate(434, 22);
  ctx.rotate(0.16);
  ctx.fillRect(-52, -16, 104, 32);
  ctx.restore();

  // Header banner
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(28, 56, 456, 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('【部屋主よりお願い】', 256, 102);

  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('以下の探し物を見つけてください！', 256, 162);

  // List of randomly chosen valuables
  ctx.textAlign = 'left';
  let y = 218;
  for (const v of valuables) {
    const done = recoveredKinds.has(v.kind);
    ctx.fillStyle = done ? 'rgba(22, 163, 74, 0.14)' : 'rgba(180, 83, 9, 0.1)';
    ctx.fillRect(34, y - 34, 444, 88);
    ctx.strokeStyle = done ? '#16a34a' : '#d97706';
    ctx.lineWidth = 3;
    ctx.strokeRect(34, y - 34, 444, 88);

    ctx.fillStyle = done ? '#15803d' : '#1c1917';
    ctx.font = '900 30px sans-serif';
    ctx.fillText(done ? `✓ ${v.nameJa}（保護済）` : `・${v.nameJa}`, 52, y + 6);

    ctx.fillStyle = '#57534e';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(v.hintJa.slice(0, 26), 56, y + 38);
    y += 106;
  }

  // Bottom warning box
  ctx.fillStyle = '#fef2f2';
  ctx.fillRect(28, 526, 456, 86);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 526, 456, 86);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b91c1c';
  ctx.font = '900 24px sans-serif';
  ctx.fillText('見つけたら外の「拾い物回収BOX」へ！', 256, 564);
  ctx.fillStyle = '#7f1d1d';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText('※誤ってゴミ箱に捨てると即終了！', 256, 598);

  return finalizeColorTexture(c, Math.min(Math.max(maxAnisotropy, 1), 8));
}
