import type { GrenadeType, KnifeModelId } from './types';

export interface Vec3Pose {
  x: number;
  y: number;
  z: number;
}

export interface KnifeAnimPose {
  handPos: Vec3Pose;
  handRot: Vec3Pose;
  knifeRot: Vec3Pose;
  knifePos: Vec3Pose;
  h1RotZ: number;
  h2RotZ: number;
  flipBladeAngle: number;
  fingerSpinZ: number;
  rootZOffset: number;
}

export interface GrenadeAnimPose {
  grenadePos: Vec3Pose;
  grenadeRot: Vec3Pose;
  rightHandPos: Vec3Pose;
  rightHandRot: Vec3Pose;
  leftHandPos: Vec3Pose;
  leftHandRot: Vec3Pose;
  pinOffset: Vec3Pose;
  pinRotZ: number;
  spoonRotZ: number;
  flameScale: number;
  flameLeanZ: number;
  cameraPitchNudge: number;
}

export interface WalkAnimPose {
  camBobX: number;
  camBobY: number;
  camRoll: number;
  vmBobX: number;
  vmBobY: number;
  vmRoll: number;
  vmPitch: number;
  footstepIndex: number;
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const r = 1 - clamp01(t);
  return 1 - r * r * r;
}

export function easeOutQuint(t: number): number {
  const r = 1 - clamp01(t);
  return 1 - r * r * r * r * r;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number, overshoot = 1.6): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

/**
 * Critically damped spring step — zero overshoot snap, silky impact absorption
 * for landing thuds, weapon catches, crouch blending, and recoil recovery.
 */
export function stepDampedSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): { value: number; velocity: number } {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  const accel = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + accel * safeDt;
  const nextVal = value + nextVel * safeDt;
  return { value: nextVal, velocity: nextVel };
}

/**
 * Smooth, natural CS2-grade knife choreography for all 11 knife models:
 * idle breathing, distinctive multi-beat draw, rich multi-phase inspect combos,
 * real Flip Knife hinge folding, Karambit/Talon finger-ring spinning, M9 finger twirl,
 * alternating forehand/backhand slashes, and heavy forward-lunge stab.
 */
export function evaluateKnifeAnimation(
  knifeModel: KnifeModelId,
  elapsedTime: number,
  walkSpeedRatio: number,
  equipAnim: number,
  inspectAnim: number,
  slashAnim: number,
  slashCombo: number,
  heavyStab: boolean,
): KnifeAnimPose {
  const speed = clamp01(walkSpeedRatio);
  const breath = Math.sin(elapsedTime * 1.85);
  const drift = Math.cos(elapsedTime * 0.92);

  // Subtle living idle sway (never frozen)
  let hpx = drift * 0.004 * (1 + speed * 0.6);
  let hpy = breath * 0.0055 * (1 + speed * 0.5);
  let hpz = Math.sin(elapsedTime * 1.2) * 0.003;
  let hx = breath * 0.012;
  let hy = drift * 0.018;
  let hz = Math.sin(elapsedTime * 1.4) * 0.015;

  let kpx = 0;
  let kpy = 0;
  let kpz = 0;
  let kx = 0;
  let ky = 0;
  let kz = 0;
  let h1z = 0;
  let h2z = 0;
  let flipBladeAngle = 0; // 0 = open locked, negative = folded into handle
  let fingerSpinZ = 0;    // Karambit/Talon ring spin OR M9/Bayonet finger balance spin
  let rootZOffset = 0;

  // Karambit & Talon rest gently dangling/rocking right on the index finger ring!
  if ((knifeModel === 'karambit' || knifeModel === 'talon') && equipAnim <= 0 && inspectAnim <= 0 && slashAnim <= 0) {
    fingerSpinZ = Math.sin(elapsedTime * 1.6) * 0.08 + Math.sin(elapsedTime * 3.1) * 0.025 * speed;
  }

  // ── DRAW (equipAnim: 1 -> 0) ──
  if (equipAnim > 0) {
    const et = 1 - clamp01(equipAnim); // 0 -> 1
    const arcIn = 1 - easeOutCubic(et);
    const snapIn = 1 - easeOutQuint(et);
    const pop = Math.sin(et * Math.PI);
    const catchBounce = et > 0.72 ? Math.sin(((et - 0.72) / 0.28) * Math.PI) * 0.022 : 0;

    // Clean right-hip entry sweep (always visible in viewport)
    hpx += arcIn * 0.165;
    hpy += arcIn * -0.052 + pop * 0.036 - catchBounce;
    hpz += arcIn * 0.085 - pop * 0.048;

    if (knifeModel === 'butterfly') {
      // Authentic CS2 balisong draw: crack open -> vertical roll -> quick fan catch -> magnetic latch snap
      hx += Math.sin(et * Math.PI * 2.2) * 0.19 - arcIn * 0.14;
      hy += pop * 0.24 + arcIn * 0.36;
      hz += Math.sin(et * Math.PI * 3) * 0.2;

      if (et < 0.36) {
        const p = et / 0.36;
        const ep = easeInOutCubic(p);
        h1z = ep * 2.85;
        h2z = -ep * 1.15;
        kz += ep * Math.PI * 1.05;
        ky += Math.sin(p * Math.PI) * 0.36;
      } else if (et < 0.72) {
        const p = (et - 0.36) / 0.36;
        const ep = easeInOutCubic(p);
        h1z = 2.85 - ep * 3.15 + Math.sin(p * Math.PI) * 0.65;
        h2z = -1.15 - Math.sin(p * Math.PI) * 1.95;
        kz += Math.PI * 1.05 + ep * Math.PI * 0.95;
        kx += Math.sin(p * Math.PI) * 0.34;
        ky += Math.sin(p * Math.PI) * -0.26;
      } else {
        const p = (et - 0.72) / 0.28;
        const settle = 1 - easeOutBack(p, 1.45);
        h1z = settle * 0.32;
        h2z = -settle * 0.32;
        kz += Math.PI * 2 + settle * 0.18;
      }
    } else if (knifeModel === 'karambit' || knifeModel === 'talon') {
      // Real finger-ring spin directly around the index finger pin!
      const spin = easeOutBack(Math.min(1, et / 0.9), 1.18);
      fingerSpinZ = (1 - spin) * Math.PI * 2;
      hy += arcIn * 0.34 + Math.sin(et * Math.PI * 2) * 0.08;
      hx += -pop * 0.16;
      hz += Math.sin(et * Math.PI) * 0.12 - arcIn * 0.22;
      kpy += Math.sin(et * Math.PI) * 0.02;
    } else if (knifeModel === 'stiletto') {
      const flick = easeOutQuint(Math.min(1, et / 0.22));
      kz += (1 - flick) * -Math.PI * 0.92;
      const recoilKick = et >= 0.2 && et < 0.45 ? Math.sin(((et - 0.2) / 0.25) * Math.PI) * 0.16 : 0;
      kx += recoilKick;
      hy += arcIn * 0.46;
      hx += -pop * 0.24 - recoilKick * 0.5;
      hz += snapIn * -0.2;
    } else if (knifeModel === 'flip') {
      // REAL Flip Knife: starts physically FOLDED CLOSED inside the handle and snaps open around the pivot pin!
      if (et < 0.18) {
        flipBladeAngle = -Math.PI * 0.94;
      } else if (et < 0.62) {
        const p = (et - 0.18) / 0.44;
        const open = easeOutBack(p, 1.55);
        flipBladeAngle = -Math.PI * 0.94 * (1 - open);
      } else {
        // Tiny crisp metallic lock-up bounce
        const p = (et - 0.62) / 0.38;
        flipBladeAngle = Math.sin(p * Math.PI) * 0.06 * (1 - p);
      }
      // Wrist flick helping throw the folding blade open
      hy += arcIn * 0.48;
      hx += -pop * 0.26;
      hz += Math.sin(et * Math.PI) * 0.22 - (et < 0.35 ? (1 - et / 0.35) * 0.3 : 0);
      ky += Math.sin(et * Math.PI) * 0.28;
    } else if (knifeModel === 'bayonet' || knifeModel === 'm9_bayonet') {
      // Iconic CS2 M9 / Bayonet spin RIGHT AROUND the index finger balance point!
      const spin = easeOutBack(Math.min(1, et / 0.85), 1.15);
      fingerSpinZ = (1 - spin) * Math.PI * 2;
      const toss = Math.sin(Math.min(1, et / 0.78) * Math.PI);
      kpy += toss * 0.055;
      kx += Math.sin(et * Math.PI) * 0.32;
      hy += arcIn * 0.36;
      hx += -pop * 0.2 + catchBounce * 2.2;
      hz += arcIn * -0.18;
    } else if (knifeModel === 'kukri') {
      const heavy = easeOutBack(et, 0.9);
      kz += (1 - heavy) * -1.18;
      kx += Math.sin(et * Math.PI) * 0.52;
      hpx += arcIn * 0.1;
      hpy += arcIn * 0.15 - catchBounce * 1.4;
      hz += arcIn * -0.62;
      hx += arcIn * -0.34;
    } else if (knifeModel === 'gut') {
      ky += Math.sin(et * Math.PI) * 0.86;
      kz += Math.sin(et * Math.PI * 2) * 0.32;
      hy += pop * 0.48 + arcIn * 0.3;
      hz += -pop * 0.24;
    } else if (knifeModel === 'ursus') {
      const flip = easeOutBack(Math.min(1, et / 0.82), 1.2);
      kz += (1 - flip) * Math.PI * 2;
      kpy += Math.sin(et * Math.PI) * 0.042;
      ky += Math.sin(et * Math.PI) * -0.4;
      hx += -pop * 0.24;
      hy += arcIn * 0.36;
    } else {
      const spin = easeOutBack(Math.min(1, et / 0.86), 1.2);
      kz += (1 - spin) * Math.PI * 2.2;
      kx += Math.sin(et * Math.PI) * 0.3;
      hz += Math.sin(et * Math.PI * 2) * 0.28;
      hy += pop * 0.32 + arcIn * 0.28;
    }
  }

  // ── INSPECT (inspectAnim: 1 -> 0, runs t: 0 -> 1) ──
  if (inspectAnim > 0) {
    const t = 1 - clamp01(inspectAnim);
    const arch = Math.sin(t * Math.PI);
    hpx -= arch * 0.072;
    hpy += arch * 0.052;
    hpz -= arch * 0.088;

    if (knifeModel === 'butterfly') {
      if (t < 0.16) {
        const p = easeInOutCubic(t / 0.16);
        hy += p * 0.32;
        hz += p * 0.22;
        h1z = p * 1.95;
        h2z = -p * 1.4;
      } else if (t < 0.44) {
        const p = (t - 0.16) / 0.28;
        const ep = easeInOutCubic(p);
        kz += ep * Math.PI * 2;
        ky += 0.32 + Math.sin(p * Math.PI) * 0.42;
        kx += Math.sin(p * Math.PI * 2) * 0.22;
        h1z = 1.95 + Math.sin(p * Math.PI * 4) * 1.05;
        h2z = -1.4 - Math.sin(p * Math.PI * 4 + 0.7) * 1.15;
        kpy += Math.sin(p * Math.PI) * 0.04;
      } else if (t < 0.72) {
        const p = (t - 0.44) / 0.28;
        const ep = easeInOutCubic(p);
        kz += Math.PI * 2 - ep * Math.PI * 2;
        ky += 0.32 + Math.sin(p * Math.PI) * -0.45;
        hz += Math.sin(p * Math.PI * 2) * 0.24;
        h1z = Math.sin(p * Math.PI * 3) * 2.75;
        h2z = -Math.sin(p * Math.PI * 3 + 0.35) * 2.45;
      } else if (t < 0.88) {
        const p = (t - 0.72) / 0.16;
        h1z = Math.sin(p * Math.PI * 2) * 1.75;
        h2z = -Math.sin(p * Math.PI * 2) * 1.6;
        hy += Math.sin(p * Math.PI) * 0.38;
        kz += Math.sin(p * Math.PI) * 0.42;
      } else {
        const p = (t - 0.88) / 0.12;
        const damp = 1 - easeOutBack(p, 1.4);
        h1z = damp * 0.22;
        h2z = -damp * 0.22;
        kz += damp * 0.16;
        ky += 0.32 * (1 - easeOutCubic(p));
      }
    } else if (knifeModel === 'karambit' || knifeModel === 'talon') {
      // Pure iconic Karambit continuous finger-ring twirl (spins 2 full turns forward, then reverses 1 turn back to grip!)
      const forwardSpin = t < 0.62 ? easeInOutCubic(t / 0.62) * Math.PI * 4 : Math.PI * 4;
      const reverseSpin = t >= 0.62 ? easeOutBack((t - 0.62) / 0.38, 1.25) * -Math.PI * 2 : 0;
      fingerSpinZ = forwardSpin + reverseSpin;
      ky += Math.sin(t * Math.PI) * 0.45;
      kx += Math.sin(t * Math.PI * 2) * 0.18;
      hz += Math.sin(t * Math.PI * 3) * 0.14;
    } else if (knifeModel === 'm9_bayonet' || knifeModel === 'bayonet') {
      // Iconic CS2 M9 / Bayonet finger spin: tilt up -> double-pass spin around index finger -> catch & flat gleam!
      if (t < 0.2) {
        const p = easeInOutCubic(t / 0.2);
        ky += p * 0.52;
        hx += p * 0.16;
      } else if (t < 0.72) {
        const p = (t - 0.2) / 0.52;
        fingerSpinZ = easeInOutCubic(p) * Math.PI * 4;
        ky += 0.52 + Math.sin(p * Math.PI) * 0.28;
        kpy += Math.sin(p * Math.PI) * 0.04;
      } else {
        const p = (t - 0.72) / 0.28;
        fingerSpinZ = Math.PI * 4 + (1 - easeOutBack(p, 1.15)) * 0.22;
        ky += 0.52 * (1 - easeOutCubic(p));
        hx += 0.16 * (1 - easeOutCubic(p));
      }
    } else if (knifeModel === 'flip') {
      // REAL Flip Knife inspect: half-fold the blade in, admire the hinge, snap it open, then show off the edge!
      if (t < 0.26) {
        const p = easeInOutCubic(t / 0.26);
        flipBladeAngle = -p * Math.PI * 0.72; // Physically folds partway shut!
        ky += p * 0.55;
        hx += p * 0.18;
      } else if (t < 0.5) {
        const p = (t - 0.26) / 0.24;
        flipBladeAngle = -Math.PI * 0.72 * (1 - easeOutBack(p, 1.65)); // Snaps back open!
        ky += 0.55 + Math.sin(p * Math.PI) * 0.2;
        hx += 0.18 - Math.sin(p * Math.PI) * 0.12;
      } else if (t < 0.8) {
        const p = (t - 0.5) / 0.3;
        flipBladeAngle = 0;
        ky += 0.55 - easeInOutCubic(p) * 1.15;
        kz += Math.sin(p * Math.PI) * 0.34;
      } else {
        const p = (t - 0.8) / 0.2;
        ky += -0.6 * (1 - easeOutCubic(p));
        hx += 0.18 * (1 - easeOutCubic(p));
      }
    } else if (knifeModel === 'stiletto') {
      ky += Math.sin(t * Math.PI * 2) * 0.96;
      kx += Math.sin(t * Math.PI) * 0.42;
      kz += t > 0.25 && t < 0.75 ? easeInOutCubic((t - 0.25) / 0.5) * Math.PI * 2 : 0;
      hy += arch * 0.46;
    } else {
      const spin = easeInOutCubic(clamp01((t - 0.12) / 0.68));
      kz += spin * Math.PI * 2;
      ky += Math.sin(t * Math.PI * 2) * 0.92;
      kx += Math.sin(t * Math.PI) * 0.36;
      kpy += Math.sin(t * Math.PI) * 0.03;
      hy += Math.sin(t * Math.PI * 2) * 0.52;
      hz += Math.sin(t * Math.PI * 2) * 0.22;
    }
  }

  // ── ATTACK: alternating slash combo (LMB) & heavy lunge stab (RMB) ──
  if (slashAnim > 0) {
    const p = 1 - clamp01(slashAnim);
    if (heavyStab) {
      let thrust: number;
      if (p < 0.18) {
        thrust = -easeOutCubic(p / 0.18) * 0.38;
      } else if (p < 0.42) {
        thrust = -0.38 + easeOutQuint((p - 0.18) / 0.24) * 1.48;
      } else {
        thrust = 1.1 * (1 - easeInOutCubic((p - 0.42) / 0.58));
      }
      rootZOffset = -thrust * 0.24;
      hx += -thrust * 0.34;
      hy += thrust * 0.18;
      hz += thrust * -0.18;
      hpz -= thrust * 0.095;
      hpy += thrust * 0.032;
      if (knifeModel === 'butterfly') {
        h1z += Math.abs(thrust) * 0.72;
        h2z -= Math.abs(thrust) * 0.65;
      }
    } else {
      const dir = slashCombo % 2 === 0 ? 1 : -1;
      let sweep: number;
      if (p < 0.16) {
        sweep = -easeOutCubic(p / 0.16) * 0.28;
      } else if (p < 0.45) {
        sweep = -0.28 + easeOutQuint((p - 0.16) / 0.29) * 1.38;
      } else {
        sweep = 1.1 * (1 - easeInOutCubic((p - 0.45) / 0.55));
      }
      hy += sweep * 0.98 * dir;
      hz += sweep * -0.68 * dir;
      hx += -Math.abs(sweep) * 0.24;
      hpx += sweep * -0.115 * dir;
      hpy += Math.sin(p * Math.PI) * -0.028;
      rootZOffset = -Math.max(0, sweep) * 0.065;
      if (knifeModel === 'butterfly') {
        h1z += Math.abs(sweep) * 0.95;
        h2z -= Math.abs(sweep) * 0.85;
      }
    }
  }

  return {
    handPos: { x: hpx, y: hpy, z: hpz },
    handRot: { x: hx, y: hy, z: hz },
    knifeRot: { x: kx, y: ky, z: kz },
    knifePos: { x: kpx, y: kpy, z: kpz },
    h1RotZ: h1z,
    h2RotZ: h2z,
    flipBladeAngle,
    fingerSpinZ,
    rootZOffset,
  };
}

/**
 * Realistic CS2-style grenade animation:
 * - Living idle sway & Molotov flame leaning
 * - Draw check flick
 * - Inspect palm roll + pin tug check
 * - Two-stage throw: pin pull & left-hand swipe -> cock back (overhand) / drop (underhand) -> snappy release & whip follow-through!
 */
export function evaluateGrenadeAnimation(
  type: GrenadeType,
  elapsedTime: number,
  walkSpeedRatio: number,
  equipAnim: number,
  inspectAnim: number,
  throwState: 'idle' | 'windup' | 'followthrough',
  throwProgress: number, // 0 -> 1 inside current stage
  underhand: boolean,
): GrenadeAnimPose {
  const speed = clamp01(walkSpeedRatio);
  const breath = Math.sin(elapsedTime * 2.1);
  const drift = Math.cos(elapsedTime * 1.1);
  const isMolotov = type === 'molotov';

  const gPos: Vec3Pose = {
    x: drift * 0.002 * (1 + speed * 0.8),
    y: breath * 0.004 * (1 + speed * 0.7),
    z: 0,
  };
  const gRot: Vec3Pose = {
    x: breath * 0.025,
    y: drift * 0.03,
    z: -breath * 0.015,
  };

  const rPos: Vec3Pose = { x: 0, y: 0, z: 0 };
  const rRot: Vec3Pose = { x: 0, y: 0, z: 0 };
  const lPos: Vec3Pose = { x: 0, y: 0, z: 0 };
  const lRot: Vec3Pose = { x: 0, y: 0, z: 0 };
  const pinOffset: Vec3Pose = { x: 0, y: 0, z: 0 };
  let pinRotZ = 0;
  let spoonRotZ = 0;
  let flameScale = isMolotov ? 0.92 + Math.sin(elapsedTime * 22) * 0.14 : 1;
  let flameLeanZ = isMolotov ? -speed * 0.18 + Math.sin(elapsedTime * 17) * 0.08 : 0;
  let cameraPitchNudge = 0;

  // Draw flip-up
  if (equipAnim > 0) {
    const et = 1 - clamp01(equipAnim);
    const arcIn = 1 - easeOutBack(et, 1.1);
    const pop = Math.sin(et * Math.PI);
    gPos.y -= arcIn * 0.14;
    gPos.x += arcIn * 0.08;
    gRot.x += arcIn * 0.55;
    gRot.z += -pop * 0.25;
    rPos.y -= arcIn * 0.12;
    rRot.x += arcIn * 0.38;
    lPos.y -= arcIn * 0.16;
    lPos.x -= arcIn * 0.06;
  }

  // Inspect palm roll + left-hand pin check
  if (inspectAnim > 0 && throwState === 'idle') {
    const t = 1 - clamp01(inspectAnim);
    const arch = Math.sin(t * Math.PI);
    gPos.x -= arch * 0.045;
    gPos.y += arch * 0.038;
    gPos.z -= arch * 0.04;
    gRot.y += Math.sin(t * Math.PI * 2) * 0.95;
    gRot.x += arch * 0.34;
    gRot.z += Math.sin(t * Math.PI * 2) * 0.26;
    rPos.x -= arch * 0.042;
    rPos.y += arch * 0.035;
    rRot.y += Math.sin(t * Math.PI * 2) * 0.35;
    lPos.x += arch * 0.055;
    lPos.y += arch * 0.045;
    lRot.z += -arch * 0.28;
    if (!isMolotov) {
      pinRotZ += Math.sin(t * Math.PI * 2) * 0.38;
    }
  }

  // Active 2-stage throw choreography!
  if (throwState === 'windup') {
    const p = clamp01(throwProgress);
    const pull = easeInOutCubic(clamp01(p / 0.55));
    const cock = easeOutCubic(clamp01((p - 0.18) / 0.82));

    if (isMolotov) {
      // Left hand raises to ignite / flare the wick, bottle cocks back!
      lPos.x += Math.sin(p * Math.PI) * 0.1;
      lPos.y += pull * 0.085;
      lPos.z -= pull * 0.055;
      lRot.x += pull * 0.38;
      lRot.z -= pull * 0.35;
      flameScale *= 1.0 + pull * 0.65;
      flameLeanZ -= cock * 0.35;
    } else {
      // Authentic pin pull: left hand grabs ring, pulls straight out & away!
      lPos.x += pull * 0.085 - cock * 0.14;
      lPos.y += pull * 0.06 - cock * 0.04;
      lPos.z -= pull * 0.035;
      lRot.z += -pull * 0.48;
      pinOffset.x = -pull * 0.095;
      pinOffset.y = pull * 0.028;
      pinOffset.z = pull * 0.015;
      pinRotZ = pull * 1.45;
      // Safety spoon lifts subtly once pin clears
      spoonRotZ = Math.max(0, (p - 0.45) / 0.55) * 0.32;
    }

    if (underhand) {
      // Low underhand lob preparation
      gPos.y -= cock * 0.11;
      gPos.z += cock * 0.08;
      gRot.x += cock * 0.42;
      rPos.y -= cock * 0.11;
      rPos.z += cock * 0.08;
      rRot.x += cock * 0.35;
      cameraPitchNudge = -cock * 0.012;
    } else {
      // High overhand CS2 cock-back behind right shoulder
      gPos.x += cock * 0.115;
      gPos.y += cock * 0.068;
      gPos.z += cock * 0.145;
      gRot.x += -cock * 0.52;
      gRot.z += -cock * 0.28;
      rPos.x += cock * 0.11;
      rPos.y += cock * 0.065;
      rPos.z += cock * 0.14;
      rRot.x += -cock * 0.42;
      cameraPitchNudge = cock * 0.018;
    }
  } else if (throwState === 'followthrough') {
    const p = clamp01(throwProgress);
    const whip = easeOutQuint(clamp01(p / 0.28));
    const rec = easeInOutCubic(clamp01((p - 0.28) / 0.72));
    const follow = whip * (1 - rec);

    // Grenade leaves hand cleanly forward & disappears off-frame during follow-through
    gPos.y -= whip * 0.48;
    gPos.z -= whip * 0.45;
    spoonRotZ = 0.85;

    if (underhand) {
      rPos.y += follow * 0.16;
      rPos.z -= follow * 0.18;
      rRot.x += -follow * 0.72;
      cameraPitchNudge = follow * 0.024;
    } else {
      rPos.x -= follow * 0.16;
      rPos.y -= follow * 0.21;
      rPos.z -= follow * 0.28;
      rRot.x += follow * 0.88;
      rRot.y += follow * 0.36;
      rRot.z += follow * 0.32;
      cameraPitchNudge = -follow * 0.032;
    }
    lPos.x -= follow * 0.09;
    lPos.y -= follow * 0.1;
  }

  return {
    grenadePos: gPos,
    grenadeRot: gRot,
    rightHandPos: rPos,
    rightHandRot: rRot,
    leftHandPos: lPos,
    leftHandRot: lRot,
    pinOffset,
    pinRotZ,
    spoonRotZ,
    flameScale,
    flameLeanZ,
    cameraPitchNudge,
  };
}

/**
 * CS2 Lissajous figure-8 walk & run cycle for camera + viewmodel!
 * Foot-plant troughs are crisp and grounded instead of floating sine waves.
 */
export function evaluateWalkBob(
  walkPhase: number,
  speedRatio: number,
  grounded: boolean,
  isKnife: boolean,
  adsBlend: number,
): WalkAnimPose {
  const spd = grounded ? clamp01(speedRatio) : 0;
  const knifeBoost = isKnife ? 1.24 : 1.0;
  const adsScale = 1 - clamp01(adsBlend) * 0.78;
  const s = Math.sin(walkPhase);
  const c = Math.cos(walkPhase);
  // Crisp foot-plant curve: quick dip on step impact, smooth rise mid-stride
  const stepLift = Math.pow(Math.abs(s), 0.72);
  const footstepIndex = Math.floor(walkPhase / Math.PI);

  return {
    camBobX: c * 0.015 * spd * knifeBoost * adsScale,
    camBobY: (stepLift - 0.5) * 0.048 * spd * knifeBoost * adsScale,
    camRoll: c * 0.0085 * spd * knifeBoost * adsScale,
    vmBobX: c * 0.022 * spd * knifeBoost * adsScale,
    vmBobY: (stepLift - 0.45) * 0.026 * spd * knifeBoost * adsScale,
    vmRoll: c * 0.028 * spd * knifeBoost * adsScale,
    vmPitch: Math.abs(s) * 0.018 * spd * knifeBoost * adsScale,
    footstepIndex,
  };
}
