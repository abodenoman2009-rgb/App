import type { ActiveMissionState, GameModeId, MissionCheckpoint, MissionSummary } from './types';
import { ROAD_NODES, getRingRoadLoop, groundHeightAt } from './ibbGeo';
import { MODE_MAP } from './vehiclesData';

const PASSENGER_NAMES = ['أحمد العبسي', 'محمد الشرعبي', 'علي البعداني', 'فاطمة الصبري', 'خالد المخلافي', 'نصر الريمي'];
const CARGO_NAMES = ['بن يمني فاخر', 'عسل سدر جبلي', 'خضروات وادي إب', 'أدوية ومؤن طبية', 'مواد بناء'];

function pt(id: string, labelAr: string, x: number, z: number, radius: number, kind: MissionCheckpoint['kind']): MissionCheckpoint {
  return { id, labelAr, x, z, y: groundHeightAt(x, z), radius, kind };
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'IBB-';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function createCustomRouteMission(nodeIds: string[]): ActiveMissionState {
  const validNodes = nodeIds
    .map((id) => ROAD_NODES.find((n) => n.id === id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));
  const finalNodes =
    validNodes.length >= 2
      ? validNodes
      : [ROAD_NODES[0], ROAD_NODES[3], ROAD_NODES[4], ROAD_NODES[7]];

  const cps: MissionCheckpoint[] = finalNodes.map((n, i) =>
    pt(`custom_${i}`, i === finalNodes.length - 1 ? `النهاية - ${n.nameAr}` : `${n.nameAr} (${i + 1})`, n.x, n.z, 17, 'race')
  );
  return {
    modeId: 'custom_race',
    active: true,
    phase: 'race',
    checkpoints: cps,
    currentIndex: 0,
    totalCheckpoints: cps.length,
    timeRemainingSec: Math.max(90, cps.length * 42),
    elapsedSec: 0,
    distanceDrivenKm: 0,
    fareEarned: 0,
    damagePenalty: 0,
    statusTextAr: cps[0].labelAr,
    completed: false,
    failed: false,
    position: 1,
    totalRacers: 1,
  };
}

export function createMissionForMode(modeId: GameModeId, seedOffset = 0): ActiveMissionState | null {
  if (modeId === 'custom_race') {
    return createCustomRouteMission(['mashannah', 'odain_west', 'ring_sw', 'taiz_south', 'old_city_gate']);
  }
  const spec = MODE_MAP[modeId];
  if (modeId === 'free_roam' || modeId === 'night_drive' || modeId === 'rain_fog') {
    return {
      modeId,
      active: false,
      phase: 'pickup',
      checkpoints: [],
      currentIndex: 0,
      totalCheckpoints: 0,
      timeRemainingSec: null,
      elapsedSec: 0,
      distanceDrivenKm: 0,
      fareEarned: 0,
      damagePenalty: 0,
      statusTextAr: spec.titleAr,
      completed: false,
      failed: false,
    };
  }

  if (modeId === 'taxi') {
    const spots = [
      pt('taxi_pick', 'التقاط الراكب - جولة العدين', -8, 6, 12, 'pickup'),
      pt('taxi_drop', 'توصيل الراكب - السوق المركزي', -12, 132, 13, 'dropoff'),
      pt('taxi_pick2', 'التقاط الراكب - جامعة إب', -26, 252, 13, 'pickup'),
      pt('taxi_drop2', 'توصيل الراكب - إب القديمة', 118, -16, 13, 'dropoff'),
    ];
    const startIdx = (seedOffset % 2) * 2;
    const cps = spots.slice(startIdx, startIdx + 2);
    return {
      modeId,
      active: true,
      phase: 'pickup',
      checkpoints: cps,
      currentIndex: 0,
      totalCheckpoints: cps.length,
      timeRemainingSec: spec.timeLimitSec ?? 120,
      elapsedSec: 0,
      distanceDrivenKm: 0,
      fareEarned: 0,
      damagePenalty: 0,
      passengerNameAr: PASSENGER_NAMES[seedOffset % PASSENGER_NAMES.length],
      statusTextAr: cps[0].labelAr,
      completed: false,
      failed: false,
    };
  }

  if (modeId === 'passengers') {
    const cps = [
      pt('bus_1', 'موقف السوق المركزي', -12, 128, 13, 'pickup'),
      pt('bus_2', 'موقف جامعة إب', -24, 245, 14, 'pickup'),
      pt('bus_3', 'موقف مدخل إب القديمة', 122, -16, 13, 'dropoff'),
      pt('bus_4', 'نهاية الخط - جولة شمال إب', 14, -240, 14, 'dropoff'),
    ];
    return {
      modeId,
      active: true,
      phase: 'pickup',
      checkpoints: cps,
      currentIndex: 0,
      totalCheckpoints: cps.length,
      timeRemainingSec: spec.timeLimitSec ?? 165,
      elapsedSec: 0,
      distanceDrivenKm: 0,
      fareEarned: 0,
      damagePenalty: 0,
      passengerNameAr: 'ركاب خط الجامعة',
      statusTextAr: cps[0].labelAr,
      completed: false,
      failed: false,
    };
  }

  if (modeId === 'cargo') {
    const cps = [
      pt('cargo_1', 'تحميل البضاعة - شارع تعز', -12, 138, 14, 'pickup'),
      pt('cargo_2', 'نقطة عبور مفرق بعدان', 215, 32, 14, 'transit' as 'dropoff'),
      pt('cargo_3', 'تسليم الحمولة - مرتفعات بعدان', 326, 62, 15, 'dropoff'),
    ];
    return {
      modeId,
      active: true,
      phase: 'pickup',
      checkpoints: cps,
      currentIndex: 0,
      totalCheckpoints: cps.length,
      timeRemainingSec: spec.timeLimitSec ?? 185,
      elapsedSec: 0,
      distanceDrivenKm: 0,
      fareEarned: 0,
      damagePenalty: 0,
      cargoNameAr: CARGO_NAMES[seedOffset % CARGO_NAMES.length],
      statusTextAr: cps[0].labelAr,
      completed: false,
      failed: false,
    };
  }

  if (modeId === 'mountain') {
    const cps = [
      pt('mtn_1', 'مفرق جبل بعدان', 215, 32, 15, 'climb'),
      pt('mtn_2', 'المنعطف الجبلي الأول', 326, 64, 15, 'climb'),
      pt('mtn_3', 'المنعطف الجبلي الثاني', 324, -56, 15, 'climb'),
      pt('mtn_4', 'مدرجات بعدان الخضراء', 432, -12, 15, 'climb'),
      pt('mtn_5', 'قمة جبل بعدان (المطل)', 455, -120, 18, 'dropoff'),
    ];
    return {
      modeId,
      active: true,
      phase: 'climb',
      checkpoints: cps,
      currentIndex: 0,
      totalCheckpoints: cps.length,
      timeRemainingSec: spec.timeLimitSec ?? 140,
      elapsedSec: 0,
      distanceDrivenKm: 0,
      fareEarned: 0,
      damagePenalty: 0,
      statusTextAr: cps[0].labelAr,
      completed: false,
      failed: false,
    };
  }

  // Street Race & Multiplayer Convoy use the Ring Road circuit
  const ring = getRingRoadLoop();
  const stride = Math.max(1, Math.floor(ring.length / 8));
  const raceCps: MissionCheckpoint[] = [];
  for (let i = 0; i < 8; i++) {
    const p = ring[(i * stride + stride) % ring.length];
    raceCps.push(pt(`race_${i}`, i === 7 ? 'خط النهاية - الطريق الدائري' : `نقطة سباق ${i + 1} / 8`, p.x, p.z, 17, 'race'));
  }
  return {
    modeId,
    active: true,
    phase: 'race',
    checkpoints: raceCps,
    currentIndex: 0,
    totalCheckpoints: raceCps.length,
    timeRemainingSec: spec.timeLimitSec ?? 150,
    elapsedSec: 0,
    distanceDrivenKm: 0,
    fareEarned: 0,
    damagePenalty: 0,
    statusTextAr: raceCps[0].labelAr,
    completed: false,
    failed: false,
    position: 1,
    totalRacers: 4,
    roomCode: modeId === 'multiplayer' ? generateRoomCode() : undefined,
  };
}

export function stepMission(
  mission: ActiveMissionState,
  playerX: number,
  playerZ: number,
  deltaDistKm: number,
  damagePercent: number,
  dt: number
): { checkpointHit: boolean; finished: boolean; distanceToNextM: number | null } {
  if (!mission.active || mission.completed || mission.failed) {
    return { checkpointHit: false, finished: false, distanceToNextM: null };
  }

  mission.elapsedSec += dt;
  mission.distanceDrivenKm += deltaDistKm;
  if (mission.timeRemainingSec !== null) {
    mission.timeRemainingSec = Math.max(0, mission.timeRemainingSec - dt);
    if (mission.timeRemainingSec <= 0) {
      mission.failed = true;
      mission.active = false;
      mission.statusTextAr = 'انتهى الوقت المحدد';
      return { checkpointHit: false, finished: true, distanceToNextM: null };
    }
  }

  const cp = mission.checkpoints[mission.currentIndex];
  if (!cp) {
    return { checkpointHit: false, finished: false, distanceToNextM: null };
  }
  const dist = Math.hypot(playerX - cp.x, playerZ - cp.z);
  if (dist <= cp.radius) {
    mission.currentIndex += 1;
    if (mission.currentIndex >= mission.totalCheckpoints) {
      const base = MODE_MAP[mission.modeId].rewardBase;
      const timeBonus = mission.timeRemainingSec ? Math.round(mission.timeRemainingSec * 4) : 0;
      const penalty = Math.round(damagePercent * 4);
      mission.damagePenalty = penalty;
      mission.fareEarned = Math.max(150, base + timeBonus - penalty);
      mission.completed = true;
      mission.active = false;
      mission.statusTextAr = 'تم إتمام المهمة بنجاح!';
      return { checkpointHit: true, finished: true, distanceToNextM: 0 };
    }
    const nextCp = mission.checkpoints[mission.currentIndex];
    mission.phase = nextCp.kind === 'pickup' ? 'pickup' : mission.modeId === 'mountain' ? 'climb' : mission.modeId === 'street_race' || mission.modeId === 'multiplayer' ? 'race' : 'transit';
    mission.statusTextAr = nextCp.labelAr;
    return {
      checkpointHit: true,
      finished: false,
      distanceToNextM: Math.hypot(playerX - nextCp.x, playerZ - nextCp.z),
    };
  }

  return { checkpointHit: false, finished: false, distanceToNextM: dist };
}

export function buildMissionSummary(mission: ActiveMissionState, damagePercent: number): MissionSummary {
  const mode = MODE_MAP[mission.modeId];
  return {
    modeId: mission.modeId,
    modeTitleAr: mode.titleAr,
    success: mission.completed,
    earnings: mission.completed ? mission.fareEarned : 0,
    distanceKm: Number(mission.distanceDrivenKm.toFixed(2)),
    durationSec: Math.round(mission.elapsedSec),
    damagePercent: Math.round(damagePercent),
    position: mission.position,
    headlineAr: mission.completed ? 'مهمة مكتملة بنجاح' : 'انتهى الوقت قبل الوصول',
  };
}
