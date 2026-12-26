/**
 * Ibb Ring Road (الطريق الدائري - مدينة إب، اليمن) — Sequential Segment Registry & Segment 01 GIS Dataset.
 *
 * IMPORTANT PROVENANCE & HONESTY NOTE:
 * - Real corridor alignment and junction names (جولة غرب العدين، مثلث المواصلات، جامعة إب، جولة تعز، جولة شمال إب)
 *   are anchored to published OpenStreetMap / GeoNames / Mapcarta references for Ibb City, Yemen.
 * - No restricted Google Street View / Google Earth tiles were scraped, and no unverified third-party shop
 *   names or logos were invented.
 * - Because frame-by-frame licensed driving video and overlapping field photos of Segment 01 have not yet been
 *   uploaded by the user, every building facade and shopfront in Segment 01 is explicitly tagged as a
 *   PROVISIONAL regional Yemeni PBR reconstruction (`photogrammetryStatus: 'pending_field_photos'`,
 *   `isProvisional: true`) ready to be replaced 1-to-1 once real field photography is supplied.
 */

export type RingRoadSegmentStatus = 'reconstructed_provisional_facades' | 'planned_next';

export interface RingRoadLoopSegmentMeta {
  id: string;
  index: number;
  nameAr: string;
  nameEn: string;
  startPointIdx: number;
  endPointIdx: number;
  startNodeId: string;
  endNodeId: string;
  status: RingRoadSegmentStatus;
  accuracyLevel: 'corridor_aligned_provisional_facades' | 'base_road_only';
  widthM: number;
  lanes: number;
}

export type RingBuildingArchetype =
  | 'stone_retail_block'
  | 'stucco_mixed_use'
  | 'glass_showroom'
  | 'corner_arcade'
  | 'service_workshop'
  | 'yemeni_apartment_tower';

export interface RingRoadBuildingDef {
  id: string;
  labelAr: string;
  labelEn: string;
  side: 'west_outer' | 'east_inner';
  /** Parameter along Segment 01 centerline curve (0.0 = start at odain_west, 1.0 = end at ring_sw) */
  t: number;
  /** Perpendicular setback distance from centerline (meters). Asphalt half-width = 7.0m. */
  setbackM: number;
  x: number;
  z: number;
  y: number;
  lat: number;
  lon: number;
  rotationY: number;
  width: number;
  depth: number;
  floors: number;
  heightM: number;
  archetype: RingBuildingArchetype;
  facadeMaterial: 'yemeni_stone' | 'concrete_stucco' | 'warm_plaster' | 'ochre_stucco';
  tintHex: number;
  awningColor: number;
  signBg: string;
  signAccent: string;
  signTextAr: string;
  shopBays: number;
  hasParkingApron: boolean;
  hasBalconies: boolean;
  hasRolledShutters: boolean;
  hasGlassArcade: boolean;
  hasAcUnits: boolean;
  hasRooftopTanks: boolean;
  hasSatelliteDish: boolean;
  hasCanopy: boolean;
  interiorGlow: boolean;
  dataSource: 'provisional_yemeni_archetype' | 'regional_reference_estimate';
  confidence: 'approximate_provisional' | 'medium_reference';
  photogrammetryStatus: 'pending_field_photos';
  isProvisional: true;
  notes: string;
}

// Mirrors ibbGeo.ts projection so ringRoadData stays pure & cycle-free
const IBB_ORIGIN_LAT = 13.9667;
const IBB_ORIGIN_LON = 44.1667;
const METERS_PER_DEG_LAT = 110640;
const METERS_PER_DEG_LON = 108100;
const MAP_SCALE = 0.22;

function toLatLon(x: number, z: number): { lat: number; lon: number } {
  return {
    lat: Number((IBB_ORIGIN_LAT - z / (METERS_PER_DEG_LAT * MAP_SCALE)).toFixed(6)),
    lon: Number((IBB_ORIGIN_LON + x / (METERS_PER_DEG_LON * MAP_SCALE)).toFixed(6)),
  };
}

/**
 * Full 8-segment clockwise breakdown of Ibb Ring Road (`ring_road`, 57 Catmull-Rom points, idx 0..56).
 * Every adjacent segment shares its exact endpoint index so elevation & heading never jump.
 */
export const RING_ROAD_SEGMENTS: RingRoadLoopSegmentMeta[] = [
  {
    id: 'ring_seg01',
    index: 1,
    nameAr: 'المقطع 01: الدائري الغربي (جولة غرب العدين ↔ الجنوب الغربي)',
    nameEn: 'Segment 01: West Ring Road (West Al-Odain Rbt ↔ SW Ring)',
    startPointIdx: 14,
    endPointIdx: 21,
    startNodeId: 'odain_west',
    endNodeId: 'ring_sw',
    status: 'reconstructed_provisional_facades',
    accuracyLevel: 'corridor_aligned_provisional_facades',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg02',
    index: 2,
    nameAr: 'المقطع 02: الجنوب الغربي (محور الملعب وجامعة إب ↔ جولة تعز)',
    nameEn: 'Segment 02: SW Ring (Stadium & Ibb University ↔ Taiz Roundabout)',
    startPointIdx: 21,
    endPointIdx: 28,
    startNodeId: 'ring_sw',
    endNodeId: 'taiz_south',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg03',
    index: 3,
    nameAr: 'المقطع 03: الجنوب الشرقي (جولة الجامعة ↔ الدائري الجنوبي الشرقي)',
    nameEn: 'Segment 03: SE Ring (University Rbt ↔ SE Ring)',
    startPointIdx: 28,
    endPointIdx: 35,
    startNodeId: 'taiz_south',
    endNodeId: 'ring_se',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg04',
    index: 4,
    nameAr: 'المقطع 04: الدائري الشرقي (الجنوب الشرقي ↔ مفرق جبل بعدان)',
    nameEn: 'Segment 04: East Ring (SE Ring ↔ Jabal Baadan Turnoff)',
    startPointIdx: 35,
    endPointIdx: 42,
    startNodeId: 'ring_se',
    endNodeId: 'baadan_base',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg05',
    index: 5,
    nameAr: 'المقطع 05: الشمال الشرقي (مفرق بعدان ↔ الدائري الشمالي الشرقي)',
    nameEn: 'Segment 05: NE Ring (Baadan Base ↔ NE Ring)',
    startPointIdx: 42,
    endPointIdx: 49,
    startNodeId: 'baadan_base',
    endNodeId: 'ring_ne',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg06',
    index: 6,
    nameAr: 'المقطع 06: الدائري الشمالي (الشمال الشرقي ↔ جولة شمال إب)',
    nameEn: 'Segment 06: North Ring (NE Ring ↔ North Sanaa Rbt)',
    startPointIdx: 49,
    endPointIdx: 56,
    startNodeId: 'ring_ne',
    endNodeId: 'north_junc',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg07',
    index: 7,
    nameAr: 'المقطع 07: الشمال الغربي (جولة شمال إب ↔ الدائري الشمالي الغربي)',
    nameEn: 'Segment 07: NW Ring (North Rbt ↔ NW Ring)',
    startPointIdx: 0,
    endPointIdx: 7,
    startNodeId: 'north_junc',
    endNodeId: 'ring_nw',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
  {
    id: 'ring_seg08',
    index: 8,
    nameAr: 'المقطع 08: الغرب العلوي (الشمالي الغربي ↔ جولة غرب العدين)',
    nameEn: 'Segment 08: Upper West Ring (NW Ring ↔ West Al-Odain Rbt)',
    startPointIdx: 7,
    endPointIdx: 14,
    startNodeId: 'ring_nw',
    endNodeId: 'odain_west',
    status: 'planned_next',
    accuracyLevel: 'base_road_only',
    widthM: 14.0,
    lanes: 4,
  },
];

// Exact Segment 01 control points copied directly from ibbGeo.ts `ring_road` subdivided pts [14..21]
export const RING_SEG01_POINTS: Array<{ x: number; z: number; y: number }> = [
  { x: -250.0, z: 12.0, y: 2.0 },
  { x: -249.99, z: 38.9, y: 1.94 },
  { x: -248.34, z: 67.43, y: 2.02 },
  { x: -244.74, z: 96.46, y: 2.2 },
  { x: -238.91, z: 124.86, y: 2.43 },
  { x: -230.54, z: 151.5, y: 2.67 },
  { x: -219.34, z: 175.26, y: 2.87 },
  { x: -205.0, z: 195.0, y: 3.0 },
];

export const RING_SEG01_SPEC = {
  id: 'ring_seg01',
  carriagewayWidthM: 14.0,
  medianWidthM: 1.75,
  sidewalkWidthM: 2.8,
  parkingApronWidthM: 5.2,
  lanes: 4,
  /** Approximate curve parameter values for crosswalk / median turning breaks */
  crosswalkParams: [0.22, 0.5, 0.78] as const,
  /** Tight bounding box around the reconstructed Segment 01 corridor (excludes filler buildings & random trees) */
  pilotBounds: {
    minX: -292,
    maxX: -176,
    minZ: 28,
    maxZ: 202,
  },
} as const;

export interface RingCurveSample {
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
  /** Outward (West) unit normal pointing away from city center */
  nx: number;
  nz: number;
  headingRad: number;
}

/** Sample position, tangent, and outward (West) normal along Segment 01 centerline (`t` in [0, 1]). */
export function sampleRingSeg01(tRaw: number): RingCurveSample {
  const t = Math.max(0, Math.min(1, tRaw));
  const maxIdx = RING_SEG01_POINTS.length - 1;
  const f = t * maxIdx;
  const i0 = Math.min(maxIdx - 1, Math.floor(f));
  const localT = f - i0;
  const a = RING_SEG01_POINTS[i0];
  const b = RING_SEG01_POINTS[i0 + 1];
  const x = a.x + (b.x - a.x) * localT;
  const z = a.z + (b.z - a.z) * localT;
  const y = a.y + (b.y - a.y) * localT;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  // Since travel goes south (+Z), (-tz, tx) points West (-X, outward)
  const nx = -tz;
  const nz = tx;
  return { x, z, y, tx, tz, nx, nz, headingRad: Math.atan2(tx, tz) };
}

/** Checks if a world XZ point lies inside the reconstructed Segment 01 exclusion corridor. */
export function isInsideRingSeg01Pilot(x: number, z: number): boolean {
  const b = RING_SEG01_SPEC.pilotBounds;
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return false;
  // Measure perpendicular distance to the Segment 01 polyline so corners stay clean
  let minD = Infinity;
  for (let i = 0; i < RING_SEG01_POINTS.length - 1; i++) {
    const a = RING_SEG01_POINTS[i];
    const c = RING_SEG01_POINTS[i + 1];
    const abx = c.x - a.x;
    const abz = c.z - a.z;
    const l2 = abx * abx + abz * abz;
    const u = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (l2 || 1)));
    const d = Math.hypot(x - (a.x + abx * u), z - (a.z + abz * u));
    if (d < minD) minD = d;
  }
  return minD <= 34;
}

interface BuildingSeedSpec {
  id: string;
  labelAr: string;
  labelEn: string;
  side: 'west_outer' | 'east_inner';
  t: number;
  setbackM: number;
  width: number;
  depth: number;
  floors: number;
  heightM: number;
  archetype: RingBuildingArchetype;
  facadeMaterial: RingRoadBuildingDef['facadeMaterial'];
  tintHex: number;
  awningColor: number;
  signBg: string;
  signAccent: string;
  signTextAr: string;
  shopBays: number;
  hasParkingApron: boolean;
  hasBalconies: boolean;
  hasRolledShutters: boolean;
  hasGlassArcade: boolean;
  hasAcUnits: boolean;
  hasRooftopTanks: boolean;
  hasSatelliteDish: boolean;
  hasCanopy: boolean;
  interiorGlow: boolean;
  confidence: RingRoadBuildingDef['confidence'];
  notes: string;
}

const BUILDING_SEEDS: BuildingSeedSpec[] = [
  // === WEST / OUTER SIDE (right-hand side when driving south from West Al-Odain Roundabout) ===
  {
    id: 'w01_corner_arcade',
    labelAr: 'عمارة زاوية مدخل الدائري الغربي (مؤقتة)',
    labelEn: 'West Ring North Corner Block (Provisional)',
    side: 'west_outer',
    t: 0.16,
    setbackM: 21.5,
    width: 17.5,
    depth: 13.5,
    floors: 4,
    heightM: 14.4,
    archetype: 'corner_arcade',
    facadeMaterial: 'yemeni_stone',
    tintHex: 0xffffff,
    awningColor: 0x204d3a,
    signBg: '#1c4031',
    signAccent: '#e2bd5d',
    signTextAr: 'محلات تجارية - واجهة مؤقتة',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Provisional Yemeni stone commercial corner south of West Al-Odain Roundabout.',
  },
  {
    id: 'w02_showroom_glass',
    labelAr: 'معرض تجاري بزجاج أمامي (مؤقت)',
    labelEn: 'West Glass Retail Showroom (Provisional)',
    side: 'west_outer',
    t: 0.29,
    setbackM: 22.8,
    width: 20.0,
    depth: 14.5,
    floors: 3,
    heightM: 11.8,
    archetype: 'glass_showroom',
    facadeMaterial: 'concrete_stucco',
    tintHex: 0xf4f0e8,
    awningColor: 0x1e3c5c,
    signBg: '#1b314a',
    signAccent: '#f0ca60',
    signTextAr: 'معرض الدائري - غير موثق',
    shopBays: 4,
    hasParkingApron: true,
    hasBalconies: false,
    hasRolledShutters: false,
    hasGlassArcade: true,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Wide glass retail bay with customer parking apron; logo/name left neutral pending photos.',
  },
  {
    id: 'w03_service_bay',
    labelAr: 'مبنى خدمات وصيانة سيارات (مؤقت)',
    labelEn: 'West Auto Service & Spare Parts Block (Provisional)',
    side: 'west_outer',
    t: 0.43,
    setbackM: 22.0,
    width: 16.5,
    depth: 13.0,
    floors: 2,
    heightM: 8.6,
    archetype: 'service_workshop',
    facadeMaterial: 'warm_plaster',
    tintHex: 0xe6dac6,
    awningColor: 0x8f3f29,
    signBg: '#692a1b',
    signAccent: '#f2e8d2',
    signTextAr: 'خدمات وصيانة - بانتظار صور',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: false,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Low-rise service workshop & drive-in bay typical of ring road frontage.',
  },
  {
    id: 'w04_stone_mixed',
    labelAr: 'عمارة حجرية سكنية وتجارية (مؤقتة)',
    labelEn: 'West Yemeni Stone Mixed-Use (Provisional)',
    side: 'west_outer',
    t: 0.58,
    setbackM: 21.8,
    width: 18.2,
    depth: 14.0,
    floors: 5,
    heightM: 17.6,
    archetype: 'yemeni_apartment_tower',
    facadeMaterial: 'yemeni_stone',
    tintHex: 0xead8c0,
    awningColor: 0x264866,
    signBg: '#1c344a',
    signAccent: '#e6c15a',
    signTextAr: 'عمارة الدائري - واجهة تقريبية',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: false,
    interiorGlow: false,
    confidence: 'medium_reference',
    notes: 'Five-story dressed Yemeni stone facade with residential balconies above retail.',
  },
  {
    id: 'w05_stucco_retail',
    labelAr: 'صف محلات تجارية مغلقة ومفتوحة (مؤقت)',
    labelEn: 'West Stucco Retail Frontage (Provisional)',
    side: 'west_outer',
    t: 0.72,
    setbackM: 22.4,
    width: 19.0,
    depth: 13.8,
    floors: 3,
    heightM: 11.4,
    archetype: 'stucco_mixed_use',
    facadeMaterial: 'ochre_stucco',
    tintHex: 0xdfd0b4,
    awningColor: 0x7b5c26,
    signBg: '#3e3018',
    signAccent: '#f2ce66',
    signTextAr: 'متاجر الدائري الغربي - مؤقت',
    shopBays: 4,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Ochre-stucco mixed commercial strip near SW turning break.',
  },
  {
    id: 'w06_south_corner',
    labelAr: 'عمارة زاوية الدائري الجنوبي الغربي (مؤقتة)',
    labelEn: 'West Ring South Bend Block (Provisional)',
    side: 'west_outer',
    t: 0.86,
    setbackM: 22.2,
    width: 16.0,
    depth: 13.2,
    floors: 4,
    heightM: 14.0,
    archetype: 'stone_retail_block',
    facadeMaterial: 'yemeni_stone',
    tintHex: 0xd9c7ad,
    awningColor: 0x5f2d34,
    signBg: '#461e24',
    signAccent: '#f0e4cd',
    signTextAr: 'واجهة زاوية - غير مؤكدة',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: false,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Anchors the transition from Segment 01 into Segment 02 heading toward Ibb Stadium.',
  },

  // === EAST / INNER SIDE (left-hand side when driving south, facing city core) ===
  {
    id: 'e01_stone_retail',
    labelAr: 'مبنى تجاري شرقي - مدخل العدين (مؤقت)',
    labelEn: 'East Retail Block (Provisional)',
    side: 'east_inner',
    t: 0.17,
    setbackM: 21.8,
    width: 18.0,
    depth: 13.6,
    floors: 4,
    heightM: 14.2,
    archetype: 'stone_retail_block',
    facadeMaterial: 'yemeni_stone',
    tintHex: 0xefe1cb,
    awningColor: 0x6a2c24,
    signBg: '#4b1f1a',
    signAccent: '#f2e4c8',
    signTextAr: 'محلات الدائري - غير مؤكدة',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'East frontage framing the entrance to West Ring Road.',
  },
  {
    id: 'e02_stucco_offices',
    labelAr: 'مبنى مكاتب ومتاجر (مؤقت)',
    labelEn: 'East Offices & Retail Stucco Block (Provisional)',
    side: 'east_inner',
    t: 0.31,
    setbackM: 21.6,
    width: 17.0,
    depth: 14.2,
    floors: 5,
    heightM: 17.4,
    archetype: 'stucco_mixed_use',
    facadeMaterial: 'concrete_stucco',
    tintHex: 0xe6e0d4,
    awningColor: 0x204b39,
    signBg: '#17382b',
    signAccent: '#ecc358',
    signTextAr: 'مكاتب ومحلات - واجهة مؤقتة',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: false,
    interiorGlow: true,
    confidence: 'medium_reference',
    notes: 'Cream stucco mid-rise typical of west-inner urban Ibb corridor.',
  },
  {
    id: 'e03_glass_commercial',
    labelAr: 'مجمع واجهة زجاجية (مؤقت)',
    labelEn: 'East Glass Commercial Frontage (Provisional)',
    side: 'east_inner',
    t: 0.44,
    setbackM: 23.0,
    width: 21.0,
    depth: 14.8,
    floors: 3,
    heightM: 12.2,
    archetype: 'glass_showroom',
    facadeMaterial: 'warm_plaster',
    tintHex: 0xede5d7,
    awningColor: 0x1d3b5c,
    signBg: '#162c47',
    signAccent: '#f0ca5c',
    signTextAr: 'مجمع تجاري - بانتظار توثيق',
    shopBays: 4,
    hasParkingApron: true,
    hasBalconies: false,
    hasRolledShutters: false,
    hasGlassArcade: true,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Glass commercial block set back with paved pull-in apron for safe stopping.',
  },
  {
    id: 'e04_stone_tower',
    labelAr: 'عمارة حجر يمني 4 طوابق (مؤقتة)',
    labelEn: 'East Yemeni Stone 4-Floor Block (Provisional)',
    side: 'east_inner',
    t: 0.59,
    setbackM: 21.8,
    width: 15.8,
    depth: 13.4,
    floors: 4,
    heightM: 14.6,
    archetype: 'yemeni_apartment_tower',
    facadeMaterial: 'yemeni_stone',
    tintHex: 0xdcc5a6,
    awningColor: 0x874028,
    signBg: '#5e2b1b',
    signAccent: '#f5e8cc',
    signTextAr: 'عمارة حجرية - واجهة تقريبية',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: true,
    interiorGlow: false,
    confidence: 'approximate_provisional',
    notes: 'Traditional sandstone bands with modern ground-level shutters.',
  },
  {
    id: 'e05_corner_mixed',
    labelAr: 'صف محلات وورشة خفيفة (مؤقت)',
    labelEn: 'East Light Retail & Corner Shops (Provisional)',
    side: 'east_inner',
    t: 0.73,
    setbackM: 22.0,
    width: 18.6,
    depth: 13.5,
    floors: 2,
    heightM: 8.8,
    archetype: 'service_workshop',
    facadeMaterial: 'ochre_stucco',
    tintHex: 0xe3d1b4,
    awningColor: 0x2a5442,
    signBg: '#1e3e30',
    signAccent: '#f2ca5e',
    signTextAr: 'صف محلات - غير موثق',
    shopBays: 4,
    hasParkingApron: true,
    hasBalconies: false,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    hasCanopy: true,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Low-rise commercial shops transitioning smoothly toward SW Ring curve.',
  },
  {
    id: 'e06_south_apartment',
    labelAr: 'عمارة سكنية وتجارية جنوبية (مؤقتة)',
    labelEn: 'East South Bend Apartment Block (Provisional)',
    side: 'east_inner',
    t: 0.87,
    setbackM: 22.4,
    width: 16.4,
    depth: 13.6,
    floors: 4,
    heightM: 14.3,
    archetype: 'corner_arcade',
    facadeMaterial: 'concrete_stucco',
    tintHex: 0xe4dfd5,
    awningColor: 0x26445f,
    signBg: '#1b3044',
    signAccent: '#f2e4c8',
    signTextAr: 'عمارة سكنية - بانتظار صور',
    shopBays: 3,
    hasParkingApron: true,
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    hasCanopy: false,
    interiorGlow: true,
    confidence: 'approximate_provisional',
    notes: 'Matches the curve approaching Segment 02 near Ibb Stadium.',
  },
];

export const RING_SEG01_BUILDINGS: RingRoadBuildingDef[] = BUILDING_SEEDS.map((s) => {
  const sample = sampleRingSeg01(s.t);
  const sideSign = s.side === 'west_outer' ? 1 : -1;
  const x = Number((sample.x + sample.nx * sideSign * s.setbackM).toFixed(2));
  const z = Number((sample.z + sample.nz * sideSign * s.setbackM).toFixed(2));
  // Front facade (+local Z) faces INWARD toward the road centerline
  const toRoadX = sample.x - x;
  const toRoadZ = sample.z - z;
  const rotationY = Math.atan2(toRoadX, toRoadZ);
  const coords = toLatLon(x, z);
  return {
    id: s.id,
    labelAr: s.labelAr,
    labelEn: s.labelEn,
    side: s.side,
    t: s.t,
    setbackM: s.setbackM,
    x,
    z,
    y: sample.y,
    lat: coords.lat,
    lon: coords.lon,
    rotationY,
    width: s.width,
    depth: s.depth,
    floors: s.floors,
    heightM: s.heightM,
    archetype: s.archetype,
    facadeMaterial: s.facadeMaterial,
    tintHex: s.tintHex,
    awningColor: s.awningColor,
    signBg: s.signBg,
    signAccent: s.signAccent,
    signTextAr: s.signTextAr,
    shopBays: s.shopBays,
    hasParkingApron: s.hasParkingApron,
    hasBalconies: s.hasBalconies,
    hasRolledShutters: s.hasRolledShutters,
    hasGlassArcade: s.hasGlassArcade,
    hasAcUnits: s.hasAcUnits,
    hasRooftopTanks: s.hasRooftopTanks,
    hasSatelliteDish: s.hasSatelliteDish,
    hasCanopy: s.hasCanopy,
    interiorGlow: s.interiorGlow,
    dataSource: s.confidence === 'medium_reference' ? 'regional_reference_estimate' : 'provisional_yemeni_archetype',
    confidence: s.confidence,
    photogrammetryStatus: 'pending_field_photos',
    isProvisional: true,
    notes: s.notes,
  };
});

export function getRingSeg01Summary() {
  let westCount = 0;
  let eastCount = 0;
  let mediumRef = 0;
  let provisional = 0;
  for (const b of RING_SEG01_BUILDINGS) {
    if (b.side === 'west_outer') westCount++;
    else eastCount++;
    if (b.confidence === 'medium_reference') mediumRef++;
    else provisional++;
  }
  return {
    segmentCountTotal: RING_ROAD_SEGMENTS.length,
    reconstructedSegments: 1,
    totalBuildings: RING_SEG01_BUILDINGS.length,
    westCount,
    eastCount,
    mediumRef,
    provisional,
    pendingFieldPhotos: RING_SEG01_BUILDINGS.length,
  };
}
