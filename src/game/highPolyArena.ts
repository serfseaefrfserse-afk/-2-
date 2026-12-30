import * as THREE from 'three';
import { DetailMeshBuilder } from './highPolyBuilder';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finishTex(c: HTMLCanvasElement, isColor: boolean, repeat = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  if (repeat !== 1) t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Generates crisp procedural PBR albedo + bump CanvasTextures for every Mirage architectural material.
 * Guarded for Node/SSR test environments where `document` is undefined.
 */
interface ArenaPbrSet {
  sandstoneColor: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  sandTrimColor: THREE.CanvasTexture;
  stoneDarkColor: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  burlapColor: THREE.CanvasTexture;
  burlapBump: THREE.CanvasTexture;
  terracottaColor: THREE.CanvasTexture;
  terracottaBump: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  barkColor: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  leafColor: THREE.CanvasTexture;
  leafBump: THREE.CanvasTexture;
}

let cachedArenaPbr: ArenaPbrSet | null = null;

function makeLimestoneSet(baseHex: string, lightHex: string, darkHex: string, seed: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cc, cctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(seed);

  cctx.fillStyle = baseHex;
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle horizontal sedimentary limestone veins
  for (let y = 0; y < size; y += 6) {
    const a = 0.04 + rand() * 0.08;
    cctx.fillStyle = rand() > 0.45 ? lightHex : darkHex;
    cctx.globalAlpha = a;
    cctx.fillRect(0, y, size, 2 + rand() * 5);
    const bv = Math.floor(116 + (rand() - 0.5) * 34);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.globalAlpha = 0.35;
    bctx.fillRect(0, y, size, 2 + rand() * 4);
  }
  cctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  // Soft weathered limestone color blotches
  for (let i = 0; i < 140; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 18 + rand() * 56;
    const g = cctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,244,224,0.12)' : 'rgba(92,66,40,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cctx.fillStyle = g;
    cctx.beginPath();
    cctx.arc(px, py, rad, 0, Math.PI * 2);
    cctx.fill();
  }

  // Dressed ashlar mortar joints
  cctx.strokeStyle = 'rgba(72, 48, 28, 0.32)';
  bctx.strokeStyle = '#383838';
  cctx.lineWidth = 3;
  bctx.lineWidth = 4;
  const rows = 4;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    cctx.beginPath(); cctx.moveTo(0, y); cctx.lineTo(size, y); cctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(size, y); bctx.stroke();
    const cols = 2;
    const offset = r % 2 === 1 ? size / 4 : 0;
    for (let col = 0; col < cols; col++) {
      const x = (col * (size / cols) + offset) % size;
      cctx.beginPath(); cctx.moveTo(x, y); cctx.lineTo(x, y + rowH); cctx.stroke();
      bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x, y + rowH); bctx.stroke();
    }
  }

  // Fine mineral pitting & chisel speckle
  for (let i = 0; i < 4200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const s = rand() > 0.8 ? 3 : 2;
    const isLight = rand() > 0.52;
    cctx.fillStyle = isLight ? 'rgba(255,248,232,0.14)' : 'rgba(62,42,24,0.18)';
    cctx.fillRect(px, py, s, s);
    bctx.fillStyle = isLight ? '#a4a4a4' : '#585858';
    bctx.fillRect(px, py, s, s);
  }

  return { color: finishTex(cc, true), bump: finishTex(bc, false) };
}

function getArenaPbrTextures(): ArenaPbrSet | null {
  if (typeof document === 'undefined') return null;
  if (cachedArenaPbr) return cachedArenaPbr;

  const ss = makeLimestoneSet('#dcba90', '#f3dcc0', '#b48c5f', 101);
  const st = makeLimestoneSet('#c79f6f', '#e0c098', '#987248', 202);
  const sd = makeLimestoneSet('#8e6e4d', '#ad8b64', '#63492f', 303);

  // Aged carved cedar wood planks (color + bump)
  const [wc, wctx] = makeCanvas(512, 512);
  const [wbc, wbctx] = makeCanvas(512, 512);
  const wr = seededRand(404);
  wctx.fillStyle = '#5e3b21';
  wctx.fillRect(0, 0, 512, 512);
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 512, 512);
  for (let p = 0; p < 8; p++) {
    const px = p * 64;
    const shade = (wr() - 0.5) * 18;
    wctx.fillStyle = `rgb(${Math.round(94 + shade)},${Math.round(59 + shade * 0.65)},${Math.round(33 + shade * 0.45)})`;
    wctx.fillRect(px, 0, 62, 512);
    // Flowing vertical woodgrain fibers
    for (let x = px + 2; x < px + 62; x += 2) {
      const dark = wr() > 0.45;
      wctx.strokeStyle = dark ? 'rgba(32,16,6,0.28)' : 'rgba(155,104,58,0.16)';
      wctx.lineWidth = 1.5;
      wctx.beginPath();
      const sway = (wr() - 0.5) * 6;
      wctx.moveTo(x, 0);
      wctx.bezierCurveTo(x + sway, 170, x - sway, 340, x, 512);
      wctx.stroke();
      wbctx.strokeStyle = dark ? '#646464' : '#9c9c9c';
      wbctx.beginPath();
      wbctx.moveTo(x, 0);
      wbctx.bezierCurveTo(x + sway, 170, x - sway, 340, x, 512);
      wbctx.stroke();
    }
    // Deep recessed plank seam
    wctx.fillStyle = 'rgba(20,10,4,0.68)';
    wctx.fillRect(px + 61, 0, 3, 512);
    wbctx.fillStyle = '#222222';
    wbctx.fillRect(px + 61, 0, 4, 512);
  }

  // Woven burlap / canvas (color + bump)
  const [fc, fctx] = makeCanvas(256, 256);
  const [fbc, fbctx] = makeCanvas(256, 256);
  const fr = seededRand(505);
  fctx.fillStyle = '#c8b496';
  fctx.fillRect(0, 0, 256, 256);
  fbctx.fillStyle = '#787878';
  fbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    fctx.fillStyle = i % 8 === 0 ? 'rgba(255,248,236,0.18)' : 'rgba(92,74,48,0.18)';
    fctx.fillRect(0, i, 256, 2);
    fctx.fillRect(i, 0, 2, 256);
    fbctx.fillStyle = i % 8 === 0 ? '#bcbcbc' : '#4a4a4a';
    fbctx.fillRect(0, i, 256, 2);
    fbctx.fillRect(i, 0, 2, 256);
  }
  for (let i = 0; i < 900; i++) {
    fctx.fillStyle = fr() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(55,40,22,0.08)';
    fctx.fillRect(fr() * 256, fr() * 256, 3, 3);
  }

  // Hammered desert terracotta (color + bump)
  const [tc, tctx] = makeCanvas(256, 256);
  const [tbc, tbctx] = makeCanvas(256, 256);
  const tr = seededRand(606);
  tctx.fillStyle = '#bf6440';
  tctx.fillRect(0, 0, 256, 256);
  tbctx.fillStyle = '#808080';
  tbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 5) {
    const shade = tr() > 0.5;
    tctx.fillStyle = shade ? 'rgba(232,148,108,0.14)' : 'rgba(110,44,24,0.18)';
    tctx.fillRect(0, y, 256, 3);
    tbctx.fillStyle = shade ? '#a2a2a2' : '#5e5e5e';
    tbctx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 1200; i++) {
    tctx.fillStyle = tr() > 0.65 ? 'rgba(248,224,188,0.22)' : 'rgba(78,34,18,0.2)';
    tctx.fillRect(tr() * 256, tr() * 256, 2, 2);
  }

  // Brushed weathered painted steel bump map
  const [mbc, mbctx] = makeCanvas(256, 256);
  const mr = seededRand(707);
  mbctx.fillStyle = '#808080';
  mbctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const v = Math.floor(114 + (mr() - 0.5) * 44);
    mbctx.fillStyle = `rgb(${v},${v},${v})`;
    mbctx.fillRect(x, 0, 2, 256);
  }
  for (let i = 0; i < 380; i++) {
    mbctx.fillStyle = mr() > 0.5 ? '#c2c2c2' : '#404040';
    mbctx.fillRect(mr() * 256, mr() * 256, 2 + mr() * 8, 2);
  }

  // Fibrous palm bark (color + bump)
  const [pc, pctx] = makeCanvas(256, 256);
  const [pbc, pbctx] = makeCanvas(256, 256);
  const pr = seededRand(808);
  pctx.fillStyle = '#735134';
  pctx.fillRect(0, 0, 256, 256);
  pbctx.fillStyle = '#787878';
  pbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    pctx.strokeStyle = 'rgba(42,26,14,0.48)';
    pctx.lineWidth = 4;
    pbctx.strokeStyle = '#363636';
    pbctx.lineWidth = 5;
    for (let x = -16; x < 272; x += 32) {
      const ox = (y / 16) % 2 === 0 ? 0 : 16;
      pctx.beginPath(); pctx.moveTo(x + ox, y); pctx.lineTo(x + ox + 16, y + 12); pctx.lineTo(x + ox + 32, y); pctx.stroke();
      pbctx.beginPath(); pbctx.moveTo(x + ox, y); pbctx.lineTo(x + ox + 16, y + 12); pbctx.lineTo(x + ox + 32, y); pbctx.stroke();
    }
  }
  for (let i = 0; i < 900; i++) {
    pctx.fillStyle = pr() > 0.5 ? 'rgba(196,154,108,0.16)' : 'rgba(38,24,12,0.22)';
    pctx.fillRect(pr() * 256, pr() * 256, 2, 6);
  }

  // Natural veined palm frond blade (color + bump)
  const [lc, lctx] = makeCanvas(128, 256);
  const [lbc, lbctx] = makeCanvas(128, 256);
  const lg = lctx.createLinearGradient(0, 0, 0, 256);
  lg.addColorStop(0, '#2c5924');
  lg.addColorStop(0.55, '#467a34');
  lg.addColorStop(1, '#689942');
  lctx.fillStyle = lg;
  lctx.fillRect(0, 0, 128, 256);
  lbctx.fillStyle = '#808080';
  lbctx.fillRect(0, 0, 128, 256);
  lctx.strokeStyle = 'rgba(28, 56, 20, 0.35)';
  lbctx.strokeStyle = '#b4b4b4';
  lctx.lineWidth = 2;
  for (let x = 8; x < 128; x += 10) {
    lctx.beginPath(); lctx.moveTo(x, 0); lctx.lineTo(x, 256); lctx.stroke();
    lbctx.beginPath(); lbctx.moveTo(x, 0); lbctx.lineTo(x, 256); lbctx.stroke();
  }

  cachedArenaPbr = {
    sandstoneColor: ss.color,
    sandstoneBump: ss.bump,
    sandTrimColor: st.color,
    stoneDarkColor: sd.color,
    woodColor: finishTex(wc, true),
    woodBump: finishTex(wbc, false),
    burlapColor: finishTex(fc, true),
    burlapBump: finishTex(fbc, false),
    terracottaColor: finishTex(tc, true),
    terracottaBump: finishTex(tbc, false),
    metalBump: finishTex(mbc, false),
    barkColor: finishTex(pc, true),
    barkBump: finishTex(pbc, false),
    leafColor: finishTex(lc, true),
    leafBump: finishTex(lbc, false),
  };
  return cachedArenaPbr;
}

/**
 * Applies uniform world-space triplanar/box-projected UVs onto a merged BufferGeometry
 * so procedural limestone, wood, fabric & terracotta textures never stretch across extruded curves.
 */
function applyWorldBoxUVs(geo: THREE.BufferGeometry, uvScale: number) {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  if (!pos || !nrm) return;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * uvScale;
      uvs[i * 2 + 1] = z * uvScale;
    } else if (ax >= az) {
      uvs[i * 2] = z * uvScale;
      uvs[i * 2 + 1] = y * uvScale;
    } else {
      uvs[i * 2] = x * uvScale;
      uvs[i * 2 + 1] = y * uvScale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** Builds a curved tapered lanceolate palm leaflet geometry (replaces chunky boxes!). */
function createPalmLeafletGeometry(length: number, width: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(length, width, 4, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) + length * 0.5; // shift root to x=0, tip to x=length
    const t = Math.max(0, Math.min(1, lx / length));
    const ly = pos.getY(i);
    // Taper smoothly from narrow stem -> full center blade -> razor tip
    const taper = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const ny = ly * Math.max(0.06, taper);
    // Subtle natural downward arch + V-fold center crease
    const nz = -t * t * length * 0.24 - Math.abs(ny) * 0.16;
    pos.setXYZ(i, lx, nz, ny);
  }
  geo.computeVertexNormals();
  return geo;
}


/**
 * Adds a smooth fluted sandstone column with stepped plinth, torus base, fluted shaft, neck collar, and carved capital.
 */
function addFlutedColumn(
  b: DetailMeshBuilder,
  x: number,
  yBottom: number,
  z: number,
  height: number,
  radius: number,
  flutes = 12,
) {
  // Stepped square plinth
  b.addRoundedBox(radius * 2.55, 0.24, radius * 2.55, 0.04, 'sandTrim', x, yBottom + 0.12, z, 0, 0, 0, 4, 2);
  b.addTorus(radius * 1.18, radius * 0.16, 10, 28, 'sandTrim', x, yBottom + 0.28, z, Math.PI / 2, 0, 0);
  b.addTorus(radius * 1.05, radius * 0.12, 8, 24, 'stoneDark', x, yBottom + 0.4, z, Math.PI / 2, 0, 0);

  // Main shaft + subtle entasis profile
  const shaftH = Math.max(0.4, height - 0.9);
  const shaftPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = radius * (1.0 - t * 0.08 + Math.sin(t * Math.PI) * 0.045);
    shaftPts.push(new THREE.Vector2(r, yBottom + 0.36 + t * shaftH));
  }
  b.addLathe(shaftPts, 24, 'sandstone', x, 0, z);

  // Physical carved vertical flutes around column shaft
  for (let f = 0; f < flutes; f++) {
    const a = (f / flutes) * Math.PI * 2;
    b.addCyl(
      radius * 0.14,
      radius * 0.15,
      shaftH - 0.16,
      8,
      'sandTrim',
      x + Math.cos(a) * radius * 0.96,
      yBottom + 0.36 + shaftH / 2,
      z + Math.sin(a) * radius * 0.96,
    );
  }

  // Necking collar + flared carved capital
  const capY = yBottom + height - 0.54;
  b.addTorus(radius * 1.02, radius * 0.12, 10, 24, 'stoneDark', x, capY, z, Math.PI / 2, 0, 0);
  b.addCyl(radius * 1.48, radius * 0.96, 0.32, 20, 'sandTrim', x, capY + 0.2, z);
  b.addRoundedBox(radius * 2.65, 0.2, radius * 2.65, 0.04, 'sandTrim', x, capY + 0.44, z, 0, 0, 0, 4, 2);
}

/**
 * Adds a rounded curved stone archway portal with individual radial voussoir blocks, keystone,
 * and solid grounded jamb pilasters reaching cleanly down to yBottom (never floating!).
 */
function addArchwayPortal(
  b: DetailMeshBuilder,
  x: number,
  ySpring: number,
  z: number,
  span: number,
  depth: number,
  axis: 'z' | 'x',
  stones = 15,
  yBottom = 0,
  recessedAlcove = false,
) {
  const outerR = span * 0.52;
  const innerR = outerR - 0.44;
  const rotY = axis === 'z' ? Math.PI / 2 : 0;
  const legOffset = (outerR + innerR) * 0.5;
  const legH = Math.max(0.2, ySpring - yBottom);
  const legW = outerR - innerR + 0.14;

  // Grounded jamb pilasters on both sides reaching all the way to yBottom!
  for (const s of [-1, 1]) {
    const px = axis === 'x' ? x + s * legOffset : x;
    const pz = axis === 'z' ? z + s * legOffset : z;
    b.addRoundedBox(
      axis === 'x' ? legW : depth + 0.12,
      legH,
      axis === 'z' ? legW : depth + 0.12,
      0.04,
      'sandTrim',
      px,
      yBottom + legH / 2,
      pz,
      0,
      0,
      0,
      3,
      2,
    );
    // Plinth foot & carved impost cap where arch springs
    b.addRoundedBox(
      axis === 'x' ? legW + 0.22 : depth + 0.28,
      0.28,
      axis === 'z' ? legW + 0.22 : depth + 0.28,
      0.035,
      'stoneDark',
      px,
      yBottom + 0.14,
      pz,
      0,
      0,
      0,
      3,
      2,
    );
    b.addRoundedBox(
      axis === 'x' ? legW + 0.26 : depth + 0.32,
      0.22,
      axis === 'z' ? legW + 0.26 : depth + 0.32,
      0.035,
      'stoneDark',
      px,
      ySpring - 0.08,
      pz,
      0,
      0,
      0,
      3,
      2,
    );
  }

  // Ornate carved cedar Mirage palace double-doors + radial wrought-iron sunburst fanlight!
  if (recessedAlcove) {
    const doorW = innerR * 2.02;
    const faceOff = depth / 2 + 0.04;
    const leafW = doorW * 0.48;
    const placeLocal = (along: number, y: number, out: number): [number, number, number] =>
      axis === 'x' ? [x + along, y, z + out] : [x + out, y, z + along];

    // Main double-door timber slab
    b.addRoundedBox(
      axis === 'x' ? doorW : depth + 0.04,
      legH,
      axis === 'z' ? doorW : depth + 0.04,
      0.02,
      'woodDark',
      x,
      yBottom + legH / 2,
      z,
      0,
      0,
      0,
      2,
      1,
    );

    // Warm dark-bronze recessed fanlight glass backing
    const fanShape = new THREE.Shape();
    fanShape.absarc(0, 0, innerR + 0.02, 0, Math.PI, false);
    fanShape.closePath();
    const fanGeo = new THREE.ExtrudeGeometry(fanShape, { depth: depth + 0.02, bevelEnabled: false, curveSegments: 28 });
    fanGeo.translate(0, 0, -(depth + 0.02) / 2);
    b.addGeometry(fanGeo, 'stoneDark', x, ySpring, z, 0, rotY, 0);

    // Sunburst wrought-iron grillwork & brass medallion on BOTH doorway faces
    for (const faceDir of [-1, 1]) {
      const fOut = faceDir * (faceOff + 0.03);
      const [fx, fy, fz] = placeLocal(0, ySpring, fOut);
      // Outer & inner concentric iron fanlight rings
      b.addTorus(innerR * 0.94, 0.038, 8, 28, 'metalDark', fx, fy, fz, 0, rotY, 0, Math.PI);
      b.addTorus(innerR * 0.56, 0.03, 8, 24, 'metalDark', fx, fy, fz, 0, rotY, 0, Math.PI);
      // Horizontal transom lintel bar separating door & fanlight
      b.addRoundedBox(
        axis === 'x' ? doorW + 0.08 : 0.12,
        0.16,
        axis === 'z' ? doorW + 0.08 : 0.12,
        0.02,
        'stoneDark',
        fx,
        ySpring + 0.02,
        fz,
        0,
        0,
        0,
        2,
        1,
      );
      // Central brass sunburst medallion at arch center
      b.addCyl(0.24, 0.24, 0.08, 16, 'brass', fx, fy + 0.08, fz, axis === 'x' ? Math.PI / 2 : 0, 0, axis === 'z' ? Math.PI / 2 : 0);
      // 11 radial wrought-iron sunburst bars fanning cleanly across the fanlight
      const rays = 11;
      for (let i = 1; i < rays; i++) {
        const ang = (i / rays) * Math.PI;
        const midR = innerR * 0.5;
        const barLen = innerR * 0.92;
        const [rx, ry, rz] = placeLocal(Math.cos(ang) * midR, ySpring + Math.sin(ang) * midR, fOut);
        b.addCyl(
          0.024,
          0.024,
          barLen,
          8,
          'metalDark',
          rx,
          ry,
          rz,
          axis === 'z' ? ang - Math.PI / 2 : 0,
          0,
          axis === 'x' ? ang - Math.PI / 2 : 0,
        );
      }

      // Carved raised door frame stiles, rails & inset decorative panels on both leaves
      for (const ls of [-1, 1]) {
        const lCenter = ls * (leafW * 0.5 + 0.04);
        // Upper & lower raised panel frames
        for (const [py, ph] of [[yBottom + legH * 0.3, legH * 0.36], [yBottom + legH * 0.72, legH * 0.32]]) {
          const [px, pyw, pz] = placeLocal(lCenter, py, fOut);
          b.addRoundedBox(
            axis === 'x' ? leafW * 0.74 : 0.08,
            ph,
            axis === 'z' ? leafW * 0.74 : 0.08,
            0.018,
            'sandTrim',
            px,
            pyw,
            pz,
            0,
            0,
            0,
            2,
            1,
          );
          const [ix, iyw, iz] = placeLocal(lCenter, py, fOut + faceDir * 0.025);
          b.addRoundedBox(
            axis === 'x' ? leafW * 0.58 : 0.06,
            ph * 0.76,
            axis === 'z' ? leafW * 0.58 : 0.06,
            0.014,
            'woodDark',
            ix,
            iyw,
            iz,
            0,
            0,
            0,
            2,
            1,
          );
        }

        // Protruding ornate brass ring knocker on scalloped backplate
        const [kx, ky, kz] = placeLocal(ls * 0.34, yBottom + 1.18, fOut + faceDir * 0.055);
        b.addCyl(0.11, 0.11, 0.04, 14, 'brass', kx, ky + 0.04, kz, axis === 'x' ? Math.PI / 2 : 0, 0, axis === 'z' ? Math.PI / 2 : 0);
        b.addTorus(0.12, 0.028, 10, 20, 'brass', kx + (axis === 'z' ? faceDir * 0.035 : 0), ky - 0.05, kz + (axis === 'x' ? faceDir * 0.035 : 0), 0, rotY, 0);
      }

      // 3 horizontal wrought-iron strap hinges with hammered iron rivet studs
      for (const hy of [yBottom + 0.42, yBottom + legH * 0.5, yBottom + legH - 0.36]) {
        const [hx, hyw, hz] = placeLocal(0, hy, fOut + faceDir * 0.02);
        b.addRoundedBox(
          axis === 'x' ? doorW - 0.08 : 0.07,
          0.09,
          axis === 'z' ? doorW - 0.08 : 0.07,
          0.012,
          'metalDark',
          hx,
          hyw,
          hz,
          0,
          0,
          0,
          2,
          1,
        );
        for (let r = -3; r <= 3; r++) {
          if (r === 0) continue;
          const [rx, ry, rz] = placeLocal(r * (doorW * 0.135), hy, fOut + faceDir * 0.048);
          b.addSphere(0.036, 8, 6, 'brass', rx, ry, rz);
        }
      }

      // Center vertical forged astragal seam bar
      const [cx, cy, cz] = placeLocal(0, yBottom + legH / 2, fOut + faceDir * 0.025);
      b.addRoundedBox(
        axis === 'x' ? 0.11 : 0.09,
        legH,
        axis === 'z' ? 0.11 : 0.09,
        0.015,
        'metalDark',
        cx,
        cy,
        cz,
        0,
        0,
        0,
        2,
        1,
      );
    }
  }

  // Extruded curved arch ring frame
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI, false);
  shape.lineTo(-innerR, 0);
  shape.absarc(0, 0, innerR, Math.PI, 0, true);
  shape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.06,
    bevelThickness: 0.06,
    bevelSegments: 3,
    curveSegments: 28,
  });
  archGeo.translate(0, 0, -depth / 2);
  b.addGeometry(archGeo, 'sandTrim', x, ySpring, z, 0, rotY, 0);

  // Radial carved voussoir wedge blocks & protruding keystone
  for (let i = 0; i < stones; i++) {
    const t = (i + 0.5) / stones;
    const ang = t * Math.PI;
    const isKeystone = i === Math.floor(stones / 2);
    const r = (outerR + innerR) * 0.5 + (isKeystone ? 0.08 : 0.02);
    const offAlong = Math.cos(ang) * r;
    const offY = Math.sin(ang) * r;
    const bx = axis === 'x' ? x + offAlong : x;
    const bz = axis === 'z' ? z + offAlong : z;
    const bw = isKeystone ? 0.54 : 0.36;
    const bh = isKeystone ? 0.62 : 0.48;
    const bd = depth + (isKeystone ? 0.24 : 0.14);
    b.addRoundedBox(
      bw,
      bh,
      bd,
      0.035,
      isKeystone ? 'stoneDark' : 'sandstone',
      bx,
      ySpring + offY,
      bz,
      axis === 'z' ? ang - Math.PI / 2 : 0,
      rotY,
      axis === 'x' ? ang - Math.PI / 2 : 0,
      3,
      2,
    );
  }
}

/**
 * Adds a corrugated steel oil barrel with rolled rim hoops, rib rings, and top filler bungs.
 */
function addOilBarrel(
  b: DetailMeshBuilder,
  x: number,
  yBottom: number,
  z: number,
  matKey: 'barrelRed' | 'barrelBlue' | 'barrelOlive',
) {
  const h = 1.06;
  const r = 0.33;
  // Main cylinder body
  b.addCyl(r, r, h, 26, matKey, x, yBottom + h / 2, z, 0, 0, 0, 3);
  // Rolled rim hoops & structural pressing ribs
  for (const ry of [0.03, 0.34, 0.72, 1.03]) {
    b.addTorus(r + 0.01, ry === 0.03 || ry === 1.03 ? 0.022 : 0.016, 10, 26, matKey, x, yBottom + ry, z, Math.PI / 2, 0, 0);
  }
  // Recessed top lid rim & two machined steel bungs
  b.addCyl(r - 0.025, r - 0.025, 0.02, 20, 'metalDark', x, yBottom + h - 0.01, z);
  b.addCyl(0.042, 0.042, 0.03, 12, 'brass', x + 0.14, yBottom + h + 0.01, z + 0.08);
  b.addCyl(0.026, 0.026, 0.026, 10, 'metalDark', x - 0.14, yBottom + h + 0.01, z - 0.06);
}

/**
 * Adds a sculpted curved terracotta desert amphora/urn with twin arched handles.
 */
function addAmphora(
  b: DetailMeshBuilder,
  x: number,
  yBottom: number,
  z: number,
  scale = 1,
) {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.16 * scale, 0),
    new THREE.Vector2(0.2 * scale, 0.08 * scale),
    new THREE.Vector2(0.34 * scale, 0.36 * scale),
    new THREE.Vector2(0.36 * scale, 0.54 * scale),
    new THREE.Vector2(0.28 * scale, 0.74 * scale),
    new THREE.Vector2(0.15 * scale, 0.88 * scale),
    new THREE.Vector2(0.14 * scale, 1.02 * scale),
    new THREE.Vector2(0.22 * scale, 1.12 * scale),
    new THREE.Vector2(0.18 * scale, 1.15 * scale),
    new THREE.Vector2(0.11 * scale, 1.06 * scale),
  ];
  b.addLathe(pts, 28, 'terracotta', x, yBottom, z);
  // Decorative embossed belly bands
  b.addTorus(0.355 * scale, 0.015 * scale, 8, 28, 'sandTrim', x, yBottom + 0.52 * scale, z, Math.PI / 2, 0, 0);
  b.addTorus(0.29 * scale, 0.013 * scale, 8, 26, 'sandTrim', x, yBottom + 0.72 * scale, z, Math.PI / 2, 0, 0);
  // Twin curved amphora handles
  for (const s of [-1, 1]) {
    b.addTube(
      [
        new THREE.Vector3(x + s * 0.16 * scale, yBottom + 0.98 * scale, z),
        new THREE.Vector3(x + s * 0.36 * scale, yBottom + 0.94 * scale, z),
        new THREE.Vector3(x + s * 0.38 * scale, yBottom + 0.72 * scale, z),
        new THREE.Vector3(x + s * 0.28 * scale, yBottom + 0.62 * scale, z),
      ],
      14,
      0.025 * scale,
      8,
      'terracotta',
    );
  }
}

/**
 * Adds beveled wooden crate framing, corner iron brackets, steel strapping, and X-braces around a crate collision box.
 */
function addCrateDetail(
  b: DetailMeshBuilder,
  cx: number,
  yBottom: number,
  cz: number,
  w: number,
  h: number,
  d: number,
) {
  const cy = yBottom + h / 2;
  const bar = 0.11;
  // Steel corner edge straps & beveled framing timbers
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addRoundedBox(bar, h + 0.04, bar, 0.015, 'woodDark', cx + sx * (w / 2 + 0.015), cy, cz + sz * (d / 2 + 0.015), 0, 0, 0, 3, 2);
      // Corner iron brackets
      b.addRoundedBox(bar + 0.04, 0.12, bar + 0.04, 0.012, 'metalDark', cx + sx * (w / 2 + 0.02), yBottom + 0.12, cz + sz * (d / 2 + 0.02), 0, 0, 0, 2, 1);
      b.addRoundedBox(bar + 0.04, 0.12, bar + 0.04, 0.012, 'metalDark', cx + sx * (w / 2 + 0.02), yBottom + h - 0.12, cz + sz * (d / 2 + 0.02), 0, 0, 0, 2, 1);
    }
  }
  // Top and bottom bevel perimeter rails
  for (const ry of [yBottom + 0.06, yBottom + h - 0.06]) {
    b.addRoundedBox(w + 0.06, 0.1, 0.08, 0.012, 'woodDark', cx, ry, cz + d / 2 + 0.015, 0, 0, 0, 2, 1);
    b.addRoundedBox(w + 0.06, 0.1, 0.08, 0.012, 'woodDark', cx, ry, cz - d / 2 - 0.015, 0, 0, 0, 2, 1);
    b.addRoundedBox(0.08, 0.1, d + 0.06, 0.012, 'woodDark', cx + w / 2 + 0.015, ry, cz, 0, 0, 0, 2, 1);
    b.addRoundedBox(0.08, 0.1, d + 0.06, 0.012, 'woodDark', cx - w / 2 - 0.015, ry, cz, 0, 0, 0, 2, 1);
  }
  // Diagonal X-brace cross planks on front & back faces
  const diagLen = Math.hypot(w - 0.25, h - 0.25);
  const diagAng = Math.atan2(h - 0.25, w - 0.25);
  for (const sz of [-1, 1]) {
    b.addRoundedBox(diagLen, 0.1, 0.06, 0.01, 'woodDark', cx, cy, cz + sz * (d / 2 + 0.02), 0, 0, diagAng, 2, 1);
    b.addRoundedBox(diagLen, 0.1, 0.06, 0.01, 'woodDark', cx, cy, cz + sz * (d / 2 + 0.02), 0, 0, -diagAng, 2, 1);
  }
}

/**
 * Adds a curved stack of plump tactical sandbags along a line.
 */
function addSandbagStack(
  b: DetailMeshBuilder,
  x: number,
  yBottom: number,
  z: number,
  countX: number,
  rows: number,
  rotY = 0,
) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  for (let r = 0; r < rows; r++) {
    const rowShift = r % 2 === 1 ? 0.34 : 0;
    const cols = countX - (r % 2 === 1 ? 1 : 0);
    for (let c = 0; c < cols; c++) {
      const lx = (c - (cols - 1) / 2) * 0.72 + (r % 2 === 1 ? 0 : rowShift * 0.1);
      const wx = x + lx * cos;
      const wz = z - lx * sin;
      const jitter = Math.sin(c * 2.1 + r * 3.7) * 0.06;
      b.addSphere(
        0.24,
        14,
        10,
        'sandbag',
        wx,
        yBottom + 0.14 + r * 0.23,
        wz,
        1.58,
        0.64,
        0.96,
      );
      // Tie seam crease ring
      b.addTorus(0.14, 0.018, 6, 12, 'stoneDark', wx + jitter * 0.2, yBottom + 0.14 + r * 0.23, wz, 0, rotY + Math.PI / 2, 0);
    }
  }
}

/**
 * Adds a curved desert palm tree with ribbed bark rings and graceful arching palm fronds.
 */
function addPalmTree(
  b: DetailMeshBuilder,
  x: number,
  yBottom: number,
  z: number,
  height: number,
  leanX: number,
  leanZ: number,
) {
  const pts: THREE.Vector3[] = [];
  const segs = 9;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const curve = t * t;
    pts.push(new THREE.Vector3(x + leanX * curve, yBottom + t * height, z + leanZ * curve));
  }
  b.addTube(pts, 22, 0.3, 12, 'palmBark');

  // Ribbed bark collar rings ascending trunk
  for (let i = 1; i <= 14; i++) {
    const t = i / 15;
    const curve = t * t;
    const r = 0.36 - t * 0.09;
    b.addTorus(
      r,
      0.065,
      8,
      14,
      'woodDark',
      x + leanX * curve,
      yBottom + t * height,
      z + leanZ * curve,
      Math.PI / 2 + leanZ * 0.04,
      0,
      -leanX * 0.04,
    );
  }

  // Crown cluster of coconuts
  const top = pts[pts.length - 1];
  for (let c = 0; c < 5; c++) {
    const a = (c / 5) * Math.PI * 2;
    b.addSphere(0.16, 10, 8, 'woodDark', top.x + Math.cos(a) * 0.28, top.y - 0.18, top.z + Math.sin(a) * 0.28);
  }

  // 12 sweeping arching palm fronds in two natural tiers with tapered lanceolate curved leaflets
  const frondCount = 12;
  for (let f = 0; f < frondCount; f++) {
    const isUpper = f % 2 === 0;
    const a = (f / frondCount) * Math.PI * 2 + (isUpper ? 0 : 0.18);
    const dirX = Math.cos(a);
    const dirZ = Math.sin(a);
    const len = (isUpper ? 3.5 : 4.2) + (f % 3) * 0.35;
    const lift = isUpper ? 1.85 : 0.9;
    const droop = isUpper ? -0.55 : -1.55;
    const p0 = new THREE.Vector3(top.x, top.y, top.z);
    const p1 = new THREE.Vector3(top.x + dirX * len * 0.34, top.y + lift * 0.95, top.z + dirZ * len * 0.34);
    const p2 = new THREE.Vector3(top.x + dirX * len * 0.72, top.y + lift * 0.25 + droop * 0.35, top.z + dirZ * len * 0.72);
    const p3 = new THREE.Vector3(top.x + dirX * len, top.y + droop, top.z + dirZ * len);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    b.addGeometry(new THREE.TubeGeometry(curve, 12, 0.048, 6, false), 'palmLeaf');

    // Graceful tapered feather leaflets along both sides of the curved rachis spine
    const pairs = 10;
    for (let l = 1; l <= pairs; l++) {
      const lt = 0.14 + (l / (pairs + 1)) * 0.84;
      const pt = curve.getPoint(lt);
      const tan = curve.getTangent(lt);
      const leafLen = 0.95 * Math.sin(Math.pow(lt, 0.78) * Math.PI * 0.95) + 0.22;
      const leafW = 0.14 + 0.06 * Math.sin(lt * Math.PI);
      const yawBase = Math.atan2(-dirZ, dirX);
      const pitchSpine = Math.asin(Math.max(-0.9, Math.min(0.9, tan.y)));
      for (const s of [-1, 1]) {
        const bladeGeo = createPalmLeafletGeometry(leafLen, leafW);
        b.addGeometry(
          bladeGeo,
          'palmLeaf',
          pt.x,
          pt.y - 0.015,
          pt.z,
          0.18 * s,
          yawBase + s * 1.12,
          pitchSpine * 0.45 - 0.38 - lt * 0.32,
        );
      }
    }
  }
}

/**
 * Adds a carved mashrabiya lattice window frame inset onto courtyard walls.
 */
function addMashrabiyaWindow(
  b: DetailMeshBuilder,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w = 2.4,
  h = 2.8,
) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const off = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + lx * cos + lz * sin,
    y + ly,
    z - lx * sin + lz * cos,
  ];

  // Dark recessed backing
  const [bx, by, bz] = off(0, 0, -0.02);
  b.addBox(w - 0.2, h - 0.2, 0.08, 'metalDark', bx, by, bz, 0, rotY, 0, 1, 1, 1);

  // Carved arch surround frame & sill
  const [sx, sy, sz] = off(0, -h / 2 - 0.08, 0.12);
  b.addRoundedBox(w + 0.4, 0.22, 0.36, 0.04, 'sandTrim', sx, sy, sz, 0, rotY, 0, 3, 2);
  for (const side of [-1, 1]) {
    const [px, py, pz] = off(side * (w / 2 + 0.08), 0, 0.08);
    b.addRoundedBox(0.24, h, 0.24, 0.03, 'sandTrim', px, py, pz, 0, rotY, 0, 3, 2);
  }
  const [ax, ay, az] = off(0, h / 2 - 0.06, 0.08);
  b.addTorus(w * 0.48, 0.13, 8, 22, 'sandTrim', ax, ay, az, 0, rotY, 0, Math.PI);

  // Diagonal wooden lattice mullions
  for (let i = -2; i <= 2; i++) {
    const [lx, ly, lz] = off(i * 0.42, 0, 0.06);
    b.addBox(0.06, h - 0.24, 0.06, 'woodDark', lx, ly, lz, 0, rotY, 0, 1, 1, 1);
  }
  for (let j = -2; j <= 2; j++) {
    const [lx, ly, lz] = off(0, j * 0.5, 0.06);
    b.addBox(w - 0.2, 0.06, 0.06, 'woodDark', lx, ly, lz, 0, rotY, 0, 1, 1, 1);
  }
}

/**
 * Adds a hanging wrought-iron desert lantern with warm glowing amber glass globe.
 */
function addLantern(b: DetailMeshBuilder, x: number, y: number, z: number) {
  b.addCyl(0.04, 0.04, 0.45, 10, 'metalDark', x, y + 0.28, z);
  b.addCyl(0.2, 0.06, 0.16, 14, 'metalDark', x, y + 0.04, z);
  b.addSphere(0.16, 16, 12, 'lanternGlow', x, y - 0.16, z, 0.92, 1.18, 0.92);
  b.addTorus(0.18, 0.018, 8, 18, 'metalDark', x, y - 0.16, z, Math.PI / 2, 0, 0);
  b.addCyl(0.18, 0.05, 0.12, 12, 'metalDark', x, y - 0.36, z);
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2;
    b.addCyl(0.012, 0.012, 0.36, 6, 'metalDark', x + Math.cos(a) * 0.17, y - 0.16, z + Math.sin(a) * 0.17);
  }
}

/**
 * Adds a scalloped canvas market awning supported by timber poles and curved fabric drapes.
 */
function addMarketAwning(
  b: DetailMeshBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  rotX: number,
  matKey: 'awningCT' | 'awningT',
) {
  // Timber beams & cross rafters
  for (const sx of [-1, 1]) {
    b.addCyl(0.085, 0.095, d + 0.45, 10, 'woodDark', x + sx * (w / 2 - 0.1), y, z, Math.PI / 2 + rotX, 0, 0);
  }
  b.addCyl(0.075, 0.075, w + 0.35, 10, 'woodDark', x, y + Math.sin(rotX) * d * 0.48, z - Math.cos(rotX) * d * 0.48, 0, 0, Math.PI / 2);
  b.addCyl(0.075, 0.075, w + 0.35, 10, 'woodDark', x, y - Math.sin(rotX) * d * 0.48, z + Math.cos(rotX) * d * 0.48, 0, 0, Math.PI / 2);

  // Continuous striped canvas awning canopy with subtle woven sag (zero gaps!)
  const strips = 8;
  const sw = w / strips;
  for (let i = 0; i < strips; i++) {
    const lx = -w / 2 + (i + 0.5) * sw;
    const stripeMat = i % 2 === 0 ? matKey : 'sandbag';
    b.addRoundedBox(sw + 0.03, 0.09, d + 0.04, 0.02, stripeMat, x + lx, y, z, rotX, 0, 0, 2, 1);
    // Scalloped hanging front & back fringe tabs
    const fz = z + Math.cos(rotX) * (d / 2);
    const fy = y - Math.sin(rotX) * (d / 2) - 0.16;
    b.addCyl(sw * 0.48, sw * 0.48, 0.06, 12, stripeMat, x + lx, fy, fz, Math.PI / 2, 0, 0);
  }
}

/**
 * Adds a smooth ribbed dome minaret with carved drum base & gleaming brass crescent finial.
 */
function addDomeMinaret(b: DetailMeshBuilder, x: number, yBase: number, z: number) {
  // Carved octagonal stone drum collar
  b.addCyl(3.05, 3.15, 0.85, 32, 'sandTrim', x, yBase + 0.42, z);
  b.addTorus(3.12, 0.16, 12, 36, 'stoneDark', x, yBase + 0.88, z, Math.PI / 2, 0, 0);

  // Curved onion dome lathe profile (smooth 48-segment curve!)
  const dPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const ang = t * Math.PI * 0.5;
    const r = Math.cos(ang) * 2.95 * (1 + Math.sin(t * Math.PI) * 0.08);
    const y = yBase + 0.85 + Math.sin(ang) * 3.45;
    dPts.push(new THREE.Vector2(Math.max(0.02, r), y));
  }
  b.addLathe(dPts, 44, 'sandstone', x, 0, z);

  // Raised architectural ribs wrapping dome
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const rPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const ang = t * Math.PI * 0.5;
      const rr = Math.cos(ang) * 2.98 * (1 + Math.sin(t * Math.PI) * 0.08);
      rPts.push(new THREE.Vector3(x + Math.cos(a) * rr, yBase + 0.85 + Math.sin(ang) * 3.45, z + Math.sin(a) * rr));
    }
    b.addTube(rPts, 10, 0.075, 6, 'sandTrim');
  }

  // Brass spire + stacked spheres + crescent moon finial
  const fy = yBase + 4.35;
  b.addCyl(0.14, 0.24, 0.85, 16, 'brass', x, fy + 0.4, z);
  b.addSphere(0.32, 16, 12, 'brass', x, fy + 1.0, z);
  b.addSphere(0.22, 14, 10, 'brass', x, fy + 1.52, z);
  b.addCyl(0.05, 0.1, 1.35, 12, 'brass', x, fy + 2.2, z);
  b.addTorus(0.46, 0.09, 10, 24, 'brass', x, fy + 3.05, z, 0, 0.4, -0.5, Math.PI * 1.48);
}

/**
 * Builds the entire non-boxy Mirage courtyard architectural & prop enhancement layer (100,000+ triangles!)
 * batched into ~12 static meshes for ultra-fast rendering with zero collision changes.
 */
export function buildHighPolyMirageArena(isSoftwareGl = false): { group: THREE.Group; triangles: number } {
  const b = new DetailMeshBuilder();

  // 1. GRAND ROUNDED ARCHWAY PORTALS & VOUSSOIRS across Mid passages + grounded palace doorways on A/B walls
  addArchwayPortal(b, -11, 2.2, 1, 7.6, 2.4, 'z', 15, 0, false);
  addArchwayPortal(b, 11, 2.2, 1, 7.6, 2.4, 'z', 15, 0, false);
  addArchwayPortal(b, -26, 2.2, -18, 5.4, 2.2, 'x', 13, 0, true);
  addArchwayPortal(b, 26, 2.2, 18, 5.4, 2.2, 'x', 13, 0, true);
  addArchwayPortal(b, 0, 2.5, -27.2, 6.2, 1.0, 'x', 13, 1.6, false);
  addArchwayPortal(b, 0, 2.5, 27.2, 6.2, 1.0, 'x', 13, 1.6, false);

  // 2. FLUTED SANDSTONE COLUMNS (Mid, CT/T terraces, Site A/B landmarks)
  const columns: Array<[number, number, number, number, number]> = [
    [-6.2, 0, 4.5, 5.8, 0.72],
    [6.2, 0, -4.5, 5.8, 0.72],
    [30, 1.0, 8, 5.2, 0.88],
    [-16.8, 0, -8, 2.25, 0.48],
    [-16.8, 0, 10, 2.25, 0.48],
    [16.8, 0, -10, 2.25, 0.48],
    [16.8, 0, 8, 2.25, 0.48],
    [-10.2, 1.6, -27.2, 4.2, 0.46],
    [10.2, 1.6, -27.2, 4.2, 0.46],
    [-10.2, 1.6, 27.2, 4.2, 0.46],
    [10.2, 1.6, 27.2, 4.2, 0.46],
    [-3.2, 1.6, -27.2, 4.2, 0.44],
    [3.2, 1.6, -27.2, 4.2, 0.44],
    [-3.2, 1.6, 27.2, 4.2, 0.44],
    [3.2, 1.6, 27.2, 4.2, 0.44],
    [-21, 0, -12, 4.8, 0.46],
    [-21, 0, 4, 4.8, 0.46],
    [21, 0, -4, 4.8, 0.46],
    [21, 0, 12, 4.8, 0.46],
    [-13.5, 0, -34, 8.2, 0.62],
    [13.5, 0, 34, 8.2, 0.62],
  ];
  for (const [cx, cy, cz, ch, cr] of columns) {
    addFlutedColumn(b, cx, cy, cz, ch, cr, 12);
  }

  // 3. BEVELED WOODEN CRATE FRAMING & X-BRACES matching MAP_BOXES crates
  addCrateDetail(b, 16, 0, -26, 2.4, 1.6, 2.4);
  addCrateDetail(b, -16, 0, 26, 2.4, 1.6, 2.4);
  addCrateDetail(b, 1.9, 1.2, 0, 2.1, 1.15, 2.1);
  addCrateDetail(b, -28.2, 1.0, -3.5, 2.3, 2.0, 2.3);
  addCrateDetail(b, -25.8, 1.0, -4.2, 1.8, 1.15, 1.8);
  addCrateDetail(b, 28, 1.0, 3.2, 2.3, 2.0, 2.3);
  addCrateDetail(b, 25.6, 1.0, 4.8, 1.9, 1.15, 1.9);

  // 4. CORRUGATED STEEL OIL BARRELS clustered along walls, sites & Mid corners
  const barrels: Array<[number, number, number, 'barrelRed' | 'barrelBlue' | 'barrelOlive']> = [
    [-9.2, 0, -14.8, 'barrelRed'],
    [-8.4, 0, -15.3, 'barrelOlive'],
    [9.2, 0, 14.8, 'barrelBlue'],
    [8.4, 0, 15.3, 'barrelRed'],
    [-22.2, 1.0, -9.8, 'barrelBlue'],
    [-21.4, 1.0, -9.4, 'barrelOlive'],
    [22.2, 1.0, 9.8, 'barrelRed'],
    [21.4, 1.0, 9.4, 'barrelBlue'],
    [32.4, 1.0, -1.6, 'barrelOlive'],
    [32.9, 1.0, -0.8, 'barrelRed'],
    [-32.4, 1.0, 1.6, 'barrelBlue'],
    [-32.9, 1.0, 0.8, 'barrelOlive'],
    [-19.5, 0, -25.2, 'barrelBlue'],
    [19.5, 0, 25.2, 'barrelRed'],
    [-3.8, 0, -16.8, 'barrelOlive'],
    [3.8, 0, 16.8, 'barrelBlue'],
  ];
  for (const [bx, by, bz, mk] of barrels) {
    addOilBarrel(b, bx, by, bz, mk);
  }

  // 5. CURVED TERRACOTTA AMPHORAE / DESERT POTS
  const pots: Array<[number, number, number, number]> = [
    [-8.8, 1.6, -27.8, 1.15],
    [8.8, 1.6, -27.8, 0.95],
    [-8.8, 1.6, 27.8, 1.0],
    [8.8, 1.6, 27.8, 1.18],
    [-2.4, 1.2, -2.2, 0.9],
    [2.4, 1.2, 2.2, 0.82],
    [-12.6, 0, -4.4, 1.12],
    [12.6, 0, 4.4, 1.08],
    [-28.8, 1.0, 1.8, 1.05],
    [28.8, 1.0, -1.8, 1.05],
    [-14.5, 0, 13.8, 1.15],
    [14.5, 0, -13.8, 1.1],
    [-31.2, 0, -16.5, 1.25],
    [31.2, 0, 16.5, 1.22],
    [-20.4, 0, 15.2, 0.95],
    [20.4, 0, -15.2, 0.98],
    [-12.8, 0, -24.2, 1.1],
    [12.8, 0, 24.2, 1.12],
  ];
  for (const [px, py, pz, ps] of pots) {
    addAmphora(b, px, py, pz, ps);
  }

  // 6. TACTICAL CURVED SANDBAG BARRICADES along cover lines
  addSandbagStack(b, -5.4, 0, -14.7, 5, 3, 0);
  addSandbagStack(b, 5.4, 0, 14.7, 5, 3, 0);
  addSandbagStack(b, -24, 1.35, 14, 7, 2, 0);
  addSandbagStack(b, 24, 1.35, -14, 7, 2, 0);
  addSandbagStack(b, -6.2, 2.5, -27.2, 6, 2, 0);
  addSandbagStack(b, 6.2, 2.5, -27.2, 6, 2, 0);
  addSandbagStack(b, -6.2, 2.5, 27.2, 6, 2, 0);
  addSandbagStack(b, 6.2, 2.5, 27.2, 6, 2, 0);
  addSandbagStack(b, -1.6, 1.2, 2.8, 4, 2, 0.1);
  addSandbagStack(b, 1.6, 1.2, -2.8, 4, 2, -0.1);

  // 7. SCALLOPED MARKET AWNINGS replacing flat plane rectangles
  addMarketAwning(b, -22, 4.9, -12, 7.6, 4.4, -0.15, 'awningCT');
  addMarketAwning(b, 22, 4.9, 12, 7.6, 4.4, 0.15, 'awningT');
  addMarketAwning(b, -19.5, 4.2, -22, 5.8, 3.2, -0.12, 'awningT');
  addMarketAwning(b, 19.5, 4.2, 22, 5.8, 3.2, 0.12, 'awningCT');

  // 8. ORNATE MASHRABIYA LATTICE WINDOWS along perimeter courtyard & Mid walls
  for (const wx of [-28, -16, 0, 16, 28]) {
    addMashrabiyaWindow(b, wx, 6.4, -36.9, 0, 2.6, 3.1);
    addMashrabiyaWindow(b, wx, 6.4, 36.9, Math.PI, 2.6, 3.1);
  }
  for (const wz of [-24, -10, 10, 24]) {
    addMashrabiyaWindow(b, -36.9, 6.4, wz, Math.PI / 2, 2.6, 3.1);
    addMashrabiyaWindow(b, 36.9, 6.4, wz, -Math.PI / 2, 2.6, 3.1);
  }
  addMashrabiyaWindow(b, -9.85, 4.6, -9, Math.PI / 2, 2.1, 2.4);
  addMashrabiyaWindow(b, -9.85, 4.6, 11, Math.PI / 2, 2.1, 2.4);
  addMashrabiyaWindow(b, 9.85, 4.6, -9, -Math.PI / 2, 2.1, 2.4);
  addMashrabiyaWindow(b, 9.85, 4.6, 11, -Math.PI / 2, 2.1, 2.4);

  // 9. HANGING WROUGHT-IRON DESERT LANTERNS under Mid arches & spawn balconies
  for (const [lx, ly, lz] of [
    [-11, 3.9, 1],
    [11, 3.9, 1],
    [-6.2, 5.1, 4.5],
    [6.2, 5.1, -4.5],
    [-10.2, 5.0, -27.2],
    [10.2, 5.0, -27.2],
    [-10.2, 5.0, 27.2],
    [10.2, 5.0, 27.2],
    [0, 5.2, -27.2],
    [0, 5.2, 27.2],
    [-26, 3.8, -18],
    [26, 3.8, 18],
  ] as const) {
    addLantern(b, lx, ly, lz);
  }

  // 10. TALL CURVED DESERT PALM TREES framing the courtyard skyline
  const palms: Array<[number, number, number, number, number, number]> = [
    [-33.5, 0, -29.5, 13.5, 2.2, 1.4],
    [33.5, 0, -29.5, 12.2, -1.8, 1.8],
    [-33.5, 0, 29.5, 14.0, 2.0, -1.6],
    [33.5, 0, 29.5, 12.8, -2.1, -1.3],
    [-24, 0, -41.5, 16.5, 1.6, 2.2],
    [24, 0, 41.5, 17.0, -1.6, -2.2],
    [0, 0, -42.5, 15.8, -1.2, 1.8],
    [0, 0, 42.5, 16.2, 1.4, -1.9],
    [-42.5, 0, -14, 15.4, 2.1, 0.9],
    [42.5, 0, 14, 15.9, -2.0, -1.1],
  ];
  for (const [tx, ty, tz, th, lx, lz] of palms) {
    addPalmTree(b, tx, ty, tz, th, lx, lz);
  }

  // 11. SMOOTH RIBBED DOME MINARETS with gleaming brass crescent finials on spawn landmark towers
  addDomeMinaret(b, -16, 13.1, -32);
  addDomeMinaret(b, 16, 13.1, 32);

  // 12. MOULDED BEVELED CORNICE CAPS & STAIR NOSINGS along courtyard walls & spawn terraces
  for (let x = -36; x <= 36; x += 6) {
    b.addRoundedBox(1.8, 0.72, 2.85, 0.08, 'sandTrim', x, 10.95, -38, 0, 0, 0, 3, 2);
    b.addRoundedBox(1.8, 0.72, 2.85, 0.08, 'sandTrim', x, 10.95, 38, 0, 0, 0, 3, 2);
  }
  for (let z = -34; z <= 34; z += 6) {
    b.addRoundedBox(2.85, 0.72, 1.8, 0.08, 'sandTrim', -38, 10.95, z, 0, 0, 0, 3, 2);
    b.addRoundedBox(2.85, 0.72, 1.8, 0.08, 'sandTrim', 38, 10.95, z, 0, 0, 0, 3, 2);
  }
  // Curved parapet cap mouldings on CT & T spawn balconies
  for (const sz of [-27.2, 27.2]) {
    for (const sx of [-6.2, 6.2]) {
      b.addRoundedBox(6.2, 0.16, 0.78, 0.04, 'sandTrim', sx, 2.54, sz, 0, 0, 0, 3, 2);
    }
  }
  // Rounded bronze handrail posts along West Catwalk & East Apartments
  for (let rz = -9; rz <= 11; rz += 2.5) {
    b.addCyl(0.055, 0.065, 0.85, 10, 'metalDark', -14.8, 3.05, rz);
    b.addSphere(0.075, 10, 8, 'brass', -14.8, 3.5, rz);
    b.addCyl(0.055, 0.065, 0.85, 10, 'metalDark', 14.8, 3.05, rz - 2);
    b.addSphere(0.075, 10, 8, 'brass', 14.8, 3.5, rz - 2);
  }

  const pbr = getArenaPbrTextures();
  const materials: Record<string, THREE.Material> = {
    sandstone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr?.sandstoneColor ?? undefined,
      bumpMap: pbr?.sandstoneBump ?? undefined,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.75,
    }),
    sandTrim: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr?.sandTrimColor ?? undefined,
      bumpMap: pbr?.sandstoneBump ?? undefined,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.85,
    }),
    stoneDark: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr?.stoneDarkColor ?? undefined,
      bumpMap: pbr?.sandstoneBump ?? undefined,
      bumpScale: 0.065,
      roughness: 0.86,
      metalness: 0.05,
      envMapIntensity: 0.78,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0xd4ad88,
      map: pbr?.woodColor ?? undefined,
      bumpMap: pbr?.woodBump ?? undefined,
      bumpScale: 0.06,
      roughness: 0.76,
      metalness: 0.05,
      envMapIntensity: 0.9,
    }),
    metalDark: new THREE.MeshStandardMaterial({
      color: 0x262b33,
      bumpMap: pbr?.metalBump ?? undefined,
      bumpScale: 0.025,
      roughness: 0.36,
      metalness: 0.84,
      envMapIntensity: 1.45,
    }),
    brass: new THREE.MeshPhysicalMaterial({
      color: 0xdfaf4c,
      bumpMap: pbr?.metalBump ?? undefined,
      bumpScale: 0.015,
      roughness: 0.18,
      metalness: 0.96,
      clearcoat: 0.78,
      envMapIntensity: 1.85,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0xf4e4d4,
      map: pbr?.terracottaColor ?? undefined,
      bumpMap: pbr?.terracottaBump ?? undefined,
      bumpScale: 0.048,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.9,
    }),
    sandbag: new THREE.MeshStandardMaterial({
      color: 0xeadec6,
      map: pbr?.burlapColor ?? undefined,
      bumpMap: pbr?.burlapBump ?? undefined,
      bumpScale: 0.045,
      roughness: 0.94,
      metalness: 0.01,
    }),
    barrelRed: new THREE.MeshStandardMaterial({
      color: 0xa23028,
      bumpMap: pbr?.metalBump ?? undefined,
      bumpScale: 0.025,
      roughness: 0.42,
      metalness: 0.64,
      envMapIntensity: 1.35,
    }),
    barrelBlue: new THREE.MeshStandardMaterial({
      color: 0x285a88,
      bumpMap: pbr?.metalBump ?? undefined,
      bumpScale: 0.025,
      roughness: 0.42,
      metalness: 0.64,
      envMapIntensity: 1.35,
    }),
    barrelOlive: new THREE.MeshStandardMaterial({
      color: 0x4f6138,
      bumpMap: pbr?.metalBump ?? undefined,
      bumpScale: 0.025,
      roughness: 0.48,
      metalness: 0.52,
      envMapIntensity: 1.2,
    }),
    awningCT: new THREE.MeshStandardMaterial({
      color: 0x2d6490,
      map: pbr?.burlapColor ?? undefined,
      bumpMap: pbr?.burlapBump ?? undefined,
      bumpScale: 0.032,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    awningT: new THREE.MeshStandardMaterial({
      color: 0xb85232,
      map: pbr?.burlapColor ?? undefined,
      bumpMap: pbr?.burlapBump ?? undefined,
      bumpScale: 0.032,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    palmBark: new THREE.MeshStandardMaterial({
      color: 0xdcc4aa,
      map: pbr?.barkColor ?? undefined,
      bumpMap: pbr?.barkBump ?? undefined,
      bumpScale: 0.075,
      roughness: 0.94,
      metalness: 0.02,
    }),
    palmLeaf: new THREE.MeshStandardMaterial({
      color: 0xdcf0d0,
      map: pbr?.leafColor ?? undefined,
      bumpMap: pbr?.leafBump ?? undefined,
      bumpScale: 0.025,
      roughness: 0.68,
      metalness: 0.03,
      side: THREE.DoubleSide,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffd888,
      emissive: new THREE.Color(0xff9f2e),
      emissiveIntensity: 2.2,
      roughness: 0.16,
    }),
  };

  // Fallback flat tint colors when running in Node/SSR without DOM canvas
  if (!pbr) {
    (materials.sandstone as THREE.MeshStandardMaterial).color.setHex(0xd9b68b);
    (materials.sandTrim as THREE.MeshStandardMaterial).color.setHex(0xc29868);
    (materials.stoneDark as THREE.MeshStandardMaterial).color.setHex(0x8b6a48);
    (materials.woodDark as THREE.MeshStandardMaterial).color.setHex(0x5c3a21);
    (materials.terracotta as THREE.MeshStandardMaterial).color.setHex(0xb85e3c);
    (materials.sandbag as THREE.MeshStandardMaterial).color.setHex(0xb8a382);
    (materials.palmBark as THREE.MeshStandardMaterial).color.setHex(0x735235);
    (materials.palmLeaf as THREE.MeshStandardMaterial).color.setHex(0x3b6e32);
  }

  const uvScaleByMat: Record<string, number> = {
    sandstone: 0.24,
    sandTrim: 0.28,
    stoneDark: 0.28,
    woodDark: 0.42,
    terracotta: 0.72,
    sandbag: 0.85,
    awningCT: 0.48,
    awningT: 0.48,
    palmBark: 0.42,
  };

  const triangles = b.getTriangleCount();
  const group = new THREE.Group();
  const compiled = b.compileBuckets();
  for (const [key, geo] of Object.entries(compiled)) {
    const mat = materials[key];
    if (!mat) continue;
    const uvScale = uvScaleByMat[key];
    if (uvScale) {
      applyWorldBoxUVs(geo, uvScale);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !isSoftwareGl && key !== 'lanternGlow';
    mesh.receiveShadow = key !== 'lanternGlow';
    group.add(mesh);
  }
  return { group, triangles };
}
