import * as THREE from 'three';
import { DetailMeshBuilder, instantiateCompiled } from './highPolyBuilder';
import { GrenadeType, KnifeModelId, Team } from './types';

type CompiledBuckets = Record<string, THREE.BufferGeometry>;

const grenadeCache = new Map<GrenadeType, CompiledBuckets>();
const handsCache = new Map<string, CompiledBuckets>();
const operatorCache = new Map<Team, {
  leftLeg: CompiledBuckets;
  rightLeg: CompiledBuckets;
  pelvis: CompiledBuckets;
  upperBody: CompiledBuckets;
  leftArm: CompiledBuckets;
  rightArm: CompiledBuckets;
  gun: CompiledBuckets;
}>();
const knifePartCache = new Map<string, CompiledBuckets>();

/**
 * Remaps UVs of a BufferGeometry across its X/Y bounding box to [0..1] so CS2 Fade,
 * Doppler, Tiger Tooth, and Crimson Web skin textures span the entire blade smoothly!
 */
function normalizeGeometryUVs(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return geo;
  const dx = Math.max(0.0001, bb.max.x - bb.min.x);
  const dy = Math.max(0.0001, bb.max.y - bb.min.y);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) - bb.min.x) / dx;
    uvs[i * 2 + 1] = (pos.getY(i) - bb.min.y) / dy;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Adds a row of micro-beveled Picatinny rail teeth or MOLLE loops along an axis.
 */
function addMicroRibs(
  b: DetailMeshBuilder,
  count: number,
  matKey: string,
  w: number,
  h: number,
  d: number,
  startX: number,
  startY: number,
  startZ: number,
  stepX: number,
  stepY: number,
  stepZ: number,
  bevelR = 0.0012,
) {
  for (let i = 0; i < count; i++) {
    b.addRoundedBox(
      w,
      h,
      d,
      bevelR,
      matKey,
      startX + i * stepX,
      startY + i * stepY,
      startZ + i * stepZ,
      0,
      0,
      0,
      3,
      2,
    );
  }
}

/**
 * Adds a machined hex/Torx recessed screw head for knife pivots, armor mounts, and weapon receivers.
 */
function addTorxScrew(
  b: DetailMeshBuilder,
  radius: number,
  height: number,
  matOuter: string,
  matInner: string,
  x: number,
  y: number,
  z: number,
  rx = Math.PI / 2,
  ry = 0,
  rz = 0,
) {
  b.addCyl(radius, radius * 1.06, height, 20, matOuter, x, y, z, rx, ry, rz);
  b.addTorus(radius * 0.78, radius * 0.16, 8, 18, matOuter, x, y, z, rx === Math.PI / 2 ? 0 : rx, ry, rz);
  b.addCyl(radius * 0.45, radius * 0.45, height * 1.08, 6, matInner, x, y, z, rx, ry, rz);
}

/**
 * High-poly first-person tactical gloves, forearms, wristwatch & sculpted articulated fingers (~24k tris pair / ~14k single).
 */
export function buildHighPolyHandsBuckets(isCT: boolean, showLeft: boolean): CompiledBuckets {
  const key = `${isCT ? 'CT' : 'T'}_${showLeft ? '2' : '1'}`;
  const cached = handsCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();

  // Helper builds one ultra-detailed contoured arm + cuff + glove + 5 multi-segment fingers
  const addArmAndGlove = (isRight: boolean) => {
    const sign = isRight ? 1 : -1;
    const armGroupX = isRight ? 0.112 : -0.2;
    const armGroupY = isRight ? -0.135 : -0.145;
    const armGroupZ = isRight ? 0.25 : -0.05;
    const armRx = Math.PI / 2 + (isRight ? 0.18 : 0.14);
    const armRz = isRight ? -0.1 : 0.42;

    // Contoured LatheGeometry forearm sleeve with sculpted fabric wrinkle rings
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const y = (t - 0.5) * 0.39;
      const baseR = (isRight ? 0.065 : 0.061) - t * 0.015;
      const wrinkle = Math.sin(t * Math.PI * 10) * 0.0028 + Math.cos(t * Math.PI * 17) * 0.0014;
      pts.push(new THREE.Vector2(baseR + wrinkle, y));
    }
    b.addLathe(pts, 32, 'sleeve', armGroupX, armGroupY, armGroupZ, armRx, 0, armRz);

    // Ribbed cuff rings + velcro strap tab
    const cx = isRight ? 0.095 : -0.125;
    const cy = isRight ? -0.105 : -0.105;
    const cz = isRight ? 0.082 : -0.145;
    for (let i = 0; i < 4; i++) {
      const dz = (i - 1.5) * 0.01;
      b.addTorus(0.053 - i * 0.001, 0.0055, 10, 28, 'cuff', cx, cy + dz * 0.2, cz + dz, 0.18, armRz, 0);
    }
    b.addRoundedBox(0.036, 0.014, 0.024, 0.003, 'knuckle', cx + sign * 0.022, cy + 0.044, cz, 0.18, armRz, 0, 4, 2);

    // Stainless tactical wristwatch on right wrist (beveled knurled bezel, lugs, crown, hour ticks, glowing dial!)
    if (isRight) {
      b.addTorus(0.05, 0.009, 10, 32, 'cuff', 0.088, -0.096, 0.062, 0, -0.1, 0);
      // Watch band stitch studs
      for (let s = 0; s < 10; s++) {
        const ang = (s / 10) * Math.PI * 2;
        if (Math.abs(Math.cos(ang)) < 0.85) {
          b.addCyl(0.0022, 0.0022, 0.006, 8, 'watchMetal', 0.088 + Math.sin(ang) * 0.052, -0.096 + Math.cos(ang) * 0.052, 0.062, ang, 0, 0);
        }
      }
      // Watch housing + knurled dive bezel + side crown
      b.addCyl(0.024, 0.025, 0.012, 32, 'watchMetal', 0.072, -0.052, 0.056, 0, 0, 0.22);
      b.addTorus(0.0215, 0.0042, 10, 32, 'watchMetal', 0.072, -0.046, 0.056, Math.PI / 2, 0.22, 0);
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        b.addBox(0.0028, 0.006, 0.0025, 'watchMetal', 0.072 + Math.cos(a) * 0.024, -0.047, 0.056 + Math.sin(a) * 0.024, 0, -a, 0.22, 1, 1, 1);
      }
      b.addCyl(0.0038, 0.0038, 0.008, 12, 'watchMetal', 0.072, -0.052, 0.082, Math.PI / 2, 0, 0.22);
      // Recessed screen + glowing 12 hour markers
      b.addCyl(0.0175, 0.0175, 0.0025, 24, 'watchFace', 0.07, -0.045, 0.056, 0, 0, 0.22);
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2;
        b.addBox(0.0014, 0.0022, 0.0032, 'watchMetal', 0.07 + Math.sin(a) * 0.014, -0.043, 0.056 + Math.cos(a) * 0.014, 0, a, 0.22, 1, 1, 1);
      }
    }

    // Sculpted rounded tactical glove palm
    const px = isRight ? 0.072 : -0.072;
    const py = isRight ? -0.092 : -0.074;
    const pz = isRight ? 0.022 : -0.2;
    b.addRoundedBox(0.086, 0.068, 0.112, 0.014, 'glove', px, py, pz, 0, 0, 0, 6, 4);

    // Molded carbon-fiber knuckle armor plate + individual domes
    b.addRoundedBox(0.088, 0.02, 0.042, 0.007, 'knuckle', px, py + 0.036, pz - 0.014, 0, 0, 0, 5, 3);
    for (let i = 0; i < 4; i++) {
      const fx = isRight ? 0.022 : -0.032;
      const fy = py - i * 0.0045;
      const fz = isRight ? 0.012 - i * 0.022 : -0.18 - i * 0.02;

      // Proximal finger phalanx
      b.addRoundedBox(0.02, 0.032, 0.021, 0.007, 'glove', fx + sign * 0.008, fy + 0.01, fz, 0, 0, sign * 0.28, 4, 2);
      // Intermediate curved phalanx
      b.addRoundedBox(0.0185, 0.028, 0.019, 0.006, 'glove', fx - sign * 0.004, fy - 0.012, fz, 0, 0, sign * 0.62, 4, 2);
      // Sculpted fingertip cap
      b.addSphere(0.0096, 12, 10, 'skin', fx - sign * 0.011, fy - 0.024, fz, 0.9, 1.05, 0.95);
      // Carbon knuckle dome + secondary flex rib
      b.addSphere(0.0115, 14, 10, 'knuckle', fx + sign * 0.014, fy + 0.028, fz, 1.05, 0.85, 1.0);
      b.addTorus(0.0095, 0.0022, 6, 16, 'cuff', fx + sign * 0.002, fy - 0.001, fz, 0, 0, sign * 0.45);
    }

    // Articulated thumb with nail tip & joint crease
    const tx = isRight ? 0.038 : -0.03;
    const ty = isRight ? -0.058 : -0.042;
    const tz = isRight ? -0.032 : -0.185;
    b.addCyl(0.0125, 0.0148, 0.036, 14, 'glove', tx + sign * 0.006, ty - 0.008, tz + 0.012, Math.PI / 2 - 0.2, 0, sign * 0.35);
    b.addCyl(0.0108, 0.0125, 0.03, 14, 'skin', tx - sign * 0.002, ty + 0.004, tz - 0.012, Math.PI / 2 - 0.14, 0, sign * 0.42);
    b.addSphere(0.0106, 12, 10, 'skin', tx - sign * 0.007, ty + 0.009, tz - 0.026);
  };

  addArmAndGlove(true);
  if (showLeft) addArmAndGlove(false);

  const compiled = b.compileBuckets();
  handsCache.set(key, compiled);
  return compiled;
}

/**
 * Builds just the left OR right high-poly first-person hand so grenades and special
 * props can articulate both hands independently (e.g. left hand pulling pin / lighting wick).
 */
export function buildHighPolySingleHandBuckets(isCT: boolean, side: 'left' | 'right'): CompiledBuckets {
  const key = `${isCT ? 'CT' : 'T'}_single_${side}`;
  const cached = handsCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();
  const isRight = side === 'right';
  const sign = isRight ? 1 : -1;
  const armGroupX = isRight ? 0.112 : -0.2;
  const armGroupY = isRight ? -0.135 : -0.145;
  const armGroupZ = isRight ? 0.25 : -0.05;
  const armRx = Math.PI / 2 + (isRight ? 0.18 : 0.14);
  const armRz = isRight ? -0.1 : 0.42;

  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const y = (t - 0.5) * 0.39;
    const baseR = (isRight ? 0.065 : 0.061) - t * 0.015;
    const wrinkle = Math.sin(t * Math.PI * 10) * 0.0028 + Math.cos(t * Math.PI * 17) * 0.0014;
    pts.push(new THREE.Vector2(baseR + wrinkle, y));
  }
  b.addLathe(pts, 32, 'sleeve', armGroupX, armGroupY, armGroupZ, armRx, 0, armRz);

  const cx = isRight ? 0.095 : -0.125;
  const cy = isRight ? -0.105 : -0.105;
  const cz = isRight ? 0.082 : -0.145;
  for (let i = 0; i < 4; i++) {
    const dz = (i - 1.5) * 0.01;
    b.addTorus(0.053 - i * 0.001, 0.0055, 10, 28, 'cuff', cx, cy + dz * 0.2, cz + dz, 0.18, armRz, 0);
  }
  b.addRoundedBox(0.036, 0.014, 0.024, 0.003, 'knuckle', cx + sign * 0.022, cy + 0.044, cz, 0.18, armRz, 0, 4, 2);

  if (isRight) {
    b.addTorus(0.05, 0.009, 10, 32, 'cuff', 0.088, -0.096, 0.062, 0, -0.1, 0);
    b.addCyl(0.024, 0.025, 0.012, 28, 'watchMetal', 0.072, -0.052, 0.056, 0, 0, 0.22);
    b.addTorus(0.0215, 0.0042, 10, 28, 'watchMetal', 0.072, -0.046, 0.056, Math.PI / 2, 0.22, 0);
    b.addCyl(0.0175, 0.0175, 0.0025, 24, 'watchFace', 0.07, -0.045, 0.056, 0, 0, 0.22);
  }

  const px = isRight ? 0.072 : -0.072;
  const py = isRight ? -0.092 : -0.074;
  const pz = isRight ? 0.022 : -0.2;
  b.addRoundedBox(0.086, 0.068, 0.112, 0.014, 'glove', px, py, pz, 0, 0, 0, 6, 4);
  b.addRoundedBox(0.088, 0.02, 0.042, 0.007, 'knuckle', px, py + 0.036, pz - 0.014, 0, 0, 0, 5, 3);
  for (let i = 0; i < 4; i++) {
    const fx = isRight ? 0.022 : -0.032;
    const fy = py - i * 0.0045;
    const fz = isRight ? 0.012 - i * 0.022 : -0.18 - i * 0.02;
    b.addRoundedBox(0.02, 0.032, 0.021, 0.007, 'glove', fx + sign * 0.008, fy + 0.01, fz, 0, 0, sign * 0.28, 4, 2);
    b.addRoundedBox(0.0185, 0.028, 0.019, 0.006, 'glove', fx - sign * 0.004, fy - 0.012, fz, 0, 0, sign * 0.62, 4, 2);
    b.addSphere(0.0096, 12, 10, 'skin', fx - sign * 0.011, fy - 0.024, fz, 0.9, 1.05, 0.95);
    b.addSphere(0.0115, 14, 10, 'knuckle', fx + sign * 0.014, fy + 0.028, fz, 1.05, 0.85, 1.0);
  }
  const tx = isRight ? 0.038 : -0.03;
  const ty = isRight ? -0.058 : -0.042;
  const tz = isRight ? -0.032 : -0.185;
  b.addCyl(0.0125, 0.0148, 0.036, 14, 'glove', tx + sign * 0.006, ty - 0.008, tz + 0.012, Math.PI / 2 - 0.2, 0, sign * 0.35);
  b.addCyl(0.0108, 0.0125, 0.03, 14, 'skin', tx - sign * 0.002, ty + 0.004, tz - 0.012, Math.PI / 2 - 0.14, 0, sign * 0.42);
  b.addSphere(0.0106, 12, 10, 'skin', tx - sign * 0.007, ty + 0.009, tz - 0.026);

  const compiled = b.compileBuckets();
  handsCache.set(key, compiled);
  return compiled;
}

/**
 * Ultra-detailed high-poly grenade geometry buckets (~42k–52k tris each!).
 * M67 HE literally has hundreds of 3D physically raised fragmentation dimples on a smooth sphere!
 */
export function buildHighPolyGrenadeBuckets(type: GrenadeType): CompiledBuckets {
  const cached = grenadeCache.get(type);
  if (cached) return cached;

  const b = new DetailMeshBuilder();

  if (type === 'molotov') {
    // 96-segment thick-walled curved glass bottle with concave bottom punt & molded neck rings
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -0.088),
      new THREE.Vector2(0.018, -0.086),
      new THREE.Vector2(0.032, -0.095),
      new THREE.Vector2(0.044, -0.095),
      new THREE.Vector2(0.049, -0.082),
      new THREE.Vector2(0.0495, -0.068),
      new THREE.Vector2(0.049, 0.012),
      new THREE.Vector2(0.0465, 0.024),
      new THREE.Vector2(0.039, 0.038),
      new THREE.Vector2(0.029, 0.052),
      new THREE.Vector2(0.021, 0.066),
      new THREE.Vector2(0.0185, 0.082),
      new THREE.Vector2(0.0185, 0.106),
      new THREE.Vector2(0.0225, 0.112),
      new THREE.Vector2(0.0225, 0.118),
      new THREE.Vector2(0.0175, 0.12),
      new THREE.Vector2(0.0145, 0.116),
      new THREE.Vector2(0.0145, 0.072),
    ];
    b.addLathe(profile, 96, 'glass');

    // Molded glass bottle seam rings & shoulder embossing beads
    for (const ry of [-0.078, -0.062, 0.012, 0.084, 0.096, 0.106, 0.113]) {
      const r = ry < 0.02 ? 0.0494 : 0.0195;
      b.addTorus(r, 0.0014, 12, 64, 'glass', 0, ry, 0, Math.PI / 2, 0, 0);
    }
    // Glass knurling grip beads around base heel
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      b.addSphere(0.0022, 8, 8, 'glass', Math.cos(a) * 0.049, -0.072, Math.sin(a) * 0.049);
    }

    // Sloshing curved meniscus amber fuel liquid inside
    const fuelProf = [
      new THREE.Vector2(0.001, -0.082),
      new THREE.Vector2(0.042, -0.082),
      new THREE.Vector2(0.0435, -0.02),
      new THREE.Vector2(0.0435, 0.004),
      new THREE.Vector2(0.036, 0.008),
      new THREE.Vector2(0.001, 0.005),
    ];
    b.addLathe(fuelProf, 64, 'fuel');

    // Curled vintage paper label wrap
    b.addCyl(0.0508, 0.0508, 0.056, 64, 'label', 0, -0.032, 0, 0, -0.9, 0, 8, true);

    // Realistic loosely folded cloth rag wick stuffed inside neck (not spring coils!)
    b.addTube(
      [
        new THREE.Vector3(0, 0.085, 0),
        new THREE.Vector3(0.008, 0.125, 0.004),
        new THREE.Vector3(0.022, 0.155, -0.004),
        new THREE.Vector3(0.032, 0.175, 0.002),
      ],
      40,
      0.011,
      16,
      'rag',
    );
    b.addTube(
      [
        new THREE.Vector3(0.002, 0.122, 0.006),
        new THREE.Vector3(0.022, 0.118, 0.012),
        new THREE.Vector3(0.032, 0.095, 0.014),
        new THREE.Vector3(0.034, 0.072, 0.008),
      ],
      32,
      0.0065,
      12,
      'rag',
    );
    b.addTube(
      [
        new THREE.Vector3(-0.004, 0.124, -0.005),
        new THREE.Vector3(-0.018, 0.116, -0.012),
        new THREE.Vector3(-0.024, 0.094, -0.01),
      ],
      28,
      0.0055,
      12,
      'rag',
    );
  } else if (type === 'hegrenade') {
    // Authentic smooth cast-steel M67 fragmentation grenade (96x72 tessellation + subtle weld seam, zero spiky bumps!)
    b.addSphere(0.055, 96, 72, 'heBody');
    // Subtle equator casting weld line matching real M67 steel shell halves
    b.addTorus(0.0552, 0.0008, 12, 96, 'darkMetal', 0, 0, 0, Math.PI / 2, 0, 0);
    // Subtle stamped protective base dimple ring
    b.addTorus(0.022, 0.0014, 10, 48, 'darkMetal', 0, -0.05, 0, Math.PI / 2, 0, 0);

    // Machined threaded steel neck collar
    for (let t = 0; t < 4; t++) {
      b.addTorus(0.0212, 0.002, 12, 48, 'darkMetal', 0, 0.049 + t * 0.0048, 0, Math.PI / 2, 0, 0);
    }
    b.addCyl(0.0195, 0.0245, 0.028, 48, 'darkMetal', 0, 0.054, 0);

    // M213 fuze housing + striker hinge pins
    b.addRoundedBox(0.03, 0.03, 0.034, 0.004, 'steel', 0, 0.074, 0, 0, 0, 0, 6, 3);
    addTorxScrew(b, 0.0045, 0.036, 'steel', 'darkMetal', 0.008, 0.078, 0, Math.PI / 2, 0, 0);
    addTorxScrew(b, 0.0038, 0.034, 'steel', 'darkMetal', -0.009, 0.072, 0, Math.PI / 2, 0, 0);

    // Curved beveled M213 safety spoon lever
    const sp = new THREE.Shape();
    sp.moveTo(0, 0.018);
    sp.quadraticCurveTo(0.048, 0.014, 0.058, -0.028);
    sp.lineTo(0.058, -0.082);
    sp.lineTo(0.047, -0.082);
    sp.lineTo(0.047, -0.026);
    sp.quadraticCurveTo(0.036, 0.005, 0, 0.006);
    sp.closePath();
    b.addGeometry(
      new THREE.ExtrudeGeometry(sp, {
        depth: 0.018,
        bevelEnabled: true,
        bevelSize: 0.0022,
        bevelThickness: 0.0022,
        bevelSegments: 4,
        curveSegments: 32,
      }),
      'spoon',
      0.005,
      0.068,
      -0.009,
    );

    // Split cotter pin + beveled pull ring
    b.addCyl(0.0022, 0.0022, 0.048, 12, 'steel', -0.004, 0.074, 0.002, Math.PI / 2, 0, 0);
    b.addTorus(0.018, 0.0034, 16, 48, 'steel', -0.026, 0.07, 0.012, 0, 0.4, 0);
    b.addTorus(0.018, 0.0032, 14, 48, 'steel', -0.027, 0.071, 0.014, 0.06, 0.4, 0);
  } else {
    // M84 Flashbang / M18 Smoke Canister — 72-seg machined body with real 3D vent ports, crimp rings, knurled caps!
    const isFlash = type === 'flashbang';
    const bodyMat = isFlash ? 'flashBody' : 'smokeBody';
    const capMat = isFlash ? 'steel' : 'darkMetal';

    b.addCyl(0.044, 0.044, 0.145, 72, bodyMat, 0, 0, 0, 0, 0, 0, 12);

    // Top & bottom beveled crimp caps + knurled hex grip rims
    for (const dir of [-1, 1]) {
      const cy = dir * 0.072;
      b.addCyl(0.0475, 0.0475, 0.016, 72, capMat, 0, cy, 0);
      b.addTorus(0.0478, 0.003, 12, 72, capMat, 0, cy + dir * 0.006, 0, Math.PI / 2, 0, 0);
      b.addTorus(0.0468, 0.0026, 12, 72, capMat, 0, cy - dir * 0.007, 0, Math.PI / 2, 0, 0);
      // 36 machined knurling grooves around crimp cap
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        b.addBox(0.0028, 0.015, 0.003, capMat, Math.cos(a) * 0.0475, cy, Math.sin(a) * 0.0475, 0, -a, 0, 1, 1, 1);
      }
    }

    // Physical 3D gas/flash vent port bezels wrapping the canister!
    const ventRows = isFlash ? [-0.036, 0, 0.036] : [0.052, -0.052];
    for (const vy of ventRows) {
      for (let v = 0; v < 12; v++) {
        const a = (v / 12) * Math.PI * 2;
        b.addTorus(0.0068, 0.0018, 10, 20, capMat, Math.cos(a) * 0.0445, vy, Math.sin(a) * 0.0445, 0, -a + Math.PI / 2, 0);
        b.addCyl(0.0055, 0.0055, 0.004, 14, 'darkMetal', Math.cos(a) * 0.0432, vy, Math.sin(a) * 0.0432, 0, 0, Math.PI / 2);
      }
    }

    // Threaded fuze tower + striker lever + split ring
    for (let t = 0; t < 4; t++) {
      b.addTorus(0.0195, 0.002, 10, 36, 'steel', 0, 0.08 + t * 0.005, 0, Math.PI / 2, 0, 0);
    }
    b.addCyl(0.018, 0.023, 0.038, 36, 'steel', 0, 0.092, 0);
    b.addRoundedBox(0.026, 0.024, 0.03, 0.004, 'steel', 0, 0.11, 0, 0, 0, 0, 5, 3);
    addTorxScrew(b, 0.0038, 0.032, 'steel', 'darkMetal', 0.008, 0.11, 0);

    const lever = new THREE.Shape();
    lever.moveTo(0, 0.018);
    lever.lineTo(0.038, 0.01);
    lever.lineTo(0.046, -0.018);
    lever.lineTo(0.046, -0.115);
    lever.lineTo(0.039, -0.115);
    lever.lineTo(0.039, -0.016);
    lever.lineTo(0.032, 0.002);
    lever.lineTo(0, 0.008);
    lever.closePath();
    b.addGeometry(
      new THREE.ExtrudeGeometry(lever, {
        depth: 0.018,
        bevelEnabled: true,
        bevelSize: 0.0018,
        bevelThickness: 0.0018,
        bevelSegments: 4,
        curveSegments: 24,
      }),
      capMat,
      0.006,
      0.105,
      -0.009,
    );
    b.addTorus(0.017, 0.0034, 16, 48, 'steel', -0.028, 0.096, 0.011, 0, 0.5, 0);
    b.addCyl(0.002, 0.002, 0.044, 12, 'steel', -0.004, 0.104, 0.002, Math.PI / 2, 0, 0);
  }

  const compiled = b.compileBuckets();
  grenadeCache.set(type, compiled);
  return compiled;
}

/**
 * High-poly Butterfly Knife handle bucket (~11k tris per handle, cached cleanly).
 */
export function buildHighPolyBalisongHandleBuckets(isBite: boolean): CompiledBuckets {
  const key = `bali_handle_${isBite ? 'bite' : 'safe'}`;
  const cached = knifePartCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();
  const dirY = isBite ? -1 : 1;

  const hShape = new THREE.Shape();
  hShape.moveTo(-0.008, -0.011);
  hShape.quadraticCurveTo(0.085, dirY * 0.004 - 0.012, 0.195, dirY * 0.008 - 0.014);
  hShape.quadraticCurveTo(0.212, dirY * 0.008, 0.195, dirY * 0.008 + 0.014);
  hShape.quadraticCurveTo(0.085, dirY * 0.004 + 0.012, -0.008, 0.011);
  hShape.closePath();

  // Punch 3 ultra-smooth oval cutouts (real see-through balisong skeleton!)
  for (let i = 0; i < 3; i++) {
    const cx = 0.052 + i * 0.05;
    const cy = dirY * (0.002 + i * 0.0022);
    const hole = new THREE.Path();
    hole.absellipse(cx, cy, 0.015 - i * 0.0012, 0.0052, 0, Math.PI * 2, true, 0);
    hShape.holes.push(hole);
  }

  const bodyGeo = new THREE.ExtrudeGeometry(hShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelSize: 0.002,
    bevelThickness: 0.002,
    bevelSegments: 6,
    curveSegments: 48,
  });
  bodyGeo.translate(0, 0, -0.009);
  b.addGeometry(bodyGeo, isBite ? 'darkScale' : 'handle');

  // Inner anodized titanium spine liner + decorative chamfered milled slots
  b.addRoundedBox(0.188, 0.0055, 0.0215, 0.0014, 'liner', 0.095, dirY * 0.012, 0, 0, 0, dirY * 0.04, 4, 2);
  addMicroRibs(b, 14, 'edge', 0.0038, 0.0025, 0.0225, 0.028, dirY * 0.014, 0, 0.011, dirY * 0.0005, 0, 0.0005);

  // Oversized chamfered pivot screw + dual-sided star Torx spacer barrels!
  addTorxScrew(b, 0.0072, 0.028, 'edge', 'darkScale', 0, 0, 0);
  for (let s = 0; s < 3; s++) {
    const sx = 0.028 + s * 0.072;
    const sy = dirY * 0.0058;
    addTorxScrew(b, 0.0038, 0.024, 'edge', 'darkScale', sx, sy, 0);
    // Knurled steel barrel spacer nested inside handle channel
    b.addCyl(0.0048, 0.0048, 0.012, 18, 'steel', sx, sy, 0, Math.PI / 2, 0, 0);
  }

  // Curved sculpted spring T-latch on bite handle tail
  if (isBite) {
    b.addCyl(0.004, 0.004, 0.036, 18, 'steel', 0.214, -0.009, 0, 0, 0, Math.PI / 2);
    b.addRoundedBox(0.012, 0.026, 0.013, 0.003, 'edge', 0.232, -0.009, 0, 0, 0, 0, 5, 3);
    addMicroRibs(b, 4, 'steel', 0.002, 0.002, 0.0145, 0.228, -0.016, 0, 0, 0.0048, 0, 0.0004);
  }

  const compiled = b.compileBuckets();
  knifePartCache.set(key, compiled);
  return compiled;
}

/**
 * High-poly Butterfly Knife blade (~24k tris with hollow-ground bevels, jimping notches & machined fuller).
 */
export function buildHighPolyBalisongBladeBuckets(): CompiledBuckets {
  const key = 'bali_blade';
  const cached = knifePartCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();
  const bShape = new THREE.Shape();
  bShape.moveTo(0.012, -0.015);
  bShape.lineTo(-0.145, -0.013);
  bShape.quadraticCurveTo(-0.225, -0.009, -0.275, 0.012);
  bShape.quadraticCurveTo(-0.215, 0.029, -0.155, 0.024);
  bShape.lineTo(-0.125, 0.019);
  bShape.lineTo(0.012, 0.021);
  bShape.closePath();

  const bGeo = new THREE.ExtrudeGeometry(bShape, {
    depth: 0.009,
    bevelEnabled: true,
    bevelSize: 0.0024,
    bevelThickness: 0.0026,
    bevelSegments: 8,
    curveSegments: 64,
  });
  bGeo.translate(0, 0.002, -0.0045);
  b.addGeometry(bGeo, 'blade');

  // Gleaming razor cutting-edge bevel + machined spine jimping + recessed blood fuller
  b.addRoundedBox(0.215, 0.0038, 0.0045, 0.001, 'edge', -0.125, -0.011, 0, 0, 0, -0.03, 4, 2);
  b.addRoundedBox(0.115, 0.0058, 0.014, 0.0015, 'darkScale', -0.088, 0.008, 0, 0, 0, 0, 4, 2);
  // 14 crisp thumb jimping serrations along blade spine!
  addMicroRibs(b, 14, 'edge', 0.0036, 0.004, 0.011, -0.01, 0.024, 0, -0.0068, 0, 0, 0.0005);

  // Tang block + twin hardened zen pins
  b.addRoundedBox(0.04, 0.046, 0.0155, 0.003, 'steel', 0.004, 0.002, 0, 0, 0, 0, 5, 3);
  addTorxScrew(b, 0.0042, 0.019, 'edge', 'darkScale', -0.005, 0.016, 0);
  addTorxScrew(b, 0.0042, 0.019, 'edge', 'darkScale', -0.005, -0.012, 0);

  const compiled = b.compileBuckets();
  if (compiled.blade) normalizeGeometryUVs(compiled.blade);
  knifePartCache.set(key, compiled);
  return compiled;
}

/**
 * Separate hinged Flip Knife blade centered at its pivot screw (0, 0, 0) so the blade
 * physically folds open and closed inside the handle channel.
 */
export function buildHighPolyFlipBladeBuckets(): CompiledBuckets {
  const key = 'flip_blade_hinged';
  const cached = knifePartCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();
  const bShape = new THREE.Shape();
  bShape.moveTo(0.0, -0.017);
  bShape.quadraticCurveTo(-0.109, -0.019, -0.209, -0.007);
  bShape.quadraticCurveTo(-0.279, 0.011, -0.309, 0.045);
  bShape.quadraticCurveTo(-0.234, 0.037, -0.159, 0.023);
  bShape.quadraticCurveTo(-0.074, 0.019, 0.0, 0.021);
  bShape.closePath();

  const bGeo = new THREE.ExtrudeGeometry(bShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelSize: 0.0024,
    bevelThickness: 0.0024,
    bevelSegments: 8,
    curveSegments: 56,
  });
  bGeo.translate(0, 0, -0.005);
  b.addGeometry(bGeo, 'blade');
  b.addRoundedBox(0.22, 0.003, 0.004, 0.001, 'edge', -0.144, -0.012, 0, 0, 0, 0.06, 4, 2);
  // Thumb stud flipper tab mounted near the pivot
  b.addCyl(0.005, 0.005, 0.022, 14, 'steel', -0.022, 0.024, 0, Math.PI / 2, 0, 0);

  const compiled = b.compileBuckets();
  knifePartCache.set(key, compiled);
  return compiled;
}

/**
 * Separate Flip Knife ergonomic handle with recessed pivot screw housing at (0.014, 0.003, 0).
 */
export function buildHighPolyFlipHandleBuckets(): CompiledBuckets {
  const key = 'flip_handle_hinged';
  const cached = knifePartCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();
  const hShape = new THREE.Shape();
  hShape.moveTo(0.016, -0.018);
  hShape.quadraticCurveTo(0.11, -0.026, 0.185, -0.042);
  hShape.lineTo(0.195, -0.008);
  hShape.quadraticCurveTo(0.11, 0.022, 0.016, 0.026);
  hShape.closePath();
  const hGeo = new THREE.ExtrudeGeometry(hShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSize: 0.0032,
    bevelThickness: 0.0032,
    bevelSegments: 6,
    curveSegments: 40,
  });
  hGeo.translate(0, 0, -0.011);
  b.addGeometry(hGeo, 'darkScale');
  addTorxScrew(b, 0.009, 0.032, 'steel', 'edge', 0.014, 0.003, 0);
  addTorxScrew(b, 0.0045, 0.031, 'steel', 'darkScale', 0.165, -0.022, 0);
  b.addRoundedBox(0.17, 0.004, 0.014, 0.001, 'steel', 0.105, 0.014, 0, 0, 0, -0.18, 4, 2);

  const compiled = b.compileBuckets();
  knifePartCache.set(key, compiled);
  return compiled;
}

/**
 * High-poly Karambit / Skeleton / M9 / Bayonet complete knife buckets (~34k–44k tris!).
 */
export function buildHighPolyFixedKnifeBuckets(knifeModel: Exclude<KnifeModelId, 'butterfly'>): CompiledBuckets {
  const key = `fixed_${knifeModel}`;
  const cached = knifePartCache.get(key);
  if (cached) return cached;

  const b = new DetailMeshBuilder();

  if (knifeModel === 'karambit') {
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.01, 0.016);
    bladeShape.quadraticCurveTo(-0.07, 0.068, -0.17, 0.058);
    bladeShape.quadraticCurveTo(-0.23, 0.042, -0.265, -0.028);
    bladeShape.quadraticCurveTo(-0.185, 0.018, -0.095, 0.016);
    bladeShape.quadraticCurveTo(-0.035, 0.01, 0.01, -0.024);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelSize: 0.0032,
      bevelThickness: 0.0032,
      bevelSegments: 9,
      curveSegments: 72,
    });
    bladeGeo.translate(0, 0, -0.006);
    b.addGeometry(bladeGeo, 'blade');

    // Inner razor claw jimping notches seated flush along curved upper spine edge
    addMicroRibs(b, 8, 'edge', 0.0032, 0.0032, 0.011, -0.014, 0.036, 0, -0.007, 0.002, 0, 0.0004);

    const gripShape = new THREE.Shape();
    gripShape.moveTo(0.01, 0.02);
    gripShape.quadraticCurveTo(0.085, 0.038, 0.145, 0.006);
    gripShape.lineTo(0.155, -0.034);
    gripShape.quadraticCurveTo(0.09, -0.014, 0.01, -0.026);
    gripShape.closePath();
    const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelSize: 0.0035,
      bevelThickness: 0.0035,
      bevelSegments: 7,
      curveSegments: 48,
    });
    gripGeo.translate(0, 0, -0.012);
    b.addGeometry(gripGeo, 'handle');

    // Machined G10 grip texture ribs + recessed Torx rivets
    addMicroRibs(b, 12, 'handle', 0.004, 0.036, 0.027, 0.026, -0.001, 0, 0.0098, -0.0004, 0, 0.0008);
    for (let i = 0; i < 3; i++) {
      addTorxScrew(b, 0.0052, 0.033, 'steel', 'edge', 0.04 + i * 0.038, 0.002 - i * 0.003, 0);
    }

    // Iconic chamfered oversized Karambit finger ring with double bevel lip
    b.addTorus(0.027, 0.0078, 22, 64, 'steel', 0.172, -0.02, 0);
    b.addTorus(0.0215, 0.003, 12, 48, 'edge', 0.172, -0.02, 0);
  } else if (knifeModel === 'skeleton') {
    const sShape = new THREE.Shape();
    sShape.moveTo(0.17, -0.015);
    sShape.lineTo(0.0, -0.018);
    sShape.lineTo(-0.18, -0.004);
    sShape.quadraticCurveTo(-0.24, 0.012, -0.26, 0.036);
    sShape.quadraticCurveTo(-0.15, 0.044, 0.0, 0.024);
    sShape.lineTo(0.17, 0.022);
    sShape.closePath();

    const holePath = new THREE.Path();
    holePath.absarc(0.085, 0.003, 0.017, 0, Math.PI * 2, true);
    sShape.holes.push(holePath);

    const skelGeo = new THREE.ExtrudeGeometry(sShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelSize: 0.0026,
      bevelThickness: 0.0026,
      bevelSegments: 9,
      curveSegments: 64,
    });
    skelGeo.translate(0, 0, -0.006);
    b.addGeometry(skelGeo, 'blade');

    // Braided paracord wraps around handle end
    for (let i = 0; i < 8; i++) {
      b.addTorus(0.022, 0.0042, 12, 32, 'handle', 0.125 + i * 0.0068, 0.003, 0, 0, Math.PI / 2, 0.08);
    }
    b.addTorus(0.018, 0.0042, 18, 48, 'edge', 0.085, 0.003, 0);
    addMicroRibs(b, 12, 'edge', 0.0035, 0.004, 0.013, -0.01, 0.028, 0, -0.009, 0.001, 0, 0.0004);
  } else if (knifeModel === 'talon') {
    // CS2 Talon Knife: aggressive curved claw, pronounced serrated sawtooth spine, ivory handle scales, brass rivets, oversized chamfered ring!
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.014, 0.02);
    bladeShape.quadraticCurveTo(-0.07, 0.078, -0.18, 0.064);
    bladeShape.quadraticCurveTo(-0.245, 0.044, -0.285, -0.036);
    bladeShape.quadraticCurveTo(-0.195, 0.014, -0.105, 0.012);
    bladeShape.quadraticCurveTo(-0.038, 0.006, 0.014, -0.028);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.013,
      bevelEnabled: true,
      bevelSize: 0.0034,
      bevelThickness: 0.0034,
      bevelSegments: 9,
      curveSegments: 72,
    });
    bladeGeo.translate(0, 0, -0.0065);
    b.addGeometry(bladeGeo, 'blade');

    // Iconic serrated Talon spine sawteeth along the outer curve
    for (let t = 0; t < 7; t++) {
      const tx = -0.038 - t * 0.021;
      const ty = 0.046 + Math.sin((t / 6) * Math.PI) * 0.022;
      b.addGeometry(new THREE.ConeGeometry(0.0065, 0.016, 6), 'edge', tx, ty, 0, 0, 0, 0.25 - t * 0.14);
    }

    // Carved ergonomic ivory/cream handle scales
    const gripShape = new THREE.Shape();
    gripShape.moveTo(0.012, 0.022);
    gripShape.quadraticCurveTo(0.068, 0.042, 0.115, 0.024);
    gripShape.quadraticCurveTo(0.155, 0.012, 0.165, -0.012);
    gripShape.lineTo(0.158, -0.038);
    gripShape.quadraticCurveTo(0.105, -0.01, 0.062, -0.03);
    gripShape.quadraticCurveTo(0.035, -0.016, 0.012, -0.028);
    gripShape.closePath();
    const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      bevelSegments: 7,
      curveSegments: 48,
    });
    gripGeo.translate(0, 0, -0.013);
    b.addGeometry(gripGeo, 'ivory');

    // Full-tang steel spine liner & machined bolster guard
    b.addRoundedBox(0.152, 0.012, 0.016, 0.003, 'steel', 0.088, 0.028, 0, 0, 0, -0.14, 5, 2);
    b.addRoundedBox(0.024, 0.056, 0.032, 0.005, 'steel', 0.014, -0.002, 0, 0, 0, 0.12, 5, 3);

    // 4 recessed brass grip rivets
    for (let i = 0; i < 4; i++) {
      addTorxScrew(b, 0.0055, 0.036, 'brass', 'darkScale', 0.038 + i * 0.032, 0.006 - i * 0.003, 0);
    }

    // Oversized chamfered Talon finger ring
    b.addTorus(0.033, 0.0086, 24, 64, 'steel', 0.186, -0.022, 0);
    b.addTorus(0.0265, 0.0032, 12, 48, 'edge', 0.186, -0.022, 0);
    // Decorative brass pommel inlay collar
    b.addTorus(0.038, 0.003, 10, 48, 'brass', 0.186, -0.022, 0);
  } else if (knifeModel === 'stiletto') {
    // CS2 Stiletto Knife: sleek Italian switchblade spear-point dagger with curved crossguard bolsters & brass button!
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.012, -0.013);
    bladeShape.lineTo(-0.22, -0.009);
    bladeShape.quadraticCurveTo(-0.275, -0.005, -0.305, 0.0);
    bladeShape.quadraticCurveTo(-0.275, 0.007, -0.22, 0.013);
    bladeShape.lineTo(0.012, 0.016);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelSize: 0.0022,
      bevelThickness: 0.0026,
      bevelSegments: 9,
      curveSegments: 64,
    });
    bladeGeo.translate(0, 0, -0.004);
    b.addGeometry(bladeGeo, 'blade');

    // Center diamond fuller ridge + gleaming false edge bevel
    b.addRoundedBox(0.245, 0.0034, 0.012, 0.001, 'edge', -0.125, 0.0015, 0, 0, 0, 0.006, 4, 2);
    b.addRoundedBox(0.21, 0.0028, 0.005, 0.0008, 'edge', -0.12, -0.011, 0, 0, 0, -0.015, 4, 2);

    // Classic Italian swivel bolster crossguard (swept twin arms)
    b.addRoundedBox(0.02, 0.088, 0.024, 0.006, 'steel', 0.008, 0.001, 0, 0, 0, 0, 6, 3);
    b.addSphere(0.011, 14, 12, 'edge', 0.008, 0.048, 0, 0.8, 0.8, 1.1);
    b.addSphere(0.011, 14, 12, 'edge', 0.008, -0.046, 0, 0.8, 0.8, 1.1);

    // Slim sculpted tapered handle scales (dark horn/wood) + brass liners + end pommel bolster
    const hShape = new THREE.Shape();
    hShape.moveTo(0.018, -0.014);
    hShape.quadraticCurveTo(0.095, -0.016, 0.175, -0.013);
    hShape.quadraticCurveTo(0.195, -0.008, 0.195, 0.002);
    hShape.quadraticCurveTo(0.195, 0.012, 0.175, 0.016);
    hShape.quadraticCurveTo(0.095, 0.018, 0.018, 0.016);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.021,
      bevelEnabled: true,
      bevelSize: 0.0032,
      bevelThickness: 0.0032,
      bevelSegments: 7,
      curveSegments: 48,
    });
    hGeo.translate(0, 0, -0.0105);
    b.addGeometry(hGeo, 'darkScale');

    // Brass liners & iconic Italian switchblade firing button + safety slide!
    b.addRoundedBox(0.168, 0.004, 0.024, 0.001, 'brass', 0.104, 0.017, 0, 0, 0, 0, 4, 2);
    b.addRoundedBox(0.168, 0.004, 0.024, 0.001, 'brass', 0.104, -0.015, 0, 0, 0, 0, 4, 2);
    // Steel rear pommel bolster
    b.addRoundedBox(0.028, 0.032, 0.028, 0.006, 'steel', 0.184, 0.001, 0, 0, 0, 0, 6, 3);
    // Firing button & safety slide switch
    b.addCyl(0.0085, 0.0085, 0.03, 24, 'brass', 0.068, 0.002, 0, Math.PI / 2, 0, 0);
    b.addTorus(0.0092, 0.0018, 8, 24, 'steel', 0.068, 0.002, 0.014);
    b.addRoundedBox(0.016, 0.008, 0.028, 0.002, 'steel', 0.118, 0.002, 0, 0, 0, 0, 4, 2);
    // Brass scale rivets
    addTorxScrew(b, 0.0036, 0.029, 'brass', 'darkScale', 0.034, 0.002, 0);
    addTorxScrew(b, 0.0036, 0.029, 'brass', 'darkScale', 0.152, 0.002, 0);
  } else if (knifeModel === 'flip') {
    // CS2 Flip Knife: sweeping Persian trailing-point folder blade with sleek curved grip & pivot screw
    const bShape = new THREE.Shape();
    bShape.moveTo(0.014, -0.014);
    bShape.quadraticCurveTo(-0.095, -0.016, -0.195, -0.004);
    bShape.quadraticCurveTo(-0.265, 0.014, -0.295, 0.048);
    bShape.quadraticCurveTo(-0.22, 0.04, -0.145, 0.026);
    bShape.quadraticCurveTo(-0.06, 0.022, 0.014, 0.024);
    bShape.closePath();

    const bGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelSize: 0.0024,
      bevelThickness: 0.0024,
      bevelSegments: 8,
      curveSegments: 56,
    });
    bGeo.translate(0, 0, -0.005);
    b.addGeometry(bGeo, 'blade');
    b.addRoundedBox(0.22, 0.003, 0.004, 0.001, 'edge', -0.13, -0.009, 0, 0, 0, 0.06, 4, 2);

    // Swept ergonomic folder handle + machined steel pivot screw
    const hShape = new THREE.Shape();
    hShape.moveTo(0.016, -0.018);
    hShape.quadraticCurveTo(0.11, -0.026, 0.185, -0.042);
    hShape.lineTo(0.195, -0.008);
    hShape.quadraticCurveTo(0.11, 0.022, 0.016, 0.026);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSize: 0.0032,
      bevelThickness: 0.0032,
      bevelSegments: 6,
      curveSegments: 40,
    });
    hGeo.translate(0, 0, -0.011);
    b.addGeometry(hGeo, 'darkScale');
    addTorxScrew(b, 0.009, 0.032, 'steel', 'edge', 0.014, 0.003, 0);
    addTorxScrew(b, 0.0045, 0.031, 'steel', 'darkScale', 0.165, -0.022, 0);
    b.addRoundedBox(0.17, 0.004, 0.014, 0.001, 'steel', 0.105, 0.014, 0, 0, 0, -0.18, 4, 2);
  } else if (knifeModel === 'gut') {
    // CS2 Gut Knife: wide heavy belly blade with signature hooked dorsal spine & sculpted rosewood handle
    const bShape = new THREE.Shape();
    bShape.moveTo(0.012, -0.02);
    bShape.quadraticCurveTo(-0.08, -0.042, -0.175, -0.034);
    bShape.quadraticCurveTo(-0.245, -0.018, -0.275, 0.022);
    // Iconic gut hook notch near spine tip
    bShape.lineTo(-0.228, 0.028);
    bShape.quadraticCurveTo(-0.212, 0.012, -0.194, 0.018);
    bShape.lineTo(-0.205, 0.042);
    bShape.quadraticCurveTo(-0.11, 0.048, 0.012, 0.028);
    bShape.closePath();

    const bGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelSize: 0.0028,
      bevelThickness: 0.0028,
      bevelSegments: 8,
      curveSegments: 52,
    });
    bGeo.translate(0, 0, -0.006);
    b.addGeometry(bGeo, 'blade');
    b.addRoundedBox(0.2, 0.0036, 0.004, 0.001, 'edge', -0.115, -0.032, 0, 0, 0, 0.04, 4, 2);

    // Warm wooden rounded grip scales with brass guard bolster
    b.addRoundedBox(0.022, 0.068, 0.028, 0.005, 'steel', 0.014, 0.002, 0, 0, 0, 0, 5, 3);
    b.addRoundedBox(0.165, 0.042, 0.03, 0.009, 'ivory', 0.1, 0.002, 0, 0, 0, -0.08, 6, 3);
    for (let i = 0; i < 3; i++) {
      addTorxScrew(b, 0.0052, 0.036, 'brass', 'darkScale', 0.048 + i * 0.045, 0.004 - i * 0.004, 0);
    }
  } else if (knifeModel === 'kukri') {
    // CS2 Kukri Knife: heavy forward-curved Nepalese combat blade with deep bellied recurve!
    const bShape = new THREE.Shape();
    bShape.moveTo(0.014, -0.018);
    bShape.quadraticCurveTo(-0.07, -0.012, -0.135, -0.032);
    bShape.quadraticCurveTo(-0.225, -0.068, -0.295, -0.012);
    bShape.quadraticCurveTo(-0.265, 0.056, -0.175, 0.062);
    bShape.quadraticCurveTo(-0.08, 0.042, 0.014, 0.024);
    bShape.closePath();

    const bGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: 0.013,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 8,
      curveSegments: 64,
    });
    bGeo.translate(0, 0, -0.0065);
    b.addGeometry(bGeo, 'blade');
    // Traditional Cho notch at heel + gleaming fuller ridge
    b.addRoundedBox(0.13, 0.005, 0.016, 0.001, 'darkScale', -0.09, 0.028, 0, 0, 0, -0.14, 4, 2);

    // Sculpted tactical grip with flared pommel guard
    b.addRoundedBox(0.024, 0.062, 0.028, 0.005, 'steel', 0.015, 0.002, 0, 0, 0, 0, 5, 3);
    b.addRoundedBox(0.155, 0.038, 0.03, 0.008, 'handle', 0.098, -0.004, 0, 0, 0, -0.06, 6, 3);
    addMicroRibs(b, 8, 'darkScale', 0.005, 0.041, 0.032, 0.038, -0.002, 0, 0.015, -0.001, 0, 0.0006);
    b.addRoundedBox(0.026, 0.056, 0.03, 0.006, 'steel', 0.178, -0.01, 0, 0, 0, 0.12, 5, 3);
  } else if (knifeModel === 'ursus') {
    // CS2 Ursus Knife: bold faceted tactical tanto spear blade with clean angular bevel & dual rivets!
    const bShape = new THREE.Shape();
    bShape.moveTo(0.014, -0.02);
    bShape.lineTo(-0.21, -0.019);
    bShape.lineTo(-0.285, 0.008);
    bShape.lineTo(-0.218, 0.03);
    bShape.lineTo(0.014, 0.028);
    bShape.closePath();

    const bGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: 0.013,
      bevelEnabled: true,
      bevelSize: 0.0032,
      bevelThickness: 0.003,
      bevelSegments: 7,
      curveSegments: 32,
    });
    bGeo.translate(0, 0, -0.0065);
    b.addGeometry(bGeo, 'blade');
    // Sharp tanto tip bevel highlight
    b.addRoundedBox(0.082, 0.004, 0.005, 0.001, 'edge', -0.246, -0.004, 0, 0, 0, -0.34, 4, 2);

    // Blocky yet chamfered tactical handle + prominent steel twin pins & guard
    b.addRoundedBox(0.018, 0.068, 0.03, 0.004, 'steel', 0.012, 0.004, 0, 0, 0, 0, 5, 3);
    b.addRoundedBox(0.16, 0.044, 0.03, 0.007, 'handle', 0.098, 0.003, 0, 0, 0, 0, 5, 3);
    addTorxScrew(b, 0.006, 0.036, 'steel', 'darkScale', 0.055, 0.003, 0);
    addTorxScrew(b, 0.006, 0.036, 'steel', 'darkScale', 0.145, 0.003, 0);
  } else {
    // M9 Bayonet / Bayonet — deeply grooved grip rings, beveled crossguard, wire-cutter slot & razor sawtooth teeth!
    const isM9 = knifeModel === 'm9_bayonet';
    b.addCyl(0.019, 0.021, 0.145, 48, 'handle', 0.075, 0, 0, 0, 0, Math.PI / 2, 8);
    for (let i = 0; i < 9; i++) {
      b.addTorus(0.0212, 0.0032, 14, 48, 'steel', 0.014 + i * 0.0155, 0, 0, 0, Math.PI / 2, 0);
    }
    b.addCyl(0.0235, 0.0235, 0.022, 32, 'steel', 0.155, 0, 0, 0, 0, Math.PI / 2);
    addTorxScrew(b, 0.006, 0.026, 'edge', 'steel', 0.165, 0, 0, 0, 0, Math.PI / 2);

    b.addRoundedBox(0.018, 0.11, 0.024, 0.004, 'steel', 0, 0.01, 0, 0, 0, 0, 6, 3);
    b.addTorus(0.014, 0.0032, 12, 32, 'edge', 0, 0.056, 0); // bayonet barrel ring

    const bShape = new THREE.Shape();
    const bLen = isM9 ? 0.28 : 0.24;
    const bH = isM9 ? 0.052 : 0.038;
    bShape.moveTo(0, -bH * 0.4);
    bShape.lineTo(-bLen * 0.78, -bH * 0.32);
    bShape.lineTo(-bLen, 0.006);
    bShape.lineTo(-bLen * 0.76, bH * 0.56);
    bShape.lineTo(0, bH * 0.56);
    bShape.closePath();

    if (isM9) {
      const slot = new THREE.Path();
      slot.moveTo(-0.095, -0.004);
      slot.lineTo(-0.15, -0.004);
      slot.lineTo(-0.15, 0.014);
      slot.lineTo(-0.095, 0.014);
      slot.closePath();
      bShape.holes.push(slot);
    }

    const bladeGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelSize: 0.0024,
      bevelThickness: 0.0024,
      bevelSegments: 9,
      curveSegments: 56,
    });
    bladeGeo.translate(-0.008, 0.004, -0.0055);
    b.addGeometry(bladeGeo, 'blade');

    if (isM9) {
      for (let t = 0; t < 11; t++) {
        b.addGeometry(new THREE.ConeGeometry(0.0062, 0.015, 6), 'edge', -0.032 - t * 0.0165, 0.039, 0);
      }
    }
  }

  const compiled = b.compileBuckets();
  if (compiled.blade) normalizeGeometryUVs(compiled.blade);
  knifePartCache.set(key, compiled);
  return compiled;
}

/**
 * Adds high-detail rifle attachments & machined micro-features onto an existing first-person firearm group!
 */
export function buildHighPolyGunDetailOverlay(
  isPistol: boolean,
  isSniper: boolean,
  recH: number,
  barrelLen: number,
  barrelZ: number,
  mats: Record<string, THREE.Material>,
): THREE.Group {
  const b = new DetailMeshBuilder();

  if (!isPistol) {
    // Full-length quad Picatinny rail teeth (top, left, right, bottom)
    addMicroRibs(b, 18, 'darkMetal', 0.029, 0.007, 0.009, 0, recH * 0.5 + 0.01, -0.04, 0, 0, -0.018, 0.0008);
    addMicroRibs(b, 10, 'darkMetal', 0.006, 0.018, 0.01, -0.027, 0.0, -0.34, 0, 0, -0.018, 0.0008);
    addMicroRibs(b, 10, 'darkMetal', 0.006, 0.018, 0.01, 0.027, 0.0, -0.34, 0, 0, -0.018, 0.0008);
    addMicroRibs(b, 10, 'darkMetal', 0.022, 0.006, 0.01, 0, -0.032, -0.34, 0, 0, -0.018, 0.0008);

    // Barrel cooling rings / fluting collar fins
    for (let i = 0; i < 8; i++) {
      b.addTorus(0.0155, 0.0022, 8, 24, 'gunSteel', 0, 0.02, barrelZ + barrelLen * 0.35 - i * 0.026);
    }
    // Receiver fastener screws & rivets
    for (let i = 0; i < 5; i++) {
      addTorxScrew(b, 0.0038, 0.059, 'chrome', 'darkMetal', 0, 0.016 - (i % 2) * 0.022, -0.05 - i * 0.068, 0, 0, Math.PI / 2);
    }
    // Slotted muzzle brake ports
    for (let i = 0; i < 3; i++) {
      b.addTorus(0.0175, 0.0022, 8, 24, 'darkMetal', 0, 0.02, barrelZ - barrelLen / 2 - 0.005 - i * 0.014);
    }
    if (isSniper) {
      // Knurled windage & elevation scope turrets + eye-relief rubber ring
      for (const [tx, ty, rx, rz] of [[0, 0.118, 0, 0], [0.032, 0.088, 0, Math.PI / 2]] as const) {
        b.addCyl(0.012, 0.012, 0.016, 28, 'darkMetal', tx, ty, -0.18, rx, 0, rz);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          b.addBox(0.002, 0.015, 0.002, 'chrome', tx + Math.cos(a) * 0.012, ty, -0.18 + Math.sin(a) * 0.012, 0, -a, rz, 1, 1, 1);
        }
      }
      b.addTorus(0.023, 0.004, 10, 32, 'darkMetal', 0, 0.088, -0.042);
    }
  } else {
    // Deep machined slide serrations (front & rear) + beveled magwell flare + frame screws
    addMicroRibs(b, 9, 'darkMetal', 0.041, 0.024, 0.0032, 0, 0.016, -0.048, 0, 0, -0.009, 0.0005);
    addMicroRibs(b, 5, 'darkMetal', 0.041, 0.022, 0.0032, 0, 0.016, -0.185, 0, 0, -0.009, 0.0005);
    b.addTorus(0.016, 0.0032, 8, 24, 'darkMetal', 0, -0.132, -0.068, Math.PI / 2, 0, 0);
    for (let i = 0; i < 3; i++) {
      addTorxScrew(b, 0.0032, 0.04, 'chrome', 'darkMetal', 0, -0.058 - i * 0.026, -0.06, 0, 0, Math.PI / 2);
    }
  }

  return b.buildGroup(mats, false);
}

/**
 * Compiles & caches genuine ~50k-triangle articulated CT or T Operator parts with MATTE tactical gear!
 */
export function getHighPolyOperatorBuckets(team: Team) {
  const cached = operatorCache.get(team);
  if (cached) return cached;

  const isCT = team === 'CT';

  // Build reusable sleek, athletic, realistic human leg (pivot at hip y = 0.96, sole at -0.96)
  const buildLeg = (sx: number) => {
    const b = new DetailMeshBuilder();

    // Organic sculpted thigh (quadriceps taper into slim knee)
    const thighPts: THREE.Vector2[] = [
      new THREE.Vector2(0.068, -0.46),
      new THREE.Vector2(0.073, -0.36),
      new THREE.Vector2(0.084, -0.22),
      new THREE.Vector2(0.095, -0.09),
      new THREE.Vector2(0.098, 0.02),
    ];
    b.addLathe(thighPts, 20, 'pants');

    // Subtle contoured hip-to-thigh cap so legs flow cleanly from pelvis during stride
    b.addSphere(0.098, 16, 12, 'pants', 0, 0.0, 0, 0.96, 1.0, 0.92);

    if (sx > 0) {
      // Sleek curved drop-leg pistol holster on right thigh (minimalist, realistic)
      b.addRoundedBox(0.056, 0.165, 0.105, 0.018, 'gear', 0.092, -0.21, -0.008, 0, 0, 0, 4, 2);
      b.addRoundedBox(0.036, 0.06, 0.072, 0.009, 'steel', 0.094, -0.12, 0.004, -0.18, 0, 0, 3, 2);
      b.addTorus(0.091, 0.008, 6, 20, 'gear', 0, -0.18, 0, Math.PI / 2, 0, 0);
      b.addTorus(0.085, 0.008, 6, 20, 'gear', 0, -0.27, 0, Math.PI / 2, 0, 0);
    } else {
      // Low-profile flat contoured cargo pocket on left thigh
      b.addRoundedBox(0.036, 0.14, 0.11, 0.014, 'pouch', -0.088, -0.23, 0.008, 0, 0, 0, 3, 2);
    }

    // Smooth low-profile articulated knee pad (no boxy block or rivet clutter)
    b.addSphere(0.064, 16, 12, 'gear', 0, -0.46, -0.052, 0.9, 1.05, 0.52);
    b.addTorus(0.068, 0.007, 6, 18, 'gear', 0, -0.46, 0, Math.PI / 2, 0, 0);

    // Organic sculpted calf tapering cleanly into slender human ankle
    const calfPts: THREE.Vector2[] = [
      new THREE.Vector2(0.056, -0.84),
      new THREE.Vector2(0.062, -0.76),
      new THREE.Vector2(0.074, -0.64),
      new THREE.Vector2(0.078, -0.56),
      new THREE.Vector2(0.068, -0.46),
    ];
    b.addLathe(calfPts, 20, 'pants');

    // Realistic contoured tactical combat boot (slim heel, arched vamp, rounded toe, clean sole)
    b.addCyl(0.062, 0.068, 0.11, 18, 'gear', 0, -0.86, 0);
    b.addTorus(0.063, 0.011, 8, 20, 'pouch', 0, -0.81, 0, Math.PI / 2, 0, 0);
    b.addSphere(0.068, 16, 12, 'gear', 0, -0.905, -0.04, 0.92, 0.72, 1.65);
    b.addSphere(0.06, 14, 10, 'gear', 0, -0.915, -0.145, 0.95, 0.56, 1.05);
    b.addRoundedBox(0.118, 0.022, 0.255, 0.009, 'sole', 0, -0.946, -0.058, 0, 0, 0, 4, 2);

    return b.compileBuckets();
  };

  // Lean anatomical pelvis & snug tactical duty belt (slim waist profile)
  const pel = new DetailMeshBuilder();
  pel.addGeometry(
    new THREE.CylinderGeometry(0.175, 0.168, 0.17, 24, 2).scale(1.18, 1, 0.74),
    'pants',
    0,
    0.97,
    0,
  );
  pel.addGeometry(
    new THREE.TorusGeometry(0.184, 0.024, 8, 28).scale(1.16, 0.78, 1),
    'gear',
    0,
    1.035,
    0,
    Math.PI / 2,
    0,
    0,
  );
  // Minimal Cobra quick-release belt buckle + compact rear med pouch
  pel.addRoundedBox(0.068, 0.046, 0.022, 0.007, 'steel', 0, 1.035, -0.156, 0, 0, 0, 4, 2);
  pel.addRoundedBox(0.145, 0.11, 0.068, 0.02, 'pouch', 0, 0.985, 0.155, 0, 0, 0, 4, 2);
  const pelvis = pel.compileBuckets();

  // Tall, lean athletic V-taper upper body (pivot y = 1.00; neck ~0.58–0.70, head ~0.78, crown ~0.95!)
  const ub = new DetailMeshBuilder();
  const torsoPts: THREE.Vector2[] = [
    new THREE.Vector2(0.168, 0.0),
    new THREE.Vector2(0.176, 0.12),
    new THREE.Vector2(0.198, 0.28),
    new THREE.Vector2(0.214, 0.42),
    new THREE.Vector2(0.205, 0.50),
    new THREE.Vector2(0.148, 0.55),
    new THREE.Vector2(0.088, 0.58),
  ];
  ub.addGeometry(new THREE.LatheGeometry(torsoPts, 24).scale(1.18, 1, 0.72), 'body');

  // Sculpted contoured SAPI plate carrier hugging chest & back naturally (no thick boxy slab!)
  const platePts: THREE.Vector2[] = [
    new THREE.Vector2(0.188, 0.12),
    new THREE.Vector2(0.205, 0.24),
    new THREE.Vector2(0.216, 0.36),
    new THREE.Vector2(0.192, 0.44),
  ];
  ub.addGeometry(new THREE.LatheGeometry(platePts, 20).scale(1.14, 1, 0.78), 'vest');
  // Smooth front & back tapered armored plates
  ub.addRoundedBox(0.27, 0.32, 0.045, 0.016, 'vest', 0, 0.31, -0.156, 0.05, 0, 0, 4, 2);
  ub.addRoundedBox(0.27, 0.32, 0.042, 0.016, 'vest', 0, 0.31, 0.154, -0.04, 0, 0, 4, 2);
  // Sleek padded shoulder straps
  for (const sx of [-0.128, 0.128]) {
    ub.addRoundedBox(0.064, 0.036, 0.28, 0.012, 'gear', sx, 0.505, 0, 0, 0, 0, 3, 2);
  }

  // Clean curved 3-mag front panel
  for (let i = -1; i <= 1; i++) {
    ub.addRoundedBox(0.082, 0.135, 0.044, 0.012, 'pouch', i * 0.092, 0.22, -0.18, 0.04, 0, 0, 4, 2);
    ub.addRoundedBox(0.054, 0.038, 0.03, 0.006, 'steel', i * 0.092, 0.295, -0.18, 0.04, 0, 0, 3, 2);
  }
  // Compact shoulder radio + slender whip antenna
  ub.addRoundedBox(0.052, 0.098, 0.036, 0.009, 'gear', -0.132, 0.405, -0.172, 0, 0, 0, 3, 2);
  ub.addCyl(0.005, 0.007, 0.18, 8, 'gear', -0.145, 0.525, -0.172);
  // Compact clipped HE grenade silhouette on right chest
  ub.addSphere(0.038, 12, 10, 'heOlive', 0.165, 0.32, -0.162);

  // Slim contoured hydration pack hugging upper back cleanly
  ub.addRoundedBox(0.26, 0.33, 0.095, 0.028, 'pouch', 0, 0.32, 0.195, 0, 0, 0, 5, 3);

  // Natural slender human neck & realistic oval head (facing -Z)
  ub.addCyl(0.068, 0.088, 0.14, 18, isCT ? 'gear' : 'skin', 0, 0.625, 0);
  ub.addGeometry(new THREE.SphereGeometry(0.135, 24, 20).scale(0.92, 1.12, 1.02), 'head', 0, 0.775, 0, 0, Math.PI / 2, 0);

  if (isCT) {
    // ── Realistic CS2 SAS / Special Forces Operator: Form-fitting hood + sleek high-cut ballistic helmet + smooth S10 Gas Mask ──
    ub.addSphere(0.142, 24, 20, 'maskHood', 0, 0.778, 0.004, 0.94, 1.11, 1.04);
    // Sleek matte high-cut ballistic helmet shell with rounded rim & clean NVG shroud
    ub.addSphere(0.15, 24, 18, 'helmetMatte', 0, 0.815, 0.008, 0.98, 0.92, 1.08, 0, Math.PI * 2, 0, Math.PI * 0.48);
    ub.addRoundedBox(0.056, 0.048, 0.022, 0.006, 'gear', 0, 0.855, -0.148, -0.18, 0, 0, 3, 2);
    // Slim ear-pro headset cups + comms mic boom
    for (const sx of [-0.134, 0.134]) {
      ub.addCyl(0.044, 0.042, 0.032, 18, 'maskRubber', sx, 0.758, 0.012, 0, 0, Math.PI / 2);
    }
    ub.addTube(
      [
        new THREE.Vector3(-0.132, 0.742, -0.005),
        new THREE.Vector3(-0.11, 0.708, -0.092),
        new THREE.Vector3(-0.038, 0.702, -0.16),
      ],
      12,
      0.006,
      6,
      'gear',
    );
    // Contoured S10 rubber gas mask facepiece & voice snout
    ub.addSphere(0.105, 18, 14, 'maskRubber', 0, 0.735, -0.105, 0.96, 0.92, 0.65);
    ub.addCyl(0.04, 0.056, 0.088, 18, 'maskRubber', 0, 0.705, -0.152, Math.PI / 2 + 0.2, 0, 0);
    ub.addCyl(0.028, 0.03, 0.018, 16, 'steel', 0, 0.712, -0.194, Math.PI / 2 + 0.16, 0, 0);
    // Iconic twin round tinted S10 lenses with slim steel rims
    for (const ex of [-0.052, 0.052]) {
      ub.addCyl(0.038, 0.041, 0.026, 20, 'maskRubber', ex, 0.79, -0.138, Math.PI / 2 - 0.04, ex > 0 ? -0.16 : 0.16, 0);
      ub.addTorus(0.037, 0.005, 8, 20, 'steel', ex, 0.79, -0.148, -0.04, ex > 0 ? -0.16 : 0.16, 0);
      ub.addSphere(0.034, 14, 10, 'maskLens', ex, 0.79, -0.142, 1.0, 1.0, 0.4);
    }
    // Compact side S10 filter canister on left cheek
    ub.addCyl(0.045, 0.046, 0.072, 18, 'maskRubber', -0.098, 0.7, -0.165, Math.PI / 2 + 0.12, 0.4, 0);
    ub.addCyl(0.038, 0.038, 0.012, 16, 'steel', -0.114, 0.695, -0.198, Math.PI / 2 + 0.12, 0.4, 0);
  } else {
    // ── Realistic CS2 Desert Elite Crew (T): Sculpted wrapped keffiyeh + lower face cloth + dark aviator sunglasses + ammo bandolier ──
    ub.addSphere(0.152, 24, 18, 'keffiyeh', 0, 0.808, 0.005, 1.0, 0.96, 1.06, 0, Math.PI * 2, 0, Math.PI * 0.54);
    ub.addTorus(0.142, 0.032, 10, 28, 'keffiyeh', 0, 0.842, 0.0, Math.PI / 2 + 0.08, 0, 0);
    // Double twisted black agal cord coils
    ub.addTorus(0.145, 0.012, 8, 28, 'gear', 0, 0.865, 0, Math.PI / 2 + 0.06, 0, 0);
    ub.addTorus(0.14, 0.012, 8, 28, 'gear', 0, 0.888, 0, Math.PI / 2 + 0.06, 0, 0);
    // Organic lower-face wrapped scarf covering mouth/chin/neck smoothly
    ub.addTorus(0.126, 0.044, 10, 28, 'keffiyeh', 0, 0.675, -0.012, Math.PI / 2, 0, 0);
    ub.addTorus(0.122, 0.036, 10, 28, 'keffiyeh', 0, 0.725, -0.024, Math.PI / 2 + 0.14, 0, 0);
    ub.addSphere(0.118, 18, 14, 'keffiyeh', 0, 0.725, -0.088, 1.0, 0.56, 0.68);
    // Soft draped rear keffiyeh tail (ellipsoid curve instead of stiff brick!)
    ub.addSphere(0.128, 16, 12, 'keffiyeh', 0, 0.655, 0.126, 1.05, 1.35, 0.34);

    // Classic dark aviator sunglasses with thin metallic bridge
    for (const ax of [-0.046, 0.046]) {
      ub.addSphere(0.038, 14, 10, 'sunglass', ax, 0.79, -0.128, 1.15, 0.78, 0.36);
      ub.addTorus(0.035, 0.0035, 6, 18, 'steel', ax, 0.79, -0.135, 0, ax > 0 ? -0.12 : 0.12, 0);
    }
    ub.addRoundedBox(0.034, 0.006, 0.008, 0.002, 'steel', 0, 0.802, -0.14, 0, 0, 0, 3, 2);

    // Clean diagonal brass-cartridge ammo bandolier across chest
    for (let c = 0; c < 9; c++) {
      const t = c / 8;
      const bx = -0.17 + t * 0.34;
      const by = 0.45 - t * 0.3;
      const bz = -0.172 - Math.sin(t * Math.PI) * 0.022;
      ub.addCyl(0.008, 0.009, 0.056, 10, 'brass', bx, by, bz, 0.1, 0, -0.68);
    }
  }
  const upperBody = ub.compileBuckets();

  // Lean athletic articulated human arms (smooth rounded deltoids, tapered sleeves, realistic gloved hands)
  const buildArm = (sx: number) => {
    const ab = new DetailMeshBuilder();
    ab.addSphere(0.088, 16, 12, 'body', 0, 0.01, 0, 0.95, 1.05, 0.95);
    ab.addCyl(0.072, 0.062, 0.28, 16, 'body', sx < 0 ? 0.025 : -0.015, -0.05, -0.12, Math.PI / 2 - 0.12, 0, 0, 2);
    ab.addSphere(0.056, 12, 10, 'gear', sx < 0 ? 0.062 : -0.022, -0.095, -0.245);
    ab.addCyl(0.06, 0.048, 0.245, 16, isCT ? 'body' : 'skin', sx < 0 ? 0.1 : -0.028, -0.11, -0.345, Math.PI / 2 - 0.18, 0, 0, 2);
    ab.addSphere(0.05, 12, 10, 'gear', sx < 0 ? 0.135 : -0.032, -0.122, -0.455, 0.92, 0.78, 1.2);
    return ab.compileBuckets();
  };

  // Sleek realistic 3rd-person assault rifle silhouette
  const gb = new DetailMeshBuilder();
  gb.addRoundedBox(0.048, 0.082, 0.44, 0.009, 'gear', 0, 0, 0, 0, 0, 0, 4, 2);
  gb.addRoundedBox(0.038, 0.076, 0.22, 0.009, 'woodStock', 0, -0.018, 0.31, 0, 0, 0, 4, 2);
  gb.addRoundedBox(0.042, 0.054, 0.2, 0.009, 'woodStock', 0, 0, -0.2, 0, 0, 0, 4, 2);
  gb.addRoundedBox(0.032, 0.175, 0.062, 0.007, 'gear', 0, -0.105, -0.045, -0.28, 0, 0, 4, 2);
  gb.addCyl(0.012, 0.013, 0.4, 14, 'steel', 0, 0.02, -0.42, Math.PI / 2, 0, 0);
  gb.addTorus(0.016, 0.003, 6, 14, 'gear', 0, 0.02, -0.61);
  const gun = gb.compileBuckets();

  const pack = {
    leftLeg: buildLeg(-0.112),
    rightLeg: buildLeg(0.112),
    pelvis,
    upperBody,
    leftArm: buildArm(-0.24),
    rightArm: buildArm(0.24),
    gun,
  };
  operatorCache.set(team, pack);
  return pack;
}

const droneCache = new Map<string, CompiledBuckets>();

export function buildHighPolyDroneBuckets(): { chassis: CompiledBuckets; rotor: CompiledBuckets } {
  const key = 'fpv_drone';
  const cKey = `${key}_chassis`;
  const rKey = `${key}_rotor`;
  let chassis = droneCache.get(cKey);
  let rotor = droneCache.get(rKey);
  if (chassis && rotor) return { chassis, rotor };

  const b = new DetailMeshBuilder();
  // Machined chamfered carbon X-frame top & bottom plates with aluminum standoffs
  b.addRoundedBox(0.32, 0.032, 0.4, 0.012, 'carbon', 0, 0.04, 0, 0, 0, 0, 6, 3);
  b.addRoundedBox(0.32, 0.032, 0.4, 0.012, 'carbon', 0, -0.04, 0, 0, 0, 0, 6, 3);
  for (const [sx, sz] of [[-0.13, -0.17], [0.13, -0.17], [-0.13, 0.17], [0.13, 0.17], [-0.13, 0], [0.13, 0]]) {
    b.addCyl(0.011, 0.011, 0.082, 16, 'accent', sx, 0, sz);
    addTorxScrew(b, 0.009, 0.095, 'steel', 'carbon', sx, 0, sz, 0, 0, 0);
  }
  // Top LiPo battery pack + twin velcro straps + balance connector
  b.addRoundedBox(0.18, 0.084, 0.25, 0.016, 'battery', 0, 0.095, 0.02, 0, 0, 0, 6, 3);
  b.addTorus(0.11, 0.01, 10, 32, 'carbon', 0, 0.095, -0.04, 0, Math.PI / 2, 0);
  b.addTorus(0.11, 0.01, 10, 32, 'carbon', 0, 0.095, 0.08, 0, Math.PI / 2, 0);
  // Underslung explosive warhead cylinder with retaining bands & nose fuze
  b.addCyl(0.056, 0.056, 0.24, 32, 'payload', 0, -0.105, -0.02, Math.PI / 2, 0, 0);
  b.addSphere(0.055, 24, 16, 'payload', 0, -0.105, -0.14, 1, 1, 0.8);
  b.addCyl(0.024, 0.024, 0.04, 18, 'steel', 0, -0.105, -0.18, Math.PI / 2, 0, 0);
  b.addTorus(0.058, 0.007, 10, 28, 'carbon', 0, -0.105, 0.04);
  b.addTorus(0.058, 0.007, 10, 28, 'carbon', 0, -0.105, -0.08);
  // Camera lens gimbal barrel + cooling fins + dual rear VTX antennas
  b.addCyl(0.046, 0.046, 0.075, 28, 'accent', 0, 0.015, -0.22, Math.PI / 2, 0, 0);
  b.addTorus(0.044, 0.006, 10, 28, 'steel', 0, 0.015, -0.255);
  b.addCyl(0.006, 0.008, 0.22, 12, 'carbon', -0.08, 0.14, 0.18, -0.45, 0, 0.22);
  b.addCyl(0.006, 0.008, 0.22, 12, 'carbon', 0.08, 0.14, 0.18, -0.45, 0, -0.22);

  // 4 diagonal X-frame arms with brushless motor bells & copper windings
  for (const [cx, cz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    const yaw = Math.atan2(cx, cz);
    b.addRoundedBox(0.058, 0.032, 0.44, 0.009, 'carbon', cx * 0.5, 0, cz * 0.5, 0, yaw, 0, 5, 3);
    b.addCyl(0.042, 0.046, 0.058, 28, 'accent', cx, 0.032, cz);
    b.addTorus(0.043, 0.005, 10, 28, 'steel', cx, 0.058, cz, Math.PI / 2, 0, 0);
    // Motor cooling vents
    for (let v = 0; v < 8; v++) {
      const a = (v / 8) * Math.PI * 2;
      b.addBox(0.007, 0.035, 0.007, 'carbon', cx + Math.cos(a) * 0.043, 0.032, cz + Math.sin(a) * 0.043, 0, -a, 0, 1, 1, 1);
    }
  }
  chassis = b.compileBuckets();

  const rb = new DetailMeshBuilder();
  rb.addCyl(0.016, 0.018, 0.024, 18, 'steel', 0, 0, 0);
  rb.addRoundedBox(0.28, 0.008, 0.034, 0.003, 'rotor', 0, 0, 0, 0.08, 0, 0, 4, 2);
  rb.addRoundedBox(0.034, 0.008, 0.28, 0.003, 'rotor', 0, 0, 0, 0, 0, 0.08, 4, 2);
  rotor = rb.compileBuckets();

  droneCache.set(cKey, chassis);
  droneCache.set(rKey, rotor);
  return { chassis, rotor };
}

export { instantiateCompiled };
