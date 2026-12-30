import { MapBox, Team, Vec3 } from './types';

export const MAP_HALF_SIZE = 38;
export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.96;
export const PLAYER_CROUCH_HEIGHT = 1.32;
export const EYE_HEIGHT = 1.76;
export const EYE_CROUCH_HEIGHT = 1.12;

/**
 * Helper to generate crisp walkable stepped staircases (step height <= 0.4m, well under STEP_HEIGHT 0.65m).
 */
function buildStairs(
  idPrefix: string,
  x: number,
  zStart: number,
  yBottom: number,
  yTop: number,
  width: number,
  stepDepth: number,
  steps: number,
  axis: 'z+' | 'z-' | 'x+' | 'x-',
  texture: MapBox['texture'] = 'sandstone',
): MapBox[] {
  const out: MapBox[] = [];
  const stepH = (yTop - yBottom) / steps;
  for (let i = 0; i < steps; i++) {
    const h = stepH * (i + 1);
    const offset = (i + 0.5) * stepDepth;
    if (axis === 'z+') {
      out.push({ id: `${idPrefix}_${i}`, x, y: yBottom, z: zStart + offset, w: width, h, d: stepDepth + 0.04, kind: 'floor', texture, walkable: true, blocksBullets: true });
    } else if (axis === 'z-') {
      out.push({ id: `${idPrefix}_${i}`, x, y: yBottom, z: zStart - offset, w: width, h, d: stepDepth + 0.04, kind: 'floor', texture, walkable: true, blocksBullets: true });
    } else if (axis === 'x+') {
      out.push({ id: `${idPrefix}_${i}`, x: x + offset, y: yBottom, z: zStart, w: stepDepth + 0.04, h, d: width, kind: 'floor', texture, walkable: true, blocksBullets: true });
    } else {
      out.push({ id: `${idPrefix}_${i}`, x: x - offset, y: yBottom, z: zStart, w: stepDepth + 0.04, h, d: width, kind: 'floor', texture, walkable: true, blocksBullets: true });
    }
  }
  return out;
}

/**
 * CS2 Mirage-inspired multi-level desert arena with real verticality:
 * - Elevated CT Spawn Balcony (y = 1.6) & T Spawn Terrace (y = 1.6) with twin walkable staircases
 * - Elevated West Short/Catwalk Overpass (y = 2.6) -> Site A Palace Balcony (y = 2.6)
 * - Elevated East Apartments Balcony (y = 2.6) -> Site B Upper Deck (y = 2.6)
 * - Raised Mid Sniper Box Platform (y = 1.2) + High Cover & Parapet Walls
 * - Walkable Bomb Site A & B Platforms (y = 1.0) with stairs & crates
 */
export const MAP_BOXES: MapBox[] = [
  // Ground courtyard slab
  { id: 'floor_main', x: 0, y: -0.5, z: 0, w: 96, h: 0.5, d: 96, kind: 'floor', texture: 'sandstone', walkable: true, blocksBullets: true },

  // Outer perimeter sandstone walls (tall tactical courtyard walls)
  { id: 'wall_n', x: 0, y: 0, z: -38, w: 78, h: 10.5, d: 2, kind: 'wall', texture: 'sandstone', blocksBullets: true },
  { id: 'wall_s', x: 0, y: 0, z: 38, w: 78, h: 10.5, d: 2, kind: 'wall', texture: 'sandstone', blocksBullets: true },
  { id: 'wall_e', x: 38, y: 0, z: 0, w: 2, h: 10.5, d: 78, kind: 'wall', texture: 'sandstone', blocksBullets: true },
  { id: 'wall_w', x: -38, y: 0, z: 0, w: 2, h: 10.5, d: 78, kind: 'wall', texture: 'sandstone', blocksBullets: true },

  // ── ELEVATED CT SPAWN BALCONY (North, y = 1.6) ──
  { id: 'ct_balcony', x: 0, y: 0, z: -32, w: 22, h: 1.6, d: 10, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...buildStairs('ct_stairs_l', -11, -30, 0, 1.6, 4.4, 1.0, 4, 'x+', 'concrete'),
  ...buildStairs('ct_stairs_r', 11, -30, 0, 1.6, 4.4, 1.0, 4, 'x-', 'concrete'),
  ...buildStairs('ct_stairs_mid_l', -7.2, -23.4, 0, 1.6, 4.2, 0.9, 4, 'z-', 'sandstone'),
  ...buildStairs('ct_stairs_mid_r', 7.2, -23.4, 0, 1.6, 4.2, 0.9, 4, 'z-', 'sandstone'),
  { id: 'ct_parapet_l', x: -6.2, y: 1.6, z: -27.2, w: 6.0, h: 0.9, d: 0.6, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 'ct_parapet_r', x: 6.2, y: 1.6, z: -27.2, w: 6.0, h: 0.9, d: 0.6, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 'ct_tower_base', x: -16, y: 0, z: -32, w: 5.2, h: 12, d: 5.2, kind: 'wall', texture: 'sandstone', blocksBullets: true },
  { id: 'ct_tower_roof', x: -16, y: 12, z: -32, w: 6.2, h: 1.1, d: 6.2, kind: 'arch_top', texture: 'trim', blocksBullets: true },
  { id: 'ct_crate_r', x: 16, y: 0, z: -26, w: 2.4, h: 1.6, d: 2.4, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },

  // ── ELEVATED T SPAWN TERRACE (South, y = 1.6) ──
  { id: 't_balcony', x: 0, y: 0, z: 32, w: 22, h: 1.6, d: 10, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...buildStairs('t_stairs_l', -11, 30, 0, 1.6, 4.4, 1.0, 4, 'x+', 'concrete'),
  ...buildStairs('t_stairs_r', 11, 30, 0, 1.6, 4.4, 1.0, 4, 'x-', 'concrete'),
  ...buildStairs('t_stairs_mid_l', -7.2, 23.4, 0, 1.6, 4.2, 0.9, 4, 'z+', 'sandstone'),
  ...buildStairs('t_stairs_mid_r', 7.2, 23.4, 0, 1.6, 4.2, 0.9, 4, 'z+', 'sandstone'),
  { id: 't_parapet_l', x: -6.2, y: 1.6, z: 27.2, w: 6.0, h: 0.9, d: 0.6, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 't_parapet_r', x: 6.2, y: 1.6, z: 27.2, w: 6.0, h: 0.9, d: 0.6, kind: 'barrier', texture: 'sandstone', blocksBullets: true },
  { id: 't_tower_base', x: 16, y: 0, z: 32, w: 5.2, h: 12, d: 5.2, kind: 'wall', texture: 'sandstone', blocksBullets: true },
  { id: 't_tower_roof', x: 16, y: 12, z: 32, w: 6.2, h: 1.1, d: 6.2, kind: 'arch_top', texture: 'trim', blocksBullets: true },
  { id: 't_crate_l', x: -16, y: 0, z: 26, w: 2.4, h: 1.6, d: 2.4, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },

  // ── MID CORRIDOR DIVIDING WALLS & HIGH OVERPASS ARCHWAYS ──
  { id: 'mid_wall_l1', x: -11, y: 0, z: -9, w: 2.2, h: 6.6, d: 13, kind: 'wall', texture: 'plaster', blocksBullets: true },
  { id: 'mid_wall_l2', x: -11, y: 0, z: 11, w: 2.2, h: 6.6, d: 13, kind: 'wall', texture: 'plaster', blocksBullets: true },
  { id: 'mid_wall_r1', x: 11, y: 0, z: -9, w: 2.2, h: 6.6, d: 13, kind: 'wall', texture: 'plaster', blocksBullets: true },
  { id: 'mid_wall_r2', x: 11, y: 0, z: 11, w: 2.2, h: 6.6, d: 13, kind: 'wall', texture: 'plaster', blocksBullets: true },

  { id: 'arch_l', x: -11, y: 4.5, z: 1, w: 2.6, h: 2.1, d: 7.4, kind: 'arch_top', texture: 'sandstone', blocksBullets: true },
  { id: 'arch_r', x: 11, y: 4.5, z: 1, w: 2.6, h: 2.1, d: 7.4, kind: 'arch_top', texture: 'sandstone', blocksBullets: true },

  // ── MID RAISED CENTER SNIPER PLATFORM (y = 1.2) + Side Ramps ──
  { id: 'mid_center_plat', x: 0, y: 0, z: 0, w: 6.4, h: 1.2, d: 6.4, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...buildStairs('mid_plat_n', 0, -5.6, 0, 1.2, 3.8, 0.8, 3, 'z+', 'concrete'),
  ...buildStairs('mid_plat_s', 0, 5.6, 0, 1.2, 3.8, 0.8, 3, 'z-', 'concrete'),
  { id: 'mid_center_box', x: 1.9, y: 1.2, z: 0, w: 2.1, h: 1.15, d: 2.1, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },

  { id: 'mid_cover_n', x: -5.4, y: 0, z: -13.5, w: 3.2, h: 1.45, d: 1.6, kind: 'crate', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'mid_cover_s', x: 5.4, y: 0, z: 13.5, w: 3.2, h: 1.45, d: 1.6, kind: 'crate', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'mid_pillar_1', x: -6.2, y: 0, z: 4.5, w: 1.5, h: 5.8, d: 1.5, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'mid_pillar_2', x: 6.2, y: 0, z: -4.5, w: 1.5, h: 5.8, d: 1.5, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'mid_high_trim_1', x: -6.2, y: 5.8, z: 4.5, w: 2.1, h: 0.45, d: 2.1, kind: 'arch_top', texture: 'trim', blocksBullets: true },
  { id: 'mid_high_trim_2', x: 6.2, y: 5.8, z: -4.5, w: 2.1, h: 0.45, d: 2.1, kind: 'arch_top', texture: 'trim', blocksBullets: true },

  // ── ELEVATED CATWALK / PALACE OVERPASS (West, y = 2.6) connecting A-Site & High Mid! ──
  { id: 'catwalk_west', x: -16.8, y: 2.2, z: 1, w: 4.2, h: 0.45, d: 22, kind: 'floor', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'catwalk_w_col1', x: -16.8, y: 0, z: -8, w: 1.0, h: 2.2, d: 1.0, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'catwalk_w_col2', x: -16.8, y: 0, z: 10, w: 1.0, h: 2.2, d: 1.0, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'catwalk_w_rail', x: -14.8, y: 2.65, z: 1, w: 0.3, h: 0.78, d: 22, kind: 'barrier', texture: 'metal', blocksBullets: true },
  ...buildStairs('catwalk_w_stairs_s', -16.8, 18.0, 0, 2.65, 3.8, 1.0, 6, 'z-', 'concrete'),
  ...buildStairs('catwalk_w_stairs_n', -16.8, -16.0, 0, 2.65, 3.8, 1.0, 6, 'z+', 'concrete'),

  // ── ELEVATED APARTMENTS BALCONY (East, y = 2.6) overlooking Site B! ──
  { id: 'apts_east', x: 16.8, y: 2.2, z: -1, w: 4.2, h: 0.45, d: 22, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'apts_e_col1', x: 16.8, y: 0, z: -10, w: 1.0, h: 2.2, d: 1.0, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'apts_e_col2', x: 16.8, y: 0, z: 8, w: 1.0, h: 2.2, d: 1.0, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'apts_e_rail', x: 14.8, y: 2.65, z: -1, w: 0.3, h: 0.78, d: 22, kind: 'barrier', texture: 'metal', blocksBullets: true },
  ...buildStairs('apts_e_stairs_n', 16.8, -18.0, 0, 2.65, 3.8, 1.0, 6, 'z+', 'concrete'),
  ...buildStairs('apts_e_stairs_s', 16.8, 16.0, 0, 2.65, 3.8, 1.0, 6, 'z-', 'concrete'),

  // ── BOMB SITE A (West elevated deck y = 1.0 + Palace Sniper Balcony y = 2.8) ──
  { id: 'site_a_plat', x: -27, y: 0, z: -4, w: 13, h: 1.0, d: 15, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...buildStairs('site_a_stairs', -18.1, -4, 0, 1.0, 5.4, 0.8, 3, 'x-', 'concrete'),
  { id: 'site_a_crate_1', x: -28.2, y: 1.0, z: -3.5, w: 2.3, h: 2.0, d: 2.3, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'site_a_crate_2', x: -25.8, y: 1.0, z: -4.2, w: 1.8, h: 1.15, d: 1.8, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'site_a_crate_3', x: -29.8, y: 1.0, z: -8.2, w: 2.4, h: 1.4, d: 1.8, kind: 'crate', texture: 'metal', walkable: true, blocksBullets: true },
  { id: 'site_a_palace_deck', x: -34.2, y: 0, z: -4, w: 4.8, h: 2.6, d: 14, kind: 'floor', texture: 'sandstone', walkable: true, blocksBullets: true },
  ...buildStairs('site_a_palace_stairs', -34.2, 6.2, 0, 2.6, 3.8, 0.85, 6, 'z-', 'sandstone'),
  { id: 'site_a_wall', x: -26, y: 0, z: -18, w: 10.5, h: 4.6, d: 2, kind: 'wall', texture: 'plaster', blocksBullets: true },
  { id: 'site_a_barrier', x: -24, y: 0, z: 14, w: 7, h: 1.35, d: 1.4, kind: 'barrier', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'site_a_decal', x: -25.5, y: 1.02, z: -0.5, w: 3.4, h: 0.02, d: 3.4, kind: 'site_marker', texture: 'siteA', walkable: false, blocksBullets: false },

  // ── BOMB SITE B (East elevated deck y = 1.0 + Van Sniper Balcony y = 2.6) ──
  { id: 'site_b_plat', x: 27, y: 0, z: 4, w: 13, h: 1.0, d: 15, kind: 'floor', texture: 'concrete', walkable: true, blocksBullets: true },
  ...buildStairs('site_b_stairs', 18.1, 4, 0, 1.0, 5.4, 0.8, 3, 'x+', 'concrete'),
  { id: 'site_b_crate_1', x: 28, y: 1.0, z: 3.2, w: 2.3, h: 2.0, d: 2.3, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'site_b_crate_2', x: 25.6, y: 1.0, z: 4.8, w: 1.9, h: 1.15, d: 1.9, kind: 'crate', texture: 'wood', walkable: true, blocksBullets: true },
  { id: 'site_b_pillar', x: 30, y: 1.0, z: 8, w: 2, h: 5.2, d: 2, kind: 'pillar', texture: 'sandstone', blocksBullets: true },
  { id: 'site_b_balcony_deck', x: 34.2, y: 0, z: 4, w: 4.8, h: 2.6, d: 14, kind: 'floor', texture: 'sandstone', walkable: true, blocksBullets: true },
  ...buildStairs('site_b_balcony_stairs', 34.2, -6.2, 0, 2.6, 3.8, 0.85, 6, 'z+', 'sandstone'),
  { id: 'site_b_wall', x: 26, y: 0, z: 18, w: 10.5, h: 4.6, d: 2, kind: 'wall', texture: 'plaster', blocksBullets: true },
  { id: 'site_b_barrier', x: 24, y: 0, z: -14, w: 7, h: 1.35, d: 1.4, kind: 'barrier', texture: 'concrete', walkable: true, blocksBullets: true },
  { id: 'site_b_decal', x: 25.5, y: 1.02, z: 0.5, w: 3.4, h: 0.02, d: 3.4, kind: 'site_marker', texture: 'siteB', walkable: false, blocksBullets: false },
];

export const SPAWN_POINTS: Record<Team, Vec3[]> = {
  CT: [
    { x: -6.5, y: 1.6, z: -30.5 },
    { x: 6.5, y: 1.6, z: -30.5 },
    { x: 0, y: 1.6, z: -31.5 },
    { x: -24, y: 0, z: -24 },
    { x: 24, y: 0, z: -24 },
  ],
  T: [
    { x: -6.5, y: 1.6, z: 30.5 },
    { x: 6.5, y: 1.6, z: 30.5 },
    { x: 0, y: 1.6, z: 31.5 },
    { x: -24, y: 0, z: 24 },
    { x: 24, y: 0, z: 24 },
  ],
};

export const BOT_WAYPOINTS: Vec3[] = [
  { x: 0, y: 0, z: -18 },
  { x: 0, y: 0, z: 18 },
  { x: 0, y: 1.2, z: 0 },
  { x: -16.8, y: 2.65, z: 1 },
  { x: 16.8, y: 2.65, z: -1 },
  { x: -6, y: 0, z: 2 },
  { x: 6, y: 0, z: -2 },
  { x: -26, y: 1.0, z: -2 },
  { x: 26, y: 1.0, z: 2 },
  { x: -34.2, y: 2.6, z: -4 },
  { x: 34.2, y: 2.6, z: 4 },
  { x: -6, y: 1.6, z: -30 },
  { x: 6, y: 1.6, z: 30 },
];

export const SOLID_BOXES: MapBox[] = MAP_BOXES.filter((b) => b.kind !== 'site_marker');
export const BULLET_BOXES: MapBox[] = MAP_BOXES.filter((b) => b.blocksBullets !== false);
