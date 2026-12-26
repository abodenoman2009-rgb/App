import type { BuildingDef, InputState, PhysicsState, TransmissionMode, VehicleSpec, WeatherMode } from './types';
import { groundHeightAt, queryClosestRoad, WORLD_RADIUS } from './ibbGeo';

export const GRAVITY = 9.81;

export function createInitialPhysicsState(
  x = -62,
  z = 6.2,
  heading = -Math.PI / 2 // Faces East along Al-Odain Street right lane toward Al-Mashannah roundabout
): PhysicsState {
  const y = groundHeightAt(x, z);
  return {
    x,
    y,
    z,
    heading,
    speed: 0,
    lateralSpeed: 0,
    steerAngle: 0,
    wheelRotation: 0,
    rpm: 850,
    gear: 1,
    fuel: 92,
    damage: 0,
    absActive: false,
    tcsActive: false,
    drifting: false,
    slope: 0,
    roll: 0,
    pitch: 0,
    odometerKm: 0,
    grounded: true,
    headlightsOn: false,
    handbrake: false,
    hornActive: false,
    braking: false,
    reversing: false,
    throttle: 0,
    lastImpact: 0,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function getWeatherGripMultiplier(weather: WeatherMode): number {
  switch (weather) {
    case 'rain_fog':
      return 0.68;
    case 'mist':
      return 0.88;
    case 'overcast':
      return 0.94;
    default:
      return 1.0;
  }
}

export function computeAutoGear(speedKmh: number, topGear: number, reversing: boolean): number {
  if (reversing && speedKmh < 0.8) return -1;
  if (speedKmh < -0.5) return -1;
  const absSpd = Math.abs(speedKmh);
  if (absSpd < 1.5) return 1;
  const step = 165 / topGear;
  return clamp(Math.floor(absSpd / step) + 1, 1, topGear);
}

export interface StepResult {
  impactStrength: number; // 0..1
  collidedBuildingId?: string;
}

export function stepVehiclePhysics(
  state: PhysicsState,
  input: InputState,
  spec: VehicleSpec,
  transmission: TransmissionMode,
  weather: WeatherMode,
  rawDt: number,
  buildings: BuildingDef[]
): StepResult {
  const dt = clamp(rawDt, 0.001, 0.05);
  const weatherGrip = getWeatherGripMultiplier(weather);
  const roadInfo = queryClosestRoad(state.x, state.z);
  const offRoad = roadInfo.distance > 1.8;
  const surfaceGrip = weatherGrip * (offRoad ? 0.72 : 1.0);

  // Inputs
  const throttleIn = clamp(Math.max(input.throttle ? 1 : 0, input.touchThrottle), 0, 1);
  const brakeIn = clamp(Math.max(input.brake ? 1 : 0, input.touchBrake), 0, 1);
  let steerTarget = 0;
  if (input.left) steerTarget += 1;
  if (input.right) steerTarget -= 1;
  if (Math.abs(input.touchSteer) > 0.05) steerTarget = -input.touchSteer;
  steerTarget = clamp(steerTarget, -1, 1);

  state.handbrake = input.handbrake;
  state.hornActive = input.horn;
  state.throttle = throttleIn;

  // Steering speed falloff for stable highway driving
  const speedKmh = state.speed * 3.6;
  const absSpeed = Math.abs(state.speed);
  const maxSteer = 0.56 / (1 + absSpeed * 0.045);
  const steerLerp = 1 - Math.exp(-9.5 * dt);
  state.steerAngle += (steerTarget * maxSteer - state.steerAngle) * steerLerp;

  // Manual shifting
  if (transmission === 'manual') {
    if (input.shiftUp && state.gear < spec.topGear) {
      state.gear = state.gear === -1 ? 0 : state.gear + 1;
    }
    if (input.shiftDown && state.gear > -1) {
      state.gear = state.gear - 1;
    }
  }

  // Forward direction vector: heading 0 faces -Z (North)
  const fx = -Math.sin(state.heading);
  const fz = -Math.cos(state.heading);

  // Terrain slope along vehicle axis
  const yFront = groundHeightAt(state.x + fx * 2.2, state.z + fz * 2.2);
  const yBack = groundHeightAt(state.x - fx * 2.2, state.z - fz * 2.2);
  const slopeAngle = Math.atan2(yFront - yBack, 4.4);
  state.slope = state.slope + (slopeAngle - state.slope) * (1 - Math.exp(-10 * dt));

  // Fuel check
  const hasFuel = state.fuel > 0.05;
  const maxSpeedMs = (spec.maxSpeedKmh / 3.6) * (state.damage > 75 ? 0.72 : 1.0);

  // Determine reverse vs forward braking intent
  let driveForce = 0;
  let brakingForce = 0;
  state.braking = false;
  state.reversing = false;
  state.absActive = false;
  state.tcsActive = false;

  const isMovingForward = state.speed > 0.6;
  const isMovingReverse = state.speed < -0.6;

  if (transmission === 'auto') {
    if (brakeIn > 0 && !isMovingForward) {
      state.gear = -1;
      state.reversing = true;
      if (hasFuel) {
        driveForce = -spec.engineForce * 0.48 * brakeIn;
      }
    } else if (brakeIn > 0 && isMovingForward) {
      state.braking = true;
      brakingForce = spec.brakeForce * brakeIn;
    } else if (throttleIn > 0 && isMovingReverse) {
      state.braking = true;
      brakingForce = spec.brakeForce * throttleIn;
    } else {
      state.gear = computeAutoGear(speedKmh, spec.topGear, false);
      if (hasFuel && throttleIn > 0) {
        const gearRatio = 1 + (spec.topGear - Math.max(1, state.gear)) * 0.14;
        driveForce = spec.engineForce * throttleIn * gearRatio;
      }
    }
  } else {
    // Manual gear torque
    if (state.gear === -1) {
      state.reversing = true;
      if (hasFuel && throttleIn > 0) driveForce = -spec.engineForce * 0.5 * throttleIn;
      if (brakeIn > 0) {
        state.braking = true;
        brakingForce = spec.brakeForce * brakeIn;
      }
    } else if (state.gear === 0) {
      if (brakeIn > 0) {
        state.braking = true;
        brakingForce = spec.brakeForce * brakeIn;
      }
    } else {
      const idealGear = computeAutoGear(Math.max(0, speedKmh), spec.topGear, false);
      const mismatch = Math.abs(state.gear - idealGear);
      const eff = clamp(1 - mismatch * 0.22, 0.35, 1.05);
      if (hasFuel && throttleIn > 0) driveForce = spec.engineForce * throttleIn * eff;
      if (brakeIn > 0) {
        state.braking = true;
        brakingForce = spec.brakeForce * brakeIn;
      }
    }
  }

  // Handbrake locks rear slightly for mountain drifts / parking
  if (state.handbrake) {
    state.braking = true;
    brakingForce = Math.max(brakingForce, spec.brakeForce * 0.85);
  }

  // Traction Control (TCS) on steep wet roads
  const maxTireTraction = spec.mass * GRAVITY * 0.92 * surfaceGrip;
  if (Math.abs(driveForce) > maxTireTraction * 1.12 && absSpeed < 18) {
    state.tcsActive = true;
    driveForce = Math.sign(driveForce) * maxTireTraction * 1.04;
  }

  // ABS pulse modulation during hard braking on slippery roads
  if (brakingForce > maxTireTraction * 0.88 && absSpeed > 4.5) {
    state.absActive = true;
    // Modulate slightly so wheels retain steering authority
    brakingForce = Math.min(brakingForce, maxTireTraction * 1.05);
  }

  // Aerodynamic drag, rolling resistance, and gravity along Ibb's hills
  const aeroDrag = 0.42 * state.speed * absSpeed;
  const rollingRes = (offRoad ? 0.045 : 0.015) * spec.mass * GRAVITY * Math.sign(state.speed);
  const gravitySlopeForce = -spec.mass * GRAVITY * Math.sin(state.slope);

  let netForce = driveForce + gravitySlopeForce - aeroDrag - (absSpeed > 0.05 ? rollingRes : 0);

  if (brakingForce > 0 && absSpeed > 0.04) {
    netForce -= Math.sign(state.speed) * brakingForce;
  } else if (brakingForce > 0 && absSpeed <= 0.04 && Math.abs(driveForce) < 10) {
    state.speed = 0;
  }

  // Accelerate
  const prevSpeed = state.speed;
  state.speed += (netForce / spec.mass) * dt;

  // Prevent brake oscillation across zero
  if (brakingForce > 0 && prevSpeed !== 0 && Math.sign(prevSpeed) !== Math.sign(state.speed) && Math.abs(driveForce) < 10) {
    state.speed = 0;
  }

  // Soft rev limiter at vehicle top speed
  if (state.speed > maxSpeedMs) {
    state.speed += (maxSpeedMs - state.speed) * (1 - Math.exp(-4 * dt));
  } else if (state.speed < -maxSpeedMs * 0.28) {
    state.speed = -maxSpeedMs * 0.28;
  }

  // Turning / bicycle kinematics + lateral tire slip
  if (absSpeed > 0.12) {
    const turnRadiusFactor = Math.tan(state.steerAngle) / spec.wheelBase;
    const yawRate = state.speed * turnRadiusFactor * (state.handbrake ? 1.48 : 1.0);
    state.heading += yawRate * dt;

    // Lateral slip feeling (higher during rain or handbrake)
    const desiredLat = yawRate * state.speed * 0.18;
    const gripFactor = state.handbrake ? 2.2 : spec.grip * surfaceGrip;
    state.lateralSpeed += (desiredLat - state.lateralSpeed) * (1 - Math.exp(-gripFactor * dt));
  } else {
    state.lateralSpeed *= 0.8;
  }

  state.drifting = Math.abs(state.lateralSpeed) > 1.35 || (state.handbrake && absSpeed > 5.5);

  // Move in world XZ
  const nfx = -Math.sin(state.heading);
  const nfz = -Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  const dx = (nfx * state.speed + rightX * state.lateralSpeed * 0.45) * dt;
  const dz = (nfz * state.speed + rightZ * state.lateralSpeed * 0.45) * dt;

  state.x += dx;
  state.z += dz;

  // Natural perimeter boundary inside playable Ibb valley (never hit invisible indoor walls abruptly)
  const distOrigin = Math.hypot(state.x, state.z);
  if (distOrigin > WORLD_RADIUS - 12) {
    const nx = state.x / distOrigin;
    const nz = state.z / distOrigin;
    state.x = nx * (WORLD_RADIUS - 12);
    state.z = nz * (WORLD_RADIUS - 12);
    state.speed *= 0.55;
  }

  // Ground follow
  const targetY = groundHeightAt(state.x, state.z);
  state.y += (targetY - state.y) * (1 - Math.exp(-18 * dt));
  state.grounded = true;

  // Wheel rotation
  state.wheelRotation += (state.speed / spec.wheelRadius) * dt;

  // Odometer & fuel
  const movedM = Math.hypot(dx, dz);
  state.odometerKm += movedM / 1000;
  if (hasFuel) {
    const hillExtra = Math.max(0, Math.sin(state.slope)) * 1.4;
    const burn =
      (0.015 + throttleIn * spec.fuelConsumptionRate * 18 * (1 + hillExtra)) * (dt / 1.0) +
      (movedM / 1000) * 0.85;
    state.fuel = clamp(state.fuel - burn * 0.14, 0, 100);
  }

  // RPM calculation from speed and current gear
  const activeGear = Math.max(1, Math.abs(state.gear || 1));
  const gearMaxMs = (maxSpeedMs / spec.topGear) * activeGear * 1.08;
  const speedRatio = clamp(absSpeed / Math.max(6, gearMaxMs), 0, 1.05);
  const targetRpm = state.gear === 0 ? 900 + throttleIn * 4500 : 880 + speedRatio * 5450 + throttleIn * 420;
  state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-10 * dt));

  // Body pitch/roll weight transfer
  const accel = (state.speed - prevSpeed) / dt;
  const targetPitch = clamp(-accel * 0.0085, -0.075, 0.075);
  const targetRoll = clamp(state.steerAngle * state.speed * 0.011, -0.095, 0.095);
  state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-8 * dt));
  state.roll += (targetRoll - state.roll) * (1 - Math.exp(-8 * dt));

  // Collision checks against city buildings
  let impactStrength = 0;
  let collidedBuildingId: string | undefined;
  const carRadius = Math.max(spec.width * 0.56, 1.1);

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    // Quick broad-phase rejection
    const maxR = Math.max(b.width, b.depth) * 0.72 + carRadius;
    const rx = state.x - b.x;
    const rz = state.z - b.z;
    if (Math.abs(rx) > maxR || Math.abs(rz) > maxR) continue;

    // Transform into building local frame
    const cosR = Math.cos(-b.rotationY);
    const sinR = Math.sin(-b.rotationY);
    const lx = rx * cosR - rz * sinR;
    const lz = rx * sinR + rz * cosR;

    const hw = b.width * 0.5 + carRadius;
    const hd = b.depth * 0.5 + carRadius;
    if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
      const penX = hw - Math.abs(lx);
      const penZ = hd - Math.abs(lz);
      let pushLx = 0;
      let pushLz = 0;
      if (penX < penZ) {
        pushLx = lx >= 0 ? penX : -penX;
      } else {
        pushLz = lz >= 0 ? penZ : -penZ;
      }
      const cosF = Math.cos(b.rotationY);
      const sinF = Math.sin(b.rotationY);
      state.x += pushLx * cosF - pushLz * sinF;
      state.z += pushLx * sinF + pushLz * cosF;

      const hitSpeed = Math.abs(state.speed);
      if (hitSpeed > 2.2) {
        impactStrength = clamp(hitSpeed / 22, 0.15, 1.0);
        collidedBuildingId = b.id;
        state.damage = clamp(state.damage + impactStrength * 14, 0, 100);
        state.lastImpact = impactStrength;
      }
      state.speed *= -0.28;
      state.lateralSpeed *= 0.2;
      break;
    }
  }

  return { impactStrength, collidedBuildingId };
}
