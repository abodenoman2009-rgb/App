import type { BuildingDef, LandmarkDef, RoadNode, RoadSegment } from './types';
import { TAIZ_STREET_PHASE01_BUILDINGS, isInsideTaizPhase01Pilot } from './gis/taizStreetData';
import { RING_SEG01_BUILDINGS, isInsideRingSeg01Pilot } from './gis/ringRoadData';

// Real center of Ibb City, Yemen ("اللواء الأخضر")
export const IBB_ORIGIN_LAT = 13.9667;
export const IBB_ORIGIN_LON = 44.1667;
export const WORLD_RADIUS = 560; // Playable map extent
export const TERRAIN_EXTENT = 1600; // Extended horizon mountain terrain

// Compressed metric scale for enjoyable real-geography driving density
const METERS_PER_DEG_LAT = 110640;
const METERS_PER_DEG_LON = 108100;
const MAP_SCALE = 0.22; // ~1 real km => 220m in-game road distance

export function latLonToWorld(lat: number, lon: number): { x: number; z: number } {
  const x = (lon - IBB_ORIGIN_LON) * METERS_PER_DEG_LON * MAP_SCALE;
  const z = -(lat - IBB_ORIGIN_LAT) * METERS_PER_DEG_LAT * MAP_SCALE;
  return { x, z };
}

export function worldToLatLon(x: number, z: number): { lat: number; lon: number } {
  const lon = IBB_ORIGIN_LON + x / (METERS_PER_DEG_LON * MAP_SCALE);
  const lat = IBB_ORIGIN_LAT - z / (METERS_PER_DEG_LAT * MAP_SCALE);
  return { lat, lon };
}

// Key junctions / intersections anchored to real Ibb City geography
export const ROAD_NODES: RoadNode[] = [
  { id: 'mashannah', nameAr: 'جولة العدين (المشنة)', x: 0, z: 0, y: 0, ...worldToLatLon(0, 0), isRoundabout: true, radius: 18 },
  { id: 'odain_mid', nameAr: 'شارع العدين المركزي', x: -125, z: 6, y: 0, ...worldToLatLon(-125, 6) },
  { id: 'odain_west', nameAr: 'جولة غرب العدين', x: -250, z: 12, y: 2, ...worldToLatLon(-250, 12), isRoundabout: true, radius: 16 },
  { id: 'taiz_mid', nameAr: 'شارع تعز - السوق المركزي', x: -12, z: 130, y: 0, ...worldToLatLon(-12, 130) },
  { id: 'taiz_south', nameAr: 'جولة الجامعة (شارع تعز)', x: -26, z: 255, y: 3, ...worldToLatLon(-26, 255), isRoundabout: true, radius: 17 },
  { id: 'north_mid', nameAr: 'شارع صنعاء - السدة', x: 8, z: -125, y: 1, ...worldToLatLon(8, -125) },
  { id: 'north_junc', nameAr: 'جولة شمال إب', x: 14, z: -245, y: 4, ...worldToLatLon(14, -245), isRoundabout: true, radius: 16 },
  { id: 'old_city_gate', nameAr: 'مدخل إب القديمة', x: 118, z: -16, y: 6, ...worldToLatLon(118, -16) },
  { id: 'old_city_east', nameAr: 'حي القاهرة - الجامع الكبير', x: 205, z: -48, y: 13, ...worldToLatLon(205, -48) },
  { id: 'ring_nw', nameAr: 'الدائري الشمالي الغربي', x: -195, z: -165, y: 5, ...worldToLatLon(-195, -165) },
  { id: 'ring_sw', nameAr: 'الدائري الجنوبي الغربي', x: -205, z: 195, y: 3, ...worldToLatLon(-205, 195) },
  { id: 'ring_se', nameAr: 'الدائري الجنوبي الشرقي', x: 175, z: 185, y: 6, ...worldToLatLon(175, 185) },
  { id: 'ring_ne', nameAr: 'الدائري الشمالي الشرقي', x: 180, z: -175, y: 9, ...worldToLatLon(180, -175) },
  { id: 'baadan_base', nameAr: 'مفرق جبل بعدان', x: 215, z: 32, y: 10, ...worldToLatLon(215, 32) },
  { id: 'baadan_turn1', nameAr: 'المنعطف الأول - بعدان', x: 310, z: 68, y: 24, ...worldToLatLon(310, 68) },
  { id: 'baadan_turn2', nameAr: 'المنعطف الثاني - بعدان', x: 332, z: -42, y: 39, ...worldToLatLon(332, -42) },
  { id: 'baadan_turn3', nameAr: 'مدرجات بعدان الخضراء', x: 422, z: -8, y: 56, ...worldToLatLon(422, -8) },
  { id: 'baadan_summit', nameAr: 'قمة جبل بعدان', x: 455, z: -120, y: 74, ...worldToLatLon(455, -120), isRoundabout: true, radius: 15 },
];

function subdivideCurve(
  pts: Array<{ x: number; z: number; y: number }>,
  samplesPerSpan = 8
): Array<{ x: number; z: number; y: number }> {
  if (pts.length < 3) return pts;
  const out: Array<{ x: number; z: number; y: number }> = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSpan; s++) {
      const t = s / samplesPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, z, y });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export const ROAD_SEGMENTS: RoadSegment[] = [
  {
    id: 'al_odain_street',
    nameAr: 'شارع العدين',
    width: 15,
    type: 'avenue',
    lanes: 4,
    speedLimitKmh: 70,
    points: [
      { x: -250, z: 12, y: 2 },
      { x: -125, z: 6, y: 0 },
      { x: 0, z: 0, y: 0 },
    ],
  },
  {
    id: 'taiz_street',
    nameAr: 'شارع تعز',
    width: 18.4,
    type: 'avenue',
    lanes: 4,
    speedLimitKmh: 80,
    points: [
      { x: 0, z: 0, y: 0 },
      { x: -12, z: 130, y: 0 },
      { x: -26, z: 255, y: 3 },
      { x: -38, z: 360, y: 6 },
    ],
  },
  {
    id: 'sanaa_road',
    nameAr: 'طريق صنعاء - السدة',
    width: 14,
    type: 'highway',
    lanes: 4,
    speedLimitKmh: 80,
    points: [
      { x: 0, z: 0, y: 0 },
      { x: 8, z: -125, y: 1 },
      { x: 14, z: -245, y: 4 },
      { x: 24, z: -355, y: 10 },
    ],
  },
  {
    id: 'old_city_road',
    nameAr: 'شارع إب القديمة',
    width: 12,
    type: 'old_city',
    lanes: 2,
    speedLimitKmh: 50,
    points: subdivideCurve([
      { x: 0, z: 0, y: 0 },
      { x: 118, z: -16, y: 6 },
      { x: 205, z: -48, y: 13 },
      { x: 215, z: 32, y: 10 },
      { x: 118, z: 42, y: 5 },
      { x: -12, z: 130, y: 0 },
    ], 6),
  },
  {
    id: 'ring_road',
    nameAr: 'الطريق الدائري',
    width: 14,
    type: 'ring',
    lanes: 4,
    speedLimitKmh: 90,
    points: subdivideCurve([
      { x: 14, z: -245, y: 4 },
      { x: -195, z: -165, y: 5 },
      { x: -250, z: 12, y: 2 },
      { x: -205, z: 195, y: 3 },
      { x: -26, z: 255, y: 3 },
      { x: 175, z: 185, y: 6 },
      { x: 215, z: 32, y: 10 },
      { x: 180, z: -175, y: 9 },
      { x: 14, z: -245, y: 4 },
    ], 7),
  },
  {
    id: 'jabal_baadan_climb',
    nameAr: 'طريق جبل بعدان',
    width: 10.5,
    type: 'mountain',
    lanes: 2,
    speedLimitKmh: 45,
    hasGuardrail: true,
    points: subdivideCurve([
      { x: 215, z: 32, y: 10 },
      { x: 270, z: 62, y: 18 },
      { x: 326, z: 64, y: 26 },
      { x: 344, z: 2, y: 34 },
      { x: 324, z: -56, y: 43 },
      { x: 382, z: -58, y: 52 },
      { x: 432, z: -12, y: 62 },
      { x: 455, z: -120, y: 74 },
    ], 9),
  },
];

// Ring Road loop waypoints for AI racers & traffic circuit
export function getRingRoadLoop(): Array<{ x: number; z: number; y: number }> {
  const seg = ROAD_SEGMENTS.find((s) => s.id === 'ring_road')!;
  return seg.points.slice(0, seg.points.length - 1);
}

// Compute closest point on all roads (distance, surface height, segment name)
export interface RoadQueryResult {
  distance: number;
  roadY: number;
  roadWidth: number;
  segmentId: string;
  segmentNameAr: string;
  tangentX: number;
  tangentZ: number;
  isRoundabout: boolean;
}

export function queryClosestRoad(x: number, z: number): RoadQueryResult {
  let bestDist = Infinity;
  let bestY = 0;
  let bestWidth = 14;
  let bestId = '';
  let bestName = 'أحياء مدينة إب';
  let bestTx = 0;
  let bestTz = -1;
  let isRound = false;

  for (const node of ROAD_NODES) {
    if (node.isRoundabout && node.radius) {
      const dx = x - node.x;
      const dz = z - node.z;
      const dist = Math.hypot(dx, dz);
      const edgeDist = Math.max(0, dist - node.radius);
      if (edgeDist < bestDist) {
        bestDist = edgeDist;
        bestY = node.y;
        bestWidth = node.radius * 2;
        bestId = node.id;
        bestName = node.nameAr;
        bestTx = dist > 0.01 ? -dz / dist : 0;
        bestTz = dist > 0.01 ? dx / dist : -1;
        isRound = true;
      }
    }
  }

  for (const seg of ROAD_SEGMENTS) {
    const pts = seg.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = abx * abx + abz * abz;
      if (lenSq < 1e-4) continue;
      let t = ((x - a.x) * abx + (z - a.z) * abz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = a.x + abx * t;
      const pz = a.z + abz * t;
      const dist = Math.hypot(x - px, z - pz);
      const effectiveEdge = Math.max(0, dist - seg.width * 0.5);
      if (effectiveEdge < bestDist || (effectiveEdge === 0 && dist < bestDist + 2 && seg.type === 'mountain')) {
        if (effectiveEdge < bestDist) {
          bestDist = effectiveEdge;
          bestY = a.y + (b.y - a.y) * t;
          bestWidth = seg.width;
          bestId = seg.id;
          bestName = seg.nameAr;
          const len = Math.sqrt(lenSq);
          bestTx = abx / len;
          bestTz = abz / len;
          isRound = false;
        }
      }
    }
  }

  return {
    distance: bestDist,
    roadY: bestY,
    roadWidth: bestWidth,
    segmentId: bestId,
    segmentNameAr: bestName,
    tangentX: bestTx,
    tangentZ: bestTz,
    isRoundabout: isRound,
  };
}

// Procedural mountain elevation model inspired by Ibb surrounded by Jabal Ba'dan (East) & Jabal Sumarah (North/West)
function naturalMountainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const valleyBowl = Math.max(0, (distFromCenter - 260) * 0.14);
  const ridgeA = Math.sin(x * 0.0045 + 0.4) * Math.cos(z * 0.0042 - 0.2) * 34;
  const ridgeB = Math.sin(x * 0.009 - z * 0.007) * 14;

  // Jabal Ba'dan massive green highland rising to the East
  const eastFactor = Math.max(0, (x - 190) / 360);
  const baadan = Math.pow(eastFactor, 1.35) * 95 + Math.max(0, Math.sin(z * 0.008) * eastFactor * 16);

  // Jabal Al-A'far / West hills
  const westFactor = Math.max(0, (-x - 280) / 360);
  const westHills = Math.pow(westFactor, 1.4) * 78;

  // Northern highland ridge
  const northFactor = Math.max(0, (-z - 280) / 360);
  const northHills = Math.pow(northFactor, 1.35) * 72;

  // Subtle green terraces across hills
  const raw = Math.max(0, valleyBowl + baadan + westHills + northHills + Math.max(0, ridgeA) * Math.min(1, distFromCenter / 400) + Math.max(0, ridgeB) * Math.min(1, (distFromCenter - 220) / 300));
  return raw;
}

// Unified height query: roadbed stays ultra-smooth while surrounding terrain blends naturally into hills
export function groundHeightAt(x: number, z: number): number {
  const q = queryClosestRoad(x, z);
  const nat = naturalMountainHeight(x, z);
  // Keep asphalt flat across its width, blend out across 18m shoulder
  if (q.distance <= 1.2) {
    return q.roadY;
  }
  const blendDist = q.segmentId === 'jabal_baadan_climb' ? 28 : 22;
  if (q.distance < blendDist) {
    const t = (q.distance - 1.2) / (blendDist - 1.2);
    const smooth = t * t * (3 - 2 * t);
    return q.roadY + (nat - q.roadY) * smooth;
  }
  return nat;
}

export function getAreaNameAr(x: number, z: number): string {
  const q = queryClosestRoad(x, z);
  if (q.distance < 22 && q.segmentNameAr) {
    return q.segmentNameAr;
  }
  if (x > 260) return 'مرتفعات جبل بعدان';
  if (x > 80 && z < 40 && z > -140) return 'مدينة إب القديمة';
  if (z > 180) return 'منطقة الجامعة - شارع تعز';
  if (z < -180) return 'طريق صنعاء - السدة';
  if (x < -140) return 'حي العدين الغربي';
  return 'وسط مدينة إب - المشنة';
}

export function chunkKey(x: number, z: number, chunkSize = 180): string {
  const cx = Math.floor(x / chunkSize);
  const cz = Math.floor(z / chunkSize);
  return `${cx}_${cz}`;
}

export const LANDMARKS: LandmarkDef[] = [
  { id: 'mashannah_square', nameAr: 'جولة العدين (المشنة)', type: 'roundabout', x: 0, z: 0, y: 0, radius: 18 },
  { id: 'great_mosque', nameAr: 'الجامع الكبير - إب القديمة', type: 'mosque', x: 188, z: -86, y: groundHeightAt(188, -86), radius: 26 },
  { id: 'central_market', nameAr: 'سوق إب المركزي', type: 'market', x: -58, z: 96, y: groundHeightAt(-58, 96), radius: 30 },
  { id: 'thawra_stadium', nameAr: 'ملعب الثورة الرياضي', type: 'stadium', x: -102, z: 215, y: groundHeightAt(-102, 215), radius: 42 },
  { id: 'ibb_university', nameAr: 'جامعة إب', type: 'university', x: 46, z: 288, y: groundHeightAt(46, 288), radius: 40 },
  { id: 'fuel_odain', nameAr: 'محطة وقود العدين', type: 'fuel', x: -145, z: -22, y: groundHeightAt(-145, -22), radius: 18 },
  { id: 'fuel_taiz', nameAr: 'محطة وقود شارع تعز', type: 'fuel', x: 24, z: 162, y: groundHeightAt(24, 162), radius: 18 },
  { id: 'baadan_summit_mark', nameAr: 'مطل قمة جبل بعدان', type: 'summit', x: 455, z: -120, y: 74, radius: 20 },
];

// Deterministic PRNG for repeatable authentic city blocks
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Procedural building placement strictly outside roads & roundabouts
export function generateCityBuildings(): BuildingDef[] {
  const rand = mulberry32(20261396);
  const buildings: BuildingDef[] = [];
  const yemeniStone = ['#d7c5ab', '#cbb393', '#bfa685', '#dfd2be', '#b89474', '#d1c2ac'];
  const modernColors = ['#dedbd2', '#cfc9bd', '#e5e0d5', '#b9c0bc', '#d4b895'];
  const accentTrim = ['#f7f4ee', '#eae4d8', '#7d5f45', '#4b5a49'];

  // Signature hero landmarks
  buildings.push(
    {
      id: 'hero_mosque',
      x: 188,
      z: -86,
      y: groundHeightAt(188, -86),
      width: 24,
      depth: 22,
      height: 11,
      rotationY: 0.15,
      style: 'mosque',
      colorHex: '#ede6d8',
      accentHex: '#2f6d47',
      floors: 2,
    },
    {
      id: 'hero_stadium',
      x: -108,
      z: 215,
      y: groundHeightAt(-108, 215),
      width: 48,
      depth: 36,
      height: 12,
      rotationY: -0.08,
      style: 'stadium',
      colorHex: '#d9d3c7',
      accentHex: '#2d6e41',
      floors: 2,
    },
    {
      id: 'hero_university',
      x: 52,
      z: 288,
      y: groundHeightAt(52, 288),
      width: 40,
      depth: 24,
      height: 15,
      rotationY: 0.1,
      style: 'university',
      colorHex: '#e3d9c6',
      accentHex: '#8d5634',
      floors: 4,
    },
    {
      id: 'hero_market_1',
      x: -58,
      z: 96,
      y: groundHeightAt(-58, 96),
      width: 24,
      depth: 16,
      height: 7.5,
      rotationY: 0,
      style: 'market_stall',
      colorHex: '#cfc0a6',
      accentHex: '#a55233',
      floors: 2,
    }
  );

  // Register exact Phase 01 Taiz Street footprints (collisions & GIS alignment; rendered as bespoke multi-LOD assets)
  for (const tb of TAIZ_STREET_PHASE01_BUILDINGS) {
    buildings.push({
      id: `taiz_p01_${tb.id}`,
      x: tb.x,
      z: tb.z,
      y: groundHeightAt(tb.x, tb.z),
      width: tb.width,
      depth: tb.depth,
      height: tb.heightM,
      rotationY: tb.rotationY,
      style: tb.archetype === 'taiz_mosque_rahman' ? 'mosque' : 'commercial',
      colorHex: tb.facadeMaterial === 'yemeni_stone' ? '#d7c5ab' : '#e0d6c2',
      accentHex: '#f5f2eb',
      floors: tb.floors,
    });
  }

  // Register exact Ring Road Segment 01 footprints (collisions & GIS alignment; rendered as bespoke multi-LOD assets)
  for (const rb of RING_SEG01_BUILDINGS) {
    buildings.push({
      id: `ring_s01_${rb.id}`,
      x: rb.x,
      z: rb.z,
      y: groundHeightAt(rb.x, rb.z),
      width: rb.width,
      depth: rb.depth,
      height: rb.heightM,
      rotationY: rb.rotationY,
      style: 'commercial',
      colorHex: rb.facadeMaterial === 'yemeni_stone' ? '#d7c5ab' : '#e0d6c2',
      accentHex: '#f5f2eb',
      floors: rb.floors,
    });
  }

  // Align urban Yemeni buildings alongside main avenues, old city, and residential blocks (outside reconstructed pilots)
  for (let i = 0; i < 360; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 32 + Math.pow(rand(), 0.72) * 235;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Never place random filler inside the reconstructed Taiz Street Phase 01 or Ring Road Segment 01 corridors
    if (isInsideTaizPhase01Pilot(x, z)) continue;
    if (isInsideRingSeg01Pilot(x, z)) continue;

    // Exclude hero landmark pads
    let tooCloseToLandmark = false;
    for (const lm of LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) < lm.radius + 10) {
        tooCloseToLandmark = true;
        break;
      }
    }
    if (tooCloseToLandmark) continue;

    // Must not intrude on road asphalt or shoulders
    const road = queryClosestRoad(x, z);
    if (road.distance < 9.5) continue;

    const width = 9 + rand() * 9;
    const depth = 8 + rand() * 8;
    // Prevent overlapping already-placed buildings
    let overlaps = false;
    for (let j = 0; j < buildings.length; j++) {
      const b = buildings[j];
      const minSep = (width + b.width) * 0.48 + 3.2;
      if (Math.abs(x - b.x) < minSep && Math.abs(z - b.z) < minSep) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const isOldCity = x > 65 && z < 45;
    const isCommercial = road.distance < 22 && !isOldCity;
    const floors = isOldCity ? 3 + Math.floor(rand() * 3) : isCommercial ? 2 + Math.floor(rand() * 3) : 2 + Math.floor(rand() * 2);
    const height = floors * (3.1 + rand() * 0.45);
    const rotY = Math.atan2(road.tangentX, road.tangentZ);

    buildings.push({
      id: `bldg_${i}`,
      x,
      z,
      y: groundHeightAt(x, z),
      width,
      depth,
      height,
      rotationY: rotY,
      style: isOldCity ? 'yemeni_tower' : isCommercial ? 'commercial' : 'villa',
      colorHex: isOldCity
        ? yemeniStone[Math.floor(rand() * yemeniStone.length)]
        : modernColors[Math.floor(rand() * modernColors.length)],
      accentHex: accentTrim[Math.floor(rand() * accentTrim.length)],
      floors,
    });
  }

  // Add charming highland village houses perched on Jabal Ba'dan slopes
  const villageSpots: Array<[number, number]> = [
    [295, 112],
    [340, 108],
    [390, 52],
    [392, -108],
    [418, -142],
    [495, -92],
    [492, -155],
    [360, -135],
    [275, -130],
  ];
  villageSpots.forEach(([vx, vz], idx) => {
    const q = queryClosestRoad(vx, vz);
    if (q.distance > 11) {
      buildings.push({
        id: `village_${idx}`,
        x: vx,
        z: vz,
        y: groundHeightAt(vx, vz),
        width: 10 + (idx % 3) * 2,
        depth: 9,
        height: 11 + (idx % 2) * 3.5,
        rotationY: idx * 0.7,
        style: 'yemeni_tower',
        colorHex: yemeniStone[idx % yemeniStone.length],
        accentHex: '#f5f2eb',
        floors: 3 + (idx % 2),
      });
    }
  });

  return buildings;
}

export function isPointNearFuelStation(x: number, z: number): boolean {
  for (const lm of LANDMARKS) {
    if (lm.type === 'fuel' && Math.hypot(x - lm.x, z - lm.z) < lm.radius) {
      return true;
    }
  }
  return false;
}
