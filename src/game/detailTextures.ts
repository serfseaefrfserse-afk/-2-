import * as THREE from 'three';

export interface DetailTextureCache {
  ctFabric: THREE.CanvasTexture;
  ctCamo: THREE.CanvasTexture;
  ctVest: THREE.CanvasTexture;
  ctFace: THREE.CanvasTexture;
  tFabric: THREE.CanvasTexture;
  tCamo: THREE.CanvasTexture;
  tVest: THREE.CanvasTexture;
  tFace: THREE.CanvasTexture;
  keffiyeh: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  gloveTex: THREE.CanvasTexture;
  gloveBump: THREE.CanvasTexture;
  bladeBrushBump: THREE.CanvasTexture;
  heTex: THREE.CanvasTexture;
  flashTex: THREE.CanvasTexture;
  smokeCanTex: THREE.CanvasTexture;
  molotovLabel: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  flameSprite: THREE.CanvasTexture;
  scorchDecal: THREE.CanvasTexture;
  bulletHoleDecal: THREE.CanvasTexture;
  slashTrailTex: THREE.CanvasTexture;
}

let cached: DetailTextureCache | null = null;

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(c: HTMLCanvasElement, isColor: boolean, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  t.needsUpdate = true;
  return t;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeFabricTex(base: string, light: string, dark: string, camoColors: string[] | null, seed: number): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  const rand = seededRand(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  if (camoColors) {
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = camoColors[Math.floor(rand() * camoColors.length)];
      ctx.globalAlpha = 0.55;
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 18 + rand() * 44;
      const h = 12 + rand() * 28;
      ctx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = 1;
  }

  // Crisp ripstop grid weave
  ctx.strokeStyle = light;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  ctx.strokeStyle = dark;
  ctx.globalAlpha = 0.18;
  for (let i = 4; i < 256; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Subtle micro-grain & fabric folds
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  for (let f = 0; f < 5; f++) {
    const gy = rand() * 256;
    const g = ctx.createLinearGradient(0, gy - 12, 0, gy + 12);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, gy - 12, 256, 24);
  }
  return toTex(c, true, 1, 1);
}

function makeFabricBump(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const bright = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = bright ? '#b8b8b8' : '#525252';
      ctx.fillRect(x, y, 3, 3);
    }
  }
  return toTex(c, false, 2, 2);
}

function makeVestTex(isCT: boolean): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = isCT ? '#1f2b38' : '#4a3827';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal MOLLE webbing bands
  for (let y = 26; y < 236; y += 28) {
    ctx.fillStyle = isCT ? '#141c26' : '#33261a';
    ctx.fillRect(0, y, 256, 12);
    ctx.strokeStyle = isCT ? 'rgba(120,145,175,0.22)' : 'rgba(215,175,120,0.22)';
    ctx.lineWidth = 1.5;
    for (let x = 8; x < 256; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x, y + 11); ctx.stroke();
    }
  }
  // Upper velcro ID patch
  ctx.fillStyle = isCT ? '#11161e' : '#2a1f15';
  ctx.fillRect(78, 36, 100, 32);
  ctx.fillStyle = isCT ? '#38bdf8' : '#e8a331';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isCT ? 'CT · SAS' : 'T · ELITE', 128, 52);

  // Outer seam stitching
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.setLineDash([]);
  return toTex(c, true);
}

function makeOperatorFace(isCT: boolean): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 192);
  if (isCT) {
    // Dark tactical balaclava with knitted texture
    ctx.fillStyle = '#1b212a';
    ctx.fillRect(0, 0, 256, 192);
    for (let y = 0; y < 192; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, 256, 3);
    }
    // Skin cutout around eyes
    ctx.fillStyle = '#c89b79';
    ctx.beginPath();
    ctx.roundRect(62, 68, 132, 42, 18);
    ctx.fill();
  } else {
    // Tanned desert skin upper face + lower shemagh wrap
    ctx.fillStyle = '#b9855e';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#8b2f20';
    ctx.fillRect(0, 112, 256, 80);
    ctx.strokeStyle = '#1d1410';
    ctx.lineWidth = 4;
    for (let x = -20; x < 280; x += 22) {
      ctx.beginPath(); ctx.moveTo(x, 112); ctx.lineTo(x + 28, 192); ctx.stroke();
    }
  }
  // Brow shadow & fierce eyes
  ctx.fillStyle = 'rgba(42,24,14,0.35)';
  ctx.fillRect(72, 70, 112, 10);
  ctx.fillStyle = '#1c1816';
  ctx.fillRect(82, 74, 34, 8);
  ctx.fillRect(140, 74, 34, 8);
  // Eyes
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(88, 86, 22, 11);
  ctx.fillRect(146, 86, 22, 11);
  ctx.fillStyle = isCT ? '#385878' : '#3d2817';
  ctx.beginPath(); ctx.arc(99, 91, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(157, 91, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#090b0f';
  ctx.beginPath(); ctx.arc(99, 91, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(157, 91, 2.8, 0, Math.PI * 2); ctx.fill();
  // Specular glint
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(96, 88, 2, 2);
  ctx.fillRect(154, 88, 2, 2);
  return toTex(c, true);
}

function makeKeffiyehTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#dfd0b8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#8b2920';
  ctx.lineWidth = 4;
  for (let i = 0; i < 256; i += 24) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  ctx.fillStyle = '#1f1612';
  for (let y = 12; y < 256; y += 24) {
    for (let x = 12; x < 256; x += 24) {
      if (((x + y) / 24) % 2 === 0) {
        ctx.fillRect(x - 4, y - 4, 8, 8);
      }
    }
  }
  return toTex(c, true, 1, 1);
}

function makeGloveTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#20262e';
  ctx.fillRect(0, 0, 256, 256);
  // Carbon fiber diamond weave
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#2b333e' : '#161b22';
      ctx.fillRect(x, y, 7, 7);
    }
  }
  // Leather reinforcement palm strips
  ctx.fillStyle = '#1a1d21';
  ctx.fillRect(0, 180, 256, 76);
  ctx.strokeStyle = '#60a5fa';
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath(); ctx.moveTo(0, 182); ctx.lineTo(256, 182); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  return toTex(c, true, 1, 1);
}

function makeGloveBump(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    for (let x = 0; x < 256; x += 6) {
      ctx.fillStyle = ((x + y) / 6) % 2 === 0 ? '#d8d8d8' : '#303030';
      ctx.fillRect(x, y, 4, 4);
    }
  }
  return toTex(c, false, 1, 1);
}

function makeBladeBrushBump(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  const rand = seededRand(4242);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = Math.floor(110 + (rand() - 0.5) * 70);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 2);
  }
  return toTex(c, false, 1, 1);
}

function makeHeTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  const rand = seededRand(99);
  ctx.fillStyle = '#425236';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle cast iron pebble dimpling
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.arc(rand() * 256, rand() * 256, 2 + rand() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // Yellow/Red military HE stripe
  ctx.fillStyle = '#e5a922';
  ctx.fillRect(0, 100, 256, 22);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 122, 256, 8);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M67 · COMP B', 128, 166);
  ctx.font = 'bold 14px monospace';
  ctx.fillText('FRAG GRENADE', 128, 190);
  return toTex(c, true);
}

function makeFlashTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#9aa5b1';
  ctx.fillRect(0, 0, 256, 256);
  // Brushed horizontal sheen
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 256, 2);
  }
  // Tactical blue & crisp white identification band
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 48, 256, 28);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 178, 256, 22);
  // Perforated stun vent holes
  ctx.fillStyle = '#11161d';
  for (let row = 0; row < 2; row++) {
    for (let x = 22; x < 256; x += 36) {
      ctx.beginPath(); ctx.arc(x, 108 + row * 38, 10, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M84 STUN', 128, 196);
  return toTex(c, true);
}

function makeSmokeCanTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.fillStyle = '#5c6670';
  ctx.fillRect(0, 0, 256, 256);
  // Bright CS2 tactical yellow/lime/white bands
  ctx.fillStyle = '#d9f99d';
  ctx.fillRect(0, 40, 256, 30);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 176, 256, 28);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 114, 256, 4);
  ctx.fillRect(0, 152, 256, 4);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M18', 128, 142);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('SMOKE', 128, 197);
  return toTex(c, true);
}

function makeMolotovLabel(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 128);
  ctx.fillStyle = '#e7d5b5';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FLAMMABLE', 128, 60);
  ctx.fillStyle = '#451a03';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('HIGH OCTANE', 128, 92);
  return toTex(c, true);
}

function makeSmokePuffTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const rand = seededRand(777);
  // Multi-lobe billowing cloud puff so overlapping sprites look volumetric!
  for (let i = 0; i < 14; i++) {
    const ox = 128 + (rand() - 0.5) * 68;
    const oy = 128 + (rand() - 0.5) * 68;
    const r = 46 + rand() * 44;
    const g = ctx.createRadialGradient(ox, oy - 8, 6, ox, oy, r);
    const bright = oy < 126;
    g.addColorStop(0, bright ? 'rgba(235, 240, 246, 0.58)' : 'rgba(182, 192, 204, 0.52)');
    g.addColorStop(0.55, bright ? 'rgba(202, 210, 220, 0.34)' : 'rgba(142, 152, 166, 0.30)');
    g.addColorStop(1, 'rgba(155, 165, 178, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTex(c, true);
}

function makeFlameSpriteTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);
  // Organic tall teardrop flame silhouette with vertical fade so tip tapers naturally to alpha 0
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(64, 16);
  ctx.bezierCurveTo(96, 86, 114, 162, 92, 212);
  ctx.bezierCurveTo(78, 236, 50, 236, 36, 212);
  ctx.bezierCurveTo(14, 162, 32, 86, 64, 16);
  ctx.closePath();
  ctx.clip();

  const vert = ctx.createLinearGradient(0, 234, 0, 18);
  vert.addColorStop(0, 'rgba(255, 240, 180, 0.96)');
  vert.addColorStop(0.28, 'rgba(255, 195, 42, 0.94)');
  vert.addColorStop(0.62, 'rgba(255, 86, 16, 0.68)');
  vert.addColorStop(0.88, 'rgba(210, 38, 8, 0.22)');
  vert.addColorStop(1, 'rgba(180, 20, 0, 0)');
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, 128, 256);

  // Soft white-hot inner flame core
  const inner = ctx.createRadialGradient(64, 192, 4, 64, 174, 44);
  inner.addColorStop(0, 'rgba(255, 255, 242, 0.98)');
  inner.addColorStop(0.55, 'rgba(255, 224, 96, 0.72)');
  inner.addColorStop(1, 'rgba(255, 140, 20, 0)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.ellipse(64, 180, 26, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return toTex(c, true);
}

function makeScorchDecalTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  g.addColorStop(0, 'rgba(10, 9, 8, 0.92)');
  g.addColorStop(0.45, 'rgba(26, 20, 16, 0.72)');
  g.addColorStop(0.78, 'rgba(42, 32, 22, 0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Radiating blast streaks
  ctx.strokeStyle = 'rgba(15,12,10,0.45)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 28, 128 + Math.sin(a) * 28);
    ctx.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116);
    ctx.stroke();
  }
  return toTex(c, true);
}

function makeBulletHoleTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  const dust = ctx.createRadialGradient(32, 32, 4, 32, 32, 28);
  dust.addColorStop(0, 'rgba(20,18,16,0.95)');
  dust.addColorStop(0.32, 'rgba(56,48,38,0.85)');
  dust.addColorStop(0.62, 'rgba(150,132,108,0.35)');
  dust.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = dust;
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0c0b0a';
  ctx.beginPath();
  ctx.arc(32, 32, 6, 0, Math.PI * 2);
  ctx.fill();
  return toTex(c, true);
}

function makeSlashTrailTex(): THREE.CanvasTexture {
  const [c, ctx] = mkCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(235,246,255,0.85)');
  g.addColorStop(0.9, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.quadraticCurveTo(140, 4, 256, 32);
  ctx.quadraticCurveTo(140, 46, 0, 32);
  ctx.fill();
  return toTex(c, true);
}

export function getDetailTextures(): DetailTextureCache {
  if (cached) return cached;
  cached = {
    ctFabric: makeFabricTex('#274059', '#5a82a6', '#101d2b', null, 11),
    ctCamo: makeFabricTex('#1d2e3f', '#486884', '#0f1722', ['#2a4258', '#141f2a', '#35495a'], 22),
    ctVest: makeVestTex(true),
    ctFace: makeOperatorFace(true),
    tFabric: makeFabricTex('#8a623c', '#c8a178', '#462d18', null, 33),
    tCamo: makeFabricTex('#695035', '#a68259', '#382919', ['#8a6a44', '#4a3520', '#9f5d3b'], 44),
    tVest: makeVestTex(false),
    tFace: makeOperatorFace(false),
    keffiyeh: makeKeffiyehTex(),
    fabricBump: makeFabricBump(),
    gloveTex: makeGloveTex(),
    gloveBump: makeGloveBump(),
    bladeBrushBump: makeBladeBrushBump(),
    heTex: makeHeTex(),
    flashTex: makeFlashTex(),
    smokeCanTex: makeSmokeCanTex(),
    molotovLabel: makeMolotovLabel(),
    smokePuff: makeSmokePuffTex(),
    flameSprite: makeFlameSpriteTex(),
    scorchDecal: makeScorchDecalTex(),
    bulletHoleDecal: makeBulletHoleTex(),
    slashTrailTex: makeSlashTrailTex(),
  };
  return cached;
}
