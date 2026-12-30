import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateGrenadeAnimation,
  evaluateKnifeAnimation,
  evaluateWalkBob,
  stepDampedSpring,
} from './animations';
import {
  anglesToward,
  calculateWeaponSpread,
  checkDroneWallCollision,
  checkMeleeConeHit,
  computeBulletDamage,
  computeExplosionDamage,
  getRampSurfaceY,
  movePlayerWithCollisions,
  normalizeAngle,
  predictGrenadeTrajectory,
  raycastWorld,
  rayIntersectOperatorHitboxes,
  rayIntersectRamp,
  stepGrenadePhysics,
} from './physics';
import { CASES, getRankForElo, KNIFE_MODELS, rollCaseItem, WEAPONS } from './weapons';
import {
  BOMB_FREEZE_TIME,
  BOMB_ROUND_START_MONEY,
  chooseBotBuy,
  classifyMapZone,
  evaluateBombRoundWinner,
  getBombSites,
  getBuyPrice,
  getGrenadeMaxCarry,
  getKillReward,
  getLossBonus,
  getRoundWinReward,
  pickBotCallout,
} from './economy';
import { MAP_BOXES } from './mapData';
import { MAPS } from './maps';
import type { MapBox, MapRamp } from './types';

test('raycastWorld hits north perimeter wall at expected distance', () => {
  const hit = raycastWorld({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: -1 }, 100);
  assert.ok(hit !== null);
  assert.ok(Math.abs(hit.distance - 37) < 0.05);
  assert.equal(hit.normal.z, 1);
});

test('movePlayerWithCollisions keeps player inside bounds and snaps to ground', () => {
  const res = movePlayerWithCollisions(0, 0.2, 0, 0, -5, 0, 0.05, false);
  assert.equal(res.y, 0);
  assert.equal(res.grounded, true);

  const clamped = movePlayerWithCollisions(35, 0, 0, 50, 0, 0, 0.1, false);
  assert.ok(clamped.x <= 36.4);
});

test('grenade bounces off floor and reduces vertical speed via restitution', () => {
  const stepped = stepGrenadePhysics(
    { x: 0, y: 0.18, z: 10 },
    { x: 5, y: -8, z: 0 },
    0.04,
  );
  assert.equal(stepped.bounced, true);
  assert.ok(stepped.vy > 0, 'grenade should rebound upward after floor hit');
  assert.ok(stepped.vx < 5, 'horizontal friction should slow grenade after bounce');
});

test('predictGrenadeTrajectory returns multi-point arc with bounce', () => {
  const arc = predictGrenadeTrajectory(
    { x: -2, y: 1.6, z: 10 },
    { x: 0, y: 5, z: -10 },
    2.5,
  );
  assert.ok(arc.length > 10);
  assert.ok(arc.some((p) => p.y > 2.0), 'arc should climb upward initially');
});

test('weapon spread scales with movement, air state, ADS, and recoil', () => {
  const ak = WEAPONS.ak47;
  const awp = WEAPONS.awp;
  const still = calculateWeaponSpread(ak, 0, true, false, 0, false);
  const ads = calculateWeaponSpread(ak, 0, true, false, 0, true);
  const crouched = calculateWeaponSpread(ak, 0, true, true, 0, false);
  const running = calculateWeaponSpread(ak, 7.4, true, false, 0.1, false);
  const jumping = calculateWeaponSpread(ak, 4, false, false, 0.05, false);

  assert.ok(ads < still);
  assert.ok(crouched < still);
  assert.ok(running > still);
  assert.ok(jumping > running);
  assert.ok(
    calculateWeaponSpread(awp, 0, true, false, 0, true) <
      calculateWeaponSpread(awp, 0, true, false, 0, false),
  );
});

test('computeBulletDamage applies headshot multiplier and helmet penetration', () => {
  const ak = WEAPONS.ak47;
  const hsNoHelmet = computeBulletDamage(ak, 10, true, 0, false);
  const hsHelmet = computeBulletDamage(ak, 10, true, 100, true);
  const bodyArmor = computeBulletDamage(ak, 10, false, 100, true);

  assert.ok(hsNoHelmet.hpDamage > 100);
  assert.ok(hsHelmet.hpDamage > 80);
  assert.ok(bodyArmor.hpDamage < hsHelmet.hpDamage);
  assert.ok(bodyArmor.armorDamage > 0);
});

test('drone collision and explosion splash damage calculations', () => {
  assert.equal(checkDroneWallCollision({ x: 0, y: 0.2, z: 0 }), true);
  assert.equal(checkDroneWallCollision({ x: 0, y: 5, z: -20 }), false);
  assert.equal(checkDroneWallCollision({ x: 0, y: 5, z: -38 }), true);

  const dmgClose = computeExplosionDamage({ x: 0, y: 1, z: 0 }, { x: 1, y: 1, z: 0 }, 8, 120);
  const dmgFar = computeExplosionDamage({ x: 0, y: 1, z: 0 }, { x: 12, y: 1, z: 0 }, 8, 120);
  assert.ok(dmgClose > 95);
  assert.equal(dmgFar, 0);
});

test('anglesToward matches -Z forward coordinate frame and normalizeAngle wraps cleanly', () => {
  const north = anglesToward({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -10 });
  assert.ok(Math.abs(north.yaw) < 1e-4);
  assert.ok(Math.abs(north.pitch) < 1e-4);

  const right = anglesToward({ x: 0, y: 1, z: 0 }, { x: 10, y: 1, z: 0 });
  assert.ok(Math.abs(right.yaw - (-Math.PI / 2)) < 1e-4);

  assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 1e-4);
});

test('rank progression and free case roll work deterministically', () => {
  const s1 = getRankForElo(0);
  const ge = getRankForElo(3200);
  assert.equal(s1.rank.id, 'silver1');
  assert.equal(ge.rank.id, 'ge');
  assert.equal(ge.progress, 1);

  const rolled = rollCaseItem(CASES[1], () => 0.05);
  assert.equal(rolled.rarity, 'gold');
  assert.ok(MAP_BOXES.length > 20);
});

test('multi-zone operator hitboxes register head, chest, stomach, legs, and crouching height accurately', () => {
  const actor = { x: 0, y: 0, z: -10, crouching: false };
  const headHit = rayIntersectOperatorHitboxes({ x: 0, y: 1.78, z: 0 }, { x: 0, y: 0, z: -1 }, actor, 30);
  const chestHit = rayIntersectOperatorHitboxes({ x: 0, y: 1.42, z: 0 }, { x: 0, y: 0, z: -1 }, actor, 30);
  const stomachHit = rayIntersectOperatorHitboxes({ x: 0, y: 1.0, z: 0 }, { x: 0, y: 0, z: -1 }, actor, 30);
  const legsHit = rayIntersectOperatorHitboxes({ x: 0, y: 0.4, z: 0 }, { x: 0, y: 0, z: -1 }, actor, 30);
  const miss = rayIntersectOperatorHitboxes({ x: 1.2, y: 1.42, z: 0 }, { x: 0, y: 0, z: -1 }, actor, 30);

  assert.equal(headHit?.zone, 'head');
  assert.equal(headHit?.headshot, true);
  assert.equal(chestHit?.zone, 'chest');
  assert.equal(stomachHit?.zone, 'stomach');
  assert.equal(legsHit?.zone, 'legs');
  assert.equal(miss, null);

  const crouchActor = { x: 0, y: 0, z: -10, crouching: true };
  const crouchHead = rayIntersectOperatorHitboxes({ x: 0, y: 1.24, z: 0 }, { x: 0, y: 0, z: -1 }, crouchActor, 30);
  const overHead = rayIntersectOperatorHitboxes({ x: 0, y: 1.82, z: 0 }, { x: 0, y: 0, z: -1 }, crouchActor, 30);
  assert.equal(crouchHead?.headshot, true);
  assert.equal(overHead, null);

  const ak = WEAPONS.ak47;
  const dStomach = computeBulletDamage(ak, 10, false, 100, true, 'stomach');
  const dChest = computeBulletDamage(ak, 10, false, 100, true, 'chest');
  const dLegs = computeBulletDamage(ak, 10, false, 100, true, 'legs');
  assert.ok(dStomach.hpDamage > dChest.hpDamage);
  assert.equal(dLegs.armorDamage, 0);
});

test('melee cone hit registers wide slashes and detects backstabs', () => {
  // Actor facing -Z (away from attacker looking -Z) -> backstab!
  const awayActor = { x: 0.25, y: 0, z: -2.2, crouching: false, yaw: 0 };
  const backHit = checkMeleeConeHit({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: -1 }, awayActor, 3.2);
  assert.ok(backHit !== null);
  assert.equal(backHit.backstab, true);

  // Actor facing +Z (toward attacker) -> front hit
  const facingActor = { x: 0, y: 0, z: -2.0, crouching: false, yaw: Math.PI };
  const frontHit = checkMeleeConeHit({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: -1 }, facingActor, 3.2);
  assert.ok(frontHit !== null);
  assert.equal(frontHit.backstab, false);

  // Out of range -> miss
  const farHit = checkMeleeConeHit({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: -6, crouching: false }, 3.2);
  assert.equal(farHit, null);
});

test('continuous sloped ramp interpolates elevation smoothly and blocks rays', () => {
  const ramp: MapRamp = {
    id: 'test_ramp',
    x: 0,
    z: 0,
    w: 4,
    d: 8,
    yLow: 0,
    yHigh: 4,
    rotY: 0,
  };
  assert.equal(getRampSurfaceY(ramp, -4, 0), null);
  assert.ok(Math.abs((getRampSurfaceY(ramp, 0, -4) ?? -1) - 0) < 0.01);
  assert.ok(Math.abs((getRampSurfaceY(ramp, 0, 0) ?? -1) - 2) < 0.01);
  assert.ok(Math.abs((getRampSurfaceY(ramp, 0, 4) ?? -1) - 4) < 0.01);

  const hit = rayIntersectRamp({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, ramp, 30);
  assert.ok(hit !== null);
  assert.ok(Math.abs(hit.point.y - 2) < 0.05);
});

test('rotated angled wall blocks bullets along oblique plane', () => {
  const wall: MapBox = {
    id: 'diag',
    x: 0,
    y: 0,
    z: -10,
    w: 10,
    h: 5,
    d: 1,
    rotY: Math.PI / 4,
    blocksBullets: true,
    kind: 'wall',
  };
  const hit = raycastWorld({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: -1 }, 30, [wall], []);
  assert.ok(hit !== null);
  assert.ok(hit.distance > 8.5 && hit.distance < 10.5);
});

test('non-rectangular sculpted maps define distinct shapes, ramps, and valley floors', () => {
  assert.ok(MAPS.canyon.ramps.length >= 4);
  assert.ok(MAPS.citadel.ramps.length >= 4);
  assert.ok(MAPS.bastion.ramps.length >= 4);
  assert.ok(MAPS.canyon.floorY < 0, 'Canyon should have a sunken valley riverbed');
  const res = movePlayerWithCollisions(0, 0.5, 0, 0, -20, 0, 0.15, false, [], 1.0, [], MAPS.canyon.arenaRadius, MAPS.canyon.floorY);
  assert.ok(Math.abs(res.y - MAPS.canyon.floorY) < 0.01);
  assert.equal(res.grounded, true);
});

test('CS2 economy rewards, loss bonuses, prices, and grenade limits work accurately', () => {
  assert.equal(BOMB_ROUND_START_MONEY, 800);
  assert.equal(getLossBonus(0), 1400);
  assert.equal(getLossBonus(4), 3400);
  assert.equal(getLossBonus(9), 3400);
  assert.equal(getRoundWinReward('elim'), 3250);
  assert.equal(getRoundWinReward('bomb'), 3500);
  assert.equal(getRoundWinReward('defuse'), 3500);
  assert.equal(getKillReward('knife'), 1500);
  assert.equal(getKillReward('awp'), 100);
  assert.equal(getKillReward('nova'), 900);
  assert.equal(getKillReward('ak47'), 300);

  assert.equal(getBuyPrice('ak47', 'dm', 0, false), 0);
  assert.equal(getBuyPrice('ak47', 'bomb', 0, false), WEAPONS.ak47.price);
  assert.equal(getBuyPrice('armor', 'bomb', 0, false), 650);
  assert.equal(getBuyPrice('helmet', 'bomb', 100, false), 350);
  assert.equal(getBuyPrice('kit', 'bomb', 0, false), 400);
  assert.equal(getGrenadeMaxCarry('hegrenade', 'bomb'), 2);
  assert.equal(getGrenadeMaxCarry('flashbang', 'bomb'), 2);
});

test('bomb sites, map zone callouts, and 11 knife models are properly defined', () => {
  const sites = getBombSites(MAPS.mirage);
  assert.equal(classifyMapZone(sites.A.x, sites.A.z, MAPS.mirage), 'A');
  assert.equal(classifyMapZone(sites.B.x, sites.B.z, MAPS.mirage), 'B');
  assert.equal(classifyMapZone(0, 0, MAPS.mirage), 'Мид');
  assert.ok(pickBotCallout('planted', 'A', () => 0).includes('A'));

  const knifeKeys = Object.keys(KNIFE_MODELS);
  assert.equal(knifeKeys.length, 11);
  assert.ok(knifeKeys.includes('flip'));
  assert.ok(knifeKeys.includes('gut'));
  assert.ok(knifeKeys.includes('kukri'));
  assert.ok(knifeKeys.includes('ursus'));
});

test('10-second 5v5 buy phase and CS2 bot buying obey budgets and buy realistic utility', () => {
  assert.equal(BOMB_FREEZE_TIME, 10);

  // Round 1 ($800 pistol round) armor buy
  const pArmor = chooseBotBuy('T', 800, 1, 'pusher', 'glock_18', 0, false, false, [], () => 0.1);
  assert.equal(pArmor.armor, 100);
  assert.equal(pArmor.moneyLeft, 150);
  assert.equal(pArmor.didBuy, true);

  // Round 1 ($800 pistol round) CT kit + utility buy
  const pUtil = chooseBotBuy('CT', 800, 1, 'pusher', 'usp_s', 0, false, false, [], () => 0.9);
  assert.equal(pUtil.hasKit, true);
  assert.ok(pUtil.grenades.includes('smokegrenade'));
  assert.ok(pUtil.moneyLeft >= 0);

  // Round 3 full buy rifle + armor + helmet + grenades
  const fullT = chooseBotBuy('T', 5200, 3, 'pusher', 'glock_18', 0, false, false, [], () => 0.2);
  assert.equal(fullT.weaponId, 'ak47');
  assert.equal(fullT.armor, 100);
  assert.equal(fullT.hasHelmet, true);
  assert.ok(fullT.grenades.length >= 2);
  assert.ok(fullT.moneyLeft >= 0);

  // Rich sniper buys AWP
  const sniperCT = chooseBotBuy('CT', 6500, 4, 'sniper', 'usp_s', 0, false, false, [], () => 0.2);
  assert.equal(sniperCT.weaponId, 'awp');
  assert.equal(sniperCT.hasHelmet, true);
  assert.ok(sniperCT.moneyLeft >= 0);

  // Low money eco keeps pistol and never goes negative
  const eco = chooseBotBuy('T', 1100, 2, 'pusher', 'glock_18', 0, false, false, [], () => 0.9);
  assert.equal(eco.weaponId, 'glock_18');
  assert.ok(eco.moneyLeft >= 0);

  // Surviving AK-47 is retained while topping up grenades/helmet
  const saved = chooseBotBuy('T', 3500, 3, 'pusher', 'ak47', 65, false, false, [], () => 0.2);
  assert.equal(saved.weaponId, 'ak47');
  assert.equal(saved.hasHelmet, true);
  assert.ok(saved.grenades.length >= 2);
});

test('Flip knife folds at hinge, Karambit & M9 spin on finger, and Butterfly handles counter-flip', () => {
  // Flip knife starts folded closed on draw and opens cleanly at end
  const flipStart = evaluateKnifeAnimation('flip', 0, 0, 0.96, 0, 0, 0, false);
  const flipEnd = evaluateKnifeAnimation('flip', 0, 0, 0.02, 0, 0, 0, false);
  assert.ok(flipStart.flipBladeAngle < -2.5, 'Flip knife blade should start folded inside handle');
  assert.ok(Math.abs(flipEnd.flipBladeAngle) < 0.12, 'Flip knife blade should settle open');

  // Flip knife physically bends partway shut during inspect (F)
  const flipInspect = evaluateKnifeAnimation('flip', 0, 0, 0, 0.74, 0, 0, false);
  assert.ok(flipInspect.flipBladeAngle < -1.5, 'Flip knife should fold partway during inspect');

  // Karambit & Talon spin directly around the finger ring hole during inspect & idle
  const kInspect = evaluateKnifeAnimation('karambit', 1.0, 0, 0, 0.55, 0, 0, false);
  assert.ok(Math.abs(kInspect.fingerSpinZ) > 6.0, 'Karambit should perform full finger-ring spins');
  const tDraw = evaluateKnifeAnimation('talon', 1.0, 0, 0.97, 0, 0, 0, false);
  assert.ok(Math.abs(tDraw.fingerSpinZ) > 4.0, 'Talon should spin on finger during draw');

  // M9 Bayonet twirls cleanly around finger balance point on inspect
  const m9Inspect = evaluateKnifeAnimation('m9_bayonet', 1.0, 0, 0, 0.5, 0, 0, false);
  assert.ok(Math.abs(m9Inspect.fingerSpinZ) > 4.0, 'M9 Bayonet should spin around finger during inspect');

  // Butterfly dual handles counter-flip opposite directions
  const bDraw = evaluateKnifeAnimation('butterfly', 1.0, 0, 0.7, 0, 0, 0, false);
  assert.ok(bDraw.h1RotZ > 1.5 && bDraw.h2RotZ < -0.5);

  // Light slashes alternate sweep direction
  const s0 = evaluateKnifeAnimation('bayonet', 1.0, 0, 0, 0, 0.55, 0, false);
  const s1 = evaluateKnifeAnimation('bayonet', 1.0, 0, 0, 0, 0.55, 1, false);
  assert.ok(s0.handRot.y * s1.handRot.y < 0, 'Consecutive slashes should alternate backhand/forehand');
});

test('Grenade pin pull, Molotov flame flare, figure-8 walk bob, and damped spring work smoothly', () => {
  const heWindup = evaluateGrenadeAnimation('hegrenade', 1.0, 0, 0, 0, 'windup', 0.85, false);
  assert.ok(heWindup.pinOffset.x < -0.05, 'HE pin ring should physically pull out during wind-up');
  assert.ok(heWindup.spoonRotZ > 0.1, 'Safety spoon should lift once pin clears');
  assert.ok(heWindup.leftHandPos.x < 0, 'Left hand should sweep away after pulling pin');

  const moloIdle = evaluateGrenadeAnimation('molotov', 1.0, 0, 0, 0, 'idle', 0, false);
  const moloWind = evaluateGrenadeAnimation('molotov', 1.0, 0, 0, 0, 'windup', 0.9, false);
  assert.ok(moloWind.flameScale > moloIdle.flameScale, 'Molotov flame should flare during throw wind-up');

  const bobRest = evaluateWalkBob(1.0, 0, true, false, 0);
  const bobRunGun = evaluateWalkBob(1.0, 1, true, false, 0);
  const bobRunKnife = evaluateWalkBob(1.0, 1, true, true, 0);
  const bobAds = evaluateWalkBob(1.0, 1, true, false, 1);
  assert.equal(bobRest.camBobX, 0);
  assert.ok(Math.abs(bobRunKnife.camBobY) > Math.abs(bobRunGun.camBobY), 'Knife run should feel punchier');
  assert.ok(Math.abs(bobAds.vmBobX) < Math.abs(bobRunGun.vmBobX), 'ADS should dampen walk bob');

  let sp = { value: -0.25, velocity: -2.0 };
  for (let i = 0; i < 60; i++) {
    sp = stepDampedSpring(sp.value, sp.velocity, 0, 140, 16, 1 / 60);
  }
  assert.ok(Math.abs(sp.value) < 0.01 && Number.isFinite(sp.value));
});

test('evaluateBombRoundWinner handles 5v5 elimination pre-plant, post-plant, and duplicate end guards', () => {
  assert.equal(evaluateBombRoundWinner(3, 0, 'carried', 0), 'CT');
  assert.equal(evaluateBombRoundWinner(3, 0, 'dropped', 0), 'CT');
  assert.equal(evaluateBombRoundWinner(3, 0, 'planted', 0), 'defuse_needed');
  assert.equal(evaluateBombRoundWinner(0, 2, 'carried', 0), 'T');
  assert.equal(evaluateBombRoundWinner(0, 2, 'planted', 0), 'T');
  assert.equal(evaluateBombRoundWinner(0, 0, 'dropped', 0), 'CT');
  assert.equal(evaluateBombRoundWinner(0, 0, 'planted', 0), 'T');
  assert.equal(evaluateBombRoundWinner(2, 2, 'carried', 0), null);
  assert.equal(evaluateBombRoundWinner(3, 0, 'carried', 2.5), null);
});

test('evaluateBombRoundWinner handles 5v5 elimination pre-plant, post-plant, and duplicate end guards', () => {
  assert.equal(evaluateBombRoundWinner(3, 0, 'carried', 0), 'CT');
  assert.equal(evaluateBombRoundWinner(3, 0, 'dropped', 0), 'CT');
  assert.equal(evaluateBombRoundWinner(3, 0, 'planted', 0), 'defuse_needed');
  assert.equal(evaluateBombRoundWinner(0, 2, 'carried', 0), 'T');
  assert.equal(evaluateBombRoundWinner(0, 2, 'planted', 0), 'T');
  assert.equal(evaluateBombRoundWinner(0, 0, 'dropped', 0), 'CT');
  assert.equal(evaluateBombRoundWinner(0, 0, 'planted', 0), 'T');
  assert.equal(evaluateBombRoundWinner(2, 2, 'carried', 0), null);
  assert.equal(evaluateBombRoundWinner(3, 0, 'carried', 2.5), null);
});



