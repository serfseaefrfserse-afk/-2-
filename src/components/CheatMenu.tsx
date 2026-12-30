import { useState } from 'react';
import {
  Crosshair,
  Eye,
  Flame,
  Radio,
  ShieldCheck,
  Sliders,
  X,
  Zap,
} from 'lucide-react';
import { CheatSettings, KnifeModelId } from '../game/types';

interface CheatMenuProps {
  settings: CheatSettings;
  equippedKnife: KnifeModelId;
  onChange: (partial: Partial<CheatSettings>) => void;
  onSelectKnife: (knife: KnifeModelId) => void;
  onToggleDroneTransform: () => void;
  onClose: () => void;
}

type TabId = 'aimbot' | 'visuals' | 'grenades' | 'drone' | 'misc';

const COLOR_PRESETS = ['#38bdf8', '#22c55e', '#f43f5e', '#f59e0b', '#a855f7', '#ffffff'];

function ToggleRow({
  label,
  checked,
  accent,
  onChange,
  sub,
}: {
  label: string;
  checked: boolean;
  accent: string;
  onChange: (val: boolean) => void;
  sub?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left transition-colors cursor-pointer"
      style={{
        backgroundColor: checked ? 'rgba(255,255,255,0.065)' : 'rgba(255,255,255,0.02)',
        borderLeft: checked ? `2px solid ${accent}` : '2px solid transparent',
      }}
    >
      <div className="flex flex-col">
        <span className="text-[12px] font-medium text-slate-100 leading-tight">{label}</span>
        {sub && <span className="text-[10px] text-slate-400 mt-0.5 leading-tight">{sub}</span>}
      </div>
      <div
        className="w-8 h-4 rounded-full relative shrink-0 transition-colors"
        style={{
          backgroundColor: checked ? accent : 'rgba(148,163,184,0.28)',
        }}
      >
        <div
          className="absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all"
          style={{ left: checked ? '18px' : '2px' }}
        />
      </div>
    </button>
  );
}

export function CheatMenu({
  settings,
  equippedKnife,
  onChange,
  onSelectKnife,
  onToggleDroneTransform,
  onClose,
}: CheatMenuProps) {
  const [tab, setTab] = useState<TabId>('aimbot');
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');

  const tabs: Array<{ id: TabId; label: string; icon: React.ReactNode; color: string }> = [
    { id: 'aimbot', label: 'AIM', icon: <Crosshair className="w-3.5 h-3.5" />, color: '#f43f5e' },
    { id: 'visuals', label: 'WH', icon: <Eye className="w-3.5 h-3.5" />, color: '#38bdf8' },
    { id: 'grenades', label: 'ГРН', icon: <Flame className="w-3.5 h-3.5" />, color: '#f59e0b' },
    { id: 'drone', label: 'FPV', icon: <Radio className="w-3.5 h-3.5" />, color: '#0ea5e9' },
    { id: 'misc', label: 'MISC', icon: <Zap className="w-3.5 h-3.5" />, color: '#10b981' },
  ];

  const activeColor = tabs.find((t) => t.id === tab)?.color ?? '#f59e0b';

  return (
    <div
      className={`fixed top-14 z-50 w-[390px] max-h-[84vh] flex flex-col overflow-hidden text-slate-100 select-none ${
        dockSide === 'right' ? 'right-4' : 'left-4'
      }`}
      style={{
        backgroundColor: '#0b1017',
        border: `1px solid ${activeColor}66`,
        boxShadow: '0 24px 54px rgba(0,0,0,0.78)',
      }}
      role="dialog"
      aria-label="Чит меню 170520"
    >
      {/* Top accent neon hairline */}
      <div className="h-[3px] w-full" style={{ backgroundColor: activeColor }} />

      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{
          backgroundColor: '#101722',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 flex items-center justify-center"
            style={{ backgroundColor: `${activeColor}22`, border: `1px solid ${activeColor}80` }}
          >
            <ShieldCheck className="w-4 h-4" style={{ color: activeColor }} />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-lg font-bold tracking-widest uppercase text-white leading-none">
              PHANTOM <span style={{ color: activeColor }}>170520</span>
            </span>
            <span className="font-mono-num text-[9px] uppercase tracking-wider text-slate-400 mt-0.5">
              CS2 Tactical Suite · Insert / Home
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDockSide((s) => (s === 'right' ? 'left' : 'right'))}
            title="Переместить панель"
            className="px-2 py-1 text-[10px] font-mono-num text-slate-300 hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
          >
            {dockSide === 'right' ? '←' : '→'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть чит меню"
            className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        className="grid grid-cols-5"
        style={{ backgroundColor: '#0d131d', borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-display font-bold tracking-wider uppercase cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? `${t.color}1a` : 'transparent',
                color: active ? t.color : '#94a3b8',
                borderBottom: active ? `2px solid ${t.color}` : '2px solid transparent',
              }}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body Content */}
      <div className="p-4 flex flex-col gap-3 overflow-y-auto tactical-scroll">
        {/* AIMBOT TAB */}
        {tab === 'aimbot' && (
          <>
            <ToggleRow
              label="Включить Aimbot"
              sub="Автонаведение на врага в зоне FOV"
              checked={settings.aimbotEnabled}
              accent="#f43f5e"
              onChange={(v) => onChange({ aimbotEnabled: v })}
            />

            {/* Mode selector */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                Режим наведения
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { id: 'lock', label: 'Lock (Камера)' },
                  { id: 'silent', label: 'Silent (Пуля)' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ aimbotMode: m.id })}
                    className="py-1.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
                    style={{
                      backgroundColor: settings.aimbotMode === m.id ? '#e11d48' : 'rgba(255,255,255,0.05)',
                      color: settings.aimbotMode === m.id ? '#fff' : '#cbd5e1',
                      border: settings.aimbotMode === m.id ? '1px solid #fb7185' : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Target Bone */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                Точка попадания (Кость)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'head', label: 'Голова' },
                  { id: 'neck', label: 'Шея' },
                  { id: 'chest', label: 'Тело' },
                ] as const).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChange({ aimbotBone: b.id })}
                    className="py-1.5 text-xs font-display font-bold uppercase cursor-pointer"
                    style={{
                      backgroundColor: settings.aimbotBone === b.id ? '#f43f5e' : 'rgba(255,255,255,0.05)',
                      color: settings.aimbotBone === b.id ? '#fff' : '#cbd5e1',
                    }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Priority */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                Приоритет цели
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'fov', label: 'Прицел' },
                  { id: 'distance', label: 'Ближе' },
                  { id: 'hp', label: 'Лоу HP' },
                ] as const).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ aimbotPriority: p.id })}
                    className="py-1.5 text-[11px] font-display font-bold uppercase cursor-pointer"
                    style={{
                      backgroundColor: settings.aimbotPriority === p.id ? 'rgba(244,63,94,0.32)' : 'rgba(255,255,255,0.04)',
                      border: settings.aimbotPriority === p.id ? '1px solid #f43f5e' : '1px solid rgba(255,255,255,0.08)',
                      color: '#fff',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="p-2.5 flex flex-col gap-2.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">Радиус FOV</span>
                  <span className="font-mono-num text-rose-400 font-bold">
                    {settings.aimbotFov >= 550 ? '360° RAGE' : `${settings.aimbotFov} px`}
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={600}
                  step={10}
                  value={settings.aimbotFov}
                  onChange={(e) => onChange({ aimbotFov: Number(e.target.value) })}
                  className="accent-rose-500 cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">Плавность (Smooth)</span>
                  <span className="font-mono-num text-rose-400 font-bold">
                    {settings.aimbotSmooth <= 1 ? 'МГНОВЕННО' : `${settings.aimbotSmooth}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={settings.aimbotSmooth}
                  onChange={(e) => onChange({ aimbotSmooth: Number(e.target.value) })}
                  className="accent-rose-500 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <ToggleRow
                label="Авто-выстрел (Triggerbot)"
                sub="Стреляет сам при захвате врага"
                checked={settings.aimbotAutoFire}
                accent="#f43f5e"
                onChange={(v) => onChange({ aimbotAutoFire: v })}
              />
              <ToggleRow
                label="Показать круг FOV"
                checked={settings.aimbotShowFov}
                accent="#f43f5e"
                onChange={(v) => onChange({ aimbotShowFov: v })}
              />
              <ToggleRow
                label="Проверка стен (Visible Only)"
                sub="Выключи чтобы целиться сквозь стены"
                checked={settings.aimbotWallCheck}
                accent="#f43f5e"
                onChange={(v) => onChange({ aimbotWallCheck: v })}
              />
            </div>
          </>
        )}

        {/* VISUALS / WH TAB */}
        {tab === 'visuals' && (
          <>
            <ToggleRow
              label="Включить WH (ESP Игроки)"
              sub="Отображает врагов сквозь стены и дым"
              checked={settings.whEnabled}
              accent="#38bdf8"
              onChange={(v) => onChange({ whEnabled: v })}
            />

            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                Стиль боксов
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'corners', label: 'Углы' },
                  { id: 'full', label: 'Полный' },
                  { id: 'filled', label: 'Заливка' },
                ] as const).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange({ whBoxStyle: s.id })}
                    className="py-1.5 text-xs font-display font-bold uppercase cursor-pointer"
                    style={{
                      backgroundColor: settings.whBoxStyle === s.id ? '#0284c7' : 'rgba(255,255,255,0.05)',
                      color: '#fff',
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <ToggleRow label="Боксы (Box ESP)" checked={settings.whBoxes} accent="#38bdf8" onChange={(v) => onChange({ whBoxes: v })} />
              <ToggleRow label="Точка головы" checked={settings.whHeadDot} accent="#38bdf8" onChange={(v) => onChange({ whHeadDot: v })} />
              <ToggleRow label="Полоска HP" checked={settings.whHealthBar} accent="#38bdf8" onChange={(v) => onChange({ whHealthBar: v })} />
              <ToggleRow label="Полоска брони" checked={settings.whArmorBar} accent="#38bdf8" onChange={(v) => onChange({ whArmorBar: v })} />
              <ToggleRow label="Имена и дистанция" checked={settings.whNames} accent="#38bdf8" onChange={(v) => onChange({ whNames: v })} />
              <ToggleRow label="Оружие в руках" checked={settings.whWeapon} accent="#38bdf8" onChange={(v) => onChange({ whWeapon: v })} />
              <ToggleRow label="Линии (Snaplines)" checked={settings.whSnaplines} accent="#38bdf8" onChange={(v) => onChange({ whSnaplines: v })} />
              <ToggleRow label="Только враги" checked={settings.whTeamCheck} accent="#38bdf8" onChange={(v) => onChange({ whTeamCheck: v })} />
              <ToggleRow label="Rainbow ESP (Хрома)" sub="Анимированный радужный WH" checked={settings.rainbowEsp} accent="#a855f7" onChange={(v) => onChange({ rainbowEsp: v })} />
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Цвет WH</span>
                <input
                  type="color"
                  aria-label="Цвет WH"
                  value={settings.whColor}
                  onChange={(e) => onChange({ whColor: e.target.value })}
                  className="w-8 h-5 bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
              <div className="flex gap-1.5">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ whColor: c })}
                    className="w-6 h-5 cursor-pointer"
                    style={{
                      backgroundColor: c,
                      border: settings.whColor === c ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                    }}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        {/* GRENADES TAB */}
        {tab === 'grenades' && (
          <>
            <ToggleRow
              label="WH на гранаты"
              sub="Подсвечивает все брошенные гранаты сквозь стены"
              checked={settings.grenadeWhEnabled}
              accent="#f59e0b"
              onChange={(v) => onChange({ grenadeWhEnabled: v })}
            />
            <ToggleRow
              label="Траектория отскока"
              checked={settings.grenadeWhTrajectory}
              accent="#f59e0b"
              onChange={(v) => onChange({ grenadeWhTrajectory: v })}
            />
            <ToggleRow
              label="Таймер до взрыва"
              checked={settings.grenadeWhTimer}
              accent="#f59e0b"
              onChange={(v) => onChange({ grenadeWhTimer: v })}
            />
            <ToggleRow
              label="Радиус поражения"
              checked={settings.grenadeWhRadius}
              accent="#f59e0b"
              onChange={(v) => onChange({ grenadeWhRadius: v })}
            />
            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-slate-300">Цвет индикаторов гранат</span>
              <input
                type="color"
                aria-label="Цвет гранат WH"
                value={settings.grenadeWhColor}
                onChange={(e) => onChange({ grenadeWhColor: e.target.value })}
                className="w-9 h-6 bg-transparent border border-white/20 cursor-pointer"
              />
            </div>
          </>
        )}

        {/* FPV DRONE TAB */}
        {tab === 'drone' && (
          <div className="flex flex-col gap-3">
            <div
              className="p-3.5 flex flex-col gap-2"
              style={{
                backgroundColor: settings.droneModeActive ? 'rgba(14,165,233,0.16)' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${settings.droneModeActive ? '#38bdf8' : 'rgba(255,255,255,0.12)'}`,
              }}
            >
              <div className="flex items-center gap-2 font-display text-base font-bold uppercase text-sky-300">
                <Radio className="w-4 h-4" />
                Превратиться в FPV дрон
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Управляй дроном-камикадзе от первого лица. При столкновении со стеной или врагом происходит взрыв, но твой основной персонаж остаётся <strong className="text-sky-300">полностью неуязвим</strong>.
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num text-slate-300 py-1.5 border-y border-white/10">
                <span>WASD — Полёт</span>
                <span>Space / C — Высота</span>
                <span>ЛКМ / E — Подрыв</span>
                <span>X — Вернуться</span>
              </div>
              <button
                type="button"
                onClick={onToggleDroneTransform}
                className="w-full py-2.5 font-display text-sm font-bold tracking-widest uppercase cursor-pointer"
                style={{
                  backgroundColor: settings.droneModeActive ? '#ef4444' : '#0284c7',
                  color: '#fff',
                }}
              >
                {settings.droneModeActive ? 'Вернуться в тело [X]' : 'Активировать FPV Дрон'}
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Совет: в обычном бою нажми <strong className="text-amber-300">Q</strong>, чтобы достать пульт наведения и запустить самонаводящийся дрон по цели.
            </p>
          </div>
        )}

        {/* MISC TAB */}
        {tab === 'misc' && (
          <>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-wider text-emerald-400">
              <Sliders className="w-3.5 h-3.5" /> Боевые модификаторы
            </div>
            <ToggleRow
              label="No Recoil / No Spread"
              sub="Абсолютно без отдачи и разброса пуль"
              checked={settings.noRecoil}
              accent="#10b981"
              onChange={(v) => onChange({ noRecoil: v })}
            />
            <ToggleRow
              label="Rapid Fire (×2.2 темп)"
              sub="Сверхбыстрая стрельба из любого оружия"
              checked={settings.rapidFire}
              accent="#10b981"
              onChange={(v) => onChange({ rapidFire: v })}
            />
            <ToggleRow
              label="Speed Boost (×1.55 скорость)"
              sub="Ускоренный бег и прыжки по карте"
              checked={settings.speedBoost}
              accent="#10b981"
              onChange={(v) => onChange({ speedBoost: v })}
            />
            <ToggleRow
              label="Мгновенная перезарядка"
              checked={settings.instantReload}
              accent="#10b981"
              onChange={(v) => onChange({ instantReload: v })}
            />
            <ToggleRow
              label="Бесконечные патроны"
              sub="Магазин никогда не кончается"
              checked={settings.infiniteAmmo}
              accent="#10b981"
              onChange={(v) => onChange({ infiniteAmmo: v })}
            />
            <ToggleRow
              label="Auto Bhop (Банни-хоп)"
              sub="Зажми Space для автопрыжка с разгоном"
              checked={settings.autoBhop}
              accent="#10b981"
              onChange={(v) => onChange({ autoBhop: v })}
            />
            <ToggleRow
              label="Низкая гравитация (Moon)"
              sub="Высокие прыжки на балконы и мид"
              checked={settings.lowGravity}
              accent="#10b981"
              onChange={(v) => onChange({ lowGravity: v })}
            />
            <ToggleRow
              label="Anti-Flash (Анти-флеш)"
              sub="Полный иммунитет к световым гранатам"
              checked={settings.antiFlash}
              accent="#10b981"
              onChange={(v) => onChange({ antiFlash: v })}
            />
            <ToggleRow
              label="Вид от 3-го лица (Third-Person)"
              sub="Камера за плечом оперативника"
              checked={settings.thirdPerson}
              accent="#38bdf8"
              onChange={(v) => onChange({ thirdPerson: v })}
            />
            <ToggleRow
              label="Spinbot (Anti-Aim)"
              sub="Крутит модель игрока в 3-м лице"
              checked={settings.spinbot}
              accent="#f43f5e"
              onChange={(v) => onChange({ spinbot: v })}
            />
            <ToggleRow
              label="Rainbow Прицел (Хрома)"
              checked={settings.rainbowCrosshair}
              accent="#a855f7"
              onChange={(v) => onChange({ rainbowCrosshair: v })}
            />

            {/* Instant Knife Switcher right inside Cheat Menu */}
            <div className="p-2.5 flex flex-col gap-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-amber-300">
                Быстрый выбор ножа + осмотр [Y]
              </span>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { id: 'butterfly', label: 'Butterfly' },
                  { id: 'karambit', label: 'Karambit' },
                  { id: 'talon', label: 'Talon' },
                  { id: 'stiletto', label: 'Stiletto' },
                  { id: 'skeleton', label: 'Skeleton' },
                  { id: 'm9_bayonet', label: 'M9' },
                  { id: 'bayonet', label: 'Bayonet' },
                  { id: 'flip', label: 'Flip' },
                  { id: 'gut', label: 'Gut' },
                  { id: 'kukri', label: 'Kukri' },
                  { id: 'ursus', label: 'Ursus' },
                ] as const).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => onSelectKnife(k.id)}
                    className="py-1.5 text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer"
                    style={{
                      backgroundColor: equippedKnife === k.id ? '#f59e0b' : 'rgba(255,255,255,0.06)',
                      color: equippedKnife === k.id ? '#0b1017' : '#e2e8f0',
                    }}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2.5 flex flex-col gap-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">Угол обзора (FOV)</span>
                <span className="font-mono-num text-emerald-400 font-bold">{settings.fovValue}°</span>
              </div>
              <input
                type="range"
                min={65}
                max={105}
                value={settings.fovValue}
                onChange={(e) => onChange({ fovValue: Number(e.target.value) })}
                className="accent-emerald-500 cursor-pointer"
              />
            </div>
          </>
        )}
      </div>

      {/* Footer status strip */}
      <div
        className="px-4 py-2 flex items-center justify-between text-[10px] font-mono-num text-slate-400"
        style={{ backgroundColor: '#090d14', borderTop: '1px solid rgba(255,255,255,0.06)' }}
      >
        <span>
          AIM:{' '}
          <strong className={settings.aimbotEnabled ? 'text-rose-400' : 'text-slate-500'}>
            {settings.aimbotEnabled ? settings.aimbotMode.toUpperCase() : 'OFF'}
          </strong>{' '}
          · WH:{' '}
          <strong className={settings.whEnabled ? 'text-sky-400' : 'text-slate-500'}>
            {settings.whEnabled ? 'ON' : 'OFF'}
          </strong>
        </span>
        <span>ESC / INSERT</span>
      </div>
    </div>
  );
}
