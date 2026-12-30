import { useCallback, useEffect, useState } from 'react';
import { Check, Link2, Play, Plus, RefreshCw, Users, X } from 'lucide-react';
import { GAME_MODE_META, MAP_LIST, MapDefinition } from '../game/maps';
import { GameMode, MapId, RoomSummary } from '../game/types';

interface LobbyModalProps {
  currentRoomId: string;
  currentMapId: MapId;
  currentMode: GameMode;
  onJoinRoom: (opts: { roomId: string; roomName: string; mode: GameMode; mapId: MapId; maxPlayers: number }) => void;
  onClose: () => void;
}

const MODE_LIST: GameMode[] = ['bomb', 'dm', '1v1', 'gungame', 'sniper', 'knife'];

function MapShapePreview({ map, active }: { map: MapDefinition; active: boolean }) {
  const span = 84;
  const pts = map.radarOutline
    .map((p) => `${((p.x + span / 2) / span) * 64},${((p.z + span / 2) / span) * 64}`)
    .join(' ');
  return (
    <svg width="56" height="56" viewBox="0 0 64 64" className="shrink-0">
      <polygon
        points={pts}
        fill={active ? `${map.accent}33` : 'rgba(255,255,255,0.06)'}
        stroke={active ? map.accent : 'rgba(255,255,255,0.28)'}
        strokeWidth="2"
      />
      {map.ramps.slice(0, 6).map((r, i) => {
        const cx = ((r.x + span / 2) / span) * 64;
        const cy = ((r.z + span / 2) / span) * 64;
        return <circle key={i} cx={cx} cy={cy} r="2" fill={active ? '#ffffff' : '#94a3b8'} opacity="0.8" />;
      })}
    </svg>
  );
}

export function LobbyModal({ currentRoomId, currentMapId, currentMode, onJoinRoom, onClose }: LobbyModalProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'browse' | 'create'>('browse');
  const [roomName, setRoomName] = useState('Арена с друзьями');
  const [selectedMap, setSelectedMap] = useState<MapId>(currentMapId);
  const [selectedMode, setSelectedMode] = useState<GameMode>(currentMode);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms?: RoomSummary[] };
        setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      }
    } catch {
      // Ignore offline error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRooms();
    const id = window.setInterval(() => void fetchRooms(), 5000);
    return () => window.clearInterval(id);
  }, [fetchRooms]);

  const copyRoomLink = (room: RoomSummary) => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(room.id)}&mode=${encodeURIComponent(room.mode)}&map=${encodeURIComponent(room.mapId)}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedId(room.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCreate = () => {
    const id = `${selectedMap}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    onJoinRoom({
      roomId: id,
      roomName: roomName.trim() || `${selectedMap.toUpperCase()} ${GAME_MODE_META[selectedMode].short}`,
      mode: selectedMode,
      mapId: selectedMap,
      maxPlayers: selectedMode === '1v1' ? 2 : maxPlayers,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 18, 0.86)' }}
      role="dialog"
      aria-label="Серверы и мультиплеер"
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
        style={{ backgroundColor: '#131922', border: '1px solid rgba(255,255,255,0.14)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-white">Серверы и режимы</h2>
            <p className="text-xs text-slate-400">Создавай комнаты на разных картах или заходи по ссылке</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть лобби"
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between px-6 pt-3 border-b border-white/10">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('browse')}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-display font-bold uppercase tracking-wider cursor-pointer"
              style={{
                color: tab === 'browse' ? '#fbbf24' : '#94a3b8',
                borderBottom: tab === 'browse' ? '2px solid #f59e0b' : '2px solid transparent',
              }}
            >
              <Users className="w-4 h-4" />
              Активные комнаты ({rooms.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('create')}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-display font-bold uppercase tracking-wider cursor-pointer"
              style={{
                color: tab === 'create' ? '#38bdf8' : '#94a3b8',
                borderBottom: tab === 'create' ? '2px solid #38bdf8' : '2px solid transparent',
              }}
            >
              <Plus className="w-4 h-4" />
              Создать комнату
            </button>
          </div>
          {tab === 'browse' && (
            <button
              type="button"
              onClick={() => void fetchRooms()}
              className="flex items-center gap-1.5 px-3 py-1.5 mb-2 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Обновить
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'browse' ? (
            <div className="flex flex-col gap-2.5">
              {rooms.length === 0 ? (
                <div className="py-12 text-center flex flex-col items-center gap-3">
                  <div className="text-sm text-slate-400">Пока нет активных серверов. Создай свою комнату и пригласи друзей!</div>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="px-5 py-2 font-display text-sm font-bold uppercase tracking-wider text-[#0e1217] cursor-pointer"
                    style={{ backgroundColor: '#e8a331' }}
                  >
                    Создать сервер
                  </button>
                </div>
              ) : (
                rooms.map((r) => {
                  const meta = GAME_MODE_META[r.mode] ?? GAME_MODE_META.dm;
                  const mapDef = MAP_LIST.find((m) => m.id === r.mapId) ?? MAP_LIST[0];
                  const isCurrent = r.id === currentRoomId;
                  return (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      style={{
                        backgroundColor: isCurrent ? 'rgba(232, 163, 49, 0.08)' : 'rgba(255,255,255,0.04)',
                        border: isCurrent ? '1px solid rgba(232, 163, 49, 0.45)' : '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <MapShapePreview map={mapDef} active={isCurrent} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-lg font-bold text-white truncate">{r.name || r.id}</span>
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-display font-bold uppercase"
                              style={{ backgroundColor: `${meta.color}28`, color: meta.color }}
                            >
                              {meta.short}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400">
                            {mapDef.name} · {mapDef.shapeLabel}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num text-xs text-slate-200 px-2.5 py-1" style={{ backgroundColor: 'rgba(0,0,0,0.35)' }}>
                          {r.players} / {r.maxPlayers}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyRoomLink(r)}
                          className="p-2 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                          title="Скопировать ссылку"
                        >
                          {copiedId === r.id ? <Check className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onJoinRoom({ roomId: r.id, roomName: r.name, mode: r.mode, mapId: r.mapId, maxPlayers: r.maxPlayers });
                            onClose();
                          }}
                          className="flex items-center gap-1.5 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-[#0e1217] cursor-pointer"
                          style={{ backgroundColor: '#e8a331' }}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Войти
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {/* Room name & max players */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label className="text-xs font-display font-bold uppercase tracking-wider text-slate-300">Название комнаты</label>
                  <input
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    maxLength={28}
                    className="px-3 py-2 text-sm text-white focus:outline-none"
                    style={{ backgroundColor: '#0c1118', border: '1px solid rgba(255,255,255,0.16)' }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-display font-bold uppercase tracking-wider text-slate-300">
                    Игроков: {selectedMode === '1v1' ? 2 : maxPlayers}
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={12}
                    step={2}
                    disabled={selectedMode === '1v1'}
                    value={selectedMode === '1v1' ? 2 : maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="mt-2 accent-sky-400 cursor-pointer"
                  />
                </div>
              </div>

              {/* Game Mode Selector */}
              <div className="flex flex-col gap-2">
                <div className="text-xs font-display font-bold uppercase tracking-wider text-slate-300">Режим игры</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {MODE_LIST.map((m) => {
                    const meta = GAME_MODE_META[m];
                    const active = selectedMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSelectedMode(m)}
                        className="p-2.5 text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? `${meta.color}22` : 'rgba(255,255,255,0.04)',
                          border: active ? `1px solid ${meta.color}` : '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <div className="font-display text-sm font-bold uppercase" style={{ color: active ? meta.color : '#f8fafc' }}>
                          {meta.short}
                        </div>
                        <div className="text-[11px] text-slate-300 leading-tight mt-0.5">{meta.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sculpted Map Picker */}
              <div className="flex flex-col gap-2">
                <div className="text-xs font-display font-bold uppercase tracking-wider text-slate-300">Карта (форма и рельеф)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {MAP_LIST.map((m) => {
                    const active = selectedMap === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMap(m.id)}
                        className="flex items-center gap-3 p-3 text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? `${m.accent}1f` : 'rgba(255,255,255,0.04)',
                          border: active ? `1px solid ${m.accent}` : '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <MapShapePreview map={m} active={active} />
                        <div className="min-w-0">
                          <div className="font-display text-base font-bold uppercase text-white">{m.name}</div>
                          <div className="text-[11px] font-medium" style={{ color: m.accent }}>{m.shapeLabel}</div>
                          <div className="text-[11px] text-slate-400 truncate">{m.subtitle}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleCreate}
                  className="flex items-center gap-2 px-7 py-3 font-display text-base font-bold uppercase tracking-wider text-[#0e1217] cursor-pointer"
                  style={{ backgroundColor: '#38bdf8' }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  Запустить комнату
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
