import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * High-detail procedural geometry builder that batches same-material parts into merged
 * BufferGeometries so hero models genuinely pack ~45k–55k smooth triangles with tiny draw calls.
 */
export class DetailMeshBuilder {
  private buckets = new Map<string, THREE.BufferGeometry[]>();
  private triCount = 0;

  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);

  public getTriangleCount(): number {
    return this.triCount;
  }

  public addGeometry(
    raw: THREE.BufferGeometry,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ): this {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();

    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const posAttr = g.attributes.position;
    if (!g.attributes.uv) {
      const uvs = new Float32Array(posAttr.count * 2);
      for (let i = 0; i < posAttr.count; i++) {
        uvs[i * 2] = posAttr.getX(i) * 2 + 0.5;
        uvs[i * 2 + 1] = posAttr.getY(i) * 2 + 0.5;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    // Strip extra incompatible attributes so mergeGeometries never fails
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }

    this.tmpPos.set(x, y, z);
    this.tmpEuler.set(rx, ry, rz);
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpScale.set(sx, sy, sz);
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    g.applyMatrix4(this.tmpMat);

    this.triCount += Math.floor(posAttr.count / 3);
    const list = this.buckets.get(matKey);
    if (list) list.push(g);
    else this.buckets.set(matKey, [g]);

    raw.dispose();
    return this;
  }

  public addBox(
    w: number,
    h: number,
    d: number,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    ws = 2,
    hs = 2,
    ds = 2,
  ): this {
    return this.addGeometry(new THREE.BoxGeometry(w, h, d, ws, hs, ds), matKey, x, y, z, rx, ry, rz);
  }

  /** Smooth beveled rounded box via ExtrudeGeometry (replaces flat sharp boxes on gear, armor, guns). */
  public addRoundedBox(
    w: number,
    h: number,
    d: number,
    radius: number,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    curveSegs = 6,
    bevelSegs = 3,
  ): this {
    const r = Math.min(radius, w * 0.42, h * 0.42, d * 0.42);
    const iw = Math.max(0.0005, w - r * 2);
    const ih = Math.max(0.0005, h - r * 2);
    const hw = iw / 2;
    const hh = ih / 2;
    const s = new THREE.Shape();
    s.moveTo(-hw, -hh - r);
    s.lineTo(hw, -hh - r);
    s.absarc(hw, -hh, r, -Math.PI / 2, 0, false);
    s.lineTo(hw + r, hh);
    s.absarc(hw, hh, r, 0, Math.PI / 2, false);
    s.lineTo(-hw, hh + r);
    s.absarc(-hw, hh, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-hw - r, -hh);
    s.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5, false);

    const depth = Math.max(0.0005, d - r * 2);
    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: r,
      bevelSize: r * 0.55,
      bevelSegments: bevelSegs,
      curveSegments: curveSegs,
    });
    g.translate(0, 0, -depth / 2);
    return this.addGeometry(g, matKey, x, y, z, rx, ry, rz);
  }

  public addCyl(
    rt: number,
    rb: number,
    h: number,
    radSeg: number,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    hSeg = 1,
    openEnded = false,
  ): this {
    return this.addGeometry(
      new THREE.CylinderGeometry(rt, rb, h, radSeg, hSeg, openEnded),
      matKey,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }

  public addSphere(
    r: number,
    wSeg: number,
    hSeg: number,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1,
    phiStart = 0,
    phiLen = Math.PI * 2,
    thetaStart = 0,
    thetaLen = Math.PI,
  ): this {
    return this.addGeometry(
      new THREE.SphereGeometry(r, wSeg, hSeg, phiStart, phiLen, thetaStart, thetaLen),
      matKey,
      x,
      y,
      z,
      0,
      0,
      0,
      sx,
      sy,
      sz,
    );
  }

  public addTorus(
    r: number,
    tube: number,
    radSeg: number,
    tubSeg: number,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    arc = Math.PI * 2,
  ): this {
    return this.addGeometry(
      new THREE.TorusGeometry(r, tube, radSeg, tubSeg, arc),
      matKey,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }

  public addTube(
    points: THREE.Vector3[],
    tubSeg: number,
    radius: number,
    radSeg: number,
    matKey: string,
    closed = false,
  ): this {
    const curve = new THREE.CatmullRomCurve3(points, closed);
    return this.addGeometry(new THREE.TubeGeometry(curve, tubSeg, radius, radSeg, closed), matKey);
  }

  public addLathe(
    points: THREE.Vector2[],
    segs: number,
    matKey: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ): this {
    return this.addGeometry(new THREE.LatheGeometry(points, segs), matKey, x, y, z, rx, ry, rz);
  }

  /** Merges every material bucket into a single reusable BufferGeometry per material key. */
  public compileBuckets(): Record<string, THREE.BufferGeometry> {
    const out: Record<string, THREE.BufferGeometry> = {};
    this.buckets.forEach((list, key) => {
      if (list.length === 0) return;
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (merged) {
        out[key] = merged;
      }
      if (list.length > 1) {
        for (const g of list) g.dispose();
      }
    });
    this.buckets.clear();
    return out;
  }

  public buildGroup(materials: Record<string, THREE.Material>, castShadow = false): THREE.Group {
    const group = new THREE.Group();
    const compiled = this.compileBuckets();
    for (const [key, geo] of Object.entries(compiled)) {
      const mat = materials[key];
      if (!mat) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = castShadow;
      group.add(mesh);
    }
    return group;
  }
}

/** Instantiates a THREE.Group from cached compiled geometry buckets + fresh materials (zero CPU cost!). */
export function instantiateCompiled(
  compiled: Record<string, THREE.BufferGeometry>,
  materials: Record<string, THREE.Material>,
  castShadow = false,
): THREE.Group {
  const group = new THREE.Group();
  for (const [key, geo] of Object.entries(compiled)) {
    const mat = materials[key];
    if (!mat) continue;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    group.add(mesh);
  }
  return group;
}

/** Helper to count total triangles across a Three.js Object3D subtree (useful for automated checks). */
export function countObjectTriangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry;
      if (geo.index) total += Math.floor(geo.index.count / 3);
      else if (geo.attributes.position) total += Math.floor(geo.attributes.position.count / 3);
    }
  });
  return total;
}
