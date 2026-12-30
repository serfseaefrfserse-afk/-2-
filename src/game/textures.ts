import * as THREE from 'three';

export interface MapMaterialSet {
  sandstone: THREE.MeshStandardMaterial;
  sandstoneFloor: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  tapestryBlue: THREE.MeshStandardMaterial;
  tapestryRed: THREE.MeshStandardMaterial;
  siteA: THREE.MeshStandardMaterial;
  siteB: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  wallAoStrip: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function createSandstoneTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);

  ctx.fillStyle = '#b48756';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, 512, 512);

  // Carved sun-baked Mirage ashlar stone blocks with strong depth contrast
  const rows = 8;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const offset = (r % 2) * 64;
    for (let x = offset - 128; x < 512; x += 128) {
      const tint = (Math.random() - 0.5) * 34;
      const red = Math.min(220, Math.max(122, 184 + tint));
      const grn = Math.min(182, Math.max(96, 144 + tint * 0.88));
      const blu = Math.min(138, Math.max(66, 98 + tint * 0.72));
      ctx.fillStyle = `rgb(${red}, ${grn}, ${blu})`;
      ctx.fillRect(x + 3, y + 3, 122, rh - 6);

      // Sunlit top bevel
      ctx.fillStyle = 'rgba(255, 232, 192, 0.25)';
      ctx.fillRect(x + 3, y + 3, 122, 5);
      // Lower shadow ledge
      ctx.fillStyle = 'rgba(48, 30, 16, 0.42)';
      ctx.fillRect(x + 3, y + rh - 8, 122, 5);

      // Chipped stone pitting
      if (Math.random() > 0.35) {
        ctx.fillStyle = 'rgba(62, 42, 24, 0.24)';
        ctx.fillRect(x + 12 + Math.random() * 88, y + 10 + Math.random() * 38, 14, 6);
      }

      const bv = Math.floor(158 + (Math.random() - 0.5) * 44);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 4, y + 4, 120, rh - 8);
    }

    // Deep recessed mortar lines
    ctx.fillStyle = 'rgba(48, 32, 18, 0.78)';
    ctx.fillRect(0, y - 2, 512, 5);
    bctx.fillStyle = '#141414';
    bctx.fillRect(0, y - 3, 512, 7);

    for (let x = offset; x < 512; x += 128) {
      ctx.fillStyle = 'rgba(48, 32, 18, 0.72)';
      ctx.fillRect(x - 2, y, 5, rh);
      bctx.fillStyle = '#181818';
      bctx.fillRect(x - 3, y, 7, rh);
    }
  }

  // Heavy sandstone mineral grain
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = Math.random();
    const s = v > 0.88 ? 3 : 2;
    ctx.fillStyle = v > 0.5 ? 'rgba(246,220,180,0.22)' : 'rgba(68,44,24,0.28)';
    ctx.fillRect(x, y, s, s);
    bctx.fillStyle = v > 0.5 ? 'rgba(230,230,230,0.25)' : 'rgba(32,32,32,0.32)';
    bctx.fillRect(x, y, s, s);
  }

  // Strong bottom ambient occlusion grime
  const aoGrad = ctx.createLinearGradient(0, 340, 0, 512);
  aoGrad.addColorStop(0, 'rgba(38, 24, 12, 0)');
  aoGrad.addColorStop(1, 'rgba(32, 20, 10, 0.62)');
  ctx.fillStyle = aoGrad;
  ctx.fillRect(0, 340, 512, 172);

  // Subtle upper cornice shade
  const topGrad = ctx.createLinearGradient(0, 0, 0, 62);
  topGrad.addColorStop(0, 'rgba(42, 28, 16, 0.32)');
  topGrad.addColorStop(1, 'rgba(42, 28, 16, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 512, 62);

  return {
    map: configureTex(c, 2, 1, true, maxAniso),
    bump: configureTex(bc, 2, 1, false, maxAniso),
  };
}

function createDesertFloorTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);

  ctx.fillStyle = '#a98a63';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Aged Mediterranean travertine courtyard paving stones
  const step = 128;
  for (let row = 0; row < 4; row++) {
    const y = row * step;
    const xOff = (row % 2) * 64;
    for (let x = xOff - 128; x < 512; x += step) {
      const shade = Math.floor((Math.random() - 0.5) * 32);
      ctx.fillStyle = `rgb(${172 + shade}, ${142 + shade * 0.88}, ${104 + shade * 0.72})`;
      ctx.fillRect(x + 3, y + 3, step - 6, step - 6);

      // Sunlit edge catchlight on stone slab
      ctx.fillStyle = 'rgba(255, 238, 206, 0.16)';
      ctx.fillRect(x + 3, y + 3, step - 6, 4);

      // Natural stone cracks
      if (Math.random() > 0.3) {
        ctx.strokeStyle = 'rgba(54, 38, 22, 0.45)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const cx = x + 18 + Math.random() * 88;
        const cy = y + 18 + Math.random() * 88;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (Math.random() - 0.5) * 52, cy + (Math.random() - 0.5) * 52);
        ctx.stroke();
      }

      // Dark gritty sand-filled grout lines
      ctx.strokeStyle = 'rgba(62, 44, 28, 0.68)';
      ctx.lineWidth = 5;
      ctx.strokeRect(x, y, step, step);
      bctx.strokeStyle = '#1d1d1d';
      bctx.lineWidth = 7;
      bctx.strokeRect(x, y, step, step);
    }
  }

  // Wind-swept sand drifts & dusty foot traffic mottling
  for (let i = 0; i < 22; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 28 + Math.random() * 72;
    const light = i % 2 === 0;
    const g = ctx.createRadialGradient(px, py, 4, px, py, rx);
    g.addColorStop(0, light ? 'rgba(218, 186, 138, 0.28)' : 'rgba(92, 66, 40, 0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rx, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp cobblestone grain
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const light = Math.random() > 0.5;
    ctx.fillStyle = light ? 'rgba(244,224,186,0.2)' : 'rgba(64,46,28,0.28)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = light ? 'rgba(215,215,215,0.24)' : 'rgba(38,38,38,0.28)';
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: configureTex(c, 16, 16, true, maxAniso),
    bump: configureTex(bc, 16, 16, false, maxAniso),
  };
}

function createPlasterTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#cfba9b';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#858585';
  bctx.fillRect(0, 0, 512, 512);

  // Subtle trowel stucco texture
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const l = Math.random() > 0.48;
    ctx.fillStyle = l ? 'rgba(255,244,224,0.2)' : 'rgba(116,86,58,0.22)';
    ctx.fillRect(x, y, 4, 2);
    bctx.fillStyle = l ? 'rgba(195,195,195,0.25)' : 'rgba(60,60,60,0.25)';
    bctx.fillRect(x, y, 4, 2);
  }

  // Exposed broken terracotta brick patches peeking through peeling plaster
  const patchCoords = [[86, 286], [362, 198]];
  for (const [px, py] of patchCoords) {
    ctx.fillStyle = '#8c4b32';
    ctx.fillRect(px, py, 74, 48);
    ctx.strokeStyle = 'rgba(42, 22, 12, 0.72)';
    ctx.lineWidth = 2.5;
    for (let by = py; by <= py + 48; by += 12) {
      ctx.beginPath(); ctx.moveTo(px, by); ctx.lineTo(px + 74, by); ctx.stroke();
    }
    for (let bx = px; bx < px + 74; bx += 24) {
      ctx.beginPath(); ctx.moveTo(bx, py); ctx.lineTo(bx, py + 48); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(218, 200, 168, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px - 1, py - 1, 76, 50);
    bctx.fillStyle = '#383838';
    bctx.fillRect(px, py, 74, 48);
  }

  // Richer stone dado course at wall bottom
  ctx.fillStyle = '#997b56';
  ctx.fillRect(0, 386, 512, 126);
  ctx.fillStyle = 'rgba(42, 28, 16, 0.72)';
  ctx.fillRect(0, 382, 512, 6);
  for (let x = 0; x < 512; x += 85) {
    ctx.fillRect(x, 386, 4, 126);
  }

  // Heavy bottom ambient occlusion grime
  const grad = ctx.createLinearGradient(0, 340, 0, 512);
  grad.addColorStop(0, 'rgba(40,26,14,0)');
  grad.addColorStop(1, 'rgba(30,18,10,0.68)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 340, 512, 172);

  // Ornate Mirage terracotta, cobalt & brass Moorish geometric frieze
  ctx.fillStyle = '#8b3a22';
  ctx.fillRect(0, 48, 512, 22);
  ctx.fillStyle = '#1b3f5e';
  ctx.fillRect(0, 74, 512, 12);
  ctx.fillStyle = '#d4a64a';
  ctx.fillRect(0, 70, 512, 4);
  ctx.fillStyle = '#e7d5b5';
  for (let x = 16; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 51);
    ctx.lineTo(x + 9, 59);
    ctx.lineTo(x, 67);
    ctx.lineTo(x - 9, 59);
    ctx.closePath();
    ctx.fill();
  }

  // Deep rainwater streaks beneath frieze
  for (let i = 0; i < 18; i++) {
    const sx = Math.random() * 512;
    const sg = ctx.createLinearGradient(0, 86, 0, 210);
    sg.addColorStop(0, 'rgba(56, 40, 24, 0.28)');
    sg.addColorStop(1, 'rgba(56, 40, 24, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 86, 8 + Math.random() * 18, 124);
  }

  return {
    map: configureTex(c, 1.5, 1, true, maxAniso),
    bump: configureTex(bc, 1.5, 1, false, maxAniso),
  };
}

function createConcreteTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#7e8690';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const l = Math.random() > 0.5;
    ctx.fillStyle = l ? 'rgba(220,228,236,0.14)' : 'rgba(26,30,36,0.24)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = l ? 'rgba(195,195,195,0.18)' : 'rgba(55,55,55,0.22)';
    bctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(26,30,38,0.6)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 508, 508);
  ctx.beginPath();
  ctx.moveTo(256, 0); ctx.lineTo(256, 512);
  ctx.moveTo(0, 256); ctx.lineTo(512, 256);
  ctx.stroke();

  bctx.strokeStyle = '#181818';
  bctx.lineWidth = 6;
  bctx.strokeRect(2, 2, 508, 508);
  bctx.beginPath();
  bctx.moveTo(256, 0); bctx.lineTo(256, 512);
  bctx.moveTo(0, 256); bctx.lineTo(512, 256);
  bctx.stroke();

  // Dusty sand bottom edge
  const g = ctx.createLinearGradient(0, 420, 0, 512);
  g.addColorStop(0, 'rgba(154, 126, 88, 0)');
  g.addColorStop(1, 'rgba(128, 98, 66, 0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 420, 512, 92);

  return {
    map: configureTex(c, 2, 2, true, maxAniso),
    bump: configureTex(bc, 2, 2, false, maxAniso),
  };
}

function createWoodCrateTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [bc, bctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#7c522c';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#8e8e8e';
  bctx.fillRect(0, 0, 512, 512);

  const plankCount = 6;
  const ph = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * ph;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92,56,24,0.45)' : 'rgba(152,106,58,0.34)';
    ctx.fillRect(0, y, 512, ph - 3);
    for (let g = 0; g < 16; g++) {
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(42,24,10,0.32)' : 'rgba(196,152,98,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const gy = y + 4 + (g / 16) * (ph - 8);
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + (Math.random() - 0.5) * 6, 340, gy + (Math.random() - 0.5) * 6, 512, gy);
      ctx.stroke();
    }
    ctx.fillStyle = '#1f1208';
    ctx.fillRect(0, y, 512, 5);
    bctx.fillStyle = '#141414';
    bctx.fillRect(0, y, 512, 7);
  }

  ctx.beginPath();
  ctx.moveTo(36, 36);
  ctx.lineTo(476, 476);
  ctx.strokeStyle = '#533519';
  ctx.lineWidth = 44;
  ctx.stroke();

  ctx.strokeStyle = '#472c14';
  ctx.lineWidth = 48;
  ctx.strokeRect(24, 24, 464, 464);

  // Dark forged iron corner straps + rivets
  ctx.fillStyle = '#242930';
  const b = 42;
  const corners = [[0, 0], [512 - b, 0], [0, 512 - b], [512 - b, 512 - b]];
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx, cy, b, b);
    ctx.fillStyle = '#6c7785';
    ctx.beginPath(); ctx.arc(cx + 10, cy + 10, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + b - 10, cy + b - 10, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#242930';
  }

  // Cargo stencil
  ctx.fillStyle = 'rgba(22, 16, 10, 0.58)';
  ctx.font = 'bold 44px Barlow Condensed, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('7.62 · MIRAGE', 256, 128);

  return {
    map: configureTex(c, 1, 1, true, maxAniso),
    bump: configureTex(bc, 1, 1, false, maxAniso),
  };
}

function createTapestryTexture(primary: string, accent: string, maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, 216, 472);
  ctx.strokeStyle = '#f2dfc0';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 184, 440);

  // Geometric diamond motifs
  for (let y = 110; y <= 400; y += 96) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(128, y - 34);
    ctx.lineTo(176, y);
    ctx.lineTo(128, y + 34);
    ctx.lineTo(80, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2dfc0';
    ctx.beginPath();
    ctx.moveTo(128, y - 14);
    ctx.lineTo(148, y);
    ctx.lineTo(128, y + 14);
    ctx.lineTo(108, y);
    ctx.closePath();
    ctx.fill();
  }
  // Bottom gold fringes
  ctx.fillStyle = '#d4a64a';
  for (let x = 8; x < 256; x += 14) {
    ctx.fillRect(x, 488, 6, 24);
  }
  return configureTex(c, 1, 1, true, maxAniso);
}

function createBrushedMetalTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#474f59';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = (Math.random() - 0.5) * 26;
    ctx.fillStyle = `rgba(${90 + shade}, ${98 + shade}, ${108 + shade}, 0.48)`;
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.strokeStyle = 'rgba(18,22,28,0.55)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 252, 252);
  return configureTex(c, 1, 1, true, maxAniso);
}

function createSiteDecal(label: 'A' | 'B', maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#c43120';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 220, 220);

  ctx.fillStyle = 'rgba(196, 49, 32, 0.24)';
  ctx.fillRect(26, 26, 204, 204);

  ctx.fillStyle = '#c43120';
  ctx.font = 'bold 148px Barlow Condensed, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 136);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createContactShadowTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createWallAoStripTexture() {
  const [c, ctx] = makeCanvas(16, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(20, 14, 8, 0.48)');
  g.addColorStop(0.35, 'rgba(20, 14, 8, 0.2)');
  g.addColorStop(1, 'rgba(20, 14, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  return new THREE.CanvasTexture(c);
}

export function createMapMaterials(renderer: THREE.WebGLRenderer): MapMaterialSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const sand = createSandstoneTextures(maxAniso);
  const floor = createDesertFloorTextures(maxAniso);
  const plasterTex = createPlasterTextures(maxAniso);
  const concreteTex = createConcreteTextures(maxAniso);
  const woodTex = createWoodCrateTextures(maxAniso);
  const metalTex = createBrushedMetalTexture(maxAniso);
  const tapBlue = createTapestryTexture('#1c3c5a', '#c99438', maxAniso);
  const tapRed = createTapestryTexture('#7c2c20', '#d9a441', maxAniso);
  const siteATex = createSiteDecal('A', maxAniso);
  const siteBTex = createSiteDecal('B', maxAniso);
  const shadowTex = createContactShadowTexture();
  const aoTex = createWallAoStripTexture();

  const textures = [
    sand.map, sand.bump,
    floor.map, floor.bump,
    plasterTex.map, plasterTex.bump,
    concreteTex.map, concreteTex.bump,
    woodTex.map, woodTex.bump,
    metalTex, tapBlue, tapRed,
    siteATex, siteBTex, shadowTex, aoTex,
  ];

  const sandstone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sand.map,
    bumpMap: sand.bump,
    bumpScale: 0.16,
    roughness: 0.88,
    metalness: 0.04,
  });

  const sandstoneFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floor.map,
    bumpMap: floor.bump,
    bumpScale: 0.1,
    roughness: 0.9,
    metalness: 0.02,
  });

  const plaster = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plasterTex.map,
    bumpMap: plasterTex.bump,
    bumpScale: 0.09,
    roughness: 0.85,
    metalness: 0.02,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: concreteTex.map,
    bumpMap: concreteTex.bump,
    bumpScale: 0.11,
    roughness: 0.8,
    metalness: 0.08,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodTex.map,
    bumpMap: woodTex.bump,
    bumpScale: 0.1,
    roughness: 0.78,
    metalness: 0.06,
  });

  const metal = new THREE.MeshStandardMaterial({
    color: 0xc2ccd6,
    map: metalTex,
    roughness: 0.36,
    metalness: 0.74,
  });

  const trim = new THREE.MeshStandardMaterial({
    color: 0x52331f,
    roughness: 0.74,
    metalness: 0.1,
  });

  const tapestryBlue = new THREE.MeshStandardMaterial({
    map: tapBlue,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });

  const tapestryRed = new THREE.MeshStandardMaterial({
    map: tapRed,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });

  const siteA = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: siteATex,
    transparent: true,
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const siteB = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: siteBTex,
    transparent: true,
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });

  const wallAoStrip = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const materials = [
    sandstone, sandstoneFloor, plaster, concrete, wood, metal, trim,
    tapestryBlue, tapestryRed, siteA, siteB, contactShadow, wallAoStrip,
  ];

  return {
    sandstone,
    sandstoneFloor,
    plaster,
    concrete,
    wood,
    metal,
    trim,
    tapestryBlue,
    tapestryRed,
    siteA,
    siteB,
    contactShadow,
    wallAoStrip,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
