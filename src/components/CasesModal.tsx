import { useEffect, useRef, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { CaseDef, PlayerProgress, SkinDef } from '../game/types';
import { CASES, RARITY_COLORS, RARITY_LABELS, rollCaseItem, SKINS } from '../game/weapons';

interface CasesModalProps {
  progress: PlayerProgress;
  onUnlockSkin: (skin: SkinDef) => void;
  onEquipSkin: (skin: SkinDef) => void;
  onClose: () => void;
}

const CARD_WIDTH = 136;
const CARD_GAP = 10;
const WIN_INDEX = 36;

export function CasesModal({ progress, onUnlockSkin, onEquipSkin, onClose }: CasesModalProps) {
  const [selectedCase, setSelectedCase] = useState<CaseDef>(CASES[0]);
  const [spinning, setSpinning] = useState(false);
  const [rouletteItems, setRouletteItems] = useState<SkinDef[]>([]);
  const [offsetPx, setOffsetPx] = useState(0);
  const [wonSkin, setWonSkin] = useState<SkinDef | null>(null);
  const [tab, setTab] = useState<'cases' | 'inventory'>('cases');
  const tickTimerRef = useRef<number>(0);

  useEffect(() => {
    // Fill initial strip for visual preview
    const preview: SkinDef[] = [];
    for (let i = 0; i < 46; i++) {
      preview.push(selectedCase.items[i % selectedCase.items.length]);
    }
    setRouletteItems(preview);
    setOffsetPx(0);
    setWonSkin(null);
  }, [selectedCase]);

  useEffect(() => {
    return () => {
      window.clearInterval(tickTimerRef.current);
    };
  }, []);

  const handleOpenCase = () => {
    if (spinning) return;
    soundEngine.unlock();
    const winner = rollCaseItem(selectedCase);
    const strip: SkinDef[] = [];
    for (let i = 0; i < 46; i++) {
      if (i === WIN_INDEX) strip.push(winner);
      else strip.push(selectedCase.items[Math.floor(Math.random() * selectedCase.items.length)]);
    }
    setWonSkin(null);
    setRouletteItems(strip);
    setOffsetPx(0);
    setSpinning(true);

    let tickCount = 0;
    window.clearInterval(tickTimerRef.current);
    tickTimerRef.current = window.setInterval(() => {
      tickCount++;
      soundEngine.playCaseTick(false);
      if (tickCount > 24) window.clearInterval(tickTimerRef.current);
    }, 150);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const jitter = (Math.random() - 0.5) * 44;
        const target = WIN_INDEX * (CARD_WIDTH + CARD_GAP) + CARD_WIDTH / 2 + jitter;
        setOffsetPx(target);
      });
    });

    window.setTimeout(() => {
      window.clearInterval(tickTimerRef.current);
      setSpinning(false);
      setWonSkin(winner);
      soundEngine.playCaseTick(winner.rarity === 'gold' || winner.rarity === 'covert');
      onUnlockSkin(winner);
    }, 4100);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 18, 0.9)' }}
      role="dialog"
      aria-label="Кейсы и инвентарь CS2"
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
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
          <div className="flex items-center gap-6">
            <h2 className="font-display text-2xl font-bold tracking-wider uppercase text-white">
              Кейсы и Арсенал
            </h2>
            <div className="flex items-center gap-1 p-1" style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}>
              <button
                type="button"
                onClick={() => setTab('cases')}
                className="px-4 py-1.5 text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
                style={{
                  backgroundColor: tab === 'cases' ? '#e8a331' : 'transparent',
                  color: tab === 'cases' ? '#0f131a' : '#cbd5e1',
                }}
              >
                Кейсы (Бесплатно)
              </button>
              <button
                type="button"
                onClick={() => setTab('inventory')}
                className="px-4 py-1.5 text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
                style={{
                  backgroundColor: tab === 'inventory' ? '#e8a331' : 'transparent',
                  color: tab === 'inventory' ? '#0f131a' : '#cbd5e1',
                }}
              >
                Инвентарь ({progress.unlockedSkins.length}/{SKINS.length})
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть кейсы"
            className="p-2 text-slate-300 hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab === 'cases' ? (
          <div className="p-6 flex flex-col gap-5 overflow-y-auto tactical-scroll">
            {/* Case selector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CASES.map((c) => {
                const active = selectedCase.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={spinning}
                    onClick={() => setSelectedCase(c)}
                    className="flex flex-col items-start p-4 text-left transition-colors cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: active ? 'rgba(232,163,49,0.14)' : 'rgba(255,255,255,0.04)',
                      borderBottom: active ? `2px solid ${c.accent}` : '2px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-display text-lg font-bold text-white">{c.name}</span>
                      <span className="font-mono-num text-xs text-emerald-400">БЕСПЛАТНО</span>
                    </div>
                    <span className="text-xs text-slate-400 mt-1">{c.subtitle}</span>
                  </button>
                );
              })}
            </div>

            {/* Horizontal Roulette Track */}
            <div
              className="relative w-full h-36 overflow-hidden flex items-center"
              style={{
                backgroundColor: '#0b0f16',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              {/* Center Gold Line */}
              <div
                className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] z-10 pointer-events-none"
                style={{ backgroundColor: '#f59e0b', boxShadow: '0 0 12px rgba(245,158,11,0.8)' }}
              />

              <div
                className="flex items-center absolute left-1/2 top-0 bottom-0"
                style={{
                  gap: `${CARD_GAP}px`,
                  transform: `translateX(-${offsetPx}px)`,
                  transition: spinning ? 'transform 4s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
                }}
              >
                {rouletteItems.map((item, idx) => {
                  const col = RARITY_COLORS[item.rarity];
                  return (
                    <div
                      key={`${item.id}_${idx}`}
                      className="shrink-0 h-28 flex flex-col justify-between p-2.5"
                      style={{
                        width: `${CARD_WIDTH}px`,
                        backgroundColor: '#171e29',
                        borderBottom: `4px solid ${col}`,
                      }}
                    >
                      <div
                        className="w-full h-12"
                        style={{
                          background: `linear-gradient(135deg, ${item.primaryColor}, ${item.secondaryColor} 60%, ${item.accentColor})`,
                        }}
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11px] font-bold text-white truncate">
                          {item.name}
                        </span>
                        <span className="text-[10px]" style={{ color: col }}>
                          {RARITY_LABELS[item.rarity]}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action & Result */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-400">
                Открыто кейсов: <span className="font-mono-num text-white">{progress.casesOpened}</span>
                <span className="mx-2">·</span>
                <span>Все ключи бесплатны</span>
              </div>

              <button
                type="button"
                onClick={handleOpenCase}
                disabled={spinning}
                className="flex items-center gap-2 px-8 py-3 font-display text-lg font-bold tracking-wider uppercase text-[#0e1217] cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: '#e8a331' }}
              >
                <Sparkles className="w-5 h-5" />
                {spinning ? 'Открытие...' : 'Открыть кейс бесплатно'}
              </button>
            </div>

            {wonSkin && (
              <div
                className="flex flex-wrap items-center justify-between gap-4 p-4"
                style={{
                  backgroundColor: 'rgba(20, 26, 36, 0.96)',
                  border: `1px solid ${RARITY_COLORS[wonSkin.rarity]}`,
                }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-24 h-14"
                    style={{
                      background: `linear-gradient(135deg, ${wonSkin.primaryColor}, ${wonSkin.secondaryColor} 60%, ${wonSkin.accentColor})`,
                    }}
                  />
                  <div>
                    <div className="text-xs uppercase font-bold tracking-wider" style={{ color: RARITY_COLORS[wonSkin.rarity] }}>
                      {RARITY_LABELS[wonSkin.rarity]}
                    </div>
                    <div className="font-display text-2xl font-bold text-white">{wonSkin.name}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEquipSkin(wonSkin)}
                  className="flex items-center gap-2 px-5 py-2.5 text-sm font-display font-bold uppercase tracking-wider text-white cursor-pointer"
                  style={{ backgroundColor: '#2563eb' }}
                >
                  <Check className="w-4 h-4" /> Экипировать
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 overflow-y-auto tactical-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {SKINS.map((skin) => {
              const unlocked = progress.unlockedSkins.includes(skin.id);
              const equipped =
                progress.equippedSkins[skin.weaponId] === skin.id &&
                (!skin.knifeModel || progress.equippedKnife === skin.knifeModel);
              const col = RARITY_COLORS[skin.rarity];
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => {
                    onUnlockSkin(skin);
                    onEquipSkin(skin);
                  }}
                  className="flex flex-col p-3 text-left transition-colors hover:bg-white/10 cursor-pointer"
                  style={{
                    backgroundColor: equipped ? 'rgba(232,163,49,0.16)' : 'rgba(255,255,255,0.04)',
                    borderBottom: `3px solid ${col}`,
                    opacity: unlocked ? 1 : 0.72,
                  }}
                >
                  <div
                    className="w-full h-14 mb-2"
                    style={{
                      background: `linear-gradient(135deg, ${skin.primaryColor}, ${skin.secondaryColor} 58%, ${skin.accentColor})`,
                    }}
                  />
                  <span className="font-display text-sm font-bold text-white truncate">{skin.name}</span>
                  <div className="flex items-center justify-between text-[10px] mt-1">
                    <span style={{ color: col }}>{RARITY_LABELS[skin.rarity]}</span>
                    <span className="text-slate-300 font-mono-num">
                      {equipped ? 'НАДЕТ' : unlocked ? 'НАДЕТЬ' : 'ВЗЯТЬ FREE'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
