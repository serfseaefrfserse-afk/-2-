export type Team = 'CT' | 'T';

export type WeaponCategory =
  | 'equipment'
  | 'pistols'
  | 'midtier'
  | 'rifles'
  | 'grenades'
  | 'knife'
  | 'drone';

export type WeaponId =
  | 'usp_s'
  | 'glock_18'
  | 'deagle'
  | 'p250'
  | 'five_seven'
  | 'mp9'
  | 'mac_10'
  | 'p90'
  | 'nova'
  | 'ak47'
  | 'm4a4'
  | 'm4a1_s'
  | 'famas'
  | 'ssg08'
  | 'awp'
  | 'knife'
  | 'hegrenade'
  | 'flashbang'
  | 'smokegrenade'
  | 'molotov'
  | 'drone_remote';

export type KnifeModelId =
  | 'bayonet'
  | 'karambit'
  | 'butterfly'
  | 'm9_bayonet'
  | 'skeleton'
  | 'talon'
  | 'stiletto'
  | 'flip'
  | 'gut'
  | 'kukri'
  | 'ursus';

export type SkinRarity = 'milspec' | 'restricted' | 'classified' | 'covert' | 'gold';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: WeaponCategory;
  price: number; // Original CS2 price for flavor (free in store right now)
  damage: number;
  headshotMult: number;
  armorPen: number;
  fireRate: number; // rounds per second
  magSize: number;
  reserveAmmo: number;
  reloadTime: number; // seconds
  baseSpread: number; // radians
  moveSpread: number; // extra radians when running
  jumpSpread: number; // extra radians when airborne
  recoilPerShot: number; // vertical kick per shot
  recoilMax: number;
  recoilRecover: number;
  automatic: boolean;
  pellets?: number;
  hasScope?: boolean;
  suppressed?: boolean;
  moveSpeedMult: number;
  slot: 1 | 2 | 3 | 4 | 5;
  range: number;
  desc: string;
  color: string;
  accent: string;
}

export interface SkinDef {
  id: string;
  name: string;
  weaponId: WeaponId;
  knifeModel?: KnifeModelId;
  rarity: SkinRarity;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  metalness: number;
  roughness: number;
  pattern: 'solid' | 'gradient' | 'stripe' | 'tiger' | 'doppler' | 'fade' | 'crimson' | 'asimov';
}

export interface CaseDef {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
  items: SkinDef[];
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type MapId = 'mirage' | 'canyon' | 'citadel' | 'bastion';
export type GameMode = 'dm' | '1v1' | 'gungame' | 'sniper' | 'knife' | 'bomb';

export interface MapBox {
  id: string;
  x: number; // center x
  y: number; // bottom y
  z: number; // center z
  w: number; // width X
  h: number; // height Y
  d: number; // depth Z
  rotY?: number; // optional Y rotation in radians for angled/non-rectangular walls & cover
  kind: 'wall' | 'floor' | 'crate' | 'pillar' | 'ramp' | 'arch_top' | 'barrier' | 'site_marker';
  texture?: 'sandstone' | 'concrete' | 'wood' | 'plaster' | 'metal' | 'siteA' | 'siteB' | 'trim';
  walkable?: boolean;
  blocksBullets?: boolean;
}

/** Continuous smooth inclined ramp (спуск/подъём) — player walks smoothly without stair hops! */
export interface MapRamp {
  id: string;
  x: number; // center x
  z: number; // center z
  w: number; // width X (before rotY)
  d: number; // length Z (before rotY) — climbs from yLow at -d/2 to yHigh at +d/2
  yLow: number;
  yHigh: number;
  rotY: number; // direction of ascent in radians (0 = climbs toward +Z, Math.PI/2 = +X, etc.)
  thickness?: number;
  texture?: MapBox['texture'];
}

export interface RoomSummary {
  id: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  players: number;
  maxPlayers: number;
  scoreCT: number;
  scoreT: number;
}

export interface ActorState {
  id: string;
  name: string;
  team: Team;
  isBot: boolean;
  isLocal: boolean;
  archetype?: 'pusher' | 'sniper' | 'flanker';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  armor: number;
  hasHelmet: boolean;
  alive: boolean;
  crouching: boolean;
  weaponId: WeaponId;
  knifeModel: KnifeModelId;
  kills: number;
  deaths: number;
  invulnerable?: boolean;
  inDroneMode?: boolean;
  hitFlashTimer?: number;
  flinchTimer?: number;
  muzzleFlashTimer?: number;
  deathTimer?: number;
  netX?: number;
  netY?: number;
  netZ?: number;
  netYaw?: number;
  netPitch?: number;
}

export type HitZone = 'head' | 'chest' | 'stomach' | 'legs';

export interface DamagePopup {
  id: number;
  text: string;
  screenX: number;
  screenY: number;
  color: string;
  alpha: number;
  headshot: boolean;
}

export type GrenadeType = 'hegrenade' | 'flashbang' | 'smokegrenade' | 'molotov';

export interface ActiveGrenade {
  id: string;
  ownerId: string;
  ownerTeam: Team;
  type: GrenadeType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number; // seconds left
  maxFuse: number;
  bounces: number;
  detonated: boolean;
  effectTimer: number; // for smoke / fire duration
  trajectory: Vec3[];
}

export interface ActiveDrone {
  id: string;
  ownerId: string;
  ownerTeam: Team;
  targetId: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  isControlled: boolean; // player transformed into drone
  alive: boolean;
  life: number;
}

export interface CheatSettings {
  unlocked: boolean;
  menuOpen: boolean;
  whEnabled: boolean;
  whBoxes: boolean;
  whBoxStyle: 'full' | 'corners' | 'filled';
  whHeadDot: boolean;
  whHealthBar: boolean;
  whArmorBar: boolean;
  whNames: boolean;
  whWeapon: boolean;
  whSnaplines: boolean;
  whTeamCheck: boolean;
  whColor: string;
  aimbotEnabled: boolean;
  aimbotMode: 'lock' | 'silent';
  aimbotPriority: 'fov' | 'distance' | 'hp';
  aimbotFov: number; // screen px radius (40 - 600 px; >= 550 = 360° Rage)
  aimbotSmooth: number; // 1 (instant) to 10 (smooth)
  aimbotBone: 'head' | 'neck' | 'chest';
  aimbotShowFov: boolean;
  aimbotWallCheck: boolean;
  aimbotAutoFire: boolean;
  grenadeWhEnabled: boolean;
  grenadeWhTrajectory: boolean;
  grenadeWhTimer: boolean;
  grenadeWhRadius: boolean;
  grenadeWhColor: string;
  noRecoil: boolean;
  rapidFire: boolean;
  speedBoost: boolean;
  instantReload: boolean;
  autoBhop: boolean;
  lowGravity: boolean;
  infiniteAmmo: boolean;
  antiFlash: boolean;
  thirdPerson: boolean;
  spinbot: boolean;
  rainbowCrosshair: boolean;
  rainbowEsp: boolean;
  fovValue: number;
  droneModeActive: boolean;
}

export interface ProjectedEnemy {
  id: string;
  name: string;
  team: Team;
  hp: number;
  maxHp: number;
  armor: number;
  weaponName: string;
  distance: number;
  screenX: number;
  screenY: number;
  headX: number;
  headY: number;
  boxW: number;
  boxH: number;
  visible: boolean;
  isLocked: boolean;
  isAimTarget?: boolean;
  invulnerable: boolean;
}

export interface ProjectedGrenade {
  id: string;
  type: GrenadeType;
  screenX: number;
  screenY: number;
  distance: number;
  fuse: number;
  detonated: boolean;
  effectTimer: number;
  trajectoryScreen: Array<{ x: number; y: number }>;
  radiusScreen: number;
}

export interface KillFeedEntry {
  id: string;
  killer: string;
  killerTeam: Team;
  victim: string;
  victimTeam: Team;
  weapon: string;
  headshot: boolean;
  viaDrone?: boolean;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  team: Team | 'SYS';
  text: string;
  isBot?: boolean;
  timestamp: number;
}

export interface DroppedWeapon {
  id: string;
  weaponId: WeaponId;
  mag: number;
  reserve: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
}

export interface BombState {
  status: 'carried' | 'dropped' | 'planted' | 'exploded' | 'defused';
  carrierId: string | null;
  x: number;
  y: number;
  z: number;
  site: 'A' | 'B' | null;
  timer: number;
  maxTimer: number;
  plantProgress: number;
  defuseProgress: number;
  isDefusing: boolean;
}

export interface RankInfo {
  id: string;
  name: string;
  shortName: string;
  minElo: number;
  tier: 'silver' | 'nova' | 'mg' | 'eagle' | 'supreme' | 'global';
  color: string;
}

export interface PlayerProgress {
  username: string;
  elo: number;
  totalKills: number;
  totalHeadshots: number;
  totalWins: number;
  unlockedSkins: string[];
  equippedSkins: Partial<Record<WeaponId, string>>;
  equippedKnife: KnifeModelId;
  casesOpened: number;
}

export interface HudSnapshot {
  phase: 'title' | 'playing' | 'paused' | 'round_end' | 'gameover';
  team: Team;
  hp: number;
  maxHp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  money: number;
  ammo: number;
  reserveAmmo: number;
  reloading: boolean;
  scoped: boolean;
  weaponId: WeaponId;
  knifeModel: KnifeModelId;
  inventory: {
    primary: WeaponId | null;
    secondary: WeaponId;
    grenades: GrenadeType[];
    grenadeCounts: Record<GrenadeType, number>;
  };
  nearbyWeaponPickup: { id: string; weaponId: WeaponId; name: string } | null;
  bombState: BombState | null;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  lossStreak: number;
  economyEnabled: boolean;
  canBuy: boolean;
  scoreCT: number;
  scoreT: number;
  roundNumber: number;
  roundTimeLeft: number;
  freezeTimeLeft: number;
  maxRounds: number;
  crosshairSpread: number;
  hitMarkerTimer: number;
  hitMarkerHeadshot: boolean;
  hitMarkerKill: boolean;
  killFlashTimer: number;
  damagePopups: DamagePopup[];
  flashBlindAmount: number;
  damageVignette: number;
  speed: number;
  droneModeActive: boolean;
  droneAltitude: number;
  droneSpeed: number;
  droneRemoteActive: boolean;
  lockedTargetName: string | null;
  lockedTargetDistance: number;
  lockedTargetScreen: { x: number; y: number } | null;
  bodyInvulnerable: boolean;
  killFeed: KillFeedEntry[];
  players: Array<{
    id: string;
    name: string;
    team: Team;
    x: number;
    z: number;
    yaw: number;
    alive: boolean;
    isLocal: boolean;
    kills: number;
    deaths: number;
    hp: number;
  }>;
  projectedEnemies: ProjectedEnemy[];
  projectedGrenades: ProjectedGrenade[];
  winnerTeam: Team | null;
  roundBanner: string | null;
  multiplayerConnected: boolean;
  onlineCount: number;
  roomId: string;
  roomName?: string;
  mapId: MapId;
  gameMode: GameMode;
  gunGameStep?: number;
  gunGameTotal?: number;
  fps: number;
  muted: boolean;
  pointerLocked: boolean;
  lastEloDelta: number;
}

export interface NetPlayerUpdate {
  id: string;
  name: string;
  team: Team;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  alive: boolean;
  crouching: boolean;
  weaponId: WeaponId;
  knifeModel: KnifeModelId;
  kills: number;
  deaths: number;
  invulnerable?: boolean;
  inDroneMode?: boolean;
}

export type ServerMessage =
  | { type: 'welcome'; playerId: string; roomId: string; roomName?: string; mode: GameMode; mapId: MapId; assignedTeam: Team; players: NetPlayerUpdate[]; scoreCT: number; scoreT: number; roundNumber: number }
  | { type: 'player:joined'; player: NetPlayerUpdate }
  | { type: 'player:left'; playerId: string }
  | { type: 'player:updated'; player: NetPlayerUpdate }
  | { type: 'weapon:fired'; shooterId: string; origin: Vec3; dir: Vec3; weaponId: WeaponId; hitPlayerId?: string; hitPoint: Vec3; headshot?: boolean; damage?: number }
  | { type: 'grenade:thrown'; grenade: ActiveGrenade }
  | { type: 'drone:launched'; drone: ActiveDrone }
  | { type: 'drone:exploded'; x: number; y: number; z: number; ownerId: string }
  | { type: 'player:damaged'; victimId: string; attackerId: string; damage: number; hp: number; armor: number; headshot: boolean; weaponId: WeaponId; viaDrone?: boolean }
  | { type: 'player:killed'; victimId: string; attackerId: string; headshot: boolean; weaponId: WeaponId; viaDrone?: boolean; scoreCT: number; scoreT: number }
  | { type: 'player:respawn'; playerId: string; x: number; y: number; z: number; hp: number }
  | { type: 'round:reset'; roundNumber: number; scoreCT: number; scoreT: number; winnerTeam: Team | null }
  | { type: 'chat'; id: string; sender: string; team: Team; text: string; timestamp: number };

export type ClientMessage =
  | { type: 'join'; roomId: string; roomName?: string; mode?: GameMode; mapId?: MapId; maxPlayers?: number; name: string; team: Team; weaponId: WeaponId; knifeModel: KnifeModelId }
  | { type: 'state'; x: number; y: number; z: number; yaw: number; pitch: number; crouching: boolean; weaponId: WeaponId; knifeModel: KnifeModelId; invulnerable: boolean; inDroneMode: boolean }
  | { type: 'fire'; origin: Vec3; dir: Vec3; weaponId: WeaponId; hitPlayerId?: string; hitPoint: Vec3; headshot?: boolean; damage?: number }
  | { type: 'grenade'; grenade: ActiveGrenade }
  | { type: 'drone:launch'; drone: ActiveDrone }
  | { type: 'drone:explode'; x: number; y: number; z: number; radius: number; maxDamage: number }
  | { type: 'hit'; victimId: string; damage: number; headshot: boolean; weaponId: WeaponId; viaDrone?: boolean }
  | { type: 'chat'; text: string }
  | { type: 'respawn_request' };
