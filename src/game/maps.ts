import { MAP_BOXES, SPAWN_POINTS as MIRAGE_SPAWNS, BOT_WAYPOINTS as MIRAGE_WAYPOINTS } from './mapData';
import { GameMode, MapBox, MapId, MapRamp, Team, Vec3, WeaponId } from './types';

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  shapeLabel: string;
  accent: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  arenaRadius: number;
  minY: number;
  floorY: number;
  boxes: MapBox[];
  ramps: MapRamp[];
  spawns: Record<Team, Vec3[]>;
  waypoints: Vec3[];
  siteLabels: Array<{ label: string; x: number; z: number }>;
  radarOutline: Array<{ x: number; z: number }>;
}

/** Gun Game (Гонка вооружений) weapon progression ladder */
export const GUNGAME_LADDER: WeaponId[] = [
  'glock_18',
  'usp_s',
  'deagle',
  'mp9',
  'p90',
  'nova',
  'famas',
  'm4a4',
  'ak47',
  'ssg08',
  'awp',
  'knife',
];

export const GAME_MODE_META: Record<GameMode, { name: string; short: string; desc: string; color: string }> = {
  dm: {
    name: 'Бой насмерть',
    short: 'DM',
    desc: 'Командный бой с игроками и ботами',
    color: '#e8a331',
  },
  '1v1': {
    name: 'Дуэль 1 на 1',
    short: '1v1',
    desc: 'Без ботов, авто-баланс за разные команды',
    color: '#38bdf8',
  },
  gungame: {
    name: 'Гонка вооружений',
    short: 'GG',
    desc: 'Новый ствол за каждый фраг — финал с ножом',
    color: '#a855f7',
  },
  sniper: {
    name: 'Снайперы AWP',
    short: 'AWP',
    desc: 'Только AWP, SSG-08 и нож на высотах',
    color: '#22c55e',
  },
  knife: {
    name: 'Ножевая арена',
    short: 'KNIFE',
    desc: 'Только ножи и ускоренное движение',
    color: '#ef4444',
  },
  bomb: {
    name: '5v5 Бомба',
    short: '5v5',
    desc: 'Закладка C4, раунды с $800, экономика CS2 и равные боты',
    color: '#f59e0b',
  },
};

/** Helper to generate a polygonal perimeter ring of angled walls (hex, octagon, 12-gon, diamond!). */
function buildPolygonWalls(
  prefix: string,
  sides: number,
  rx: number,
  rz: number,
  height: number,
  thickness: number,
  yBottom: number,
  texture: MapBox['texture'],
  rotOffset = 0,
): { walls: MapBox[]; outline: Array<{ x: number; z: number }> } {
  const walls: MapBox[] = [];
  const outline: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < sides; i++) {
    const a1 = rotOffset + (i / sides) * Math.PI * 2;
    const a2 = rotOffset + ((i + 1) / sides) * Math.PI * 2;
    const x1 = Math.cos(a1) * rx;
    const z1 = Math.sin(a1) * rz;
    const x2 = Math.cos(a2) * rx;
    const z2 = Math.sin(a2) * rz;
    outline.push({ x: x1, z: z1 });
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    const len = Math.hypot(x2 - x1, z2 - z1) + thickness * 0.55;
    const rotY = -Math.atan2(z2 - z1, x2 - x1);
    walls.push({
      id: `${prefix}_${i}`,
      x: mx,
      y: yBottom,
      z: mz,
      w: len,
      h: height,
      d: thickness,
      rotY,
      kind: 'wall',
      texture,
      blocksBullets: true,
    });
  }
  return { walls, outline };
}

// ── MAP 1: MIRAGE COURTYARD (Upgraded with smooth continuous sloped ramps!) ──
const MIRAGE_RAMPS: MapRamp[] = [
  // Smooth continuous ramp climbs onto central sniper platform from West & East
  { id: 'mirage_ramp_w', x: -5.4, z: 0, w: 3.6, d: 4.4, yLow: 0, yHigh: 1.2, rotY: Math.PI / 2, texture: 'concrete' },
  { id: 'mirage_ramp_e', x: 5.4, z: 0, w: 3.6, d: 4.4, yLow: 0, yHigh: 1.2, rotY: -Math.PI / 2, texture: 'concrete' },
];

// ── MAP 2: TERRACOTTA CANYON (Octagonal winding valley with sunken river bed & sweeping continuous slopes!) ──
const canyonRing = buildPolygonWalls('canyon_cliff', 8, 42, 34, 13.5, 3.2, -2.0, 'sandstone', Math.PI / 8);
const CANYON_BOXES: MapBox[] = [
  // Lower valley floor (sunken canyon riverbed y = -1.2!)
  { id: 'can_floor_low', x: 0, y: -2.0, z: 0, w: 96, h: 0.8, d: 86, kind: 'floor', texture: 'sandstone', walkable: true, blocksBullets: true },
  ...canyonRing.walls,

  // West Upper Mesa Plateau (y = 2.6) — angled ridge
  { id: 'can_mesa_w', x: -24, y: -1.2, z: -2, w: 22, h: 3.8, d: 34, rotY: 0.14, kind: 'floor', texture: 'plaster', walkable: true, blocksBullets: true },
  // East Upper Mesa Plateau (y = 2.6) — opposite S-curve ridge
  { id: 'can_mesa_e', x: 24, y: -1.2, z: 2, w: 22, h: 3.8, d: 34, rotY: -0.14, kind: 'floor', texture: 'plaster', walkable: true, blocksBullets: true },

  // North & South Ridge Terraces (y = 1.6)
  { id: 'can_terrace_n', x: 0, y: -1.2, z: -22, w: 34, h: 2.8, d: 14, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'can_terrace_s', x: 0, y: -1.2, z: 22, w: 34, h: 2.8, d: 14, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },

  // High Central Arched Stone Bridge spanning across the sunken canyon (y = 2.6)!
  { id: 'can_bridge', x: 0, y: 2.0, z: 0, w: 28, h: 0.6, d: 6.2, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'can_bridge_p1', x: -8.5, y: -1.2, z: 0, w: 1.8, h: 3.2, d: 5.4, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'can_bridge_p2', x: 8.5, y: -1.2, z: 0, w: 1.8, h: 3.2, d: 5.4, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'can_bridge_rail_n', x: 0, y: 2.6, z: -2.95, w: 24, h: 0.85, d: 0.35, kind: 'barrier', texture: 'trim', blocksBullets: true },
  { id: 'can_bridge_rail_s', x: 0, y: 2.6, z: 2.95, w: 24, h: 0.85, d: 0.35, kind: 'barrier', texture: 'trim', blocksBullets: true },

  // Angled sandstone canyon monoliths & diagonal sniper cover
  { id: 'can_rock_1', x: -16, y: 2.6, z: -12, w: 3.8, h: 4.8, d: 2.8, rotY: 0.42, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'can_rock_2', x: 16, y: 2.6, z: 12, w: 3.8, h: 4.8, d: 2.8, rotY: -0.42, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'can_crate_w', x: -24, y: 2.6, z: 2, w: 2.4, h: 1.7, d: 2.4, rotY: 0.25, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'can_crate_e', x: 24, y: 2.6, z: -2, w: 2.4, h: 1.7, d: 2.4, rotY: -0.25, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'can_crate_low_1', x: -4.5, y: -1.2, z: -8, w: 2.6, h: 1.6, d: 2.2, rotY: 0.52, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'can_crate_low_2', x: 4.5, y: -1.2, z: 8, w: 2.6, h: 1.6, d: 2.2, rotY: -0.52, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'can_boulder_n', x: -6, y: 1.6, z: -18.5, w: 4.2, h: 1.35, d: 1.4, rotY: 0.18, kind: 'barrier', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'can_boulder_s', x: 6, y: 1.6, z: 18.5, w: 4.2, h: 1.35, d: 1.4, rotY: -0.18, kind: 'barrier', texture: 'concrete', walkable: true, blocksBullets: true },
];

const CANYON_RAMPS: MapRamp[] = [
  // Long continuous valley descents/ascents between sunken riverbed (-1.2) and N/S terraces (+1.6)
  { id: 'can_ramp_n', x: 0, z: -11.5, w: 6.4, d: 8.2, yLow: -1.2, yHigh: 1.6, rotY: Math.PI, texture: 'sandstone' },
  { id: 'can_ramp_s', x: 0, z: 11.5, w: 6.4, d: 8.2, yLow: -1.2, yHigh: 1.6, rotY: 0, texture: 'sandstone' },
  // Sweeping side slopes from lower canyon floor (-1.2) directly up to West/East upper mesas (+2.6)
  { id: 'can_ramp_w_n', x: -12, z: -10, w: 4.6, d: 10.5, yLow: -1.2, yHigh: 2.6, rotY: -Math.PI / 2, texture: 'concrete' },
  { id: 'can_ramp_w_s', x: -12, z: 10, w: 4.6, d: 10.5, yLow: -1.2, yHigh: 2.6, rotY: -Math.PI / 2, texture: 'concrete' },
  { id: 'can_ramp_e_n', x: 12, z: -10, w: 4.6, d: 10.5, yLow: -1.2, yHigh: 2.6, rotY: Math.PI / 2, texture: 'concrete' },
  { id: 'can_ramp_e_s', x: 12, z: 10, w: 4.6, d: 10.5, yLow: -1.2, yHigh: 2.6, rotY: Math.PI / 2, texture: 'concrete' },
  // Gentle sloped crest linking North/South terraces to Upper Bridge approaches
  { id: 'can_ramp_wn_up', x: -18, z: -19, w: 5.0, d: 7.4, yLow: 1.6, yHigh: 2.6, rotY: -Math.PI / 4, texture: 'sandstone' },
  { id: 'can_ramp_es_up', x: 18, z: 19, w: 5.0, d: 7.4, yLow: 1.6, yHigh: 2.6, rotY: 0.75 * Math.PI, texture: 'sandstone' },
];

// ── MAP 3: SKY CITADEL (12-sided circular fortress ring with radial ramps converging onto high central rotunda!) ──
const citadelRing = buildPolygonWalls('cit_wall', 12, 36, 36, 7.2, 2.8, -0.5, 'concrete', 0);
const CITADEL_BOXES: MapBox[] = [
  // Outer moat ring base (y = 0)
  { id: 'cit_floor_base', x: 0, y: -0.6, z: 0, w: 80, h: 0.6, d: 80, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...citadelRing.walls,

  // Raised Mid Ring Terrace (y = 1.4) formed by 4 wide platforms leaving sunken outer lanes
  { id: 'cit_mid_plat', x: 0, y: 0, z: 0, w: 28, h: 1.4, d: 28, rotY: Math.PI / 4, kind: 'floor', texture: 'sandstone', walkable: true, blocksBullets: true },

  // High Central Rotunda Citadel Core (y = 3.2)!
  { id: 'cit_center_core', x: 0, y: 1.4, z: 0, w: 12.5, h: 1.8, d: 12.5, kind: 'floor', texture: 'trim', walkable: true, blocksBullets: true },
  // 4 radial stone columns on the rotunda supporting the open sky dome canopy
  { id: 'cit_col_1', x: -4.8, y: 3.2, z: -4.8, w: 1.4, h: 5.6, d: 1.4, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'cit_col_2', x: 4.8, y: 3.2, z: -4.8, w: 1.4, h: 5.6, d: 1.4, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'cit_col_3', x: -4.8, y: 3.2, z: 4.8, w: 1.4, h: 5.6, d: 1.4, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'cit_col_4', x: 4.8, y: 3.2, z: 4.8, w: 1.4, h: 5.6, d: 1.4, kind: 'pillar', texture: 'sandstone', blocksBullets: true },

  // Diagonal outer bunker shields / angled sniper screens
  { id: 'cit_sh_n', x: 0, y: 0, z: -24, w: 8.5, h: 2.2, d: 1.4, rotY: 0, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 'cit_sh_s', x: 0, y: 0, z: 24, w: 8.5, h: 2.2, d: 1.4, rotY: 0, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 'cit_sh_w', x: -24, y: 0, z: 0, w: 1.4, h: 2.2, d: 8.5, rotY: 0, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 'cit_sh_e', x: 24, y: 0, z: 0, w: 1.4, h: 2.2, d: 8.5, rotY: 0, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  // Angled inner cover blocks on the central peak
  { id: 'cit_box_c', x: 0, y: 3.2, z: 0, w: 2.6, h: 1.4, d: 2.6, rotY: Math.PI / 4, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
];

const CITADEL_RAMPS: MapRamp[] = [
  // 4 Outer radial ascents from moat (y=0) -> mid ring terrace (y=1.4)
  { id: 'cit_out_n', x: 0, z: -18.5, w: 6.2, d: 6.8, yLow: 0, yHigh: 1.4, rotY: 0, texture: 'sandstone' },
  { id: 'cit_out_s', x: 0, z: 18.5, w: 6.2, d: 6.8, yLow: 0, yHigh: 1.4, rotY: Math.PI, texture: 'sandstone' },
  { id: 'cit_out_w', x: -18.5, z: 0, w: 6.2, d: 6.8, yLow: 0, yHigh: 1.4, rotY: Math.PI / 2, texture: 'sandstone' },
  { id: 'cit_out_e', x: 18.5, z: 0, w: 6.2, d: 6.8, yLow: 0, yHigh: 1.4, rotY: -Math.PI / 2, texture: 'sandstone' },
  // 4 Upper radial ascents from mid terrace (y=1.4) -> central rotunda peak (y=3.2)!
  { id: 'cit_in_n', x: 0, z: -9.8, w: 4.8, d: 7.2, yLow: 1.4, yHigh: 3.2, rotY: 0, texture: 'concrete' },
  { id: 'cit_in_s', x: 0, z: 9.8, w: 4.8, d: 7.2, yLow: 1.4, yHigh: 3.2, rotY: Math.PI, texture: 'concrete' },
  { id: 'cit_in_w', x: -9.8, z: 0, w: 4.8, d: 7.2, yLow: 1.4, yHigh: 3.2, rotY: Math.PI / 2, texture: 'concrete' },
  { id: 'cit_in_e', x: 9.8, z: 0, w: 4.8, d: 7.2, yLow: 1.4, yHigh: 3.2, rotY: -Math.PI / 2, texture: 'concrete' },
];

// ── MAP 4: FROST BASTION (Asymmetric Hexagon/Diamond Alpine Base with steep tactical trenches & high deck!) ──
const bastionRing = buildPolygonWalls('bas_wall', 6, 40, 36, 9.5, 2.8, -1.6, 'metal', Math.PI / 6);
const BASTION_BOXES: MapBox[] = [
  // Deep sunken snow-concrete trench floor (y = -1.0)
  { id: 'bas_floor_trench', x: 0, y: -1.8, z: 0, w: 90, h: 0.8, d: 84, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...bastionRing.walls,

  // Diagonal North-West Upper Radar Deck (y = 2.8)
  { id: 'bas_deck_nw', x: -17, y: -1.0, z: -15, w: 22, h: 3.8, d: 18, rotY: 0.35, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  // Diagonal South-East Upper Radar Deck (y = 2.8)
  { id: 'bas_deck_se', x: 17, y: -1.0, z: 15, w: 22, h: 3.8, d: 18, rotY: 0.35, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },

  // Elevated Mid Diamond Overpass (y = 1.2)
  { id: 'bas_mid_island', x: 0, y: -1.0, z: 0, w: 15, h: 2.2, d: 15, rotY: Math.PI / 4, kind: 'floor', texture: 'metal', walkable: true, blocksBullets: true },

  // Angled steel cargo containers & tactical cover
  { id: 'bas_cont_1', x: -17, y: 2.8, z: -14, w: 2.6, h: 2.4, d: 6.4, rotY: 0.35, kind: 'crate', texture: 'metal', walkable: true, blocksBullets: true },
  { id: 'bas_cont_2', x: 17, y: 2.8, z: 14, w: 2.6, h: 2.4, d: 6.4, rotY: 0.35, kind: 'crate', texture: 'metal', walkable: true, blocksBullets: true },
  { id: 'bas_cont_m1', x: 0, y: 1.2, z: 0, w: 3.2, h: 1.9, d: 3.2, rotY: 0.78, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'bas_bunker_ne', x: 14, y: -1.0, z: -12, w: 6.0, h: 1.8, d: 1.6, rotY: -0.65, kind: 'barrier', texture: 'concrete', blocksBullets: true },
  { id: 'bas_bunker_sw', x: -14, y: -1.0, z: 12, w: 6.0, h: 1.8, d: 1.6, rotY: -0.65, kind: 'barrier', texture: 'concrete', blocksBullets: true },
];

const BASTION_RAMPS: MapRamp[] = [
  // Continuous slopes descending from NW/SE upper decks (+2.8) down to Mid Diamond (+1.2)
  { id: 'bas_ramp_nw_mid', x: -9.0, z: -7.5, w: 5.2, d: 9.2, yLow: 1.2, yHigh: 2.8, rotY: -Math.PI * 0.75, texture: 'metal' },
  { id: 'bas_ramp_se_mid', x: 9.0, z: 7.5, w: 5.2, d: 9.2, yLow: 1.2, yHigh: 2.8, rotY: Math.PI * 0.25, texture: 'metal' },
  // Flanking slopes directly from deep trench (-1.0) up to mid diamond (+1.2)
  { id: 'bas_ramp_ne_low', x: 9.5, z: -9.5, w: 5.0, d: 7.4, yLow: -1.0, yHigh: 1.2, rotY: -Math.PI * 0.25, texture: 'concrete' },
  { id: 'bas_ramp_sw_low', x: -9.5, z: 9.5, w: 5.0, d: 7.4, yLow: -1.0, yHigh: 1.2, rotY: Math.PI * 0.75, texture: 'concrete' },
  // Long dramatic side downhill slopes from upper decks (+2.8) all the way to trench (-1.0)
  { id: 'bas_ramp_w_drop', x: -24, z: -2, w: 4.8, d: 12.5, yLow: -1.0, yHigh: 2.8, rotY: Math.PI, texture: 'concrete' },
  { id: 'bas_ramp_e_drop', x: 24, z: 2, w: 4.8, d: 12.5, yLow: -1.0, yHigh: 2.8, rotY: 0, texture: 'concrete' },
];

export const MAPS: Record<MapId, MapDefinition> = {
  mirage: {
    id: 'mirage',
    name: 'Mirage Дворец',
    subtitle: 'Восточный двор с арками, колоннами и плавными подъёмами',
    shapeLabel: 'Многоуровневый двор',
    accent: '#e8a331',
    skyTop: '#0a2554',
    skyMid: '#4a88c8',
    skyHorizon: '#f4c37f',
    fogColor: 0xe5c79e,
    fogDensity: 0.0052,
    sunColor: 0xffe1aa,
    sunIntensity: 3.75,
    sunPos: [38, 28, 20],
    hemiSky: 0x5ca4f2,
    hemiGround: 0x9c6e3b,
    hemiIntensity: 0.85,
    rimColor: 0x5aa2ff,
    rimIntensity: 1.35,
    arenaRadius: 36.4,
    minY: 0,
    floorY: 0,
    boxes: MAP_BOXES,
    ramps: MIRAGE_RAMPS,
    spawns: MIRAGE_SPAWNS,
    waypoints: MIRAGE_WAYPOINTS,
    siteLabels: [
      { label: 'A', x: -27, z: -4 },
      { label: 'B', x: 27, z: 4 },
    ],
    radarOutline: [
      { x: -38, z: -38 }, { x: 38, z: -38 }, { x: 38, z: 38 }, { x: -38, z: 38 },
    ],
  },
  canyon: {
    id: 'canyon',
    name: 'Красный Каньон',
    subtitle: 'Восьмиугольная долина со спусками, подъёмами и каменным мостом',
    shapeLabel: 'Восьмиугольник · S-форма',
    accent: '#f97316',
    skyTop: '#16284f',
    skyMid: '#7d6b99',
    skyHorizon: '#f5a962',
    fogColor: 0xdca072,
    fogDensity: 0.0058,
    sunColor: 0xffc88a,
    sunIntensity: 3.8,
    sunPos: [44, 22, -18],
    hemiSky: 0x8cb8e8,
    hemiGround: 0x9b5332,
    hemiIntensity: 0.82,
    rimColor: 0x6ba0e6,
    rimIntensity: 1.25,
    arenaRadius: 39,
    minY: -1.2,
    floorY: -1.2,
    boxes: CANYON_BOXES,
    ramps: CANYON_RAMPS,
    spawns: {
      CT: [
        { x: -22, y: 2.6, z: -12 },
        { x: -24, y: 2.6, z: 0 },
        { x: -6, y: 1.6, z: -22 },
        { x: 0, y: 1.6, z: -21 },
      ],
      T: [
        { x: 22, y: 2.6, z: 12 },
        { x: 24, y: 2.6, z: 0 },
        { x: 6, y: 1.6, z: 22 },
        { x: 0, y: 1.6, z: 21 },
      ],
    },
    waypoints: [
      { x: 0, y: 2.6, z: 0 },
      { x: 0, y: -1.2, z: 0 },
      { x: 0, y: 1.6, z: -18 },
      { x: 0, y: 1.6, z: 18 },
      { x: -20, y: 2.6, z: -4 },
      { x: 20, y: 2.6, z: 4 },
      { x: -12, y: 0.8, z: -10 },
      { x: 12, y: 0.8, z: 10 },
    ],
    siteLabels: [
      { label: 'W', x: -24, z: -2 },
      { label: 'E', x: 24, z: 2 },
    ],
    radarOutline: canyonRing.outline,
  },
  citadel: {
    id: 'citadel',
    name: 'Небесная Цитадель',
    subtitle: 'Круглая 12-гранная крепость с радиальными подъёмами к ротонде',
    shapeLabel: 'Круг · 12 граней',
    accent: '#38bdf8',
    skyTop: '#0b2f6c',
    skyMid: '#3b82d6',
    skyHorizon: '#d6e9fc',
    fogColor: 0xc2d9f2,
    fogDensity: 0.0044,
    sunColor: 0xfff3d8,
    sunIntensity: 3.65,
    sunPos: [-28, 38, 26],
    hemiSky: 0x7cbfff,
    hemiGround: 0x73859c,
    hemiIntensity: 0.95,
    rimColor: 0x99ccff,
    rimIntensity: 1.4,
    arenaRadius: 34,
    minY: 0,
    floorY: 0,
    boxes: CITADEL_BOXES,
    ramps: CITADEL_RAMPS,
    spawns: {
      CT: [
        { x: 0, y: 0, z: -28 },
        { x: -8, y: 0, z: -26 },
        { x: 8, y: 0, z: -26 },
        { x: -28, y: 0, z: -4 },
      ],
      T: [
        { x: 0, y: 0, z: 28 },
        { x: 8, y: 0, z: 26 },
        { x: -8, y: 0, z: 26 },
        { x: 28, y: 0, z: 4 },
      ],
    },
    waypoints: [
      { x: 0, y: 3.2, z: 0 },
      { x: 0, y: 1.4, z: -12 },
      { x: 0, y: 1.4, z: 12 },
      { x: -12, y: 1.4, z: 0 },
      { x: 12, y: 1.4, z: 0 },
      { x: 0, y: 0, z: -24 },
      { x: 0, y: 0, z: 24 },
    ],
    siteLabels: [{ label: '★', x: 0, z: 0 }],
    radarOutline: citadelRing.outline,
  },
  bastion: {
    id: 'bastion',
    name: 'Бастион Север',
    subtitle: 'Шестиугольная альпийская база с глубоким траншеем и рампами',
    shapeLabel: 'Гексагон · Террасы',
    accent: '#22c55e',
    skyTop: '#0f2848',
    skyMid: '#5584b0',
    skyHorizon: '#dceaf5',
    fogColor: 0xcad8e5,
    fogDensity: 0.0049,
    sunColor: 0xfff5e4,
    sunIntensity: 3.5,
    sunPos: [26, 32, -34],
    hemiSky: 0x8cc0ec,
    hemiGround: 0x5c6f7e,
    hemiIntensity: 0.92,
    rimColor: 0x7ab4e8,
    rimIntensity: 1.35,
    arenaRadius: 36,
    minY: -1.0,
    floorY: -1.0,
    boxes: BASTION_BOXES,
    ramps: BASTION_RAMPS,
    spawns: {
      CT: [
        { x: -18, y: 2.8, z: -16 },
        { x: -12, y: 2.8, z: -18 },
        { x: -20, y: 2.8, z: -10 },
      ],
      T: [
        { x: 18, y: 2.8, z: 16 },
        { x: 12, y: 2.8, z: 18 },
        { x: 20, y: 2.8, z: 10 },
      ],
    },
    waypoints: [
      { x: 0, y: 1.2, z: 0 },
      { x: -15, y: 2.8, z: -14 },
      { x: 15, y: 2.8, z: 14 },
      { x: 9.5, y: -1.0, z: -9.5 },
      { x: -9.5, y: -1.0, z: 9.5 },
      { x: -24, y: 1.0, z: -2 },
      { x: 24, y: 1.0, z: 2 },
    ],
    siteLabels: [
      { label: 'NW', x: -17, z: -15 },
      { label: 'SE', x: 17, z: 15 },
    ],
    radarOutline: bastionRing.outline,
  },
};

export const MAP_LIST: MapDefinition[] = [
  MAPS.mirage,
  MAPS.canyon,
  MAPS.citadel,
  MAPS.bastion,
];

export function getMapById(id?: string): MapDefinition {
  if (id === 'canyon' || id === 'citadel' || id === 'bastion' || id === 'mirage') {
    return MAPS[id];
  }
  return MAPS.mirage;
}
