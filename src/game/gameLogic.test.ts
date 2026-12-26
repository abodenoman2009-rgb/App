import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IBB_ORIGIN_LAT,
  IBB_ORIGIN_LON,
  latLonToWorld,
  worldToLatLon,
  groundHeightAt,
  queryClosestRoad,
  generateCityBuildings,
  ROAD_SEGMENTS,
} from './ibbGeo';
import { createInitialPhysicsState, stepVehiclePhysics, getWeatherGripMultiplier } from './physics';
import { VEHICLE_SPECS } from './vehiclesData';
import { createMissionForMode, stepMission, buildMissionSummary } from './missions';
import type { InputState } from './types';

function emptyInput(): InputState {
  return {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    horn: false,
    shiftUp: false,
    shiftDown: false,
    touchThrottle: 0,
    touchBrake: 0,
    touchSteer: 0,
  };
}

test('Ibb GPS projection round-trips accurately around city center', () => {
  const origin = latLonToWorld(IBB_ORIGIN_LAT, IBB_ORIGIN_LON);
  assert.ok(Math.abs(origin.x) < 1e-6);
  assert.ok(Math.abs(origin.z) < 1e-6);

  const testPt = worldToLatLon(220, -140);
  const back = latLonToWorld(testPt.lat, testPt.lon);
  assert.ok(Math.abs(back.x - 220) < 0.01);
  assert.ok(Math.abs(back.z + 140) < 0.01);
});

test('Jabal Baadan elevation climbs steadily above central Ibb', () => {
  const centerY = groundHeightAt(0, 0);
  const midClimbY = groundHeightAt(326, 64);
  const summitY = groundHeightAt(455, -120);
  assert.ok(centerY < 5, `center should be flat valley, got ${centerY}`);
  assert.ok(midClimbY > centerY + 15, `mid climb should rise, got ${midClimbY}`);
  assert.ok(summitY > midClimbY + 30, `summit should be high mountain, got ${summitY}`);
});

test('Generated Yemeni city buildings stay clear of road asphalt', () => {
  const buildings = generateCityBuildings();
  assert.ok(buildings.length > 80, 'should generate a rich city of buildings');
  for (const b of buildings) {
    const q = queryClosestRoad(b.x, b.z);
    assert.ok(q.distance > 4.0, `building ${b.id} is too close to road (${q.distance})`);
  }
  assert.ok(ROAD_SEGMENTS.length >= 6);
});

test('Vehicle accelerates, steers, consumes fuel, and respects ABS grip in rain', () => {
  const state = createInitialPhysicsState(-62, 3, -Math.PI / 2);
  const spec = VEHICLE_SPECS.land_cruiser;
  const buildings = generateCityBuildings();
  const initialFuel = state.fuel;
  const startX = state.x;

  const gas = emptyInput();
  gas.throttle = true;
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(state, gas, spec, 'auto', 'clear', 0.033, buildings);
  }
  assert.ok(state.speed > 10, `expected acceleration > 10 m/s, got ${state.speed}`);
  assert.ok(state.x > startX + 10, 'vehicle should move east along Al-Odain Street');
  assert.ok(state.fuel < initialFuel, 'driving should consume fuel');

  assert.ok(getWeatherGripMultiplier('rain_fog') < getWeatherGripMultiplier('clear'));

  const hardBrake = emptyInput();
  hardBrake.brake = true;
  let sawAbs = false;
  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(state, hardBrake, spec, 'auto', 'rain_fog', 0.033, buildings);
    if (state.absActive) sawAbs = true;
  }
  assert.ok(sawAbs, 'ABS should activate under hard braking on wet Ibb roads');
});

test('Mission lifecycle progresses through checkpoints and awards cash', () => {
  const taxi = createMissionForMode('taxi', 0);
  assert.ok(taxi && taxi.active);
  const cp0 = taxi.checkpoints[0];
  const hit1 = stepMission(taxi, cp0.x, cp0.z, 0.2, 5, 1.0);
  assert.equal(hit1.checkpointHit, true);
  assert.equal(hit1.finished, false);

  const cp1 = taxi.checkpoints[1];
  const hit2 = stepMission(taxi, cp1.x, cp1.z, 0.6, 8, 1.0);
  assert.equal(hit2.finished, true);
  assert.equal(taxi.completed, true);
  const summary = buildMissionSummary(taxi, 8);
  assert.ok(summary.earnings > 150);
  assert.equal(summary.success, true);
});
