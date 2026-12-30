import { PackageOpen, Shield, X } from 'lucide-react';
import { getBuyPrice, getGrenadeMaxCarry } from '../game/economy';
import { GameMode, GrenadeType, KnifeModelId, WeaponId } from '../game/types';
import { KNIFE_MODELS, WEAPONS } from '../game/weapons';

interface BuyMenuProps {
  currentWeaponId: WeaponId;
  primaryWeapon: WeaponId | null;
  secondaryWeapon: WeaponId;
  knifeModel: KnifeModelId;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  money: number;
  gameMode: GameMode;
  grenadeCounts: Record<GrenadeType, number>;
  onBuy: (item: WeaponId | 'armor' | 'helmet' | 'kit') => void;
  onSelectKnife: (knife: KnifeModelId) => void;
  onOpenCases: () => void;
  onClose: () => void;
}

const COLUMNS: Array<{ title: string; items: WeaponId[] }> = [
  { title: 'Пистолеты', items: ['usp_s', 'glock_18', 'p250', 'five_seven', 'deagle'] },
  { title: 'Пистолеты-пул.', items: ['mp9', 'mac_10', 'p90', 'nova'] },
  { title: 'Винтовки', items: ['famas', 'ak47', 'm4a4', 'm4a1_s', 'ssg08', 'awp'] },
  { title: 'Гранаты и Дрон', items: ['hegrenade', 'flashbang', 'smokegrenade', 'molotov', 'drone_remote'] },
];

export function BuyMenu({
  currentWeaponId,
  primaryWeapon,
  secondaryWeapon,
  knifeModel,
  armor,
  hasHelmet,
  hasDefuseKit,
  money,
  gameMode,
  grenadeCounts,
  onBuy,
  onSelectKnife,
  onOpenCases,
  onClose,
}: BuyMenuProps) {
  const economy = gameMode === 'bomb';
  const fmtPrice = (p: number) => (economy ? (p > 0 ? `$${p}` : 'БЕСПЛ.') : 'FREE');
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(9, 13, 19, 0.86)' }}
      role="dialog"
      aria-label="Магазин оружия CS2"
    >
      <div
        className="w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden"
        style={{
          backgroundColor: '#121821',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}
        >
          <div className="flex items-baseline gap-4">
            <h2 className="font-display text-2xl font-bold tracking-wider uppercase text-white">
              Магазин закупки
            </h2>
            <span className={`font-mono-num text-sm ${economy ? 'text-amber-300 font-bold' : 'text-emerald-400'}`}>
              {economy ? `$${money.toLocaleString('ru-RU')} · Экономика CS2` : '$16 000 · Всё бесплатно'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenCases}
              className="flex items-center gap-2 px-4 py-2 text-xs font-display font-bold tracking-wider uppercase text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'rgba(232, 163, 49, 0.14)',
                border: '1px solid rgba(232, 163, 49, 0.4)',
              }}
            >
              <PackageOpen className="w-4 h-4" />
              Кейсы и Скины
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть магазин"
              className="p-2 text-slate-300 hover:text-white cursor-pointer"
              style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Columns Grid */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Equipment & Knives */}
          <div className="flex flex-col gap-2">
            <h3 className="font-display text-sm font-bold tracking-widest uppercase text-amber-400 pb-1 border-b border-white/10">
              Снаряжение
            </h3>
            <button
              type="button"
              onClick={() => onBuy('armor')}
              className="flex flex-col items-start p-3 text-left transition-colors hover:bg-white/10 cursor-pointer"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                opacity: economy && armor < 100 && money < getBuyPrice('armor', gameMode, armor, hasHelmet) ? 0.45 : 1,
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-display text-base font-bold text-white flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-sky-400" /> Бронежилет
                </span>
                <span className={`font-mono-num text-xs ${economy && armor < 100 && money < getBuyPrice('armor', gameMode, armor, hasHelmet) ? 'text-red-400' : 'text-emerald-400'}`}>
                  {armor >= 100 ? 'ЕСТЬ' : fmtPrice(getBuyPrice('armor', gameMode, armor, hasHelmet))}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5">Сейчас: {armor} ед.</span>
            </button>

            <button
              type="button"
              onClick={() => onBuy('helmet')}
              className="flex flex-col items-start p-3 text-left transition-colors hover:bg-white/10 cursor-pointer"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                opacity: economy && !(hasHelmet && armor >= 100) && money < getBuyPrice('helmet', gameMode, armor, hasHelmet) ? 0.45 : 1,
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-display text-base font-bold text-white">Броня + Шлем</span>
                <span className={`font-mono-num text-xs ${economy && !(hasHelmet && armor >= 100) && money < getBuyPrice('helmet', gameMode, armor, hasHelmet) ? 'text-red-400' : 'text-emerald-400'}`}>
                  {hasHelmet && armor >= 100 ? 'ЕСТЬ' : fmtPrice(getBuyPrice('helmet', gameMode, armor, hasHelmet))}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5">
                {hasHelmet ? 'Активен' : 'Защита от хедшота'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onBuy('kit')}
              className="flex flex-col items-start p-3 text-left transition-colors hover:bg-white/10 cursor-pointer"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                opacity: economy && !hasDefuseKit && money < getBuyPrice('kit', gameMode, armor, hasHelmet) ? 0.45 : 1,
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-display text-base font-bold text-white">Набор сапёра</span>
                <span className={`font-mono-num text-xs ${economy && !hasDefuseKit && money < getBuyPrice('kit', gameMode, armor, hasHelmet) ? 'text-red-400' : 'text-emerald-400'}`}>
                  {hasDefuseKit ? 'ЕСТЬ' : fmtPrice(getBuyPrice('kit', gameMode, armor, hasHelmet))}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5">Обезвреж. за 5 сек</span>
            </button>

            <h3 className="font-display text-sm font-bold tracking-widest uppercase text-amber-400 pt-3 pb-1 border-b border-white/10">
              Ножи (11 шт. · Free)
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(KNIFE_MODELS) as KnifeModelId[]).map((kid) => {
                const km = KNIFE_MODELS[kid];
                const active = knifeModel === kid;
                return (
                  <button
                    key={kid}
                    type="button"
                    onClick={() => {
                      onSelectKnife(kid);
                      onBuy('knife');
                    }}
                    className="flex flex-col items-start px-2 py-1.5 text-left transition-colors hover:bg-white/10 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'rgba(232,163,49,0.2)' : 'rgba(255,255,255,0.03)',
                      borderBottom: active ? '2px solid #e8a331' : '2px solid transparent',
                    }}
                  >
                    <span className="font-display text-xs font-bold text-amber-300 leading-tight truncate w-full">
                      {km.name.replace(' Knife', '')}
                    </span>
                    <span className="text-[9px] font-mono-num text-slate-400">
                      {active ? 'ВЗЯТ' : 'FREE'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weapon Columns */}
          {COLUMNS.map((col) => (
            <div key={col.title} className="flex flex-col gap-2">
              <h3 className="font-display text-sm font-bold tracking-widest uppercase text-amber-400 pb-1 border-b border-white/10">
                {col.title}
              </h3>
              {col.items.map((wid) => {
                const w = WEAPONS[wid];
                const isGrenade = w.category === 'grenades';
                const gCount = isGrenade ? (grenadeCounts[wid as GrenadeType] ?? 0) : 0;
                const gMax = isGrenade ? getGrenadeMaxCarry(wid as GrenadeType, gameMode) : 0;
                const price = getBuyPrice(wid, gameMode, armor, hasHelmet);
                const cantAfford = economy && money < price;
                const isEquipped =
                  currentWeaponId === wid || primaryWeapon === wid || secondaryWeapon === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => onBuy(wid)}
                    className="flex flex-col items-start p-3 text-left transition-colors hover:bg-white/10 cursor-pointer"
                    style={{
                      backgroundColor: isEquipped ? 'rgba(232, 163, 49, 0.16)' : 'rgba(255,255,255,0.04)',
                      borderBottom: isEquipped ? '2px solid #e8a331' : '2px solid transparent',
                      opacity: cantAfford && !(isGrenade && gCount >= gMax) ? 0.45 : 1,
                    }}
                  >
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="font-display text-base font-bold text-white whitespace-nowrap truncate">
                        {w.name}
                        {isGrenade && gCount > 0 && (
                          <span className="ml-1.5 text-xs font-mono-num text-amber-300">×{gCount}</span>
                        )}
                      </span>
                      <span className={`font-mono-num text-xs shrink-0 ${cantAfford ? 'text-red-400' : 'text-emerald-400'}`}>
                        {isGrenade && gCount >= gMax ? 'МАКС' : fmtPrice(price)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between w-full mt-1">
                      <span className="text-[11px] text-slate-400 truncate">{w.desc}</span>
                    </div>
                    {w.category !== 'grenades' && w.category !== 'drone' && (
                      <div className="flex items-center gap-2 text-[10px] font-mono-num text-slate-400 mt-1.5">
                        <span>Урон {w.damage}</span>
                        <span>·</span>
                        <span>Маг {w.magSize}/{w.reserveAmmo}</span>
                      </div>
                    )}
                    {isGrenade && (
                      <div className="text-[10px] font-mono-num text-slate-400 mt-1">
                        В инвентаре: {gCount} / {gMax}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div
          className="px-6 py-3 flex items-center justify-between text-xs text-slate-400"
          style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
        >
          <span>Нажмите F или Esc чтобы вернуться в бой</span>
          <span>Нажмите Q в бою чтобы достать пульт дрона · 1–7 смена оружия</span>
        </div>
      </div>
    </div>
  );
}
