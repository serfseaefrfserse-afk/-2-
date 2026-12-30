import { Check, Link2, PackageOpen, Play, Server, Settings, Swords, Users } from 'lucide-react';
import { GAME_MODE_META, MAP_LIST } from '../game/maps';
import { GameMode, MapId, PlayerProgress, Team } from '../game/types';
import { getRankForElo, KNIFE_MODELS } from '../game/weapons';
import { RankBadge } from './RankBadge';

interface TitleScreenProps {
  progress: PlayerProgress;
  selectedTeam: Team;
  selectedMap: MapId;
  selectedMode: GameMode;
  onlineCount: number;
  roomCode: string;
  invited1v1: boolean;
  inviteCopied: boolean;
  onSelectTeam: (t: Team) => void;
  onSelectMap: (m: MapId) => void;
  onSelectMode: (m: GameMode) => void;
  onChangeName: (name: string) => void;
  onChangeRoomCode: (code: string) => void;
  onCopyInvite: () => void;
  onStart1v1: () => void;
  onStart: () => void;
  onOpenCases: () => void;
  onOpenLobby: () => void;
  onOpenSettings: () => void;
}

export function TitleScreen({
  progress,
  selectedTeam,
  selectedMap,
  selectedMode,
  onlineCount,
  roomCode,
  invited1v1,
  inviteCopied,
  onSelectTeam,
  onSelectMap,
  onSelectMode,
  onChangeName,
  onChangeRoomCode,
  onCopyInvite,
  onStart1v1,
  onStart,
  onOpenCases,
  onOpenLobby,
  onOpenSettings,
}: TitleScreenProps) {
  const { rank, nextRank, progress: rankPct } = getRankForElo(progress.elo);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Top gradient scrim for crisp readability */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(11,15,21,0.88) 0%, rgba(11,15,21,0.56) 44%, rgba(11,15,21,0.18) 100%)',
        }}
      />

      {/* Top row: minimal rank card */}
      <div className="relative flex items-center justify-between px-8 pt-6">
        <div
          className="flex items-center gap-3 px-4 py-2.5 pointer-events-auto"
          style={{
            backgroundColor: 'rgba(16, 21, 29, 0.86)',
            borderBottom: `2px solid ${rank.color}`,
          }}
        >
          <RankBadge rank={rank} size="md" />
          <div className="flex flex-col">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="text"
                value={progress.username}
                onChange={(e) => onChangeName(e.target.value)}
                aria-label="Никнейм игрока"
                maxLength={18}
                className="bg-transparent font-display text-base font-bold tracking-wide text-white focus:outline-none border-b border-white/15 focus:border-amber-400 w-36"
              />
              <span className="font-mono-num text-amber-400">{progress.elo} ELO</span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-28 h-1 bg-white/15 overflow-hidden">
                <div className="h-full" style={{ width: `${Math.round(rankPct * 100)}%`, backgroundColor: rank.color }} />
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                {rank.name}{nextRank ? ` → ${nextRank.shortName}` : ''}
              </span>
            </div>
          </div>
        </div>

        <div
          className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-200 font-mono-num"
          style={{ backgroundColor: 'rgba(16, 21, 29, 0.78)' }}
        >
          <Users className="w-3.5 h-3.5 text-amber-400" />
          <span>Онлайн: {onlineCount}</span>
          <span className="text-slate-500">·</span>
          <span>Нож: {KNIFE_MODELS[progress.equippedKnife].name}</span>
        </div>
      </div>

      {/* Main asymmetric left-aligned hero lockup */}
      <div className="relative px-10 md:px-14 max-w-3xl pointer-events-auto">
        <svg
          viewBox="0 0 460 118"
          className="w-[340px] md:w-[440px] h-auto mb-3 drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]"
          aria-label="CS2 Tactical Arena"
        >
          <defs>
            <linearGradient id="cs2Gold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
          </defs>
          {/* Tactical emblem frame */}
          <polygon points="0,12 10,2 96,2 96,104 10,104 0,94" fill="url(#cs2Gold)" />
          <text
            x="48"
            y="72"
            textAnchor="middle"
            fontFamily="Barlow Condensed, sans-serif"
            fontSize="66"
            fontWeight="700"
            fill="#0d1117"
          >
            CS
          </text>
          <rect x="96" y="14" width="6" height="80" fill="#f8fafc" />
          <text
            x="118"
            y="64"
            fontFamily="Barlow Condensed, sans-serif"
            fontSize="58"
            fontWeight="700"
            fill="#f8fafc"
            letterSpacing="2"
          >
            TACTICAL
          </text>
          <text
            x="120"
            y="98"
            fontFamily="Barlow Condensed, sans-serif"
            fontSize="30"
            fontWeight="600"
            fill="#f59e0b"
            letterSpacing="7"
          >
            ARENA · MIRAGE
          </text>
        </svg>

        {/* Team, Map & Mode selectors */}
        <div className="flex flex-col gap-2.5 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectTeam('CT')}
              className="px-4 py-1.5 text-sm font-display font-bold tracking-wider transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: selectedTeam === 'CT' ? '#2c5f8a' : 'rgba(18,24,33,0.82)',
                color: selectedTeam === 'CT' ? '#ffffff' : '#94a3b8',
                borderBottom: selectedTeam === 'CT' ? '2px solid #60a5fa' : '2px solid transparent',
              }}
            >
              Спецназ (CT)
            </button>
            <button
              type="button"
              onClick={() => onSelectTeam('T')}
              className="px-4 py-1.5 text-sm font-display font-bold tracking-wider transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: selectedTeam === 'T' ? '#8c5328' : 'rgba(18,24,33,0.82)',
                color: selectedTeam === 'T' ? '#ffffff' : '#94a3b8',
                borderBottom: selectedTeam === 'T' ? '2px solid #f59e0b' : '2px solid transparent',
              }}
            >
              Террористы (T)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {MAP_LIST.map((m) => {
              const active = selectedMap === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMap(m.id)}
                  className="px-3 py-1.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active ? `${m.accent}2b` : 'rgba(16,21,29,0.8)',
                    border: active ? `1px solid ${m.accent}` : '1px solid rgba(255,255,255,0.12)',
                    color: active ? '#ffffff' : '#cbd5e1',
                  }}
                >
                  {m.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['bomb', 'dm', '1v1', 'gungame', 'sniper', 'knife'] as GameMode[]).map((gm) => {
              const meta = GAME_MODE_META[gm];
              const active = selectedMode === gm;
              return (
                <button
                  key={gm}
                  type="button"
                  onClick={() => onSelectMode(gm)}
                  className="px-2.5 py-1 text-[11px] font-display font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active ? `${meta.color}28` : 'rgba(16,21,29,0.72)',
                    border: active ? `1px solid ${meta.color}` : '1px solid rgba(255,255,255,0.1)',
                    color: active ? meta.color : '#94a3b8',
                  }}
                >
                  {meta.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary & Secondary CTAs */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex items-center gap-2 px-7 py-3 text-lg font-display font-bold tracking-widest uppercase text-[#0e1217] transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: '#e8a331' }}
          >
            <Play className="w-5 h-5 fill-current" />
            {invited1v1 ? 'Войти в 1v1' : 'Играть'}
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            className="flex items-center gap-2 px-4 py-3 text-sm font-display font-bold tracking-wider uppercase text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(12, 74, 110, 0.35)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
            }}
          >
            <Server className="w-4 h-4 text-sky-400" />
            Серверы
          </button>

          <button
            type="button"
            onClick={onOpenCases}
            className="flex items-center gap-2 px-4 py-3 text-sm font-display font-bold tracking-wider uppercase text-slate-100 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(18, 24, 33, 0.88)',
              border: '1px solid rgba(255,255,255,0.16)',
            }}
          >
            <PackageOpen className="w-4 h-4 text-amber-400" />
            Кейсы и Ножи
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-2 px-4 py-3 text-sm font-display font-bold tracking-wider uppercase text-slate-100 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(18, 24, 33, 0.88)',
              border: '1px solid rgba(255,255,255,0.16)',
            }}
          >
            <Settings className="w-4 h-4 text-amber-400" />
            Настройки
          </button>
        </div>

        {/* 1v1 Friend Duel Invite Bar */}
        <div
          className="mt-4 p-3 flex flex-col gap-2 max-w-xl"
          style={{
            backgroundColor: invited1v1 ? 'rgba(12, 74, 110, 0.72)' : 'rgba(15, 20, 28, 0.86)',
            border: invited1v1 ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.14)',
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-display font-bold uppercase tracking-wider text-sky-300">
              <Swords className="w-3.5 h-3.5" />
              {invited1v1 ? `Приглашение в дуэль 1 на 1` : 'Дуэль 1 на 1 с другом (без ботов)'}
            </span>
            <span className="font-mono-num text-[10px] text-slate-300">
              2-й игрок авто → за другую команду
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={roomCode}
              onChange={(e) => onChangeRoomCode(e.target.value)}
              placeholder="Код комнаты"
              aria-label="Код комнаты 1 на 1"
              maxLength={20}
              className="w-32 px-2.5 py-1.5 text-xs font-mono-num font-bold text-white focus:outline-none"
              style={{
                backgroundColor: 'rgba(9, 13, 19, 0.85)',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
            />
            <button
              type="button"
              onClick={onCopyInvite}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: inviteCopied ? 'rgba(22, 163, 74, 0.88)' : 'rgba(14, 116, 144, 0.85)',
                color: '#f8fafc',
              }}
            >
              {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              {inviteCopied ? 'Скопировано!' : 'Копировать ссылку 1v1'}
            </button>
            <button
              type="button"
              onClick={onStart1v1}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-display font-bold uppercase tracking-wider text-[#0e1217] cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: '#38bdf8' }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Играть 1v1
            </button>
          </div>
          {typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-') && (
            <div className="text-[11px] text-amber-300/95 leading-snug pt-0.5">
              Эта ссылка из приватного предпросмотра — чтобы друг зашёл без ошибки, сначала нажмите Publish / Share и скопируйте ссылку уже с публичной страницы.
            </div>
          )}
        </div>
      </div>

      {/* Single flat borderless control hint line */}
      <div className="relative px-10 md:px-14 pb-6 flex items-center justify-between text-xs text-slate-300 hud-text-shadow">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>WASD Движение</span>
          <span className="text-slate-500">·</span>
          <span>ЛКМ Огонь</span>
          <span className="text-slate-500">·</span>
          <span>ПКМ Прицел (все)</span>
          <span className="text-slate-500">·</span>
          <span>1–7 Оружие</span>
          <span className="text-slate-500">·</span>
          <span>F Магазин</span>
          <span className="text-slate-500">·</span>
          <span>Q Пульт дрона</span>
          <span className="text-slate-500">·</span>
          <span>Y Осмотр ножа</span>
          <span className="text-slate-500">·</span>
          <span>R Перезарядка</span>
        </div>
      </div>
    </div>
  );
}
