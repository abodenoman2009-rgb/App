export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type ModalPanel = 'none' | 'garage' | 'modes' | 'settings';

export type CameraMode = 'chase' | 'cockpit' | 'driver' | 'orbit' | 'side';

export type TransmissionMode = 'auto' | 'manual';

export type WeatherMode = 'clear' | 'rain_fog' | 'mist' | 'overcast';

export type TimeOfDay = 'morning' | 'noon' | 'sunset' | 'night';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type Language = 'ar' | 'en';

export type VehicleId =
  | 'land_cruiser_2006'
  | 'land_cruiser'
  | 'hilux'
  | 'corolla'
  | 'camry'
  | 'accent'
  | 'yemeni_taxi'
  | 'minibus'
  | 'cargo_truck';

export type GameModeId =
  | 'free_roam'
  | 'taxi'
  | 'passengers'
  | 'cargo'
  | 'mountain'
  | 'street_race'
  | 'custom_race'
  | 'night_drive'
  | 'rain_fog'
  | 'multiplayer';

export interface VehicleSpec {
  id: VehicleId;
  nameAr: string;
  nameEn: string;
  categoryAr: string;
  bodyStyle: 'suv' | 'pickup' | 'sedan' | 'taxi' | 'minibus' | 'truck';
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelBase: number;
  mass: number;
  maxSpeedKmh: number;
  engineForce: number;
  brakeForce: number;
  grip: number;
  fuelCapacity: number;
  fuelConsumptionRate: number;
  price: number;
  defaultColor: string;
  colors: string[];
  accentColor: string;
  topGear: number;
  is4wd?: boolean;
  gearRatios?: number[];
  finalDrive?: number;
  peakTorqueNm?: number;
  peakTorqueRpm?: number;
  driverEyeOffset: [number, number, number];
  cockpitCamOffset: [number, number, number];
  chaseDistance: number;
  chaseHeight: number;
}

export interface GameModeSpec {
  id: GameModeId;
  titleAr: string;
  shortDescAr: string;
  rewardBase: number;
  defaultTime: TimeOfDay;
  defaultWeather: WeatherMode;
  recommendedVehicle?: VehicleId;
  hasTimer?: boolean;
  timeLimitSec?: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface RoadNode {
  id: string;
  nameAr: string;
  x: number;
  z: number;
  y: number;
  lat: number;
  lon: number;
  isRoundabout?: boolean;
  radius?: number;
}

export interface RoadSegment {
  id: string;
  nameAr: string;
  width: number;
  type: 'avenue' | 'ring' | 'mountain' | 'old_city' | 'highway';
  points: Array<{ x: number; z: number; y: number }>;
  lanes: number;
  speedLimitKmh: number;
  hasGuardrail?: boolean;
  isBridge?: boolean;
}

export interface LandmarkDef {
  id: string;
  nameAr: string;
  type: 'mosque' | 'market' | 'stadium' | 'university' | 'roundabout' | 'old_city' | 'summit' | 'fuel';
  x: number;
  z: number;
  y: number;
  radius: number;
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  style: 'yemeni_tower' | 'commercial' | 'villa' | 'mosque' | 'market_stall' | 'stadium' | 'university';
  colorHex: string;
  accentHex: string;
  floors: number;
}

export interface PhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 faces -Z (North)
  speed: number; // m/s forward signed
  lateralSpeed: number; // m/s slip
  steerAngle: number; // radians
  wheelRotation: number; // radians
  rpm: number; // 800..7000
  gear: number; // -1 = R, 0 = N, 1..topGear
  fuel: number; // 0..100 %
  damage: number; // 0..100 %
  absActive: boolean;
  tcsActive: boolean;
  drifting: boolean;
  slope: number; // pitch radians
  roll: number; // body roll radians
  pitch: number; // body squat/dive radians
  suspensionHeave: number; // vertical suspension spring offset (m)
  driveMode: '4H' | '4L' | '2H';
  odometerKm: number;
  grounded: boolean;
  headlightsOn: boolean;
  handbrake: boolean;
  hornActive: boolean;
  braking: boolean;
  reversing: boolean;
  throttle: number;
  lastImpact: number;
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  horn: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
  touchThrottle: number; // 0..1
  touchBrake: number; // 0..1
  touchSteer: number; // -1..1
}

export interface MissionCheckpoint {
  id: string;
  labelAr: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  kind: 'pickup' | 'dropoff' | 'climb' | 'race';
}

export interface ActiveMissionState {
  modeId: GameModeId;
  active: boolean;
  phase: 'pickup' | 'transit' | 'race' | 'climb';
  checkpoints: MissionCheckpoint[];
  currentIndex: number;
  totalCheckpoints: number;
  timeRemainingSec: number | null;
  elapsedSec: number;
  distanceDrivenKm: number;
  fareEarned: number;
  damagePenalty: number;
  passengerNameAr?: string;
  cargoNameAr?: string;
  statusTextAr: string;
  completed: boolean;
  failed: boolean;
  bestLapSec?: number;
  position?: number;
  totalRacers?: number;
  roomCode?: string;
}

export interface MissionSummary {
  modeId: GameModeId;
  modeTitleAr: string;
  success: boolean;
  earnings: number;
  distanceKm: number;
  durationSec: number;
  damagePercent: number;
  position?: number;
  headlineAr: string;
}

export interface SaveData {
  cash: number;
  totalDistanceKm: number;
  missionsCompleted: number;
  selectedVehicle: VehicleId;
  vehicleColors: Partial<Record<VehicleId, string>>;
  unlockedVehicles: VehicleId[];
  transmission: TransmissionMode;
  graphicsQuality: GraphicsQuality;
  masterVolume: number;
  engineVolume: number;
  muted: boolean;
  showTouchControls: 'auto' | 'on' | 'off';
  language?: Language;
  bestRaceSec: number | null;
  bestClimbSec: number | null;
}

export interface HudSnapshot {
  speedKmh: number;
  rpm: number;
  gear: number;
  fuel: number;
  damage: number;
  odometerKm: number;
  cash: number;
  absActive: boolean;
  tcsActive: boolean;
  drifting: boolean;
  headlightsOn: boolean;
  slopeDeg: number;
  elevationM: number;
  areaNameAr: string;
  cameraMode: CameraMode;
  transmission: TransmissionMode;
  driveMode: '4H' | '4L' | '2H';
  is4wdVehicle: boolean;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  activeMission: ActiveMissionState | null;
  checkpointDistanceM: number | null;
  fpsHint: number;
  trafficDots: Array<{ x: number; z: number; isRacer?: boolean; isRemotePlayer?: boolean }>;
  collisionFlash: number;
  refuelAvailable: boolean;
}
