import { useEffect, useRef, useState } from 'react';
import { Bomb, Check, Link2, Lock, Pause, Radio, Send, Settings, Shield, Volume2, VolumeX } from 'lucide-react';
import { GAME_MODE_META, getMapById } from '../game/maps';
import { GameSettings } from '../game/settings';
import { CheatSettings, GrenadeType, HudSnapshot, PlayerProgress, WeaponId } from '../game/types';
import { getRankForElo, KNIFE_MODELS, WEAPONS } from '../game/weapons';
import { RankBadge } from './RankBadge';

interface GameHudProps {
  hud: HudSnapshot;
  progress: PlayerProgress;
  cheat: CheatSettings;
  settings: GameSettings;
  inviteCopied: boolean;
  onCopyInvite: () => void;
  onUnlockCode: () => void;
  onToggleCheatMenu: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onOpenShop: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onEquipDroneRemote: () => void;
  onExitDroneMode: () => void;
  onSendChat: (text: string) => void;
  onSetChatOpen: (open: boolean) => void;
}

const RADAR_SIZE = 148;
const WORLD_SPAN = 80; // -40..40

function worldToRadar(wx: number, wz: number) {
  return {
    x: ((wx + WORLD_SPAN / 2) / WORLD_SPAN) * RADAR_SIZE,
    y: ((wz + WORLD_SPAN / 2) / WORLD_SPAN) * RADAR_SIZE,
  };
}

export function GameHud({
  hud,
  progress,
  cheat,
  settings,
  inviteCopied,
  onCopyInvite,
  onUnlockCode,
  onToggleCheatMenu,
  onToggleMute,
  onOpenSettings,
  onPause,
  onOpenShop,
  onSelectWeapon,
  onEquipDroneRemote,
  onExitDroneMode,
  onSendChat,
  onSetChatOpen,
}: GameHudProps) {
  const [codeValue, setCodeValue] = useState('');
  const [codeError, setCodeError] = useState(false);
  const [chromaHue, setChromaHue] = useState(0);
  const [chatText, setChatText] = useState('');
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (hud.chatOpen) {
      window.setTimeout(() => chatInputRef.current?.focus(), 0);
    }
  }, [hud.chatOpen]);

  useEffect(() => {
    if (!cheat.unlocked || (!cheat.rainbowEsp && !cheat.rainbowCrosshair)) return;
    const id = window.setInterval(() => {
      setChromaHue((h) => (h + 6) % 360);
    }, 60);
    return () => window.clearInterval(id);
  }, [cheat.unlocked, cheat.rainbowEsp, cheat.rainbowCrosshair]);

  const rainbowHex = `hsl(${chromaHue}, 95%, 60%)`;
  const crosshairColor = hud.droneRemoteActive ? '#f59e0b' : cheat.unlocked && cheat.rainbowCrosshair ? rainbowHex : settings.crosshairColor;

  const { rank } = getRankForElo(progress.elo);
  const currentWeapon = WEAPONS[hud.weaponId];
  const activeMap = getMapById(hud.mapId);
  const modeMeta = GAME_MODE_META[hud.gameMode] ?? GAME_MODE_META.dm;
  const isSniperScoped = hud.scoped && (hud.weaponId === 'awp' || hud.weaponId === 'ssg08');
  const isReflexScoped = hud.scoped && !isSniperScoped;
  const dynamicGap = settings.crosshairDynamic ? Math.round(hud.crosshairSpread * 340) : 0;
  const gapPx = Math.max(0, Math.min(34, settings.crosshairGap + dynamicGap));

  const shortLabel = (wid: WeaponId) => {
    if (wid === 'deagle') return 'Deagle';
    if (wid === 'glock_18') return 'Glock';
    if (wid === 'five_seven') return '5-7';
    if (wid === 'ssg08') return 'SSG';
    return WEAPONS[wid].name.split(' ')[0];
  };

  const slotItems: Array<{ key: string; label: string; weaponId: WeaponId }> = [
    ...(hud.inventory.primary
      ? [{ key: '1', label: shortLabel(hud.inventory.primary), weaponId: hud.inventory.primary }]
      : []),
    { key: '2', label: shortLabel(hud.inventory.secondary), weaponId: hud.inventory.secondary },
    { key: '3', label: 'Нож', weaponId: 'knife' },
    { key: '4', label: 'HE', weaponId: 'hegrenade' },
    { key: '5', label: 'FL', weaponId: 'flashbang' },
    { key: '6', label: 'SM', weaponId: 'smokegrenade' },
    { key: '7', label: 'ML', weaponId: 'molotov' },
    { key: 'Q', label: 'Дрон', weaponId: 'drone_remote' },
  ];

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (codeValue.trim() === '170520') {
      setCodeError(false);
      setCodeValue('');
      onUnlockCode();
    } else {
      setCodeError(true);
      window.setTimeout(() => setCodeError(false), 900);
    }
  };

  const mins = Math.floor(hud.roundTimeLeft / 60);
  const secs = String(hud.roundTimeLeft % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Damage peripheral vignette */}
      {hud.damageVignette > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle, transparent 48%, rgba(220,38,38,${Math.min(0.68, hud.damageVignette * 0.72)}) 100%)`,
          }}
        />
      )}

      {/* Flashbang full 100% whiteout blind overlay */}
      {hud.flashBlindAmount > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none z-50"
          style={{
            backgroundColor:
              hud.flashBlindAmount >= 0.98
                ? '#ffffff'
                : `rgba(255, 255, 255, ${Math.min(1, hud.flashBlindAmount)})`,
          }}
        />
      )}

      {/* Subtle gold-white kill confirmation edge pulse */}
      {hud.killFlashTimer > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle, transparent 58%, rgba(251, 191, 36, ${Math.min(0.32, hud.killFlashTimer * 0.72)}) 100%)`,
          }}
        />
      )}

      {/* Floating damage popups (hit registration feedback) */}
      {hud.damagePopups.length > 0 && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          {hud.damagePopups.map((dp) => (
            <div
              key={dp.id}
              className={`fixed -translate-x-1/2 -translate-y-1/2 font-display font-bold tracking-wide whitespace-nowrap ${
                dp.headshot ? 'text-xl' : 'text-base'
              }`}
              style={{
                left: dp.screenX,
                top: dp.screenY,
                color: dp.color,
                opacity: dp.alpha,
                textShadow: '0 2px 4px rgba(0,0,0,0.92), 0 0 2px rgba(0,0,0,0.95)',
              }}
            >
              {dp.text}
            </div>
          ))}
        </div>
      )}

      {/* ESP / WH Overlay (Enemies + Grenades + Aimbot FOV) */}
      {cheat.unlocked && (
        <svg className="fixed inset-0 w-full h-full pointer-events-none">
          {/* Aimbot FOV Circle (hidden when 360° Rage mode >= 550) */}
          {cheat.aimbotEnabled && cheat.aimbotShowFov && cheat.aimbotFov < 550 && !hud.droneModeActive && (
            <circle
              cx="50%"
              cy="50%"
              r={cheat.aimbotFov}
              fill="none"
              stroke={cheat.aimbotMode === 'silent' ? 'rgba(168, 85, 247, 0.58)' : 'rgba(244, 63, 94, 0.62)'}
              strokeWidth="1.4"
              strokeDasharray="6 5"
            />
          )}

          {/* Enemy WH / ESP */}
          {cheat.whEnabled &&
            hud.projectedEnemies.map((en) => {
              const bx = en.headX - en.boxW / 2;
              const by = en.headY;
              const cw = Math.max(6, en.boxW * 0.28);
              const ch = Math.max(8, en.boxH * 0.22);
              const hpPct = Math.max(0, Math.min(1, en.hp / en.maxHp));
              const arPct = Math.max(0, Math.min(1, (en.armor ?? 0) / 100));
              const col = en.invulnerable
                ? '#38bdf8'
                : en.isAimTarget
                  ? '#f43f5e'
                  : cheat.rainbowEsp
                    ? rainbowHex
                    : en.visible
                      ? '#22c55e'
                      : cheat.whColor;
              return (
                <g key={en.id}>
                  {cheat.whSnaplines && (
                    <line
                      x1="50%"
                      y1="100%"
                      x2={en.screenX}
                      y2={en.screenY}
                      stroke={col}
                      strokeOpacity="0.48"
                      strokeWidth="1.2"
                    />
                  )}
                  {cheat.whBoxes && cheat.whBoxStyle === 'filled' && (
                    <rect
                      x={bx}
                      y={by}
                      width={en.boxW}
                      height={en.boxH}
                      fill={col}
                      fillOpacity="0.18"
                      stroke={col}
                      strokeWidth="1.6"
                    />
                  )}
                  {cheat.whBoxes && cheat.whBoxStyle === 'full' && (
                    <>
                      <rect x={bx - 1} y={by - 1} width={en.boxW + 2} height={en.boxH + 2} fill="none" stroke="rgba(0,0,0,0.75)" strokeWidth="2.6" />
                      <rect x={bx} y={by} width={en.boxW} height={en.boxH} fill="none" stroke={col} strokeWidth="1.5" />
                    </>
                  )}
                  {cheat.whBoxes && cheat.whBoxStyle === 'corners' && (
                    <g stroke={col} strokeWidth="2" fill="none">
                      <path d={`M ${bx} ${by + ch} L ${bx} ${by} L ${bx + cw} ${by}`} />
                      <path d={`M ${bx + en.boxW - cw} ${by} L ${bx + en.boxW} ${by} L ${bx + en.boxW} ${by + ch}`} />
                      <path d={`M ${bx} ${by + en.boxH - ch} L ${bx} ${by + en.boxH} L ${bx + cw} ${by + en.boxH}`} />
                      <path d={`M ${bx + en.boxW - cw} ${by + en.boxH} L ${bx + en.boxW} ${by + en.boxH} L ${bx + en.boxW} ${by + en.boxH - ch}`} />
                    </g>
                  )}
                  {cheat.whHeadDot && (
                    <circle
                      cx={en.headX}
                      cy={en.headY + en.boxH * 0.13}
                      r={Math.max(2.6, en.boxW * 0.11)}
                      fill={en.isAimTarget ? '#ff1744' : '#facc15'}
                      stroke="rgba(0,0,0,0.8)"
                      strokeWidth="1"
                    />
                  )}
                  {cheat.whHealthBar && (
                    <>
                      <rect x={bx - 6} y={by} width={3.5} height={en.boxH} fill="rgba(0,0,0,0.72)" />
                      <rect
                        x={bx - 6}
                        y={by + en.boxH * (1 - hpPct)}
                        width={3.5}
                        height={en.boxH * hpPct}
                        fill={hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#f59e0b' : '#ef4444'}
                      />
                    </>
                  )}
                  {cheat.whArmorBar && arPct > 0 && (
                    <>
                      <rect x={bx} y={by + en.boxH + 3} width={en.boxW} height={2.8} fill="rgba(0,0,0,0.7)" />
                      <rect x={bx} y={by + en.boxH + 3} width={en.boxW * arPct} height={2.8} fill="#38bdf8" />
                    </>
                  )}
                  {cheat.whNames && (
                    <text
                      x={en.headX}
                      y={by - 5}
                      textAnchor="middle"
                      fill={en.isAimTarget ? '#fda4af' : '#f8fafc'}
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      stroke="rgba(0,0,0,0.9)"
                      strokeWidth="2.8"
                      paintOrder="stroke fill"
                    >
                      {en.isAimTarget ? 'LOCK · ' : ''}{en.name} [{en.distance}m]
                    </text>
                  )}
                  {cheat.whWeapon && en.weaponName && (
                    <text
                      x={en.headX}
                      y={by + en.boxH + (cheat.whArmorBar ? 15 : 11)}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                      stroke="rgba(0,0,0,0.9)"
                      strokeWidth="2.4"
                      paintOrder="stroke fill"
                    >
                      {en.weaponName}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Grenade WH ESP */}
          {cheat.grenadeWhEnabled &&
            hud.projectedGrenades.map((gr) => {
              const label =
                gr.type === 'hegrenade'
                  ? 'HE'
                  : gr.type === 'flashbang'
                    ? 'FLASH'
                    : gr.type === 'smokegrenade'
                      ? 'SMOKE'
                      : 'MOLOTOV';
              const pathD =
                gr.trajectoryScreen.length > 1
                  ? gr.trajectoryScreen
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
                      .join(' ')
                  : '';
              return (
                <g key={gr.id}>
                  {cheat.grenadeWhTrajectory && pathD && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke={cheat.grenadeWhColor}
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      opacity="0.85"
                    />
                  )}
                  {cheat.grenadeWhRadius && (
                    <circle
                      cx={gr.screenX}
                      cy={gr.screenY}
                      r={gr.radiusScreen}
                      fill={cheat.grenadeWhColor}
                      fillOpacity="0.1"
                      stroke={cheat.grenadeWhColor}
                      strokeWidth="1.2"
                      strokeDasharray="4 4"
                    />
                  )}
                  <circle cx={gr.screenX} cy={gr.screenY} r="5" fill={cheat.grenadeWhColor} />
                  {cheat.grenadeWhTimer && (
                    <text
                      x={gr.screenX}
                      y={gr.screenY - 10}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      stroke="rgba(0,0,0,0.9)"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                    >
                      {label} {(gr.detonated ? gr.effectTimer : gr.fuse).toFixed(1)}s · {gr.distance}m
                    </text>
                  )}
                </g>
              );
            })}
        </svg>
      )}

      {/* Drone Remote Lock-On Diamond Reticle */}
      {hud.droneRemoteActive && hud.lockedTargetScreen && !hud.droneModeActive && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
          style={{ left: hud.lockedTargetScreen.x, top: hud.lockedTargetScreen.y }}
        >
          <div
            className="w-14 h-14 rotate-45 flex items-center justify-center"
            style={{ border: '2px solid #ef4444' }}
          >
            <div className="w-2 h-2 bg-red-500" />
          </div>
          <span className="mt-2 px-1.5 py-0.5 text-[10px] font-mono-num font-bold text-white bg-red-600/85">
            LOCK: {hud.lockedTargetName} · {hud.lockedTargetDistance}m
          </span>
        </div>
      )}

      {/* AWP / SSG-08 Sniper Scope Overlay */}
      {isSniperScoped && !hud.droneModeActive && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle, transparent 28%, rgba(0,0,0,0.98) 33%, rgba(0,0,0,1) 100%)',
            }}
          />
          <div className="fixed inset-x-0 top-1/2 h-[1.5px] bg-black/90" />
          <div className="fixed inset-y-0 left-1/2 w-[1.5px] bg-black/90" />
          <div className="fixed w-1.5 h-1.5 rounded-full bg-red-500" />
          {hud.hitMarkerTimer > 0 && (
            <svg viewBox="0 0 32 32" className={`fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${hud.hitMarkerKill ? 'w-10 h-10' : 'w-8 h-8'}`}>
              <line x1="4" y1="4" x2="11" y2="11" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="28" y1="4" x2="21" y2="11" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="4" y1="28" x2="11" y2="21" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="28" y1="28" x2="21" y2="21" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="4" y1="4" x2="11" y2="11" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              <line x1="28" y1="4" x2="21" y2="11" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              <line x1="4" y1="28" x2="11" y2="21" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              <line x1="28" y1="28" x2="21" y2="21" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
            </svg>
          )}
        </div>
      )}

      {/* Universal ADS Holographic / Red-Dot Reflex Sight Overlay */}
      {isReflexScoped && !hud.droneModeActive && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle, transparent 42%, rgba(8,12,18,0.48) 100%)',
            }}
          />
          <svg viewBox="0 0 120 120" className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28">
            <path d="M 18 32 L 18 18 L 32 18" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
            <path d="M 88 18 L 102 18 L 102 32" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
            <path d="M 18 88 L 18 102 L 32 102" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
            <path d="M 88 102 L 102 102 L 102 88" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
            <circle cx="60" cy="60" r="15" fill="none" stroke="rgba(239,68,68,0.7)" strokeWidth="1.5" />
            <line x1="36" y1="60" x2="45" y2="60" stroke="rgba(239,68,68,0.8)" strokeWidth="1.6" />
            <line x1="75" y1="60" x2="84" y2="60" stroke="rgba(239,68,68,0.8)" strokeWidth="1.6" />
            <line x1="60" y1="36" x2="60" y2="45" stroke="rgba(239,68,68,0.8)" strokeWidth="1.6" />
            <line x1="60" y1="75" x2="60" y2="84" stroke="rgba(239,68,68,0.8)" strokeWidth="1.6" />
            <circle cx="60" cy="60" r="2.2" fill="#ef4444" />
          </svg>
          {hud.hitMarkerTimer > 0 && (
            <svg viewBox="0 0 32 32" className={`fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${hud.hitMarkerKill ? 'w-9 h-9' : 'w-7 h-7'}`}>
              <line x1="4" y1="4" x2="11" y2="11" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="28" y1="4" x2="21" y2="11" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="4" y1="28" x2="11" y2="21" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="28" y1="28" x2="21" y2="21" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
              <line x1="4" y1="4" x2="11" y2="11" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              <line x1="28" y1="4" x2="21" y2="11" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              <line x1="4" y1="28" x2="11" y2="21" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              <line x1="28" y1="28" x2="21" y2="21" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
            </svg>
          )}
        </div>
      )}

      {/* Dynamic Customizable CS2 Crosshair (Mathematically Centered SVG) */}
      {!hud.scoped && !hud.droneModeActive && hud.phase === 'playing' && (() => {
        const gap = Math.max(0, Math.min(28, gapPx));
        const arm = settings.crosshairSize;
        const thick = settings.crosshairThickness;
        const showTop = settings.crosshairStyle === 'cross';
        const showArms = settings.crosshairStyle !== 'dot';
        const showDot = settings.crosshairDot || settings.crosshairStyle === 'dot';
        const dotR = Math.max(1.2, thick * 0.62);
        return (
          <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
            <svg viewBox="0 0 120 120" className="w-[120px] h-[120px] overflow-visible">
              {showArms && settings.crosshairOutline && (
                <>
                  {showTop && <line x1={60} y1={60 - gap} x2={60} y2={60 - gap - arm} stroke="rgba(0,0,0,0.9)" strokeWidth={thick + 2.1} strokeLinecap="square" />}
                  <line x1={60} y1={60 + gap} x2={60} y2={60 + gap + arm} stroke="rgba(0,0,0,0.9)" strokeWidth={thick + 2.1} strokeLinecap="square" />
                  <line x1={60 - gap} y1={60} x2={60 - gap - arm} y2={60} stroke="rgba(0,0,0,0.9)" strokeWidth={thick + 2.1} strokeLinecap="square" />
                  <line x1={60 + gap} y1={60} x2={60 + gap + arm} y2={60} stroke="rgba(0,0,0,0.9)" strokeWidth={thick + 2.1} strokeLinecap="square" />
                </>
              )}
              {showArms && (
                <>
                  {showTop && <line x1={60} y1={60 - gap} x2={60} y2={60 - gap - arm} stroke={crosshairColor} strokeWidth={thick} strokeLinecap="square" />}
                  <line x1={60} y1={60 + gap} x2={60} y2={60 + gap + arm} stroke={crosshairColor} strokeWidth={thick} strokeLinecap="square" />
                  <line x1={60 - gap} y1={60} x2={60 - gap - arm} y2={60} stroke={crosshairColor} strokeWidth={thick} strokeLinecap="square" />
                  <line x1={60 + gap} y1={60} x2={60 + gap + arm} y2={60} stroke={crosshairColor} strokeWidth={thick} strokeLinecap="square" />
                </>
              )}
              {showDot && (
                <>
                  {settings.crosshairOutline && <circle cx="60" cy="60" r={dotR + 1} fill="rgba(0,0,0,0.9)" />}
                  <circle cx="60" cy="60" r={dotR} fill={crosshairColor} />
                </>
              )}
            </svg>

            {/* Hitmarker */}
            {hud.hitMarkerTimer > 0 && (
              <svg
                viewBox="0 0 32 32"
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${hud.hitMarkerKill ? 'w-9 h-9' : 'w-7 h-7'}`}
              >
                <line x1="4" y1="4" x2="11" y2="11" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
                <line x1="28" y1="4" x2="21" y2="11" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
                <line x1="4" y1="28" x2="11" y2="21" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
                <line x1="28" y1="28" x2="21" y2="21" stroke="rgba(0,0,0,0.85)" strokeWidth={hud.hitMarkerKill ? '4.4' : '3.6'} strokeLinecap="round" />
                <line x1="4" y1="4" x2="11" y2="11" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
                <line x1="28" y1="4" x2="21" y2="11" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
                <line x1="4" y1="28" x2="11" y2="21" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
                <line x1="28" y1="28" x2="21" y2="21" stroke={hud.hitMarkerKill ? (hud.hitMarkerHeadshot ? '#fbbf24' : '#ff4d4f') : hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'} strokeWidth={hud.hitMarkerKill ? '2.8' : '2.2'} strokeLinecap="round" />
              </svg>
            )}
          </div>
        );
      })()}

      {/* FPV Drone Mode HUD Overlay */}
      {hud.droneModeActive && (
        <div className="fixed inset-0 pointer-events-none flex flex-col items-center justify-between py-20 px-8">
          <div className="w-full h-full fixed inset-0 pointer-events-none" style={{ border: '18px solid rgba(8,15,24,0.38)' }} />
          <div className="px-4 py-1.5 font-mono-num text-xs font-bold tracking-widest uppercase text-sky-200" style={{ backgroundColor: 'rgba(12, 74, 110, 0.85)', border: '1px solid #38bdf8' }}>
            FPV ДРОН АКТИВЕН · ПЕРСОНАЖ НЕУЯЗВИМ
          </div>

          {/* Center FPV Reticle */}
          <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
            <svg viewBox="0 0 140 80" className="w-36 h-20 opacity-85">
              <line x1="10" y1="40" x2="52" y2="40" stroke="#38bdf8" strokeWidth="1.5" />
              <line x1="88" y1="40" x2="130" y2="40" stroke="#38bdf8" strokeWidth="1.5" />
              <line x1="70" y1="22" x2="70" y2="58" stroke="#38bdf8" strokeWidth="1.5" />
              <circle cx="70" cy="40" r="14" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
            </svg>
            <span
              className="font-mono-num text-[11px] font-bold text-amber-300 mt-1 px-2.5 py-0.5"
              style={{ backgroundColor: 'rgba(10, 15, 22, 0.78)' }}
            >
              СТОЛКНОВЕНИЕ = ВЗРЫВ · ЛКМ / E ПОДРЫВ
            </span>
          </div>

          <div className="flex items-center gap-6 pointer-events-auto">
            <div className="px-4 py-2 font-mono-num text-xs text-slate-100" style={{ backgroundColor: 'rgba(13,18,26,0.84)' }}>
              ВЫСОТА {hud.droneAltitude.toFixed(1)} м · СКОРОСТЬ {hud.droneSpeed} км/ч
            </div>
            <button
              type="button"
              onClick={onExitDroneMode}
              className="px-4 py-2 font-display text-sm font-bold uppercase tracking-wider text-white cursor-pointer"
              style={{ backgroundColor: '#ef4444' }}
            >
              Вернуться в тело [X]
            </button>
          </div>
        </div>
      )}

      {/* Top Row: Radar (Left) | Match Score (Center) | Secret Code 170520 + Utility (Right) */}
      <div className="fixed top-3 left-3 right-3 flex items-start justify-between gap-4">
        {/* Top-Left: Polygonal Real Map Radar / Minimap */}
        <div
          className="relative shrink-0 overflow-hidden"
          style={{
            width: RADAR_SIZE,
            height: RADAR_SIZE,
            backgroundColor: 'rgba(14, 19, 27, 0.86)',
            border: '1px solid rgba(255,255,255,0.16)',
          }}
        >
          <svg width={RADAR_SIZE} height={RADAR_SIZE} viewBox={`0 0 ${RADAR_SIZE} ${RADAR_SIZE}`}>
            {/* Map polygon boundary */}
            <polygon
              points={activeMap.radarOutline
                .map((p) => {
                  const rp = worldToRadar(p.x, p.z);
                  return `${rp.x},${rp.y}`;
                })
                .join(' ')}
              fill="rgba(30, 41, 59, 0.55)"
              stroke={activeMap.accent}
              strokeOpacity="0.6"
              strokeWidth="1.4"
            />
            {/* Continuous sloped ramps */}
            {activeMap.ramps.map((r) => {
              const c = worldToRadar(r.x, r.z);
              const rw = Math.max(2.5, (r.w / WORLD_SPAN) * RADAR_SIZE);
              const rd = Math.max(2.5, (r.d / WORLD_SPAN) * RADAR_SIZE);
              const deg = -(r.rotY * 180) / Math.PI;
              return (
                <rect
                  key={r.id}
                  x={c.x - rw / 2}
                  y={c.y - rd / 2}
                  width={rw}
                  height={rd}
                  fill="rgba(148, 163, 184, 0.35)"
                  stroke="rgba(226, 232, 240, 0.35)"
                  strokeWidth="0.6"
                  transform={`rotate(${deg} ${c.x} ${c.y})`}
                />
              );
            })}
            {/* Walls & angled cover */}
            {activeMap.boxes
              .filter((b) => b.kind !== 'floor' && b.kind !== 'site_marker' && b.kind !== 'arch_top')
              .map((b) => {
                const c = worldToRadar(b.x, b.z);
                const bw = Math.max(2, (b.w / WORLD_SPAN) * RADAR_SIZE);
                const bd = Math.max(2, (b.d / WORLD_SPAN) * RADAR_SIZE);
                const deg = b.rotY ? -(b.rotY * 180) / Math.PI : 0;
                return (
                  <rect
                    key={b.id}
                    x={c.x - bw / 2}
                    y={c.y - bd / 2}
                    width={bw}
                    height={bd}
                    fill={b.kind === 'crate' ? '#6c5a44' : '#334155'}
                    transform={deg ? `rotate(${deg} ${c.x} ${c.y})` : undefined}
                  />
                );
              })}
            {activeMap.siteLabels.map((s) => {
              const p = worldToRadar(s.x, s.z);
              return (
                <text key={s.label} x={p.x} y={p.y + 4} fill={activeMap.accent} fontSize="11" fontWeight="bold" textAnchor="middle">
                  {s.label}
                </text>
              );
            })}

            {hud.players.map((pl) => {
              if (!pl.alive) return null;
              const isAlly = pl.team === hud.team;
              if (!isAlly && !cheat.whEnabled) return null;
              const pt = worldToRadar(pl.x, pl.z);
              return (
                <circle
                  key={pl.id}
                  cx={pt.x}
                  cy={pt.y}
                  r={pl.isLocal ? 4.2 : 3.2}
                  fill={pl.isLocal ? '#facc15' : isAlly ? '#38bdf8' : '#ef4444'}
                />
              );
            })}
          </svg>
          <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-mono-num text-slate-300">
            <span className="truncate max-w-[84px]">{hud.gameMode === '1v1' ? `1v1 · ${hud.roomId}` : activeMap.name}</span>
            <span>{hud.gameMode === '1v1' ? `${hud.onlineCount}/2` : hud.multiplayerConnected ? `ONLINE ${hud.onlineCount}` : modeMeta.short}</span>
          </div>
          {settings.showFps && (
            <div
              className="absolute top-1 right-1.5 px-1.5 py-0.5 text-[9px] font-mono-num font-bold"
              style={{
                backgroundColor: 'rgba(8, 12, 18, 0.72)',
                color: hud.fps >= 50 ? '#4ade80' : hud.fps >= 30 ? '#fbbf24' : '#f87171',
              }}
            >
              {hud.fps} FPS
            </div>
          )}
        </div>

        {/* Top-Center: CS2 Scoreboard & Round Clock */}
        <div
          className="flex items-center gap-3 px-4 py-1.5"
          style={{
            backgroundColor: 'rgba(13, 18, 25, 0.88)',
            borderBottom: '2px solid rgba(255,255,255,0.14)',
          }}
        >
          <div className="flex items-center gap-2">
            <span className="font-display text-xs font-bold tracking-wider text-sky-400">CT</span>
            <span className="font-display text-3xl font-bold text-white leading-none">{hud.scoreCT}</span>
          </div>
          <div className="flex flex-col items-center px-3 border-x border-white/15">
            <span
              className={`font-mono-num text-base font-bold leading-none ${
                hud.freezeTimeLeft > 0 ? 'text-sky-300' : 'text-amber-300'
              }`}
            >
              {hud.freezeTimeLeft > 0
                ? `0:${String(Math.ceil(hud.freezeTimeLeft)).padStart(2, '0')}`
                : `${mins}:${secs}`}
            </span>
            <span className="text-[10px] font-mono-num text-slate-400 mt-0.5">
              {hud.freezeTimeLeft > 0
                ? `ЗАКУПКА · R${hud.roundNumber}`
                : hud.gameMode === 'gungame'
                  ? `GG ${(hud.gunGameStep ?? 0) + 1}/${hud.gunGameTotal ?? 12}`
                  : `${modeMeta.short} · R${hud.roundNumber}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-display text-3xl font-bold text-white leading-none">{hud.scoreT}</span>
            <span className="font-display text-xs font-bold tracking-wider text-amber-400">T</span>
          </div>
        </div>

        {/* Crisp top-center buy/freeze phase indicator (never blocks center crosshair) */}
        {hud.freezeTimeLeft > 0 && hud.phase === 'playing' && (
          <div
            className="fixed left-1/2 -translate-x-1/2 top-16 pointer-events-none flex items-center gap-3 px-4 py-1.5"
            style={{
              backgroundColor: 'rgba(13, 18, 25, 0.9)',
              borderBottom: '2px solid #38bdf8',
            }}
          >
            <span className="font-display text-xs font-bold uppercase tracking-widest text-sky-300">
              ЗАКУПКА {Math.ceil(hud.freezeTimeLeft)}с
            </span>
            <span className="text-[11px] font-mono-num text-slate-300">
              [F] Магазин · ${hud.money.toLocaleString('ru-RU')}
            </span>
          </div>
        )}

        {/* Top-Right: Subtle Secret Code Input (170520) + Utility Icons + Kill Feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {cheat.unlocked ? (
              <button
                type="button"
                onClick={onToggleCheatMenu}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-display font-bold uppercase tracking-wider text-amber-300 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'rgba(20, 26, 36, 0.9)',
                  border: '1px solid rgba(245, 158, 11, 0.55)',
                }}
              >
                <Lock className="w-3.5 h-3.5" />
                Меню 170520
              </button>
            ) : (
              <form onSubmit={handleCodeSubmit} className="flex items-center">
                <input
                  type="text"
                  value={codeValue}
                  onChange={(e) => setCodeValue(e.target.value)}
                  placeholder="Код..."
                  aria-label="Ввести код"
                  maxLength={10}
                  className="w-24 px-2.5 py-1.5 text-xs font-mono-num text-slate-100 placeholder-slate-400 focus:outline-none"
                  style={{
                    backgroundColor: 'rgba(13, 18, 25, 0.86)',
                    border: codeError ? '1px solid #ef4444' : '1px solid rgba(255,255,255,0.16)',
                  }}
                />
                <button
                  type="submit"
                  aria-label="Активировать код"
                  className="px-2.5 py-1.5 text-xs font-display font-bold uppercase text-amber-300 hover:bg-white/10 cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(13, 18, 25, 0.9)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderLeft: 'none',
                  }}
                >
                  OK
                </button>
              </form>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onCopyInvite(); }}
              aria-label="Скопировать ссылку 1v1"
              title="Скопировать ссылку для дуэли 1 на 1"
              className="flex items-center gap-1 px-2.5 py-2 text-[11px] font-mono-num font-bold hover:text-white cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: inviteCopied ? 'rgba(22, 163, 74, 0.88)' : 'rgba(13, 18, 25, 0.85)',
                border: inviteCopied ? '1px solid #4ade80' : '1px solid rgba(56, 189, 248, 0.4)',
                color: inviteCopied ? '#f0fdf4' : '#7dd3fc',
              }}
            >
              {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{inviteCopied ? 'OK!' : '1v1'}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onOpenSettings(); }}
              aria-label="Настройки"
              title="Настройки"
              className="p-2 text-slate-200 hover:text-amber-300 cursor-pointer"
              style={{ backgroundColor: 'rgba(13,18,25,0.85)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleMute(); }}
              aria-label={hud.muted ? 'Включить звук' : 'Выключить звук'}
              className="p-2 text-slate-200 hover:text-white cursor-pointer"
              style={{ backgroundColor: 'rgba(13,18,25,0.85)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onPause(); }}
              aria-label="Пауза"
              className="p-2 text-slate-200 hover:text-white cursor-pointer"
              style={{ backgroundColor: 'rgba(13,18,25,0.85)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Kill Feed */}
          <div className="flex flex-col items-end gap-1 mt-1">
            {hud.killFeed.map((kf) => (
              <div
                key={kf.id}
                className="flex items-center gap-2 px-2.5 py-1 text-xs font-mono-num"
                style={{
                  backgroundColor: 'rgba(13, 18, 25, 0.8)',
                  borderRight: `2px solid ${kf.killerTeam === 'CT' ? '#38bdf8' : '#f59e0b'}`,
                }}
              >
                <span className={kf.killerTeam === 'CT' ? 'text-sky-300 font-bold' : 'text-amber-300 font-bold'}>
                  {kf.killer}
                </span>
                <span className="text-[10px] text-slate-400">
                  [{kf.weapon}{kf.headshot ? ' HS' : ''}]
                </span>
                <span className={kf.victimTeam === 'CT' ? 'text-sky-300' : 'text-amber-300'}>
                  {kf.victim}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Round / Event Banner */}
      {hud.roundBanner && !(hud.freezeTimeLeft > 0 && hud.roundBanner.includes('ЗАКУПКА')) && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 px-5 py-1.5 font-display text-lg font-bold tracking-widest uppercase text-amber-300 hud-text-shadow" style={{ backgroundColor: 'rgba(13,18,25,0.82)' }}>
          {hud.roundBanner}
        </div>
      )}

      {/* C4 Bomb Status & Plant/Defuse Progress (5v5 Bomb mode) */}
      {hud.bombState && (hud.bombState.status === 'planted' || hud.bombState.plantProgress > 0.01 || hud.bombState.defuseProgress > 0.01) && (
        <div className="fixed top-36 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
          {hud.bombState.status === 'planted' && (
            <div
              className="flex items-center gap-2 px-4 py-1 font-mono-num text-sm font-bold text-red-300"
              style={{ backgroundColor: 'rgba(69, 10, 10, 0.88)', border: '1px solid #ef4444' }}
            >
              <Bomb className="w-4 h-4 text-red-400 animate-pulse" />
              <span>C4 · {hud.bombState.site ?? 'A'} · {Math.ceil(hud.bombState.timer)}с</span>
            </div>
          )}
          {(hud.bombState.plantProgress > 0.01 || hud.bombState.defuseProgress > 0.01) && (
            <div className="w-56 flex flex-col items-center gap-1 px-3 py-1.5" style={{ backgroundColor: 'rgba(13, 18, 25, 0.9)', border: '1px solid rgba(255,255,255,0.2)' }}>
              <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                {hud.bombState.defuseProgress > 0.01 ? 'Обезвреживание C4...' : 'Установка C4...'}
              </span>
              <div className="w-full h-1.5 bg-white/15 overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.round(Math.max(hud.bombState.plantProgress, hud.bombState.defuseProgress) * 100)}%`,
                    backgroundColor: hud.bombState.defuseProgress > 0.01 ? '#38bdf8' : '#f59e0b',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dropped Weapon Pickup Prompt */}
      {hud.nearbyWeaponPickup && !hud.droneModeActive && (
        <div
          className="fixed bottom-28 left-1/2 -translate-x-1/2 px-4 py-1.5 font-display text-sm font-bold tracking-wider uppercase text-amber-200 pointer-events-none"
          style={{ backgroundColor: 'rgba(13, 18, 25, 0.9)', border: '1px solid rgba(245, 158, 11, 0.55)' }}
        >
          [E] Подобрать {hud.nearbyWeaponPickup.name}
        </div>
      )}

      {/* Compact Tactical Chat Feed + Bot Callouts (above bottom-left HP bar) */}
      <div className="fixed bottom-24 left-4 w-72 max-w-[44vw] flex flex-col gap-1 z-20">
        <div className="flex flex-col gap-1 pointer-events-none">
          {hud.chatMessages.slice(-6).map((m) => (
            <div
              key={m.id}
              className="px-2.5 py-1 text-[11px] leading-snug break-words"
              style={{
                backgroundColor: 'rgba(10, 14, 21, 0.72)',
                borderLeft: `2px solid ${m.sender === 'СИСТЕМА' ? '#94a3b8' : m.team === 'CT' ? '#38bdf8' : '#f59e0b'}`,
              }}
            >
              <span className={`font-bold mr-1.5 ${m.sender === 'СИСТЕМА' ? 'text-slate-300' : m.team === 'CT' ? 'text-sky-300' : 'text-amber-300'}`}>
                {m.isBot ? `[БОТ] ${m.sender}` : m.sender}:
              </span>
              <span className="text-slate-100">{m.text}</span>
            </div>
          ))}
        </div>
        {hud.chatOpen ? (
          <form
            className="flex items-center pointer-events-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (chatText.trim()) {
                onSendChat(chatText);
              }
              setChatText('');
              onSetChatOpen(false);
            }}
          >
            <input
              ref={chatInputRef}
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setChatText('');
                  onSetChatOpen(false);
                }
              }}
              maxLength={140}
              placeholder="Сообщение команде..."
              aria-label="Чат"
              className="flex-1 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none"
              style={{ backgroundColor: 'rgba(10, 14, 21, 0.94)', border: '1px solid rgba(245, 158, 11, 0.6)' }}
            />
            <button
              type="submit"
              aria-label="Отправить"
              className="px-2.5 py-1.5 text-amber-300 hover:bg-white/10 cursor-pointer"
              style={{ backgroundColor: 'rgba(10, 14, 21, 0.94)', border: '1px solid rgba(245, 158, 11, 0.6)', borderLeft: 'none' }}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onSetChatOpen(true); }}
            className="self-start px-2 py-0.5 text-[10px] font-mono-num text-slate-300/80 hover:text-amber-300 pointer-events-auto cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 14, 21, 0.52)' }}
          >
            [Enter] Чат · [G] Бросить оружие
          </button>
        )}
      </div>

      {/* Bottom Row: HP/Armor/Rank (Left) | Quick Hint (Center) | Weapon/Ammo/Slots (Right) */}
      <div className="fixed bottom-4 left-4 right-4 flex items-end justify-between gap-4">
        {/* Bottom-Left: Vitality & Rank */}
        <div
          className="flex items-center gap-4 px-5 py-3"
          style={{
            backgroundColor: 'rgba(13, 18, 25, 0.86)',
            borderBottom: `3px solid ${hud.bodyInvulnerable ? '#38bdf8' : hud.hp > 35 ? '#e8a331' : '#ef4444'}`,
          }}
        >
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-widest text-slate-400">
              {hud.bodyInvulnerable ? 'НЕУЯЗВИМ' : 'ЗДОРОВЬЕ'}
            </span>
            <span className="font-display text-4xl font-bold leading-none text-white tabular-nums">
              {hud.hp}
            </span>
          </div>
          <div className="h-9 w-[1px] bg-white/15" />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 flex items-center gap-1">
              <Shield className="w-3 h-3 text-sky-400" /> БРОНЯ
            </span>
            <span className="font-display text-3xl font-bold leading-none text-slate-200 tabular-nums">
              {hud.armor}
            </span>
          </div>
          <div className="h-9 w-[1px] bg-white/15" />
          <div className="flex items-center gap-2">
            <RankBadge rank={rank} size="sm" />
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-slate-200 leading-tight">{rank.shortName}</span>
              <span className="font-mono-num text-[10px] text-amber-400">
                {hud.economyEnabled ? `$${hud.money.toLocaleString('ru-RU')}` : progress.elo}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom-Center: Weapon Slot Strip (1-7, Q) & Quick Actions */}
        {!hud.droneModeActive && (
          <div className="hidden md:flex flex-col items-center gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-1">
            {slotItems.map((slot) => {
              const active = hud.weaponId === slot.weaponId;
              const isDrone = slot.weaponId === 'drone_remote';
              const isGrenade = WEAPONS[slot.weaponId]?.category === 'grenades';
              const gCount = isGrenade ? (hud.inventory.grenadeCounts?.[slot.weaponId as GrenadeType] ?? 0) : 0;
              return (
                <button
                  key={slot.key}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (isDrone) onEquipDroneRemote();
                    else onSelectWeapon(slot.weaponId);
                  }}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-mono-num font-bold cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active
                      ? isDrone
                        ? 'rgba(38, 26, 8, 0.94)'
                        : 'rgba(232, 163, 49, 0.92)'
                      : 'rgba(13, 18, 25, 0.84)',
                    color: active ? (isDrone ? '#fde047' : '#0e1217') : isGrenade && gCount === 0 ? '#64748b' : '#cbd5e1',
                    border: active
                      ? '1px solid #fbbf24'
                      : '1px solid rgba(255,255,255,0.12)',
                  }}
                >
                  <span className="opacity-75">{slot.key}</span>
                  <span className="font-display text-xs tracking-wide uppercase">
                    {slot.label}
                    {isGrenade && gCount > 0 ? `×${gCount}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onOpenShop(); }}
              className="px-3.5 py-1.5 text-xs font-display font-bold tracking-wider uppercase text-slate-100 hover:text-amber-300 cursor-pointer"
              style={{ backgroundColor: 'rgba(13,18,25,0.84)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              [F] Магазин
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onEquipDroneRemote(); }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
              style={{
                backgroundColor: hud.droneRemoteActive ? 'rgba(34, 24, 9, 0.94)' : 'rgba(13,18,25,0.88)',
                border: hud.droneRemoteActive ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.16)',
                color: hud.droneRemoteActive ? '#fde047' : '#f1f5f9',
              }}
            >
              <Radio className="w-3.5 h-3.5" /> [Q] Пульт дрона
            </button>
          </div>
        </div>
        )}

        {/* Bottom-Right: Weapon & Ammo */}
        <div
          className="flex flex-col items-end px-5 py-3 min-w-[190px]"
          style={{
            backgroundColor: 'rgba(13, 18, 25, 0.86)',
            borderBottom: '3px solid #f59e0b',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-display font-bold tracking-wider uppercase text-amber-400">
            <span>
              {hud.weaponId === 'knife' ? KNIFE_MODELS[hud.knifeModel].name : currentWeapon.name}
            </span>
          </div>
          {currentWeapon.category === 'knife' || currentWeapon.category === 'grenades' || currentWeapon.category === 'drone' ? (
            <div className="font-mono-num text-sm text-slate-200 mt-1">
              {hud.weaponId === 'drone_remote'
                ? hud.lockedTargetName
                  ? 'ЦЕЛЬ ЗАХВАЧЕНА'
                  : 'НАВЕДИ НА ВРАГА'
                : hud.weaponId === 'knife'
                  ? 'Осмотр [Y]'
                  : 'ЛКМ Бросок'}
            </div>
          ) : (
            <div className="flex items-baseline gap-2 leading-none mt-0.5">
              <span className="font-display text-4xl font-bold text-white tabular-nums">
                {hud.reloading ? '...' : hud.ammo}
              </span>
              <span className="font-mono-num text-base text-slate-400">/ {hud.reserveAmmo}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
