import { BULLET_BOXES, PLAYER_CROUCH_HEIGHT, PLAYER_HEIGHT, PLAYER_RADIUS, SOLID_BOXES } from './mapData';
import { HitZone, MapBox, MapRamp, Vec3, WeaponDef } from './types';

export const GRAVITY = 23.0;
export const JUMP_VELOCITY = 8.4;
export const BASE_MOVE_SPEED = 7.4;
export const CROUCH_SPEED_MULT = 0.52;
export const WALK_SPEED_MULT = 0.56;
export const GRENADE_GRAVITY = 17.5;
export const GRENADE_RESTITUTION = 0.48;
export const GRENADE_FRICTION = 0.74;
export const GRENADE_RADIUS = 0.11;
export const STEP_HEIGHT = 0.65;

export interface BoxHit {
  hit: boolean;
  distance: number;
  point: Vec3;
  normal: Vec3;
  boxId?: string;
}

/**
 * Returns the continuous top surface Y of a sloped ramp at world (x, z), or null if outside ramp footprint.
 * Matches Three.js Y-rotation convention: local +Z climbs linearly from yLow (-d/2) to yHigh (+d/2).
 */
export function getRampSurfaceY(ramp: MapRamp, x: number, z: number, margin = 0): number | null {
  const dx = x - ramp.x;
  const dz = z - ramp.z;
  const cos = Math.cos(ramp.rotY);
  const sin = Math.sin(ramp.rotY);
  // World -> ramp local (inverse Y rotation)
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const hw = ramp.w / 2 + margin;
  const hd = ramp.d / 2 + margin;
  if (Math.abs(lx) > hw || Math.abs(lz) > hd) return null;
  const t = Math.max(0, Math.min(1, (lz + ramp.d / 2) / Math.max(0.001, ramp.d)));
  return ramp.yLow + (ramp.yHigh - ramp.yLow) * t;
}

/**
 * Ray-ramp surface intersection by analytical plane intersection against the inclined top face.
 */
export function rayIntersectRamp(
  origin: Vec3,
  dir: Vec3,
  ramp: MapRamp,
  maxDist: number,
): BoxHit | null {
  const cos = Math.cos(ramp.rotY);
  const sin = Math.sin(ramp.rotY);
  const ox = origin.x - ramp.x;
  const oz = origin.z - ramp.z;
  // Transform ray to ramp local space
  const lox = ox * cos - oz * sin;
  const loz = ox * sin + oz * cos;
  const ldx = dir.x * cos - dir.z * sin;
  const ldz = dir.x * sin + dir.z * cos;

  const slope = (ramp.yHigh - ramp.yLow) / Math.max(0.001, ramp.d);
  const yAtOrigin = ramp.yLow + (loz + ramp.d / 2) * slope;
  const denom = dir.y - slope * ldz;
  if (Math.abs(denom) < 1e-6) return null;
  const t = (yAtOrigin - origin.y) / denom;
  if (t < 0 || t > maxDist) return null;

  const lx = lox + ldx * t;
  const lz = loz + ldz * t;
  if (Math.abs(lx) > ramp.w / 2 || Math.abs(lz) > ramp.d / 2) return null;

  const len = Math.hypot(slope, 1);
  const lny = 1 / len;
  const lnz = -slope / len;
  // Rotate normal back to world space
  const wnx = lnz * sin;
  const wnz = lnz * cos;

  return {
    hit: true,
    distance: t,
    point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
    normal: { x: wnx, y: lny, z: wnz },
    boxId: ramp.id,
  };
}

/**
 * Slab method ray-box intersection supporting optional Y rotation (`box.rotY`) for angled/polygonal walls!
 */
export function rayIntersectBox(
  origin: Vec3,
  dir: Vec3,
  box: MapBox,
  maxDist: number,
): BoxHit | null {
  const rot = box.rotY ?? 0;
  let rOrigX = origin.x;
  let rOrigZ = origin.z;
  let rDirX = dir.x;
  let rDirZ = dir.z;
  let minX = box.x - box.w / 2;
  let maxX = box.x + box.w / 2;
  const minY = box.y;
  const maxY = box.y + box.h;
  let minZ = box.z - box.d / 2;
  let maxZ = box.z + box.d / 2;
  let cos = 1;
  let sin = 0;

  if (Math.abs(rot) > 1e-4) {
    cos = Math.cos(rot);
    sin = Math.sin(rot);
    const dx = origin.x - box.x;
    const dz = origin.z - box.z;
    rOrigX = dx * cos - dz * sin;
    rOrigZ = dx * sin + dz * cos;
    rDirX = dir.x * cos - dir.z * sin;
    rDirZ = dir.x * sin + dir.z * cos;
    minX = -box.w / 2;
    maxX = box.w / 2;
    minZ = -box.d / 2;
    maxZ = box.d / 2;
  }

  let tmin = 0;
  let tmax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  const checkAxis = (
    o: number,
    d: number,
    bmin: number,
    bmax: number,
    axis: 'x' | 'y' | 'z',
  ): boolean => {
    if (Math.abs(d) < 1e-8) {
      return o >= bmin && o <= bmax;
    }
    let t1 = (bmin - o) / d;
    let t2 = (bmax - o) / d;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = axis === 'x' ? sign : 0;
      ny = axis === 'y' ? sign : 0;
      nz = axis === 'z' ? sign : 0;
    }
    if (t2 < tmax) {
      tmax = t2;
    }
    return tmin <= tmax;
  };

  if (!checkAxis(rOrigX, rDirX, minX, maxX, 'x')) return null;
  if (!checkAxis(origin.y, dir.y, minY, maxY, 'y')) return null;
  if (!checkAxis(rOrigZ, rDirZ, minZ, maxZ, 'z')) return null;
  if (tmin < 0 || tmin > maxDist) return null;

  const worldNx = Math.abs(rot) > 1e-4 ? nx * cos + nz * sin : nx;
  const worldNz = Math.abs(rot) > 1e-4 ? -nx * sin + nz * cos : nz;

  return {
    hit: true,
    distance: tmin,
    point: {
      x: origin.x + dir.x * tmin,
      y: origin.y + dir.y * tmin,
      z: origin.z + dir.z * tmin,
    },
    normal: { x: worldNx, y: ny, z: worldNz },
    boxId: box.id,
  };
}

export function raycastWorld(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  boxes: MapBox[] = BULLET_BOXES,
  ramps: MapRamp[] = [],
): BoxHit | null {
  let closest: BoxHit | null = null;
  let best = maxDist;
  for (let i = 0; i < boxes.length; i++) {
    const h = rayIntersectBox(origin, dir, boxes[i], best);
    if (h && h.distance < best) {
      best = h.distance;
      closest = h;
    }
  }
  for (let i = 0; i < ramps.length; i++) {
    const h = rayIntersectRamp(origin, dir, ramps[i], best);
    if (h && h.distance < best) {
      best = h.distance;
      closest = h;
    }
  }
  return closest;
}

export function hasLineOfSight(
  a: Vec3,
  b: Vec3,
  boxes: MapBox[] = BULLET_BOXES,
  ramps: MapRamp[] = [],
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  const hit = raycastWorld(a, dir, dist - 0.15, boxes, ramps);
  return hit === null;
}

/**
 * Ray-sphere intersection for headshot/body hitbox checks.
 */
export function rayIntersectSphere(
  origin: Vec3,
  dir: Vec3,
  center: Vec3,
  radius: number,
  maxDist: number,
): number | null {
  const ocX = origin.x - center.x;
  const ocY = origin.y - center.y;
  const ocZ = origin.z - center.z;
  const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0 && t <= maxDist) return t;
  return null;
}

export interface OperatorHitboxInput {
  x: number;
  y: number;
  z: number;
  crouching: boolean;
  yaw?: number;
}

export interface OperatorHitResult {
  distance: number;
  zone: HitZone;
  headshot: boolean;
  point: Vec3;
}

/**
 * Multi-zone CS2-accurate operator hitbox check aligned directly to rendered character geometry:
 * - Head sphere (standing y+1.60, crouching y+1.16)
 * - Upper chest / shoulders box
 * - Stomach / pelvis box (1.15x multiplier)
 * - Legs box (0.75x multiplier)
 * Includes optional lag-compensation forgiveness padding for fast-moving remote targets.
 */
export function rayIntersectOperatorHitboxes(
  origin: Vec3,
  dir: Vec3,
  actor: OperatorHitboxInput,
  maxDist: number,
  padding = 0.035,
): OperatorHitResult | null {
  const c = actor.crouching;
  const headCenter: Vec3 = {
    x: actor.x,
    y: actor.y + (c ? 1.24 : 1.78),
    z: actor.z,
  };
  const headRadius = 0.24 + padding;
  const tHead = rayIntersectSphere(origin, dir, headCenter, headRadius, maxDist);

  const chestBox: MapBox = {
    id: 'hb_chest',
    x: actor.x,
    y: actor.y + (c ? 0.74 : 1.20),
    z: actor.z,
    w: 0.66 + padding * 2,
    h: c ? 0.36 : 0.46,
    d: 0.46 + padding * 2,
    kind: 'barrier',
  };
  const stomachBox: MapBox = {
    id: 'hb_stomach',
    x: actor.x,
    y: actor.y + (c ? 0.39 : 0.81),
    z: actor.z,
    w: 0.56 + padding * 2,
    h: c ? 0.35 : 0.39,
    d: 0.42 + padding * 2,
    kind: 'barrier',
  };
  const legsBox: MapBox = {
    id: 'hb_legs',
    x: actor.x,
    y: actor.y,
    z: actor.z,
    w: 0.52 + padding * 2,
    h: c ? 0.39 : 0.81,
    d: 0.38 + padding * 2,
    kind: 'barrier',
  };

  let best: OperatorHitResult | null = null;
  let bestDist = maxDist;

  if (tHead !== null && tHead <= bestDist) {
    bestDist = tHead;
    best = {
      distance: tHead,
      zone: 'head',
      headshot: true,
      point: { x: origin.x + dir.x * tHead, y: origin.y + dir.y * tHead, z: origin.z + dir.z * tHead },
    };
  }

  const zones: Array<{ box: MapBox; zone: HitZone }> = [
    { box: chestBox, zone: 'chest' },
    { box: stomachBox, zone: 'stomach' },
    { box: legsBox, zone: 'legs' },
  ];

  for (let i = 0; i < zones.length; i++) {
    const h = rayIntersectBox(origin, dir, zones[i].box, bestDist);
    if (h) {
      // Favor headshot if ray grazes head sphere within 0.14m of upper shoulder edge
      if (best?.headshot && zones[i].zone === 'chest' && h.distance + 0.14 > best.distance) {
        continue;
      }
      if (h.distance < bestDist) {
        bestDist = h.distance;
        best = {
          distance: h.distance,
          zone: zones[i].zone,
          headshot: false,
          point: h.point,
        };
      }
    }
  }

  return best;
}

export interface MeleeHitResult {
  distance: number;
  backstab: boolean;
  headshot: boolean;
  point: Vec3;
}

/**
 * Wide CS2 melee cone check with instant backstab detection.
 */
export function checkMeleeConeHit(
  origin: Vec3,
  lookDir: Vec3,
  actor: OperatorHitboxInput,
  maxRange: number,
  coneMinDot = 0.76,
): MeleeHitResult | null {
  const target: Vec3 = {
    x: actor.x,
    y: actor.y + (actor.crouching ? 0.94 : 1.42),
    z: actor.z,
  };
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > maxRange || dist < 0.01) return null;

  const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / dist;
  if (dot < coneMinDot) return null;

  const yaw = actor.yaw ?? 0;
  // Actor forward vector in Three.js YXZ convention is (-sin(yaw), 0, -cos(yaw))
  const afx = -Math.sin(yaw);
  const afz = -Math.cos(yaw);
  const lookHorizLen = Math.max(1e-4, Math.hypot(lookDir.x, lookDir.z));
  const facingAlign = (lookDir.x / lookHorizLen) * afx + (lookDir.z / lookHorizLen) * afz;
  const backstab = facingAlign > 0.42;

  return {
    distance: dist,
    backstab,
    headshot: lookDir.y > -0.15 && origin.y - target.y > 0.05 && dist < maxRange * 0.9,
    point: target,
  };
}

export interface PlayerMoveResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
}

/**
 * Swept collision resolver supporting:
 * - Standard AABBs
 * - Rotated/angled boxes (`box.rotY`) for polygonal/octagonal/curved maps
 * - Smooth continuous inclined ramps (`MapRamp`) for effortless uphill/downhill running!
 */
export function movePlayerWithCollisions(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  dt: number,
  crouching: boolean,
  boxes: MapBox[] = SOLID_BOXES,
  gravityScale = 1.0,
  ramps: MapRamp[] = [],
  arenaBound = 36.4,
  floorY = 0,
): PlayerMoveResult {
  const height = crouching ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
  const r = PLAYER_RADIUS;

  let nx = x + vx * dt;
  let nz = z + vz * dt;
  let nvx = vx;
  let nvz = vz;
  let ny = y;
  let nvy = vy;
  let grounded = false;

  // Check if player is currently standing on or climbing a ramp (allows smooth transitions onto adjacent ledges!)
  let currentRampY: number | null = null;
  for (let i = 0; i < ramps.length; i++) {
    const ry = getRampSurfaceY(ramps[i], nx, nz, r * 0.45);
    if (ry !== null && ry <= ny + STEP_HEIGHT + 0.25 && ry >= ny - 0.75) {
      if (currentRampY === null || ry > currentRampY) currentRampY = ry;
    }
  }

  // Horizontal resolution against both axis-aligned and rotated boxes
  const resolveRotatedHoriz = (px: number, pz: number, b: MapBox): { rx: number; rz: number; hit: boolean; stepped: boolean } => {
    const topY = b.y + b.h;
    if (b.kind === 'floor' && topY <= ny + 0.01) return { rx: px, rz: pz, hit: false, stepped: false };
    if (ny + height <= b.y + 0.05 || ny >= topY - 0.05) return { rx: px, rz: pz, hit: false, stepped: false };
    const rot = b.rotY ?? 0;
    const hw = b.w / 2 + r;
    const hd = b.d / 2 + r;

    if (Math.abs(rot) <= 1e-4) {
      if (px > b.x - hw && px < b.x + hw && pz > b.z - hd && pz < b.z + hd) {
        if (b.walkable && topY - ny <= STEP_HEIGHT && topY - ny > 0) {
          return { rx: px, rz: pz, hit: false, stepped: true };
        }
        const penL = px - (b.x - hw);
        const penR = b.x + hw - px;
        const penN = pz - (b.z - hd);
        const penS = b.z + hd - pz;
        const m = Math.min(penL, penR, penN, penS);
        if (m === penL) return { rx: b.x - hw, rz: pz, hit: true, stepped: false };
        if (m === penR) return { rx: b.x + hw, rz: pz, hit: true, stepped: false };
        if (m === penN) return { rx: px, rz: b.z - hd, hit: true, stepped: false };
        return { rx: px, rz: b.z + hd, hit: true, stepped: false };
      }
      return { rx: px, rz: pz, hit: false, stepped: false };
    }

    // Oriented box push-out in local space
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const dx = px - b.x;
    const dz = pz - b.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
      if (b.walkable && topY - ny <= STEP_HEIGHT && topY - ny > 0) {
        return { rx: px, rz: pz, hit: false, stepped: true };
      }
      const penX = hw - Math.abs(lx);
      const penZ = hd - Math.abs(lz);
      let nlx = lx;
      let nlz = lz;
      if (penX < penZ) nlx = lx >= 0 ? hw : -hw;
      else nlz = lz >= 0 ? hd : -hd;
      return {
        rx: b.x + nlx * cos + nlz * sin,
        rz: b.z - nlx * sin + nlz * cos,
        hit: true,
        stepped: false,
      };
    }
    return { rx: px, rz: pz, hit: false, stepped: false };
  };

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const res = resolveRotatedHoriz(nx, nz, b);
      if (res.stepped) {
        ny = Math.max(ny, b.y + b.h);
      } else if (res.hit) {
        const pushX = res.rx - nx;
        const pushZ = res.rz - nz;
        nx = res.rx;
        nz = res.rz;
        if (Math.abs(pushX) > Math.abs(pushZ)) nvx = 0;
        else nvz = 0;
      }
    }
  }

  // Vertical integration + continuous ramp & platform grounding
  nvy -= GRAVITY * gravityScale * dt;
  ny += nvy * dt;

  // Ground onto sloped ramp smoothly (going up OR walking down without bunny-hopping!)
  if (currentRampY !== null && nvy <= 0 && ny <= currentRampY + 0.18 && y >= currentRampY - 0.55) {
    ny = currentRampY;
    nvy = 0;
    grounded = true;
  }

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const rot = b.rotY ?? 0;
    const hw = b.w / 2 + r;
    const hd = b.d / 2 + r;
    let inside = false;
    if (Math.abs(rot) <= 1e-4) {
      inside = nx > b.x - hw && nx < b.x + hw && nz > b.z - hd && nz < b.z + hd;
    } else {
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const dx = nx - b.x;
      const dz = nz - b.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      inside = Math.abs(lx) < hw && Math.abs(lz) < hd;
    }
    if (inside) {
      const topY = b.y + b.h;
      if (nvy <= 0 && y >= topY - 0.38 && ny <= topY) {
        ny = topY;
        nvy = 0;
        grounded = true;
      } else if (nvy > 0 && y + height <= b.y + 0.25 && ny + height >= b.y) {
        ny = b.y - height;
        nvy = 0;
      }
    }
  }

  if (ny < floorY) {
    ny = floorY;
    nvy = 0;
    grounded = true;
  }

  // Keep inside arena bounds (supports polygonal/wider maps!)
  const distFromCenter = Math.hypot(nx, nz);
  if (distFromCenter > arenaBound * 1.15) {
    const scale = (arenaBound * 1.15) / distFromCenter;
    nx *= scale;
    nz *= scale;
  }
  nx = Math.max(-arenaBound, Math.min(arenaBound, nx));
  nz = Math.max(-arenaBound, Math.min(arenaBound, nz));

  return { x: nx, y: ny, z: nz, vx: nvx, vy: nvy, vz: nvz, grounded };
}

export interface GrenadeStepResult {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bounced: boolean;
}

/**
 * Steps a grenade projectile forward with realistic bounce restitution against map boxes & sloped ramps.
 */
export function stepGrenadePhysics(
  pos: Vec3,
  vel: Vec3,
  dt: number,
  boxes: MapBox[] = SOLID_BOXES,
  ramps: MapRamp[] = [],
  floorY = 0,
): GrenadeStepResult {
  let vx = vel.x;
  let vy = vel.y - GRENADE_GRAVITY * dt;
  let vz = vel.z;
  let x = pos.x;
  let y = pos.y;
  let z = pos.z;
  let bounced = false;

  const speed = Math.hypot(vx, vy, vz);
  const moveDist = speed * dt;

  if (moveDist > 1e-4) {
    const dir = { x: vx / speed, y: vy / speed, z: vz / speed };
    const hit = raycastWorld(pos, dir, moveDist + GRENADE_RADIUS, boxes, ramps);
    if (hit && Math.hypot(hit.normal.x, hit.normal.y, hit.normal.z) > 0.5) {
      bounced = true;
      const n = hit.normal;
      x = hit.point.x + n.x * (GRENADE_RADIUS + 0.01);
      y = hit.point.y + n.y * (GRENADE_RADIUS + 0.01);
      z = hit.point.z + n.z * (GRENADE_RADIUS + 0.01);

      const dot = vx * n.x + vy * n.y + vz * n.z;
      vx -= (1 + GRENADE_RESTITUTION) * dot * n.x;
      vy -= (1 + GRENADE_RESTITUTION) * dot * n.y;
      vz -= (1 + GRENADE_RESTITUTION) * dot * n.z;

      if (Math.abs(n.y) > 0.5) {
        vx *= GRENADE_FRICTION;
        vz *= GRENADE_FRICTION;
        if (Math.abs(vy) < 1.1) vy = 0;
      } else {
        vx *= 0.86;
        vy *= 0.86;
        vz *= 0.86;
      }
    } else {
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
    }
  }

  const minFloor = floorY + GRENADE_RADIUS;
  if (y < minFloor) {
    y = minFloor;
    if (vy < -0.8) {
      vy = -vy * GRENADE_RESTITUTION;
      bounced = true;
    } else {
      vy = 0;
    }
    vx *= GRENADE_FRICTION;
    vz *= GRENADE_FRICTION;
  }

  return { x, y, z, vx, vy, vz, bounced };
}

/**
 * Predicts grenade trajectory arc (used for Grenade WH ESP!).
 */
export function predictGrenadeTrajectory(
  startPos: Vec3,
  startVel: Vec3,
  maxTime: number,
  stepDt = 0.06,
  boxes: MapBox[] = SOLID_BOXES,
  ramps: MapRamp[] = [],
  floorY = 0,
): Vec3[] {
  const pts: Vec3[] = [{ x: startPos.x, y: startPos.y, z: startPos.z }];
  let p = { ...startPos };
  let v = { ...startVel };
  let t = 0;
  while (t < maxTime) {
    const res = stepGrenadePhysics(p, v, stepDt, boxes, ramps, floorY);
    p = { x: res.x, y: res.y, z: res.z };
    v = { x: res.vx, y: res.vy, z: res.vz };
    t += stepDt;
    pts.push({ x: p.x, y: p.y, z: p.z });
    if (Math.hypot(v.x, v.y, v.z) < 0.35 && p.y <= floorY + GRENADE_RADIUS + 0.05) {
      break;
    }
  }
  return pts;
}

/**
 * Computes effective weapon inaccuracy in radians from movement, airborne state, crouching, and recoil.
 */
export function calculateWeaponSpread(
  weapon: WeaponDef,
  speed: number,
  grounded: boolean,
  crouching: boolean,
  recoil: number,
  scoped: boolean,
): number {
  let spread = weapon.baseSpread;
  if (scoped) spread *= weapon.hasScope ? 0.22 : 0.45;
  if (crouching) spread *= 0.72;
  const moveFactor = Math.min(1, speed / BASE_MOVE_SPEED);
  spread += weapon.moveSpread * moveFactor;
  if (!grounded) spread += weapon.jumpSpread;
  spread += recoil * 0.28;
  return spread;
}

/**
 * Computes CS2-style armor-adjusted damage with distance falloff.
 */
export function computeBulletDamage(
  weapon: WeaponDef,
  distance: number,
  headshot: boolean,
  armor: number,
  hasHelmet: boolean,
  zone: HitZone = headshot ? 'head' : 'chest',
): { hpDamage: number; armorDamage: number } {
  const falloff = Math.max(0.45, Math.pow(0.985, distance * 0.65));
  let raw = weapon.damage * falloff;
  if (headshot || zone === 'head') {
    raw *= weapon.headshotMult;
  } else if (zone === 'stomach') {
    raw *= 1.15;
  } else if (zone === 'legs') {
    raw *= 0.75;
  }

  const isLegHit = zone === 'legs';
  const armored = isLegHit ? false : (headshot || zone === 'head') ? hasHelmet && armor > 0 : armor > 0;
  if (!armored) {
    return { hpDamage: Math.max(1, Math.round(raw)), armorDamage: 0 };
  }
  const hpDmg = raw * weapon.armorPen;
  const armorDmg = (raw - hpDmg) * 0.5;
  const clampedArmorDmg = Math.min(armor, Math.ceil(armorDmg));
  return {
    hpDamage: Math.max(1, Math.round(hpDmg)),
    armorDamage: clampedArmorDmg,
  };
}

/**
 * Checks sphere collision between flying FPV drone and map boxes.
 */
export function checkDroneWallCollision(
  pos: Vec3,
  radius = 0.34,
  boxes: MapBox[] = SOLID_BOXES,
  arenaBound = 36.8,
  floorY = 0,
): boolean {
  if (pos.y <= floorY + radius) return true;
  if (Math.abs(pos.x) >= arenaBound || Math.abs(pos.z) >= arenaBound) return true;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const minY = b.y - radius;
    const maxY = b.y + b.h + radius;
    if (pos.y < minY || pos.y > maxY) continue;
    const hw = b.w / 2 + radius;
    const hd = b.d / 2 + radius;
    const rot = b.rotY ?? 0;
    if (Math.abs(rot) <= 1e-4) {
      if (pos.x >= b.x - hw && pos.x <= b.x + hw && pos.z >= b.z - hd && pos.z <= b.z + hd) {
        return true;
      }
    } else {
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) return true;
    }
  }
  return false;
}

/**
 * Calculates splash damage from an explosion (HE grenade or FPV drone crash).
 */
export function computeExplosionDamage(
  epicenter: Vec3,
  target: Vec3,
  radius: number,
  maxDamage: number,
): number {
  const dist = Math.hypot(target.x - epicenter.x, target.y - epicenter.y, target.z - epicenter.z);
  if (dist >= radius) return 0;
  const factor = 1 - dist / radius;
  return Math.round(maxDamage * Math.pow(factor, 0.85));
}

/**
 * Wraps angle delta to [-PI, PI] for smooth aimbot interpolation.
 */
export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Computes yaw/pitch aiming from eye position toward target point.
 * Matches Three.js YXZ Euler convention where forward is (0, 0, -1).
 */
export function anglesToward(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const horiz = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.max(-1.48, Math.min(1.48, Math.atan2(dy, horiz)));
  return { yaw, pitch };
}
