export type CrosshairStyle = 'cross' | 'dot' | 'tshape';
export type GraphicsQuality = 'ultra' | 'high' | 'balanced';

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  crouch: string;
  walk: string;
  reload: string;
  inspect: string;
  shop: string;
  drone: string;
  slot1: string;
  slot2: string;
  slot3: string;
  slot4: string;
  slot5: string;
  slot6: string;
  slot7: string;
  pause: string;
}

export interface GameSettings {
  sensitivity: number; // 0.2 .. 5.0 (1.0 = default CS2 feel)
  scopedSensitivity: number; // 0.2 .. 1.5 multiplier
  invertY: boolean;
  fov: number; // 60 .. 105
  masterVolume: number; // 0 .. 1
  crosshairStyle: CrosshairStyle;
  crosshairColor: string;
  crosshairSize: number; // 4 .. 22
  crosshairGap: number; // 0 .. 16
  crosshairThickness: number; // 1 .. 5
  crosshairOutline: boolean;
  crosshairDot: boolean;
  crosshairDynamic: boolean;
  graphicsQuality: GraphicsQuality;
  resolutionScale: number; // 0.7 .. 1.0
  enableShadows: boolean;
  enableBloom: boolean;
  showFps: boolean;
  viewmodelBob: boolean;
  keybinds: KeyBindings;
}

export const SETTINGS_STORAGE_KEY = 'cs2_tactical_arena_settings_v1';

export const DEFAULT_KEYBINDS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'ControlLeft',
  walk: 'ShiftLeft',
  reload: 'KeyR',
  inspect: 'KeyY',
  shop: 'KeyF',
  drone: 'KeyQ',
  slot1: 'Digit1',
  slot2: 'Digit2',
  slot3: 'Digit3',
  slot4: 'Digit4',
  slot5: 'Digit5',
  slot6: 'Digit6',
  slot7: 'Digit7',
  pause: 'KeyP',
};

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  scopedSensitivity: 0.65,
  invertY: false,
  fov: 76,
  masterVolume: 0.85,
  crosshairStyle: 'cross',
  crosshairColor: '#4ade80',
  crosshairSize: 9,
  crosshairGap: 4,
  crosshairThickness: 2.2,
  crosshairOutline: true,
  crosshairDot: true,
  crosshairDynamic: true,
  graphicsQuality: 'ultra',
  resolutionScale: 1.0,
  enableShadows: true,
  enableBloom: true,
  showFps: true,
  viewmodelBob: true,
  keybinds: { ...DEFAULT_KEYBINDS },
};

export const KEYBIND_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'forward', label: 'Вперёд' },
  { key: 'backward', label: 'Назад' },
  { key: 'left', label: 'Влево' },
  { key: 'right', label: 'Вправо' },
  { key: 'jump', label: 'Прыжок' },
  { key: 'crouch', label: 'Присесть' },
  { key: 'walk', label: 'Тихий шаг' },
  { key: 'reload', label: 'Перезарядка' },
  { key: 'inspect', label: 'Осмотр ножа' },
  { key: 'shop', label: 'Магазин оружия' },
  { key: 'drone', label: 'Пульт дрона' },
  { key: 'slot1', label: 'Слот 1 (основное)' },
  { key: 'slot2', label: 'Слот 2 (пистолет)' },
  { key: 'slot3', label: 'Слот 3 (нож)' },
  { key: 'slot4', label: 'Слот 4 (HE)' },
  { key: 'slot5', label: 'Слот 5 (Flash)' },
  { key: 'slot6', label: 'Слот 6 (Smoke)' },
  { key: 'slot7', label: 'Слот 7 (Molotov)' },
  { key: 'pause', label: 'Пауза' },
];

export function formatKeyCode(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'SPACE',
    ControlLeft: 'L-CTRL',
    ControlRight: 'R-CTRL',
    ShiftLeft: 'L-SHIFT',
    ShiftRight: 'R-SHIFT',
    AltLeft: 'L-ALT',
    AltRight: 'R-ALT',
    Tab: 'TAB',
    Enter: 'ENTER',
    Escape: 'ESC',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Backquote: '~',
  };
  return map[code] || code.toUpperCase();
}

export function loadSettings(): GameSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const p = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...p,
      sensitivity: clamp(p.sensitivity, 0.2, 5.0, DEFAULT_SETTINGS.sensitivity),
      scopedSensitivity: clamp(p.scopedSensitivity, 0.2, 1.5, DEFAULT_SETTINGS.scopedSensitivity),
      fov: clamp(p.fov, 60, 105, DEFAULT_SETTINGS.fov),
      masterVolume: clamp(p.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
      crosshairSize: clamp(p.crosshairSize, 4, 22, DEFAULT_SETTINGS.crosshairSize),
      crosshairGap: clamp(p.crosshairGap, 0, 16, DEFAULT_SETTINGS.crosshairGap),
      crosshairThickness: clamp(p.crosshairThickness, 1, 5, DEFAULT_SETTINGS.crosshairThickness),
      resolutionScale: clamp(p.resolutionScale, 0.7, 1.0, DEFAULT_SETTINGS.resolutionScale),
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(p.keybinds && typeof p.keybinds === 'object' ? p.keybinds : {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: GameSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage quota errors
  }
}

function clamp(v: unknown, min: number, max: number, fb: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fb;
  return Math.max(min, Math.min(max, v));
}
