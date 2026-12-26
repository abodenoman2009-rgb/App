import {
  Camera,
  Car,
  Compass,
  Fuel,
  Lightbulb,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { CameraMode, HudSnapshot, InputState } from '../game/types';
import type { MultiplayerSnapshot } from '../game/multiplayerClient';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  mpStatus?: MultiplayerSnapshot;
  onCycleCamera: () => void;
  onToggleLights: () => void;
  onToggleMute: () => void;
  onToggleDriveMode?: () => void;
  onShiftManual?: (dir: 1 | -1) => void;
  onOpenGarage: () => void;
  onOpenModes: () => void;
  onPause: () => void;
  onResetPos: () => void;
  onRefuel: () => void;
  onHorn: () => void;
  onTouchChange: (partial: Partial<Pick<InputState, 'touchThrottle' | 'touchBrake' | 'touchSteer' | 'handbrake'>>) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'خلف السيارة',
  cockpit: 'المقصورة',
  driver: 'خلف المقود',
  orbit: 'حرة',
  side: 'جانبية',
};

export function HudOverlay({
  hud,
  muted,
  showTouchControls,
  mpStatus,
  onCycleCamera,
  onToggleLights,
  onToggleMute,
  onToggleDriveMode,
  onShiftManual,
  onOpenGarage,
  onOpenModes,
  onPause,
  onResetPos,
  onRefuel,
  onHorn,
  onTouchChange,
}: HudOverlayProps) {
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const rpmPct = Math.min(100, Math.max(8, ((hud.rpm - 800) / 5800) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Impact flash vignette */}
      {hud.collisionFlash > 0.04 && (
        <div
          className="pointer-events-none fixed inset-0 border-[10px] border-red-500/70"
          style={{ opacity: hud.collisionFlash * 0.7 }}
        />
      )}

      {/* TOP ROW: Compact Utility Cluster (Right in RTL) + Mission Bar (Center) + Cash/Elevation (Left in RTL) */}
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
        {/* Right (Start in RTL): Compact square utility icons */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 bg-[#101813]/88 border border-white/12 rounded-lg p-1 sm:p-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="إيقاف مؤقت وإعدادات"
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/8 hover:bg-[#d9ab43]/25 text-[#f4efe4] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label="تبديل الكاميرا"
            title={`الكاميرا: ${CAMERA_LABELS[hud.cameraMode]}`}
            className="h-9 px-2.5 flex items-center gap-1.5 rounded-md bg-white/8 hover:bg-[#d9ab43]/25 text-[#f4efe4] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-[#d9ab43]" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleLights();
            }}
            aria-label="الأضواء الأمامية"
            className={`w-9 h-9 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
              hud.headlightsOn ? 'bg-[#d9ab43]/30 text-[#ffd977]' : 'bg-white/8 text-[#cbd2cd] hover:bg-white/16'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/8 hover:bg-white/16 text-[#f4efe4] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            aria-label="اختيار السيارات والمرآب"
            className="h-9 px-2.5 flex items-center gap-1.5 rounded-md bg-white/8 hover:bg-[#d9ab43]/25 text-[#f4efe4] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Car className="w-4 h-4 text-[#d9ab43]" />
            <span className="hidden sm:inline">السيارات</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModes();
            }}
            aria-label="أنماط اللعب والمهام"
            className="h-9 px-2.5 flex items-center gap-1.5 rounded-md bg-white/8 hover:bg-[#2c8c58]/35 text-[#f4efe4] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#56c485]" />
            <span className="hidden sm:inline">الأنماط</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetPos();
            }}
            aria-label="إعادة السيارة للشارع"
            title="إعادة السيارة للشارع (R)"
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/8 hover:bg-white/16 text-[#f4efe4] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Active Mission Strip */}
        {hud.activeMission && hud.activeMission.active && (
          <div className="hidden md:flex items-center gap-4 bg-[#101813]/92 border border-[#d9ab43]/45 rounded-lg px-4 py-2 text-sm">
            <span className="font-bold text-[#f4c44e] whitespace-nowrap">{hud.activeMission.statusTextAr}</span>
            <span className="text-white/30">·</span>
            <span className="font-mono-num text-[#f4efe4] whitespace-nowrap">
              {hud.checkpointDistanceM !== null ? `${hud.checkpointDistanceM} م` : '—'}
            </span>
            {hud.activeMission.timeRemainingSec !== null && (
              <>
                <span className="text-white/30">·</span>
                <span className={`font-mono-num font-semibold whitespace-nowrap ${hud.activeMission.timeRemainingSec < 20 ? 'text-red-400' : 'text-[#5cd191]'}`}>
                  {Math.ceil(hud.activeMission.timeRemainingSec)} ث
                </span>
              </>
            )}
            <span className="text-white/30">·</span>
            <span className="font-mono-num text-[#cbd2cd] whitespace-nowrap">
              {hud.activeMission.currentIndex + 1}/{hud.activeMission.totalCheckpoints}
            </span>
            {hud.activeMission.roomCode && (
              <>
                <span className="text-white/30">·</span>
                <span className="font-mono-num text-[#8fc4e8] whitespace-nowrap">{hud.activeMission.roomCode}</span>
              </>
            )}
          </div>
        )}

        {/* Left (End in RTL): Live Room (when joined) + Cash + Elevation */}
        <div className="flex items-center gap-2 sm:gap-3 bg-[#101813]/88 border border-white/12 rounded-lg px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm shrink-0">
          {mpStatus && mpStatus.connected && (
            <>
              <div className="text-left whitespace-nowrap">
                <div className="text-[10px] text-[#38bdf8]">غرفة مباشرة</div>
                <div className="font-mono-num font-bold text-[#e6f6ff]">
                  {mpStatus.roomCode} · {mpStatus.playerCount}
                </div>
              </div>
              <div className="w-px h-6 bg-white/12 hidden sm:block" />
            </>
          )}
          <div className="text-left whitespace-nowrap">
            <div className="text-[10px] text-[#aeb8b1]">الرصيد</div>
            <div className="font-mono-num font-bold text-[#f4c44e] whitespace-nowrap">{hud.cash.toLocaleString('en-US')} ر</div>
          </div>
          <div className="w-px h-6 bg-white/12 hidden sm:block" />
          <div className="text-left hidden sm:block whitespace-nowrap">
            <div className="text-[10px] text-[#aeb8b1]">الارتفاع</div>
            <div className="font-mono-num font-semibold text-[#e5e2d9]">{hud.elevationM} م</div>
          </div>
        </div>
      </div>

      {/* Fuel Station Action Prompt */}
      {hud.refuelAvailable && (
        <div className="pointer-events-auto self-center mb-auto mt-3">
          <button
            type="button"
            onClick={onRefuel}
            className="flex items-center gap-2 bg-[#16261d]/95 border border-[#56c485]/60 text-[#f4efe4] hover:bg-[#1f392a] px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors"
          >
            <Fuel className="w-4 h-4 text-[#56c485]" />
            <span>تعبئة الوقود وإصلاح السيارة (F)</span>
          </button>
        </div>
      )}

      {/* BOTTOM ROW: Instrument Cluster (Right in RTL) + Minimap (Left in RTL) */}
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        {/* Right (Start in RTL): Arabic Speedometer, Gear, Fuel, Damage, Odometer */}
        <div className="bg-[#0e1511]/92 border border-white/14 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 min-w-[172px] sm:min-w-[235px]">
          <div className="flex items-baseline justify-between gap-3 sm:gap-4">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-num text-3xl sm:text-5xl font-bold leading-none text-[#f6f2e8]">
                {hud.speedKmh}
              </span>
              <span className="text-[11px] sm:text-xs font-semibold text-[#aeb8b1]">كم/س</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-[#aeb8b1]">
                {hud.transmission === 'auto' ? 'تلقائي' : 'عادي'}
              </span>
              <span className="font-mono-num text-xl sm:text-2xl font-bold text-[#f4c44e] leading-none">
                {gearLabel}
              </span>
            </div>
          </div>

          {/* RPM Bar */}
          <div className="mt-2 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${rpmPct}%`,
                backgroundColor: rpmPct > 84 ? '#e04f43' : rpmPct > 65 ? '#e6b84c' : '#43b374',
              }}
            />
          </div>

          {/* Fuel / Damage / Odometer unboxed row */}
          <div className="mt-2 flex items-center justify-between text-[11px] sm:text-xs gap-2">
            <span className="flex items-center gap-1 font-mono-num text-[#d8e0da]">
              <Fuel className={`w-3.5 h-3.5 ${hud.fuel < 20 ? 'text-red-400' : 'text-[#56c485]'}`} />
              {hud.fuel}%
            </span>
            <span className="flex items-center gap-1 font-mono-num text-[#d8e0da]">
              <Wrench className={`w-3.5 h-3.5 ${hud.damage > 50 ? 'text-red-400' : 'text-[#d9ab43]'}`} />
              {hud.damage}%
            </span>
            <span className="font-mono-num text-[#aeb8b1] whitespace-nowrap">{hud.odometerKm.toFixed(1)} كم</span>
          </div>

          {/* Active safety / physics indicators + 4WD transfer case toggle + manual shifters */}
          <div className="mt-1.5 flex items-center gap-2 text-[10px] font-mono-num">
            <span className={hud.absActive ? 'text-[#f4c44e] font-bold' : 'text-white/20'}>ABS</span>
            <span className={hud.tcsActive ? 'text-[#56c485] font-bold' : 'text-white/20'}>TCS</span>
            <span className={hud.drifting ? 'text-[#ef833a] font-bold' : 'text-white/20'}>SLIP</span>
            {hud.is4wdVehicle && onToggleDriveMode && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleDriveMode();
                }}
                title="تبديل الدفع الرباعي (T)"
                className={`pointer-events-auto px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                  hud.driveMode === '4L'
                    ? 'bg-[#d9ab43] text-[#111712]'
                    : 'bg-white/10 text-[#cbd2cd] hover:bg-white/20'
                }`}
              >
                {hud.driveMode}
              </button>
            )}
            {hud.transmission === 'manual' && onShiftManual && (
              <div className="pointer-events-auto flex items-center gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onShiftManual(-1)}
                  aria-label="تنزيل الترس"
                  className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#f4efe4] font-bold cursor-pointer"
                >
                  −
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onShiftManual(1)}
                  aria-label="رفع الترس"
                  className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#f4efe4] font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            )}
            <span className="mr-auto text-[#8e9a91]">{hud.slopeDeg}°</span>
          </div>
        </div>

        {/* Left (End in RTL): Real-road Ibb Minimap + Current Street */}
        <div className="flex flex-col items-center gap-1">
          <div className="bg-[#0e1511]/90 border border-white/12 rounded-full p-1">
            <Minimap
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              playerHeading={hud.playerHeading}
              trafficDots={hud.trafficDots}
              activeMission={hud.activeMission}
            />
          </div>
          <div className="text-[11px] font-bold text-[#f4efe4] bg-[#0e1511]/88 px-2.5 py-0.5 rounded-md border border-white/10 whitespace-nowrap">
            {hud.areaNameAr}
          </div>
        </div>
      </div>

      {/* Responsive Touch Controls for Phones / Tablets */}
      {showTouchControls && (
        <div className="pointer-events-auto fixed bottom-[184px] inset-x-3 flex items-center justify-between gap-4 sm:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="انعطاف يمين"
              onTouchStart={() => onTouchChange({ touchSteer: 1 })}
              onTouchEnd={() => onTouchChange({ touchSteer: 0 })}
              className="w-14 h-14 rounded-full bg-[#101813]/85 border border-white/25 text-white font-bold text-lg active:bg-[#d9ab43]/40"
            >
              ▶
            </button>
            <button
              type="button"
              aria-label="انعطاف يسار"
              onTouchStart={() => onTouchChange({ touchSteer: -1 })}
              onTouchEnd={() => onTouchChange({ touchSteer: 0 })}
              className="w-14 h-14 rounded-full bg-[#101813]/85 border border-white/25 text-white font-bold text-lg active:bg-[#d9ab43]/40"
            >
              ◀
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="فرامل"
              onTouchStart={() => onTouchChange({ touchBrake: 1 })}
              onTouchEnd={() => onTouchChange({ touchBrake: 0 })}
              className="w-14 h-14 rounded-lg bg-[#691e1e]/85 border border-red-400/50 text-white font-bold text-xs"
            >
              فرامل
            </button>
            <button
              type="button"
              aria-label="بنزين"
              onTouchStart={() => onTouchChange({ touchThrottle: 1 })}
              onTouchEnd={() => onTouchChange({ touchThrottle: 0 })}
              className="w-14 h-16 rounded-lg bg-[#1d5e3c]/90 border border-[#56c485]/60 text-white font-bold text-xs"
            >
              بنزين
            </button>
            <button
              type="button"
              aria-label="بوق السيارة"
              onClick={onHorn}
              className="w-11 h-11 rounded-full bg-[#101813]/85 border border-white/25 text-[#f4c44e] font-bold text-xs"
            >
              بوق
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
