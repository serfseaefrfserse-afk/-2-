import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  evaluateGrenadeAnimation,
  evaluateKnifeAnimation,
  evaluateWalkBob,
  stepDampedSpring,
} from './animations';
import { buildRampMesh, buildRealisticPropMesh, buildThemedMapDecor, buildThemedSkyDome } from './arenaWorlds';
import { soundEngine } from './audio';
import { getDetailTextures } from './detailTextures';
import {
  BOMB_DEFUSE_TIME_KIT,
  BOMB_DEFUSE_TIME_NO_KIT,
  BOMB_FREEZE_TIME,
  BOMB_MAX_ROUNDS,
  BOMB_PLANT_TIME,
  BOMB_ROUND_START_MONEY,
  BOMB_TIMER_SECONDS,
  BotCalloutKind,
  chooseBotBuy,
  classifyMapZone,
  evaluateBombRoundWinner,
  getBombSites,
  getBuyPrice,
  getGrenadeMaxCarry,
  getKillReward,
  getLossBonus,
  getRoundWinReward,
  MAX_MONEY,
  pickBotCallout,
} from './economy';
import { buildHighPolyMirageArena } from './highPolyArena';
import {
  EYE_CROUCH_HEIGHT,
  EYE_HEIGHT,
  PLAYER_HEIGHT,
} from './mapData';
import { getMapById, GUNGAME_LADDER, MapDefinition, MAPS } from './maps';
import {
  buildC4BombModel,
  buildDroneModel,
  buildDroppedWeaponMesh,
  buildGrenadeMesh,
  buildOperatorModel,
  buildViewModel,
  DroneMeshRig,
  OperatorRig,
  ViewModelRig,
} from './models';
import {
  anglesToward,
  BASE_MOVE_SPEED,
  calculateWeaponSpread,
  checkDroneWallCollision,
  checkMeleeConeHit,
  computeBulletDamage,
  computeExplosionDamage,
  CROUCH_SPEED_MULT,
  getRampSurfaceY,
  hasLineOfSight,
  JUMP_VELOCITY,
  movePlayerWithCollisions,
  normalizeAngle,
  predictGrenadeTrajectory,
  raycastWorld,
  rayIntersectOperatorHitboxes,
  stepGrenadePhysics,
  WALK_SPEED_MULT,
} from './physics';
import { GameSettings, loadSettings } from './settings';
import { createMapMaterials, MapMaterialSet } from './textures';
import {
  ActiveDrone,
  ActiveGrenade,
  ActorState,
  BombState,
  ChatMessage,
  CheatSettings,
  ClientMessage,
  DamagePopup,
  DroppedWeapon,
  GameMode,
  GrenadeType,
  HitZone,
  HudSnapshot,
  KillFeedEntry,
  KnifeModelId,
  MapBox,
  MapId,
  PlayerProgress,
  ProjectedEnemy,
  ProjectedGrenade,
  ServerMessage,
  Team,
  Vec3,
  WeaponId,
} from './types';
import { getSkinById, WEAPONS } from './weapons';

// Scratch objects to avoid GC inside animation loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scaleRate: number;
}

interface Tracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface BotAI {
  waypointIdx: number;
  fireCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  grenadeCooldown: number;
  retargetTimer: number;
  targetActorId: string | null;
  targetIsLocal: boolean;
  stuckTimer: number;
  detourYaw: number;
  detourTimer: number;
}

interface PooledLight {
  light: THREE.PointLight;
  owner: string | null;
  life: number;
  maxLife: number;
  peakIntensity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onKillReward: (eloDelta: number, headshot: boolean) => void;
  onRoundWin: (won: boolean, eloDelta: number) => void;
  onCheatDroneToggle: (active: boolean) => void;
}

export class TacticalEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private viewModelGroup: THREE.Group;
  private mapMats: MapMaterialSet;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsedTime = 0;
  private hudEmitTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fps = 60;

  // Settings, maps & world container
  private settings: GameSettings = loadSettings();
  private currentMap: MapDefinition = MAPS.mirage;
  private currentSolidBoxes: MapBox[] = MAPS.mirage.boxes.filter((b) => b.kind !== 'site_marker');
  private currentBulletBoxes: MapBox[] = MAPS.mirage.boxes.filter((b) => b.blocksBullets !== false);
  private worldGroup = new THREE.Group();
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  // Game state
  private phase: HudSnapshot['phase'] = 'title';
  private localTeam: Team = 'CT';
  private localId = 'local';
  private localName = 'Player';
  private roomId = 'mirage_1';
  private roomName = 'Главная арена Mirage';
  private gameMode: GameMode = 'dm';
  private gunGameStep = 0;
  private botsEnabled = true;
  private player = {
    x: 0,
    y: 0,
    z: -31,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI,
    pitch: 0,
    hp: 100,
    maxHp: 100,
    armor: 100,
    hasHelmet: true,
    hasDefuseKit: true,
    alive: true,
    grounded: true,
    crouching: false,
    money: 16000,
    kills: 0,
    deaths: 0,
    respawnTimer: 0,
  };

  private inventory = {
    primary: 'ak47' as WeaponId | null,
    secondary: 'deagle' as WeaponId,
    grenades: ['hegrenade', 'flashbang', 'smokegrenade', 'molotov'] as GrenadeType[],
    grenadeCounts: {
      hegrenade: 1,
      flashbang: 1,
      smokegrenade: 1,
      molotov: 1,
    } as Record<GrenadeType, number>,
  };
  private weaponId: WeaponId = 'ak47';
  private prevWeaponId: WeaponId = 'deagle';
  private knifeModel: KnifeModelId = 'karambit';
  private equippedSkins: Partial<Record<WeaponId, string>> = {};
  private ammoMap: Partial<Record<WeaponId, { mag: number; reserve: number }>> = {};

  private viewRig: ViewModelRig | null = null;
  private viewRigCache = new Map<string, ViewModelRig>();
  private recoilAmount = 0;
  private fireTimer = 0;
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private equipAnim = 0;
  private inspectAnim = 0;
  private slashAnim = 0;
  private slashCombo = 0;
  private heavyStab = false;
  private grenadeThrowState: 'idle' | 'windup' | 'followthrough' = 'idle';
  private grenadeThrowTimer = 0;
  private grenadeThrowDuration = 0.28;
  private grenadeThrowSpeed = 20.5;
  private grenadeThrowType: GrenadeType | null = null;
  private grenadeUnderhand = false;
  private knifeBaseRot = new THREE.Euler();
  private knifeBasePos = new THREE.Vector3();
  private handBasePos = new THREE.Vector3();
  private grenadeBasePos = new THREE.Vector3();
  private grenadeBaseRot = new THREE.Euler();
  private grenadeRHandBasePos = new THREE.Vector3();
  private grenadeLHandBasePos = new THREE.Vector3();
  private grenadePinBasePos = new THREE.Vector3();
  private magBaseY = 0;
  private swayX = 0;
  private swayY = 0;
  private swayTargetX = 0;
  private swayTargetY = 0;
  private strafeTilt = 0;
  private aimTargetId: string | null = null;
  private walkBobPhase = 0;
  private walkCamRoll = 0;
  private lastFootstepIdx = 0;
  private wasGrounded = true;
  private landDip = 0;
  private landDipVel = 0;
  private airLagY = 0;
  private crouchBlend = 0;
  private actorWalkPhases = new Map<string, number>();
  private actorCrouchBlends = new Map<string, number>();
  private scoped = false;
  private adsBlend = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private hitMarkerKill = false;
  private killFlashTimer = 0;
  private damagePopups: Array<{ id: number; worldPos: Vec3; text: string; color: string; life: number; maxLife: number; headshot: boolean }> = [];
  private popupIdSeq = 1;
  private flashBlindAmount = 0;
  private flashHoldTimer = 0;
  private damageVignette = 0;
  private lastEloDelta = 0;
  private roundBanner: string | null = null;
  private roundBannerTimer = 0;

  private scoreCT = 0;
  private scoreT = 0;
  private roundNumber = 1;
  private roundTimeLeft = 115;
  private readonly maxRounds = 12;
  private winnerTeam: Team | null = null;

  // Entities
  private actors = new Map<string, ActorState>();
  private actorRigs = new Map<string, OperatorRig>();
  private botBrains = new Map<string, BotAI>();
  private localBodyRig: OperatorRig | null = null;

  private grenades: ActiveGrenade[] = [];
  private grenadeMeshes = new Map<string, THREE.Group>();
  private smokeGroups = new Map<string, THREE.Group>();
  private fireGroups = new Map<string, THREE.Group>();

  private drones: ActiveDrone[] = [];
  private droneRigs = new Map<string, DroneMeshRig>();
  private controlledDrone: ActiveDrone | null = null;
  private droneSavedYaw = 0;
  private droneSavedPitch = 0;
  private lockedTargetId: string | null = null;
  private lockBeepTimer = 0;

  private particles: Particle[] = [];
  private tracers: Tracer[] = [];
  private shells: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; ry: number; life: number }> = [];
  private decals: THREE.Mesh[] = [];
  private shockwaves: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; expandRate: number }> = [];
  private slashTrails: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private lightPool: PooledLight[] = [];
  private dustMotes: THREE.Points | null = null;
  private killFeed: KillFeedEntry[] = [];
  private smokeCenters: Array<{ x: number; y: number; z: number; radius: number }> = [];

  // Dropped weapons on floor, C4 bomb defusal state, CS2 economy, and tactical chat
  private droppedWeapons: DroppedWeapon[] = [];
  private droppedMeshes = new Map<string, THREE.Group>();
  private dropIdSeq = 1;
  private nearbyWeaponPickup: { id: string; weaponId: WeaponId; name: string } | null = null;
  private bombState: BombState | null = null;
  private bombMesh: THREE.Group | null = null;
  private bombLed: THREE.Mesh | null = null;
  private bombRing: THREE.Mesh | null = null;
  private bombBeepTimer = 0;
  private bombTargetSite: 'A' | 'B' = 'A';
  private lossStreakCT = 0;
  private lossStreakT = 0;
  private plantBonusGiven = false;
  private postPlantElimNotified = false;
  private roundEndTimer = 0;
  private freezeTimeLeft = 0;
  private buyTimeLeft = 45;
  private botMoney = new Map<string, number>();
  private botGrenades = new Map<string, GrenadeType[]>();
  private botHasKit = new Map<string, boolean>();
  private botBuyDelay = new Map<string, number>();
  private botSavedGear = new Map<
    string,
    { weaponId: WeaponId; armor: number; hasHelmet: boolean; hasKit: boolean; grenades: GrenadeType[] }
  >();
  private chatMessages: ChatMessage[] = [];
  private chatOpen = false;
  private chatIdSeq = 1;
  private botCalloutCooldown = new Map<string, number>();

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private pointerLocked = false;
  private isDraggingFallback = false;
  private modalOpen = false;
  private cheat: CheatSettings = {
    unlocked: false,
    menuOpen: false,
    whEnabled: false,
    whBoxes: true,
    whBoxStyle: 'corners',
    whHeadDot: true,
    whHealthBar: true,
    whArmorBar: true,
    whNames: true,
    whWeapon: true,
    whSnaplines: false,
    whTeamCheck: true,
    whColor: '#38bdf8',
    aimbotEnabled: false,
    aimbotMode: 'lock',
    aimbotPriority: 'fov',
    aimbotFov: 220,
    aimbotSmooth: 1,
    aimbotBone: 'head',
    aimbotShowFov: true,
    aimbotWallCheck: true,
    aimbotAutoFire: false,
    grenadeWhEnabled: false,
    grenadeWhTrajectory: true,
    grenadeWhTimer: true,
    grenadeWhRadius: true,
    grenadeWhColor: '#f59e0b',
    noRecoil: false,
    rapidFire: false,
    speedBoost: false,
    instantReload: false,
    autoBhop: false,
    lowGravity: false,
    infiniteAmmo: false,
    antiFlash: false,
    thirdPerson: false,
    spinbot: false,
    rainbowCrosshair: false,
    rainbowEsp: false,
    fovValue: 76,
    droneModeActive: false,
  };

  // Multiplayer WebSocket
  private ws: WebSocket | null = null;
  private wsConnected = false;
  private netSyncTimer = 0;
  private reconnectTimer = 0;

  // Shared particle, decal, tracer, shockwave & brass casing assets (zero per-shot allocations)
  private particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.036, 6);
  private shellMat = new THREE.MeshStandardMaterial({ color: 0xd9a84c, metalness: 0.9, roughness: 0.25 });
  private bulletHoleGeo = new THREE.PlaneGeometry(0.24, 0.24);
  private bulletHoleMat: THREE.MeshBasicMaterial | null = null;
  private scorchGeo = new THREE.PlaneGeometry(1, 1);
  private scorchMat: THREE.MeshBasicMaterial | null = null;
  private shockwaveGeo = new THREE.RingGeometry(0.35, 0.72, 24);
  private slashTrailGeo = new THREE.PlaneGeometry(1, 1);
  private sparkMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private shellPool: THREE.Mesh[] = [];
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, progress: PlayerProgress, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.localName = progress.username || 'Player';
    this.knifeModel = progress.equippedKnife || 'karambit';
    this.equippedSkins = { ...progress.equippedSkins };

    // Detect software WebGL strictly from renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Static arena shadow map is rendered ONCE per map load (eliminates ~466,752 shadow tris/frame!)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xc9a06c);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xe5c79e, 0.0052);
    this.scene.add(this.worldGroup);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, w / h, 0.06, 260);
    this.scene.add(this.camera);

    // Half-resolution UnrealBloomPass: 4× less GPU bandwidth on iGPUs with virtually identical soft glow!
    // Kept strictly on hardware WebGL so software GL (SwiftShader) stays fast & responsive.
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.getTargetPixelRatio());
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
        0.22,
        0.42,
        0.92,
      );
      this.bloomPass.enabled = this.settings.enableBloom;
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // First-person viewmodel group attached to camera + subtle specular key light so knives/skins gleam crisply!
    this.viewModelGroup = new THREE.Group();
    this.camera.add(this.viewModelGroup);
    const vmKey = new THREE.PointLight(0xfff8ee, 1.9, 3.8, 1.2);
    vmKey.position.set(0.55, 0.55, 0.15);
    this.camera.add(vmKey);
    const vmRim = new THREE.PointLight(0x88bfff, 0.85, 3.2, 1.2);
    vmRim.position.set(-0.5, 0.15, -0.35);
    this.camera.add(vmRim);

    // Rich procedural daylight sky + cool silver-blue horizon + subtle desert ground bounce PMREM reflections
    // Gives metallic knife blades, gun slides, goggles, Molotov glass & brass finials crisp CS2 steel reflections!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const skyDomeEnv = new THREE.Mesh(
      new THREE.SphereGeometry(24, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0x8cbdf2, side: THREE.BackSide }),
    );
    envScene.add(skyDomeEnv);
    const horizonBand = new THREE.Mesh(
      new THREE.CylinderGeometry(23, 23, 11, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xdbe6f2, side: THREE.BackSide }),
    );
    horizonBand.position.y = 0.2;
    envScene.add(horizonBand);
    const sandFloorEnv = new THREE.Mesh(
      new THREE.CircleGeometry(24, 32),
      new THREE.MeshBasicMaterial({ color: 0x8d857b, side: THREE.DoubleSide }),
    );
    sandFloorEnv.rotation.x = -Math.PI / 2;
    sandFloorEnv.position.y = -6.0;
    envScene.add(sandFloorEnv);
    const sunDiscEnv = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    sunDiscEnv.position.set(14, 14, 12);
    envScene.add(sunDiscEnv);
    const bouncePanel = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 10),
      new THREE.MeshBasicMaterial({ color: 0xc2dfff, side: THREE.DoubleSide }),
    );
    bouncePanel.position.set(-14, 6, 10);
    bouncePanel.lookAt(0, 0, 0);
    envScene.add(bouncePanel);
    const darkContrastStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 4.2),
      new THREE.MeshBasicMaterial({ color: 0x263242, side: THREE.DoubleSide }),
    );
    darkContrastStrip.position.set(0, -1.5, -18);
    darkContrastStrip.lookAt(0, 0, 0);
    envScene.add(darkContrastStrip);
    this.scene.environment = pmrem.fromScene(envScene, 0.03).texture;
    this.scene.environmentIntensity = 0.96;
    envScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    pmrem.dispose();

    // Rich CS2 golden-hour Mirage lighting (dynamically re-tuned per map)
    this.hemiLight = new THREE.HemisphereLight(0x5ca4f2, 0x9c6e3b, 0.85);
    this.hemiLight.position.set(0, 55, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1aa, 3.75);
    this.sunLight.position.set(38, 28, 20);
    if (!this.isSoftwareGl) {
      const smSize = this.settings.graphicsQuality === 'ultra' ? 2048 : 1024;
      this.sunLight.castShadow = this.settings.enableShadows;
      this.sunLight.shadow.mapSize.width = smSize;
      this.sunLight.shadow.mapSize.height = smSize;
      this.sunLight.shadow.camera.near = 6;
      this.sunLight.shadow.camera.far = 132;
      this.sunLight.shadow.camera.left = -40;
      this.sunLight.shadow.camera.right = 40;
      this.sunLight.shadow.camera.top = 40;
      this.sunLight.shadow.camera.bottom = -40;
      this.sunLight.shadow.bias = -0.00035;
      this.sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x5aa2ff, 1.35);
    this.rimLight.position.set(-28, 22, -28);
    this.scene.add(this.rimLight);

    // Pre-allocated fixed pool of 3 PointLights (always visible=true with intensity=0 when idle)
    // so NUM_POINT_LIGHTS never changes at runtime -> ZERO shader-recompilation freezes during combat!
    for (let i = 0; i < 3; i++) {
      const light = new THREE.PointLight(0xff8c1a, 0, 18, 1.8);
      light.position.set(0, -100, 0);
      this.scene.add(light);
      this.lightPool.push({ light, owner: null, life: 0, maxLife: 1, peakIntensity: 0 });
    }

    soundEngine.setMasterVolume(this.settings.masterVolume);

    // Parse URL room, mode & map parameters so friends joining via invite links land in the exact same arena
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    const urlMode = params.get('mode');
    const urlMap = params.get('map');
    if (urlRoom && urlRoom.trim().length > 0) {
      this.roomId = urlRoom.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'mirage_1';
      this.roomName = `Комната ${this.roomId}`;
    }
    if (urlMode === '1v1' || urlMode === 'gungame' || urlMode === 'sniper' || urlMode === 'knife' || urlMode === 'dm' || urlMode === 'bomb') {
      this.gameMode = urlMode;
      this.botsEnabled = urlMode !== '1v1';
    }
    if (urlMap === 'mirage' || urlMap === 'canyon' || urlMap === 'citadel' || urlMap === 'bastion') {
      this.currentMap = getMapById(urlMap);
      this.currentSolidBoxes = this.currentMap.boxes.filter((b) => b.kind !== 'site_marker');
      this.currentBulletBoxes = this.currentMap.boxes.filter((b) => b.blocksBullets !== false);
    }

    this.mapMats = createMapMaterials(this.renderer);
    this.applyLightingForMap(this.currentMap);
    this.buildArena();
    this.resetAmmo();
    this.applyModeLoadout();

    // Local body proxy (only visible while transformed into FPV drone!)
    this.localBodyRig = buildOperatorModel(this.localTeam, this.mapMats.contactShadow);
    this.localBodyRig.root.visible = false;
    this.scene.add(this.localBodyRig.root);

    if (this.botsEnabled) {
      this.seedInitialBots();
    }
    this.resize(w, h);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (params.get('autostart') === '1') {
      this.startMatch('CT', true);
    }

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        if (cr.width > 0 && cr.height > 0) this.resize(cr.width, cr.height);
      }
    });
    this.resizeObserver.observe(container);

    this.bindEvents();
    this.connectWebSocket();

    this.lastTime = performance.now();
    this.scheduleNextFrame();
    this.emitHud(true);
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const base = Math.min(window.devicePixelRatio || 1, 2);
    return Math.max(0.5, base * this.settings.resolutionScale);
  }

  private applyLightingForMap(map: MapDefinition) {
    this.scene.background = new THREE.Color(map.fogColor);
    this.scene.fog = new THREE.FogExp2(map.fogColor, map.fogDensity);
    this.hemiLight.color.setHex(map.hemiSky);
    this.hemiLight.groundColor.setHex(map.hemiGround);
    this.hemiLight.intensity = map.hemiIntensity;
    this.sunLight.color.setHex(map.sunColor);
    this.sunLight.intensity = map.sunIntensity;
    this.sunLight.position.set(map.sunPos[0], map.sunPos[1], map.sunPos[2]);
    this.rimLight.color.setHex(map.rimColor);
    this.rimLight.intensity = map.rimIntensity;
  }

  private clearWorldGroup() {
    this.dustMotes = null;
    const sharedMats = new Set<THREE.Material>([
      this.mapMats.sandstone,
      this.mapMats.sandstoneFloor,
      this.mapMats.plaster,
      this.mapMats.concrete,
      this.mapMats.wood,
      this.mapMats.metal,
      this.mapMats.trim,
      this.mapMats.siteA,
      this.mapMats.siteB,
      this.mapMats.contactShadow,
      this.mapMats.wallAoStrip,
      this.mapMats.tapestryBlue,
      this.mapMats.tapestryRed,
    ]);
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.worldGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !sharedMats.has(m) && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
    this.worldGroup.clear();
  }

  private getMaterialForBox(texture?: MapBox['texture'], isMainFloor = false): THREE.MeshStandardMaterial {
    if (isMainFloor && this.currentMap.id === 'mirage') return this.mapMats.sandstoneFloor;
    if (texture === 'plaster') return this.mapMats.plaster;
    if (texture === 'concrete') return this.mapMats.concrete;
    if (texture === 'wood') return this.mapMats.wood;
    if (texture === 'metal') return this.mapMats.metal;
    if (texture === 'trim') return this.mapMats.trim;
    if (texture === 'siteA') return this.mapMats.siteA;
    if (texture === 'siteB') return this.mapMats.siteB;
    return this.mapMats.sandstone;
  }

  private buildArena() {
    this.clearWorldGroup();
    const map = this.currentMap;
    this.currentSolidBoxes = map.boxes.filter((b) => b.kind !== 'site_marker');
    this.currentBulletBoxes = map.boxes.filter((b) => b.blocksBullets !== false);

    const castsShadows = !this.isSoftwareGl && this.settings.enableShadows;

    for (const box of map.boxes) {
      const mat = this.getMaterialForBox(box.texture, box.kind === 'floor' && box.id === 'floor_main');
      const mesh = buildRealisticPropMesh(box, mat, castsShadows);
      this.worldGroup.add(mesh);
    }

    // Continuous sloped ramps (exact 1:1 match with collision wedges!)
    for (const ramp of map.ramps) {
      const rMat = this.getMaterialForBox(ramp.texture);
      const rMesh = buildRampMesh(ramp, rMat, castsShadows);
      this.worldGroup.add(rMesh);
    }

    if (map.id !== 'mirage') {
      this.worldGroup.add(buildThemedMapDecor(map.id, this.isSoftwareGl));
      this.worldGroup.add(buildThemedSkyDome(map));
      return;
    }

    // High-poly non-boxy Mirage courtyard architecture & props (100,000+ triangles batched into ~15 draw calls!)
    // Includes fluted columns, voussoir archways, corrugated oil barrels, amphorae, sandbags, scalloped awnings,
    // mashrabiya lattice windows, hanging lanterns, curved palm trees, and ribbed dome minarets!
    const highPolyArena = buildHighPolyMirageArena(this.isSoftwareGl);
    highPolyArena.group.traverse((obj) => {
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
    });
    this.worldGroup.add(highPolyArena.group);

    // Perimeter stone cornice caps so courtyard walls have architectural silhouettes
    const copingMat = new THREE.MeshStandardMaterial({ color: 0xb9966e, roughness: 0.84, metalness: 0.04 });
    const copingNS = new THREE.BoxGeometry(79, 0.45, 2.6);
    const copingEW = new THREE.BoxGeometry(2.6, 0.45, 79);
    for (const z of [-38, 38]) {
      const c = new THREE.Mesh(copingNS, copingMat);
      c.position.set(0, 10.65, z);
      this.worldGroup.add(c);
    }
    for (const x of [-38, 38]) {
      const c = new THREE.Mesh(copingEW, copingMat);
      c.position.set(x, 10.65, 0);
      this.worldGroup.add(c);
    }

    // Timber corbel roof beams along the mid plaster walls & archways (aligned with h=6.6)
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x563922, roughness: 0.85, metalness: 0.05 });
    const beamGeo = new THREE.BoxGeometry(3.4, 0.28, 0.28);
    for (const wx of [-11, 11]) {
      for (const bz of [-14, -9, -4, 1, 6, 11, 16]) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(wx, 6.42, bz);
        beam.castShadow = castsShadows;
        this.worldGroup.add(beam);
      }
    }

    // Architectural wrought-iron railing posts along West Catwalk & East Apartments balconies
    const postMat = new THREE.MeshStandardMaterial({ color: 0x262c34, metalness: 0.78, roughness: 0.38 });
    const postGeo = new THREE.BoxGeometry(0.16, 0.92, 0.16);
    for (let pz = -9; pz <= 11; pz += 3.3) {
      const pW = new THREE.Mesh(postGeo, postMat);
      pW.position.set(-14.8, 3.05, pz);
      this.worldGroup.add(pW);
      const pE = new THREE.Mesh(postGeo, postMat);
      pE.position.set(14.8, 3.05, pz - 2);
      this.worldGroup.add(pE);
    }
    // Trim stone cap rails on raised CT & T balcony parapets
    const capGeo = new THREE.BoxGeometry(6.2, 0.14, 0.76);
    for (const [cx, cz] of [[-6.2, -27.2], [6.2, -27.2], [-6.2, 27.2], [6.2, 27.2]]) {
      const cap = new THREE.Mesh(capGeo, copingMat);
      cap.position.set(cx, 2.55, cz);
      this.worldGroup.add(cap);
    }

    // 1. Baked ground AO shadow strips along walls & pillar bases
    const addAoStrip = (cx: number, cz: number, length: number, width: number, rotY: number) => {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(length, width), this.mapMats.wallAoStrip);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = rotY;
      strip.position.set(cx, 0.025, cz);
      this.worldGroup.add(strip);
    };
    addAoStrip(0, -35.85, 76, 2.3, 0);
    addAoStrip(0, 35.85, 76, 2.3, Math.PI);
    addAoStrip(35.85, 0, 76, 2.3, -Math.PI / 2);
    addAoStrip(-35.85, 0, 76, 2.3, Math.PI / 2);
    addAoStrip(-9.1, -9, 13.4, 1.65, -Math.PI / 2);
    addAoStrip(-12.9, -9, 13.4, 1.65, Math.PI / 2);
    addAoStrip(-9.1, 11, 13.4, 1.65, -Math.PI / 2);
    addAoStrip(-12.9, 11, 13.4, 1.65, Math.PI / 2);
    addAoStrip(9.1, -9, 13.4, 1.65, Math.PI / 2);
    addAoStrip(12.9, -9, 13.4, 1.65, -Math.PI / 2);
    addAoStrip(9.1, 11, 13.4, 1.65, Math.PI / 2);
    addAoStrip(12.9, 11, 13.4, 1.65, -Math.PI / 2);
    addAoStrip(-26, -16.2, 11.4, 1.75, 0);
    addAoStrip(26, 16.2, 11.4, 1.75, Math.PI);
    const addBoxAo = (bx: number, bz: number, sx: number, sz: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), this.mapMats.contactShadow);
      m.rotation.x = -Math.PI / 2;
      m.position.set(bx, 0.022, bz);
      this.worldGroup.add(m);
    };
    addBoxAo(0, 0, 8.8, 8.8);
    addBoxAo(-5.4, -13.5, 4.8, 3.3);
    addBoxAo(5.4, 13.5, 4.8, 3.3);
    addBoxAo(-6.2, 4.5, 3.1, 3.1);
    addBoxAo(6.2, -4.5, 3.1, 3.1);
    addBoxAo(0, -26.4, 22.8, 2.2);
    addBoxAo(0, 26.4, 22.8, 2.2);
    addBoxAo(-16.8, -8, 2.4, 2.4);
    addBoxAo(-16.8, 10, 2.4, 2.4);
    addBoxAo(16.8, -10, 2.4, 2.4);
    addBoxAo(16.8, 8, 2.4, 2.4);
    addBoxAo(-21, -12, 2.3, 2.3);
    addBoxAo(-21, 4, 2.3, 2.3);
    addBoxAo(21, -4, 2.3, 2.3);
    addBoxAo(21, 12, 2.3, 2.3);

    // 2. Recessed 3D arched Mirage windows with wooden shutters & stone sills
    const darkRecessMat = new THREE.MeshBasicMaterial({ color: 0x16120e });
    const shutterMatBlue = new THREE.MeshStandardMaterial({ color: 0x245675, roughness: 0.78 });
    const shutterMatTerra = new THREE.MeshStandardMaterial({ color: 0x8f3e26, roughness: 0.78 });
    const sillMat = new THREE.MeshStandardMaterial({ color: 0x9b7952, roughness: 0.86 });
    const addArchedWindow = (wx: number, wy: number, wz: number, rotY: number, blue: boolean) => {
      const grp = new THREE.Group();
      grp.position.set(wx, wy, wz);
      grp.rotation.y = rotY;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.05, 0.14), sillMat);
      const recess = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.5), darkRecessMat);
      recess.position.set(0, -0.1, 0.08);
      const arch = new THREE.Mesh(new THREE.CircleGeometry(0.56, 12, 0, Math.PI), darkRecessMat);
      arch.position.set(0, 0.65, 0.082);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.28), sillMat);
      sill.position.set(0, -0.96, 0.09);
      const shMat = blue ? shutterMatBlue : shutterMatTerra;
      const shL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.58, 0.06), shMat);
      shL.position.set(-0.84, -0.08, 0.12);
      shL.rotation.y = 0.26;
      const shR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.58, 0.06), shMat);
      shR.position.set(0.84, -0.08, 0.12);
      shR.rotation.y = -0.26;
      grp.add(frame, recess, arch, sill, shL, shR);
      this.worldGroup.add(grp);
    };
    addArchedWindow(-9.88, 3.85, -9, Math.PI / 2, true);
    addArchedWindow(-9.88, 3.85, 11.5, Math.PI / 2, false);
    addArchedWindow(9.88, 3.85, -9, -Math.PI / 2, false);
    addArchedWindow(9.88, 3.85, 11.5, -Math.PI / 2, true);

    // 3. Hanging woven Moroccan tapestries on courtyard walls
    const addTapestry = (tx: number, ty: number, tz: number, rotY: number, isBlue: boolean) => {
      const grp = new THREE.Group();
      grp.position.set(tx, ty, tz);
      grp.rotation.y = rotY;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), beamMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.y = 1.68;
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 3.2),
        isBlue ? this.mapMats.tapestryBlue : this.mapMats.tapestryRed,
      );
      cloth.position.z = 0.05;
      grp.add(rod, cloth);
      this.worldGroup.add(grp);
    };
    addTapestry(-9.82, 3.7, -4.6, Math.PI / 2, true);
    addTapestry(9.82, 3.7, 7.6, -Math.PI / 2, false);
    addTapestry(-12.18, 3.7, -12.2, -Math.PI / 2, false);
    addTapestry(12.18, 3.7, 14.8, Math.PI / 2, true);
    addTapestry(-29.2, 2.4, -16.92, 0, true);
    addTapestry(29.2, 2.4, 16.92, Math.PI, false);

    // 4. Overhead wooden courtyard pergolas at elevated Bomb Site A & B
    const addPergola = (px: number, py: number, pz: number, width: number, depth: number, deckY: number) => {
      const grp = new THREE.Group();
      grp.position.set(px, py, pz);
      for (const side of [-width / 2, width / 2]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, depth), beamMat);
        beam.position.set(side, 0, 0);
        grp.add(beam);
        const postH = py - deckY;
        for (const pzOff of [-depth / 2 + 0.25, depth / 2 - 0.25]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, postH, 0.24), beamMat);
          post.position.set(side, -postH / 2, pzOff);
          grp.add(post);
        }
      }
      const slats = 7;
      for (let i = 0; i < slats; i++) {
        const z = -depth / 2 + (i / (slats - 1)) * depth;
        const slat = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.14, 0.18), beamMat);
        slat.position.set(0, 0.2, z);
        grp.add(slat);
      }
      this.worldGroup.add(grp);
    };
    addPergola(-26.8, 5.15, -4, 9.6, 8.2, 1.0);
    addPergola(26.8, 5.15, 4, 9.6, 8.2, 1.0);

    // 5. Catenary power cables slung cleanly across Mid courtyard
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x16191e });
    const addCable = (a: [number, number, number], b: [number, number, number], sag: number) => {
      const p0 = new THREE.Vector3(...a);
      const p2 = new THREE.Vector3(...b);
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      mid.y -= sag;
      const curve = new THREE.CatmullRomCurve3([p0, mid, p2]);
      const geo = new THREE.TubeGeometry(curve, 14, 0.035, 4, false);
      this.worldGroup.add(new THREE.Mesh(geo, cableMat));
    };
    addCable([-11.0, 6.2, -11], [11.0, 6.2, -11], 0.9);
    addCable([-11.0, 6.08, -11.4], [11.0, 6.08, -9.8], 1.15);
    addCable([-11.0, 6.2, 9.5], [11.0, 6.2, 9.5], 0.85);
    addCable([-11.0, 6.08, 10.1], [11.0, 6.08, 11.4], 1.1);

    // 6. Weathered AC condenser boxes mounted on walls
    const acBodyMat = new THREE.MeshStandardMaterial({ color: 0x9aa2a4, roughness: 0.58, metalness: 0.42 });
    const acFanMat = new THREE.MeshBasicMaterial({ color: 0x1c2126 });
    const addAcUnit = (ax: number, ay: number, az: number, rotY: number) => {
      const grp = new THREE.Group();
      grp.position.set(ax, ay, az);
      grp.rotation.y = rotY;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.36), acBodyMat);
      const fan = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), acFanMat);
      fan.position.set(-0.16, 0, 0.19);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.03), acFanMat);
      vent.position.set(0.24, 0, 0.18);
      grp.add(box, fan, vent);
      this.worldGroup.add(grp);
    };
    addAcUnit(-9.72, 2.75, -13.2, Math.PI / 2);
    addAcUnit(9.72, 2.8, 13.8, -Math.PI / 2);
    addAcUnit(-21.2, 2.95, -16.82, 0);
    addAcUnit(21.2, 2.95, 16.82, Math.PI);

    // 7. Sun-baked desert scrub bushes tucked cleanly into wall corners
    const scrubMat = new THREE.MeshStandardMaterial({ color: 0x5c6f3d, roughness: 0.94 });
    const addScrub = (sx: number, sz: number, scale = 1) => {
      const grp = new THREE.Group();
      grp.position.set(sx, 0, sz);
      grp.scale.setScalar(scale);
      for (let i = 0; i < 4; i++) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.1, 0), scrubMat);
        tuft.position.set(Math.cos(i * 1.6) * 0.24, 0.18 + (i % 2) * 0.06, Math.sin(i * 1.6) * 0.22);
        tuft.scale.y = 0.72;
        grp.add(tuft);
      }
      this.worldGroup.add(grp);
    };
    addScrub(-35.6, -24, 1.15);
    addScrub(-35.2, 19, 0.95);
    addScrub(35.6, 24, 1.15);
    addScrub(35.2, -19, 0.95);
    addScrub(-12.6, -15.2, 0.85);
    addScrub(12.6, 15.2, 0.85);

    // 8. Soft round golden bokeh dust motes drifting low inside the Mirage courtyard
    const moteCount = this.isSoftwareGl ? 60 : 120;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 58;
      motePositions[i * 3 + 1] = 0.55 + Math.random() * 3.8;
      motePositions[i * 3 + 2] = (Math.random() - 0.5) * 58;
    }
    const moteCanvas = document.createElement('canvas');
    moteCanvas.width = 64;
    moteCanvas.height = 64;
    const mctx = moteCanvas.getContext('2d')!;
    const mg = mctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    mg.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
    mg.addColorStop(0.45, 'rgba(255, 200, 110, 0.4)');
    mg.addColorStop(1, 'rgba(255, 190, 95, 0)');
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 64, 64);
    const moteTex = new THREE.CanvasTexture(moteCanvas);
    moteTex.colorSpace = THREE.SRGBColorSpace;
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: moteTex,
      color: 0xffdf9a,
      size: 0.28,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.worldGroup.add(this.dustMotes);

    // 9. Slanted golden volumetric sunlight shafts
    const shaftCanvas = document.createElement('canvas');
    shaftCanvas.width = 128;
    shaftCanvas.height = 256;
    const shCtx = shaftCanvas.getContext('2d')!;
    const shG = shCtx.createLinearGradient(0, 0, 0, 256);
    shG.addColorStop(0, 'rgba(255, 226, 160, 0)');
    shG.addColorStop(0.28, 'rgba(255, 218, 138, 0.14)');
    shG.addColorStop(0.75, 'rgba(255, 208, 118, 0.08)');
    shG.addColorStop(1, 'rgba(255, 198, 108, 0)');
    shCtx.fillStyle = shG;
    shCtx.fillRect(0, 0, 128, 256);
    const shTex = new THREE.CanvasTexture(shaftCanvas);
    shTex.colorSpace = THREE.SRGBColorSpace;
    const shaftMat = new THREE.MeshBasicMaterial({
      map: shTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const [sx, sy, sz, rotY] of [
      [-5.5, 4.8, -5.5, 0.42],
      [4.5, 4.8, 3.2, 0.42],
      [-2.0, 5.2, 9.0, 0.42],
    ]) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 12.5), shaftMat);
      shaft.position.set(sx, sy, sz);
      shaft.rotation.set(0.18, rotY, -0.52);
      this.worldGroup.add(shaft);
    }

    // 10. Vibrant striped desert market stall awning beside Mid entrance
    const stallCanvas = document.createElement('canvas');
    stallCanvas.width = 256;
    stallCanvas.height = 128;
    const stCtx = stallCanvas.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      stCtx.fillStyle = i % 2 === 0 ? '#a83c24' : '#e8d6b8';
      stCtx.fillRect(i * 32, 0, 32, 128);
    }
    const stallTex = new THREE.CanvasTexture(stallCanvas);
    stallTex.colorSpace = THREE.SRGBColorSpace;
    const stallMat = new THREE.MeshStandardMaterial({ map: stallTex, roughness: 0.88, side: THREE.DoubleSide });
    const addWallAwning = (wallX: number, y: number, z: number, faceDir: 1 | -1) => {
      const grp = new THREE.Group();
      grp.position.set(wallX, y, z);
      const canopy = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.6), stallMat);
      canopy.rotation.set(-Math.PI / 2, faceDir * 0.28, 0);
      canopy.position.set(faceDir * 0.98, -0.26, 0);
      grp.add(canopy);
      for (const sz of [-1.55, 1.55]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.09), beamMat);
        strut.position.set(faceDir * 0.88, -0.58, sz);
        strut.rotation.z = faceDir * 0.32;
        grp.add(strut);
      }
      this.worldGroup.add(grp);
    };
    addWallAwning(-9.9, 3.45, -13.4, 1);
    addWallAwning(9.9, 3.45, 13.4, -1);

    // Freeze all static Mirage architecture matrices for lossless rendering performance
    this.worldGroup.traverse((obj) => {
      if (obj !== this.dustMotes) {
        obj.matrixAutoUpdate = false;
        obj.updateMatrix();
      }
    });
    this.buildSkyAndHorizon();
  }

  private buildSkyAndHorizon() {
    // Extended outer desert floor so map never floats in empty void
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(380, 380),
      new THREE.MeshStandardMaterial({ color: 0xb7905e, roughness: 0.96, metalness: 0.0 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.15;
    outerGround.matrixAutoUpdate = false;
    outerGround.updateMatrix();
    this.worldGroup.add(outerGround);

    // Distant sandstone ridge silhouettes around horizon
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0xac8658, roughness: 0.95 });
    const ridgeGeo = new THREE.ConeGeometry(28, 28, 7);
    const ridgePositions = [
      [-85, -75], [-25, -95], [55, -88], [92, -32],
      [88, 56], [28, 92], [-58, 86], [-94, 18],
    ];
    for (let i = 0; i < ridgePositions.length; i++) {
      const [rx, rz] = ridgePositions[i];
      const ridge = new THREE.Mesh(ridgeGeo, ridgeMat);
      ridge.position.set(rx, 8, rz);
      ridge.scale.set(1.3 + (i % 3) * 0.25, 0.85 + (i % 2) * 0.35, 1.1);
      ridge.rotation.y = i * 0.9;
      ridge.matrixAutoUpdate = false;
      ridge.updateMatrix();
      this.worldGroup.add(ridge);
    }

    // Crisp 1024x512 golden-hour Mirage sky dome
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const sctx = skyCanvas.getContext('2d')!;
    const g = sctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0a2554');
    g.addColorStop(0.22, '#1e529a');
    g.addColorStop(0.42, '#4a88c8');
    g.addColorStop(0.58, '#8eb8dc');
    g.addColorStop(0.72, '#e2c298');
    g.addColorStop(0.86, '#f4c37f');
    g.addColorStop(1, '#d89b58');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 1024, 512);

    let sSeed = 2026;
    const srand = () => {
      sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
      return sSeed / 4294967296;
    };
    for (let i = 0; i < 64; i++) {
      const cx = srand() * 1024;
      const cy = 74 + srand() * 210;
      const rx = 48 + srand() * 130;
      const ry = 6 + srand() * 20;
      const isLower = cy > 180;
      const cg = sctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      if (isLower) {
        cg.addColorStop(0, 'rgba(255, 240, 206, 0.52)');
        cg.addColorStop(0.48, 'rgba(252, 214, 158, 0.24)');
        cg.addColorStop(1, 'rgba(244, 198, 140, 0)');
      } else {
        cg.addColorStop(0, 'rgba(255, 250, 240, 0.44)');
        cg.addColorStop(0.52, 'rgba(218, 232, 248, 0.18)');
        cg.addColorStop(1, 'rgba(180, 208, 240, 0)');
      }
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
    this.worldGroup.add(skyDome);

    const sunHaloCanvas = document.createElement('canvas');
    sunHaloCanvas.width = 256;
    sunHaloCanvas.height = 256;
    const hctx = sunHaloCanvas.getContext('2d')!;
    const hg = hctx.createRadialGradient(128, 128, 10, 128, 128, 128);
    hg.addColorStop(0, 'rgba(255, 252, 232, 1.0)');
    hg.addColorStop(0.18, 'rgba(255, 228, 158, 0.85)');
    hg.addColorStop(0.45, 'rgba(255, 186, 98, 0.28)');
    hg.addColorStop(1, 'rgba(255, 165, 80, 0)');
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 256, 256);
    const sunHaloTex = new THREE.CanvasTexture(sunHaloCanvas);
    sunHaloTex.colorSpace = THREE.SRGBColorSpace;

    const sunCorona = new THREE.Mesh(
      new THREE.PlaneGeometry(92, 92),
      new THREE.MeshBasicMaterial({
        map: sunHaloTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    sunCorona.position.set(114, 84, 60);
    sunCorona.lookAt(0, 0, 0);
    sunCorona.matrixAutoUpdate = false;
    sunCorona.updateMatrix();
    this.worldGroup.add(sunCorona);

    // Re-bake static arena shadow map & pre-compile shaders once per map load
    if (!this.isSoftwareGl && this.renderer) {
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private resetAmmo() {
    (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
      const w = WEAPONS[id];
      this.ammoMap[id] = { mag: w.magSize, reserve: w.reserveAmmo };
    });
  }

  private seedInitialBots() {
    type BotDef = { id: string; name: string; team: Team; archetype: 'pusher' | 'sniper' | 'flanker'; weapon: WeaponId };
    let botDefs: BotDef[];
    if (this.gameMode === 'bomb') {
      // Exact 5v5: 4 allies + local player vs 5 enemy bots (balanced equal skill)
      const allTNames = ['Viper', 'Kestrel', 'Mirage', 'Nomad', 'Jackal'];
      const allCTNames = ['Falcon', 'Aegis', 'Sentinel', 'Spectre', 'Warden'];
      const tCount = this.localTeam === 'T' ? 4 : 5;
      const ctCount = this.localTeam === 'CT' ? 4 : 5;
      const isPistolRound = this.roundNumber === 1;
      botDefs = [];
      for (let i = 0; i < tCount; i++) {
        const w: WeaponId = isPistolRound
          ? 'glock_18'
          : i === 2
            ? 'mp9'
            : i === 1 && this.roundNumber >= 4
              ? 'awp'
              : this.roundNumber >= 3
                ? 'ak47'
                : 'mac_10';
        botDefs.push({
          id: `bot_t_${i + 1}`,
          name: allTNames[i],
          team: 'T',
          archetype: i === 1 ? 'sniper' : i === 2 ? 'flanker' : 'pusher',
          weapon: w,
        });
      }
      for (let i = 0; i < ctCount; i++) {
        const w: WeaponId = isPistolRound
          ? 'usp_s'
          : i === 2
            ? 'mp9'
            : i === 1 && this.roundNumber >= 4
              ? 'awp'
              : this.roundNumber >= 3
                ? 'm4a4'
                : 'famas';
        botDefs.push({
          id: `bot_ct_${i + 1}`,
          name: allCTNames[i],
          team: 'CT',
          archetype: i === 1 ? 'sniper' : i === 2 ? 'flanker' : 'pusher',
          weapon: w,
        });
      }
    } else {
      botDefs = [
        { id: 'bot_t_1', name: 'Viper', team: 'T', archetype: 'pusher', weapon: 'ak47' },
        { id: 'bot_t_2', name: 'Kestrel', team: 'T', archetype: 'sniper', weapon: 'awp' },
        { id: 'bot_t_3', name: 'Mirage', team: 'T', archetype: 'flanker', weapon: 'p90' },
        { id: 'bot_t_4', name: 'Nomad', team: 'T', archetype: 'pusher', weapon: 'ak47' },
        { id: 'bot_ct_1', name: 'Falcon', team: 'CT', archetype: 'pusher', weapon: 'm4a4' },
        { id: 'bot_ct_2', name: 'Aegis', team: 'CT', archetype: 'sniper', weapon: 'ssg08' },
      ];
    }

    botDefs.forEach((bd, idx) => {
      const spawns = this.currentMap.spawns[bd.team];
      const sp = spawns[(idx + 1) % spawns.length];
      const modeWeapon: WeaponId =
        this.gameMode === 'knife'
          ? 'knife'
          : this.gameMode === 'sniper'
            ? (idx % 2 === 0 ? 'awp' : 'ssg08')
            : this.gameMode === 'gungame'
              ? GUNGAME_LADDER[Math.min(idx % 3, GUNGAME_LADDER.length - 1)]
              : bd.weapon;
      const isBomb = this.gameMode === 'bomb';
      const saved = isBomb ? this.botSavedGear.get(bd.id) : undefined;
      const defaultPistol: WeaponId = bd.team === 'CT' ? 'usp_s' : 'glock_18';
      const botWeapon: WeaponId = isBomb
        ? (saved?.weaponId ?? defaultPistol)
        : modeWeapon;
      const botArmor = isBomb ? (saved?.armor ?? 0) : 100;
      const botHelmet = isBomb ? (saved?.hasHelmet ?? false) : true;
      if (isBomb) {
        if (!this.botMoney.has(bd.id)) {
          this.botMoney.set(bd.id, BOMB_ROUND_START_MONEY);
        }
        this.botHasKit.set(bd.id, saved?.hasKit ?? false);
        this.botGrenades.set(bd.id, saved ? [...saved.grenades] : []);
        this.botBuyDelay.set(bd.id, 0.55 + (idx % 5) * 0.55 + Math.random() * 0.9);
      }

      const actor: ActorState = {
        id: bd.id,
        name: bd.name,
        team: bd.team,
        isBot: true,
        isLocal: false,
        archetype: this.gameMode === 'sniper' ? 'sniper' : bd.archetype,
        x: sp.x + ((idx % 3) - 1) * 1.4,
        y: sp.y,
        z: sp.z + (idx >= 3 ? (bd.team === 'CT' ? 1.8 : -1.8) : 0),
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: bd.team === 'T' ? 0 : Math.PI,
        pitch: 0,
        hp: 100,
        maxHp: 100,
        armor: botArmor,
        hasHelmet: botHelmet,
        alive: true,
        crouching: false,
        weaponId: botWeapon,
        knifeModel: 'bayonet',
        kills: 0,
        deaths: 0,
        hitFlashTimer: 0,
        deathTimer: 0,
      };
      // Ensure bots never spawn overlapping walls or pillars
      const safeSpawn = movePlayerWithCollisions(
        actor.x,
        actor.y,
        actor.z,
        0,
        0,
        0,
        0,
        false,
        this.currentSolidBoxes,
        1.0,
        this.currentMap.ramps,
        this.currentMap.arenaRadius,
        this.currentMap.floorY,
      );
      actor.x = safeSpawn.x;
      actor.y = safeSpawn.y;
      actor.z = safeSpawn.z;

      this.actors.set(actor.id, actor);
      const rig = buildOperatorModel(actor.team, this.mapMats.contactShadow);
      rig.root.position.set(actor.x, actor.y, actor.z);
      this.scene.add(rig.root);
      this.actorRigs.set(actor.id, rig);
      this.botBrains.set(actor.id, {
        waypointIdx: (idx * 3) % this.currentMap.waypoints.length,
        fireCooldown: 0.65 + Math.random() * 0.65,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 1.5,
        grenadeCooldown: 3.5 + Math.random() * 4.5,
        retargetTimer: (idx * 0.04) % 0.18,
        targetActorId: null,
        targetIsLocal: false,
        stuckTimer: 0,
        detourYaw: 0,
        detourTimer: 0,
      });
    });
  }

  private resize(w: number, h: number) {
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }
  }

  private clearBots() {
    this.actors.forEach((actor, id) => {
      if (actor.isBot) {
        const rig = this.actorRigs.get(id);
        if (rig) {
          this.scene.remove(rig.root);
          this.actorRigs.delete(id);
        }
        this.botBrains.delete(id);
        this.actors.delete(id);
      }
    });
  }

  public getInviteUrl(): string {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?room=${encodeURIComponent(this.roomId)}&mode=${encodeURIComponent(this.gameMode)}&map=${encodeURIComponent(this.currentMap.id)}`;
  }

  public loadMap(mapId: MapId) {
    const next = getMapById(mapId);
    if (next.id === this.currentMap.id) return;
    this.currentMap = next;
    this.applyLightingForMap(next);
    this.buildArena();
    this.clearBots();
    if (this.botsEnabled) {
      this.seedInitialBots();
    }
    this.respawnLocal();
    this.emitHud(true);
  }

  private syncGrenadeList() {
    const order: GrenadeType[] = ['hegrenade', 'flashbang', 'smokegrenade', 'molotov'];
    this.inventory.grenades = order.filter((t) => (this.inventory.grenadeCounts[t] ?? 0) > 0);
  }

  private applyModeLoadout(keepGear = false) {
    if (this.gameMode === 'knife') {
      this.inventory.primary = null;
      this.inventory.secondary = 'knife';
      this.inventory.grenadeCounts = { hegrenade: 0, flashbang: 0, smokegrenade: 0, molotov: 0 };
      this.syncGrenadeList();
      this.player.money = MAX_MONEY;
      this.equipWeapon('knife', false);
    } else if (this.gameMode === 'sniper') {
      this.inventory.primary = 'awp';
      this.inventory.secondary = 'ssg08';
      this.inventory.grenadeCounts = { hegrenade: 0, flashbang: 1, smokegrenade: 1, molotov: 0 };
      this.syncGrenadeList();
      this.player.money = MAX_MONEY;
      this.equipWeapon('awp', false);
    } else if (this.gameMode === 'gungame') {
      const w = GUNGAME_LADDER[Math.min(this.gunGameStep, GUNGAME_LADDER.length - 1)];
      this.inventory.primary = w === 'knife' ? null : w;
      this.inventory.secondary = 'knife';
      this.inventory.grenadeCounts = { hegrenade: 0, flashbang: 0, smokegrenade: 0, molotov: 0 };
      this.syncGrenadeList();
      this.player.money = MAX_MONEY;
      this.equipWeapon(w, true);
    } else if (this.gameMode === 'bomb') {
      if (!keepGear) {
        const defaultPistol: WeaponId = this.localTeam === 'CT' ? 'usp_s' : 'glock_18';
        this.inventory.primary = null;
        this.inventory.secondary = defaultPistol;
        this.inventory.grenadeCounts = { hegrenade: 0, flashbang: 0, smokegrenade: 0, molotov: 0 };
        this.syncGrenadeList();
        this.player.armor = 0;
        this.player.hasHelmet = false;
        this.player.hasDefuseKit = false;
        this.ammoMap[defaultPistol] = {
          mag: WEAPONS[defaultPistol].magSize,
          reserve: WEAPONS[defaultPistol].reserveAmmo,
        };
        this.equipWeapon(defaultPistol, false);
      }
    } else {
      this.inventory.primary = 'ak47';
      this.inventory.secondary = 'deagle';
      this.inventory.grenadeCounts = { hegrenade: 1, flashbang: 1, smokegrenade: 1, molotov: 1 };
      this.syncGrenadeList();
      this.player.money = MAX_MONEY;
      if (this.weaponId === 'knife' && this.phase === 'title') {
        this.equipWeapon('ak47', false);
      }
    }
  }

  public setGameMode(mode: GameMode, customRoomId?: string) {
    this.gameMode = mode;
    this.gunGameStep = 0;
    this.botsEnabled = mode !== '1v1';
    if (customRoomId && customRoomId.trim().length > 0) {
      this.roomId = customRoomId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'mirage_1';
    }
    this.clearBots();
    if (this.botsEnabled) {
      this.seedInitialBots();
    }
    this.applyModeLoadout();
    if (this.wsConnected && this.ws?.readyState === WebSocket.OPEN) {
      this.sendWs({
        type: 'join',
        roomId: this.roomId,
        roomName: this.roomName,
        mode: this.gameMode,
        mapId: this.currentMap.id,
        name: this.localName,
        team: this.localTeam,
        weaponId: this.weaponId,
        knifeModel: this.knifeModel,
      });
    }
    this.emitHud(true);
  }

  public joinRoom(opts: { roomId: string; roomName?: string; mode: GameMode; mapId: MapId; maxPlayers?: number }) {
    this.roomId = opts.roomId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'mirage_1';
    this.roomName = opts.roomName?.trim().slice(0, 32) || this.roomId;
    this.gameMode = opts.mode;
    this.gunGameStep = 0;
    this.botsEnabled = opts.mode !== '1v1';
    if (opts.mapId !== this.currentMap.id) {
      this.currentMap = getMapById(opts.mapId);
      this.applyLightingForMap(this.currentMap);
      this.buildArena();
    }
    this.clearBots();
    if (this.botsEnabled) this.seedInitialBots();
    this.applyModeLoadout();
    if (this.wsConnected && this.ws?.readyState === WebSocket.OPEN) {
      this.sendWs({
        type: 'join',
        roomId: this.roomId,
        roomName: this.roomName,
        mode: this.gameMode,
        mapId: this.currentMap.id,
        maxPlayers: opts.maxPlayers,
        name: this.localName,
        team: this.localTeam,
        weaponId: this.weaponId,
        knifeModel: this.knifeModel,
      });
    }
    this.startMatch(this.localTeam, false);
  }

  public triggerInspect() {
    this.inspectAnim = 1.0;
    if (this.weaponId === 'knife') soundEngine.playKnifeInspect();
  }

  public startMatch(team: Team = 'CT', silentAutoStart = false) {
    if (!silentAutoStart) soundEngine.unlock();
    this.localTeam = team;
    this.phase = 'playing';
    this.modalOpen = false;
    this.chatOpen = false;
    this.winnerTeam = null;
    this.scoreCT = 0;
    this.scoreT = 0;
    this.gunGameStep = 0;
    this.roundNumber = 1;
    this.roundTimeLeft = 115;
    this.lossStreakCT = 0;
    this.lossStreakT = 0;
    this.roundEndTimer = 0;
    this.freezeTimeLeft = this.gameMode === 'bomb' ? BOMB_FREEZE_TIME : 0;
    this.buyTimeLeft = 45;
    this.plantBonusGiven = false;
    this.postPlantElimNotified = false;
    this.botMoney.clear();
    this.botGrenades.clear();
    this.botHasKit.clear();
    this.botBuyDelay.clear();
    this.botSavedGear.clear();
    this.clearDroppedWeapons();
    this.clearBomb();
    this.chatMessages = [];
    this.botCalloutCooldown.clear();
    if (this.gameMode === 'bomb') {
      this.player.money = BOMB_ROUND_START_MONEY;
    } else {
      this.player.money = MAX_MONEY;
    }
    this.keys.clear();
    this.mouseDown = false;
    this.clearBots();
    if (this.botsEnabled) {
      this.seedInitialBots();
    }
    this.applyModeLoadout(false);
    this.respawnLocal();
    if (this.gameMode === 'bomb') {
      this.setupBombForRound();
      this.pushChat('СИСТЕМА', this.localTeam, `Раунд 1 · Закупка ${BOMB_FREEZE_TIME}с · Пистолетный ($${BOMB_ROUND_START_MONEY}). [F] Магазин. Цель: ${this.localTeam === 'T' ? 'установите C4 на A или B [E]' : 'защитите точки A и B и обезвредьте C4 [E]'}.`, false);
      this.showRoundBanner(`РАУНД 1 · ЗАКУПКА ${BOMB_FREEZE_TIME}с · $${BOMB_ROUND_START_MONEY}`);
    } else {
      this.pushChat('СИСТЕМА', this.localTeam, 'Чат активен. Нажмите Enter чтобы написать сообщение.', false);
    }
    this.setBodyState('playing');
    if (this.localBodyRig) {
      this.scene.remove(this.localBodyRig.root);
    }
    this.localBodyRig = buildOperatorModel(this.localTeam, this.mapMats.contactShadow);
    this.localBodyRig.root.visible = false;
    this.scene.add(this.localBodyRig.root);
    if (this.wsConnected && this.ws?.readyState === WebSocket.OPEN) {
      this.sendWs({
        type: 'join',
        roomId: this.roomId,
        roomName: this.roomName,
        mode: this.gameMode,
        mapId: this.currentMap.id,
        name: this.localName,
        team: this.localTeam,
        weaponId: this.weaponId,
        knifeModel: this.knifeModel,
      });
    }
    if (!silentAutoStart) this.requestPointerLock();
    this.emitHud(true);
  }

  public setPhase(next: HudSnapshot['phase']) {
    this.phase = next;
    if (next !== 'playing') {
      this.exitPointerLock();
      this.keys.clear();
      this.mouseDown = false;
      this.scoped = false;
    }
    this.setBodyState(next === 'round_end' ? 'playing' : next);
    this.emitHud(true);
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open) {
      this.exitPointerLock();
      this.keys.clear();
      this.mouseDown = false;
      this.scoped = false;
    } else if (this.phase === 'playing') {
      this.requestPointerLock();
    }
    this.emitHud(true);
  }

  public setUsername(name: string) {
    this.localName = name.trim().slice(0, 18) || 'Player';
  }

  public setMuted(muted: boolean) {
    soundEngine.setMuted(muted);
    this.emitHud(true);
  }

  public updateSettings(next: GameSettings) {
    const prevShadows = this.settings.enableShadows;
    const prevRes = this.settings.resolutionScale;
    const prevQuality = this.settings.graphicsQuality;
    this.settings = next;
    soundEngine.setMasterVolume(next.masterVolume);
    if (!this.isSoftwareGl) {
      if (prevRes !== next.resolutionScale) {
        const pr = this.getTargetPixelRatio();
        this.renderer.setPixelRatio(pr);
        this.composer?.setPixelRatio(pr);
      }
      if (prevQuality !== next.graphicsQuality) {
        const smSize = next.graphicsQuality === 'ultra' ? 2048 : 1024;
        if (this.sunLight.shadow.mapSize.width !== smSize) {
          this.sunLight.shadow.mapSize.width = smSize;
          this.sunLight.shadow.mapSize.height = smSize;
          this.sunLight.shadow.map?.dispose();
          this.sunLight.shadow.map = null;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      if (prevShadows !== next.enableShadows) {
        this.renderer.shadowMap.enabled = next.enableShadows;
        this.renderer.shadowMap.needsUpdate = true;
        this.sunLight.castShadow = next.enableShadows;
        this.worldGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            if (obj.userData.baseCastShadow === undefined) {
              obj.userData.baseCastShadow = obj.castShadow;
            }
            obj.castShadow = next.enableShadows ? Boolean(obj.userData.baseCastShadow) : false;
          }
        });
      }
      if (this.bloomPass) {
        this.bloomPass.enabled = next.enableBloom;
      }
    }
    this.emitHud(true);
  }

  public updateProgress(progress: PlayerProgress) {
    this.knifeModel = progress.equippedKnife;
    this.equippedSkins = { ...progress.equippedSkins };
    this.equipWeapon(this.weaponId, false);
    this.emitHud(true);
  }

  public updateCheatSettings(partial: Partial<CheatSettings>) {
    this.cheat = { ...this.cheat, ...partial };
    if (this.cheat.unlocked && this.cheat.antiFlash) {
      this.flashBlindAmount = 0;
      this.flashHoldTimer = 0;
    }
    this.emitHud(true);
  }

  public selectCheatKnife(knife: KnifeModelId) {
    this.knifeModel = knife;
    this.equipWeapon('knife', false);
    this.equipAnim = 0;
    this.inspectAnim = 1.0;
    soundEngine.playKnifeInspect();
    this.emitHud(true);
  }

  public getCheatSettings(): CheatSettings {
    return { ...this.cheat };
  }

  public unlockCheatMenu() {
    this.cheat.unlocked = true;
    this.cheat.menuOpen = true;
    this.setModalOpen(true);
    soundEngine.playCaseTick(true);
    this.emitHud(true);
  }

  /**
   * Transforms player into a controllable FPV drone.
   * Player's character body stays safely parked in place with full invulnerability!
   */
  public toggleDroneTransform(forceState?: boolean) {
    const next = forceState !== undefined ? forceState : !this.cheat.droneModeActive;
    if (next === this.cheat.droneModeActive) return;

    if (next) {
      soundEngine.unlock();
      soundEngine.playDroneLaunch();
      this.cheat.droneModeActive = true;
      this.droneSavedYaw = this.player.yaw;
      this.droneSavedPitch = this.player.pitch;
      this.scoped = false;
      this.viewModelGroup.visible = false;

      if (this.localBodyRig) {
        this.localBodyRig.root.visible = true;
        this.localBodyRig.root.position.set(this.player.x, this.player.y, this.player.z);
        this.localBodyRig.root.rotation.set(0, this.player.yaw, 0);
        this.localBodyRig.invulnShield.visible = true;
      }

      const startX = this.player.x - Math.sin(this.player.yaw) * 1.4;
      const startZ = this.player.z - Math.cos(this.player.yaw) * 1.4;
      const drone: ActiveDrone = {
        id: `fpv_${Date.now()}`,
        ownerId: this.localId,
        ownerTeam: this.localTeam,
        targetId: null,
        x: startX,
        y: this.player.y + 2.2,
        z: startZ,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: this.player.yaw,
        pitch: -0.08,
        isControlled: true,
        alive: true,
        life: 120,
      };
      this.controlledDrone = drone;
      this.drones.push(drone);
      const rig = buildDroneModel(true);
      rig.root.position.set(drone.x, drone.y, drone.z);
      rig.root.visible = false; // FPV camera sits inside the drone
      this.scene.add(rig.root);
      this.droneRigs.set(drone.id, rig);
      this.callbacks.onCheatDroneToggle(true);
      this.setModalOpen(false);
    } else {
      this.exitDroneMode(false);
    }
    this.emitHud(true);
  }

  private exitDroneMode(exploded: boolean) {
    if (this.controlledDrone) {
      const dr = this.controlledDrone;
      const rig = this.droneRigs.get(dr.id);
      if (rig) {
        this.scene.remove(rig.root);
        this.droneRigs.delete(dr.id);
      }
      this.drones = this.drones.filter((d) => d.id !== dr.id);
      this.controlledDrone = null;
    }
    this.cheat.droneModeActive = false;
    this.viewModelGroup.visible = true;
    this.player.yaw = this.droneSavedYaw;
    this.player.pitch = this.droneSavedPitch;
    if (this.localBodyRig) {
      this.localBodyRig.root.visible = false;
      this.localBodyRig.invulnShield.visible = false;
    }
    if (exploded) {
      this.showRoundBanner('ДРОН ВЗОРВАЛСЯ — ПЕРСОНАЖ ЦЕЛ');
    }
    this.callbacks.onCheatDroneToggle(false);
    this.emitHud(true);
  }

  public buyItem(id: WeaponId | 'armor' | 'helmet' | 'kit') {
    const economy = this.gameMode === 'bomb';
    const price = getBuyPrice(id, this.gameMode, this.player.armor, this.player.hasHelmet);

    if (id === 'armor') {
      if (this.player.armor >= 100) return;
      if (economy && this.player.money < price) {
        this.showRoundBanner(`НЕДОСТАТОЧНО СРЕДСТВ ($${price})`);
        return;
      }
      if (economy) this.player.money -= price;
      this.player.armor = 100;
      soundEngine.playBuyClick();
      this.emitHud(true);
      return;
    }
    if (id === 'helmet') {
      if (this.player.hasHelmet && this.player.armor >= 100) return;
      if (economy && this.player.money < price) {
        this.showRoundBanner(`НЕДОСТАТОЧНО СРЕДСТВ ($${price})`);
        return;
      }
      if (economy) this.player.money -= price;
      this.player.armor = 100;
      this.player.hasHelmet = true;
      soundEngine.playBuyClick();
      this.emitHud(true);
      return;
    }
    if (id === 'kit') {
      if (this.player.hasDefuseKit) return;
      if (economy && this.player.money < price) {
        this.showRoundBanner(`НЕДОСТАТОЧНО СРЕДСТВ ($${price})`);
        return;
      }
      if (economy) this.player.money -= price;
      this.player.hasDefuseKit = true;
      soundEngine.playBuyClick();
      this.emitHud(true);
      return;
    }

    const def = WEAPONS[id];
    if (def.category === 'grenades') {
      const gt = id as GrenadeType;
      const cur = this.inventory.grenadeCounts[gt] ?? 0;
      const maxCarry = getGrenadeMaxCarry(gt, this.gameMode);
      if (cur >= maxCarry) {
        this.showRoundBanner(`МАКСИМУМ ${maxCarry} ШТ.`);
        this.equipWeapon(id);
        return;
      }
      if (economy && this.player.money < price) {
        this.showRoundBanner(`НЕДОСТАТОЧНО СРЕДСТВ ($${price})`);
        return;
      }
      if (economy) this.player.money -= price;
      this.inventory.grenadeCounts[gt] = cur + 1;
      this.syncGrenadeList();
      soundEngine.playBuyClick();
      this.equipWeapon(id);
      return;
    }

    if (economy && this.player.money < price) {
      this.showRoundBanner(`НЕДОСТАТОЧНО СРЕДСТВ ($${price})`);
      return;
    }

    // Properly drop existing weapon of the SAME slot onto the floor while keeping the other slot intact!
    if (def.slot === 1) {
      if (this.inventory.primary && this.inventory.primary !== id && this.inventory.primary !== 'knife') {
        this.dropWeaponFromPlayer(this.inventory.primary);
      }
      if (economy) this.player.money -= price;
      this.inventory.primary = id;
    } else if (def.slot === 2) {
      if (this.inventory.secondary && this.inventory.secondary !== id && this.inventory.secondary !== 'knife') {
        this.dropWeaponFromPlayer(this.inventory.secondary);
      }
      if (economy) this.player.money -= price;
      this.inventory.secondary = id;
    } else if (economy) {
      this.player.money -= price;
    }

    this.ammoMap[id] = { mag: def.magSize, reserve: def.reserveAmmo };
    soundEngine.playBuyClick();
    this.equipWeapon(id);
  }

  public equipWeapon(id: WeaponId, playAnim = true) {
    if (id !== this.weaponId) {
      this.prevWeaponId = this.weaponId;
    }
    this.weaponId = id;
    this.scoped = false;
    this.adsBlend = 0;
    this.reloadTimer = 0;
    this.grenadeThrowState = 'idle';
    this.grenadeThrowTimer = 0;
    this.grenadeThrowType = null;
    if (playAnim) {
      this.equipAnim = 1;
      if (id === 'knife') {
        const sharp = this.knifeModel === 'stiletto' || this.knifeModel === 'flip' || this.knifeModel === 'karambit' || this.knifeModel === 'talon';
        soundEngine.playKnifeDraw(sharp);
      }
    }
    if (this.viewRig) {
      this.viewRig.root.visible = false;
      this.viewModelGroup.remove(this.viewRig.root);
    }
    const skinId = this.equippedSkins[id];
    const cacheKey = `${id}|${id === 'knife' ? this.knifeModel : ''}|${skinId ?? 'default'}`;
    let cachedRig = this.viewRigCache.get(cacheKey);
    if (!cachedRig) {
      const skin = getSkinById(skinId);
      cachedRig = buildViewModel(id, this.knifeModel, skin);
      // Save rest poses on userData so cached rigs never drift when re-equipped
      cachedRig.root.userData.baseKnifeRot = cachedRig.knifePivot
        ? cachedRig.knifePivot.rotation.clone()
        : new THREE.Euler(0, 0, 0);
      cachedRig.root.userData.baseKnifePos = cachedRig.knifePivot
        ? cachedRig.knifePivot.position.clone()
        : new THREE.Vector3(0, 0, 0);
      cachedRig.root.userData.baseHandPos = cachedRig.handPivot
        ? cachedRig.handPivot.position.clone()
        : new THREE.Vector3(0, 0, 0);
      cachedRig.root.userData.baseGrenadePos = cachedRig.grenadePivot
        ? cachedRig.grenadePivot.position.clone()
        : new THREE.Vector3(0, 0, 0);
      cachedRig.root.userData.baseGrenadeRot = cachedRig.grenadePivot
        ? cachedRig.grenadePivot.rotation.clone()
        : new THREE.Euler(0, 0, 0);
      cachedRig.root.userData.baseGrenadeRHandPos = cachedRig.grenadeRightHand
        ? cachedRig.grenadeRightHand.position.clone()
        : new THREE.Vector3(0, 0, 0);
      cachedRig.root.userData.baseGrenadeLHandPos = cachedRig.grenadeLeftHand
        ? cachedRig.grenadeLeftHand.position.clone()
        : new THREE.Vector3(0, 0, 0);
      cachedRig.root.userData.baseGrenadePinPos = cachedRig.grenadePinRing
        ? cachedRig.grenadePinRing.position.clone()
        : new THREE.Vector3(0, 0, 0);
      cachedRig.root.userData.baseMagY = cachedRig.magazine ? cachedRig.magazine.position.y : 0;
      this.viewRigCache.set(cacheKey, cachedRig);
    }
    this.viewRig = cachedRig;
    this.viewRig.root.visible = true;
    this.knifeBaseRot.copy(cachedRig.root.userData.baseKnifeRot as THREE.Euler);
    this.knifeBasePos.copy(cachedRig.root.userData.baseKnifePos as THREE.Vector3);
    this.handBasePos.copy(cachedRig.root.userData.baseHandPos as THREE.Vector3);
    this.grenadeBasePos.copy(cachedRig.root.userData.baseGrenadePos as THREE.Vector3);
    this.grenadeBaseRot.copy(cachedRig.root.userData.baseGrenadeRot as THREE.Euler);
    this.grenadeRHandBasePos.copy(cachedRig.root.userData.baseGrenadeRHandPos as THREE.Vector3);
    this.grenadeLHandBasePos.copy(cachedRig.root.userData.baseGrenadeLHandPos as THREE.Vector3);
    this.grenadePinBasePos.copy(cachedRig.root.userData.baseGrenadePinPos as THREE.Vector3);
    this.magBaseY = cachedRig.root.userData.baseMagY as number;
    this.viewModelGroup.add(this.viewRig.root);
    this.emitHud(true);
  }

  private setBodyState(state: string) {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = state;
    }
  }

  private respawnLocal() {
    const candidates = this.currentMap.spawns[this.localTeam];
    let sp = candidates[0];
    let bestMinDist = -1;
    for (const c of candidates) {
      let minDist = Infinity;
      this.actors.forEach((a) => {
        if (!a.alive) return;
        const dx = a.x - c.x;
        const dz = a.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < minDist) minDist = d;
      });
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        sp = c;
      }
    }
    this.player.x = sp.x;
    this.player.y = sp.y;
    this.player.z = sp.z;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.yaw = this.localTeam === 'CT' ? Math.PI : 0;
    this.player.pitch = 0;
    this.player.hp = 100;
    if (this.gameMode !== 'bomb') {
      this.player.armor = 100;
      this.player.hasHelmet = true;
    }
    this.player.alive = true;
    this.player.respawnTimer = 0;
    this.flashBlindAmount = 0;
    this.flashHoldTimer = 0;
    this.damageVignette = 0;
    if (this.gameMode !== 'bomb') {
      this.resetAmmo();
      if ((this.inventory.grenadeCounts.hegrenade ?? 0) <= 0 && this.gameMode !== 'knife' && this.gameMode !== 'gungame') {
        this.inventory.grenadeCounts.hegrenade = 1;
        this.syncGrenadeList();
      }
    } else {
      // Keep purchased weapons in bomb mode, refill magazines!
      if (this.inventory.primary) {
        const pw = WEAPONS[this.inventory.primary];
        this.ammoMap[this.inventory.primary] = { mag: pw.magSize, reserve: pw.reserveAmmo };
      }
      const sw = WEAPONS[this.inventory.secondary];
      this.ammoMap[this.inventory.secondary] = { mag: sw.magSize, reserve: sw.reserveAmmo };
    }
  }

  public requestPointerLock() {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore in sandboxed iframes
    }
  }

  public exitPointerLock() {
    try {
      document.exitPointerLock?.();
    } catch {
      // Ignore
    }
  }

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  private handleContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
    this.isDraggingFallback = false;
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud(true);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    // Allow typing inside secret code input or username input
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startMatch(this.localTeam);
      }
      return;
    }

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
    }

    this.keys.add(e.code);

    if (this.phase !== 'playing' || this.chatOpen) return;

    const kb = this.settings.keybinds;
    if (e.code === kb.pause) {
      this.setPhase('paused');
      return;
    }

    if (e.code === kb.reload && !this.cheat.droneModeActive) {
      this.startReload();
    } else if (e.code === kb.inspect && !this.cheat.droneModeActive) {
      this.inspectAnim = 1.0;
      if (this.weaponId === 'knife') soundEngine.playKnifeInspect();
    } else if (e.code === 'KeyG' && !this.cheat.droneModeActive && this.player.alive) {
      this.dropActiveWeapon();
    } else if (e.code === 'KeyE' && !this.cheat.droneModeActive && this.nearbyWeaponPickup) {
      this.pickupWeaponById(this.nearbyWeaponPickup.id, true);
    } else if (e.code === kb.slot1 && this.inventory.primary) {
      this.equipWeapon(this.inventory.primary);
    } else if (e.code === kb.slot2) {
      this.equipWeapon(this.inventory.secondary);
    } else if (e.code === kb.slot3) {
      this.equipWeapon('knife');
    } else if (e.code === kb.slot4 && (this.inventory.grenadeCounts.hegrenade ?? 0) > 0) {
      this.equipWeapon('hegrenade');
    } else if (e.code === kb.slot5 && (this.inventory.grenadeCounts.flashbang ?? 0) > 0) {
      this.equipWeapon('flashbang');
    } else if (e.code === kb.slot6 && (this.inventory.grenadeCounts.smokegrenade ?? 0) > 0) {
      this.equipWeapon('smokegrenade');
    } else if (e.code === kb.slot7 && (this.inventory.grenadeCounts.molotov ?? 0) > 0) {
      this.equipWeapon('molotov');
    } else if (e.code === kb.drone && !this.cheat.droneModeActive) {
      if (this.weaponId === 'drone_remote') {
        this.equipWeapon(this.prevWeaponId || 'ak47');
      } else {
        this.equipWeapon('drone_remote');
        soundEngine.playDroneLock();
      }
    } else if (e.code === 'KeyE' && this.cheat.droneModeActive && this.controlledDrone) {
      this.detonateDrone(this.controlledDrone);
    } else if (e.code === 'KeyX' && this.cheat.droneModeActive) {
      this.exitDroneMode(false);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.modalOpen) return;
    if (!this.pointerLocked && !this.isDraggingFallback) return;

    const sens = (this.scoped ? this.settings.scopedSensitivity : this.settings.sensitivity) * 0.0022;
    const ySign = this.settings.invertY ? -1 : 1;
    this.swayTargetX = Math.max(-0.045, Math.min(0.045, this.swayTargetX - e.movementX * 0.00085));
    this.swayTargetY = Math.max(-0.032, Math.min(0.032, this.swayTargetY + e.movementY * 0.00075));
    if (this.cheat.droneModeActive && this.controlledDrone) {
      this.controlledDrone.yaw -= e.movementX * sens * 1.15;
      this.controlledDrone.pitch = Math.max(-1.25, Math.min(1.25, this.controlledDrone.pitch - e.movementY * sens * 1.15 * ySign));
      return;
    }
    this.player.yaw -= e.movementX * sens;
    this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch - e.movementY * sens * ySign));
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.modalOpen) return;
    // Only capture clicks directly on the canvas
    if (e.target !== this.renderer.domElement) return;
    soundEngine.unlock();

    if (!this.pointerLocked && e.button === 0) {
      this.requestPointerLock();
      this.isDraggingFallback = true;
    }

    if (this.cheat.droneModeActive && this.controlledDrone && e.button === 0) {
      this.detonateDrone(this.controlledDrone);
      return;
    }

    if (e.button === 0) {
      this.mouseDown = true;
      this.tryPrimaryAction();
    } else if (e.button === 2) {
      const def = WEAPONS[this.weaponId];
      const isFirearm = def.category === 'pistols' || def.category === 'midtier' || def.category === 'rifles';
      const isFrozen = this.gameMode === 'bomb' && this.freezeTimeLeft > 0;
      if (isFirearm && !this.cheat.droneModeActive) {
        this.scoped = !this.scoped;
        this.emitHud(true);
      } else if (!isFrozen && def.id === 'knife' && this.fireTimer <= 0) {
        this.performKnifeSlash(true);
        this.fireTimer = 0.85;
      } else if (!isFrozen && def.category === 'grenades') {
        this.startGrenadeThrow(def.id as GrenadeType, 12.5, true);
      }
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
      this.isDraggingFallback = false;
    }
  };

  private cycleGrenade() {
    if (this.inventory.grenades.length === 0) return;
    const idx = this.inventory.grenades.indexOf(this.weaponId as GrenadeType);
    const nextIdx = (idx + 1) % this.inventory.grenades.length;
    this.equipWeapon(this.inventory.grenades[nextIdx]);
  }

  private startReload() {
    const def = WEAPONS[this.weaponId];
    if (def.category === 'grenades' || def.category === 'knife' || def.category === 'drone') return;
    const st = this.ammoMap[this.weaponId];
    if (!st || st.mag >= def.magSize || st.reserve <= 0 || this.reloadTimer > 0) return;
    if (this.cheat.unlocked && this.cheat.instantReload) {
      const need = def.magSize - st.mag;
      const take = Math.min(need, st.reserve);
      st.mag += take;
      st.reserve -= take;
      soundEngine.playReload();
      this.emitHud(true);
      return;
    }
    this.reloadTimer = def.reloadTime;
    this.scoped = false;
    soundEngine.playReload();
    this.emitHud(true);
  }

  private getEyePosition(): Vec3 {
    return {
      x: this.player.x,
      y: this.player.y + (this.player.crouching ? EYE_CROUCH_HEIGHT : EYE_HEIGHT),
      z: this.player.z,
    };
  }

  private getLookDir(yaw: number, pitch: number): Vec3 {
    _euler.set(pitch, yaw, 0, 'YXZ');
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();
    return { x: _dir.x, y: _dir.y, z: _dir.z };
  }

  private tryPrimaryAction() {
    if (!this.player.alive || this.fireTimer > 0 || this.reloadTimer > 0) return;
    if (this.gameMode === 'bomb' && this.freezeTimeLeft > 0) return;
    const def = WEAPONS[this.weaponId];

    if (def.id === 'drone_remote') {
      this.launchHomingDrone();
      this.fireTimer = 1 / def.fireRate;
      return;
    }

    if (def.category === 'grenades') {
      this.startGrenadeThrow(def.id as GrenadeType, 20.5, false);
      this.fireTimer = 0.68;
      return;
    }

    if (def.id === 'knife') {
      this.performKnifeSlash(false);
      this.fireTimer = 1 / def.fireRate;
      return;
    }

    const st = this.ammoMap[this.weaponId];
    if (!st || st.mag <= 0) {
      this.startReload();
      return;
    }

    if (!(this.cheat.unlocked && this.cheat.infiniteAmmo)) {
      st.mag -= 1;
    }
    const rapidMult = this.cheat.unlocked && this.cheat.rapidFire ? 2.2 : 1;
    this.fireTimer = 1 / (def.fireRate * rapidMult);
    this.muzzleFlashTimer = 0.055;
    const noRec = this.cheat.unlocked && (this.cheat.noRecoil || (this.cheat.aimbotEnabled && this.cheat.aimbotMode === 'silent'));
    this.shakeTrauma = Math.min(1, this.shakeTrauma + (noRec ? 0.02 : def.hasScope ? 0.36 : 0.14));
    soundEngine.playShot(def.id, false);

    // Eject pooled spinning brass shell casing from right ejection port (zero Vector3/Mesh churn)
    if (def.category === 'pistols' || def.category === 'midtier' || def.category === 'rifles') {
      const shell = this.shellPool.pop() ?? new THREE.Mesh(this.shellGeo, this.shellMat);
      shell.visible = true;
      _v1.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      _v2.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      _v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      shell.position.copy(this.camera.position).addScaledVector(_v3, 0.42).addScaledVector(_v1, 0.16).addScaledVector(_v2, -0.07);
      this.scene.add(shell);
      this.shells.push({
        mesh: shell,
        vx: _v1.x * (1.8 + Math.random() * 0.9) + _v2.x * 1.4,
        vy: _v1.y * 1.8 + _v2.y * (1.9 + Math.random() * 0.8),
        vz: _v1.z * (1.8 + Math.random() * 0.9) + _v2.z * 1.4,
        rx: 12 + Math.random() * 14,
        ry: 8 + Math.random() * 10,
        life: 0.9,
      });
      if (this.shells.length > 24) {
        const old = this.shells.shift()!;
        this.scene.remove(old.mesh);
        this.shellPool.push(old.mesh);
      }
    }

    const eye = this.getEyePosition();
    const speed = Math.hypot(this.player.vx, this.player.vz);
    const silentTarget =
      this.cheat.unlocked && this.cheat.aimbotEnabled && this.cheat.aimbotMode === 'silent'
        ? this.findAimbotTarget()
        : null;
    const spread =
      noRec || silentTarget
        ? 0
        : calculateWeaponSpread(def, speed, this.player.grounded, this.player.crouching, this.recoilAmount, this.scoped);

    if (!noRec) {
      this.recoilAmount = Math.min(def.recoilMax, this.recoilAmount + def.recoilPerShot);
      this.player.pitch = Math.min(1.45, this.player.pitch + def.recoilPerShot * 0.36);
    }

    const pellets = def.pellets ?? 1;
    for (let p = 0; p < pellets; p++) {
      let shotDir: Vec3;
      if (silentTarget) {
        const dx = silentTarget.point.x - eye.x;
        const dy = silentTarget.point.y - eye.y;
        const dz = silentTarget.point.z - eye.z;
        const dl = Math.max(0.001, Math.hypot(dx, dy, dz));
        shotDir = { x: dx / dl, y: dy / dl, z: dz / dl };
      } else {
        const yawOff = (Math.random() - 0.5) * spread * 2;
        const pitchOff = (Math.random() - 0.5) * spread * 2;
        shotDir = this.getLookDir(this.player.yaw + yawOff, this.player.pitch + pitchOff);
      }
      this.resolveBullet(eye, shotDir, def, this.localId, this.localTeam, true);
    }

    if (st.mag === 0 && st.reserve > 0) {
      this.startReload();
    }
    this.emitHud(true);
  }

  private startGrenadeThrow(type: GrenadeType, throwSpeed: number, underhand: boolean) {
    if (this.grenadeThrowState !== 'idle') return;
    if ((this.inventory.grenadeCounts[type] ?? 0) <= 0) {
      this.equipWeapon(this.inventory.primary ?? this.inventory.secondary);
      return;
    }
    this.inspectAnim = 0;
    this.grenadeThrowState = 'windup';
    this.grenadeThrowTimer = 0;
    this.grenadeThrowDuration = type === 'molotov' ? 0.3 : 0.27;
    this.grenadeThrowSpeed = throwSpeed;
    this.grenadeThrowType = type;
    this.grenadeUnderhand = underhand;
    if (type !== 'molotov') {
      soundEngine.playGrenadePinPull();
    } else {
      soundEngine.playKnifeDraw(false);
    }
  }

  private performKnifeSlash(heavy = false) {
    this.heavyStab = heavy;
    if (!heavy) {
      this.slashCombo = (this.slashCombo + 1) % 2;
    }
    this.slashAnim = 1.0;
    this.inspectAnim = 0;
    soundEngine.playShot('knife', false);
    this.spawnSlashTrail(heavy);
    const eye = this.getEyePosition();
    const dir = this.getLookDir(this.player.yaw, this.player.pitch);
    const maxRange = WEAPONS.knife.range + (heavy ? 0.45 : 0.2);

    let bestHit: { actor: ActorState; distance: number; backstab: boolean; headshot: boolean; point: Vec3 } | null = null;
    this.actors.forEach((actor) => {
      if (!actor.alive || actor.id === this.localId || actor.team === this.localTeam) return;
      if (actor.invulnerable || actor.inDroneMode) return;
      const res = checkMeleeConeHit(eye, dir, actor, maxRange, heavy ? 0.72 : 0.68);
      if (res && (!bestHit || res.distance < bestHit.distance)) {
        bestHit = { actor, ...res };
      }
    });

    if (bestHit) {
      const target = bestHit as { actor: ActorState; distance: number; backstab: boolean; headshot: boolean; point: Vec3 };
      const dmg = target.backstab ? 150 : heavy ? 85 : 55;
      const killed = target.actor.hp - dmg <= 0;
      soundEngine.playHit(target.backstab || target.headshot);
      this.hitMarkerTimer = 0.26;
      this.hitMarkerHeadshot = target.backstab || target.headshot;
      this.hitMarkerKill = killed;
      this.spawnSparks(target.point, target.backstab ? 0xffd43b : 0xe03131, heavy || target.backstab ? 16 : 10);
      this.pushDamagePopup(
        target.point,
        target.backstab ? `-${dmg} СПИНА` : `-${dmg}`,
        target.backstab ? '#fbbf24' : killed ? '#ff4d4f' : '#f8fafc',
        target.backstab,
      );
      this.damageActor(target.actor, dmg, target.backstab || target.headshot, 'knife', this.localId, this.localTeam, false);
      if (!target.actor.isBot) {
        this.sendWs({
          type: 'hit',
          victimId: target.actor.id,
          damage: dmg,
          headshot: target.backstab || target.headshot,
          weaponId: 'knife',
        });
      }
    }
  }

  private resolveBullet(
    origin: Vec3,
    dir: Vec3,
    def: (typeof WEAPONS)[WeaponId],
    shooterId: string,
    shooterTeam: Team,
    isLocal: boolean,
  ) {
    const wallHit = raycastWorld(origin, dir, def.range, this.currentBulletBoxes, this.currentMap.ramps);
    const maxDist = wallHit ? wallHit.distance : def.range;
    const actorHit = this.findClosestActorHit(origin, dir, maxDist, shooterId, shooterTeam);

    let hitPoint: Vec3 = wallHit
      ? wallHit.point
      : { x: origin.x + dir.x * def.range, y: origin.y + dir.y * def.range, z: origin.z + dir.z * def.range };

    if (actorHit) {
      hitPoint = actorHit.point;
      const { hpDamage } = computeBulletDamage(
        def,
        actorHit.distance,
        actorHit.headshot,
        actorHit.actor.armor,
        actorHit.actor.hasHelmet,
        actorHit.zone,
      );
      const willKill = actorHit.actor.hp - hpDamage <= 0;
      if (isLocal) {
        soundEngine.playHit(actorHit.headshot);
        this.hitMarkerTimer = willKill ? 0.34 : 0.24;
        this.hitMarkerHeadshot = actorHit.headshot;
        this.hitMarkerKill = willKill;
        const zoneTag = actorHit.headshot ? ' HS' : actorHit.zone === 'stomach' ? '' : actorHit.zone === 'legs' ? '' : '';
        this.pushDamagePopup(
          { x: hitPoint.x, y: hitPoint.y + 0.18, z: hitPoint.z },
          `-${hpDamage}${zoneTag}`,
          actorHit.headshot ? '#fbbf24' : willKill ? '#ff4d4f' : '#f8fafc',
          actorHit.headshot,
        );
      }
      this.spawnSparks(hitPoint, actorHit.headshot ? 0xffd43b : 0xd93829, actorHit.headshot ? 14 : 9);
      this.damageActor(actorHit.actor, hpDamage, actorHit.headshot, def.id, shooterId, shooterTeam, false);
      if (isLocal && !actorHit.actor.isBot) {
        this.sendWs({
          type: 'fire',
          origin,
          dir,
          weaponId: def.id,
          hitPlayerId: actorHit.actor.id,
          hitPoint,
          headshot: actorHit.headshot,
          damage: hpDamage,
        });
      }
    } else if (wallHit) {
      this.spawnSparks(wallHit.point, 0xf3d59c, 6);
      this.spawnBulletHoleDecal(wallHit.point, wallHit.normal);
      if (isLocal) {
        this.sendWs({ type: 'fire', origin, dir, weaponId: def.id, hitPoint });
      }
    }

    // Visual tracer beam from muzzle toward hitPoint
    const tracerOrigin = isLocal && this.viewRig
      ? this.viewRig.muzzlePoint.getWorldPosition(_v1).clone()
      : new THREE.Vector3(origin.x, origin.y - 0.15, origin.z);
    this.spawnTracer(tracerOrigin, hitPoint, def.hasScope ? 0xffe08a : 0xf7e3a6);
  }

  private findClosestActorHit(
    origin: Vec3,
    dir: Vec3,
    maxDist: number,
    shooterId: string,
    shooterTeam: Team,
  ): { actor: ActorState; distance: number; zone: HitZone; headshot: boolean; point: Vec3 } | null {
    let best: { actor: ActorState; distance: number; zone: HitZone; headshot: boolean; point: Vec3 } | null = null;
    let bestDist = maxDist;

    this.actors.forEach((actor) => {
      if (!actor.alive || actor.id === shooterId || actor.team === shooterTeam) return;
      if (actor.invulnerable || actor.inDroneMode) return;

      const padding = actor.isBot ? 0.04 : 0.065;
      const res = rayIntersectOperatorHitboxes(origin, dir, actor, bestDist, padding);
      if (res && res.distance < bestDist) {
        bestDist = res.distance;
        best = {
          actor,
          distance: res.distance,
          zone: res.zone,
          headshot: res.headshot,
          point: res.point,
        };
      }
    });
    return best;
  }

  private damageActor(
    actor: ActorState,
    damage: number,
    headshot: boolean,
    weaponId: WeaponId,
    attackerId: string,
    attackerTeam: Team,
    viaDrone: boolean,
  ) {
    if (!actor.alive || actor.invulnerable || actor.inDroneMode) return;
    actor.hp = Math.max(0, actor.hp - damage);
    actor.armor = Math.max(0, actor.armor - Math.round(damage * 0.2));
    actor.hitFlashTimer = 0.11;
    actor.flinchTimer = 0.2;

    if (actor.hp <= 0) {
      actor.alive = false;
      actor.deaths += 1;
      actor.deathTimer = 2.6;
      if (attackerId === this.localId) {
        this.killFlashTimer = 0.28;
      }
      const attackerName = attackerId === this.localId ? this.localName : (this.actors.get(attackerId)?.name ?? 'Ally');
      if (attackerId === this.localId) {
        this.player.kills += 1;
        this.hitstopTimer = 0.045;
        const elo = headshot ? 28 : viaDrone ? 32 : 18;
        this.lastEloDelta = elo;
        this.callbacks.onKillReward(elo, headshot);
        if (this.gameMode === 'bomb') {
          this.player.money = Math.min(MAX_MONEY, this.player.money + getKillReward(weaponId));
        }
        if (this.gameMode === 'gungame') {
          if (this.gunGameStep >= GUNGAME_LADDER.length - 1) {
            this.winnerTeam = this.localTeam;
            this.callbacks.onRoundWin(true, 95);
            this.setPhase('gameover');
            return;
          }
          this.gunGameStep += 1;
          const nextW = GUNGAME_LADDER[this.gunGameStep];
          this.inventory.primary = nextW === 'knife' ? null : nextW;
          this.ammoMap[nextW] = { mag: WEAPONS[nextW].magSize, reserve: WEAPONS[nextW].reserveAmmo };
          this.equipWeapon(nextW, true);
          this.showRoundBanner(`УРОВЕНЬ ${this.gunGameStep + 1}/${GUNGAME_LADDER.length}: ${WEAPONS[nextW].name}`);
        }
      } else {
        const atk = this.actors.get(attackerId);
        if (atk) {
          atk.kills += 1;
          if (atk.isBot && this.gameMode === 'bomb') {
            const curMoney = this.botMoney.get(atk.id) ?? BOMB_ROUND_START_MONEY;
            this.botMoney.set(atk.id, Math.min(MAX_MONEY, curMoney + getKillReward(weaponId)));
            if (Math.random() < 0.48) {
              this.maybeBotCallout(atk, 'kill', classifyMapZone(actor.x, actor.z, this.currentMap));
            }
          }
        }
      }

      // Drop C4 & weapon when bot dies in bomb mode
      if (this.gameMode === 'bomb') {
        if (actor.weaponId && actor.weaponId !== 'knife' && actor.weaponId !== 'drone_remote') {
          this.spawnDroppedWeapon(actor.weaponId, actor.x, actor.y + 1.0, actor.z, (Math.random() - 0.5) * 2.5, 2.2, (Math.random() - 0.5) * 2.5, actor.yaw);
        }
        if (this.bombState && this.bombState.status === 'carried' && this.bombState.carrierId === actor.id) {
          this.bombState.status = 'dropped';
          this.bombState.carrierId = null;
          this.bombState.x = actor.x;
          this.bombState.y = actor.y;
          this.bombState.z = actor.z;
          this.showRoundBanner('БОМБА C4 УРОНЕНА!');
        }
      } else {
        if (attackerTeam === 'CT') this.scoreCT += 1;
        else this.scoreT += 1;
      }

      this.pushKillFeed({
        id: `kf_${Date.now()}_${Math.random()}`,
        killer: attackerName,
        killerTeam: attackerTeam,
        victim: actor.name,
        victimTeam: actor.team,
        weapon: viaDrone ? 'FPV Дрон' : WEAPONS[weaponId].name,
        headshot,
        viaDrone,
        timestamp: performance.now(),
      });

      this.checkWinCondition();
    }
  }

  private damageLocalPlayer(damage: number, attackerName: string, attackerTeam: Team, weaponName: string) {
    // CRITICAL REQUIREMENT: Player character is 100% INVULNERABLE while transformed into FPV drone!
    if (this.cheat.droneModeActive || !this.player.alive) return;
    this.player.hp = Math.max(0, this.player.hp - damage);
    this.player.armor = Math.max(0, this.player.armor - Math.round(damage * 0.22));
    this.damageVignette = Math.min(1, this.damageVignette + 0.65);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);

    if (this.player.hp <= 0) {
      this.player.alive = false;
      this.player.deaths += 1;
      this.player.respawnTimer = 2.5;
      if (this.gameMode === 'bomb') {
        if (this.inventory.primary) {
          this.dropWeaponFromPlayer(this.inventory.primary);
          this.inventory.primary = null;
        }
        if (this.bombState && this.bombState.status === 'carried' && this.bombState.carrierId === this.localId) {
          this.bombState.status = 'dropped';
          this.bombState.carrierId = null;
          this.bombState.x = this.player.x;
          this.bombState.y = this.player.y;
          this.bombState.z = this.player.z;
          this.showRoundBanner('БОМБА C4 УРОНЕНА!');
        }
      } else {
        if (attackerTeam === 'CT') this.scoreCT += 1;
        else this.scoreT += 1;
      }
      this.pushKillFeed({
        id: `kf_${Date.now()}_${Math.random()}`,
        killer: attackerName,
        killerTeam: attackerTeam,
        victim: this.localName,
        victimTeam: this.localTeam,
        weapon: weaponName,
        headshot: false,
        timestamp: performance.now(),
      });
      this.checkWinCondition();
    }
  }

  private checkWinCondition() {
    if (this.gameMode === 'bomb') {
      const aliveCT = this.countAlive('CT');
      const aliveT = this.countAlive('T');
      const outcome = evaluateBombRoundWinner(
        aliveCT,
        aliveT,
        this.bombState?.status ?? null,
        this.roundEndTimer,
      );
      if (outcome === 'CT') {
        this.endBombRound('CT', 'elim');
      } else if (outcome === 'T') {
        this.endBombRound('T', 'elim');
      } else if (outcome === 'defuse_needed' && !this.postPlantElimNotified) {
        this.postPlantElimNotified = true;
        this.showRoundBanner('ВСЕ T УНИЧТОЖЕНЫ · ОБЕЗВРЕДЬТЕ C4 [E]');
      }
      return;
    }
    if (this.scoreCT >= 15 || this.scoreT >= 15) {
      const winner: Team = this.scoreCT >= 15 ? 'CT' : 'T';
      this.winnerTeam = winner;
      const won = winner === this.localTeam;
      const delta = won ? 65 : -15;
      this.lastEloDelta = delta;
      this.callbacks.onRoundWin(won, delta);
      this.setPhase('gameover');
    }
  }

  private throwGrenade(type: GrenadeType, throwSpeed: number, fromActor?: ActorState, pitchOverride?: number) {
    const isLocal = !fromActor;
    if (isLocal) {
      const count = this.inventory.grenadeCounts[type] ?? 0;
      if (count <= 0) {
        this.equipWeapon(this.inventory.primary ?? this.inventory.secondary);
        return;
      }
    }
    const origin = fromActor
      ? { x: fromActor.x, y: fromActor.y + 1.45, z: fromActor.z }
      : this.getEyePosition();
    const dir = fromActor
      ? this.getLookDir(fromActor.yaw, pitchOverride ?? 0.22)
      : this.getLookDir(this.player.yaw, Math.max(-0.9, this.player.pitch + 0.14));

    const vel: Vec3 = {
      x: dir.x * throwSpeed + (isLocal ? this.player.vx * 0.25 : 0),
      y: dir.y * throwSpeed + 2.8,
      z: dir.z * throwSpeed + (isLocal ? this.player.vz * 0.25 : 0),
    };
    const startPos: Vec3 = {
      x: origin.x + dir.x * 0.65,
      y: origin.y + dir.y * 0.4,
      z: origin.z + dir.z * 0.65,
    };

    const fuse = type === 'hegrenade' ? 1.8 : type === 'flashbang' ? 1.35 : type === 'smokegrenade' ? 1.65 : 1.15;
    const traj = predictGrenadeTrajectory(startPos, vel, fuse + 0.4, 0.06, this.currentSolidBoxes, this.currentMap.ramps, this.currentMap.floorY);

    const g: ActiveGrenade = {
      id: `g_${Date.now()}_${Math.random()}`,
      ownerId: fromActor ? fromActor.id : this.localId,
      ownerTeam: fromActor ? fromActor.team : this.localTeam,
      type,
      x: startPos.x,
      y: startPos.y,
      z: startPos.z,
      vx: vel.x,
      vy: vel.y,
      vz: vel.z,
      fuse,
      maxFuse: fuse,
      bounces: 0,
      detonated: false,
      effectTimer: 0,
      trajectory: traj,
    };

    this.addGrenade(g);
    soundEngine.playGrenadeBounce();

    if (isLocal) {
      this.sendWs({ type: 'grenade', grenade: g });
      const nextCount = Math.max(0, (this.inventory.grenadeCounts[type] ?? 1) - 1);
      this.inventory.grenadeCounts[type] = nextCount;
      this.syncGrenadeList();
      this.emitHud(true);
    }
  }

  private addGrenade(g: ActiveGrenade) {
    if (this.grenadeMeshes.has(g.id)) return;
    this.grenades.push(g);
    const mesh = buildGrenadeMesh(g.type);
    mesh.position.set(g.x, g.y, g.z);
    this.scene.add(mesh);
    this.grenadeMeshes.set(g.id, mesh);
  }

  private launchHomingDrone() {
    soundEngine.playDroneLaunch();
    const eye = this.getEyePosition();
    const dir = this.getLookDir(this.player.yaw, this.player.pitch);
    const targetId = this.findDroneLockTarget();

    const drone: ActiveDrone = {
      id: `dr_${Date.now()}_${Math.random()}`,
      ownerId: this.localId,
      ownerTeam: this.localTeam,
      targetId,
      x: eye.x + dir.x * 1.1,
      y: eye.y + 0.25,
      z: eye.z + dir.z * 1.1,
      vx: dir.x * 18,
      vy: dir.y * 10 + 3,
      vz: dir.z * 18,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      isControlled: false,
      alive: true,
      life: 10,
    };
    this.addDrone(drone);
    this.sendWs({ type: 'drone:launch', drone });
    this.showRoundBanner(targetId ? `ДРОН ЗАПУЩЕН → ${this.actors.get(targetId)?.name ?? 'ЦЕЛЬ'}` : 'ДРОН ЗАПУЩЕН');
  }

  private addDrone(drone: ActiveDrone) {
    if (this.droneRigs.has(drone.id)) return;
    this.drones.push(drone);
    const rig = buildDroneModel(drone.isControlled);
    rig.root.position.set(drone.x, drone.y, drone.z);
    this.scene.add(rig.root);
    this.droneRigs.set(drone.id, rig);
  }

  private detonateDrone(drone: ActiveDrone) {
    if (!drone.alive) return;
    drone.alive = false;
    soundEngine.playExplosion();
    this.spawnExplosionVisual({ x: drone.x, y: drone.y, z: drone.z }, 1.25);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.6);

    const radius = 8.2;
    const maxDamage = 135;
    this.actors.forEach((actor) => {
      if (!actor.alive || actor.team === drone.ownerTeam) return;
      const dmg = computeExplosionDamage(drone, { x: actor.x, y: actor.y + 1, z: actor.z }, radius, maxDamage);
      if (dmg > 0) {
        this.damageActor(actor, dmg, false, 'drone_remote', drone.ownerId, drone.ownerTeam, true);
      }
    });

    if (drone.ownerId === this.localId) {
      this.sendWs({ type: 'drone:explode', x: drone.x, y: drone.y, z: drone.z, radius, maxDamage });
    }

    if (drone.isControlled) {
      this.exitDroneMode(true);
    } else {
      const rig = this.droneRigs.get(drone.id);
      if (rig) {
        this.scene.remove(rig.root);
        this.droneRigs.delete(drone.id);
      }
    }
  }

  private findDroneLockTarget(): string | null {
    const eye = this.getEyePosition();
    const look = this.getLookDir(this.player.yaw, this.player.pitch);
    let bestId: string | null = null;
    let bestDot = 0.86; // ~30 deg cone

    this.actors.forEach((actor) => {
      if (!actor.alive || actor.team === this.localTeam || actor.invulnerable || actor.inDroneMode) return;
      const dx = actor.x - eye.x;
      const dy = actor.y + 1.15 - eye.y;
      const dz = actor.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 95 || dist < 0.5) return;
      const dot = (dx * look.x + dy * look.y + dz * look.z) / dist;
      if (dot > bestDot) {
        bestDot = dot;
        bestId = actor.id;
      }
    });
    return bestId;
  }

  private pushDamagePopup(pos: Vec3, text: string, color: string, headshot: boolean) {
    this.damagePopups.push({
      id: this.popupIdSeq++,
      worldPos: { x: pos.x, y: pos.y, z: pos.z },
      text,
      color,
      life: 0.78,
      maxLife: 0.78,
      headshot,
    });
    if (this.damagePopups.length > 10) this.damagePopups.shift();
  }

  private getSparkMat(color: number): THREE.MeshBasicMaterial {
    let mat = this.sparkMatCache.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color });
      this.sparkMatCache.set(color, mat);
    }
    return mat;
  }

  private spawnBulletHoleDecal(pos: Vec3, normal: Vec3) {
    if (!this.bulletHoleMat) {
      const dt = getDetailTextures();
      this.bulletHoleMat = new THREE.MeshBasicMaterial({
        map: dt.bulletHoleDecal,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    }
    const mesh = new THREE.Mesh(this.bulletHoleGeo, this.bulletHoleMat);
    mesh.position.set(pos.x + normal.x * 0.025, pos.y + normal.y * 0.025, pos.z + normal.z * 0.025);
    mesh.lookAt(pos.x + normal.x * 2, pos.y + normal.y * 2, pos.z + normal.z * 2);
    this.scene.add(mesh);
    this.decals.push(mesh);
    if (this.decals.length > 48) {
      const old = this.decals.shift()!;
      this.scene.remove(old);
    }
  }

  private spawnScorchDecal(pos: Vec3, radius: number) {
    if (!this.scorchMat) {
      const dt = getDetailTextures();
      this.scorchMat = new THREE.MeshBasicMaterial({
        map: dt.scorchDecal,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    }
    const mesh = new THREE.Mesh(this.scorchGeo, this.scorchMat);
    mesh.scale.set(radius * 2, radius * 2, 1);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.03, pos.y + 0.03), pos.z);
    this.scene.add(mesh);
    this.decals.push(mesh);
    if (this.decals.length > 48) {
      const old = this.decals.shift()!;
      this.scene.remove(old);
    }
  }

  private spawnShockwave(pos: Vec3, color: number, maxLife: number, expandRate: number) {
    const ring = new THREE.Mesh(
      this.shockwaveGeo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.18, pos.y + 0.15), pos.z);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, life: maxLife, maxLife, expandRate });
  }

  private acquirePooledLight(owner: string | null, pos: Vec3, color: number, intensity: number, distance: number, life: number): PooledLight | null {
    // Prefer an idle slot; otherwise steal the shortest-remaining non-molotov slot (or slot 0)
    let slot = this.lightPool.find((p) => p.life <= 0 && p.owner === null);
    if (!slot) {
      slot = this.lightPool.reduce((best, cur) => (cur.life < best.life ? cur : best), this.lightPool[0]);
    }
    if (!slot) return null;
    slot.owner = owner;
    slot.light.color.setHex(color);
    slot.light.position.set(pos.x, pos.y + 0.6, pos.z);
    slot.light.distance = distance;
    slot.light.intensity = intensity;
    slot.peakIntensity = intensity;
    slot.life = life;
    slot.maxLife = life;
    return slot;
  }

  private spawnDynamicLight(pos: Vec3, color: number, intensity: number, distance: number, life: number) {
    this.acquirePooledLight(null, pos, color, intensity, distance, life);
  }

  private spawnSlashTrail(heavy: boolean) {
    const dt = getDetailTextures();
    const mat = new THREE.MeshBasicMaterial({
      map: dt.slashTrailTex,
      color: heavy ? 0xfbbf24 : 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.slashTrailGeo, mat);
    mesh.scale.set(heavy ? 0.9 : 1.05, heavy ? 0.16 : 0.2, 1);
    mesh.position.set(0.05, -0.02, -0.82);
    mesh.rotation.z = heavy ? -0.95 : -0.35;
    this.camera.add(mesh);
    this.slashTrails.push({ mesh, life: 0.16, maxLife: 0.16 });
  }

  private spawnExplosionVisual(pos: Vec3, scale = 1) {
    const dt = getDetailTextures();
    // Charred scorch crater + shockwave ring + warm pooled flash light (zero shader recompile!)
    this.spawnScorchDecal(pos, 2.8 * scale);
    this.spawnShockwave(pos, 0xffaa33, 0.42, 16 * scale);
    this.spawnDynamicLight(pos, 0xff8c1a, 14 * scale, 18, 0.38);

    // Rising billowing dark smoke cloud puffs
    for (let i = 0; i < 6; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: dt.smokePuff,
        color: i % 2 === 0 ? 0x4b4640 : 0x2f2b27,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.set(pos.x + (Math.random() - 0.5) * 1.4, pos.y + 0.5, pos.z + (Math.random() - 0.5) * 1.4);
      sp.scale.setScalar((2.4 + Math.random() * 1.6) * scale);
      this.scene.add(sp);
      this.particles.push({
        mesh: sp as unknown as THREE.Mesh,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 1.8 + Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 2.2,
        life: 1.0 + Math.random() * 0.6,
        maxLife: 1.6,
        gravity: -0.6,
        scaleRate: 1.4,
      });
    }

    // Big fiery shockwave burst + hot debris shrapnel sparks (shared cached materials!)
    const colors = [0xffb703, 0xff5a1f, 0x3b332f, 0xffe699];
    for (let i = 0; i < 24; i++) {
      const c = colors[i % colors.length];
      const m = new THREE.Mesh(this.particleGeo, this.getSparkMat(c));
      m.position.set(pos.x, pos.y + 0.15, pos.z);
      const s = (0.85 + Math.random() * 1.35) * scale;
      m.scale.set(s, s, s);
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = (4 + Math.random() * 12) * scale;
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * 9.5 * scale,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        gravity: 15,
        scaleRate: -1.1,
      });
    }
  }

  private spawnSparks(pos: Vec3, color: number, count: number) {
    const mat = this.getSparkMat(color);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(pos.x, pos.y, pos.z);
      m.scale.setScalar(0.5);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6,
        vy: 1.5 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 6,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        gravity: 14,
        scaleRate: -0.9,
      });
    }
  }

  private spawnTracer(start: Vec3, end: Vec3, color: number) {
    const arr = new Float32Array([start.x, start.y, start.z, end.x, end.y, end.z]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08, maxLife: 0.08 });
  }

  private pushKillFeed(entry: KillFeedEntry) {
    this.killFeed.unshift(entry);
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private showRoundBanner(text: string) {
    this.roundBanner = text;
    this.roundBannerTimer = 2.8;
  }

  public setChatOpen(open: boolean) {
    this.chatOpen = open;
    if (open) {
      this.keys.clear();
      this.mouseDown = false;
      this.exitPointerLock();
    } else if (this.phase === 'playing' && !this.modalOpen) {
      this.requestPointerLock();
    }
    this.emitHud(true);
  }

  public sendChatMessage(rawText: string) {
    const text = rawText.trim().slice(0, 140);
    if (!text) return;
    this.pushChat(this.localName, this.localTeam, text, false);
    this.sendWs({ type: 'chat', text });
    this.emitHud(true);
  }

  private pushChat(sender: string, team: Team, text: string, isBot = false) {
    this.chatMessages.push({
      id: `chat_${this.chatIdSeq++}`,
      sender,
      team,
      text,
      isBot,
      timestamp: Date.now(),
    });
    if (this.chatMessages.length > 24) this.chatMessages.shift();
  }

  private maybeBotCallout(bot: ActorState, kind: BotCalloutKind, zone: string) {
    const teamOnly =
      kind === 'buy' ||
      kind === 'smoke' ||
      kind === 'flash' ||
      kind === 'molotov' ||
      kind === 'he' ||
      kind === 'spot' ||
      kind === 'defusing' ||
      kind === 'planting' ||
      kind === 'rotate' ||
      kind === 'carry' ||
      kind === 'eco';
    if (bot.team !== this.localTeam) {
      if (teamOnly) return;
      if (kind !== 'roundWin' && kind !== 'roundLose' && kind !== 'planted' && Math.random() > 0.35) return;
    }
    const cd = this.botCalloutCooldown.get(`${bot.id}_${kind}`) ?? 0;
    if (this.elapsedTime < cd) return;
    const cooldownSec = kind === 'spot' ? 11 : kind === 'buy' ? 9 : 6;
    this.botCalloutCooldown.set(`${bot.id}_${kind}`, this.elapsedTime + cooldownSec);
    this.pushChat(bot.name, bot.team, pickBotCallout(kind, zone), true);
  }

  public dropActiveWeapon() {
    const w = this.weaponId;
    const def = WEAPONS[w];
    if (!def || def.category === 'knife' || def.category === 'grenades' || def.category === 'drone') return;
    this.dropWeaponFromPlayer(w);
    if (def.slot === 1) {
      this.inventory.primary = null;
      this.equipWeapon(this.inventory.secondary || 'knife');
    } else if (def.slot === 2) {
      this.inventory.secondary = 'knife';
      this.equipWeapon(this.inventory.primary || 'knife');
    }
    this.emitHud(true);
  }

  private dropWeaponFromPlayer(weaponId: WeaponId) {
    const def = WEAPONS[weaponId];
    if (!def || weaponId === 'knife' || def.category === 'grenades' || def.category === 'drone') return;
    const dir = this.getLookDir(this.player.yaw, 0);
    const ammo = this.ammoMap[weaponId] ?? { mag: def.magSize, reserve: def.reserveAmmo };
    this.spawnDroppedWeapon(
      weaponId,
      this.player.x + dir.x * 0.9,
      this.player.y + 1.15,
      this.player.z + dir.z * 0.9,
      dir.x * 5.2 + this.player.vx * 0.35,
      2.6,
      dir.z * 5.2 + this.player.vz * 0.35,
      this.player.yaw,
      ammo.mag,
      ammo.reserve,
    );
    soundEngine.playWeaponDrop();
  }

  private spawnDroppedWeapon(
    weaponId: WeaponId,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    yaw: number,
    mag?: number,
    reserve?: number,
  ) {
    const def = WEAPONS[weaponId];
    if (!def || weaponId === 'knife') return;
    const id = `drop_${this.dropIdSeq++}`;
    const dw: DroppedWeapon = {
      id,
      weaponId,
      mag: mag ?? def.magSize,
      reserve: reserve ?? def.reserveAmmo,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      yaw,
    };
    this.droppedWeapons.push(dw);
    const mesh = buildDroppedWeaponMesh(weaponId, getSkinById(this.equippedSkins[weaponId]));
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);
    this.droppedMeshes.set(id, mesh);
    if (this.droppedWeapons.length > 18) {
      const oldest = this.droppedWeapons.shift();
      if (oldest) {
        const oldMesh = this.droppedMeshes.get(oldest.id);
        if (oldMesh) this.scene.remove(oldMesh);
        this.droppedMeshes.delete(oldest.id);
      }
    }
  }

  private clearDroppedWeapons() {
    this.droppedMeshes.forEach((m) => this.scene.remove(m));
    this.droppedMeshes.clear();
    this.droppedWeapons = [];
    this.nearbyWeaponPickup = null;
  }

  private pickupWeaponById(id: string, allowSwap: boolean) {
    const idx = this.droppedWeapons.findIndex((d) => d.id === id);
    if (idx < 0) return;
    const dw = this.droppedWeapons[idx];
    const def = WEAPONS[dw.weaponId];
    if (!def) return;

    if (def.slot === 1) {
      if (this.inventory.primary && !allowSwap) return;
      if (this.inventory.primary && this.inventory.primary !== 'knife') {
        this.dropWeaponFromPlayer(this.inventory.primary);
      }
      this.inventory.primary = dw.weaponId;
    } else if (def.slot === 2) {
      if (this.inventory.secondary !== 'knife' && !allowSwap) return;
      if (this.inventory.secondary && this.inventory.secondary !== 'knife') {
        this.dropWeaponFromPlayer(this.inventory.secondary);
      }
      this.inventory.secondary = dw.weaponId;
    } else {
      return;
    }

    this.ammoMap[dw.weaponId] = { mag: dw.mag, reserve: dw.reserve };
    const mesh = this.droppedMeshes.get(dw.id);
    if (mesh) {
      this.scene.remove(mesh);
      this.droppedMeshes.delete(dw.id);
    }
    this.droppedWeapons.splice(idx, 1);
    this.nearbyWeaponPickup = null;
    soundEngine.playWeaponPickup();
    this.equipWeapon(dw.weaponId, true);
  }

  private clearBomb() {
    if (this.bombMesh) {
      this.scene.remove(this.bombMesh);
      this.bombMesh = null;
      this.bombLed = null;
      this.bombRing = null;
    }
    this.bombState = null;
    this.bombBeepTimer = 0;
  }

  private setupBombForRound() {
    this.clearBomb();
    const tList: string[] = [];
    if (this.localTeam === 'T' && this.player.alive) tList.push(this.localId);
    this.actors.forEach((a) => {
      if (a.team === 'T' && a.alive) tList.push(a.id);
    });
    const carrierId = tList.length > 0 ? tList[Math.floor(Math.random() * tList.length)] : null;
    this.bombTargetSite = Math.random() < 0.5 ? 'A' : 'B';
    const cPos = carrierId === this.localId
      ? { x: this.player.x, y: this.player.y, z: this.player.z }
      : carrierId && this.actors.get(carrierId)
        ? { x: this.actors.get(carrierId)!.x, y: this.actors.get(carrierId)!.y, z: this.actors.get(carrierId)!.z }
        : { x: 0, y: 0, z: 22 };
    this.bombState = {
      status: 'carried',
      carrierId,
      x: cPos.x,
      y: cPos.y,
      z: cPos.z,
      site: null,
      timer: BOMB_TIMER_SECONDS,
      maxTimer: BOMB_TIMER_SECONDS,
      plantProgress: 0,
      defuseProgress: 0,
      isDefusing: false,
    };
    const model = buildC4BombModel();
    this.bombMesh = model.group;
    this.bombLed = model.led;
    this.bombRing = model.ring;
    this.bombMesh.visible = false;
    this.scene.add(this.bombMesh);
    this.plantBonusGiven = false;
    this.postPlantElimNotified = false;
    this.bombBeepTimer = 1.0;

    if (carrierId && carrierId !== this.localId) {
      const bot = this.actors.get(carrierId);
      if (bot) this.maybeBotCallout(bot, 'carry', this.bombTargetSite);
    } else if (carrierId === this.localId) {
      this.showRoundBanner('У ВАС БОМБА C4 — ПЛЭНТ A ИЛИ B [E]');
    }
  }

  private countAlive(team: Team): number {
    let n = 0;
    if (this.localTeam === team && this.player.alive && this.player.hp > 0) n += 1;
    this.actors.forEach((a) => {
      if (a.team === team && a.alive && a.hp > 0) n += 1;
    });
    return n;
  }

  private endBombRound(winner: Team, reason: 'elim' | 'bomb' | 'defuse' | 'time') {
    if (this.roundEndTimer > 0) return;
    if (winner === 'CT') {
      this.scoreCT += 1;
      this.lossStreakCT = 0;
      this.lossStreakT = Math.min(4, this.lossStreakT + 1);
    } else {
      this.scoreT += 1;
      this.lossStreakT = 0;
      this.lossStreakCT = Math.min(4, this.lossStreakCT + 1);
    }

    const won = winner === this.localTeam;
    const winReward = getRoundWinReward(reason);
    const lossStreak = this.localTeam === 'CT' ? this.lossStreakCT : this.lossStreakT;
    let delta = won ? winReward : getLossBonus(Math.max(0, lossStreak - 1));
    if (!won && this.localTeam === 'T' && this.plantBonusGiven) {
      delta += 800; // CS2 post-plant T bonus
    }
    this.player.money = Math.min(MAX_MONEY, this.player.money + delta);

    // CS2 round-end economy & surviving gear persistence for ALL 5v5 bots
    this.actors.forEach((bot) => {
      if (!bot.isBot) return;
      const botWon = winner === bot.team;
      const botStreak = bot.team === 'CT' ? this.lossStreakCT : this.lossStreakT;
      let botDelta = botWon ? winReward : getLossBonus(Math.max(0, botStreak - 1));
      if (!botWon && bot.team === 'T' && this.plantBonusGiven) {
        botDelta += 800;
      }
      const curMoney = this.botMoney.get(bot.id) ?? BOMB_ROUND_START_MONEY;
      this.botMoney.set(bot.id, Math.min(MAX_MONEY, curMoney + botDelta));

      if (bot.alive) {
        this.botSavedGear.set(bot.id, {
          weaponId: bot.weaponId,
          armor: bot.armor,
          hasHelmet: bot.hasHelmet,
          hasKit: this.botHasKit.get(bot.id) ?? false,
          grenades: [...(this.botGrenades.get(bot.id) ?? [])],
        });
      } else {
        this.botSavedGear.delete(bot.id);
      }
    });

    const reasonText =
      reason === 'bomb'
        ? 'C4 ВЗОРВАЛАСЬ'
        : reason === 'defuse'
          ? 'БОМБА ОБЕЗВРЕЖЕНА'
          : reason === 'time'
            ? 'ВРЕМЯ ВЫШЛО'
            : 'КОМАНДА УНИЧТОЖЕНА';
    this.showRoundBanner(`${winner} ПОБЕДИЛИ · ${reasonText} (+$${delta})`);
    this.roundEndTimer = 4.2;

    const allies = Array.from(this.actors.values()).filter((a) => a.isBot && a.team === this.localTeam);
    if (allies.length > 0) {
      const speaker = allies[Math.floor(Math.random() * allies.length)];
      this.maybeBotCallout(speaker, won ? 'roundWin' : 'roundLose', this.bombTargetSite);
      if (!won && this.player.money < 2400) {
        this.maybeBotCallout(speaker, 'eco', '');
      }
    }

    if (this.scoreCT >= BOMB_MAX_ROUNDS || this.scoreT >= BOMB_MAX_ROUNDS) {
      this.winnerTeam = this.scoreCT >= BOMB_MAX_ROUNDS ? 'CT' : 'T';
      const matchWon = this.winnerTeam === this.localTeam;
      this.lastEloDelta = matchWon ? 80 : -20;
      this.callbacks.onRoundWin(matchWon, this.lastEloDelta);
      window.setTimeout(() => {
        if (!this.disposed && this.gameMode === 'bomb') this.setPhase('gameover');
      }, 2400);
    }
    this.emitHud(true);
  }

  private startNextBombRound() {
    this.roundNumber += 1;
    this.roundTimeLeft = 115;
    this.freezeTimeLeft = BOMB_FREEZE_TIME;
    this.buyTimeLeft = 45;
    this.roundEndTimer = 0;
    this.postPlantElimNotified = false;
    this.clearDroppedWeapons();
    const keepGear = this.player.alive;
    this.clearBots();
    if (this.botsEnabled) this.seedInitialBots();
    this.applyModeLoadout(keepGear);
    this.respawnLocal();
    if (this.wsConnected && this.ws?.readyState === WebSocket.OPEN) {
      this.sendWs({ type: 'respawn_request' });
    }
    this.setupBombForRound();
    this.showRoundBanner(`РАУНД ${this.roundNumber} · ЗАКУПКА ${BOMB_FREEZE_TIME}с · $${this.player.money}`);
    this.emitHud(true);
  }

  private updateDroppedWeaponsAndBomb(dt: number) {
    // Dropped weapon physics + auto-pickup (empty slot) + [E] pickup prompt
    let nearest: { id: string; weaponId: WeaponId; name: string; dist: number } | null = null;
    for (let i = this.droppedWeapons.length - 1; i >= 0; i--) {
      const dw = this.droppedWeapons[i];
      let floorY = this.currentMap.floorY;
      for (const r of this.currentMap.ramps) {
        const ry = getRampSurfaceY(r, dw.x, dw.z, 0.05);
        if (ry !== null && ry > floorY && ry <= dw.y + 0.5) floorY = ry;
      }
      for (const b of this.currentSolidBoxes) {
        if (b.kind === 'floor' && Math.abs(dw.x - b.x) <= b.w * 0.5 && Math.abs(dw.z - b.z) <= b.d * 0.5) {
          const top = b.y + b.h;
          if (top > floorY && top <= dw.y + 0.5) floorY = top;
        }
      }
      floorY += 0.08;
      if (dw.y > floorY + 0.01 || Math.abs(dw.vy) > 0.05) {
        dw.vy -= 18 * dt;
        dw.x += dw.vx * dt;
        dw.y += dw.vy * dt;
        dw.z += dw.vz * dt;
        dw.vx *= Math.pow(0.25, dt);
        dw.vz *= Math.pow(0.25, dt);
        if (dw.y <= floorY) {
          dw.y = floorY;
          dw.vy = Math.abs(dw.vy) > 1.4 ? -dw.vy * 0.25 : 0;
          dw.vx *= 0.45;
          dw.vz *= 0.45;
        }
      }
      const mesh = this.droppedMeshes.get(dw.id);
      if (mesh) {
        mesh.position.set(dw.x, dw.y, dw.z);
        mesh.rotation.y = dw.yaw + Math.sin(this.elapsedTime * 1.4 + i) * 0.08;
      }

      if (this.player.alive && !this.cheat.droneModeActive) {
        const d = Math.hypot(this.player.x - dw.x, this.player.z - dw.z);
        if (d < 2.25 && Math.abs(this.player.y - dw.y) < 1.8) {
          const def = WEAPONS[dw.weaponId];
          const slotEmpty =
            (def.slot === 1 && !this.inventory.primary) ||
            (def.slot === 2 && this.inventory.secondary === 'knife');
          if (slotEmpty && d < 1.45) {
            this.pickupWeaponById(dw.id, false);
            continue;
          }
          if (!nearest || d < nearest.dist) {
            nearest = { id: dw.id, weaponId: dw.weaponId, name: def.name, dist: d };
          }
        }
      }
    }
    this.nearbyWeaponPickup = nearest ? { id: nearest.id, weaponId: nearest.weaponId, name: nearest.name } : null;

    // Bomb state machine (5v5 Bomb Defusal)
    if (this.gameMode !== 'bomb' || !this.bombState) return;
    const bs = this.bombState;
    const sites = getBombSites(this.currentMap);

    if (bs.status === 'carried') {
      if (this.bombMesh) this.bombMesh.visible = false;
      if (bs.carrierId === this.localId && this.player.alive) {
        bs.x = this.player.x;
        bs.y = this.player.y;
        bs.z = this.player.z;
        const dA = Math.hypot(this.player.x - sites.A.x, this.player.z - sites.A.z);
        const dB = Math.hypot(this.player.x - sites.B.x, this.player.z - sites.B.z);
        const nearSite: 'A' | 'B' | null = dA < 5.5 ? 'A' : dB < 5.5 ? 'B' : null;
        if (nearSite && this.keys.has('KeyE') && !this.chatOpen && !this.modalOpen) {
          bs.plantProgress += dt / BOMB_PLANT_TIME;
          if (bs.plantProgress >= 1) {
            this.plantBomb(nearSite, this.player.x, this.player.y, this.player.z, this.localId);
          }
        } else {
          bs.plantProgress = Math.max(0, bs.plantProgress - dt * 1.5);
        }
      } else if (bs.carrierId) {
        const carrier = this.actors.get(bs.carrierId);
        if (carrier && carrier.alive) {
          bs.x = carrier.x;
          bs.y = carrier.y;
          bs.z = carrier.z;
        }
      }
    } else if (bs.status === 'dropped') {
      if (this.bombMesh) {
        this.bombMesh.visible = true;
        this.bombMesh.position.set(bs.x, bs.y + 0.05, bs.z);
      }
      if (this.localTeam === 'T' && this.player.alive && Math.hypot(this.player.x - bs.x, this.player.z - bs.z) < 1.8) {
        bs.status = 'carried';
        bs.carrierId = this.localId;
        soundEngine.playWeaponPickup();
        this.showRoundBanner('ВЫ ПОДОБРАЛИ C4!');
      } else {
        this.actors.forEach((a) => {
          if (bs.status === 'dropped' && a.team === 'T' && a.alive && Math.hypot(a.x - bs.x, a.z - bs.z) < 1.8) {
            bs.status = 'carried';
            bs.carrierId = a.id;
            this.maybeBotCallout(a, 'carry', this.bombTargetSite);
          }
        });
      }
    } else if (bs.status === 'planted') {
      if (this.bombMesh) {
        this.bombMesh.visible = true;
        this.bombMesh.position.set(bs.x, bs.y + 0.02, bs.z);
      }
      bs.timer = Math.max(0, bs.timer - dt);
      const urgency = 1 - bs.timer / bs.maxTimer;
      const beepInterval = Math.max(0.11, 1.0 - urgency * 0.88);
      this.bombBeepTimer -= dt;
      if (this.bombBeepTimer <= 0) {
        this.bombBeepTimer = beepInterval;
        soundEngine.playBombBeep(urgency);
        if (this.bombLed) {
          const mat = this.bombLed.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 4.2;
          window.setTimeout(() => {
            if (this.bombLed) (this.bombLed.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
          }, 90);
        }
      }
      if (this.bombRing) {
        const pulse = 1 + Math.sin(this.elapsedTime * (4 + urgency * 14)) * 0.22;
        this.bombRing.scale.set(pulse, pulse, 1);
      }

      // Check local CT defuse
      bs.isDefusing = false;
      if (this.localTeam === 'CT' && this.player.alive && this.keys.has('KeyE') && !this.chatOpen && !this.modalOpen) {
        const dBomb = Math.hypot(this.player.x - bs.x, this.player.z - bs.z);
        if (dBomb < 3.4) {
          bs.isDefusing = true;
          const dur = this.player.hasDefuseKit ? BOMB_DEFUSE_TIME_KIT : BOMB_DEFUSE_TIME_NO_KIT;
          bs.defuseProgress += dt / dur;
          if (bs.defuseProgress >= 1) {
            bs.status = 'defused';
            this.player.money = Math.min(MAX_MONEY, this.player.money + 300);
            soundEngine.playBombDefuse();
            this.endBombRound('CT', 'defuse');
            return;
          }
        }
      }
      if (!bs.isDefusing) {
        let botNear = false;
        for (const a of this.actors.values()) {
          if (a.isBot && a.team === 'CT' && a.alive && Math.hypot(a.x - bs.x, a.z - bs.z) < 2.6) {
            botNear = true;
            break;
          }
        }
        if (!botNear) {
          bs.defuseProgress = Math.max(0, bs.defuseProgress - dt * 0.8);
        }
      }

      if (bs.timer <= 0) {
        bs.status = 'exploded';
        soundEngine.playExplosion();
        this.spawnExplosionVisual({ x: bs.x, y: bs.y + 0.8, z: bs.z }, 2.6);
        const dmgP = computeExplosionDamage({ x: bs.x, y: bs.y + 1, z: bs.z }, { x: this.player.x, y: this.player.y + 1, z: this.player.z }, 16, 180);
        if (dmgP > 0) this.damageLocalPlayer(dmgP, 'C4', 'T', 'Бомба C4');
        this.endBombRound('T', 'bomb');
      }
    }
  }

  private plantBomb(site: 'A' | 'B', x: number, y: number, z: number, planterId: string) {
    if (!this.bombState || this.bombState.status === 'planted') return;
    this.bombState.status = 'planted';
    this.bombState.carrierId = null;
    this.bombState.site = site;
    this.bombState.x = x;
    this.bombState.y = y;
    this.bombState.z = z;
    this.bombState.timer = BOMB_TIMER_SECONDS;
    this.bombState.plantProgress = 0;
    this.bombBeepTimer = 0.6;
    this.plantBonusGiven = true;
    if (planterId === this.localId) {
      this.player.money = Math.min(MAX_MONEY, this.player.money + 300);
    }
    soundEngine.playBombPlant();
    this.showRoundBanner(`БОМБА УСТАНОВЛЕНА НА ${site}!`);
    this.pushChat('РАЦИЯ', 'T', `Бомба C4 установлена на точке ${site}!`, true);
    const ctBot = Array.from(this.actors.values()).find((a) => a.isBot && a.team === 'CT' && a.alive);
    if (ctBot) this.maybeBotCallout(ctBot, 'rotate', site);
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else if (this.phase === 'playing') {
      this.updateSimulation(dt);
    } else if (this.phase === 'title') {
      this.updateTitleCamera();
      this.updateBots(dt, true);
    }

    this.updateVisuals(dt);
    if (this.composer && this.settings.enableBloom) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud(false);
    }

    this.scheduleNextFrame();
  }

  private updateTitleCamera() {
    const t = this.elapsedTime * 0.16;
    const r = 27;
    this.camera.position.set(Math.sin(t) * r, 10.5 + Math.sin(t * 1.6) * 2.2, Math.cos(t) * r * 0.85);
    this.camera.lookAt(0, 2.2, 0);
    this.viewModelGroup.visible = false;
  }

  private updateSimulation(dt: number) {
    if (this.gameMode === 'bomb') {
      if (this.roundEndTimer > 0) {
        this.roundEndTimer -= dt;
        if (this.roundEndTimer <= 0 && this.phase === 'playing') {
          this.startNextBombRound();
        }
      } else if (this.freezeTimeLeft > 0) {
        this.freezeTimeLeft = Math.max(0, this.freezeTimeLeft - dt);
        if (this.freezeTimeLeft <= 0) {
          this.showRoundBanner(`В БОЙ! РАУНД ${this.roundNumber}`);
          this.emitHud(true);
        }
      } else if (!this.bombState || this.bombState.status !== 'planted') {
        this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
        this.buyTimeLeft = Math.max(0, this.buyTimeLeft - dt);
        this.checkWinCondition();
        if (this.roundEndTimer <= 0 && this.roundTimeLeft <= 0) {
          this.endBombRound('CT', 'time');
        }
      } else {
        this.checkWinCondition();
      }
    } else {
      this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
      if (this.roundTimeLeft <= 0) {
        this.roundTimeLeft = 115;
        this.roundNumber += 1;
      }
    }

    if (this.roundBannerTimer > 0) {
      this.roundBannerTimer -= dt;
      if (this.roundBannerTimer <= 0) this.roundBanner = null;
    }

    // Cooldowns & recovery
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer -= dt;
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer -= dt;
    if (this.killFlashTimer > 0) this.killFlashTimer -= dt;
    if (this.flashHoldTimer > 0) {
      this.flashHoldTimer = Math.max(0, this.flashHoldTimer - dt);
      this.flashBlindAmount = Math.max(this.flashBlindAmount, 1);
    } else if (this.flashBlindAmount > 0) {
      this.flashBlindAmount = Math.max(0, this.flashBlindAmount - dt * 0.42);
    }
    if (this.damageVignette > 0) this.damageVignette = Math.max(0, this.damageVignette - dt * 1.8);
    if (this.shakeTrauma > 0) this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.5);
    if (this.equipAnim > 0) {
      const rate =
        this.weaponId === 'knife'
          ? this.knifeModel === 'butterfly'
            ? 0.92
            : this.knifeModel === 'stiletto' || this.knifeModel === 'flip'
              ? 1.48
              : this.knifeModel === 'kukri' || this.knifeModel === 'gut'
                ? 1.08
                : 1.22
          : 1.65;
      this.equipAnim = Math.max(0, this.equipAnim - dt * rate);
    }
    if (this.inspectAnim > 0) {
      const rate =
        this.weaponId === 'knife'
          ? this.knifeModel === 'butterfly'
            ? 0.28
            : this.knifeModel === 'karambit' || this.knifeModel === 'talon' || this.knifeModel === 'ursus'
              ? 0.36
              : 0.4
          : 0.42;
      this.inspectAnim = Math.max(0, this.inspectAnim - dt * rate);
    }
    if (this.slashAnim > 0) {
      this.slashAnim = Math.max(0, this.slashAnim - dt * (this.heavyStab ? 2.15 : 2.85));
    }

    // Two-stage CS2 grenade throw timer: wind-up (pin pull / cock back) -> launch -> whip follow-through
    if (this.grenadeThrowState !== 'idle') {
      this.grenadeThrowTimer += dt;
      if (this.grenadeThrowState === 'windup' && this.grenadeThrowTimer >= this.grenadeThrowDuration) {
        const gType = this.grenadeThrowType;
        this.grenadeThrowState = 'followthrough';
        this.grenadeThrowTimer = 0;
        this.grenadeThrowDuration = 0.34;
        if (gType && this.player.alive) {
          this.throwGrenade(gType, this.grenadeThrowSpeed);
        }
      } else if (this.grenadeThrowState === 'followthrough' && this.grenadeThrowTimer >= this.grenadeThrowDuration) {
        const gType = this.grenadeThrowType;
        this.grenadeThrowState = 'idle';
        this.grenadeThrowTimer = 0;
        this.grenadeThrowType = null;
        if (gType && (this.inventory.grenadeCounts[gType] ?? 0) <= 0 && this.weaponId === gType) {
          this.equipWeapon(this.inventory.primary ?? this.inventory.secondary);
        }
      }
    }

    // Critically damped landing impact spring & vertical inertia
    const landStep = stepDampedSpring(this.landDip, this.landDipVel, 0, 140, 16, dt);
    this.landDip = landStep.value;
    this.landDipVel = landStep.velocity;
    const targetAirLag = this.player.grounded ? 0 : Math.max(-0.042, Math.min(0.05, -this.player.vy * 0.006));
    this.airLagY += (targetAirLag - this.airLagY) * Math.min(1, 10 * dt);
    const crouchTarget = this.player.crouching ? 1 : 0;
    this.crouchBlend += (crouchTarget - this.crouchBlend) * Math.min(1, 13 * dt);

    const def = WEAPONS[this.weaponId];
    this.recoilAmount = Math.max(0, this.recoilAmount - def.recoilRecover * dt);

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const st = this.ammoMap[this.weaponId];
        if (st) {
          const need = def.magSize - st.mag;
          const take = Math.min(need, st.reserve);
          st.mag += take;
          st.reserve -= take;
        }
      }
    }

    // Local respawn timer (disabled during active bomb rounds)
    if (!this.player.alive && this.gameMode !== 'bomb') {
      this.player.respawnTimer -= dt;
      if (this.player.respawnTimer <= 0) this.respawnLocal();
    }

    // Control FPV Drone OR normal Player movement
    if (this.cheat.droneModeActive && this.controlledDrone) {
      this.aimTargetId = null;
      this.updateControlledDrone(this.controlledDrone, dt);
    } else if (this.player.alive) {
      if (!this.modalOpen) {
        this.updateLocalPlayerMovement(dt);
      }
      if (this.cheat.aimbotEnabled && this.cheat.unlocked) {
        this.updateAimbot(dt);
      } else {
        this.aimTargetId = null;
      }
      if (!this.modalOpen && this.mouseDown && def.automatic && this.fireTimer <= 0 && this.reloadTimer <= 0) {
        this.tryPrimaryAction();
      }
    } else {
      this.aimTargetId = null;
    }

    // Drone remote lock scan beep
    if (this.weaponId === 'drone_remote' && !this.cheat.droneModeActive) {
      const targetId = this.findDroneLockTarget();
      this.lockedTargetId = targetId;
      if (targetId) {
        this.lockBeepTimer -= dt;
        if (this.lockBeepTimer <= 0) {
          soundEngine.playDroneLock();
          this.lockBeepTimer = 0.45;
        }
      }
    } else {
      this.lockedTargetId = null;
    }

    this.updateBots(dt, false);
    this.updateDroppedWeaponsAndBomb(dt);
    this.updateGrenades(dt);
    this.updateDrones(dt);

    // Sync state to multiplayer server at ~15Hz
    this.netSyncTimer += dt;
    if (this.netSyncTimer >= 0.066 && this.wsConnected) {
      this.netSyncTimer = 0;
      this.sendWs({
        type: 'state',
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        crouching: this.player.crouching,
        weaponId: this.weaponId,
        knifeModel: this.knifeModel,
        invulnerable: this.cheat.droneModeActive,
        inDroneMode: this.cheat.droneModeActive,
      });
    }
  }

  private updateLocalPlayerMovement(dt: number) {
    // Keyboard look fallback (ArrowLeft / ArrowRight)
    const turnSpeed = 2.1;
    if (this.keys.has('ArrowLeft')) this.player.yaw += turnSpeed * dt;
    if (this.keys.has('ArrowRight')) this.player.yaw -= turnSpeed * dt;

    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);
    const rightX = Math.cos(this.player.yaw);
    const rightZ = -Math.sin(this.player.yaw);

    const kb = this.settings.keybinds;
    let mx = 0;
    let mz = 0;
    if (this.keys.has(kb.forward) || this.keys.has('ArrowUp')) { mx += fwdX; mz += fwdZ; }
    if (this.keys.has(kb.backward) || this.keys.has('ArrowDown')) { mx -= fwdX; mz -= fwdZ; }
    if (this.keys.has(kb.right)) { mx += rightX; mz += rightZ; }
    if (this.keys.has(kb.left)) { mx -= rightX; mz -= rightZ; }

    const len = Math.hypot(mx, mz);
    if (len > 0) { mx /= len; mz /= len; }

    this.player.crouching = this.keys.has(kb.crouch) || this.keys.has('KeyC');
    const isFrozen = this.gameMode === 'bomb' && this.freezeTimeLeft > 0;
    if (isFrozen) {
      this.player.vx = 0;
      this.player.vz = 0;
      return;
    }

    const walking = this.keys.has(kb.walk);
    const def = WEAPONS[this.weaponId];
    const modeSpeedMult = this.gameMode === 'knife' ? 1.18 : 1.0;
    let targetSpeed = BASE_MOVE_SPEED * def.moveSpeedMult * modeSpeedMult * (this.cheat.unlocked && this.cheat.speedBoost ? 1.55 : 1);
    if (this.player.crouching) targetSpeed *= CROUCH_SPEED_MULT;
    else if (walking) targetSpeed *= WALK_SPEED_MULT;
    if (this.scoped) targetSpeed *= 0.6;

    const accel = this.player.grounded ? 14.0 : 4.2;
    this.player.vx += (mx * targetSpeed - this.player.vx) * Math.min(1, accel * dt);
    this.player.vz += (mz * targetSpeed - this.player.vz) * Math.min(1, accel * dt);

    if (this.keys.has(kb.jump) && this.player.grounded) {
      const gravJumpMult = this.cheat.unlocked && this.cheat.lowGravity ? 1.24 : 1.0;
      this.player.vy = JUMP_VELOCITY * gravJumpMult;
      this.player.grounded = false;
      if (this.cheat.unlocked && this.cheat.autoBhop && len > 0) {
        this.player.vx *= 1.18;
        this.player.vz *= 1.18;
        const maxBhop = 16.5;
        const sp = Math.hypot(this.player.vx, this.player.vz);
        if (sp > maxBhop) {
          this.player.vx = (this.player.vx / sp) * maxBhop;
          this.player.vz = (this.player.vz / sp) * maxBhop;
        }
      }
    }

    const res = movePlayerWithCollisions(
      this.player.x,
      this.player.y,
      this.player.z,
      this.player.vx,
      this.player.vy,
      this.player.vz,
      dt,
      this.player.crouching,
      this.currentSolidBoxes,
      this.cheat.unlocked && this.cheat.lowGravity ? 0.42 : 1.0,
      this.currentMap.ramps,
      this.currentMap.arenaRadius,
      this.currentMap.floorY,
    );
    const prevVy = this.player.vy;
    this.player.x = res.x;
    this.player.y = res.y;
    this.player.z = res.z;
    this.player.vx = res.vx;
    this.player.vy = res.vy;
    this.player.vz = res.vz;
    this.player.grounded = res.grounded;

    // Landing impact spring thud proportional to vertical fall velocity
    if (!this.wasGrounded && res.grounded && prevVy < -2.2) {
      const impact = Math.min(1.4, Math.abs(prevVy) / 10.5);
      this.landDipVel -= impact * 2.15;
      soundEngine.playFootstep(false);
    }
    this.wasGrounded = res.grounded;

    const horizSpeed = Math.hypot(this.player.vx, this.player.vz);
    if (this.player.grounded && horizSpeed > 0.45) {
      const cadenceMult = this.player.crouching ? 1.15 : 1.38;
      this.walkBobPhase += horizSpeed * dt * cadenceMult;
      const stepIdx = Math.floor(this.walkBobPhase / Math.PI);
      if (stepIdx !== this.lastFootstepIdx) {
        this.lastFootstepIdx = stepIdx;
        if (horizSpeed > 2.2) {
          soundEngine.playFootstep(this.player.crouching);
        }
      }
    }
  }

  private updateControlledDrone(drone: ActiveDrone, dt: number) {
    if (this.keys.has('ArrowLeft')) drone.yaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) drone.yaw -= 2.2 * dt;
    if (this.keys.has('ArrowUp')) drone.pitch = Math.min(1.2, drone.pitch + 1.5 * dt);
    if (this.keys.has('ArrowDown')) drone.pitch = Math.max(-1.2, drone.pitch - 1.5 * dt);

    const fwd = this.getLookDir(drone.yaw, drone.pitch);
    const rightX = Math.cos(drone.yaw);
    const rightZ = -Math.sin(drone.yaw);
    const kb = this.settings.keybinds;

    let ax = 0;
    let ay = 0;
    let az = 0;
    const speed = 15.5;
    if (this.keys.has(kb.forward)) { ax += fwd.x; ay += fwd.y; az += fwd.z; }
    if (this.keys.has(kb.backward)) { ax -= fwd.x; ay -= fwd.y; az -= fwd.z; }
    if (this.keys.has(kb.right)) { ax += rightX; az += rightZ; }
    if (this.keys.has(kb.left)) { ax -= rightX; az -= rightZ; }
    if (this.keys.has(kb.jump)) ay += 1.0;
    if (this.keys.has(kb.crouch) || this.keys.has('KeyC')) ay -= 1.0;

    const alen = Math.hypot(ax, ay, az);
    if (alen > 0) { ax /= alen; ay /= alen; az /= alen; }

    drone.vx += (ax * speed - drone.vx) * Math.min(1, 5.5 * dt);
    drone.vy += (ay * speed - drone.vy) * Math.min(1, 5.5 * dt);
    drone.vz += (az * speed - drone.vz) * Math.min(1, 5.5 * dt);

    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    drone.z += drone.vz * dt;

    if (checkDroneWallCollision(drone, 0.36, this.currentSolidBoxes, this.currentMap.arenaRadius, this.currentMap.floorY)) {
      this.detonateDrone(drone);
      return;
    }

    // Crash into enemy player -> EXPLODE!
    let hitEnemy = false;
    this.actors.forEach((a) => {
      if (!a.alive || a.team === this.localTeam) return;
      const dist = Math.hypot(a.x - drone.x, a.y + 1 - drone.y, a.z - drone.z);
      if (dist < 0.95) hitEnemy = true;
    });
    if (hitEnemy) {
      this.detonateDrone(drone);
      return;
    }

    // Update parked player body invulnerability bubble pulse
    if (this.localBodyRig) {
      this.localBodyRig.invulnShield.rotation.y += dt * 1.4;
    }
  }

  private getAimBoneY(actor: ActorState): number {
    if (this.cheat.aimbotBone === 'head') return actor.crouching ? 0.98 : 1.54;
    if (this.cheat.aimbotBone === 'neck') return actor.crouching ? 0.85 : 1.32;
    return actor.crouching ? 0.56 : 1.02;
  }

  private findAimbotTarget(): { actor: ActorState; point: Vec3; distPx: number } | null {
    const eye = this.getEyePosition();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const isRage360 = this.cheat.aimbotFov >= 550;

    // Sync camera world matrix before projecting so aimbot never lags a frame behind
    this.camera.updateMatrixWorld();

    let best: { actor: ActorState; point: Vec3; distPx: number } | null = null;
    let bestScore = Infinity;

    this.actors.forEach((actor) => {
      if (!actor.alive || actor.team === this.localTeam || actor.invulnerable || actor.inDroneMode) return;
      const point: Vec3 = {
        x: actor.x,
        y: actor.y + this.getAimBoneY(actor),
        z: actor.z,
      };
      if (this.cheat.aimbotWallCheck && !hasLineOfSight(eye, point, this.currentBulletBoxes, this.currentMap.ramps)) return;

      _v1.set(point.x, point.y, point.z).project(this.camera);
      const inFront = _v1.z >= -1 && _v1.z <= 1;
      const sx = ((_v1.x + 1) / 2) * w;
      const sy = ((-_v1.y + 1) / 2) * h;
      const distPx = inFront ? Math.hypot(sx - w / 2, sy - h / 2) : 9999;

      if (!isRage360 && (!inFront || distPx > this.cheat.aimbotFov)) return;

      const worldDist = Math.hypot(point.x - eye.x, point.y - eye.y, point.z - eye.z);
      const score =
        this.cheat.aimbotPriority === 'distance'
          ? worldDist
          : this.cheat.aimbotPriority === 'hp'
            ? actor.hp
            : distPx;

      if (score < bestScore) {
        bestScore = score;
        best = { actor, point, distPx };
      }
    });

    return best;
  }

  private updateAimbot(dt: number) {
    const target = this.findAimbotTarget();
    if (!target) {
      this.aimTargetId = null;
      return;
    }

    this.aimTargetId = target.actor.id;
    const eye = this.getEyePosition();
    const ang = anglesToward(eye, target.point);
    const dyaw = normalizeAngle(ang.yaw - this.player.yaw);
    const dpitch = ang.pitch - this.player.pitch;

    if (this.cheat.aimbotMode === 'lock') {
      const factor = this.cheat.aimbotSmooth <= 1 ? 1 : Math.min(1, (26 / this.cheat.aimbotSmooth) * dt);
      this.player.yaw += dyaw * factor;
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch + dpitch * factor));
    }

    const lockedOn = this.cheat.aimbotMode === 'silent' || (Math.abs(dyaw) < 0.08 && Math.abs(dpitch) < 0.08);
    if (this.cheat.aimbotAutoFire && lockedOn && this.fireTimer <= 0 && this.reloadTimer <= 0 && !this.modalOpen) {
      const cat = WEAPONS[this.weaponId].category;
      if (this.weaponId !== 'knife' && cat !== 'grenades' && cat !== 'drone') {
        this.tryPrimaryAction();
      }
    }
  }

  private updateBots(dt: number, passiveFlyover: boolean) {
    const sites = this.gameMode === 'bomb' ? getBombSites(this.currentMap) : null;
    this.actors.forEach((actor) => {
      if (!actor.isBot) return;
      const brain = this.botBrains.get(actor.id);
      if (!brain) return;

      if (!actor.alive) {
        if (this.gameMode === 'bomb') return; // No mid-round respawn in 5v5 Bomb!
        actor.deathTimer = (actor.deathTimer ?? 0) - dt;
        if (actor.deathTimer <= 0) {
          const spList = this.currentMap.spawns[actor.team];
          const sp = spList[Math.floor(Math.random() * spList.length)];
          actor.x = sp.x;
          actor.y = sp.y;
          actor.z = sp.z;
          actor.hp = 100;
          actor.armor = 100;
          actor.alive = true;
        }
        return;
      }

      if (actor.hitFlashTimer && actor.hitFlashTimer > 0) actor.hitFlashTimer -= dt;
      if (actor.flinchTimer && actor.flinchTimer > 0) actor.flinchTimer -= dt;
      if (actor.muzzleFlashTimer && actor.muzzleFlashTimer > 0) actor.muzzleFlashTimer -= dt;

      // 10-second 5v5 buy/freeze phase: bots purchase real weapons, armor, defuse kits, and grenades using CS2 economy
      if (!passiveFlyover && this.gameMode === 'bomb' && this.freezeTimeLeft > 0) {
        actor.vx = 0;
        actor.vz = 0;
        const delay = this.botBuyDelay.get(actor.id);
        if (delay !== undefined) {
          const nextDelay = delay - dt;
          if (nextDelay <= 0) {
            this.botBuyDelay.delete(actor.id);
            const money = this.botMoney.get(actor.id) ?? BOMB_ROUND_START_MONEY;
            const curGrenades = this.botGrenades.get(actor.id) ?? [];
            const curKit = this.botHasKit.get(actor.id) ?? false;
            const plan = chooseBotBuy(
              actor.team,
              money,
              this.roundNumber,
              actor.archetype ?? 'pusher',
              actor.weaponId,
              actor.armor,
              actor.hasHelmet,
              curKit,
              curGrenades,
            );
            this.botMoney.set(actor.id, plan.moneyLeft);
            actor.weaponId = plan.weaponId;
            actor.armor = plan.armor;
            actor.hasHelmet = plan.hasHelmet;
            this.botHasKit.set(actor.id, plan.hasKit);
            this.botGrenades.set(actor.id, plan.grenades);
            if (plan.didBuy && actor.team === this.localTeam && Math.random() < 0.7) {
              this.maybeBotCallout(actor, 'buy', WEAPONS[plan.weaponId].name);
            }
          } else {
            this.botBuyDelay.set(actor.id, nextDelay);
          }
        }
        return;
      }

      // Pick nearest visible enemy (re-run expensive LOS scan on staggered retargetTimer -> ~10× fewer raycasts!)
      let target: Vec3 | null = null;
      let targetIsLocal = false;
      let targetActor: ActorState | null = null;
      let bestDist = 48;

      brain.retargetTimer -= dt;
      if (brain.retargetTimer <= 0) {
        brain.retargetTimer = 0.14 + Math.random() * 0.08;
        brain.targetActorId = null;
        brain.targetIsLocal = false;

        if (!passiveFlyover && actor.team !== this.localTeam && this.player.alive && !this.cheat.droneModeActive) {
          const d = Math.hypot(this.player.x - actor.x, this.player.z - actor.z);
          if (d < bestDist && hasLineOfSight({ x: actor.x, y: actor.y + 1.5, z: actor.z }, this.getEyePosition(), this.currentBulletBoxes, this.currentMap.ramps)) {
            bestDist = d;
            target = { x: this.player.x, y: this.player.y + 1.2, z: this.player.z };
            targetIsLocal = true;
            brain.targetIsLocal = true;
          }
        }

        this.actors.forEach((other) => {
          if (!other.alive || other.team === actor.team || other.id === actor.id) return;
          const d = Math.hypot(other.x - actor.x, other.z - actor.z);
          if (d < bestDist && hasLineOfSight({ x: actor.x, y: actor.y + 1.5, z: actor.z }, { x: other.x, y: other.y + 1.4, z: other.z }, this.currentBulletBoxes, this.currentMap.ramps)) {
            bestDist = d;
            target = { x: other.x, y: other.y + 1.2, z: other.z };
            targetIsLocal = false;
            targetActor = other;
            brain.targetIsLocal = false;
            brain.targetActorId = other.id;
          }
        });
      } else if (brain.targetIsLocal) {
        if (!passiveFlyover && actor.team !== this.localTeam && this.player.alive && !this.cheat.droneModeActive) {
          const d = Math.hypot(this.player.x - actor.x, this.player.z - actor.z);
          if (d < bestDist) {
            bestDist = d;
            target = { x: this.player.x, y: this.player.y + 1.2, z: this.player.z };
            targetIsLocal = true;
          }
        } else {
          brain.targetIsLocal = false;
        }
      } else if (brain.targetActorId) {
        const cached = this.actors.get(brain.targetActorId);
        if (cached && cached.alive) {
          const d = Math.hypot(cached.x - actor.x, cached.z - actor.z);
          if (d < bestDist) {
            bestDist = d;
            target = { x: cached.x, y: cached.y + 1.2, z: cached.z };
            targetActor = cached;
          }
        } else {
          brain.targetActorId = null;
        }
      }

      brain.strafeTimer -= dt;
      if (brain.strafeTimer <= 0) {
        brain.strafeTimer = 1.2 + Math.random() * 1.4;
        brain.strafeDir *= -1;
      }

      const wp = this.currentMap.waypoints[brain.waypointIdx % this.currentMap.waypoints.length];
      let moveSpeed = actor.archetype === 'sniper' ? 3.5 : actor.archetype === 'flanker' ? 4.9 : 4.3;

      if (target) {
        if (!passiveFlyover && this.gameMode === 'bomb' && actor.team === this.localTeam && Math.random() < dt * 0.45) {
          this.maybeBotCallout(actor, 'spot', classifyMapZone(target.x, target.z, this.currentMap));
        }
        const ang = anglesToward({ x: actor.x, y: actor.y + 1.4, z: actor.z }, target);
        actor.yaw = ang.yaw;
        actor.pitch = ang.pitch;
        if (actor.archetype === 'sniper') {
          moveSpeed = 0.5;
          actor.crouching = true;
        } else {
          actor.crouching = false;
          const sx = Math.cos(actor.yaw) * brain.strafeDir * moveSpeed * 0.72;
          const sz = -Math.sin(actor.yaw) * brain.strafeDir * moveSpeed * 0.72;
          actor.vx = sx;
          actor.vz = sz;
        }

        // Balanced equal-skill combat for both CT and T teams
        brain.fireCooldown -= dt;
        if (brain.fireCooldown <= 0 && !passiveFlyover) {
          brain.fireCooldown = actor.archetype === 'sniper' ? 1.85 + Math.random() * 0.45 : 0.48 + Math.random() * 0.28;
          const def = WEAPONS[actor.weaponId];
          soundEngine.playShot(actor.weaponId, true);
          actor.muzzleFlashTimer = 0.085;
          const origin = { x: actor.x, y: actor.y + 1.45, z: actor.z };
          const hitRoll = Math.random();
          const hitChance = Math.max(0.22, 0.54 - bestDist * 0.0075);
          this.spawnTracer(origin, target, 0xffd08a);

          if (hitRoll < hitChance) {
            const dmg = Math.round((actor.archetype === 'sniper' ? 32 : actor.weaponId === 'usp_s' || actor.weaponId === 'glock_18' ? 14 : 16) + Math.random() * 5);
            if (targetIsLocal) {
              this.damageLocalPlayer(dmg, actor.name, actor.team, def.name);
            } else if (targetActor) {
              this.damageActor(targetActor, dmg, false, actor.weaponId, actor.id, actor.team, false);
            }
          }
        }

        // Smart tactical grenade throws using each bot's purchased utility (flashbang / molotov / hegrenade)
        brain.grenadeCooldown -= dt;
        if (brain.grenadeCooldown <= 0 && !passiveFlyover) {
          if (this.gameMode === 'bomb') {
            const inv = this.botGrenades.get(actor.id);
            if (inv && inv.length > 0) {
              const zone = classifyMapZone(target.x, target.z, this.currentMap);
              let chosen: GrenadeType | null = null;
              let speed = 17;
              let pitch = 0.24;
              if (bestDist > 6 && bestDist < 26 && inv.includes('flashbang') && Math.random() < 0.55) {
                chosen = 'flashbang';
                speed = Math.min(20, Math.max(12, bestDist * 0.85));
                pitch = 0.34;
              } else if (bestDist > 5 && bestDist < 22 && inv.includes('molotov') && Math.random() < 0.65) {
                chosen = 'molotov';
                speed = Math.min(20, Math.max(11, bestDist * 0.92));
                pitch = 0.26;
              } else if (bestDist > 7 && bestDist < 28 && inv.includes('hegrenade')) {
                chosen = 'hegrenade';
                speed = Math.min(21, Math.max(12, bestDist * 0.9));
                pitch = 0.25;
              }
              if (chosen) {
                const idx = inv.indexOf(chosen);
                if (idx >= 0) inv.splice(idx, 1);
                brain.grenadeCooldown = 8 + Math.random() * 5;
                this.throwGrenade(chosen, speed, actor, pitch);
                const callKind: BotCalloutKind =
                  chosen === 'flashbang' ? 'flash' : chosen === 'molotov' ? 'molotov' : 'he';
                this.maybeBotCallout(actor, callKind, zone);
              }
            }
          } else if (actor.archetype === 'flanker' && bestDist > 10 && bestDist < 28) {
            brain.grenadeCooldown = 14 + Math.random() * 8;
            this.throwGrenade('hegrenade', 17, actor);
          }
        }
      } else {
        actor.crouching = false;
        let goalX = wp.x;
        let goalZ = wp.z;

        // Tactical 5v5 bomb objectives for bots
        if (this.gameMode === 'bomb' && sites && this.bombState && !passiveFlyover) {
          const bs = this.bombState;
          if (bs.status === 'planted') {
            goalX = bs.x;
            goalZ = bs.z;
            if (actor.team === 'CT' && Math.hypot(bs.x - actor.x, bs.z - actor.z) < 2.6) {
              actor.vx = 0;
              actor.vz = 0;
              bs.isDefusing = true;
              const defuseTime = this.botHasKit.get(actor.id) ? BOMB_DEFUSE_TIME_KIT : BOMB_DEFUSE_TIME_NO_KIT;
              bs.defuseProgress += dt / defuseTime;
              this.maybeBotCallout(actor, 'defusing', bs.site ?? 'A');
              if (bs.defuseProgress >= 1) {
                bs.status = 'defused';
                soundEngine.playBombDefuse();
                this.endBombRound('CT', 'defuse');
                return;
              }
            }
          } else if (bs.status === 'carried' && bs.carrierId === actor.id && actor.team === 'T') {
            const targetSite = sites[this.bombTargetSite];
            goalX = targetSite.x;
            goalZ = targetSite.z;
            if (Math.hypot(goalX - actor.x, goalZ - actor.z) < 4.5) {
              actor.vx = 0;
              actor.vz = 0;
              bs.plantProgress += dt / BOMB_PLANT_TIME;
              this.maybeBotCallout(actor, 'planting', this.bombTargetSite);
              if (bs.plantProgress >= 1) {
                this.plantBomb(this.bombTargetSite, actor.x, actor.y, actor.z, actor.id);
              }
            }
          } else if (actor.team === 'T') {
            const targetSite = sites[this.bombTargetSite];
            goalX = targetSite.x + ((brain.waypointIdx % 3) - 1) * 3.5;
            goalZ = targetSite.z + ((brain.waypointIdx % 2) ? 3 : -3);
          } else if (actor.team === 'CT') {
            const guardSite = brain.waypointIdx % 2 === 0 ? sites.A : sites.B;
            goalX = guardSite.x + ((brain.waypointIdx % 3) - 1) * 4;
            goalZ = guardSite.z;
          }
        }

        const dx = goalX - actor.x;
        const dz = goalZ - actor.z;
        const distWp = Math.hypot(dx, dz);
        if (distWp < 2.2) {
          brain.waypointIdx = (brain.waypointIdx + 1 + Math.floor(Math.random() * 2)) % this.currentMap.waypoints.length;
          brain.detourTimer = 0;
        } else {
          let desiredYaw = Math.atan2(-dx, -dz);

          // Real-time wall-avoidance feeler ray so bots smoothly steer around corners & crates
          if (brain.detourTimer > 0) {
            brain.detourTimer -= dt;
            desiredYaw = brain.detourYaw;
          } else {
            const origin = { x: actor.x, y: actor.y + 1.0, z: actor.z };
            const fwdDir = { x: -Math.sin(desiredYaw), y: 0, z: -Math.cos(desiredYaw) };
            const fwdHit = raycastWorld(origin, fwdDir, 2.2, this.currentSolidBoxes, this.currentMap.ramps);
            if (fwdHit) {
              const offsets = [0.78, -0.78, 1.4, -1.4, 2.15, -2.15];
              let bestYaw = desiredYaw + brain.strafeDir * 1.1;
              let bestClear = -1;
              for (const off of offsets) {
                const candYaw = desiredYaw + off * brain.strafeDir;
                const candDir = { x: -Math.sin(candYaw), y: 0, z: -Math.cos(candYaw) };
                const hit = raycastWorld(origin, candDir, 4.2, this.currentSolidBoxes, this.currentMap.ramps);
                const clearDist = hit ? hit.distance : 4.2;
                if (clearDist > bestClear) {
                  bestClear = clearDist;
                  bestYaw = candYaw;
                }
              }
              brain.detourYaw = bestYaw;
              brain.detourTimer = 0.62 + Math.random() * 0.42;
              desiredYaw = bestYaw;
            }
          }

          actor.yaw = desiredYaw;
          actor.vx = -Math.sin(desiredYaw) * moveSpeed;
          actor.vz = -Math.cos(desiredYaw) * moveSpeed;

          // Smoke / molotov tactical entry throws while advancing toward sites or contesting planted C4
          if (this.gameMode === 'bomb' && !passiveFlyover) {
            brain.grenadeCooldown -= dt;
            if (brain.grenadeCooldown <= 0) {
              const inv = this.botGrenades.get(actor.id);
              if (inv && inv.length > 0 && distWp > 10 && distWp < 32) {
                const smokeIdx = inv.indexOf('smokegrenade');
                const moloIdx = this.bombState?.status === 'planted' ? inv.indexOf('molotov') : -1;
                const throwIdx = moloIdx >= 0 ? moloIdx : smokeIdx;
                if (throwIdx >= 0) {
                  const chosen = inv.splice(throwIdx, 1)[0];
                  brain.grenadeCooldown = 10 + Math.random() * 6;
                  this.throwGrenade(chosen, Math.min(20, distWp * 0.72), actor, chosen === 'smokegrenade' ? 0.34 : 0.28);
                  this.maybeBotCallout(
                    actor,
                    chosen === 'smokegrenade' ? 'smoke' : 'molotov',
                    classifyMapZone(goalX, goalZ, this.currentMap),
                  );
                }
              }
            }
          }
        }
      }

      const prevX = actor.x;
      const prevZ = actor.z;
      const mv = movePlayerWithCollisions(
        actor.x,
        actor.y,
        actor.z,
        actor.vx,
        actor.vy,
        actor.vz,
        dt,
        actor.crouching,
        this.currentSolidBoxes,
        1.0,
        this.currentMap.ramps,
        this.currentMap.arenaRadius,
        this.currentMap.floorY,
      );
      actor.x = mv.x;
      actor.y = mv.y;
      actor.z = mv.z;
      actor.vy = mv.vy;

      // Anti-stuck recovery: detect stalled wall pushing and reroute / hop free!
      const expectedMove = Math.hypot(actor.vx, actor.vz) * dt;
      const actualMove = Math.hypot(actor.x - prevX, actor.z - prevZ);
      if (expectedMove > 0.025 && actualMove < expectedMove * 0.32) {
        brain.stuckTimer += dt;
        if (brain.stuckTimer > 0.35 && brain.detourTimer <= 0) {
          brain.strafeDir *= -1;
          const origin = { x: actor.x, y: actor.y + 1.0, z: actor.z };
          let bestYaw = actor.yaw + brain.strafeDir * 1.55;
          let bestClear = -1;
          for (const off of [1.2, -1.2, 2.0, -2.0, Math.PI]) {
            const candYaw = actor.yaw + off;
            const candDir = { x: -Math.sin(candYaw), y: 0, z: -Math.cos(candYaw) };
            const hit = raycastWorld(origin, candDir, 4.5, this.currentSolidBoxes, this.currentMap.ramps);
            const clearDist = hit ? hit.distance : 4.5;
            if (clearDist > bestClear) {
              bestClear = clearDist;
              bestYaw = candYaw;
            }
          }
          brain.detourYaw = bestYaw;
          brain.detourTimer = 0.85 + Math.random() * 0.4;
        }
        if (brain.stuckTimer > 1.05) {
          if (mv.grounded) {
            actor.vy = 6.2; // Hop over low ledges/curbs/crates
          }
          // Pick a reachable waypoint with clear line of sight
          const wps = this.currentMap.waypoints;
          const start = Math.floor(Math.random() * wps.length);
          for (let k = 0; k < wps.length; k++) {
            const wi = (start + k) % wps.length;
            const wpCand = wps[wi];
            if (hasLineOfSight({ x: actor.x, y: actor.y + 1.1, z: actor.z }, { x: wpCand.x, y: wpCand.y + 1.1, z: wpCand.z }, this.currentSolidBoxes, this.currentMap.ramps)) {
              brain.waypointIdx = wi;
              break;
            }
          }
          brain.stuckTimer = 0;
        }
      } else {
        brain.stuckTimer = Math.max(0, brain.stuckTimer - dt * 1.5);
      }
    });
  }

  private updateGrenades(dt: number) {
    this.smokeCenters = [];
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      if (!g.detonated) {
        const res = stepGrenadePhysics(g, { x: g.vx, y: g.vy, z: g.vz }, dt, this.currentSolidBoxes, this.currentMap.ramps, this.currentMap.floorY);
        g.x = res.x;
        g.y = res.y;
        g.z = res.z;
        g.vx = res.vx;
        g.vy = res.vy;
        g.vz = res.vz;
        if (res.bounced) {
          g.bounces += 1;
          soundEngine.playGrenadeBounce();
        }
        const mesh = this.grenadeMeshes.get(g.id);
        if (mesh) {
          mesh.position.set(g.x, g.y, g.z);
          mesh.rotation.x += dt * 7;
          mesh.rotation.z += dt * 5;
        }
        // Subtle in-flight wisps/embers so thrown grenades read vividly across Mirage!
        if (Math.random() < dt * 26) {
          const dtTex = getDetailTextures();
          if (g.type === 'molotov') {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dtTex.flameSprite, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
            sp.position.set(g.x, g.y + 0.08, g.z);
            sp.scale.setScalar(0.32);
            this.scene.add(sp);
            this.particles.push({ mesh: sp as unknown as THREE.Mesh, vx: (Math.random() - 0.5) * 0.8, vy: 1.2, vz: (Math.random() - 0.5) * 0.8, life: 0.24, maxLife: 0.24, gravity: -1, scaleRate: -0.6 });
          } else if (g.type === 'smokegrenade') {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dtTex.smokePuff, transparent: true, opacity: 0.45, depthWrite: false }));
            sp.position.set(g.x, g.y, g.z);
            sp.scale.setScalar(0.45);
            this.scene.add(sp);
            this.particles.push({ mesh: sp as unknown as THREE.Mesh, vx: (Math.random() - 0.5) * 0.4, vy: 0.5, vz: (Math.random() - 0.5) * 0.4, life: 0.45, maxLife: 0.45, gravity: -0.4, scaleRate: 0.9 });
          }
        }

        g.fuse -= dt;
        if (g.fuse <= 0) {
          this.detonateGrenade(g);
        }
      } else {
        g.effectTimer -= dt;
        if (g.type === 'smokegrenade') {
          this.smokeCenters.push({ x: g.x, y: g.y + 1.2, z: g.z, radius: 4.5 });
          const sg = this.smokeGroups.get(g.id);
          if (sg) {
            const age = 11.5 - g.effectTimer;
            const expand = Math.min(1, age / 0.85);
            const fade = Math.min(1, g.effectTimer / 2.2);
            sg.children.forEach((child, idx) => {
              const s = child as THREE.Sprite;
              const baseS = (s.userData.baseScale as number) || 4.2;
              s.scale.setScalar(baseS * (0.35 + expand * 0.72));
              (s.material as THREE.SpriteMaterial).opacity = 0.82 * fade;
              s.position.y += Math.sin(this.elapsedTime * 0.9 + idx) * dt * 0.08;
            });
          }
        } else if (g.type === 'molotov') {
          // Periodic fire burn
          const fireDmg = 28 * dt;
          this.actors.forEach((a) => {
            if (!a.alive) return;
            if (Math.hypot(a.x - g.x, a.z - g.z) < 3.6 && Math.abs(a.y - g.y) < 2) {
              if (Math.random() < dt * 2.5) {
                this.damageActor(a, Math.round(fireDmg * 6), false, 'molotov', g.ownerId, g.ownerTeam, false);
              }
            }
          });
          const fg = this.fireGroups.get(g.id);
          if (fg) {
            const fade = Math.min(1, g.effectTimer / 1.2);
            fg.children.forEach((child, idx) => {
              if (child instanceof THREE.Sprite) {
                const baseH = (child.userData.baseH as number) || 2.1;
                const flick = 0.82 + Math.sin(this.elapsedTime * 16 + idx * 1.9) * 0.24;
                child.scale.set(baseH * 0.68 * fade, baseH * flick * fade, 1);
                (child.material as THREE.SpriteMaterial).opacity = 0.92 * fade;
              }
            });
            // Animate pooled firelight owned by this Molotov (zero shader recompile!)
            const fireOwner = `molotov_${g.id}`;
            for (const pl of this.lightPool) {
              if (pl.owner === fireOwner) {
                pl.light.intensity = (6.5 + Math.sin(this.elapsedTime * 22) * 2.0) * fade;
              }
            }
            // Rising sparks / embers (shared cached material!)
            if (Math.random() < dt * 14) {
              const em = new THREE.Mesh(this.particleGeo, this.getSparkMat(Math.random() > 0.4 ? 0xffa62b : 0xff5a1f));
              em.position.set(g.x + (Math.random() - 0.5) * 4.2, Math.max(0.15, g.y + 0.15), g.z + (Math.random() - 0.5) * 4.2);
              em.scale.setScalar(0.32);
              this.scene.add(em);
              this.particles.push({ mesh: em, vx: (Math.random() - 0.5) * 1.2, vy: 2.8 + Math.random() * 2.6, vz: (Math.random() - 0.5) * 1.2, life: 0.45, maxLife: 0.45, gravity: -0.5, scaleRate: -0.5 });
            }
          }
        }

        if (g.effectTimer <= 0) {
          this.cleanupGrenadeVisuals(g.id);
          this.grenades.splice(i, 1);
        }
      }
    }
  }

  private detonateGrenade(g: ActiveGrenade) {
    g.detonated = true;
    const mesh = this.grenadeMeshes.get(g.id);
    if (mesh) {
      this.scene.remove(mesh);
      this.grenadeMeshes.delete(g.id);
    }

    if (g.type === 'hegrenade') {
      soundEngine.playExplosion();
      this.spawnExplosionVisual(g, 1.0);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
      this.actors.forEach((a) => {
        if (!a.alive || a.invulnerable || a.inDroneMode) return;
        const dmg = computeExplosionDamage(g, { x: a.x, y: a.y + 1, z: a.z }, 8.5, 96);
        if (dmg > 0) this.damageActor(a, dmg, false, 'hegrenade', g.ownerId, g.ownerTeam, false);
      });
      const selfDmg = computeExplosionDamage(g, { x: this.player.x, y: this.player.y + 1, z: this.player.z }, 7.0, 55);
      if (selfDmg > 0) this.damageLocalPlayer(selfDmg, 'HE Граната', g.ownerTeam, 'HE');
      g.effectTimer = 0.05;
    } else if (g.type === 'flashbang') {
      soundEngine.playFlashRing();
      this.spawnShockwave(g, 0xffffff, 0.28, 22);
      this.spawnDynamicLight(g, 0xffffff, 22, 24, 0.26);
      const eye = this.getEyePosition();
      const d = Math.hypot(g.x - eye.x, g.y - eye.y, g.z - eye.z);
      if (d < 28 && hasLineOfSight(eye, g, this.currentBulletBoxes, this.currentMap.ramps) && !this.cheat.droneModeActive && !(this.cheat.unlocked && this.cheat.antiFlash)) {
        const look = this.getLookDir(this.player.yaw, this.player.pitch);
        const dot = ((g.x - eye.x) * look.x + (g.y - eye.y) * look.y + (g.z - eye.z) * look.z) / Math.max(0.1, d);
        const distFactor = Math.max(0, 1 - d / 28);
        if (dot > 0.12) {
          // Looking toward flashbang -> complete 100% pure whiteout blind + realistic hold
          this.flashBlindAmount = 1;
          this.flashHoldTimer = Math.max(this.flashHoldTimer, 1.35 + distFactor * 1.45);
        } else if (dot > -0.35) {
          // Peripheral flash -> strong blind, still full white at close range
          const intensity = d < 9 ? 1 : Math.max(0.45, distFactor * 0.95);
          this.flashBlindAmount = Math.max(this.flashBlindAmount, intensity);
          if (intensity >= 0.99) {
            this.flashHoldTimer = Math.max(this.flashHoldTimer, 0.75 + distFactor * 0.9);
          }
        } else if (d < 6.5) {
          // Close-range back-turned flashbang pop still flashes brightly
          this.flashBlindAmount = Math.max(this.flashBlindAmount, 0.65);
        }
      }
      this.spawnSparks(g, 0xffffff, 18);
      g.effectTimer = 0.12;
    } else if (g.type === 'smokegrenade') {
      soundEngine.playSmokeHiss();
      const dtTex = getDetailTextures();
      const grp = new THREE.Group();
      // Billowing multi-sprite volumetric CS2 smoke cloud!
      for (let i = 0; i < 18; i++) {
        const shade = i % 3 === 0 ? 0xe5ebf2 : i % 3 === 1 ? 0xc8d2de : 0xb3bfcc;
        const sMat = new THREE.SpriteMaterial({
          map: dtTex.smokePuff,
          color: shade,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(sMat);
        const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
        const rad = i < 4 ? 0.5 + Math.random() * 0.8 : 1.4 + Math.random() * 2.1;
        sp.position.set(
          g.x + Math.cos(ang) * rad,
          g.y + 0.9 + (i % 4) * 0.72,
          g.z + Math.sin(ang) * rad,
        );
        const baseScale = 3.8 + Math.random() * 1.9;
        sp.scale.setScalar(baseScale * 0.4);
        sp.userData.baseScale = baseScale;
        grp.add(sp);
      }
      this.scene.add(grp);
      this.smokeGroups.set(g.id, grp);
      g.effectTimer = 11.5;
    } else if (g.type === 'molotov') {
      soundEngine.playSmokeHiss();
      const dtTex = getDetailTextures();
      this.spawnScorchDecal(g, 3.2);
      const grp = new THREE.Group();
      // Borrow pooled flickering warm firelight (zero shader recompilation!)
      this.acquirePooledLight(`molotov_${g.id}`, { x: g.x, y: Math.max(0.3, g.y + 0.3), z: g.z }, 0xff7b1a, 7.5, 14, 6.6);

      // 14 layered organic flickering flame sprites!
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.35;
        const rad = i < 3 ? Math.random() * 0.65 : 0.85 + Math.random() * 1.95;
        const fMat = new THREE.SpriteMaterial({
          map: dtTex.flameSprite,
          color: i % 2 === 0 ? 0xffd275 : 0xff7b1a,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(fMat);
        const baseH = 1.65 + Math.random() * 1.1;
        sp.position.set(
          g.x + Math.cos(ang) * rad,
          Math.max(0.65, g.y + baseH * 0.38),
          g.z + Math.sin(ang) * rad,
        );
        sp.scale.set(baseH * 0.68, baseH, 1);
        sp.userData.baseH = baseH;
        grp.add(sp);
      }
      this.scene.add(grp);
      this.fireGroups.set(g.id, grp);
      g.effectTimer = 6.5;
    }
  }

  private cleanupGrenadeVisuals(id: string) {
    const gm = this.grenadeMeshes.get(id);
    if (gm) { this.scene.remove(gm); this.grenadeMeshes.delete(id); }
    const sm = this.smokeGroups.get(id);
    if (sm) {
      sm.traverse((obj) => {
        if (obj instanceof THREE.Sprite) obj.material.dispose();
      });
      this.scene.remove(sm);
      this.smokeGroups.delete(id);
    }
    const fg = this.fireGroups.get(id);
    if (fg) {
      fg.traverse((obj) => {
        if (obj instanceof THREE.Sprite) obj.material.dispose();
      });
      this.scene.remove(fg);
      this.fireGroups.delete(id);
    }
    const fireOwner = `molotov_${id}`;
    for (const pl of this.lightPool) {
      if (pl.owner === fireOwner) {
        pl.owner = null;
        pl.life = 0;
        pl.light.intensity = 0;
      }
    }
  }

  private updateDrones(dt: number) {
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const dr = this.drones[i];
      if (!dr.alive) {
        this.drones.splice(i, 1);
        continue;
      }
      if (dr.isControlled) continue;

      dr.life -= dt;
      if (dr.life <= 0) {
        this.detonateDrone(dr);
        continue;
      }

      // Homing steering toward locked enemy
      let targetActor = dr.targetId ? this.actors.get(dr.targetId) : undefined;
      if (!targetActor || !targetActor.alive) {
        // Re-acquire nearest enemy
        let bestD = 50;
        this.actors.forEach((a) => {
          if (!a.alive || a.team === dr.ownerTeam) return;
          const d = Math.hypot(a.x - dr.x, a.z - dr.z);
          if (d < bestD) { bestD = d; targetActor = a; }
        });
        dr.targetId = targetActor?.id ?? null;
      }

      if (targetActor) {
        const tx = targetActor.x;
        const ty = targetActor.y + 1.25;
        const tz = targetActor.z;
        const dx = tx - dr.x;
        const dy = ty - dr.y;
        const dz = tz - dr.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1.25) {
          this.detonateDrone(dr);
          continue;
        }
        const spd = 21.5;
        dr.vx += ((dx / dist) * spd - dr.vx) * Math.min(1, 6.5 * dt);
        dr.vy += ((dy / dist) * spd - dr.vy) * Math.min(1, 6.5 * dt);
        dr.vz += ((dz / dist) * spd - dr.vz) * Math.min(1, 6.5 * dt);
        dr.yaw = Math.atan2(-dr.vx, -dr.vz);
      }

      dr.x += dr.vx * dt;
      dr.y += dr.vy * dt;
      dr.z += dr.vz * dt;

      if (checkDroneWallCollision(dr, 0.25, this.currentSolidBoxes, this.currentMap.arenaRadius, this.currentMap.floorY)) {
        this.detonateDrone(dr);
      }
    }
  }

  private updateVisuals(dt: number) {
    // Sync camera to either FPV Drone or Player Eyes
    if (this.phase === 'playing') {
      if (this.cheat.droneModeActive && this.controlledDrone) {
        this.camera.position.set(this.controlledDrone.x, this.controlledDrone.y, this.controlledDrone.z);
        _euler.set(this.controlledDrone.pitch, this.controlledDrone.yaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(_euler);
        if (Math.abs(this.camera.fov - 92) > 0.1) {
          this.camera.fov = 92;
          this.camera.updateProjectionMatrix();
        }
      } else {
        const eyeY = this.player.y + EYE_HEIGHT + (EYE_CROUCH_HEIGHT - EYE_HEIGHT) * this.crouchBlend;
        const speedRatio = Math.min(1.25, Math.hypot(this.player.vx, this.player.vz) / 6.2);
        const walkPose = this.settings.viewmodelBob
          ? evaluateWalkBob(this.walkBobPhase, speedRatio, this.player.grounded, this.weaponId === 'knife', this.adsBlend)
          : { camBobX: 0, camBobY: 0, camRoll: 0, vmBobX: 0, vmBobY: 0, vmRoll: 0, vmPitch: 0, footstepIndex: 0 };
        this.walkCamRoll += (walkPose.camRoll - this.walkCamRoll) * Math.min(1, 14 * dt);
        const isThirdPerson = this.cheat.unlocked && this.cheat.thirdPerson;

        if (isThirdPerson) {
          const backX = Math.sin(this.player.yaw) * 3.1;
          const backZ = Math.cos(this.player.yaw) * 3.1;
          const rightX = Math.cos(this.player.yaw) * 0.45;
          const rightZ = -Math.sin(this.player.yaw) * 0.45;
          this.camera.position.set(
            this.player.x + backX + rightX,
            eyeY + 0.55 + walkPose.camBobY * 0.4 + this.landDip * 0.35,
            this.player.z + backZ + rightZ,
          );
          if (this.localBodyRig) {
            this.localBodyRig.root.visible = true;
            const localSpd = Math.hypot(this.player.vx, this.player.vz);
            const pPhase = (this.actorWalkPhases.get('local') ?? 0) + localSpd * dt * 2.15;
            this.actorWalkPhases.set('local', pPhase);
            const localS = Math.min(1, localSpd / 5.8);
            const swing = localS > 0.05 ? Math.sin(pPhase) * 0.62 * localS : Math.sin(this.elapsedTime * 1.8) * 0.025;
            const strideBounce = localS > 0.05 && this.player.grounded ? Math.abs(Math.sin(pPhase)) * 0.065 * localS : 0;
            this.localBodyRig.root.position.set(this.player.x, this.player.y + strideBounce, this.player.z);
            const spinYaw = this.cheat.spinbot ? this.elapsedTime * 18 : this.player.yaw;
            this.localBodyRig.root.rotation.set(0, spinYaw, 0);
            this.localBodyRig.invulnShield.visible = false;
            this.localBodyRig.leftLeg.rotation.x = swing;
            this.localBodyRig.rightLeg.rotation.x = -swing;
            this.localBodyRig.leftArm.rotation.x = -swing * 0.35;
            this.localBodyRig.rightArm.rotation.x = swing * 0.24;
            this.localBodyRig.upperBody.rotation.y = -Math.sin(pPhase) * 0.09 * localS;
            this.localBodyRig.upperBody.rotation.x = Math.max(-0.55, Math.min(0.6, this.player.pitch * 0.45 + localS * 0.09));
            this.localBodyRig.root.scale.y = 1 - this.crouchBlend * 0.28;
          }
        } else {
          const rightX = Math.cos(this.player.yaw);
          const rightZ = -Math.sin(this.player.yaw);
          this.camera.position.set(
            this.player.x + rightX * walkPose.camBobX,
            eyeY + walkPose.camBobY + this.landDip * 0.72,
            this.player.z + rightZ * walkPose.camBobX,
          );
          if (this.localBodyRig && !this.cheat.droneModeActive) {
            this.localBodyRig.root.visible = false;
          }
        }

        const shake = this.shakeTrauma * this.shakeTrauma * 0.04;
        const sx = (Math.random() - 0.5) * shake;
        const sy = (Math.random() - 0.5) * shake;
        const gPitchNudge = this.weaponId && WEAPONS[this.weaponId].category === 'grenades' && this.grenadeThrowState !== 'idle'
          ? (this.grenadeThrowState === 'windup' ? 0.015 : -0.025) * Math.sin((this.grenadeThrowTimer / Math.max(0.05, this.grenadeThrowDuration)) * Math.PI)
          : 0;
        const camRoll = isThirdPerson ? 0 : this.walkCamRoll + this.strafeTilt * 0.38;
        _euler.set(this.player.pitch + sx + gPitchNudge, this.player.yaw + sy, camRoll, 'YXZ');
        this.camera.quaternion.setFromEuler(_euler);

        const isSniper = this.weaponId === 'awp' || this.weaponId === 'ssg08';
        const hipFov = this.cheat.unlocked ? this.cheat.fovValue : this.settings.fov;
        const targetFov = this.scoped ? (this.weaponId === 'awp' ? 24 : this.weaponId === 'ssg08' ? 32 : 52) : hipFov;
        if (Math.abs(this.camera.fov - targetFov) > 0.2) {
          this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 16 * dt);
          this.camera.updateProjectionMatrix();
        }
        this.viewModelGroup.visible = !(this.scoped && isSniper) && !isThirdPerson;
      }
    }

    // Spring-damped weapon sway & strafe banking roll
    this.swayTargetX *= Math.pow(0.04, dt);
    this.swayTargetY *= Math.pow(0.04, dt);
    this.swayX += (this.swayTargetX - this.swayX) * Math.min(1, 14 * dt);
    this.swayY += (this.swayTargetY - this.swayY) * Math.min(1, 14 * dt);
    const targetTilt = (this.keys.has(this.settings.keybinds.left) ? 0.048 : 0) + (this.keys.has(this.settings.keybinds.right) ? -0.048 : 0);
    this.strafeTilt += (targetTilt - this.strafeTilt) * Math.min(1, 11 * dt);

    // Animate first-person viewmodel (figure-8 walk bob, landing spring, 11-knife choreography, 2-stage pin-pull grenades)
    if (this.viewRig && this.viewModelGroup.visible) {
      const def = WEAPONS[this.weaponId];
      const isSniper = this.weaponId === 'awp' || this.weaponId === 'ssg08';
      const adsTarget = this.scoped && !isSniper && this.viewRig.kind === 'gun' ? 1 : 0;
      this.adsBlend += (adsTarget - this.adsBlend) * Math.min(1, 16 * dt);

      const speedRatio = Math.min(1.25, Math.hypot(this.player.vx, this.player.vz) / 6.2);
      const isRemote = this.weaponId === 'drone_remote';
      const isKnife = this.weaponId === 'knife';
      const isGrenade = def.category === 'grenades';

      const walkPose = this.settings.viewmodelBob
        ? evaluateWalkBob(this.walkBobPhase, speedRatio, this.player.grounded, isKnife, this.adsBlend)
        : { camBobX: 0, camBobY: 0, camRoll: 0, vmBobX: 0, vmBobY: 0, vmRoll: 0, vmPitch: 0, footstepIndex: 0 };

      const bobScale = 1 - this.adsBlend * 0.72;
      const swayScale = 1 - this.adsBlend * 0.8;
      const idleBreathY = Math.sin(this.elapsedTime * 1.9) * 0.0045 * bobScale;
      const idleBreathX = Math.cos(this.elapsedTime * 0.95) * 0.0028 * bobScale;
      const reloadProgress = this.reloadTimer > 0 ? 1 - this.reloadTimer / Math.max(0.1, def.reloadTime) : 0;
      const reloadDip = this.reloadTimer > 0 ? Math.sin(reloadProgress * Math.PI) * -0.14 : 0;
      // Knives and grenades handle their own custom draw sweeps
      const equipDip = isKnife || isGrenade ? 0 : this.equipAnim * this.equipAnim * -0.24;
      const kickZ = this.recoilAmount * 0.44 * (1 - this.adsBlend * 0.35);
      const hipRight = isRemote ? 0 : isKnife ? 0.175 : isGrenade ? 0.132 : 0.21;
      const hipDown = isRemote ? -0.14 : isKnife ? -0.096 : isGrenade ? -0.036 : -0.142;
      const hipZ = isRemote ? -0.22 : isKnife ? -0.19 : isGrenade ? -0.21 : -0.135;
      const baseRight = hipRight + (0 - hipRight) * this.adsBlend;
      const baseDown = hipDown + (-0.118 - hipDown) * this.adsBlend;
      const baseZ = hipZ + (-0.055 - hipZ) * this.adsBlend;

      let knifeRootZ = 0;
      let rx = this.recoilAmount * 0.48 + this.swayY * 1.45 * swayScale + Math.sin(this.elapsedTime * 1.9) * 0.006 * bobScale + walkPose.vmPitch;
      let ry = this.swayX * 1.65 * swayScale;
      let rz = (this.strafeTilt + walkPose.vmRoll) * (1 - this.adsBlend * 0.85);

      // Authentic reload side tilt
      if (this.reloadTimer > 0) {
        const tilt = Math.sin(reloadProgress * Math.PI);
        rz += tilt * -0.52;
        rx += tilt * 0.24;
      }

      if (isKnife && this.viewRig.handPivot) {
        const kPose = evaluateKnifeAnimation(
          this.knifeModel,
          this.elapsedTime,
          speedRatio,
          this.equipAnim,
          this.inspectAnim,
          this.slashAnim,
          this.slashCombo,
          this.heavyStab,
        );
        knifeRootZ = kPose.rootZOffset;

        this.viewRig.handPivot.position.set(
          this.handBasePos.x + kPose.handPos.x,
          this.handBasePos.y + kPose.handPos.y,
          this.handBasePos.z + kPose.handPos.z,
        );
        this.viewRig.handPivot.rotation.set(kPose.handRot.x, kPose.handRot.y, kPose.handRot.z);

        if (this.viewRig.knifePivot) {
          this.viewRig.knifePivot.position.set(
            this.knifeBasePos.x + kPose.knifePos.x,
            this.knifeBasePos.y + kPose.knifePos.y,
            this.knifeBasePos.z + kPose.knifePos.z,
          );
          this.viewRig.knifePivot.rotation.set(
            this.knifeBaseRot.x + kPose.knifeRot.x,
            this.knifeBaseRot.y + kPose.knifeRot.y,
            this.knifeBaseRot.z + kPose.knifeRot.z,
          );
        }

        if (this.viewRig.butterflyHandle) {
          this.viewRig.butterflyHandle.rotation.z = kPose.h1RotZ;
          if (this.viewRig.butterflyHandle2) {
            this.viewRig.butterflyHandle2.rotation.z = kPose.h2RotZ;
          }
        }
        if (this.viewRig.flipBladePivot) {
          this.viewRig.flipBladePivot.rotation.z = kPose.flipBladeAngle;
        }
        if (this.viewRig.fingerRingPivot) {
          this.viewRig.fingerRingPivot.rotation.z = kPose.fingerSpinZ;
        }
      } else if (isGrenade && this.viewRig.grenadePivot) {
        const gType = this.weaponId as GrenadeType;
        const gProg = this.grenadeThrowState === 'idle'
          ? 0
          : Math.min(1, this.grenadeThrowTimer / Math.max(0.05, this.grenadeThrowDuration));
        const gPose = evaluateGrenadeAnimation(
          gType,
          this.elapsedTime,
          speedRatio,
          this.equipAnim,
          this.inspectAnim,
          this.grenadeThrowState,
          gProg,
          this.grenadeUnderhand,
        );
        this.viewRig.grenadePivot.position.set(
          this.grenadeBasePos.x + gPose.grenadePos.x,
          this.grenadeBasePos.y + gPose.grenadePos.y,
          this.grenadeBasePos.z + gPose.grenadePos.z,
        );
        this.viewRig.grenadePivot.rotation.set(
          this.grenadeBaseRot.x + gPose.grenadeRot.x,
          this.grenadeBaseRot.y + gPose.grenadeRot.y,
          this.grenadeBaseRot.z + gPose.grenadeRot.z,
        );
        if (this.viewRig.grenadeRightHand) {
          this.viewRig.grenadeRightHand.position.set(
            this.grenadeRHandBasePos.x + gPose.rightHandPos.x,
            this.grenadeRHandBasePos.y + gPose.rightHandPos.y,
            this.grenadeRHandBasePos.z + gPose.rightHandPos.z,
          );
          this.viewRig.grenadeRightHand.rotation.set(gPose.rightHandRot.x, gPose.rightHandRot.y, gPose.rightHandRot.z);
        }
        if (this.viewRig.grenadeLeftHand) {
          this.viewRig.grenadeLeftHand.position.set(
            this.grenadeLHandBasePos.x + gPose.leftHandPos.x,
            this.grenadeLHandBasePos.y + gPose.leftHandPos.y,
            this.grenadeLHandBasePos.z + gPose.leftHandPos.z,
          );
          this.viewRig.grenadeLeftHand.rotation.set(gPose.leftHandRot.x, gPose.leftHandRot.y, gPose.leftHandRot.z);
        }
        if (this.viewRig.grenadePinRing) {
          this.viewRig.grenadePinRing.position.set(
            this.grenadePinBasePos.x + gPose.pinOffset.x,
            this.grenadePinBasePos.y + gPose.pinOffset.y,
            this.grenadePinBasePos.z + gPose.pinOffset.z,
          );
          this.viewRig.grenadePinRing.rotation.z = gPose.pinRotZ;
        }
        if (this.viewRig.grenadeSpoon) {
          this.viewRig.grenadeSpoon.rotation.z = gPose.spoonRotZ;
        }
        if (this.viewRig.flameMesh) {
          this.viewRig.flameMesh.scale.set(
            0.088 * gPose.flameScale,
            0.142 * gPose.flameScale * (0.9 + Math.cos(this.elapsedTime * 19) * 0.16),
            1,
          );
          this.viewRig.flameMesh.rotation.z = gPose.flameLeanZ;
        }
      } else {
        if (this.inspectAnim > 0) {
          const t = 1 - this.inspectAnim;
          ry += Math.sin(t * Math.PI) * 0.85;
          rz += Math.sin(t * Math.PI) * -0.3;
          rx += Math.sin(t * Math.PI * 2) * 0.14;
        }
        if (this.equipAnim > 0) {
          const ep = Math.sin(this.equipAnim * Math.PI);
          rx += ep * 0.32;
          rz += ep * -0.22;
        }
      }

      this.viewRig.root.position.set(
        baseRight + walkPose.vmBobX + idleBreathX + this.swayX * swayScale,
        baseDown - walkPose.vmBobY - idleBreathY + reloadDip + equipDip + this.landDip * 0.55 + this.airLagY + this.swayY * swayScale,
        baseZ + kickZ + knifeRootZ,
      );
      this.viewRig.root.rotation.set(rx, ry, rz);

      // Drop & insert weapon magazine during reload
      if (this.viewRig.magazine) {
        if (this.reloadTimer > 0) {
          const drop = reloadProgress < 0.48
            ? reloadProgress / 0.48
            : Math.max(0, 1 - (reloadProgress - 0.48) / 0.42);
          this.viewRig.magazine.position.y = this.magBaseY - drop * 0.24;
        } else {
          this.viewRig.magazine.position.y = this.magBaseY;
        }
      }

      if (this.viewRig.slideOrBolt) {
        const rackKick = this.reloadTimer > 0 && reloadProgress > 0.82
          ? Math.sin(((reloadProgress - 0.82) / 0.18) * Math.PI) * 0.08
          : 0;
        this.viewRig.slideOrBolt.position.z = -0.17 + Math.min(0.06, this.muzzleFlashTimer * 1.1) + rackKick;
      }
      if (this.viewRig.muzzleFlash) {
        this.viewRig.muzzleFlash.visible = this.muzzleFlashTimer > 0 && this.viewRig.kind === 'gun';
        this.viewRig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
        const flashScale = 0.85 + Math.random() * 0.4;
        this.viewRig.muzzleFlash.scale.setScalar(flashScale);
      }
      if (this.viewRig.lockLed) {
        (this.viewRig.lockLed.material as THREE.MeshBasicMaterial).color.setHex(
          this.lockedTargetId ? 0xff3b30 : 0x38bdf8,
        );
      }
      if (this.viewRig.radarDot) {
        this.viewRig.radarDot.position.x = Math.sin(this.elapsedTime * 3) * 0.04;
        this.viewRig.radarDot.position.y = 0.015 + Math.cos(this.elapsedTime * 2) * 0.025;
      }
    }

    // Drift golden courtyard dust motes gently
    if (this.dustMotes) {
      this.dustMotes.rotation.y += dt * 0.012;
      this.dustMotes.position.y = Math.sin(this.elapsedTime * 0.4) * 0.22;
    }

    // Update spinning ejected brass shell casings
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.shellPool.push(sh.mesh);
        this.shells.splice(i, 1);
        continue;
      }
      sh.vy -= 13.5 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      if (sh.mesh.position.y < 0.02) {
        sh.mesh.position.y = 0.02;
        sh.vy = Math.abs(sh.vy) * 0.36;
        sh.vx *= 0.65;
        sh.vz *= 0.65;
      }
    }

    // Update operator 3D rigs (+ smooth remote interpolation, muzzle flash, hit flinch & hit flash!)
    this.actors.forEach((actor, id) => {
      const rig = this.actorRigs.get(id);
      if (!rig) return;

      // Smoothly interpolate remote multiplayer players & compute real velocity for leg swing!
      if (!actor.isBot && actor.netX !== undefined && actor.netY !== undefined && actor.netZ !== undefined) {
        const k = Math.min(1, dt * 16);
        const prevX = actor.x;
        const prevZ = actor.z;
        actor.x += (actor.netX - actor.x) * k;
        actor.y += (actor.netY - actor.y) * k;
        actor.z += (actor.netZ - actor.z) * k;
        if (actor.netYaw !== undefined) {
          actor.yaw += normalizeAngle(actor.netYaw - actor.yaw) * k;
        }
        if (actor.netPitch !== undefined) {
          actor.pitch += (actor.netPitch - actor.pitch) * k;
        }
        actor.vx = (actor.x - prevX) / Math.max(0.001, dt);
        actor.vz = (actor.z - prevZ) / Math.max(0.001, dt);
      }

      if (actor.hitFlashTimer && actor.hitFlashTimer > 0 && actor.isBot === false) {
        actor.hitFlashTimer = Math.max(0, actor.hitFlashTimer - dt);
      }
      if (actor.flinchTimer && actor.flinchTimer > 0 && actor.isBot === false) {
        actor.flinchTimer = Math.max(0, actor.flinchTimer - dt);
      }
      if (actor.muzzleFlashTimer && actor.muzzleFlashTimer > 0 && actor.isBot === false) {
        actor.muzzleFlashTimer = Math.max(0, actor.muzzleFlashTimer - dt);
      }

      rig.root.position.set(actor.x, actor.y, actor.z);
      rig.root.rotation.set(0, actor.yaw, 0);
      rig.invulnShield.visible = Boolean(actor.invulnerable || actor.inDroneMode);

      if (!actor.alive) {
        rig.root.rotation.x = Math.min(Math.PI / 2, rig.root.rotation.x + dt * 6);
        rig.root.position.y = Math.max(actor.y, 0.12);
        rig.upperBody.rotation.x = 0;
        rig.muzzleFlash.visible = false;
      } else {
        rig.root.rotation.x = 0;
        const spd = Math.hypot(actor.vx, actor.vz);
        const speedNorm = Math.min(1, spd / 5.4);
        const prevPhase = this.actorWalkPhases.get(id) ?? (id.charCodeAt(id.length - 1) * 1.1);
        const nextPhase = prevPhase + (spd > 0.25 ? spd * dt * 2.15 : 0);
        this.actorWalkPhases.set(id, nextPhase);

        const prevCrouch = this.actorCrouchBlends.get(id) ?? 0;
        const crouchVal = prevCrouch + ((actor.crouching ? 1 : 0) - prevCrouch) * Math.min(1, 12 * dt);
        this.actorCrouchBlends.set(id, crouchVal);

        const airborne = Math.abs(actor.vy) > 0.9;
        const swing = airborne
          ? 0.28
          : speedNorm > 0.06
            ? Math.sin(nextPhase) * 0.64 * speedNorm
            : Math.sin(this.elapsedTime * 1.8 + prevPhase) * 0.024;
        const strideLift = !airborne && speedNorm > 0.08 ? Math.abs(Math.sin(nextPhase)) * 0.068 * speedNorm : 0;
        const idleBreath = speedNorm <= 0.08 ? Math.sin(this.elapsedTime * 1.9 + prevPhase) * 0.014 : 0;

        rig.root.position.y = actor.y + strideLift + idleBreath;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = airborne ? -0.36 : -swing;
        rig.leftArm.rotation.x = -swing * 0.36;
        rig.rightArm.rotation.x = swing * 0.26;
        rig.upperBody.rotation.y = !airborne && speedNorm > 0.08 ? -Math.sin(nextPhase) * 0.1 * speedNorm : 0;
        const flinchKick = actor.flinchTimer && actor.flinchTimer > 0 ? Math.sin((actor.flinchTimer / 0.2) * Math.PI) * 0.28 : 0;
        rig.upperBody.rotation.x = Math.max(-0.55, Math.min(0.65, actor.pitch * 0.45 + flinchKick + speedNorm * 0.085));
        rig.root.scale.y = 1 - crouchVal * 0.28;
        rig.muzzleFlash.visible = Boolean(actor.muzzleFlashTimer && actor.muzzleFlashTimer > 0);
        if (rig.muzzleFlash.visible) {
          rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
        }
      }

      if (actor.hitFlashTimer && actor.hitFlashTimer > 0) {
        rig.bodyMat.emissive.setHex(0xffffff);
        rig.bodyMat.emissiveIntensity = 0.65;
        rig.vestMat.emissive.setHex(0xffffff);
        rig.vestMat.emissiveIntensity = 0.55;
        rig.headMat.emissive.setHex(0xffd43b);
        rig.headMat.emissiveIntensity = 0.35;
        rig.wasHitFlashing = true;
      } else if (rig.wasHitFlashing) {
        rig.bodyMat.emissive.setHex(0x000000);
        rig.bodyMat.emissiveIntensity = 0;
        rig.vestMat.emissive.setHex(0x000000);
        rig.vestMat.emissiveIntensity = 0;
        rig.headMat.emissive.setHex(0x000000);
        rig.headMat.emissiveIntensity = 0;
        rig.wasHitFlashing = false;
      }
    });

    // Update drone rotors & strobe
    this.drones.forEach((dr) => {
      const rig = this.droneRigs.get(dr.id);
      if (!rig) return;
      rig.root.position.set(dr.x, dr.y, dr.z);
      rig.root.rotation.set(dr.pitch * 0.4, dr.yaw, 0);
      rig.rotors.forEach((r) => { r.rotation.y += dt * 36; });
      rig.strobe.visible = Math.floor(this.elapsedTime * 10) % 2 === 0;
    });

    // Update particles (supports both Mesh debris and Sprite puffs!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        if (p.mesh instanceof THREE.Sprite) {
          (p.mesh.material as THREE.SpriteMaterial).dispose();
        }
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sc = Math.max(0.05, p.mesh.scale.x + p.scaleRate * dt);
      p.mesh.scale.setScalar(sc);
      if (p.mesh instanceof THREE.Sprite) {
        (p.mesh.material as THREE.SpriteMaterial).opacity = Math.max(0, (p.life / p.maxLife) * 0.72);
      }
    }

    // Update shockwaves (shared geometry; dispose only per-ring material)
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const s = sw.mesh.scale.x + sw.expandRate * dt;
        sw.mesh.scale.setScalar(s);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (sw.life / sw.maxLife) * 0.85;
      }
    }

    // Update knife slash trails (shared geometry; dispose only per-trail material)
    for (let i = this.slashTrails.length - 1; i >= 0; i--) {
      const st = this.slashTrails[i];
      st.life -= dt;
      if (st.life <= 0) {
        this.camera.remove(st.mesh);
        (st.mesh.material as THREE.Material).dispose();
        this.slashTrails.splice(i, 1);
      } else {
        (st.mesh.material as THREE.MeshBasicMaterial).opacity = (st.life / st.maxLife) * 0.9;
        st.mesh.scale.x += dt * 3.5;
      }
    }

    // Update pooled dynamic lights (never add/remove from scene -> zero shader recompilation!)
    for (const dl of this.lightPool) {
      if (dl.life <= 0) continue;
      dl.life -= dt;
      if (dl.life <= 0) {
        dl.owner = null;
        dl.light.intensity = 0;
      } else if (!dl.owner) {
        dl.light.intensity = dl.peakIntensity * (dl.life / dl.maxLife);
      }
    }

    // Float & age damage popups
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const dp = this.damagePopups[i];
      dp.life -= dt;
      dp.worldPos.y += dt * 0.85;
      if (dp.life <= 0) this.damagePopups.splice(i, 1);
    }

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.line.material as THREE.LineBasicMaterial).opacity = tr.life / tr.maxLife;
      }
    }

    // Prune kill feed entries older than 7s
    const cutoff = performance.now() - 7000;
    while (this.killFeed.length > 0 && this.killFeed[this.killFeed.length - 1].timestamp < cutoff) {
      this.killFeed.pop();
    }
  }

  private projectPoint(x: number, y: number, z: number, w: number, h: number): { x: number; y: number; inFront: boolean } {
    _v2.set(x, y, z).project(this.camera);
    return {
      x: ((_v2.x + 1) / 2) * w,
      y: ((-_v2.y + 1) / 2) * h,
      inFront: _v2.z >= -1 && _v2.z <= 1,
    };
  }

  private emitHud(force: boolean) {
    if (this.disposed && !force) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const def = WEAPONS[this.weaponId];
    const st = this.ammoMap[this.weaponId] ?? { mag: def.magSize, reserve: def.reserveAmmo };
    const speed = Math.hypot(this.player.vx, this.player.vz);
    const eye = this.cheat.droneModeActive && this.controlledDrone
      ? { x: this.controlledDrone.x, y: this.controlledDrone.y, z: this.controlledDrone.z }
      : this.getEyePosition();

    // Project enemies for WH ESP & Drone lock indicator
    const projectedEnemies: ProjectedEnemy[] = [];
    let lockedTargetScreen: { x: number; y: number } | null = null;
    let lockedTargetDistance = 0;

    if (this.phase === 'playing') {
      this.actors.forEach((actor) => {
        if (!actor.alive) return;
        if (this.cheat.whTeamCheck && actor.team === this.localTeam && !this.cheat.droneModeActive) {
          // Still show enemies for drone lock
          return;
        }
        const feet = this.projectPoint(actor.x, actor.y, actor.z, w, h);
        const head = this.projectPoint(actor.x, actor.y + (actor.crouching ? 1.18 : PLAYER_HEIGHT), actor.z, w, h);
        if (!feet.inFront || !head.inFront) return;
        const boxH = Math.max(18, Math.abs(feet.y - head.y));
        const boxW = boxH * 0.56;
        const distance = Math.hypot(actor.x - eye.x, actor.y - eye.y, actor.z - eye.z);
        const isLocked = actor.id === this.lockedTargetId;
        if (isLocked) {
          lockedTargetScreen = { x: (feet.x + head.x) / 2, y: (feet.y + head.y) / 2 };
          lockedTargetDistance = Math.round(distance);
        }
        if (this.cheat.whEnabled && this.cheat.unlocked) {
          projectedEnemies.push({
            id: actor.id,
            name: actor.name,
            team: actor.team,
            hp: actor.hp,
            maxHp: actor.maxHp,
            armor: actor.armor,
            weaponName: WEAPONS[actor.weaponId]?.name ?? actor.weaponId,
            distance: Math.round(distance),
            screenX: feet.x,
            screenY: feet.y,
            headX: head.x,
            headY: head.y,
            boxW,
            boxH,
            visible: hasLineOfSight(eye, { x: actor.x, y: actor.y + 1.4, z: actor.z }, this.currentBulletBoxes, this.currentMap.ramps),
            isLocked,
            isAimTarget: actor.id === this.aimTargetId,
            invulnerable: Boolean(actor.invulnerable || actor.inDroneMode),
          });
        }
      });
    }

    // Project grenades for Grenade WH ESP
    const projectedGrenades: ProjectedGrenade[] = [];
    if (this.phase === 'playing' && this.cheat.unlocked && this.cheat.grenadeWhEnabled) {
      this.grenades.forEach((g) => {
        const p = this.projectPoint(g.x, g.y, g.z, w, h);
        if (!p.inFront) return;
        const distance = Math.hypot(g.x - eye.x, g.y - eye.y, g.z - eye.z);
        const trajectoryScreen: Array<{ x: number; y: number }> = [];
        if (this.cheat.grenadeWhTrajectory && !g.detonated) {
          for (const pt of g.trajectory) {
            const sp = this.projectPoint(pt.x, pt.y, pt.z, w, h);
            if (sp.inFront) trajectoryScreen.push({ x: sp.x, y: sp.y });
          }
        }
        const radiusScreen = Math.max(16, Math.min(180, (420 / Math.max(2, distance))));
        projectedGrenades.push({
          id: g.id,
          type: g.type,
          screenX: p.x,
          screenY: p.y,
          distance: Math.round(distance),
          fuse: Math.max(0, g.fuse),
          detonated: g.detonated,
          effectTimer: Math.max(0, g.effectTimer),
          trajectoryScreen,
          radiusScreen,
        });
      });
    }

    // Minimap / Scoreboard roster
    const players: HudSnapshot['players'] = [
      {
        id: this.localId,
        name: this.localName,
        team: this.localTeam,
        x: this.player.x,
        z: this.player.z,
        yaw: this.player.yaw,
        alive: this.player.alive,
        isLocal: true,
        kills: this.player.kills,
        deaths: this.player.deaths,
        hp: this.player.hp,
      },
    ];
    this.actors.forEach((a) => {
      players.push({
        id: a.id,
        name: a.name,
        team: a.team,
        x: a.x,
        z: a.z,
        yaw: a.yaw,
        alive: a.alive,
        isLocal: false,
        kills: a.kills,
        deaths: a.deaths,
        hp: a.hp,
      });
    });

    const lockedTargetName = this.lockedTargetId ? (this.actors.get(this.lockedTargetId)?.name ?? null) : null;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      team: this.localTeam,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      armor: Math.round(this.player.armor),
      hasHelmet: this.player.hasHelmet,
      hasDefuseKit: this.player.hasDefuseKit,
      money: this.player.money,
      ammo: st.mag,
      reserveAmmo: st.reserve,
      reloading: this.reloadTimer > 0,
      scoped: this.scoped,
      weaponId: this.weaponId,
      knifeModel: this.knifeModel,
      inventory: {
        primary: this.inventory.primary,
        secondary: this.inventory.secondary,
        grenades: [...this.inventory.grenades],
        grenadeCounts: { ...this.inventory.grenadeCounts },
      },
      nearbyWeaponPickup: this.nearbyWeaponPickup,
      bombState: this.bombState ? { ...this.bombState } : null,
      chatMessages: this.chatMessages.slice(-8),
      chatOpen: this.chatOpen,
      lossStreak: this.localTeam === 'CT' ? this.lossStreakCT : this.lossStreakT,
      economyEnabled: this.gameMode === 'bomb',
      canBuy: this.gameMode !== 'bomb' || this.buyTimeLeft > 0,
      scoreCT: this.scoreCT,
      scoreT: this.scoreT,
      roundNumber: this.roundNumber,
      roundTimeLeft: Math.ceil(this.roundTimeLeft),
      freezeTimeLeft: this.gameMode === 'bomb' ? Math.max(0, this.freezeTimeLeft) : 0,
      maxRounds: this.gameMode === 'bomb' ? BOMB_MAX_ROUNDS : this.maxRounds,
      crosshairSpread: calculateWeaponSpread(def, speed, this.player.grounded, this.player.crouching, this.recoilAmount, this.scoped),
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      hitMarkerKill: this.hitMarkerKill,
      killFlashTimer: this.killFlashTimer,
      damagePopups: this.damagePopups
        .map((dp) => {
          const p = this.projectPoint(dp.worldPos.x, dp.worldPos.y, dp.worldPos.z, w, h);
          if (!p.inFront) return null;
          return {
            id: dp.id,
            text: dp.text,
            screenX: p.x,
            screenY: p.y,
            color: dp.color,
            alpha: Math.max(0, Math.min(1, dp.life / dp.maxLife)),
            headshot: dp.headshot,
          };
        })
        .filter((x): x is DamagePopup => x !== null),
      flashBlindAmount: this.flashBlindAmount,
      damageVignette: this.damageVignette,
      speed: Math.round(speed * 34),
      droneModeActive: this.cheat.droneModeActive,
      droneAltitude: this.controlledDrone ? Math.max(0, Number(this.controlledDrone.y.toFixed(1))) : 0,
      droneSpeed: this.controlledDrone ? Math.round(Math.hypot(this.controlledDrone.vx, this.controlledDrone.vy, this.controlledDrone.vz) * 3.6) : 0,
      droneRemoteActive: this.weaponId === 'drone_remote',
      lockedTargetName,
      lockedTargetDistance,
      lockedTargetScreen,
      bodyInvulnerable: this.cheat.droneModeActive,
      killFeed: [...this.killFeed],
      players,
      projectedEnemies,
      projectedGrenades,
      winnerTeam: this.winnerTeam,
      roundBanner: this.roundBanner,
      multiplayerConnected: this.wsConnected,
      onlineCount: Array.from(this.actors.values()).filter((a) => !a.isBot).length + 1,
      roomId: this.roomId,
      roomName: this.roomName,
      mapId: this.currentMap.id,
      gameMode: this.gameMode,
      gunGameStep: this.gunGameStep,
      gunGameTotal: GUNGAME_LADDER.length,
      fps: this.fps,
      muted: soundEngine.muted,
      pointerLocked: this.pointerLocked,
      lastEloDelta: this.lastEloDelta,
    });
  }

  private connectWebSocket() {
    if (this.disposed || typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.wsConnected = true;
        this.sendWs({
          type: 'join',
          roomId: this.roomId,
          roomName: this.roomName,
          mode: this.gameMode,
          mapId: this.currentMap.id,
          name: this.localName,
          team: this.localTeam,
          weaponId: this.weaponId,
          knifeModel: this.knifeModel,
        });
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerMessage;
          this.handleServerMessage(msg);
        } catch {
          // Ignore malformed packet
        }
      };
      ws.onclose = () => {
        this.wsConnected = false;
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 4000);
        }
      };
      ws.onerror = () => {
        this.wsConnected = false;
      };
    } catch {
      this.wsConnected = false;
    }
  }

  private sendWs(msg: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleServerMessage(msg: ServerMessage) {
    if (msg.type === 'welcome') {
      this.localId = msg.playerId;
      // Do not let a stale/default room mode overwrite an active 5v5 Bomb match
      if (this.phase !== 'playing' || msg.mode === '1v1') {
        this.gameMode = msg.mode;
        this.botsEnabled = msg.mode !== '1v1';
      }
      this.roomName = msg.roomName || this.roomId;
      if (this.phase !== 'playing' && msg.mapId && msg.mapId !== this.currentMap.id) {
        this.currentMap = getMapById(msg.mapId);
        this.applyLightingForMap(this.currentMap);
        this.buildArena();
      }
      if (!this.botsEnabled) {
        this.clearBots();
      }
      if (msg.mode === '1v1' && msg.assignedTeam !== this.localTeam) {
        this.localTeam = msg.assignedTeam;
        if (this.localBodyRig) {
          this.scene.remove(this.localBodyRig.root);
        }
        this.localBodyRig = buildOperatorModel(this.localTeam, this.mapMats.contactShadow);
        this.localBodyRig.root.visible = false;
        this.scene.add(this.localBodyRig.root);
        this.respawnLocal();
      }
      for (const p of msg.players) {
        if (p.id === this.localId) continue;
        this.upsertRemotePlayer(p);
      }
      this.emitHud(true);
    } else if (msg.type === 'player:joined' || msg.type === 'player:updated') {
      if (msg.player.id === this.localId) return;
      this.upsertRemotePlayer(msg.player);
    } else if (msg.type === 'player:left') {
      const rig = this.actorRigs.get(msg.playerId);
      if (rig) {
        this.scene.remove(rig.root);
        this.actorRigs.delete(msg.playerId);
      }
      this.actors.delete(msg.playerId);
      if (this.gameMode === 'bomb') this.checkWinCondition();
    } else if (msg.type === 'weapon:fired') {
      if (msg.shooterId === this.localId) return;
      soundEngine.playShot(msg.weaponId, true);
      const shooter = this.actors.get(msg.shooterId);
      if (shooter) shooter.muzzleFlashTimer = 0.085;
      this.spawnTracer(msg.origin, msg.hitPoint, 0xffe4a0);
    } else if (msg.type === 'grenade:thrown') {
      this.addGrenade(msg.grenade);
    } else if (msg.type === 'drone:launched') {
      this.addDrone(msg.drone);
    } else if (msg.type === 'drone:exploded') {
      soundEngine.playExplosion();
      this.spawnExplosionVisual({ x: msg.x, y: msg.y, z: msg.z }, 1.25);
    } else if (msg.type === 'player:damaged') {
      if (msg.victimId === this.localId) {
        this.player.hp = msg.hp;
        this.player.armor = msg.armor;
        this.damageVignette = Math.min(1, this.damageVignette + 0.55);
      } else {
        const victim = this.actors.get(msg.victimId);
        if (victim) {
          victim.hp = msg.hp;
          victim.armor = msg.armor;
          victim.hitFlashTimer = 0.11;
          victim.flinchTimer = 0.2;
          this.spawnSparks({ x: victim.x, y: victim.y + 1.25, z: victim.z }, msg.headshot ? 0xffd43b : 0xd93829, 7);
        }
      }
    } else if (msg.type === 'player:killed') {
      this.scoreCT = Math.max(this.scoreCT, msg.scoreCT);
      this.scoreT = Math.max(this.scoreT, msg.scoreT);
      if (msg.victimId !== this.localId) {
        const victim = this.actors.get(msg.victimId);
        if (victim && victim.alive) {
          victim.alive = false;
          victim.hp = 0;
          victim.deaths += 1;
        }
      }
      if (this.gameMode === 'bomb') this.checkWinCondition();
    } else if (msg.type === 'player:respawn') {
      if (msg.playerId === this.localId) {
        this.player.x = msg.x;
        this.player.y = msg.y;
        this.player.z = msg.z;
        this.player.hp = msg.hp;
        this.player.armor = 100;
        this.player.alive = true;
      } else {
        const remote = this.actors.get(msg.playerId);
        if (remote) {
          remote.x = msg.x;
          remote.y = msg.y;
          remote.z = msg.z;
          remote.netX = msg.x;
          remote.netY = msg.y;
          remote.netZ = msg.z;
          remote.hp = msg.hp;
          remote.armor = 100;
          remote.alive = true;
        }
      }
    } else if (msg.type === 'chat') {
      this.pushChat(msg.sender, msg.team, msg.text, false);
      this.emitHud(true);
    }
  }

  private upsertRemotePlayer(p: {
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
  }) {
    let actor = this.actors.get(p.id);
    if (!actor) {
      actor = {
        ...p,
        vx: 0,
        vy: 0,
        vz: 0,
        netX: p.x,
        netY: p.y,
        netZ: p.z,
        netYaw: p.yaw,
        netPitch: p.pitch,
        maxHp: 100,
        hasHelmet: true,
        isBot: false,
        isLocal: false,
      };
      this.actors.set(p.id, actor);
      const rig = buildOperatorModel(p.team, this.mapMats.contactShadow);
      this.scene.add(rig.root);
      this.actorRigs.set(p.id, rig);
    } else {
      actor.name = p.name;
      actor.team = p.team;
      actor.netX = p.x;
      actor.netY = p.y;
      actor.netZ = p.z;
      actor.netYaw = p.yaw;
      actor.netPitch = p.pitch;
      actor.hp = p.hp;
      actor.armor = p.armor;
      const wasAlive = actor.alive;
      actor.alive = p.alive;
      actor.crouching = p.crouching;
      actor.weaponId = p.weaponId;
      actor.knifeModel = p.knifeModel;
      actor.kills = p.kills;
      actor.deaths = p.deaths;
      actor.invulnerable = p.invulnerable;
      actor.inDroneMode = p.inDroneMode;
      if (wasAlive && !actor.alive && this.gameMode === 'bomb') {
        this.checkWinCondition();
      }
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.clearTimeout(this.reconnectTimer);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.ws?.close();
    this.mapMats.dispose();
    this.particleGeo.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.bulletHoleGeo.dispose();
    this.bulletHoleMat?.dispose();
    this.scorchGeo.dispose();
    this.scorchMat?.dispose();
    this.shockwaveGeo.dispose();
    this.slashTrailGeo.dispose();
    this.sparkMatCache.forEach((m) => m.dispose());
    this.sparkMatCache.clear();
    this.viewRigCache.clear();
    if (this.dustMotes) {
      this.dustMotes.geometry.dispose();
      (this.dustMotes.material as THREE.Material).dispose();
    }
    if (this.bloomPass) {
      this.bloomPass.dispose();
    }
    if (this.composer) {
      this.composer.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
