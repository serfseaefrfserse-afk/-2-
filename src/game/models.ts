import * as THREE from 'three';
import { getDetailTextures } from './detailTextures';
import {
  buildHighPolyBalisongBladeBuckets,
  buildHighPolyBalisongHandleBuckets,
  buildHighPolyDroneBuckets,
  buildHighPolyFixedKnifeBuckets,
  buildHighPolyFlipBladeBuckets,
  buildHighPolyFlipHandleBuckets,
  buildHighPolyGrenadeBuckets,
  buildHighPolyGunDetailOverlay,
  buildHighPolyHandsBuckets,
  buildHighPolySingleHandBuckets,
  getHighPolyOperatorBuckets,
  instantiateCompiled,
} from './highPolyModels';
import { GrenadeType, KnifeModelId, SkinDef, Team, WeaponId } from './types';
import { WEAPONS } from './weapons';

const skinTexCache = new Map<string, THREE.CanvasTexture>();
let akWoodCache: { tex: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;
let sharedMuzzleFlashAssets: { mat: THREE.MeshBasicMaterial; planeGeo: THREE.PlaneGeometry; spikeGeo: THREE.PlaneGeometry } | null = null;
const sharedHandMatsCache = new Map<boolean, Record<string, THREE.Material>>();
const sharedOperatorMatsCache = new Map<Team, Record<string, THREE.Material>>();
let sharedOperatorProxyAssets: {
  contactShadowGeo: THREE.CircleGeometry;
  invulnGeo: THREE.CylinderGeometry;
  invulnMat: THREE.MeshBasicMaterial;
} | null = null;

function getAkWoodTextures(): { tex: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (akWoodCache) return akWoodCache;
  const wc = document.createElement('canvas');
  wc.width = 256;
  wc.height = 128;
  const wctx = wc.getContext('2d')!;
  const wb = document.createElement('canvas');
  wb.width = 256;
  wb.height = 128;
  const wbctx = wb.getContext('2d')!;
  wctx.fillStyle = '#7e3f1b';
  wctx.fillRect(0, 0, 256, 128);
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 3) {
    const dark = y % 6 === 0;
    const sway = Math.sin(y * 0.14) * 8;
    wctx.strokeStyle = dark ? 'rgba(38,14,4,0.44)' : 'rgba(196,120,56,0.28)';
    wctx.lineWidth = dark ? 2.2 : 1.6;
    wctx.beginPath();
    wctx.moveTo(0, y);
    wctx.bezierCurveTo(86, y + sway, 170, y - sway, 256, y);
    wctx.stroke();
    wbctx.strokeStyle = dark ? '#585858' : '#a8a8a8';
    wbctx.lineWidth = 2;
    wbctx.beginPath();
    wbctx.moveTo(0, y);
    wbctx.bezierCurveTo(86, y + sway, 170, y - sway, 256, y);
    wbctx.stroke();
  }
  const tex = new THREE.CanvasTexture(wc);
  tex.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(wb);
  akWoodCache = { tex, bump };
  return akWoodCache;
}

function getSharedOperatorProxyAssets() {
  if (sharedOperatorProxyAssets) return sharedOperatorProxyAssets;
  sharedOperatorProxyAssets = {
    contactShadowGeo: new THREE.CircleGeometry(0.6, 20),
    invulnGeo: new THREE.CylinderGeometry(0.56, 0.56, 2.1, 14),
    invulnMat: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      wireframe: true,
      depthWrite: false,
    }),
  };
  return sharedOperatorProxyAssets;
}

/**
 * Generates (and caches) a crisp 512x256 procedural skin CanvasTexture so CS2 skins (Asiimov, Fade, Doppler, Tiger, Redline)
 * look razor-sharp on first-person weapons and knives without rebuilding canvases on every equip.
 */
function createSkinTexture(skin: SkinDef): THREE.CanvasTexture {
  const key = skin.id;
  const cached = skinTexCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);

  if (skin.pattern === 'fade' || skin.pattern === 'doppler' || skin.pattern === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, 256, 128);
    g.addColorStop(0, skin.primaryColor);
    g.addColorStop(0.55, skin.secondaryColor);
    g.addColorStop(1, skin.accentColor);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    if (skin.pattern === 'doppler') {
      ctx.globalAlpha = 0.25;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? skin.accentColor : skin.primaryColor;
        ctx.beginPath();
        ctx.ellipse(40 + i * 42, 64 + Math.sin(i * 1.4) * 28, 38, 22, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  } else if (skin.pattern === 'asimov') {
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(110, 0);
    ctx.lineTo(68, 128);
    ctx.lineTo(0, 128);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(118, 0);
    ctx.lineTo(148, 0);
    ctx.lineTo(106, 128);
    ctx.lineTo(76, 128);
    ctx.fill();
    ctx.fillRect(190, 18, 46, 18);
  } else if (skin.pattern === 'tiger') {
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 10;
    for (let x = -20; x < 280; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + 14, 64, x - 8, 128);
      ctx.stroke();
    }
  } else if (skin.pattern === 'stripe') {
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 56, 256, 12);
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 72, 256, 56);
  } else if (skin.pattern === 'crimson') {
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 22, 0);
      ctx.lineTo(128, 64);
      ctx.lineTo(256 - i * 18, 128);
      ctx.stroke();
    }
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 64, 42, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, 256, 128);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  skinTexCache.set(key, tex);
  return tex;
}

export interface ViewModelRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Group;
  slideOrBolt?: THREE.Object3D;
  magazine?: THREE.Object3D;
  knifePivot?: THREE.Group;
  handPivot?: THREE.Group;
  butterflyHandle?: THREE.Object3D;
  butterflyHandle2?: THREE.Object3D;
  flipBladePivot?: THREE.Group;
  fingerRingPivot?: THREE.Group;
  grenadePivot?: THREE.Group;
  grenadeRightHand?: THREE.Group;
  grenadeLeftHand?: THREE.Group;
  grenadePinRing?: THREE.Group;
  grenadeSpoon?: THREE.Group;
  radarDot?: THREE.Mesh;
  lockLed?: THREE.Mesh;
  flameMesh?: THREE.Object3D;
  kind: 'gun' | 'knife' | 'grenade' | 'drone_remote';
}

function makeSkinMat(baseColor: string, metalness: number, roughness: number, skin?: SkinDef, isBlade = false): THREE.Material {
  const dt = getDetailTextures();
  if (skin) {
    if (isBlade) {
      return new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: createSkinTexture(skin),
        bumpMap: dt.bladeBrushBump,
        bumpScale: 0.008,
        metalness: Math.min(0.98, Math.max(0.68, skin.metalness + 0.08)),
        roughness: Math.max(0.08, skin.roughness - 0.06),
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.55,
        emissive: new THREE.Color(skin.primaryColor),
        emissiveIntensity: 0.05,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createSkinTexture(skin),
      metalness: Math.min(0.94, Math.max(0.45, skin.metalness + 0.08)),
      roughness: Math.max(0.12, skin.roughness - 0.06),
      envMapIntensity: 1.25,
      emissive: new THREE.Color(skin.primaryColor),
      emissiveIntensity: 0.05,
    });
  }
  if (isBlade) {
    return new THREE.MeshPhysicalMaterial({
      color: baseColor,
      bumpMap: dt.bladeBrushBump,
      bumpScale: 0.009,
      metalness: Math.max(0.94, metalness),
      roughness: Math.min(0.16, roughness),
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.55,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: baseColor,
    metalness,
    roughness,
    envMapIntensity: 1.15,
  });
}

function buildFirstPersonHands(sleeveColor = 0x26313c, showLeft = true): THREE.Group {
  const isCT = sleeveColor !== 0x7b5636;
  const buckets = buildHighPolyHandsBuckets(isCT, showLeft);
  let mats = sharedHandMatsCache.get(isCT);
  if (!mats) {
    const dt = getDetailTextures();
    mats = {
      glove: new THREE.MeshStandardMaterial({
        color: isCT ? 0xdde6f0 : 0xd6bfa2,
        map: dt.gloveTex,
        bumpMap: dt.gloveBump,
        bumpScale: 0.014,
        roughness: 0.64,
        metalness: 0.2,
      }),
      knuckle: new THREE.MeshPhysicalMaterial({
        color: isCT ? 0x232b36 : 0x382e26,
        roughness: 0.34,
        metalness: 0.68,
        clearcoat: 0.38,
      }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc89570, roughness: 0.66, metalness: 0.02 }),
      sleeve: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: isCT ? dt.ctFabric : dt.tFabric,
        bumpMap: dt.fabricBump,
        bumpScale: 0.016,
        roughness: 0.88,
        metalness: 0.03,
      }),
      cuff: new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.8, metalness: 0.12 }),
      watchMetal: new THREE.MeshStandardMaterial({ color: 0x8793a3, roughness: 0.24, metalness: 0.9 }),
      watchFace: new THREE.MeshBasicMaterial({ color: 0x10b981 }),
    };
    sharedHandMatsCache.set(isCT, mats);
  }

  return instantiateCompiled(buckets, mats, false);
}

function getSharedHandMats(isCT: boolean): Record<string, THREE.Material> {
  let mats = sharedHandMatsCache.get(isCT);
  if (!mats) {
    const dt = getDetailTextures();
    mats = {
      glove: new THREE.MeshStandardMaterial({
        color: isCT ? 0xdde6f0 : 0xd6bfa2,
        map: dt.gloveTex,
        bumpMap: dt.gloveBump,
        bumpScale: 0.014,
        roughness: 0.64,
        metalness: 0.2,
      }),
      knuckle: new THREE.MeshPhysicalMaterial({
        color: isCT ? 0x232b36 : 0x382e26,
        roughness: 0.34,
        metalness: 0.68,
        clearcoat: 0.38,
      }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc89570, roughness: 0.66, metalness: 0.02 }),
      sleeve: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: isCT ? dt.ctFabric : dt.tFabric,
        bumpMap: dt.fabricBump,
        bumpScale: 0.016,
        roughness: 0.88,
        metalness: 0.03,
      }),
      cuff: new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.8, metalness: 0.12 }),
      watchMetal: new THREE.MeshStandardMaterial({ color: 0x8793a3, roughness: 0.24, metalness: 0.9 }),
      watchFace: new THREE.MeshBasicMaterial({ color: 0x10b981 }),
    };
    sharedHandMatsCache.set(isCT, mats);
  }
  return mats;
}

function buildSingleFirstPersonHand(side: 'left' | 'right', sleeveColor = 0x26313c): THREE.Group {
  const isCT = sleeveColor !== 0x7b5636;
  const buckets = buildHighPolySingleHandBuckets(isCT, side);
  return instantiateCompiled(buckets, getSharedHandMats(isCT), false);
}

function buildStarburstMuzzleFlash(): THREE.Group {
  if (!sharedMuzzleFlashAssets) {
    const fc = document.createElement('canvas');
    fc.width = 128;
    fc.height = 128;
    const fctx = fc.getContext('2d')!;
    const fg = fctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    fg.addColorStop(0, 'rgba(255, 252, 230, 1)');
    fg.addColorStop(0.25, 'rgba(255, 200, 90, 0.92)');
    fg.addColorStop(0.6, 'rgba(255, 110, 20, 0.35)');
    fg.addColorStop(1, 'rgba(255, 60, 0, 0)');
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 128, 128);
    const fTex = new THREE.CanvasTexture(fc);
    fTex.colorSpace = THREE.SRGBColorSpace;

    sharedMuzzleFlashAssets = {
      mat: new THREE.MeshBasicMaterial({
        map: fTex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      planeGeo: new THREE.PlaneGeometry(0.18, 0.18),
      spikeGeo: new THREE.PlaneGeometry(0.08, 0.28),
    };
  }
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(sharedMuzzleFlashAssets.planeGeo, sharedMuzzleFlashAssets.mat);
    p.rotation.z = (i * Math.PI) / 3;
    g.add(p);
  }
  const spike = new THREE.Mesh(sharedMuzzleFlashAssets.spikeGeo, sharedMuzzleFlashAssets.mat);
  spike.rotation.y = Math.PI / 2;
  spike.rotation.x = Math.PI / 2;
  spike.position.z = -0.09;
  g.add(spike);
  g.visible = false;
  return g;
}

export function buildViewModel(
  weaponId: WeaponId,
  knifeModel: KnifeModelId,
  skin?: SkinDef,
): ViewModelRig {
  const root = new THREE.Group();
  const def = WEAPONS[weaponId];

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.03, -0.68);
  root.add(muzzlePoint);

  const muzzleFlash = buildStarburstMuzzleFlash();
  muzzleFlash.position.set(0, 0.03, -0.78);
  root.add(muzzleFlash);

  if (weaponId === 'drone_remote') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d2229, roughness: 0.52, metalness: 0.35 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x2e343d, roughness: 0.8, metalness: 0.1 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xbec7d1, roughness: 0.2, metalness: 0.92 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x0b1f26,
      emissive: 0x0f5132,
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.1,
    });

    // Main tactical controller housing
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.06), bodyMat);
    housing.position.set(0, 0.0, -0.22);
    housing.rotation.x = -0.12;
    root.add(housing);

    // Side rubber grips
    const gripL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.21, 0.085), gripMat);
    gripL.position.set(-0.175, -0.025, -0.21);
    gripL.rotation.set(-0.12, 0, -0.18);
    root.add(gripL);

    const gripR = gripL.clone();
    gripR.position.x = 0.175;
    gripR.rotation.z = 0.18;
    root.add(gripR);

    // Radar display screen (facing camera cleanly)
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.115), screenMat);
    screen.position.set(0, 0.02, -0.188);
    screen.rotation.x = -0.12;
    root.add(screen);

    const radarDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.014, 12),
      new THREE.MeshBasicMaterial({ color: 0xffb703 }),
    );
    radarDot.position.set(0, 0.02, -0.185);
    radarDot.rotation.x = -0.12;
    root.add(radarDot);

    // Dual gimbals/joysticks
    const stickL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.055, 8), metalMat);
    stickL.rotation.x = Math.PI / 2 - 0.12;
    stickL.position.set(-0.115, -0.045, -0.17);
    root.add(stickL);

    const stickR = stickL.clone();
    stickR.position.x = 0.115;
    root.add(stickR);

    // Whip antennas
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.15, 8), metalMat);
    ant.position.set(-0.11, 0.14, -0.24);
    ant.rotation.z = 0.1;
    root.add(ant);

    const antR = ant.clone();
    antR.position.x = 0.11;
    antR.rotation.z = -0.1;
    root.add(antR);

    // Lock status LED
    const lockLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    lockLed.position.set(0.125, 0.065, -0.185);
    root.add(lockLed);

    const hands = buildFirstPersonHands(0x28323e);
    hands.position.set(0, -0.06, -0.02);
    root.add(hands);

    return { root, muzzlePoint, muzzleFlash, radarDot, lockLed, kind: 'drone_remote' };
  }

  if (weaponId === 'knife') {
    const dt = getDetailTextures();
    const bladeMat = makeSkinMat('#dde7f0', 0.94, 0.16, skin, true);
    const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fbff, metalness: 0.98, roughness: 0.09, clearcoat: 0.9 });
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dt.gloveTex,
      bumpMap: dt.gloveBump,
      bumpScale: 0.006,
      roughness: 0.56,
      metalness: 0.34,
    });
    const steelMat = new THREE.MeshPhysicalMaterial({ color: 0x9aa6b5, roughness: 0.22, metalness: 0.92, clearcoat: 0.5 });

    const knifePivot = new THREE.Group();
    knifePivot.position.set(0.0, 0.01, -0.34);

    let butterflyHandle: THREE.Object3D | undefined;
    let butterflyHandle2: THREE.Object3D | undefined;
    let flipBladePivot: THREE.Group | undefined;
    let fingerRingPivot: THREE.Group | undefined;

    const accentColor = skin ? skin.accentColor : '#d9a441';
    const linerMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      metalness: 0.88,
      roughness: 0.22,
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: 0.08,
    });
    const darkScaleMat = new THREE.MeshStandardMaterial({ color: 0x181e26, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.2 });
    const ivoryMat = new THREE.MeshPhysicalMaterial({ color: 0xebe0c8, roughness: 0.34, metalness: 0.04, clearcoat: 0.55, clearcoatRoughness: 0.22 });
    const brassMat = new THREE.MeshPhysicalMaterial({ color: 0xd4a442, roughness: 0.18, metalness: 0.94, clearcoat: 0.7, envMapIntensity: 1.45 });

    const knifeMats: Record<string, THREE.Material> = {
      blade: bladeMat,
      edge: edgeMat,
      handle: handleMat,
      steel: steelMat,
      liner: linerMat,
      darkScale: darkScaleMat,
      ivory: ivoryMat,
      brass: brassMat,
    };

    if (knifeModel === 'butterfly') {
      const bladeGroup = instantiateCompiled(buildHighPolyBalisongBladeBuckets(), knifeMats, false);
      knifePivot.add(bladeGroup);

      const h1Pivot = instantiateCompiled(buildHighPolyBalisongHandleBuckets(false), knifeMats, false);
      h1Pivot.position.set(0.008, 0.019, 0);
      knifePivot.add(h1Pivot);
      butterflyHandle = h1Pivot;

      const h2Pivot = instantiateCompiled(buildHighPolyBalisongHandleBuckets(true), knifeMats, false);
      h2Pivot.position.set(0.008, -0.015, 0);
      knifePivot.add(h2Pivot);
      butterflyHandle2 = h2Pivot;

      knifePivot.rotation.set(0.06, -0.24, 0.18);
    } else if (knifeModel === 'flip') {
      // REAL hinged Flip Knife: handle fixed to knifePivot, blade hinges around pivot screw!
      const handleGroup = instantiateCompiled(buildHighPolyFlipHandleBuckets(), knifeMats, false);
      knifePivot.add(handleGroup);

      const bPivot = new THREE.Group();
      bPivot.position.set(0.014, 0.003, 0);
      const bladeGroup = instantiateCompiled(buildHighPolyFlipBladeBuckets(), knifeMats, false);
      bPivot.add(bladeGroup);
      knifePivot.add(bPivot);
      flipBladePivot = bPivot;

      knifePivot.rotation.set(0.06, -0.24, 0.2);
    } else if (knifeModel === 'karambit' || knifeModel === 'talon') {
      // Spin DIRECTLY around the finger-ring hole with a stationary gloved index finger passing right through the ring!
      const ringX = knifeModel === 'talon' ? 0.186 : 0.172;
      const ringY = knifeModel === 'talon' ? -0.022 : -0.02;
      const ringPivot = new THREE.Group();
      ringPivot.position.set(ringX * 0.45, ringY * 0.45, 0);

      const fixedGroup = instantiateCompiled(buildHighPolyFixedKnifeBuckets(knifeModel), knifeMats, false);
      fixedGroup.position.set(-ringX, -ringY, 0);
      ringPivot.add(fixedGroup);
      knifePivot.add(ringPivot);
      fingerRingPivot = ringPivot;

      // Visible stationary gloved index finger inside the Karambit/Talon ring!
      const fingerMat = new THREE.MeshStandardMaterial({ color: 0x3b4858, roughness: 0.72, metalness: 0.15 });
      const fingerTipMat = new THREE.MeshStandardMaterial({ color: 0xc89570, roughness: 0.66, metalness: 0.02 });
      const ringFinger = new THREE.Group();
      ringFinger.position.copy(ringPivot.position);
      const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.017, 0.072, 16), fingerMat);
      fBase.rotation.x = Math.PI / 2;
      ringFinger.add(fBase);
      const fTip = new THREE.Mesh(new THREE.SphereGeometry(0.015, 14, 10), fingerTipMat);
      fTip.position.set(0, 0, -0.036);
      ringFinger.add(fTip);
      knifePivot.add(ringFinger);

      knifePivot.rotation.set(0.1, -0.34, 0.24);
    } else if (knifeModel === 'm9_bayonet' || knifeModel === 'bayonet') {
      // Balance-point finger-spin pivot right at the crossguard so M9/Bayonet literally twirls around your finger!
      const spinPivot = new THREE.Group();
      const pivotX = 0.018;
      spinPivot.position.set(pivotX, 0.0, 0);
      const fixedGroup = instantiateCompiled(buildHighPolyFixedKnifeBuckets(knifeModel), knifeMats, false);
      fixedGroup.position.set(-pivotX, 0.0, 0);
      spinPivot.add(fixedGroup);
      knifePivot.add(spinPivot);
      fingerRingPivot = spinPivot;

      knifePivot.rotation.set(0.08, -0.26, 0.3);
    } else {
      const fixedGroup = instantiateCompiled(buildHighPolyFixedKnifeBuckets(knifeModel), knifeMats, false);
      knifePivot.add(fixedGroup);
      if (knifeModel === 'stiletto') knifePivot.rotation.set(0.05, -0.22, 0.16);
      else if (knifeModel === 'skeleton') knifePivot.rotation.set(0.08, -0.28, 0.28);
      else if (knifeModel === 'gut') knifePivot.rotation.set(0.1, -0.28, 0.22);
      else if (knifeModel === 'kukri') knifePivot.rotation.set(0.12, -0.3, 0.16);
      else if (knifeModel === 'ursus') knifePivot.rotation.set(0.08, -0.26, 0.24);
      else knifePivot.rotation.set(0.08, -0.26, 0.3);
    }

    const handPivot = new THREE.Group();
    handPivot.position.set(0.0, -0.015, -0.38);
    knifePivot.position.set(0.0, 0.025, 0.04);
    handPivot.add(knifePivot);

    const hands = buildFirstPersonHands(0x26313c, false);
    hands.position.set(0.02, 0.07, 0.045);
    hands.rotation.set(0.08, -0.22, 0.12);
    handPivot.add(hands);

    root.add(handPivot);

    return {
      root,
      muzzlePoint,
      muzzleFlash,
      knifePivot,
      handPivot,
      butterflyHandle,
      butterflyHandle2,
      flipBladePivot,
      fingerRingPivot,
      kind: 'knife',
    };
  }

  if (def.category === 'grenades') {
    const gType = weaponId as GrenadeType;
    const { group: gMesh, flame } = buildDetailedGrenadeGeometry(gType, true);
    const grenadePivot = new THREE.Group();
    grenadePivot.position.set(0.018, 0.018, -0.2);
    grenadePivot.rotation.set(0.12, -0.22, -0.08);
    gMesh.scale.setScalar(1.04);
    grenadePivot.add(gMesh);

    let grenadePinRing: THREE.Group | undefined;
    let grenadeSpoon: THREE.Group | undefined;
    if (gType !== 'molotov') {
      // Dedicated animated pull-ring pin & safety spoon lever (moves during throw wind-up!)
      grenadePinRing = new THREE.Group();
      grenadePinRing.position.set(-0.024, 0.086, 0.018);
      const pinMetal = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.18, clearcoat: 0.6 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0032, 10, 24), pinMetal);
      ring.rotation.y = Math.PI / 2;
      grenadePinRing.add(ring);
      const cotterPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.032, 8), pinMetal);
      cotterPin.rotation.z = Math.PI / 2;
      cotterPin.position.set(0.014, 0, 0);
      grenadePinRing.add(cotterPin);
      grenadePivot.add(grenadePinRing);

      grenadeSpoon = new THREE.Group();
      grenadeSpoon.position.set(0.014, 0.082, 0.004);
      const spoonMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.78, roughness: 0.34 });
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.078, 0.005), spoonMat);
      lever.position.set(0.012, -0.034, 0);
      lever.rotation.z = 0.24;
      grenadeSpoon.add(lever);
      grenadePivot.add(grenadeSpoon);
    }

    root.add(grenadePivot);

    const grenadeRightHand = buildSingleFirstPersonHand('right');
    grenadeRightHand.position.set(0.024, -0.044, 0.055);
    root.add(grenadeRightHand);

    const grenadeLeftHand = buildSingleFirstPersonHand('left');
    grenadeLeftHand.position.set(0.024, -0.044, 0.055);
    root.add(grenadeLeftHand);

    return {
      root,
      muzzlePoint,
      muzzleFlash,
      flameMesh: flame,
      grenadePivot,
      grenadeRightHand,
      grenadeLeftHand,
      grenadePinRing,
      grenadeSpoon,
      kind: 'grenade',
    };
  }

  // ── REALISTIC MULTI-PART CS2 FIREARMS (Beveled Extruded Profiles, Woodgrain, Curved Mags, Muzzle Brakes) ──
  const isPistol = def.category === 'pistols';
  const isSniper = def.hasScope === true;
  const isShotgun = weaponId === 'nova';
  const isAk = weaponId === 'ak47';
  const isDeagle = weaponId === 'deagle';

  const gunDt = getDetailTextures();

  // Cached procedural laminated walnut woodgrain texture for AK-47 furniture
  const akWood = isAk ? getAkWoodTextures() : null;
  const woodTex = akWood?.tex;
  const woodBump = akWood?.bump;

  const bodyMat = makeSkinMat(def.color, isDeagle ? 0.85 : isPistol ? 0.68 : 0.62, isDeagle ? 0.22 : 0.36, skin);
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x191d23,
    metalness: 0.78,
    roughness: 0.3,
    bumpMap: gunDt.bladeBrushBump,
    bumpScale: 0.006,
    envMapIntensity: 1.25,
  });
  const gunSteel = new THREE.MeshStandardMaterial({
    color: 0x414954,
    metalness: 0.86,
    roughness: 0.24,
    bumpMap: gunDt.bladeBrushBump,
    bumpScale: 0.006,
    envMapIntensity: 1.38,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd8,
    metalness: 0.96,
    roughness: 0.14,
    bumpMap: gunDt.bladeBrushBump,
    bumpScale: 0.004,
    envMapIntensity: 1.55,
  });
  const accentMat = isAk && woodTex
    ? new THREE.MeshStandardMaterial({
        map: woodTex,
        bumpMap: woodBump,
        bumpScale: 0.008,
        roughness: 0.44,
        metalness: 0.06,
        envMapIntensity: 0.95,
      })
    : new THREE.MeshStandardMaterial({ color: def.accent, metalness: isPistol ? 0.4 : 0.38, roughness: 0.46 });

  const gunGroup = new THREE.Group();
  root.add(gunGroup);

  const recW = isPistol ? 0.036 : 0.052;
  const recH = isPistol ? 0.054 : 0.078;
  const recL = isPistol ? 0.22 : isSniper ? 0.44 : 0.34;

  // Beveled Receiver Profile (NOT a flat cube!)
  const rShape = new THREE.Shape();
  rShape.moveTo(0, -recH * 0.45);
  rShape.lineTo(recL, -recH * 0.42);
  rShape.lineTo(recL, recH * 0.32);
  rShape.lineTo(recL - 0.04, recH * 0.52);
  rShape.lineTo(0.03, recH * 0.52);
  rShape.lineTo(0, recH * 0.34);
  rShape.closePath();
  const receiver = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rShape, {
      depth: recW,
      bevelEnabled: true,
      bevelSize: 0.005,
      bevelThickness: 0.005,
      bevelSegments: 2,
    }),
    bodyMat,
  );
  receiver.rotation.y = Math.PI / 2;
  receiver.position.set(-recW / 2, 0.0, -0.02);
  gunGroup.add(receiver);

  // Ribbed top dust cover / fluted slide with metallic edge sheen
  const slideOrBolt = new THREE.Mesh(new THREE.BoxGeometry(recW * 0.88, recH * 0.34, recL * 0.56), gunSteel);
  slideOrBolt.position.set(0, recH * 0.42, -0.17);
  gunGroup.add(slideOrBolt);

  // Metallic charging handle sticking right off bolt carrier
  const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.036, 8), chromeMat);
  boltHandle.rotation.z = Math.PI / 2;
  boltHandle.position.set(recW * 0.5 + 0.015, recH * 0.2, -0.19);
  slideOrBolt.add(boltHandle);

  // Sculpted angled pistol grip with ergonomic ribbing
  const gShape = new THREE.Shape();
  gShape.moveTo(0, 0);
  gShape.lineTo(0.042, 0);
  gShape.lineTo(0.072, -0.115);
  gShape.lineTo(0.022, -0.125);
  gShape.closePath();
  const grip = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gShape, { depth: 0.034, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 2 }),
    isAk ? accentMat : darkMetal,
  );
  grip.rotation.y = Math.PI / 2;
  grip.position.set(-0.017, -0.028, -0.04);
  gunGroup.add(grip);

  // Trigger guard & trigger blade
  const tgLoop = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 12, Math.PI), darkMetal);
  tgLoop.rotation.y = Math.PI / 2;
  tgLoop.rotation.z = Math.PI;
  tgLoop.position.set(0, -0.038, -0.118);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.008), chromeMat);
  trigger.position.set(0, -0.048, -0.116);
  trigger.rotation.x = 0.28;
  gunGroup.add(tgLoop, trigger);

  // Fluted precision barrel + muzzle brake / suppressor
  const barrelLen = isPistol ? 0.13 : isSniper ? 0.58 : 0.34;
  const barrelZ = -0.02 - recL - barrelLen / 2 + 0.04;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, barrelLen, 12), gunSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, barrelZ);
  gunGroup.add(barrel);

  // Iconic slant muzzle brake (AK) / compensator / suppressor
  if (def.suppressed) {
    const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, isPistol ? 0.18 : 0.25, 16), darkMetal);
    sup.rotation.x = Math.PI / 2;
    sup.position.set(0, 0.02, -0.02 - recL - barrelLen + 0.02);
    gunGroup.add(sup);
    muzzlePoint.position.set(0, 0.02, sup.position.z - 0.15);
  } else {
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.06, 10), darkMetal);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.02, barrelZ - barrelLen / 2 - 0.02);
    gunGroup.add(brake);
    muzzlePoint.position.set(0, 0.02, brake.position.z - 0.04);
  }
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.position.z -= 0.06;

  // Handguard, Angled Gas Block, Front Sight Hood, Slanted Buttstock, Curved Banana Magazine
  let magazine: THREE.Object3D | undefined;
  if (!isPistol) {
    // Upper & lower vented handguard
    const hgLower = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.042, isShotgun ? 0.26 : 0.21), accentMat);
    hgLower.position.set(0, -0.008, -0.42);
    gunGroup.add(hgLower);

    const hgUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, isShotgun ? 0.24 : 0.19, 10), isAk ? accentMat : darkMetal);
    hgUpper.rotation.x = Math.PI / 2;
    hgUpper.position.set(0, 0.036, -0.42);
    gunGroup.add(hgUpper);

    // Barrel retention band & angled gas block
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.022), darkMetal);
    band.position.set(0, 0.014, -0.52);
    const frontSightBlock = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.058, 0.028), darkMetal);
    frontSightBlock.position.set(0, 0.042, barrelZ - barrelLen / 2 + 0.04);
    const fsHood = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 6, 12, Math.PI), darkMetal);
    fsHood.position.set(0, 0.068, frontSightBlock.position.z);
    gunGroup.add(band, frontSightBlock, fsHood);

    // Sculpted slanted buttstock (ExtrudeGeometry) + rubberized steel buttpad
    const stShape = new THREE.Shape();
    stShape.moveTo(0, 0.03);
    stShape.lineTo(-0.24, -0.005);
    stShape.lineTo(-0.24, -0.095);
    stShape.lineTo(0, -0.032);
    stShape.closePath();
    const stock = new THREE.Mesh(
      new THREE.ExtrudeGeometry(stShape, { depth: 0.038, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }),
      accentMat,
    );
    stock.rotation.y = Math.PI / 2;
    stock.position.set(-0.019, -0.008, 0.22);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.098, 0.02), darkMetal);
    pad.position.set(0, -0.054, 0.22);
    gunGroup.add(stock, pad);

    // Real curved banana magazine for AK-47 / sculpted tactical mag for M4/AWP/SMGs
    if (isAk) {
      const mShape = new THREE.Shape();
      mShape.moveTo(0, 0);
      mShape.quadraticCurveTo(0.032, -0.09, 0.095, -0.19);
      mShape.lineTo(0.145, -0.175);
      mShape.quadraticCurveTo(0.088, -0.08, 0.056, 0);
      mShape.closePath();
      const mag = new THREE.Mesh(
        new THREE.ExtrudeGeometry(mShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }),
        new THREE.MeshStandardMaterial({ color: 0x3a261d, roughness: 0.52, metalness: 0.35 }),
      );
      mag.rotation.y = Math.PI / 2;
      mag.position.set(-0.015, -0.025, -0.21);
      gunGroup.add(mag);
      magazine = mag;
    } else {
      const mag = new THREE.Mesh(
        new THREE.BoxGeometry(0.034, isSniper ? 0.095 : 0.14, 0.058),
        weaponId === 'p90' ? accentMat : gunSteel,
      );
      if (weaponId === 'p90') {
        mag.position.set(0, 0.058, -0.2);
        mag.rotation.x = Math.PI / 2;
      } else {
        mag.position.set(0, -0.092, -0.24);
        mag.rotation.x = -0.12;
      }
      gunGroup.add(mag);
      magazine = mag;
    }

    // Crisp Picatinny rail teeth
    for (let i = 0; i < 8; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.012), darkMetal);
      tooth.position.set(0, recH * 0.5 + 0.009, -0.05 - i * 0.036);
      gunGroup.add(tooth);
    }
  } else {
    // Detailed Desert Eagle / Glock / USP-S slide serrations + tritium iron sight dots
    for (let i = 0; i < 5; i++) {
      const groove = new THREE.Mesh(new THREE.BoxGeometry(recW + 0.004, 0.022, 0.004), darkMetal);
      groove.position.set(0, 0.016, -0.06 - i * 0.014);
      gunGroup.add(groove);
    }
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const dL = new THREE.Mesh(new THREE.CircleGeometry(0.003, 6), dotMat);
    dL.position.set(-0.009, recH * 0.55, -0.04);
    const dR = dL.clone();
    dR.position.x = 0.009;
    gunGroup.add(dL, dR);
  }

  // Sniper optic scope or low-profile reflex frame
  if (isSniper) {
    const scopeMountL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.02), darkMetal);
    scopeMountL.position.set(0, 0.056, -0.11);
    const scopeMountR = scopeMountL.clone();
    scopeMountR.position.z = -0.24;
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.28, 16), darkMetal);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.088, -0.18);
    const frontBell = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.024, 0.08, 16), darkMetal);
    frontBell.rotation.x = Math.PI / 2;
    frontBell.position.set(0, 0.088, -0.32);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.027, 16),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.94, roughness: 0.06 }),
    );
    lens.position.set(0, 0.088, -0.362);
    lens.rotation.y = Math.PI;
    gunGroup.add(scopeMountL, scopeMountR, scopeTube, frontBell, lens);
  } else {
    const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.011, 0.048), darkMetal);
    opticBase.position.set(0, recH * 0.5 + 0.015, -0.16);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.019, 0.014), darkMetal);
    sideL.position.set(-0.012, recH * 0.5 + 0.027, -0.16);
    const sideR = sideL.clone();
    sideR.position.x = 0.012;
    gunGroup.add(opticBase, sideL, sideR);
  }

  const detailOverlay = buildHighPolyGunDetailOverlay(isPistol, isSniper, recH, barrelLen, barrelZ, {
    darkMetal,
    gunSteel,
    chrome: chromeMat,
  });
  gunGroup.add(detailOverlay);

  const hands = buildFirstPersonHands();
  hands.position.set(0, -0.03, 0.01);
  gunGroup.add(hands);

  return { root, muzzlePoint, muzzleFlash, slideOrBolt, magazine, kind: 'gun' };
}

export interface OperatorRig {
  root: THREE.Group;
  upperBody: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  vestMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  wasHitFlashing?: boolean;
  gun: THREE.Group;
  muzzleFlash: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  invulnShield: THREE.Mesh;
}

function getSharedTeamOperatorMats(team: Team): Record<string, THREE.Material> {
  const cached = sharedOperatorMatsCache.get(team);
  if (cached) return cached;
  const isCT = team === 'CT';
  const dt = getDetailTextures();
  const shared: Record<string, THREE.Material> = {
    pants: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: isCT ? dt.ctCamo : dt.tCamo,
      bumpMap: dt.fabricBump,
      bumpScale: 0.02,
      roughness: 0.88,
      metalness: 0.03,
    }),
    pouch: new THREE.MeshStandardMaterial({
      color: isCT ? 0x243140 : 0x5c4631,
      bumpMap: dt.fabricBump,
      bumpScale: 0.018,
      roughness: 0.88,
      metalness: 0.05,
    }),
    // Matte tactical ballistic shell & rubberized gear (eliminates glossy plastic bowling-ball helmet!)
    helmetMatte: new THREE.MeshStandardMaterial({
      color: isCT ? 0x27313d : 0x4b3f30,
      bumpMap: dt.fabricBump,
      bumpScale: 0.016,
      roughness: 0.82,
      metalness: 0.12,
    }),
    gear: new THREE.MeshStandardMaterial({
      color: isCT ? 0x1e252e : 0x2b2621,
      roughness: 0.62,
      metalness: 0.34,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0x7a8594,
      roughness: 0.28,
      metalness: 0.86,
    }),
    sole: new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.95, metalness: 0.02 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xc29370, roughness: 0.66, metalness: 0.02 }),
    heOlive: new THREE.MeshStandardMaterial({ map: dt.heTex, roughness: 0.56, metalness: 0.3 }),
    keffiyeh: new THREE.MeshStandardMaterial({ color: 0xffffff, map: dt.keffiyeh, bumpMap: dt.fabricBump, bumpScale: 0.016, roughness: 0.92 }),
    lens: new THREE.MeshPhysicalMaterial({
      color: isCT ? 0x1e3a5f : 0x3b2314,
      metalness: 0.9,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
      emissive: new THREE.Color(isCT ? 0x0c4a6e : 0x78350f),
      emissiveIntensity: 0.35,
    }),
    maskHood: new THREE.MeshStandardMaterial({
      color: 0x1b2128,
      bumpMap: dt.fabricBump,
      bumpScale: 0.02,
      roughness: 0.9,
      metalness: 0.04,
    }),
    maskRubber: new THREE.MeshStandardMaterial({
      color: 0x14171c,
      roughness: 0.64,
      metalness: 0.12,
    }),
    maskLens: new THREE.MeshPhysicalMaterial({
      color: 0x2f0b0e,
      metalness: 0.85,
      roughness: 0.07,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.75,
      emissive: new THREE.Color(0x3a0c0c),
      emissiveIntensity: 0.25,
    }),
    sunglass: new THREE.MeshPhysicalMaterial({
      color: 0x0b0e12,
      metalness: 0.95,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.85,
    }),
    brass: new THREE.MeshPhysicalMaterial({
      color: 0xc99c3c,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.35,
    }),
    woodStock: new THREE.MeshStandardMaterial({ color: isCT ? 0x262c34 : 0x7c431f, roughness: 0.6 }),
  };
  sharedOperatorMatsCache.set(team, shared);
  return shared;
}

export function buildOperatorModel(team: Team, contactShadowMat: THREE.MeshBasicMaterial): OperatorRig {
  const root = new THREE.Group();
  const isCT = team === 'CT';
  const dt = getDetailTextures();
  const buckets = getHighPolyOperatorBuckets(team);
  const proxy = getSharedOperatorProxyAssets();

  // Only the 3 emissive hit-flash materials are per-actor; all other 16 materials are shared per team!
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: isCT ? dt.ctFabric : dt.tFabric,
    bumpMap: dt.fabricBump,
    bumpScale: 0.02,
    roughness: 0.86,
    metalness: 0.04,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: isCT ? dt.ctVest : dt.tVest,
    bumpMap: dt.fabricBump,
    bumpScale: 0.022,
    roughness: 0.78,
    metalness: 0.12,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: isCT ? dt.ctFace : dt.tFace,
    roughness: 0.62,
    metalness: 0.03,
  });
  const mats: Record<string, THREE.Material> = {
    ...getSharedTeamOperatorMats(team),
    body: bodyMat,
    vest: vestMat,
    head: headMat,
  };

  // Grounded radial contact shadow (shared geometry, moves smoothly with every operator)
  const shadow = new THREE.Mesh(proxy.contactShadowGeo, contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // High-poly visual parts keep castShadow = false so cached static map shadow map never bakes frozen bot shadows
  const leftLeg = instantiateCompiled(buckets.leftLeg, mats, false);
  leftLeg.position.set(-0.112, 0.96, 0);

  const rightLeg = instantiateCompiled(buckets.rightLeg, mats, false);
  rightLeg.position.set(0.112, 0.96, 0);

  const pelvis = instantiateCompiled(buckets.pelvis, mats, false);
  root.add(leftLeg, rightLeg, pelvis);

  const upperBody = instantiateCompiled(buckets.upperBody, mats, false);
  upperBody.position.set(0, 1.0, 0);
  root.add(upperBody);

  const leftArm = instantiateCompiled(buckets.leftArm, mats, false);
  leftArm.position.set(-0.24, 0.46, 0);

  const rightArm = instantiateCompiled(buckets.rightArm, mats, false);
  rightArm.position.set(0.24, 0.46, 0);
  upperBody.add(leftArm, rightArm);

  const gun = instantiateCompiled(buckets.gun, mats, false);
  gun.position.set(0.145, 0.34, -0.34);
  const muzzleFlash = buildStarburstMuzzleFlash();
  muzzleFlash.position.set(0, 0.02, -0.66);
  muzzleFlash.scale.setScalar(1.25);
  gun.add(muzzleFlash);
  upperBody.add(gun);

  const invulnShield = new THREE.Mesh(proxy.invulnGeo, proxy.invulnMat);
  invulnShield.position.y = 1.05;
  invulnShield.visible = false;
  root.add(invulnShield);

  // Tall, lean, realistic athletic CS2 operator proportions (~2.08m standing height)
  root.scale.set(0.96, 1.08, 0.96);

  return { root, upperBody, bodyMat, vestMat, headMat, wasHitFlashing: false, gun, muzzleFlash, leftLeg, rightLeg, leftArm, rightArm, invulnShield };
}

export interface DroneMeshRig {
  root: THREE.Group;
  rotors: THREE.Object3D[];
  strobe: THREE.Mesh;
}

export function buildDroneModel(isControlled: boolean): DroneMeshRig {
  const { chassis, rotor } = buildHighPolyDroneBuckets();
  const mats: Record<string, THREE.Material> = {
    carbon: new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.44, metalness: 0.62 }),
    battery: new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.62, metalness: 0.14 }),
    payload: new THREE.MeshStandardMaterial({ color: 0x4d5a3e, roughness: 0.6, metalness: 0.28 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xaab4c2, roughness: 0.24, metalness: 0.9 }),
    accent: new THREE.MeshStandardMaterial({
      color: isControlled ? 0x38bdf8 : 0xef4444,
      emissive: isControlled ? 0x0284c7 : 0xb91c1c,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.4,
    }),
    rotor: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.72, transparent: true, opacity: 0.82 }),
  };

  const root = instantiateCompiled(chassis, mats, false);

  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 16, 12),
    new THREE.MeshBasicMaterial({ color: isControlled ? 0x38bdf8 : 0xff3b30 }),
  );
  strobe.position.set(0, 0.15, -0.08);
  root.add(strobe);

  const rotors: THREE.Object3D[] = [];
  for (const [cx, cz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    const propGroup = instantiateCompiled(rotor, mats, false);
    propGroup.position.set(cx, 0.068, cz);
    root.add(propGroup);
    rotors.push(propGroup);
  }

  return { root, rotors, strobe };
}

export function buildDetailedGrenadeGeometry(type: GrenadeType, isFirstPerson: boolean): { group: THREE.Group; flame?: THREE.Object3D } {
  const dt = getDetailTextures();
  const buckets = buildHighPolyGrenadeBuckets(type);
  const steelMat = new THREE.MeshPhysicalMaterial({ color: 0xbac4d0, metalness: 0.92, roughness: 0.22, clearcoat: 0.42 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262c34, metalness: 0.78, roughness: 0.38 });

  const mats: Record<string, THREE.Material> = {
    steel: steelMat,
    darkMetal,
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x9a4a12,
      roughness: 0.1,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.78,
    }),
    fuel: new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x7c2d12, emissiveIntensity: 0.3, roughness: 0.2 }),
    label: new THREE.MeshStandardMaterial({ map: dt.molotovLabel, roughness: 0.9, side: THREE.DoubleSide }),
    rag: new THREE.MeshStandardMaterial({ color: 0x7d654d, roughness: 0.96, metalness: 0.02 }),
    heBody: new THREE.MeshStandardMaterial({ map: dt.heTex, roughness: 0.52, metalness: 0.35 }),
    band: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.25 }),
    spoon: new THREE.MeshStandardMaterial({ color: 0x3f4c36, roughness: 0.48, metalness: 0.48 }),
    flashBody: new THREE.MeshStandardMaterial({ map: dt.flashTex, roughness: 0.3, metalness: 0.72 }),
    smokeBody: new THREE.MeshStandardMaterial({ map: dt.smokeCanTex, roughness: 0.56, metalness: 0.42 }),
  };

  const g = instantiateCompiled(buckets, mats, false);
  let flame: THREE.Object3D | undefined;

  if (type === 'molotov') {
    const flameMat = new THREE.SpriteMaterial({
      map: dt.flameSprite,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fSprite = new THREE.Sprite(flameMat);
    fSprite.position.set(0.022, 0.195, 0);
    fSprite.scale.set(0.095, 0.145, 1);
    g.add(fSprite);
    flame = fSprite;
  }

  if (!isFirstPerson) {
    g.scale.setScalar(1.65);
  }
  return { group: g, flame };
}

export function buildGrenadeMesh(type: GrenadeType): THREE.Group {
  return buildDetailedGrenadeGeometry(type, false).group;
}

/**
 * Builds a sleek, readable 3D ground pickup mesh for dropped guns so players can visually
 * identify and pick up their AK-47, M4, AWP, Deagle, etc.
 */
export function buildDroppedWeaponMesh(weaponId: WeaponId, skin?: SkinDef): THREE.Group {
  const g = new THREE.Group();
  const def = WEAPONS[weaponId];
  const isPistol = def.category === 'pistols';
  const isSniper = def.hasScope === true;

  const bodyMat = makeSkinMat(def.color, 0.65, 0.36, skin, false);
  const accentMat = new THREE.MeshStandardMaterial({ color: def.accent, metalness: 0.45, roughness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b5, metalness: 0.9, roughness: 0.25 });

  const bodyLen = isPistol ? 0.34 : isSniper ? 0.92 : 0.62;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, isPistol ? 0.08 : 0.1, bodyLen), bodyMat);
  body.position.y = 0.08;
  body.castShadow = false;
  g.add(body);

  if (!isPistol) {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 0.28), accentMat);
    stock.position.set(0, 0.065, bodyLen * 0.5 + 0.12);
    g.add(stock);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, isSniper ? 0.52 : 0.32, 10), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.1, -bodyLen * 0.5 - (isSniper ? 0.22 : 0.14));
  g.add(barrel);

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.065), new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.6 }));
  mag.position.set(0, 0.02, -0.04);
  mag.rotation.x = -0.25;
  g.add(mag);

  if (isSniper) {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 10), new THREE.MeshStandardMaterial({ color: 0x11161c, metalness: 0.8, roughness: 0.3 }));
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.17, -0.05);
    g.add(scope);
  }

  // Subtle glowing ground ring so dropped guns stand out cleanly on sand/concrete
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);

  return g;
}

/**
 * Builds an authentic CS2-style C4 Explosive pack with blinking red LED & keypad!
 */
export function buildC4BombModel(): { group: THREE.Group; led: THREE.Mesh; ring: THREE.Mesh } {
  const g = new THREE.Group();
  const packMat = new THREE.MeshStandardMaterial({ color: 0x5c5340, roughness: 0.85, metalness: 0.1 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.6, metalness: 0.3 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0f2617, emissive: 0x16a34a, emissiveIntensity: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.24), packMat);
  body.position.y = 0.07;
  body.castShadow = false;
  g.add(body);

  for (const sx of [-0.1, 0.1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.255), tapeMat);
    strap.position.set(sx, 0.07, 0);
    g.add(strap);
  }

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.14), tapeMat);
  pad.position.set(0, 0.145, 0);
  g.add(pad);

  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.05), screenMat);
  lcd.rotation.x = -Math.PI / 2;
  lcd.position.set(0, 0.158, -0.035);
  g.add(lcd);

  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2b2b }),
  );
  led.position.set(0.09, 0.158, 0.045);
  g.add(led);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.56, 28),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  g.add(ring);

  return { group: g, led, ring };
}
