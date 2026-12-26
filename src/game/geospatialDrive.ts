import type { TransmissionMode, VehicleSpec } from './types';

export type G3DLandmarkId = 'center' | 'taiz' | 'ring' | 'university' | 'baadan';

export interface G3DLandmark {
  id: G3DLandmarkId;
  nameAr: string;
  nameEn: string;
  lat: number;
  lon: number;
  fallbackHeightM: number; // Approx WGS84 ellipsoid height in meters for Ibb highlands
  headingDeg: number; // Compass heading: 0=North, 90=East, 180=South, 270=West
  descriptionAr: string;
}

export const IBB_G3D_LANDMARKS: Record<G3DLandmarkId, G3DLandmark> = {
  center: {
    id: 'center',
    nameAr: 'مركز مدينة إب',
    nameEn: 'Ibb City Center',
    lat: 13.9667,
    lon: 44.1667,
    fallbackHeightM: 2040,
    headingDeg: 90,
    descriptionAr: 'وسط المدينة - شارع العدين وجولة المشنة',
  },
  taiz: {
    id: 'taiz',
    nameAr: 'شارع تعز',
    nameEn: 'Taiz Street',
    lat: 13.9541,
    lon: 44.1792,
    fallbackHeightM: 1995,
    headingDeg: 350,
    descriptionAr: 'المحور التجاري الجنوبي الرئيسي (المرحلة 01)',
  },
  ring: {
    id: 'ring',
    nameAr: 'الدائري الغربي',
    nameEn: 'Ibb Ring Road',
    lat: 13.9662,
    lon: 44.1562,
    fallbackHeightM: 2015,
    headingDeg: 175,
    descriptionAr: 'خط الدائري الغربي (القطاع التجريبي 01)',
  },
  university: {
    id: 'university',
    nameAr: 'جامعة إب',
    nameEn: 'Ibb University',
    lat: 13.96071,
    lon: 44.17248,
    fallbackHeightM: 2010,
    headingDeg: 120,
    descriptionAr: 'الحرم الجامعي الرئيسي وسط إب',
  },
  baadan: {
    id: 'baadan',
    nameAr: 'جبل بعدان',
    nameEn: "Jabal Ba'dan",
    lat: 13.968,
    lon: 44.205,
    fallbackHeightM: 2680,
    headingDeg: 265,
    descriptionAr: 'المنعطفات الجبلية المطلة على مدينة إب',
  },
};

export const IBB_G3D_LANDMARK_LIST: G3DLandmark[] = [
  IBB_G3D_LANDMARKS.center,
  IBB_G3D_LANDMARKS.taiz,
  IBB_G3D_LANDMARKS.ring,
  IBB_G3D_LANDMARKS.university,
  IBB_G3D_LANDMARKS.baadan,
];

export interface GeoDriveState {
  lat: number;
  lon: number;
  heightM: number;
  headingRad: number; // Compass radians: 0=North, +PI/2=East, PI=South, -PI/2=West
  speedMs: number;
  steerAngle: number;
  gear: number; // -1=R, 0=N, 1..topGear
  rpm: number;
  driveMode: '4H' | '4L';
  slopeRad: number;
  pitchRad: number;
  rollRad: number;
  odometerKm: number;
  absActive: boolean;
  tcsActive: boolean;
}

export interface GeoDriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1=left, +1=right
  handbrake: boolean;
  shiftUp?: boolean;
  shiftDown?: boolean;
}

const GRAVITY = 9.81;
const METERS_PER_DEG_LAT = 111320;

export function createInitialGeoDriveState(landmark: G3DLandmark): GeoDriveState {
  return {
    lat: landmark.lat,
    lon: landmark.lon,
    heightM: landmark.fallbackHeightM,
    headingRad: (landmark.headingDeg * Math.PI) / 180,
    speedMs: 0,
    steerAngle: 0,
    gear: 1,
    rpm: 850,
    driveMode: '4H',
    slopeRad: 0,
    pitchRad: 0,
    rollRad: 0,
    odometerKm: 0,
    absActive: false,
    tcsActive: false,
  };
}

export function enuDeltaToWgs84(
  lat: number,
  lon: number,
  eastM: number,
  northM: number
): { lat: number; lon: number } {
  const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  return {
    lat: lat + northM / METERS_PER_DEG_LAT,
    lon: lon + eastM / (METERS_PER_DEG_LAT * cosLat),
  };
}

export function offsetWgs84(
  lat: number,
  lon: number,
  bearingRad: number,
  distanceM: number
): { lat: number; lon: number } {
  return enuDeltaToWgs84(lat, lon, Math.sin(bearingRad) * distanceM, Math.cos(bearingRad) * distanceM);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function stepGeoDrivePhysics(
  state: GeoDriveState,
  input: GeoDriveInput,
  spec: VehicleSpec,
  transmission: TransmissionMode,
  rawDt: number
): void {
  const dt = clamp(rawDt, 0.001, 0.05);
  const absSpeed = Math.abs(state.speedMs);
  const speedKmh = state.speedMs * 3.6;

  // Speed-sensitive steering (left = negative compass yaw delta, right = positive)
  const maxSteer = 0.56 / (1 + absSpeed * 0.042);
  const steerLerp = 1 - Math.exp(-9.5 * dt);
  state.steerAngle += (clamp(input.steer, -1, 1) * maxSteer - state.steerAngle) * steerLerp;

  // Manual gear shifts
  if (transmission === 'manual') {
    if (input.shiftUp && state.gear < spec.topGear) {
      state.gear = state.gear === -1 ? 0 : state.gear + 1;
    }
    if (input.shiftDown && state.gear > -1) {
      state.gear = state.gear - 1;
    }
  }

  const isLowRange = Boolean(spec.is4wd) && state.driveMode === '4L';
  const lowRangeMul = isLowRange ? 2.15 : 1.0;
  const maxSpeedMs = (spec.maxSpeedKmh / 3.6) * (isLowRange ? 0.42 : 1.0);
  const peakRpm = spec.peakTorqueRpm || 3200;
  const torqueNorm = (state.rpm - peakRpm) / 2800;
  const torqueMul = clamp(1.0 - 0.36 * torqueNorm * torqueNorm, 0.58, 1.0);

  const gearRatioFactor = (g: number): number => {
    if (g === -1) return 1.48 * lowRangeMul;
    if (spec.gearRatios && spec.gearRatios.length > 0) {
      const idx = clamp(g - 1, 0, spec.gearRatios.length - 1);
      return clamp((spec.gearRatios[idx] / 2.35) * lowRangeMul, 0.58, 3.6);
    }
    return 1.0 * lowRangeMul;
  };

  let driveForce = 0;
  let brakeForce = 0;
  state.absActive = false;
  state.tcsActive = false;

  if (transmission === 'auto') {
    if (input.brake > 0 && state.speedMs <= 0.6) {
      state.gear = -1;
      driveForce = -spec.engineForce * 0.5 * input.brake * torqueMul;
    } else if (input.brake > 0 && state.speedMs > 0.6) {
      brakeForce = spec.brakeForce * input.brake;
    } else if (input.throttle > 0 && state.speedMs < -0.6) {
      brakeForce = spec.brakeForce * input.throttle;
    } else {
      const scaledKmh = isLowRange ? Math.abs(speedKmh) * 2.1 : Math.abs(speedKmh);
      state.gear = scaledKmh < 1.5 ? 1 : clamp(Math.floor(scaledKmh / (165 / spec.topGear)) + 1, 1, spec.topGear);
      if (input.throttle > 0) {
        driveForce = spec.engineForce * input.throttle * gearRatioFactor(state.gear) * torqueMul;
      }
    }
  } else {
    if (state.gear === -1 && input.throttle > 0) {
      driveForce = -spec.engineForce * 0.55 * input.throttle * torqueMul;
    } else if (state.gear > 0 && input.throttle > 0) {
      driveForce = spec.engineForce * input.throttle * gearRatioFactor(state.gear) * torqueMul;
    }
    if (input.brake > 0) {
      brakeForce = spec.brakeForce * input.brake;
    }
  }

  if (input.handbrake) {
    brakeForce = Math.max(brakeForce, spec.brakeForce * 0.85);
  }

  const maxTireTraction = spec.mass * GRAVITY * 0.96 * (spec.is4wd ? (isLowRange ? 1.24 : 1.12) : 1.0);
  if (Math.abs(driveForce) > maxTireTraction * 1.12 && absSpeed < 18) {
    state.tcsActive = true;
    driveForce = Math.sign(driveForce) * maxTireTraction * 1.04;
  }
  if (brakeForce > maxTireTraction * 0.88 && absSpeed > 4.5) {
    state.absActive = true;
    brakeForce = Math.min(brakeForce, maxTireTraction * 1.05);
  }

  const aeroDrag = 0.42 * state.speedMs * absSpeed;
  const rollingRes = 0.015 * spec.mass * GRAVITY * Math.sign(state.speedMs);
  const gravitySlope = -spec.mass * GRAVITY * Math.sin(clamp(state.slopeRad, -0.35, 0.35));

  let netForce = driveForce + gravitySlope - aeroDrag - (absSpeed > 0.05 ? rollingRes : 0);
  if (brakeForce > 0 && absSpeed > 0.04) {
    netForce -= Math.sign(state.speedMs) * brakeForce;
  } else if (brakeForce > 0 && absSpeed <= 0.04 && Math.abs(driveForce) < 10) {
    state.speedMs = 0;
  }

  const prevSpeed = state.speedMs;
  state.speedMs += (netForce / spec.mass) * dt;
  if (brakeForce > 0 && prevSpeed !== 0 && Math.sign(prevSpeed) !== Math.sign(state.speedMs) && Math.abs(driveForce) < 10) {
    state.speedMs = 0;
  }
  if (state.speedMs > maxSpeedMs) {
    state.speedMs += (maxSpeedMs - state.speedMs) * (1 - Math.exp(-4 * dt));
  } else if (state.speedMs < -maxSpeedMs * 0.28) {
    state.speedMs = -maxSpeedMs * 0.28;
  }

  // Bicycle kinematics in compass radians
  if (Math.abs(state.speedMs) > 0.12) {
    const yawRate = (state.speedMs * Math.tan(state.steerAngle)) / spec.wheelBase * (input.handbrake ? 1.4 : 1.0);
    state.headingRad = (state.headingRad + yawRate * dt + Math.PI * 2) % (Math.PI * 2);
  }

  const distM = state.speedMs * dt;
  const eastM = Math.sin(state.headingRad) * distM;
  const northM = Math.cos(state.headingRad) * distM;
  const next = enuDeltaToWgs84(state.lat, state.lon, eastM, northM);
  state.lat = next.lat;
  state.lon = next.lon;
  state.odometerKm += Math.abs(distM) / 1000;

  // RPM & suspension weight transfer
  const activeGear = Math.max(1, Math.abs(state.gear || 1));
  const gearMaxMs = (maxSpeedMs / spec.topGear) * activeGear * 1.08;
  const speedRatio = clamp(Math.abs(state.speedMs) / Math.max(6, gearMaxMs), 0, 1.05);
  const targetRpm = state.gear === 0 ? 900 + input.throttle * 4500 : 880 + speedRatio * 5450 + input.throttle * 420;
  state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-10 * dt));

  const accel = (state.speedMs - prevSpeed) / dt;
  state.pitchRad += (clamp(-accel * 0.008, -0.07, 0.07) - state.pitchRad) * (1 - Math.exp(-8 * dt));
  state.rollRad += (clamp(state.steerAngle * state.speedMs * 0.01, -0.08, 0.08) - state.rollRad) * (1 - Math.exp(-8 * dt));
}
