import * as THREE from 'three';
import { DetailMeshBuilder } from './highPolyBuilder';
import type { MapDefinition } from './maps';
import type { MapBox, MapId, MapRamp } from './types';

/**
 * Builds an exact visual solid wedge matching a continuous MapRamp collision volume 1:1.
 * Local space: climbs linearly along +Z from yLow (-d/2) to yHigh (+d/2), rotated by rotY.
 */
export function buildRampMesh(ramp: MapRamp, mat: THREE.Material, castShadow: boolean): THREE.Mesh {
  const hd = ramp.d / 2;
  const baseDrop = 0.65; // Solid skirt below lowest point so ramps never float visually
  const shape = new THREE.Shape();
  shape.moveTo(-hd, ramp.yLow - baseDrop);
  shape.lineTo(hd, ramp.yLow - baseDrop);
  shape.lineTo(hd, ramp.yHigh);
  shape.lineTo(-hd, ramp.yLow);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: ramp.w,
    bevelEnabled: false,
  });
  // Extrude runs along +Z; rotate so shape X maps to world +Z and depth maps to world X
  geo.translate(0, 0, -ramp.w / 2);
  geo.rotateY(-Math.PI / 2);

  // Uniform world-scale UVs for crisp paving textures along inclined surfaces
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    if (ax > 0.5) {
      uvs[i * 2] = pz * 0.25;
      uvs[i * 2 + 1] = py * 0.25;
    } else {
      uvs[i * 2] = px * 0.25;
      uvs[i * 2 + 1] = pz * 0.25;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(ramp.x, 0, ramp.z);
  mesh.rotation.y = ramp.rotY;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

function applyWorldScaleUVs(geo: THREE.BufferGeometry, scale = 0.25): void {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    if (ay > 0.6) {
      uvs[i * 2] = px * scale + 0.5;
      uvs[i * 2 + 1] = pz * scale + 0.5;
    } else if (ax > 0.6) {
      uvs[i * 2] = pz * scale + 0.5;
      uvs[i * 2 + 1] = py * scale + 0.5;
    } else {
      uvs[i * 2] = px * scale + 0.5;
      uvs[i * 2 + 1] = py * scale + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function makeChamferedBoxGeometry(w: number, h: number, d: number, bevel = 0.08): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.14, h * 0.14, d * 0.14);
  const iw = Math.max(0.05, w - b * 2);
  const ih = Math.max(0.05, h - b * 2);
  const hw = iw / 2;
  const hh = ih / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh - b);
  s.lineTo(hw, -hh - b);
  s.quadraticCurveTo(hw + b, -hh - b, hw + b, -hh);
  s.lineTo(hw + b, hh);
  s.quadraticCurveTo(hw + b, hh + b, hw, hh + b);
  s.lineTo(-hw, hh + b);
  s.quadraticCurveTo(-hw - b, hh + b, -hw - b, hh);
  s.lineTo(-hw - b, -hh);
  s.quadraticCurveTo(-hw - b, -hh - b, -hw, -hh - b);

  const depth = Math.max(0.05, d - b * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b * 0.35,
    bevelSegments: 2,
    curveSegments: 3,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  applyWorldScaleUVs(geo, 0.35);
  return geo;
}

/**
 * Replaces sharp rectangular crates, pillars, barriers, and wall tops with sculpted,
 * realistic chamfered/tapered architectural silhouettes across every map.
 */
export function buildRealisticPropMesh(
  box: MapBox,
  mat: THREE.Material,
  castsShadows: boolean,
): THREE.Object3D {
  const shouldCast = castsShadows && box.kind !== 'floor' && box.kind !== 'site_marker';

  if (box.kind === 'crate') {
    const geo = makeChamferedBoxGeometry(box.w, box.h, box.d, 0.085);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.y + box.h / 2, box.z);
    if (box.rotY) mesh.rotation.y = box.rotY;
    mesh.receiveShadow = true;
    mesh.castShadow = shouldCast;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  if (box.kind === 'barrier') {
    // Authentic sloped concrete Jersey barrier profile (extruded along long axis!)
    const longX = box.w >= box.d;
    const len = longX ? box.w : box.d;
    const thick = longX ? box.d : box.w;
    const ht = thick / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-ht, 0);
    shape.lineTo(ht, 0);
    shape.lineTo(ht, box.h * 0.24);
    shape.lineTo(ht * 0.56, box.h * 0.55);
    shape.lineTo(ht * 0.36, box.h * 0.94);
    shape.quadraticCurveTo(0, box.h * 1.03, -ht * 0.36, box.h * 0.94);
    shape.lineTo(-ht * 0.56, box.h * 0.55);
    shape.lineTo(-ht, box.h * 0.24);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: len,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -len / 2);
    if (longX) geo.rotateY(Math.PI / 2);
    geo.computeVertexNormals();
    applyWorldScaleUVs(geo, 0.32);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.y, box.z);
    if (box.rotY) mesh.rotation.y = box.rotY;
    mesh.receiveShadow = true;
    mesh.castShadow = shouldCast;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  if (box.kind === 'pillar') {
    const grp = new THREE.Group();
    grp.position.set(box.x, box.y, box.z);
    if (box.rotY) grp.rotation.y = box.rotY;

    const rX = box.w * 0.52;
    const rZ = box.d * 0.52;
    const isSlim = Math.max(box.w, box.d) < 3.2;

    if (isSlim) {
      // Smooth 12-sided architectural column with molded plinth base & flared capital
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.96, box.h, 12), mat);
      shaft.scale.set(rX, 1, rZ);
      shaft.position.y = box.h / 2;
      shaft.receiveShadow = true;
      shaft.castShadow = shouldCast;
      grp.add(shaft);

      const base = new THREE.Mesh(makeChamferedBoxGeometry(box.w * 1.12, Math.min(0.42, box.h * 0.14), box.d * 1.12, 0.05), mat);
      base.position.y = Math.min(0.21, box.h * 0.07);
      base.receiveShadow = true;
      base.castShadow = shouldCast;
      grp.add(base);

      const cap = new THREE.Mesh(makeChamferedBoxGeometry(box.w * 1.14, Math.min(0.38, box.h * 0.12), box.d * 1.14, 0.05), mat);
      cap.position.y = box.h - Math.min(0.19, box.h * 0.06);
      cap.receiveShadow = true;
      cap.castShadow = shouldCast;
      grp.add(cap);
    } else {
      // Wide stone monolith/pier -> chamfered beveled block with clean cornice cap
      const body = new THREE.Mesh(makeChamferedBoxGeometry(box.w, box.h, box.d, 0.12), mat);
      body.position.y = box.h / 2;
      body.receiveShadow = true;
      body.castShadow = shouldCast;
      grp.add(body);
    }

    grp.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    return grp;
  }

  // Solid walls get clean subtle rounded cornice coping caps so silhouettes aren't razor-flat against the sky
  if (box.kind === 'wall' && box.h >= 2.2) {
    const grp = new THREE.Group();
    grp.position.set(box.x, box.y, box.z);
    if (box.rotY) grp.rotation.y = box.rotY;

    const main = new THREE.Mesh(new THREE.BoxGeometry(box.w, box.h, box.d), mat);
    main.position.y = box.h / 2;
    main.receiveShadow = true;
    main.castShadow = shouldCast;
    grp.add(main);

    const coping = new THREE.Mesh(makeChamferedBoxGeometry(box.w + 0.12, 0.24, box.d + 0.24, 0.06), mat);
    coping.position.y = box.h + 0.08;
    coping.receiveShadow = true;
    coping.castShadow = false;
    grp.add(coping);

    grp.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    return grp;
  }

  // Floors & site markers stay exact flat planes
  const geo = new THREE.BoxGeometry(box.w, box.h, box.d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(box.x, box.y + box.h / 2, box.z);
  if (box.rotY) mesh.rotation.y = box.rotY;
  mesh.receiveShadow = true;
  mesh.castShadow = shouldCast;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

/**
 * Adds batched architectural & environmental dressing for non-rectangular sculpted maps
 * (Canyon arches/oasis/cliffs, Sky Citadel dome/columns/banners, Frost Bastion pines/radars/floodlights).
 * Every static mesh freezes matrixAutoUpdate for lossless FPS performance!
 */
export function buildThemedMapDecor(
  mapId: MapId,
  isSoftwareGl: boolean,
): THREE.Group {
  const b = new DetailMeshBuilder();
  const materials: Record<string, THREE.Material> = {};

  if (mapId === 'canyon') {
    // Terracotta sandstone cliffs, stone bridge arch ribs, desert cacti/palms, glowing canyon lanterns
    materials.cliff = new THREE.MeshStandardMaterial({ color: 0xb55e3b, roughness: 0.9, metalness: 0.02 });
    materials.cliffDark = new THREE.MeshStandardMaterial({ color: 0x7c3a22, roughness: 0.92, metalness: 0.02 });
    materials.sandTrim = new THREE.MeshStandardMaterial({ color: 0xdca06a, roughness: 0.85, metalness: 0.03 });
    materials.leaf = new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.72, side: THREE.DoubleSide });
    materials.wood = new THREE.MeshStandardMaterial({ color: 0x5c3820, roughness: 0.82 });
    materials.glow = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: new THREE.Color(0xff8e2a), emissiveIntensity: 2.0 });
    materials.water = new THREE.MeshPhysicalMaterial({ color: 0x1e6b8a, roughness: 0.14, metalness: 0.18, transparent: true, opacity: 0.76, clearcoat: 0.9 });

    // Arched stone bridge underside ribs spanning the sunken riverbed!
    for (const bz of [-2.4, 2.4]) {
      b.addTorus(8.4, 0.55, 10, 32, 'sandTrim', 0, -1.2, bz, 0, 0, 0, Math.PI);
    }
    // Shallow desert stream running lengthwise along the sunken valley floor
    b.addBox(7.2, 0.08, 66, 'water', 0, -1.18, 0, 0, 0, 0, 1, 1, 1);

    // Tall layered red-rock buttes rising beyond the octagonal canyon walls
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.18;
      const rx = Math.cos(a) * 58;
      const rz = Math.sin(a) * 48;
      const h = 18 + (i % 3) * 5.0;
      b.addCyl(5.8, 10.2, h, 9, i % 2 === 0 ? 'cliff' : 'cliffDark', rx, h / 2 - 2, rz);
      b.addCyl(4.9, 6.0, 2.6, 9, 'sandTrim', rx, h - 1, rz);
    }

    // Bridge lantern posts & valley oasis palms
    for (const [lx, lz] of [[-12, -2.9], [12, -2.9], [-12, 2.9], [12, 2.9]]) {
      b.addCyl(0.08, 0.1, 2.2, 8, 'wood', lx, 3.7, lz);
      b.addSphere(0.22, 10, 8, 'glow', lx, 4.9, lz);
    }
    for (const [px, py, pz] of [[-6, -1.2, -5.5], [6, -1.2, 5.5], [-29, 2.6, -10], [29, 2.6, 10]]) {
      b.addCyl(0.22, 0.34, 8.4, 10, 'wood', px, py + 4.2, pz);
      for (let f = 0; f < 7; f++) {
        const ang = (f / 7) * Math.PI * 2;
        b.addRoundedBox(2.8, 0.08, 0.42, 0.02, 'leaf', px + Math.cos(ang) * 1.4, py + 8.3, pz + Math.sin(ang) * 1.4, 0.25, -ang, -0.32, 2, 1);
      }
    }
  } else if (mapId === 'citadel') {
    // Open-air sunlit marble/limestone rotunda canopy, azure banners, brass rings & floating cloud spires
    materials.marble = new THREE.MeshStandardMaterial({ color: 0xe6edf4, roughness: 0.42, metalness: 0.08, envMapIntensity: 1.15 });
    materials.slate = new THREE.MeshStandardMaterial({ color: 0x3b5370, roughness: 0.52, metalness: 0.2 });
    materials.brass = new THREE.MeshPhysicalMaterial({ color: 0xdcb252, roughness: 0.2, metalness: 0.94, clearcoat: 0.72, envMapIntensity: 1.65 });
    materials.banner = new THREE.MeshStandardMaterial({ color: 0x1d70b8, roughness: 0.85, side: THREE.DoubleSide });
    materials.glow = new THREE.MeshStandardMaterial({ color: 0xbde8ff, emissive: new THREE.Color(0x38bdf8), emissiveIntensity: 1.6 });

    // Grand circular marble arch rings crowning the 12-sided sky citadel peak!
    b.addTorus(6.8, 0.52, 12, 40, 'marble', 0, 8.8, 0, Math.PI / 2, 0, 0);
    b.addTorus(6.8, 0.16, 10, 40, 'brass', 0, 8.3, 0, Math.PI / 2, 0, 0);
    b.addTorus(3.2, 0.24, 10, 32, 'brass', 0, 12.2, 0, Math.PI / 2, 0, 0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      b.addTorus(6.8, 0.34, 8, 28, 'marble', 0, 8.8, 0, 0, a, 0, Math.PI);
    }
    b.addSphere(0.75, 16, 12, 'glow', 0, 12.2, 0);

    // 12 outer battlements & gleaming brass obelisk finials ringing the circular wall
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const wx = Math.cos(a) * 36;
      const wz = Math.sin(a) * 36;
      b.addCyl(0.45, 0.65, 2.2, 10, 'marble', wx, 7.8, wz);
      b.addSphere(0.32, 10, 8, 'brass', wx, 9.1, wz);
      if (i % 2 === 0) {
        const ba = ((i + 0.5) / 12) * Math.PI * 2;
        b.addBox(1.8, 4.2, 0.12, 'banner', Math.cos(ba) * 33.0, 4.4, Math.sin(ba) * 33.0, 0, -ba + Math.PI / 2, 0, 1, 1, 1);
      }
    }
  } else if (mapId === 'bastion') {
    // Alpine concrete-and-steel radar dish, snow-capped pine silhouettes & warm industrial floodlights
    materials.steel = new THREE.MeshStandardMaterial({ color: 0x3b4854, roughness: 0.42, metalness: 0.72, envMapIntensity: 1.25 });
    materials.snow = new THREE.MeshStandardMaterial({ color: 0xe6eff6, roughness: 0.85, metalness: 0.02 });
    materials.pine = new THREE.MeshStandardMaterial({ color: 0x264b36, roughness: 0.86 });
    materials.trunk = new THREE.MeshStandardMaterial({ color: 0x4f3828, roughness: 0.92 });
    materials.accent = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: new THREE.Color(0x16a34a), emissiveIntensity: 1.4 });
    materials.lamp = new THREE.MeshStandardMaterial({ color: 0xfff0cc, emissive: new THREE.Color(0xffd27a), emissiveIntensity: 2.0 });

    // Twin rotating-style radar dish towers overlooking the upper NW/SE hexagonal decks
    for (const [rx, rz, rot] of [[-26, -24, 0.5], [26, 24, -2.6]]) {
      b.addCyl(0.45, 0.8, 9.2, 12, 'steel', rx, 4.6, rz);
      b.addSphere(2.8, 16, 12, 'snow', rx, 10.6, rz, 1, 0.42, 1, 0, Math.PI * 2, 0, Math.PI * 0.65);
      b.addCyl(0.18, 0.25, 2.2, 8, 'steel', rx + Math.cos(rot) * 1.1, 11.4, rz + Math.sin(rot) * 1.1);
      b.addSphere(0.26, 10, 8, 'accent', rx, 12.6, rz);
    }

    // Alpine pine trees flanking the hexagonal perimeter rim
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.15;
      const px = Math.cos(a) * 48;
      const pz = Math.sin(a) * 44;
      b.addCyl(0.32, 0.44, 3.2, 8, 'trunk', px, 0.6, pz);
      b.addCyl(0.06, 2.6, 4.8, 8, 'pine', px, 4.2, pz);
      b.addCyl(0.06, 2.0, 4.2, 8, 'pine', px, 6.8, pz);
      b.addCyl(0.04, 1.35, 3.2, 8, 'snow', px, 8.9, pz);
    }

    // Industrial floodlight masts framing the central diamond overpass
    for (const [lx, lz] of [[-9, 9], [9, -9]]) {
      b.addCyl(0.12, 0.16, 5.2, 8, 'steel', lx, 1.6, lz);
      b.addRoundedBox(1.1, 0.35, 0.32, 0.04, 'lamp', lx, 4.3, lz, 0, Math.PI / 4, 0, 2, 1);
    }
  }

  const group = b.buildGroup(materials, !isSoftwareGl);
  // Lossless optimization: freeze static world matrices!
  group.traverse((obj) => {
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
    if (obj instanceof THREE.Mesh) {
      obj.receiveShadow = true;
    }
  });
  return group;
}

export function buildThemedSkyDome(map: MapDefinition): THREE.Group {
  const grp = new THREE.Group();
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 1024;
  skyCanvas.height = 512;
  const sctx = skyCanvas.getContext('2d')!;
  const g = sctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, map.skyTop);
  g.addColorStop(0.42, map.skyMid);
  g.addColorStop(0.76, map.skyHorizon);
  g.addColorStop(1, map.skyHorizon);
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, 1024, 512);

  let seed = 2026 + map.id.charCodeAt(0) * 131;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 64; i++) {
    const cx = rand() * 1024;
    const cy = 70 + rand() * 220;
    const rx = 50 + rand() * 135;
    const ry = 6 + rand() * 18;
    const cg = sctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255, 250, 240, 0.5)');
    cg.addColorStop(0.5, 'rgba(255, 232, 200, 0.18)');
    cg.addColorStop(1, 'rgba(255, 220, 180, 0)');
    sctx.save();
    sctx.translate(cx, cy);
    sctx.scale(1, ry / rx);
    sctx.fillStyle = cg;
    sctx.beginPath();
    sctx.arc(0, 0, rx, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();
  }

  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(210, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  skyDome.matrixAutoUpdate = false;
  skyDome.updateMatrix();
  grp.add(skyDome);

  // Soft radiant solar corona halo aligned with map sunPos
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 256;
  sunCanvas.height = 256;
  const hctx = sunCanvas.getContext('2d')!;
  const hg = hctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  hg.addColorStop(0, 'rgba(255, 252, 232, 1)');
  hg.addColorStop(0.2, 'rgba(255, 228, 160, 0.85)');
  hg.addColorStop(0.46, 'rgba(255, 190, 110, 0.25)');
  hg.addColorStop(1, 'rgba(255, 165, 90, 0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 256, 256);
  const sunTex = new THREE.CanvasTexture(sunCanvas);
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const corona = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 92),
    new THREE.MeshBasicMaterial({
      map: sunTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  corona.position.set(map.sunPos[0] * 3.0, map.sunPos[1] * 3.0, map.sunPos[2] * 3.0);
  corona.lookAt(0, 0, 0);
  corona.matrixAutoUpdate = false;
  corona.updateMatrix();
  grp.add(corona);

  // Outer ground plane matched to map floor height
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(380, 380),
    new THREE.MeshStandardMaterial({
      color: map.id === 'canyon' ? 0x9c5534 : map.id === 'citadel' ? 0xb5d6f5 : map.id === 'bastion' ? 0xd2e0ea : 0xb7905e,
      roughness: map.id === 'citadel' ? 0.98 : 0.95,
      metalness: 0.0,
    }),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = map.id === 'citadel' ? -8.5 : map.floorY - 0.55;
  outerGround.matrixAutoUpdate = false;
  outerGround.updateMatrix();
  grp.add(outerGround);

  return grp;
}
