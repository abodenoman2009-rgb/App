import type { SaveData, VehicleId } from './types';
import { VEHICLE_SPECS } from './vehiclesData';

const SAVE_KEY = 'ibb_city_drive_save_v1';

export const DEFAULT_SAVE: SaveData = {
  cash: 4500,
  totalDistanceKm: 0,
  missionsCompleted: 0,
  selectedVehicle: 'land_cruiser_2006',
  vehicleColors: {},
  unlockedVehicles: ['land_cruiser_2006', 'land_cruiser', 'hilux', 'yemeni_taxi', 'corolla', 'accent'],
  transmission: 'auto',
  graphicsQuality: 'medium',
  masterVolume: 0.7,
  engineVolume: 0.65,
  muted: false,
  showTouchControls: 'auto',
  language: 'ar',
  bestRaceSec: null,
  bestClimbSec: null,
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const validSelected: VehicleId =
      parsed.selectedVehicle && parsed.selectedVehicle in VEHICLE_SPECS
        ? parsed.selectedVehicle
        : DEFAULT_SAVE.selectedVehicle;
    const unlocked = Array.isArray(parsed.unlockedVehicles)
      ? Array.from(
          new Set<VehicleId>([
            ...DEFAULT_SAVE.unlockedVehicles,
            ...parsed.unlockedVehicles.filter((v): v is VehicleId => v in VEHICLE_SPECS),
          ])
        )
      : [...DEFAULT_SAVE.unlockedVehicles];
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      selectedVehicle: validSelected,
      unlockedVehicles: unlocked,
      cash: Number.isFinite(parsed.cash) ? Math.max(0, Math.round(parsed.cash!)) : DEFAULT_SAVE.cash,
      totalDistanceKm: Number.isFinite(parsed.totalDistanceKm) ? Math.max(0, parsed.totalDistanceKm!) : 0,
      missionsCompleted: Number.isFinite(parsed.missionsCompleted) ? Math.max(0, parsed.missionsCompleted!) : 0,
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}

export function resetSaveData(): SaveData {
  const fresh = { ...DEFAULT_SAVE, unlockedVehicles: [...DEFAULT_SAVE.unlockedVehicles] };
  persistSaveData(fresh);
  return fresh;
}
