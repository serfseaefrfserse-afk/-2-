import { useEffect, useState } from 'react';
import { Crosshair, Keyboard, Mouse, RotateCcw, Sliders, X } from 'lucide-react';
import {
  CrosshairStyle,
  DEFAULT_KEYBINDS,
  DEFAULT_SETTINGS,
  formatKeyCode,
  GameSettings,
  GraphicsQuality,
  KEYBIND_LABELS,
  KeyBindings,
} from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

type SettingsTab = 'mouse' | 'crosshair' | 'keys' | 'graphics';

const CROSSHAIR_COLORS = ['#4ade80', '#22d3ee', '#facc15', '#f8fafc', '#f43f5e', '#fb923c', '#a855f7'];

function CrosshairPreview({ settings }: { settings: GameSettings }) {
  const { crosshairStyle, crosshairColor, crosshairSize, crosshairGap, crosshairThickness, crosshairOutline, crosshairDot } = settings;
  const cx = 60;
  const cy = 44;
  const s = crosshairSize;
  const g = crosshairGap;
  const t = crosshairThickness;

  const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  if (crosshairStyle !== 'dot') {
    if (crosshairStyle === 'cross') {
      lines.push({ x1: cx, y1: cy - g, x2: cx, y2: cy - g - s });
    }
    lines.push({ x1: cx, y1: cy + g, x2: cx, y2: cy + g + s });
    lines.push({ x1: cx - g, y1: cy, x2: cx - g - s, y2: cy });
    lines.push({ x1: cx + g, y1: cy, x2: cx + g + s, y2: cy });
  }

  return (
    <div
      className="relative w-full h-24 overflow-hidden flex items-center justify-center"
      style={{
        background: 'linear-gradient(135deg, #2d3848 0%, #5e4f3c 48%, #263140 100%)',
        border: '1px solid rgba(255,255,255,0.14)',
      }}
    >
      <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)', backgroundSize: '20px 20px' }} />
      <svg width="120" height="88" viewBox="0 0 120 88" className="relative">
        {crosshairOutline && lines.map((l, idx) => (
          <line key={`o-${idx}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#000000" strokeWidth={t + 2} strokeLinecap="square" />
        ))}
        {lines.map((l, idx) => (
          <line key={`l-${idx}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={crosshairColor} strokeWidth={t} strokeLinecap="square" />
        ))}
        {(crosshairDot || crosshairStyle === 'dot') && (
          <>
            {crosshairOutline && (
              <circle cx={cx} cy={cy} r={Math.max(1.5, t * 0.65) + 1} fill="#000000" />
            )}
            <circle cx={cx} cy={cy} r={Math.max(1.5, t * 0.65)} fill={crosshairColor} />
          </>
        )}
      </svg>
    </div>
  );
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('mouse');
  const [bindingKey, setBindingKey] = useState<keyof KeyBindings | null>(null);

  useEffect(() => {
    if (!bindingKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setBindingKey(null);
        return;
      }
      onChange({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [bindingKey]: e.code,
        },
      });
      setBindingKey(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [bindingKey, settings, onChange]);

  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const applyPreset = (q: GraphicsQuality) => {
    if (q === 'ultra') {
      onChange({ ...settings, graphicsQuality: 'ultra', resolutionScale: 1.0, enableShadows: true, enableBloom: true });
    } else if (q === 'high') {
      onChange({ ...settings, graphicsQuality: 'high', resolutionScale: 1.0, enableShadows: true, enableBloom: false });
    } else {
      onChange({ ...settings, graphicsQuality: 'balanced', resolutionScale: 0.85, enableShadows: false, enableBloom: false });
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Mouse }> = [
    { id: 'mouse', label: 'Мышь и камера', icon: Mouse },
    { id: 'crosshair', label: 'Прицел', icon: Crosshair },
    { id: 'keys', label: 'Клавиши', icon: Keyboard },
    { id: 'graphics', label: 'Графика и звук', icon: Sliders },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 18, 0.86)' }}
      role="dialog"
      aria-label="Настройки игры"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
        style={{ backgroundColor: '#131922', border: '1px solid rgba(255,255,255,0.14)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-white">Настройки</h2>
            <p className="text-xs text-slate-400">Изменения применяются мгновенно и сохраняются автоматически</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-white/10 overflow-x-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setBindingKey(null);
                  setTab(t.id);
                }}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-display font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  color: active ? '#fbbf24' : '#94a3b8',
                  borderBottom: active ? '2px solid #f59e0b' : '2px solid transparent',
                  backgroundColor: active ? 'rgba(245, 158, 11, 0.08)' : 'transparent',
                }}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {tab === 'mouse' && (
            <div className="flex flex-col gap-5">
              <SliderRow
                label="Чувствительность мыши"
                value={settings.sensitivity}
                display={settings.sensitivity.toFixed(2)}
                min={0.2}
                max={5.0}
                step={0.05}
                onChange={(v) => set('sensitivity', v)}
              />
              <SliderRow
                label="Чувствительность в прицеле"
                value={settings.scopedSensitivity}
                display={`${Math.round(settings.scopedSensitivity * 100)}%`}
                min={0.2}
                max={1.5}
                step={0.05}
                onChange={(v) => set('scopedSensitivity', v)}
              />
              <SliderRow
                label="Угол обзора (FOV)"
                value={settings.fov}
                display={`${Math.round(settings.fov)}°`}
                min={60}
                max={105}
                step={1}
                onChange={(v) => set('fov', v)}
              />
              <ToggleRow
                label="Инверсия оси Y"
                desc="Поменять направление обзора вверх / вниз"
                checked={settings.invertY}
                onChange={(v) => set('invertY', v)}
              />
              <ToggleRow
                label="Покачивание камеры и оружия"
                desc="Плавное движение при ходьбе"
                checked={settings.viewmodelBob}
                onChange={(v) => set('viewmodelBob', v)}
              />
            </div>
          )}

          {tab === 'crosshair' && (
            <div className="flex flex-col gap-4">
              <CrosshairPreview settings={settings} />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {(['cross', 'tshape', 'dot'] as CrosshairStyle[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => set('crosshairStyle', st)}
                      className="px-3.5 py-1.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                      style={{
                        backgroundColor: settings.crosshairStyle === st ? '#e8a331' : 'rgba(255,255,255,0.06)',
                        color: settings.crosshairStyle === st ? '#0e1217' : '#e2e8f0',
                      }}
                    >
                      {st === 'cross' ? 'Классика' : st === 'tshape' ? 'T-прицел' : 'Точка'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {CROSSHAIR_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => set('crosshairColor', hex)}
                      aria-label={`Цвет ${hex}`}
                      className="w-6 h-6 cursor-pointer transition-transform hover:scale-110"
                      style={{
                        backgroundColor: hex,
                        border: settings.crosshairColor === hex ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                      }}
                    />
                  ))}
                </div>
              </div>

              <SliderRow
                label="Размер линий"
                value={settings.crosshairSize}
                display={`${settings.crosshairSize}px`}
                min={4}
                max={22}
                step={1}
                onChange={(v) => set('crosshairSize', v)}
              />
              <SliderRow
                label="Зазор в центре"
                value={settings.crosshairGap}
                display={`${settings.crosshairGap}px`}
                min={0}
                max={16}
                step={1}
                onChange={(v) => set('crosshairGap', v)}
              />
              <SliderRow
                label="Толщина линий"
                value={settings.crosshairThickness}
                display={settings.crosshairThickness.toFixed(1)}
                min={1}
                max={5}
                step={0.2}
                onChange={(v) => set('crosshairThickness', v)}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <ToggleChip label="Обводка" checked={settings.crosshairOutline} onChange={(v) => set('crosshairOutline', v)} />
                <ToggleChip label="Точка в центре" checked={settings.crosshairDot} onChange={(v) => set('crosshairDot', v)} />
                <ToggleChip label="Динамика отдачи" checked={settings.crosshairDynamic} onChange={(v) => set('crosshairDynamic', v)} />
              </div>
            </div>
          )}

          {tab === 'keys' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400 pb-1">
                <span>Нажмите на клавишу справа и затем нужную кнопку на клавиатуре (ESC отменяет)</span>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, keybinds: { ...DEFAULT_KEYBINDS } })}
                  className="text-amber-400 hover:text-amber-300 font-display font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                >
                  Сброс кнопок
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {KEYBIND_LABELS.map((item) => {
                  const waiting = bindingKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-3 py-2"
                      style={{
                        backgroundColor: waiting ? 'rgba(245, 158, 11, 0.14)' : 'rgba(255,255,255,0.04)',
                        border: waiting ? '1px solid #f59e0b' : '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <span className="text-xs text-slate-200">{item.label}</span>
                      <button
                        type="button"
                        onClick={() => setBindingKey(waiting ? null : item.key)}
                        className="px-2.5 py-1 text-xs font-mono-num font-bold min-w-[78px] cursor-pointer"
                        style={{
                          backgroundColor: waiting ? '#e8a331' : '#0f141c',
                          color: waiting ? '#0e1217' : '#f8fafc',
                          border: '1px solid rgba(255,255,255,0.16)',
                        }}
                      >
                        {waiting ? 'Нажми...' : formatKeyCode(settings.keybinds[item.key])}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'graphics' && (
            <div className="flex flex-col gap-5">
              <div>
                <div className="text-xs font-display font-bold uppercase tracking-wider text-slate-300 mb-2">Профиль графики</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'ultra', label: 'Ультра', desc: 'Все тени, Bloom, 100%' },
                    { id: 'high', label: 'Высокий', desc: 'Тени, без Bloom, 100%' },
                    { id: 'balanced', label: 'Макс FPS', desc: 'Лёгкий рендер, 85%' },
                  ] as const).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className="p-3 text-left cursor-pointer transition-colors"
                      style={{
                        backgroundColor: settings.graphicsQuality === p.id ? 'rgba(232, 163, 49, 0.16)' : 'rgba(255,255,255,0.04)',
                        border: settings.graphicsQuality === p.id ? '1px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <div className="font-display text-base font-bold uppercase text-white">{p.label}</div>
                      <div className="text-[11px] text-slate-400">{p.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <SliderRow
                label="Масштаб разрешения"
                value={settings.resolutionScale}
                display={`${Math.round(settings.resolutionScale * 100)}%`}
                min={0.7}
                max={1.0}
                step={0.05}
                onChange={(v) => set('resolutionScale', v)}
              />
              <SliderRow
                label="Громкость звука"
                value={settings.masterVolume}
                display={`${Math.round(settings.masterVolume * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => set('masterVolume', v)}
              />
              <ToggleRow
                label="Динамические тени"
                desc="Реалистичные тени от солнца (PCFSoft)"
                checked={settings.enableShadows}
                onChange={(v) => set('enableShadows', v)}
              />
              <ToggleRow
                label="Свечение Bloom"
                desc="Корона солнца, фонари, вспышки и блики стали"
                checked={settings.enableBloom}
                onChange={(v) => set('enableBloom', v)}
              />
              <ToggleRow
                label="Показывать счётчик FPS"
                desc="Компактный индикатор кадров в углу экрана"
                checked={settings.showFps}
                onChange={(v) => set('showFps', v)}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-white/10">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } })}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-display font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Сбросить всё
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 font-display text-sm font-bold uppercase tracking-wider text-[#0e1217] cursor-pointer"
            style={{ backgroundColor: '#e8a331' }}
          >
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-200 font-medium">{label}</span>
        <span className="font-mono-num text-amber-400 font-bold">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-amber-400 cursor-pointer"
      />
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div>
        <div className="text-sm text-slate-100 font-medium">{label}</div>
        <div className="text-[11px] text-slate-400">{desc}</div>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className="px-3.5 py-1.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer min-w-[72px]"
        style={{
          backgroundColor: checked ? '#22c55e' : 'rgba(255,255,255,0.08)',
          color: checked ? '#07140d' : '#cbd5e1',
        }}
      >
        {checked ? 'ВКЛ' : 'ВЫКЛ'}
      </button>
    </div>
  );
}

function ToggleChip({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="px-3 py-2 text-xs font-display font-bold uppercase tracking-wider cursor-pointer transition-colors"
      style={{
        backgroundColor: checked ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255,255,255,0.05)',
        border: checked ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.1)',
        color: checked ? '#86efac' : '#94a3b8',
      }}
    >
      {label}: {checked ? 'ВКЛ' : 'ВЫКЛ'}
    </button>
  );
}
