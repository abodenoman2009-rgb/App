import { useCallback, useEffect, useRef, useState } from 'react';
import { IbbEngine } from './game/IbbEngine';
import { loadSaveData, persistSaveData, resetSaveData } from './game/storage';
import { VEHICLE_SPECS } from './game/vehiclesData';
import type {
  GameModeId,
  GameScreenState,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  MissionSummary,
  ModalPanel,
  SaveData,
  TimeOfDay,
  TransmissionMode,
  VehicleId,
  WeatherMode,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { GarageModal, MissionResultModal, ModesModal, PauseSettingsModal } from './components/GameModals';
import { Google3DTilesView } from './components/Google3DTilesView';
import { MultiplayerClient, type MultiplayerSnapshot } from './game/multiplayerClient';
import type { G3DLandmarkId } from './game/geospatialDrive';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpm: 850,
  gear: 1,
  fuel: 92,
  damage: 0,
  odometerKm: 0,
  cash: 4500,
  absActive: false,
  tcsActive: false,
  drifting: false,
  headlightsOn: false,
  slopeDeg: 0,
  elevationM: 2050,
  areaNameAr: 'شارع العدين',
  cameraMode: 'chase',
  transmission: 'auto',
  driveMode: '4H',
  is4wdVehicle: true,
  timeOfDay: 'morning',
  weather: 'mist',
  playerX: -62,
  playerZ: 3,
  playerHeading: -Math.PI / 2,
  activeMission: null,
  checkpointDistanceM: null,
  fpsHint: 60,
  trafficDots: [],
  collisionFlash: 0,
  refuelAvailable: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IbbEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSaveData());

  const [save, setSave] = useState<SaveData>(saveRef.current);
  const [screen, setScreen] = useState<GameScreenState>('title');
  const [modal, setModal] = useState<ModalPanel>('none');
  const [weather, setWeather] = useState<WeatherMode>('mist');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('morning');
  const [hud, setHud] = useState<HudSnapshot>({ ...INITIAL_HUD, cash: saveRef.current.cash });
  const [summary, setSummary] = useState<MissionSummary | null>(null);
  const [currentMode, setCurrentMode] = useState<GameModeId>('free_roam');
  const [engineMode, setEngineMode] = useState<'local' | 'google3d'>(() => {
    if (typeof window === 'undefined') return 'local';
    return new URLSearchParams(window.location.search).get('engine') === 'google3d' ? 'google3d' : 'local';
  });
  const [g3dSpot, setG3dSpot] = useState<G3DLandmarkId>(() => {
    if (typeof window === 'undefined') return 'center';
    const s = new URLSearchParams(window.location.search).get('spot');
    if (s === 'center' || s === 'taiz' || s === 'ring' || s === 'university' || s === 'baadan') return s;
    return 'center';
  });
  const [g3dCam, setG3dCam] = useState<'chase' | 'driver' | 'aerial'>(() => {
    if (typeof window === 'undefined') return 'aerial';
    const c = new URLSearchParams(window.location.search).get('cam');
    if (c === 'chase' || c === 'driver' || c === 'aerial') return c;
    return 'aerial';
  });
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const [mpStatus, setMpStatus] = useState<MultiplayerSnapshot>({
    connected: false,
    roomCode: null,
    selfId: '',
    hostId: null,
    status: 'disconnected',
    playerCount: 0,
    standings: [],
    lastError: null,
  });

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSaveData(next);
      engineRef.current?.setCash(next.cash);
      return next;
    });
  }, []);

  // Sync game state attribute on body and AR/EN direction on html
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  useEffect(() => {
    const lang = save.language || 'ar';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [save.language]);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Mount Three.js engine cleanly when local PBR simulator mode is active
  useEffect(() => {
    if (engineMode !== 'local') return;
    const container = mountRef.current;
    if (!container) return;

    const initialSave = saveRef.current;
    const engine = new IbbEngine(
      container,
      {
        onHudUpdate: (snap) => {
          setHud(snap);
        },
        onCashEarned: (amount, distKm) => {
          updateSave((prev) => ({
            ...prev,
            cash: prev.cash + amount,
            totalDistanceKm: prev.totalDistanceKm + distKm,
            missionsCompleted: prev.missionsCompleted + 1,
          }));
        },
        onMissionComplete: (res) => {
          setSummary(res);
          setScreen('gameover');
          engineRef.current?.setScreenState('gameover');
          if (res.success && mpRef.current?.getSnapshot().connected) {
            mpRef.current.sendRaceFinish(res.durationSec);
          }
        },
      },
      initialSave.selectedVehicle,
      initialSave.vehicleColors[initialSave.selectedVehicle]
    );
    engine.setTransmission(initialSave.transmission);
    engine.setGraphicsQuality(initialSave.graphicsQuality);
    engine.setAudioConfig(initialSave.masterVolume, initialSave.engineVolume, initialSave.muted);
    engine.setCash(initialSave.cash);
    engineRef.current = engine;

    const mp = new MultiplayerClient({
      onStatusChange: (snap) => setMpStatus(snap),
      onRemoteUpsert: (p) => engineRef.current?.upsertRemotePlayer(p),
      onRemoteRemove: (id) => engineRef.current?.removeRemotePlayer(id),
      onRaceStarted: () => {
        setModal('none');
        setSummary(null);
        setScreen('playing');
        engineRef.current?.startMode('street_race');
        engineRef.current?.setScreenState('playing');
      },
    });
    mpRef.current = mp;

    // Periodic player state sync (~15Hz) when connected to a real room
    const syncTimer = window.setInterval(() => {
      const curMp = mpRef.current;
      const curEng = engineRef.current;
      if (!curMp || !curEng || !curMp.getSnapshot().connected) return;
      curMp.sendState(curEng.getPlayerTransform());
    }, 75);

    // Support ?autostart=1 and ?mp_room=CODE&mp_name=NAME
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setScreen('playing');
      engine.setScreenState('playing');
    }
    const mpRoom = params.get('mp_room');
    if (mpRoom) {
      const t = engine.getPlayerTransform();
      mp.connectAndJoin({
        roomCode: mpRoom,
        playerName: params.get('mp_name') || 'سائق إب',
        ...t,
      });
    }

    return () => {
      window.clearInterval(syncTimer);
      mp.disconnect();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [updateSave, engineMode]);

  const handleStart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setModal('none');
    setSummary(null);
    setScreen('playing');
    engineRef.current?.setScreenState('playing');
  }, []);

  const handleStartMode = useCallback((modeId: GameModeId) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setCurrentMode(modeId);
    setModal('none');
    setSummary(null);
    engineRef.current?.startMode(modeId);
    if (modeId === 'night_drive') {
      setTimeOfDay('night');
      setWeather('clear');
    } else if (modeId === 'rain_fog') {
      setTimeOfDay('morning');
      setWeather('rain_fog');
    } else if (modeId === 'mountain') {
      setTimeOfDay('morning');
      setWeather('mist');
    } else if (modeId === 'street_race' || modeId === 'multiplayer') {
      setTimeOfDay('sunset');
      setWeather('clear');
    }
    setScreen('playing');
    engineRef.current?.setScreenState('playing');
  }, []);

  // Global keyboard shortcuts for Title / Pause / Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (screen === 'title' && modal === 'none' && (k === 'enter' || k === ' ')) {
        e.preventDefault();
        handleStart();
        return;
      }
      if (k === 'escape' || k === 'p') {
        if (modal !== 'none') {
          setModal('none');
          if (screen === 'paused') {
            setScreen('playing');
            engineRef.current?.setScreenState('playing');
          }
          return;
        }
        if (screen === 'playing') {
          setScreen('paused');
          engineRef.current?.setScreenState('paused');
        } else if (screen === 'paused') {
          setScreen('playing');
          engineRef.current?.setScreenState('playing');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, modal, handleStart]);

  const handleSelectVehicle = useCallback(
    (id: VehicleId) => {
      const color = saveRef.current.vehicleColors[id] || VEHICLE_SPECS[id].defaultColor;
      updateSave((prev) => ({ ...prev, selectedVehicle: id }));
      engineRef.current?.setVehicle(id, color);
    },
    [updateSave]
  );

  const handleBuyVehicle = useCallback(
    (id: VehicleId) => {
      const price = VEHICLE_SPECS[id].price;
      if (saveRef.current.cash < price) return;
      updateSave((prev) => ({
        ...prev,
        cash: prev.cash - price,
        unlockedVehicles: Array.from(new Set([...prev.unlockedVehicles, id])),
        selectedVehicle: id,
      }));
      engineRef.current?.setVehicle(id, VEHICLE_SPECS[id].defaultColor);
    },
    [updateSave]
  );

  const handleSelectColor = useCallback(
    (id: VehicleId, color: string) => {
      updateSave((prev) => ({
        ...prev,
        vehicleColors: { ...prev.vehicleColors, [id]: color },
      }));
      if (saveRef.current.selectedVehicle === id) {
        engineRef.current?.setVehicleColor(color);
      }
    },
    [updateSave]
  );

  const handleTransmission = useCallback(
    (mode: TransmissionMode) => {
      updateSave((prev) => ({ ...prev, transmission: mode }));
      engineRef.current?.setTransmission(mode);
    },
    [updateSave]
  );

  const handleWeather = useCallback((w: WeatherMode) => {
    setWeather(w);
    engineRef.current?.setWeather(w);
  }, []);

  const handleTime = useCallback((t: TimeOfDay) => {
    setTimeOfDay(t);
    engineRef.current?.setTimeOfDay(t);
  }, []);

  const handleQuality = useCallback(
    (q: GraphicsQuality) => {
      updateSave((prev) => ({ ...prev, graphicsQuality: q }));
      engineRef.current?.setGraphicsQuality(q);
    },
    [updateSave]
  );

  const handleAudio = useCallback(
    (master: number, engine: number, muted: boolean) => {
      updateSave((prev) => ({ ...prev, masterVolume: master, engineVolume: engine, muted }));
      engineRef.current?.setAudioConfig(master, engine, muted);
    },
    [updateSave]
  );

  const handleTouchChange = useCallback(
    (partial: Partial<Pick<InputState, 'touchThrottle' | 'touchBrake' | 'touchSteer' | 'handbrake'>>) => {
      engineRef.current?.setTouchInput(partial);
    },
    []
  );

  const showTouch =
    save.showTouchControls === 'on' ||
    (save.showTouchControls === 'auto' && typeof window !== 'undefined' && window.innerWidth < 768);

  if (engineMode === 'google3d') {
    return (
      <main className="relative w-full h-full overflow-hidden bg-[#14201b]">
        {quotaExceeded && (
          <div className="fixed top-0 inset-x-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2 text-xs sm:text-sm flex items-center justify-between gap-3">
            <span>
              Notice: Free demo Maps API quota has been reached for this project. Attach your own billing-enabled Google Cloud API key to continue streaming live 3D tiles.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold"
              >
                Learn more
              </a>
            </span>
            <button
              type="button"
              onClick={() => setQuotaExceeded(false)}
              className="px-2 py-0.5 rounded bg-amber-200 hover:bg-amber-300 font-bold text-xs cursor-pointer shrink-0"
            >
              إغلاق
            </button>
          </div>
        )}
        <Google3DTilesView
          initialSpot={g3dSpot}
          initialCam={g3dCam}
          transmission={save.transmission}
          onExitToLocal={() => {
            setEngineMode('local');
            setScreen('title');
          }}
        />
      </main>
    );
  }

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0e1410]">
      {quotaExceeded && (
        <div className="fixed top-0 inset-x-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2 text-xs sm:text-sm flex items-center justify-between gap-3">
          <span>
            Notice: Free demo Maps API quota has been reached for this project.{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold"
            >
              Learn more
            </a>
          </span>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
            className="px-2 py-0.5 rounded bg-amber-200 hover:bg-amber-300 font-bold text-xs cursor-pointer shrink-0"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Dedicated isolated WebGL canvas container (never torn down on HUD updates) */}
      <div
        ref={mountRef}
        data-testid="ibb-canvas-mount"
        className="fixed inset-0 w-full h-full"
      />

      {/* Title Screen over live 3D camera tour of Ibb */}
      {screen === 'title' && modal === 'none' && (
        <TitleOverlay
          language={save.language || 'ar'}
          onToggleLanguage={() =>
            updateSave((prev) => ({ ...prev, language: prev.language === 'en' ? 'ar' : 'en' }))
          }
          onStart={handleStart}
          onOpenGarage={() => setModal('garage')}
          onOpenModes={() => setModal('modes')}
          onOpenGoogle3D={() => {
            setG3dSpot('center');
            setG3dCam('aerial');
            setEngineMode('google3d');
          }}
        />
      )}

      {/* Active Driving HUD */}
      {screen === 'playing' && modal === 'none' && (
        <HudOverlay
          hud={hud}
          muted={save.muted}
          showTouchControls={showTouch}
          mpStatus={mpStatus}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleLights={() => engineRef.current?.toggleHeadlights()}
          onToggleMute={() => handleAudio(save.masterVolume, save.engineVolume, !save.muted)}
          onToggleDriveMode={() => engineRef.current?.toggleDriveMode()}
          onShiftManual={(dir) => engineRef.current?.shiftManual(dir)}
          onOpenGarage={() => setModal('garage')}
          onOpenModes={() => setModal('modes')}
          onPause={() => {
            setScreen('paused');
            engineRef.current?.setScreenState('paused');
          }}
          onResetPos={() => engineRef.current?.resetVehiclePosition()}
          onRefuel={() => {
            if (engineRef.current?.refuelAndRepair()) {
              updateSave((prev) => ({ ...prev, cash: Math.max(0, prev.cash - 120) }));
            }
          }}
          onHorn={() => engineRef.current?.triggerHorn()}
          onTouchChange={handleTouchChange}
        />
      )}

      {/* Garage Modal */}
      {modal === 'garage' && (
        <GarageModal
          save={save}
          onClose={() => setModal('none')}
          onSelectVehicle={handleSelectVehicle}
          onBuyVehicle={handleBuyVehicle}
          onSelectColor={handleSelectColor}
          onSetTransmission={handleTransmission}
        />
      )}

      {/* Game Modes Modal */}
      {modal === 'modes' && (
        <ModesModal
          mpStatus={mpStatus}
          onClose={() => setModal('none')}
          onStartMode={handleStartMode}
          onJoinRoom={(roomCode, playerName) => {
            const eng = engineRef.current;
            const mp = mpRef.current;
            if (!eng || !mp) return;
            const t = eng.getPlayerTransform();
            mp.connectAndJoin({ roomCode, playerName, ...t });
            setScreen('playing');
            eng.setScreenState('playing');
          }}
          onLeaveRoom={() => {
            mpRef.current?.disconnect();
            engineRef.current?.clearRemotePlayers();
          }}
          onStartMpRace={() => mpRef.current?.sendStartRace()}
          onStartCustomRoute={(nodeIds) => {
            (document.activeElement as HTMLElement | null)?.blur?.();
            setCurrentMode('custom_race');
            setModal('none');
            setSummary(null);
            engineRef.current?.startCustomRoute(nodeIds);
            setScreen('playing');
            engineRef.current?.setScreenState('playing');
          }}
        />
      )}

      {/* Pause & Settings Modal */}
      {screen === 'paused' && (
        <PauseSettingsModal
          save={save}
          weather={weather}
          timeOfDay={timeOfDay}
          onResume={() => {
            setScreen('playing');
            engineRef.current?.setScreenState('playing');
          }}
          onTitle={() => {
            setScreen('title');
            engineRef.current?.setScreenState('title');
          }}
          onRestart={() => handleStartMode(currentMode)}
          onChangeWeather={handleWeather}
          onChangeTime={handleTime}
          onChangeQuality={handleQuality}
          onChangeAudio={handleAudio}
          onChangeTouch={(mode) => updateSave((prev) => ({ ...prev, showTouchControls: mode }))}
          onResetSave={() => {
            const fresh = resetSaveData();
            saveRef.current = fresh;
            setSave(fresh);
            engineRef.current?.setCash(fresh.cash);
            engineRef.current?.setVehicle(fresh.selectedVehicle);
          }}
        />
      )}

      {/* Mission Completion Summary */}
      {screen === 'gameover' && summary && (
        <MissionResultModal
          summary={summary}
          onRetry={() => handleStartMode(summary.modeId)}
          onFreeRoam={() => handleStartMode('free_roam')}
        />
      )}
    </main>
  );
}
