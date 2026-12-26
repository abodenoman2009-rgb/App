/**
 * Phase 01 GIS Reference & Provenance Dataset — Taiz Street (شارع تعز), Ibb, Yemen.
 *
 * IMPORTANT PROVENANCE NOTE:
 * - Coordinates are anchored to published OpenStreetMap / GeoNames / Mapcarta references
 *   for central Ibb City (13.9667 N, 44.1667 E), Al-Mashannah, Taiz Street (13.9541 N, 44.1792 E),
 *   and nearby mapped landmarks (Jaami' Al-Rahman, Mazaya Center, Ibb Stadium).
 * - Individual building silhouettes and storefronts in the browser simulator are procedural PBR
 *   reconstructions matching regional Yemeni architecture and street alignment, NOT photogrammetry
 *   scans of exact real-world facades. Every entry carries an explicit `dataSource`, `confidence`,
 *   and `photogrammetryStatus` tag.
 */

export type GisDataSource =
  | 'osm_mapped_landmark'
  | 'regional_reference_estimate'
  | 'provisional_yemeni_archetype';

export type GisConfidence = 'verified_landmark' | 'medium_reference' | 'approximate_provisional';

export interface TaizPhase01Building {
  id: string;
  nameAr: string;
  nameEn: string;
  side: 'east' | 'west';
  x: number;
  z: number;
  lat: number;
  lon: number;
  width: number;
  depth: number;
  floors: number;
  heightM: number;
  rotationY: number;
  archetype:
    | 'taiz_mosque_rahman'
    | 'taiz_mall_mazaya'
    | 'taiz_stone_commercial'
    | 'taiz_stucco_commercial'
    | 'taiz_corner_mixed';
  facadeMaterial: 'yemeni_stone' | 'concrete_stucco';
  awningColor: number;
  signBg: string;
  signAccent: string;
  hasBalconies: boolean;
  hasRolledShutters: boolean;
  hasGlassArcade: boolean;
  hasAcUnits: boolean;
  hasRooftopTanks: boolean;
  hasSatelliteDish: boolean;
  dataSource: GisDataSource;
  confidence: GisConfidence;
  photogrammetryStatus: 'pending_field_photos';
  notes: string;
}

export const TAIZ_STREET_SPEC = {
  id: 'taiz_street',
  nameAr: 'شارع تعز - المرحلة 01',
  nameEn: 'Taiz Street – Phase 01 Reconstruction',
  originLat: 13.9667,
  originLon: 44.178,
  southAnchorLat: 13.9541,
  southAnchorLon: 44.1792,
  elevationRangeM: [1980, 2050] as const,
  carriagewayWidthM: 18.4, // Dual carriageway + central median island
  medianWidthM: 2.0,
  sidewalkWidthM: 3.0,
  lanes: 4,
  crosswalkZ: [28, 72, 118, 162],
  pilotBounds: {
    minX: -48,
    maxX: 38,
    minZ: 22,
    maxZ: 180,
  },
} as const;

/**
 * Interpolates the Taiz Street centerline X position at a given Z coordinate.
 * Mirrors ROAD_SEGMENTS['taiz_street'] in ibbGeo.ts: (0,0) -> (-12,130) -> (-26,255) -> (-38,360).
 */
export function taizCenterXAtZ(z: number): number {
  if (z <= 130) {
    return (z / 130) * -12;
  }
  if (z <= 255) {
    return -12 + ((z - 130) / 125) * -14;
  }
  return -26 + ((z - 255) / 105) * -12;
}

/** Tangent bearing angle so flanking buildings align strictly parallel to Taiz Street. */
export const TAIZ_CORRIDOR_ROT_Y = Math.atan2(-12, 130); // ~ -0.092 rad

function makeTaizCoords(x: number, z: number): { lat: number; lon: number } {
  const lon = 44.1667 + x / (108100 * 0.22);
  const lat = 13.9667 - z / (110640 * 0.22);
  return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
}

/**
 * First accurately aligned Taiz Street Pilot Block (Blocks A & B, z = 34m .. 166m).
 * Zero random overlapping filler buildings are allowed inside `TAIZ_STREET_SPEC.pilotBounds`.
 */
export const TAIZ_STREET_PHASE01_BUILDINGS: TaizPhase01Building[] = [
  // === WEST SIDE (Heading South: right-hand frontage) ===
  {
    id: 'taiz_w01_corner',
    nameAr: 'عمارة مدخل شارع تعز الغربية',
    nameEn: 'Taiz Entrance West Commercial Block',
    side: 'west',
    x: taizCenterXAtZ(38) - 19.6,
    z: 38,
    ...makeTaizCoords(taizCenterXAtZ(38) - 19.6, 38),
    width: 15.5,
    depth: 13.2,
    floors: 4,
    heightM: 14.2,
    rotationY: TAIZ_CORRIDOR_ROT_Y + Math.PI / 2,
    archetype: 'taiz_corner_mixed',
    facadeMaterial: 'yemeni_stone',
    awningColor: 0x20523c,
    signBg: '#194533',
    signAccent: '#e8bd54',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    dataSource: 'provisional_yemeni_archetype',
    confidence: 'approximate_provisional',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Provisional Yemeni stone-and-gypsum commercial corner matching corridor setback.',
  },
  {
    id: 'taiz_w02_mazaya',
    nameAr: 'مزايا سنتر (تمثيل معماري تقريبي)',
    nameEn: 'Mazaya Center (Provisional)',
    side: 'west',
    x: taizCenterXAtZ(62) - 21.0,
    z: 62,
    ...makeTaizCoords(taizCenterXAtZ(62) - 21.0, 62),
    width: 24.0,
    depth: 16.5,
    floors: 4,
    heightM: 15.8,
    rotationY: TAIZ_CORRIDOR_ROT_Y + Math.PI / 2,
    archetype: 'taiz_mall_mazaya',
    facadeMaterial: 'concrete_stucco',
    awningColor: 0x1c3d5e,
    signBg: '#193553',
    signAccent: '#f2ca58',
    hasBalconies: false,
    hasRolledShutters: false,
    hasGlassArcade: true,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    dataSource: 'osm_mapped_landmark',
    confidence: 'medium_reference',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Landmark name & corridor sector verified via Mapcarta/OSM; facade proportions provisional pending field photography.',
  },
  {
    id: 'taiz_w03_shops',
    nameAr: 'عمارة تجارية - صيدليات وتجهيزات',
    nameEn: 'West Retail & Pharmacy Block',
    side: 'west',
    x: taizCenterXAtZ(90) - 19.8,
    z: 90,
    ...makeTaizCoords(taizCenterXAtZ(90) - 19.8, 90),
    width: 19.0,
    depth: 13.8,
    floors: 3,
    heightM: 11.4,
    rotationY: TAIZ_CORRIDOR_ROT_Y + Math.PI / 2,
    archetype: 'taiz_stucco_commercial',
    facadeMaterial: 'concrete_stucco',
    awningColor: 0x9e3f27,
    signBg: '#6d251e',
    signAccent: '#f0e6cf',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    dataSource: 'provisional_yemeni_archetype',
    confidence: 'approximate_provisional',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Provisional concrete stucco retail block typical of central Taiz Street.',
  },
  {
    id: 'taiz_w04_stone_tower',
    nameAr: 'عمارة حجرية سكنية وتجارية',
    nameEn: 'West Stone Mixed-Use Tower',
    side: 'west',
    x: taizCenterXAtZ(114) - 20.2,
    z: 114,
    ...makeTaizCoords(taizCenterXAtZ(114) - 20.2, 114),
    width: 17.5,
    depth: 14.0,
    floors: 5,
    heightM: 17.6,
    rotationY: TAIZ_CORRIDOR_ROT_Y + Math.PI / 2,
    archetype: 'taiz_stone_commercial',
    facadeMaterial: 'yemeni_stone',
    awningColor: 0x26445f,
    signBg: '#1c3246',
    signAccent: '#e8bc54',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    dataSource: 'regional_reference_estimate',
    confidence: 'medium_reference',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Multi-story dressed stone facade with ground-floor retail arcades reflecting regional Ibb architecture.',
  },
  {
    id: 'taiz_w05_souq',
    nameAr: 'مجمع السوق التجاري - تعز',
    nameEn: 'West Commercial Souq Building',
    side: 'west',
    x: taizCenterXAtZ(146) - 20.8,
    z: 146,
    ...makeTaizCoords(taizCenterXAtZ(146) - 20.8, 146),
    width: 22.0,
    depth: 15.0,
    floors: 3,
    heightM: 11.2,
    rotationY: TAIZ_CORRIDOR_ROT_Y + Math.PI / 2,
    archetype: 'taiz_stucco_commercial',
    facadeMaterial: 'concrete_stucco',
    awningColor: 0x87672a,
    signBg: '#3b301c',
    signAccent: '#f2ca58',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    dataSource: 'provisional_yemeni_archetype',
    confidence: 'approximate_provisional',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Provisional souq commercial frontage near Central Market junction.',
  },

  // === EAST SIDE (Heading South: left-hand frontage) ===
  {
    id: 'taiz_e01_corner',
    nameAr: 'عمارة مدخل شارع تعز الشرقية',
    nameEn: 'Taiz Entrance East Commercial Block',
    side: 'east',
    x: taizCenterXAtZ(38) + 19.6,
    z: 38,
    ...makeTaizCoords(taizCenterXAtZ(38) + 19.6, 38),
    width: 16.5,
    depth: 13.5,
    floors: 4,
    heightM: 14.0,
    rotationY: TAIZ_CORRIDOR_ROT_Y - Math.PI / 2,
    archetype: 'taiz_stone_commercial',
    facadeMaterial: 'yemeni_stone',
    awningColor: 0x702d34,
    signBg: '#4c1d22',
    signAccent: '#f4e8ce',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    dataSource: 'provisional_yemeni_archetype',
    confidence: 'approximate_provisional',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Provisional Yemeni stone facade flanking eastern sidewalk.',
  },
  {
    id: 'taiz_e02_mosque_rahman',
    nameAr: 'جامع الرحمن - شارع تعز',
    nameEn: 'Jaami Al-Rahman (Taiz Street)',
    side: 'east',
    x: taizCenterXAtZ(68) + 22.8,
    z: 68,
    ...makeTaizCoords(taizCenterXAtZ(68) + 22.8, 68),
    width: 22.0,
    depth: 18.5,
    floors: 2,
    heightM: 10.6,
    rotationY: TAIZ_CORRIDOR_ROT_Y - Math.PI / 2,
    archetype: 'taiz_mosque_rahman',
    facadeMaterial: 'yemeni_stone',
    awningColor: 0x1e613e,
    signBg: '#164d31',
    signAccent: '#e8c154',
    hasBalconies: false,
    hasRolledShutters: false,
    hasGlassArcade: false,
    hasAcUnits: false,
    hasRooftopTanks: false,
    hasSatelliteDish: false,
    dataSource: 'osm_mapped_landmark',
    confidence: 'verified_landmark',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Named landmark verified along Taiz Street in Ibb via Mapcarta/OSM; mosque dome & minaret are provisional regional geometry pending reference photography.',
  },
  {
    id: 'taiz_e03_stucco',
    nameAr: 'مبنى مكاتب ومتاجر - الشرق',
    nameEn: 'East Offices & Retail Building',
    side: 'east',
    x: taizCenterXAtZ(94) + 20.6,
    z: 94,
    ...makeTaizCoords(taizCenterXAtZ(94) + 20.6, 94),
    width: 18.5,
    depth: 14.5,
    floors: 5,
    heightM: 17.5,
    rotationY: TAIZ_CORRIDOR_ROT_Y - Math.PI / 2,
    archetype: 'taiz_stucco_commercial',
    facadeMaterial: 'concrete_stucco',
    awningColor: 0x204d38,
    signBg: '#173b2a',
    signAccent: '#f0c558',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    dataSource: 'regional_reference_estimate',
    confidence: 'medium_reference',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Tall cream stucco mixed-use building reflecting central commercial density.',
  },
  {
    id: 'taiz_e04_stone_shops',
    nameAr: 'عمارة تجارية حجرية - تقاطع تعز',
    nameEn: 'East Stone Retail Corner',
    side: 'east',
    x: taizCenterXAtZ(142) + 20.4,
    z: 142,
    ...makeTaizCoords(taizCenterXAtZ(142) + 20.4, 142),
    width: 16.8,
    depth: 13.8,
    floors: 4,
    heightM: 14.4,
    rotationY: TAIZ_CORRIDOR_ROT_Y - Math.PI / 2,
    archetype: 'taiz_stone_commercial',
    facadeMaterial: 'yemeni_stone',
    awningColor: 0x9c4529,
    signBg: '#6c2d1b',
    signAccent: '#f5ebcf',
    hasBalconies: true,
    hasRolledShutters: true,
    hasGlassArcade: false,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: true,
    dataSource: 'provisional_yemeni_archetype',
    confidence: 'approximate_provisional',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Provisional sandstone commercial building anchoring the intersection corner.',
  },
  {
    id: 'taiz_e05_south_block',
    nameAr: 'مبنى تجاري جنوبي - شارع تعز',
    nameEn: 'East South Taiz Commercial Block',
    side: 'east',
    x: taizCenterXAtZ(164) + 20.8,
    z: 164,
    ...makeTaizCoords(taizCenterXAtZ(164) + 20.8, 164),
    width: 19.0,
    depth: 14.5,
    floors: 3,
    heightM: 11.4,
    rotationY: TAIZ_CORRIDOR_ROT_Y - Math.PI / 2,
    archetype: 'taiz_mall_mazaya',
    facadeMaterial: 'concrete_stucco',
    awningColor: 0x223b5e,
    signBg: '#192b46',
    signAccent: '#f0e2c6',
    hasBalconies: false,
    hasRolledShutters: false,
    hasGlassArcade: true,
    hasAcUnits: true,
    hasRooftopTanks: true,
    hasSatelliteDish: false,
    dataSource: 'provisional_yemeni_archetype',
    confidence: 'approximate_provisional',
    photogrammetryStatus: 'pending_field_photos',
    notes: 'Provisional modern glass-and-stucco retail frontage facing west.',
  },
];

export function isInsideTaizPhase01Pilot(x: number, z: number): boolean {
  const b = TAIZ_STREET_SPEC.pilotBounds;
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export function getTaizPhase01Summary(): {
  totalBuildings: number;
  verifiedLandmarks: number;
  mediumReference: number;
  approximateProvisional: number;
  pendingPhotogrammetry: number;
} {
  let verifiedLandmarks = 0;
  let mediumReference = 0;
  let approximateProvisional = 0;
  for (const b of TAIZ_STREET_PHASE01_BUILDINGS) {
    if (b.confidence === 'verified_landmark') verifiedLandmarks++;
    else if (b.confidence === 'medium_reference') mediumReference++;
    else approximateProvisional++;
  }
  return {
    totalBuildings: TAIZ_STREET_PHASE01_BUILDINGS.length,
    verifiedLandmarks,
    mediumReference,
    approximateProvisional,
    pendingPhotogrammetry: TAIZ_STREET_PHASE01_BUILDINGS.length,
  };
}
