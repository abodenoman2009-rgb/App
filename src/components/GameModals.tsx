import { Check, Copy, Lock, Play, RotateCcw, Trash2, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MultiplayerSnapshot } from '../game/multiplayerClient';
import type {
  GameModeId,
  GraphicsQuality,
  MissionSummary,
  SaveData,
  TimeOfDay,
  TransmissionMode,
  VehicleId,
  WeatherMode,
} from '../game/types';
import { GAME_MODES, VEHICLE_ORDER, VEHICLE_SPECS } from '../game/vehiclesData';
import { ROAD_NODES } from '../game/ibbGeo';

interface GarageModalProps {
  save: SaveData;
  onClose: () => void;
  onSelectVehicle: (id: VehicleId) => void;
  onBuyVehicle: (id: VehicleId) => void;
  onSelectColor: (id: VehicleId, color: string) => void;
  onSetTransmission: (mode: TransmissionMode) => void;
}

export function GarageModal({
  save,
  onClose,
  onSelectVehicle,
  onBuyVehicle,
  onSelectColor,
  onSetTransmission,
}: GarageModalProps) {
  const currentSpec = VEHICLE_SPECS[save.selectedVehicle];
  const activeColor = save.vehicleColors[save.selectedVehicle] || currentSpec.defaultColor;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#121a15] border border-[#d9ab43]/35 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-xl font-extrabold text-[#f4efe4]">مرآب سيارات مدينة إب</h2>
            <p className="text-xs text-[#aeb8b1]">
              الرصيد المتاح: <span className="font-mono-num text-[#f4c44e] font-bold">{save.cash.toLocaleString('en-US')} ر</span>
              {' · '}
              الناقل:{' '}
              <span className="text-[#f4efe4] font-semibold">
                {save.transmission === 'auto' ? 'أوتوماتيك' : 'عادي (Q/E)'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المرآب"
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/8 hover:bg-white/16 text-[#f4efe4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto ibb-scroll space-y-5">
          {/* Active Vehicle Paint & Transmission Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-[#aeb8b1]">لون {currentSpec.nameAr}:</span>
              <div className="flex items-center gap-2">
                {currentSpec.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`لون ${c}`}
                    onClick={() => onSelectColor(currentSpec.id, c)}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${
                      activeColor === c ? 'border-[#f4c44e] scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-white/6 rounded-lg">
              <button
                type="button"
                onClick={() => onSetTransmission('auto')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                  save.transmission === 'auto' ? 'bg-[#d9ab43] text-[#111712]' : 'text-[#d4dbd5]'
                }`}
              >
                أوتوماتيك
              </button>
              <button
                type="button"
                onClick={() => onSetTransmission('manual')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                  save.transmission === 'manual' ? 'bg-[#d9ab43] text-[#111712]' : 'text-[#d4dbd5]'
                }`}
              >
                عادي (Q / E)
              </button>
            </div>
          </div>

          {/* 8 Yemeni Vehicles Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {VEHICLE_ORDER.map((id) => {
              const v = VEHICLE_SPECS[id];
              const unlocked = save.unlockedVehicles.includes(id);
              const selected = save.selectedVehicle === id;
              const swatch = save.vehicleColors[id] || v.defaultColor;
              return (
                <div
                  key={id}
                  className={`flex flex-col justify-between p-3.5 rounded-lg border transition-colors ${
                    selected
                      ? 'bg-[#1a2920] border-[#d9ab43]'
                      : 'bg-[#16201a] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="w-5 h-5 rounded-full border border-white/30 shrink-0" style={{ backgroundColor: swatch }} />
                      <span className="text-[11px] text-[#aeb8b1]">{v.categoryAr}</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#f4efe4]">{v.nameAr}</h3>
                    <div className="text-[11px] text-[#9aa59d] mb-3">{v.nameEn}</div>
                    <div className="space-y-1 text-[11px] font-mono-num text-[#cbd2cd]">
                      <div className="flex justify-between">
                        <span>السرعة</span>
                        <span>{v.maxSpeedKmh} كم/س</span>
                      </div>
                      <div className="flex justify-between">
                        <span>الخزان</span>
                        <span>{v.fuelCapacity} لتر</span>
                      </div>
                      <div className="flex justify-between">
                        <span>الوزن</span>
                        <span>{v.mass} كجم</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3.5">
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectVehicle(id)}
                        className={`w-full py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          selected
                            ? 'bg-[#2c8c58] text-white'
                            : 'bg-white/10 hover:bg-[#d9ab43] hover:text-[#111712] text-[#f4efe4]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                        <span>{selected ? 'مختارة حالياً' : 'اختيار'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={save.cash < v.price}
                        onClick={() => onBuyVehicle(id)}
                        className={`w-full py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 ${
                          save.cash >= v.price
                            ? 'bg-[#d9ab43] hover:bg-[#e5b850] text-[#111712] cursor-pointer'
                            : 'bg-white/6 text-white/40 cursor-not-allowed'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span className="font-mono-num">شراء · {v.price.toLocaleString('en-US')} ر</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ModesModalProps {
  mpStatus?: MultiplayerSnapshot;
  onClose: () => void;
  onStartMode: (modeId: GameModeId) => void;
  onStartCustomRoute?: (nodeIds: string[]) => void;
  onJoinRoom?: (roomCode: string, playerName: string) => void;
  onLeaveRoom?: () => void;
  onStartMpRace?: () => void;
}

interface ServerRoomSummary {
  code: string;
  players: number;
  status: string;
  hostName: string;
}

interface LeaderboardRow {
  playerName: string;
  vehicleId: string;
  roomCode: string;
  durationSec: number;
}

export function ModesModal({
  mpStatus,
  onClose,
  onStartMode,
  onStartCustomRoute,
  onJoinRoom,
  onLeaveRoom,
  onStartMpRace,
}: ModesModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [roomInput, setRoomInput] = useState(mpStatus?.roomCode || 'IBB-TAIZ');
  const [nameInput, setNameInput] = useState('سائق إب');
  const [serverRooms, setServerRooms] = useState<ServerRoomSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [customNodes, setCustomNodes] = useState<string[]>(['mashannah', 'taiz_south', 'old_city_gate']);

  useEffect(() => {
    fetch('/api/mp/rooms')
      .then((r) => (r.ok ? r.json() : { rooms: [] }))
      .then((d) => setServerRooms(Array.isArray(d.rooms) ? d.rooms : []))
      .catch(() => setServerRooms([]));
    fetch('/api/mp/leaderboard')
      .then((r) => (r.ok ? r.json() : { leaderboard: [] }))
      .then((d) => setLeaderboard(Array.isArray(d.leaderboard) ? d.leaderboard.slice(0, 5) : []))
      .catch(() => setLeaderboard([]));
  }, [mpStatus?.connected, mpStatus?.playerCount]);

  const toggleCustomNode = (id: string) => {
    setCustomNodes((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 6 ? [...prev, id] : prev
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#121a15] border border-[#d9ab43]/35 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-xl font-extrabold text-[#f4efe4]">أنماط اللعب والغرف المباشرة في إب</h2>
            <p className="text-xs text-[#aeb8b1]">اختر مهمة أو انضم لغرفة WebSocket حقيقية مع سائقين آخرين</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الأنماط"
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/8 hover:bg-white/16 text-[#f4efe4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto ibb-scroll space-y-5">
          {/* Live WebSocket Multiplayer Room Panel */}
          <div className="p-4 rounded-lg bg-[#142329] border border-[#38bdf8]/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#38bdf8]" />
                <h3 className="text-sm font-bold text-[#f4efe4]">اللعب الجماعي المباشر (خادم WebSocket حقيقي)</h3>
              </div>
              {mpStatus?.connected && (
                <span className="font-mono-num text-xs text-[#38bdf8]">
                  متصل · {mpStatus.roomCode} · {mpStatus.playerCount} لاعب
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="اسم السائق"
                maxLength={24}
                className="px-3 py-2 rounded-md bg-black/35 border border-white/15 text-xs text-[#f4efe4] outline-none"
              />
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                placeholder="رمز الغرفة (مثال IBB-TAIZ)"
                maxLength={12}
                className="px-3 py-2 rounded-md bg-black/35 border border-white/15 text-xs font-mono-num text-[#f4efe4] outline-none"
              />
              <div className="flex gap-1.5">
                {mpStatus?.connected ? (
                  <>
                    {mpStatus.hostId === mpStatus.selfId && onStartMpRace && (
                      <button
                        type="button"
                        onClick={onStartMpRace}
                        className="flex-1 py-2 rounded-md bg-[#2c8c58] hover:bg-[#34a266] text-white text-xs font-bold cursor-pointer"
                      >
                        بدء السباق
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onLeaveRoom?.()}
                      className="flex-1 py-2 rounded-md bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      مغادرة
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onJoinRoom?.(roomInput, nameInput)}
                    className="flex-1 py-2 rounded-md bg-[#2a86b3] hover:bg-[#339dd1] text-white text-xs font-bold cursor-pointer"
                  >
                    دخول / إنشاء غرفة
                  </button>
                )}
              </div>
            </div>
            {mpStatus?.roomCode && (
              <div className="flex items-center justify-between text-[11px] text-[#b7c1b9]">
                <span>رمز الغرفة الحالي: <strong className="font-mono-num text-[#8fc4e8]">{mpStatus.roomCode}</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(mpStatus.roomCode || '').catch(() => {});
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1800);
                  }}
                  className="flex items-center gap-1 text-[#d9ab43] cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedCode ? 'تم النسخ' : 'نسخ الرمز'}</span>
                </button>
              </div>
            )}
            {serverRooms.length > 0 && (
              <div className="flex flex-wrap gap-2 text-[11px]">
                {serverRooms.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => {
                      setRoomInput(r.code);
                      onJoinRoom?.(r.code, nameInput);
                    }}
                    className="px-2.5 py-1 rounded bg-white/8 hover:bg-[#38bdf8]/25 border border-white/10 text-[#e5e2d9] font-mono-num cursor-pointer"
                  >
                    {r.code} ({r.players})
                  </button>
                ))}
              </div>
            )}
            {leaderboard.length > 0 && (
              <div className="pt-2 border-t border-white/10 text-[11px] text-[#cbd2cd] space-y-1">
                <div className="font-bold text-[#f4c44e]">أفضل أوقات الخادم المسجلة:</div>
                {leaderboard.map((row, i) => (
                  <div key={`${row.roomCode}-${i}`} className="flex justify-between font-mono-num">
                    <span>#{i + 1} {row.playerName}</span>
                    <span>{row.durationSec.toFixed(1)} ث</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {GAME_MODES.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between p-4 rounded-lg bg-[#16201a] border border-white/10 hover:border-[#d9ab43]/55 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-sm font-bold text-[#f4efe4]">{m.titleAr}</h3>
                    {m.rewardBase > 0 && (
                      <span className="font-mono-num text-xs font-bold text-[#f4c44e]">
                        +{m.rewardBase} ر
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#b7c1b9] leading-relaxed">{m.shortDescAr}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartMode(m.id)}
                  className="mt-4 w-full py-2 rounded-md bg-[#2c8c58] hover:bg-[#34a266] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>ابدأ</span>
                </button>
              </div>
            ))}
          </div>

          {/* Interactive Custom Race Route Builder */}
          {onStartCustomRoute && (
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#f4c44e]">منشئ مسارات السباق داخل إب (اختر ٢ إلى ٦ نقاط)</h3>
                  <p className="text-xs text-[#aeb8b1]">
                    النقاط المختارة: <span className="font-mono-num text-[#f4efe4]">{customNodes.length}</span> / 6
                  </p>
                </div>
                <button
                  type="button"
                  disabled={customNodes.length < 2}
                  onClick={() => onStartCustomRoute(customNodes)}
                  className={`px-4 py-2 rounded-md text-xs font-extrabold cursor-pointer ${
                    customNodes.length >= 2
                      ? 'bg-[#d9ab43] hover:bg-[#e5b850] text-[#111712]'
                      : 'bg-white/10 text-white/40 cursor-not-allowed'
                  }`}
                >
                  انطلاق في المسار المخصص
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {ROAD_NODES.slice(0, 12).map((n) => {
                  const orderIdx = customNodes.indexOf(n.id);
                  const active = orderIdx >= 0;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => toggleCustomNode(n.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#2c8c58]/35 border-[#56c485] text-[#f4efe4]'
                          : 'bg-white/5 border-white/12 text-[#b7c1b9] hover:border-white/30'
                      }`}
                    >
                      {active ? `${orderIdx + 1}. ` : ''}{n.nameAr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface PauseSettingsModalProps {
  save: SaveData;
  weather: WeatherMode;
  timeOfDay: TimeOfDay;
  onResume: () => void;
  onTitle: () => void;
  onRestart: () => void;
  onChangeWeather: (w: WeatherMode) => void;
  onChangeTime: (t: TimeOfDay) => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeAudio: (master: number, engine: number, muted: boolean) => void;
  onChangeTouch: (mode: 'auto' | 'on' | 'off') => void;
  onResetSave: () => void;
}

export function PauseSettingsModal({
  save,
  weather,
  timeOfDay,
  onResume,
  onTitle,
  onRestart,
  onChangeWeather,
  onChangeTime,
  onChangeQuality,
  onChangeAudio,
  onChangeTouch,
  onResetSave,
}: PauseSettingsModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-[#121a15] border border-[#d9ab43]/35 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-xl font-extrabold text-[#f4efe4]">الإعدادات وإيقاف مؤقت</h2>
          <button
            type="button"
            onClick={onResume}
            aria-label="متابعة اللعب"
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/8 hover:bg-white/16 text-[#f4efe4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto ibb-scroll space-y-5 text-sm">
          {/* Weather */}
          <div>
            <div className="text-xs font-bold text-[#aeb8b1] mb-2">حالة الطقس في إب</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['clear', 'صحو'],
                  ['mist', 'ضباب جبلي'],
                  ['overcast', 'غائم'],
                  ['rain_fog', 'مطر وضباب'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeWeather(val)}
                  className={`py-2 rounded-md text-xs font-bold cursor-pointer ${
                    weather === val ? 'bg-[#d9ab43] text-[#111712]' : 'bg-white/8 text-[#e5e2d9]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Time of day */}
          <div>
            <div className="text-xs font-bold text-[#aeb8b1] mb-2">الوقت والإضاءة</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['morning', 'صباح'],
                  ['noon', 'ظهيرة'],
                  ['sunset', 'غروب'],
                  ['night', 'ليل'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeTime(val)}
                  className={`py-2 rounded-md text-xs font-bold cursor-pointer ${
                    timeOfDay === val ? 'bg-[#d9ab43] text-[#111712]' : 'bg-white/8 text-[#e5e2d9]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="text-xs font-bold text-[#aeb8b1] mb-2">جودة الرسومات (PC / الجوال)</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['low', 'Performance · أداء'],
                  ['medium', 'Balanced · متوازن'],
                  ['ultra', 'Ultra · فائق'],
                ] as const
              ).map(([val, label]) => {
                const isSelected =
                  save.graphicsQuality === val || (val === 'medium' && save.graphicsQuality === 'high');
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeQuality(val)}
                    className={`py-2 rounded-md text-xs font-bold cursor-pointer ${
                      isSelected ? 'bg-[#2c8c58] text-white' : 'bg-white/8 text-[#e5e2d9]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audio Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <div className="flex justify-between text-xs text-[#cbd2cd]">
                <span>الصوت العام</span>
                <span className="font-mono-num">{Math.round(save.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={save.masterVolume}
                onChange={(e) => onChangeAudio(Number(e.target.value), save.engineVolume, save.muted)}
                className="w-full accent-[#d9ab43]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-xs text-[#cbd2cd]">
                <span>صوت المحرك</span>
                <span className="font-mono-num">{Math.round(save.engineVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={save.engineVolume}
                onChange={(e) => onChangeAudio(save.masterVolume, Number(e.target.value), save.muted)}
                className="w-full accent-[#d9ab43]"
              />
            </label>
          </div>

          {/* Touch Controls Preference */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#aeb8b1]">أزرار اللمس على الشاشة</span>
            <div className="flex items-center gap-1 p-1 bg-white/6 rounded-lg">
              {(
                [
                  ['auto', 'تلقائي'],
                  ['on', 'إظهار'],
                  ['off', 'إخفاء'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeTouch(val)}
                  className={`px-2.5 py-1 text-xs font-bold rounded cursor-pointer ${
                    save.showTouchControls === val ? 'bg-[#d9ab43] text-[#111712]' : 'text-[#d4dbd5]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Saved Progress Stats */}
          <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs text-[#b7c1b9]">
            <span className="font-mono-num">
              المسافة الكلية: {save.totalDistanceKm.toFixed(1)} كم · المهام: {save.missionsCompleted}
            </span>
            <button
              type="button"
              onClick={onResetSave}
              className="flex items-center gap-1 text-red-400 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح الحفظ</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onResume}
              className="flex-1 py-2.5 rounded-lg bg-[#d9ab43] hover:bg-[#e5b850] text-[#111712] font-extrabold text-sm cursor-pointer"
            >
              متابعة القيادة
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-[#f4efe4] font-bold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-[#f4efe4] font-bold text-sm cursor-pointer"
            >
              الرئيسية
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface MissionResultModalProps {
  summary: MissionSummary;
  onRetry: () => void;
  onFreeRoam: () => void;
}

export function MissionResultModal({ summary, onRetry, onFreeRoam }: MissionResultModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md bg-[#121a15] border border-[#d9ab43]/45 rounded-xl p-6 text-center space-y-5">
        <div>
          <p className="text-xs text-[#aeb8b1]">{summary.modeTitleAr}</p>
          <h2 className={`text-2xl font-extrabold mt-1 ${summary.success ? 'text-[#56c485]' : 'text-red-400'}`}>
            {summary.headlineAr}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/10">
          <div>
            <div className="text-[11px] text-[#aeb8b1]">المكسب</div>
            <div className="font-mono-num text-lg font-bold text-[#f4c44e]">+{summary.earnings}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#aeb8b1]">المسافة</div>
            <div className="font-mono-num text-lg font-bold text-[#f4efe4]">{summary.distanceKm} كم</div>
          </div>
          <div>
            <div className="text-[11px] text-[#aeb8b1]">الضرر</div>
            <div className="font-mono-num text-lg font-bold text-[#f4efe4]">{summary.damagePercent}%</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="flex-1 py-2.5 rounded-lg bg-[#d9ab43] hover:bg-[#e5b850] text-[#111712] font-extrabold text-sm cursor-pointer"
          >
            إعادة المهمة
          </button>
          <button
            type="button"
            onClick={onFreeRoam}
            className="flex-1 py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-[#f4efe4] font-bold text-sm cursor-pointer"
          >
            تجول حر
          </button>
        </div>
      </div>
    </div>
  );
}
