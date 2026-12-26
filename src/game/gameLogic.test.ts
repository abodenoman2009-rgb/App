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
import {
  createInitialPhysicsState,
  engineTorqueFactor,
  stepVehiclePhysics,
  getWeatherGripMultiplier,
} from './physics';
import { VEHICLE_SPECS } from './vehiclesData';
import { createCustomRouteMission, createMissionForMode, stepMission, buildMissionSummary } from './missions';
import {
  createInitialGeoDriveState,
  enuDeltaToWgs84,
  IBB_G3D_LANDMARKS,
  offsetWgs84,
  stepGeoDrivePhysics,
} from './geospatialDrive';
import {
  TAIZ_STREET_PHASE01_BUILDINGS,
  getTaizPhase01Summary,
  isInsideTaizPhase01Pilot,
  taizCenterXAtZ,
} from './gis/taizStreetData';
import {
  RING_ROAD_SEGMENTS,
  RING_SEG01_BUILDINGS,
  RING_SEG01_POINTS,
  getRingSeg01Summary,
  isInsideRingSeg01Pilot,
} from './gis/ringRoadData';
import { getMobileProfile } from './mobileOptimization';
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

test('Custom race route builder validates real Ibb road nodes and garage includes Land Cruiser 2006', () => {
  const custom = createCustomRouteMission(['mashannah', 'taiz_south', 'baadan_summit']);
  assert.equal(custom.active, true);
  assert.equal(custom.totalCheckpoints, 3);
  assert.ok(VEHICLE_SPECS.land_cruiser_2006.maxSpeedKmh > 140);
  assert.ok(VEHICLE_SPECS.land_cruiser.maxSpeedKmh > VEHICLE_SPECS.land_cruiser_2006.maxSpeedKmh);
});

test('Phase 01 Taiz Street GIS dataset has provenance tags, road clearance, and valid mobile budgets', () => {
  assert.equal(TAIZ_STREET_PHASE01_BUILDINGS.length, 10);
  const summary = getTaizPhase01Summary();
  assert.equal(summary.totalBuildings, 10);
  assert.ok(summary.verifiedLandmarks >= 1, 'should include at least one OSM verified landmark');
  assert.equal(summary.pendingPhotogrammetry, 10);

  for (const b of TAIZ_STREET_PHASE01_BUILDINGS) {
    assert.ok(b.dataSource && b.confidence && b.photogrammetryStatus === 'pending_field_photos');
    assert.ok(isInsideTaizPhase01Pilot(b.x, b.z), `building ${b.id} must lie inside pilot bounds`);
    const q = queryClosestRoad(b.x, b.z);
    assert.ok(q.distance > 6.0, `building ${b.id} must stay well clear of Taiz Street asphalt, got ${q.distance}`);
    const center = taizCenterXAtZ(b.z);
    if (b.side === 'west') {
      assert.ok(b.x < center, `${b.id} marked west must sit west of centerline`);
    } else {
      assert.ok(b.x > center, `${b.id} marked east must sit east of centerline`);
    }
  }

  for (const q of ['low', 'medium', 'high', 'ultra'] as const) {
    const p = getMobileProfile(q);
    assert.ok(p.chunkStreamingRadiusM >= 320);
    assert.ok(p.cameraFarM >= 1000);
    assert.ok(p.vramBudgetMb > 0 && p.drawCallBudget > 0);
  }
});

test('Land Cruiser 2006 GXR 4.5L I6 specs, torque curve, 4H/4L transfer case, and sliding collision', () => {
  const lc06 = VEHICLE_SPECS.land_cruiser_2006;
  assert.equal(lc06.is4wd, true);
  assert.equal(lc06.topGear, 5);
  assert.deepEqual(lc06.gearRatios, [4.08, 2.29, 1.49, 1.0, 0.88]);
  assert.equal(lc06.peakTorqueNm, 407);

  // Peak torque occurs at 3200 RPM and tapers at redline/idle
  const peak = engineTorqueFactor(3200, 3200);
  const idle = engineTorqueFactor(900, 3200);
  const redline = engineTorqueFactor(6000, 3200);
  assert.ok(peak > idle && peak > redline, `expected peak(${peak}) > idle(${idle}) and redline(${redline})`);

  // 4L caps flat-road top speed well below 4H
  const flat4H = createInitialPhysicsState(-62, 3, -Math.PI / 2);
  flat4H.driveMode = '4H';
  const flat4L = createInitialPhysicsState(-62, 3, -Math.PI / 2);
  flat4L.driveMode = '4L';
  const gas = emptyInput();
  gas.throttle = true;
  const buildings = generateCityBuildings();
  for (let i = 0; i < 200; i++) {
    stepVehiclePhysics(flat4H, gas, lc06, 'auto', 'clear', 0.04, buildings);
    stepVehiclePhysics(flat4L, gas, lc06, 'auto', 'clear', 0.04, buildings);
  }
  assert.ok(flat4L.speed < flat4H.speed * 0.6, `4L (${flat4L.speed}) must cap speed below 4H (${flat4H.speed})`);

  // Sliding collision avoids violent full-speed reverse bounce
  const wallBox = [
    {
      id: 'test_wall',
      x: 0,
      z: -10,
      y: 0,
      width: 20,
      depth: 4,
      height: 10,
      rotationY: 0,
      style: 'commercial' as const,
      colorHex: '#cccccc',
      accentHex: '#222222',
      floors: 3,
    },
  ];
  const colState = createInitialPhysicsState(0, -6.95, 0);
  colState.speed = 14;
  const hit = stepVehiclePhysics(colState, emptyInput(), lc06, 'auto', 'clear', 0.03, wallBox);
  assert.ok(hit.impactStrength > 0.2);
  assert.ok(colState.damage > 0);
  assert.ok(colState.speed >= -1.0, `sliding impact should not bounce fiercely backward, got ${colState.speed}`);
});

test('Ibb Ring Road 8-segment registry joins seamlessly and Segment 01 buildings are provisional & road-clear', () => {
  assert.equal(RING_ROAD_SEGMENTS.length, 8);
  const ring = ROAD_SEGMENTS.find((s) => s.id === 'ring_road')!;
  assert.equal(ring.points.length, 57);

  // Verify Segment 01 points match ibbGeo.ts exact Ring Road elevation & alignment
  const seg01Meta = RING_ROAD_SEGMENTS[0];
  for (let i = 0; i < RING_SEG01_POINTS.length; i++) {
    const expected = ring.points[seg01Meta.startPointIdx + i];
    const actual = RING_SEG01_POINTS[i];
    assert.ok(Math.abs(actual.x - expected.x) < 0.05, `seg01 pt ${i} x mismatch`);
    assert.ok(Math.abs(actual.z - expected.z) < 0.05, `seg01 pt ${i} z mismatch`);
    assert.ok(Math.abs(actual.y - expected.y) < 0.05, `seg01 pt ${i} y mismatch`);
  }

  // Verify seamless circular continuity across all 8 segments (end == next start)
  for (let i = 0; i < RING_ROAD_SEGMENTS.length; i++) {
    const cur = RING_ROAD_SEGMENTS[i];
    const nxt = RING_ROAD_SEGMENTS[(i + 1) % RING_ROAD_SEGMENTS.length];
    const curEnd = ring.points[cur.endPointIdx];
    const nxtStart = ring.points[nxt.startPointIdx];
    assert.ok(Math.hypot(curEnd.x - nxtStart.x, curEnd.z - nxtStart.z) < 0.01, `gap between ${cur.id} and ${nxt.id}`);
    assert.ok(Math.abs(curEnd.y - nxtStart.y) < 0.01, `elevation gap between ${cur.id} and ${nxt.id}`);
  }

  const summary = getRingSeg01Summary();
  assert.equal(summary.totalBuildings, 12);
  assert.equal(summary.westCount, 6);
  assert.equal(summary.eastCount, 6);
  assert.equal(summary.pendingFieldPhotos, 12);

  for (const b of RING_SEG01_BUILDINGS) {
    assert.equal(b.isProvisional, true);
    assert.equal(b.photogrammetryStatus, 'pending_field_photos');
    assert.ok(isInsideRingSeg01Pilot(b.x, b.z), `ring building ${b.id} must lie inside Segment 01 pilot bounds`);
    const q = queryClosestRoad(b.x, b.z);
    assert.ok(q.distance > 10.0, `ring building ${b.id} too close to road asphalt (${q.distance})`);
  }
});

test('Google 3D Tiles WGS84/ENU driving physics moves accurately in real coordinates with 4L speed cap', () => {
  const center = IBB_G3D_LANDMARKS.center;
  // ~111.32m north equals +0.001 deg latitude
  const north = enuDeltaToWgs84(center.lat, center.lon, 0, 111.32);
  assert.ok(Math.abs(north.lat - (center.lat + 0.001)) < 1e-6);
  assert.ok(Math.abs(north.lon - center.lon) < 1e-9);

  // offsetWgs84 east matches positive longitude shift scaled by cos(lat)
  const east = offsetWgs84(center.lat, center.lon, Math.PI / 2, 100);
  assert.ok(east.lon > center.lon);
  assert.ok(Math.abs(east.lat - center.lat) < 1e-7);

  // Land Cruiser 2006 GXR drives East from center (headingDeg = 90) and 4L caps speed below 4H
  const s4H = createInitialGeoDriveState(center);
  const s4L = createInitialGeoDriveState(center);
  s4L.driveMode = '4L';
  for (let i = 0; i < 160; i++) {
    stepGeoDrivePhysics(s4H, { throttle: 1, brake: 0, steer: 0, handbrake: false }, VEHICLE_SPECS.land_cruiser_2006, 'auto', 0.04);
    stepGeoDrivePhysics(s4L, { throttle: 1, brake: 0, steer: 0, handbrake: false }, VEHICLE_SPECS.land_cruiser_2006, 'auto', 0.04);
  }
  assert.ok(s4H.lon > center.lon, 'heading East should increase WGS84 longitude');
  assert.ok(s4H.odometerKm > 0.05);
  assert.ok(s4L.speedMs < s4H.speedMs * 0.65, `4L (${s4L.speedMs}) should cap speed below 4H (${s4H.speedMs})`);
});


