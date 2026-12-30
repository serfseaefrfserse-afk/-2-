import { useCallback, useEffect, useRef, useState } from 'react';
import { BuyMenu } from './components/BuyMenu';
import { CasesModal } from './components/CasesModal';
import { CheatMenu } from './components/CheatMenu';
import { GameHud } from './components/GameHud';
import { LobbyModal } from './components/LobbyModal';
import { RankBadge } from './components/RankBadge';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TacticalEngine } from './game/engine';
import { GameSettings, loadSettings, saveSettings } from './game/settings';
import { CheatSettings, GameMode, HudSnapshot, KnifeModelId, MapId, PlayerProgress, SkinDef, Team, WeaponId } from './game/types';
import { getRankForElo, SKINS } from './game/weapons';

const STORAGE_KEY = 'cs2_tactical_arena_progress_v1';

const DEFAULT_PROGRESS: PlayerProgress = {
  username: 'Operative',
  elo: 480, // Start at Gold Nova I so rank progression feels awesome immediately
  totalKills: 0,
  totalHeadshots: 0,
  totalWins: 0,
  unlockedSkins: ['ak_slate', 'knife_karambit_fade'],
  equippedSkins: { ak47: 'ak_slate', knife: 'knife_karambit_fade' },
  equippedKnife: 'karambit',
  casesOpened: 0,
};

function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      unlockedSkins: Array.isArray(parsed.unlockedSkins) ? parsed.unlockedSkins : DEFAULT_PROGRESS.unlockedSkins,
      equippedSkins: parsed.equippedSkins && typeof parsed.equippedSkins === 'object' ? parsed.equippedSkins : DEFAULT_PROGRESS.equippedSkins,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

const INITIAL_CHEAT: CheatSettings = {
  unlocked: false,
  menuOpen: false,
  whEnabled: false,
  whBoxes: true,
  whBoxStyle: 'corners',
  whHeadDot: true,
  whHealthBar: true,
  whArmorBar: true,
  whNames: true,
  whWeapon: true,
  whSnaplines: false,
  whTeamCheck: true,
  whColor: '#38bdf8',
  aimbotEnabled: false,
  aimbotMode: 'lock',
  aimbotPriority: 'fov',
  aimbotFov: 220,
  aimbotSmooth: 1,
  aimbotBone: 'head',
  aimbotShowFov: true,
  aimbotWallCheck: true,
  aimbotAutoFire: false,
  grenadeWhEnabled: false,
  grenadeWhTrajectory: true,
  grenadeWhTimer: true,
  grenadeWhRadius: true,
  grenadeWhColor: '#f59e0b',
  noRecoil: false,
  rapidFire: false,
  speedBoost: false,
  instantReload: false,
  autoBhop: false,
  lowGravity: false,
  infiniteAmmo: false,
  antiFlash: false,
  thirdPerson: false,
  spinbot: false,
  rainbowCrosshair: false,
  rainbowEsp: false,
  fovValue: 76,
  droneModeActive: false,
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  team: 'CT',
  hp: 100,
  maxHp: 100,
  armor: 100,
  hasHelmet: true,
  hasDefuseKit: true,
  money: 16000,
  ammo: 30,
  reserveAmmo: 90,
  reloading: false,
  scoped: false,
  weaponId: 'ak47',
  knifeModel: 'karambit',
  inventory: {
    primary: 'ak47',
    secondary: 'deagle',
    grenades: ['hegrenade', 'flashbang', 'smokegrenade', 'molotov'],
    grenadeCounts: { hegrenade: 1, flashbang: 1, smokegrenade: 1, molotov: 1 },
  },
  nearbyWeaponPickup: null,
  bombState: null,
  chatMessages: [],
  chatOpen: false,
  lossStreak: 0,
  economyEnabled: false,
  canBuy: true,
  scoreCT: 0,
  scoreT: 0,
  roundNumber: 1,
  roundTimeLeft: 115,
  freezeTimeLeft: 0,
  maxRounds: 12,
  crosshairSpread: 0.004,
  hitMarkerTimer: 0,
  hitMarkerHeadshot: false,
  hitMarkerKill: false,
  killFlashTimer: 0,
  damagePopups: [],
  flashBlindAmount: 0,
  damageVignette: 0,
  speed: 0,
  droneModeActive: false,
  droneAltitude: 0,
  droneSpeed: 0,
  droneRemoteActive: false,
  lockedTargetName: null,
  lockedTargetDistance: 0,
  lockedTargetScreen: null,
  bodyInvulnerable: false,
  killFeed: [],
  players: [],
  projectedEnemies: [],
  projectedGrenades: [],
  winnerTeam: null,
  roundBanner: null,
  multiplayerConnected: false,
  onlineCount: 1,
  roomId: 'mirage_1',
  roomName: 'Главная арена Mirage',
  mapId: 'mirage',
  gameMode: 'dm',
  gunGameStep: 0,
  gunGameTotal: 12,
  fps: 60,
  muted: false,
  pointerLocked: false,
  lastEloDelta: 0,
};

function getInitialRoomParams(): { roomCode: string; invited1v1: boolean; mapId: MapId; mode: GameMode } {
  if (typeof window === 'undefined') return { roomCode: 'duel_1', invited1v1: false, mapId: 'mirage', mode: 'dm' };
  const params = new URLSearchParams(window.location.search);
  const urlRoom = params.get('room')?.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
  const urlMode = params.get('mode');
  const urlMap = params.get('map');
  const mode: GameMode =
    urlMode === 'bomb' || urlMode === '1v1' || urlMode === 'gungame' || urlMode === 'sniper' || urlMode === 'knife' || urlMode === 'dm'
      ? urlMode
      : 'dm';
  const mapId: MapId =
    urlMap === 'mirage' || urlMap === 'canyon' || urlMap === 'citadel' || urlMap === 'bastion'
      ? urlMap
      : 'mirage';
  if (urlRoom) {
    return { roomCode: urlRoom, invited1v1: mode === '1v1', mapId, mode };
  }
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return { roomCode: `DUEL-${suffix}`, invited1v1: mode === '1v1', mapId, mode };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TacticalEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(loadProgress);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [selectedTeam, setSelectedTeam] = useState<Team>('CT');
  const [initialRoom] = useState(getInitialRoomParams);
  const [selectedMap, setSelectedMap] = useState<MapId>(initialRoom.mapId);
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialRoom.mode);
  const [hud, setHud] = useState<HudSnapshot>({ ...INITIAL_HUD, mapId: initialRoom.mapId, gameMode: initialRoom.mode });
  const [shopOpen, setShopOpen] = useState(false);
  const [casesOpen, setCasesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [cheat, setCheat] = useState<CheatSettings>(INITIAL_CHEAT);
  const [roomCode, setRoomCode] = useState<string>(initialRoom.roomCode);
  const [inviteCopied, setInviteCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const progressRef = useRef(progress);
  progressRef.current = progress;

  const saveProgress = useCallback((updater: (prev: PlayerProgress) => PlayerProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      engineRef.current?.updateProgress(next);
      return next;
    });
  }, []);

  // Mount Three.js engine exactly once inside isolated container
  useEffect(() => {
    if (!mountRef.current) return;
    document.body.dataset.state = 'title';

    const engine = new TacticalEngine(mountRef.current, progressRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onKillReward: (eloDelta, headshot) => {
        saveProgress((prev) => ({
          ...prev,
          elo: prev.elo + eloDelta,
          totalKills: prev.totalKills + 1,
          totalHeadshots: prev.totalHeadshots + (headshot ? 1 : 0),
        }));
      },
      onRoundWin: (won, eloDelta) => {
        saveProgress((prev) => ({
          ...prev,
          elo: Math.max(0, prev.elo + eloDelta),
          totalWins: prev.totalWins + (won ? 1 : 0),
        }));
      },
      onCheatDroneToggle: (active) => {
        setCheat((prev) => ({ ...prev, droneModeActive: active }));
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [saveProgress]);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  // Global keyboard shortcuts for Buy Menu (custom key), Insert/Home (Cheat Menu once unlocked), Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (hud.chatOpen) return;

      if (e.code === 'Enter' && hud.phase === 'playing' && !shopOpen && !casesOpen && !settingsOpen && !lobbyOpen && !cheat.menuOpen) {
        e.preventDefault();
        engineRef.current?.setChatOpen(true);
        return;
      }

      if (e.code === settings.keybinds.shop && hud.phase === 'playing' && !settingsOpen && !lobbyOpen) {
        e.preventDefault();
        setCasesOpen(false);
        setShopOpen((prev) => {
          const next = !prev;
          engineRef.current?.setModalOpen(next);
          return next;
        });
      } else if ((e.code === 'Insert' || e.code === 'Home') && cheat.unlocked) {
        e.preventDefault();
        setCheat((prev) => {
          const nextOpen = !prev.menuOpen;
          engineRef.current?.updateCheatSettings({ menuOpen: nextOpen });
          engineRef.current?.setModalOpen(nextOpen);
          return { ...prev, menuOpen: nextOpen };
        });
      } else if (e.code === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          if (hud.phase === 'playing') engineRef.current?.setModalOpen(shopOpen || cheat.menuOpen || lobbyOpen);
        } else if (lobbyOpen) {
          setLobbyOpen(false);
          if (hud.phase === 'playing') engineRef.current?.setModalOpen(shopOpen || cheat.menuOpen);
        } else if (casesOpen) {
          setCasesOpen(false);
          engineRef.current?.setModalOpen(shopOpen || cheat.menuOpen);
        } else if (shopOpen) {
          setShopOpen(false);
          engineRef.current?.setModalOpen(cheat.menuOpen);
        } else if (cheat.menuOpen) {
          setCheat((prev) => ({ ...prev, menuOpen: false }));
          engineRef.current?.updateCheatSettings({ menuOpen: false });
          engineRef.current?.setModalOpen(false);
        } else if (hud.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engineRef.current?.setPhase('playing');
          engineRef.current?.requestPointerLock();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, hud.chatOpen, shopOpen, casesOpen, settingsOpen, lobbyOpen, settings.keybinds.shop, cheat.unlocked, cheat.menuOpen]);

  const sanitizeRoomCode = (raw: string) =>
    raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'DUEL-1V1';

  const handleCopyInvite = useCallback((customCode?: string) => {
    const code = sanitizeRoomCode(customCode ?? (hud.gameMode === '1v1' ? hud.roomId : roomCode));
    setRoomCode(code);
    engineRef.current?.setGameMode('1v1', code);
    const url = `${window.location.origin}/?room=${encodeURIComponent(code)}&mode=1v1&map=${encodeURIComponent(selectedMap)}`;
    const finish = () => {
      setInviteCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setInviteCopied(false), 2200);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(finish).catch(() => {
        try {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        } catch {
          // Ignore clipboard errors in restricted frames
        }
        finish();
      });
    } else {
      finish();
    }
  }, [hud.gameMode, hud.roomId, roomCode, selectedMap]);

  const handleStart = () => {
    setShopOpen(false);
    setCasesOpen(false);
    setSettingsOpen(false);
    setLobbyOpen(false);
    engineRef.current?.loadMap(selectedMap);
    if (initialRoom.invited1v1) {
      const code = sanitizeRoomCode(roomCode);
      engineRef.current?.setGameMode('1v1', code);
    } else {
      engineRef.current?.setGameMode(selectedMode, selectedMode === '1v1' ? sanitizeRoomCode(roomCode) : `${selectedMap}_${selectedMode}`);
    }
    engineRef.current?.startMatch(selectedTeam);
  };

  const handleStart1v1 = (customCode?: string) => {
    const code = sanitizeRoomCode(customCode ?? roomCode);
    setRoomCode(code);
    setSelectedMode('1v1');
    setShopOpen(false);
    setCasesOpen(false);
    engineRef.current?.loadMap(selectedMap);
    engineRef.current?.setGameMode('1v1', code);
    engineRef.current?.startMatch(selectedTeam);
  };

  const handleJoinRoom = (opts: { roomId: string; roomName: string; mode: GameMode; mapId: MapId; maxPlayers: number }) => {
    setRoomCode(opts.roomId);
    setSelectedMap(opts.mapId);
    setSelectedMode(opts.mode);
    setShopOpen(false);
    setCasesOpen(false);
    setLobbyOpen(false);
    engineRef.current?.joinRoom(opts);
  };

  const handleUnlockCheat = () => {
    engineRef.current?.unlockCheatMenu();
    setCheat((prev) => ({ ...prev, unlocked: true, menuOpen: true }));
  };

  const handleCheatChange = (partial: Partial<CheatSettings>) => {
    setCheat((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateCheatSettings(partial);
      return next;
    });
  };

  const handleBuy = (item: WeaponId | 'armor' | 'helmet' | 'kit') => {
    engineRef.current?.buyItem(item);
  };

  const handleSelectKnife = (knife: KnifeModelId) => {
    saveProgress((prev) => ({ ...prev, equippedKnife: knife }));
  };

  const handleUnlockSkin = (skin: SkinDef) => {
    saveProgress((prev) => {
      const exists = prev.unlockedSkins.includes(skin.id);
      return {
        ...prev,
        casesOpened: prev.casesOpened + 1,
        unlockedSkins: exists ? prev.unlockedSkins : [...prev.unlockedSkins, skin.id],
      };
    });
  };

  const handleEquipSkin = (skin: SkinDef) => {
    saveProgress((prev) => ({
      ...prev,
      unlockedSkins: prev.unlockedSkins.includes(skin.id) ? prev.unlockedSkins : [...prev.unlockedSkins, skin.id],
      equippedKnife: skin.knifeModel ?? prev.equippedKnife,
      equippedSkins: { ...prev.equippedSkins, [skin.weaponId]: skin.id },
    }));
    engineRef.current?.equipWeapon(skin.weaponId, true);
  };

  const { rank } = getRankForElo(progress.elo);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e1217]">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className="w-full h-full cursor-crosshair"
      />

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleScreen
          progress={progress}
          selectedTeam={selectedTeam}
          selectedMap={selectedMap}
          selectedMode={selectedMode}
          onlineCount={hud.onlineCount}
          roomCode={roomCode}
          invited1v1={initialRoom.invited1v1}
          inviteCopied={inviteCopied}
          onSelectTeam={setSelectedTeam}
          onSelectMap={(m) => {
            setSelectedMap(m);
            engineRef.current?.loadMap(m);
          }}
          onSelectMode={(gm) => setSelectedMode(gm)}
          onChangeName={(name) => {
            saveProgress((prev) => ({ ...prev, username: name }));
            engineRef.current?.setUsername(name);
          }}
          onChangeRoomCode={(code) => setRoomCode(code)}
          onCopyInvite={() => handleCopyInvite(roomCode)}
          onStart1v1={() => handleStart1v1(roomCode)}
          onStart={handleStart}
          onOpenCases={() => setCasesOpen(true)}
          onOpenLobby={() => setLobbyOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Active Playing HUD */}
      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          progress={progress}
          cheat={cheat}
          settings={settings}
          inviteCopied={inviteCopied}
          onCopyInvite={() => handleCopyInvite()}
          onUnlockCode={handleUnlockCheat}
          onToggleCheatMenu={() => {
            const nextOpen = !cheat.menuOpen;
            setCheat((prev) => ({ ...prev, menuOpen: nextOpen }));
            engineRef.current?.updateCheatSettings({ menuOpen: nextOpen });
            engineRef.current?.setModalOpen(nextOpen);
          }}
          onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          onOpenSettings={() => {
            setSettingsOpen(true);
            engineRef.current?.setModalOpen(true);
          }}
          onPause={() => engineRef.current?.setPhase('paused')}
          onOpenShop={() => {
            setShopOpen(true);
            engineRef.current?.setModalOpen(true);
          }}
          onSelectWeapon={(wid) => engineRef.current?.equipWeapon(wid)}
          onEquipDroneRemote={() => {
            if (hud.weaponId === 'drone_remote') {
              engineRef.current?.equipWeapon(hud.inventory.primary ?? hud.inventory.secondary);
            } else {
              engineRef.current?.equipWeapon('drone_remote');
            }
          }}
          onExitDroneMode={() => engineRef.current?.toggleDroneTransform(false)}
          onSendChat={(text) => engineRef.current?.sendChatMessage(text)}
          onSetChatOpen={(open) => engineRef.current?.setChatOpen(open)}
        />
      )}

      {/* Buy Menu (F) */}
      {shopOpen && hud.phase === 'playing' && (
        <BuyMenu
          currentWeaponId={hud.weaponId}
          primaryWeapon={hud.inventory.primary}
          secondaryWeapon={hud.inventory.secondary}
          knifeModel={progress.equippedKnife}
          armor={hud.armor}
          hasHelmet={hud.hasHelmet}
          hasDefuseKit={hud.hasDefuseKit}
          money={hud.money}
          gameMode={hud.gameMode}
          grenadeCounts={hud.inventory.grenadeCounts}
          onBuy={handleBuy}
          onSelectKnife={handleSelectKnife}
          onOpenCases={() => {
            setShopOpen(false);
            setCasesOpen(true);
          }}
          onClose={() => {
            setShopOpen(false);
            engineRef.current?.setModalOpen(cheat.menuOpen);
          }}
        />
      )}

      {/* Free Cases & Skins Armory Modal */}
      {casesOpen && (
        <CasesModal
          progress={progress}
          onUnlockSkin={handleUnlockSkin}
          onEquipSkin={handleEquipSkin}
          onClose={() => {
            setCasesOpen(false);
            if (hud.phase === 'playing') {
              engineRef.current?.setModalOpen(shopOpen || cheat.menuOpen || settingsOpen || lobbyOpen);
            }
          }}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => {
            setSettingsOpen(false);
            if (hud.phase === 'playing') {
              engineRef.current?.setModalOpen(shopOpen || cheat.menuOpen || lobbyOpen);
            }
          }}
        />
      )}

      {/* Multiplayer Lobby Modal */}
      {lobbyOpen && (
        <LobbyModal
          currentRoomId={hud.roomId}
          currentMapId={hud.mapId}
          currentMode={hud.gameMode}
          onJoinRoom={handleJoinRoom}
          onClose={() => {
            setLobbyOpen(false);
            if (hud.phase === 'playing') {
              engineRef.current?.setModalOpen(shopOpen || cheat.menuOpen || settingsOpen);
            }
          }}
        />
      )}

      {/* Secret Cheat Menu (Code: 170520) */}
      {cheat.unlocked && cheat.menuOpen && hud.phase === 'playing' && (
        <CheatMenu
          settings={cheat}
          equippedKnife={progress.equippedKnife}
          onChange={handleCheatChange}
          onSelectKnife={(knife) => {
            saveProgress((prev) => ({ ...prev, equippedKnife: knife }));
            engineRef.current?.selectCheatKnife(knife);
          }}
          onToggleDroneTransform={() => {
            const willActivate = !cheat.droneModeActive;
            if (willActivate) {
              setCheat((prev) => ({ ...prev, menuOpen: false }));
              engineRef.current?.updateCheatSettings({ menuOpen: false });
            }
            engineRef.current?.toggleDroneTransform();
          }}
          onClose={() => {
            setCheat((prev) => ({ ...prev, menuOpen: false }));
            engineRef.current?.updateCheatSettings({ menuOpen: false });
            engineRef.current?.setModalOpen(false);
          }}
        />
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(9, 13, 19, 0.84)' }}
          role="dialog"
          aria-label="Пауза"
        >
          <div
            className="w-full max-w-sm p-6 flex flex-col gap-4"
            style={{ backgroundColor: '#131922', border: '1px solid rgba(255,255,255,0.14)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl font-bold uppercase tracking-wider text-white">Пауза</h2>
              <RankBadge rank={rank} size="md" />
            </div>
            <div className="flex items-center justify-between text-xs font-mono-num text-slate-300 border-y border-white/10 py-2.5">
              <span>Счёт CT {hud.scoreCT} : {hud.scoreT} T</span>
              <span>Скины: {progress.unlockedSkins.length}/{SKINS.length}</span>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setPhase('playing');
                  engineRef.current?.requestPointerLock();
                }}
                className="w-full py-2.5 font-display text-base font-bold uppercase tracking-wider text-[#0e1217] cursor-pointer"
                style={{ backgroundColor: '#e8a331' }}
              >
                Продолжить
              </button>
              <button
                type="button"
                onClick={() => handleCopyInvite()}
                className="w-full py-2.5 font-display text-base font-bold uppercase tracking-wider text-sky-200 hover:bg-sky-500/20 cursor-pointer"
                style={{ backgroundColor: 'rgba(14, 116, 144, 0.25)', border: '1px solid rgba(56, 189, 248, 0.4)' }}
              >
                {inviteCopied ? 'Ссылка 1v1 скопирована!' : `Пригласить друга 1v1 (${hud.gameMode === '1v1' ? hud.roomId : roomCode})`}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="w-full py-2.5 font-display text-base font-bold uppercase tracking-wider text-white hover:bg-white/10 cursor-pointer"
                style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
              >
                Настройки (сенса, прицел, клавиши)
              </button>
              <button
                type="button"
                onClick={() => setLobbyOpen(true)}
                className="w-full py-2.5 font-display text-base font-bold uppercase tracking-wider text-sky-200 hover:bg-sky-500/20 cursor-pointer"
                style={{ backgroundColor: 'rgba(14, 116, 144, 0.2)', border: '1px solid rgba(56, 189, 248, 0.3)' }}
              >
                Сменить карту / сервер
              </button>
              <button
                type="button"
                onClick={() => {
                  setCasesOpen(true);
                }}
                className="w-full py-2.5 font-display text-base font-bold uppercase tracking-wider text-white hover:bg-white/10 cursor-pointer"
                style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}
              >
                Кейсы и Ножи (Бесплатно)
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="w-full py-2.5 font-display text-base font-bold uppercase tracking-wider text-slate-200 hover:bg-white/10 cursor-pointer"
                style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}
              >
                Начать заново
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('title')}
                className="w-full py-2 text-xs font-display font-bold uppercase tracking-wider text-slate-400 hover:text-white cursor-pointer"
              >
                В главное меню
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Match End Modal */}
      {hud.phase === 'gameover' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(9, 13, 19, 0.88)' }}
          role="dialog"
          aria-label="Итоги матча"
        >
          <div
            className="w-full max-w-md p-7 flex flex-col items-center text-center gap-5"
            style={{ backgroundColor: '#131922', border: '1px solid rgba(245, 158, 11, 0.45)' }}
          >
            <h2 className="font-display text-4xl font-bold uppercase tracking-wider text-white">
              {hud.winnerTeam === hud.team ? 'Победа' : 'Поражение'}
            </h2>
            <div className="flex items-center gap-6 font-display text-5xl font-bold">
              <span className="text-sky-400">{hud.scoreCT}</span>
              <span className="text-slate-500 text-3xl">:</span>
              <span className="text-amber-400">{hud.scoreT}</span>
            </div>
            <div className="flex items-center gap-3 px-4 py-2" style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}>
              <RankBadge rank={rank} size="md" />
              <div className="text-left">
                <div className="font-display text-lg font-bold text-white leading-tight">{rank.name}</div>
                <div className="font-mono-num text-xs text-amber-400">
                  {progress.elo} ELO ({hud.lastEloDelta >= 0 ? `+${hud.lastEloDelta}` : hud.lastEloDelta})
                </div>
              </div>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={handleStart}
              className="w-full py-3 font-display text-lg font-bold uppercase tracking-widest text-[#0e1217] cursor-pointer"
              style={{ backgroundColor: '#e8a331' }}
            >
              Играть снова
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
