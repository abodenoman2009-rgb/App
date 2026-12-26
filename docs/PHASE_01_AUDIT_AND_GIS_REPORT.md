# IBB CITY DRIVE — Phase 01 Audit, GIS Reference & Migration Plan (Taiz Street, Ibb)

## 1. Honest Project Audit

| Component | Actual Implementation in This Repository |
| --- | --- |
| **Live Playable Rendering Engine** | **Three.js `0.188.0` / WebGL2** running inside React `19` + Vite `8.3` (browser SPA). **NOT Unreal Engine 5.** |
| **Native Engine Scaffold (Source Only)** | Separate **Unreal Engine 5.4 C++** Milestone 1 project scaffold in `/unreal_project/IbbCityDrive/` (`IbbCityDrive.uproject`, `IbbVehiclePawn`, `IbbGeoProjection`, `IbbGameMode`, mobile `.ini`, Python GIS importer `osm_to_ibb_unreal.py`). Cannot be compiled inside this Linux web container. |
| **Vehicle System** | Custom TypeScript physics engine (`src/game/physics.ts`) with longitudinal/lateral grip, ABS/TCS, auto/manual 5-6 speed transmission, wet-road friction, suspension roll/pitch, fuel, damage, and collision solver. 9 vehicles (`land_cruiser_2006`, `land_cruiser`, `hilux`, `corolla`, `camry`, `accent`, `yemeni_taxi`, `minibus`, `cargo_truck`) built procedurally with PBR clearcoat paint and transparent cabins (`src/game/vehicleBuilder.ts`). |
| **Current 3D Assets & Materials** | Seamless PBR textures generated in `/src/assets/images/` (`ibb_yemeni_stone_*.jpg`, `ibb_asphalt_tile_*.jpg`, `ibb_highland_ground_*.jpg`, `taiz_concrete_stucco_*.jpg`, `taiz_paver_sidewalk_*.jpg`) plus procedural bump/normal/AO/gauge/wood-grain/signboard `CanvasTexture`s (`src/game/textures.ts`). Zero external broken texture URLs. |
| **City Map Implementation** | Metric local projection anchored at central Ibb (`13.9667° N, 44.1667° E`, origin elev ~2,050m) in `src/game/ibbGeo.ts`. Phase 01 pilot block on **Taiz Street (شارع تعز)** defined individually in `src/game/gis/taizStreetData.ts` and exported as GeoJSON in `/public/gis/taiz_street_phase01.geojson`. |
| **Rendering Pipeline** | `THREE.ACESFilmicToneMapping`, `RoomEnvironment` PMREM reflections, procedural GLSL Sky Dome with drifting FBM clouds, PCFSoftShadowMap (GPU), wet-road roughness shift during rain, dynamic `THREE.LOD` for Phase 01 buildings, AO grounding strips, chunk streaming visibility culling (`180m` grid), and `InstancedMesh` trees/rocks/drains/curb bollards. |
| **Mobile Deployment Architecture** | Web/PWA-responsive UI with touch controls, adaptive `MOBILE_QUALITY_PROFILES` (`Performance`, `Balanced`, `Ultra`) managing pixel ratio, shadow resolution, LOD thresholds, anisotropy, and chunk streaming radii. **Nanite and Lumen are NOT enabled in WebGL** (reserved strictly for supported Unreal Engine 5 hardware). |

## 2. Phase 01 Geographic Reconstruction — Taiz Street (`شارع تعز`)

- **Published Reference Anchors**:
  - Central Ibb City: `13.9667° N, 44.1667° E` (~2,050m elevation).
  - Taiz Street southern corridor: `~13.9541° N, 44.1792° E` (~1,950–2,050m elevation).
  - Mapped landmarks cited in OpenStreetMap / Mapcarta regional listings: **Jaami' Al-Rahman (`جامع الرحمن – شارع تعز`)**, **Mazaya Center (`مزايا سنتر`)**, **Ibb Stadium (`13.9602° N, 44.1764° E`)**.
- **Pilot Corridor Cross-Section** (`z = 22m .. 176m`):
  - `18.4m` dual carriageway + `2.0m` raised **central landscaped median (`الجزيرة الوسطية`)** with black-and-white Yemeni curb stripes, dual-arm median streetlights, and median trees.
  - `3.0m` raised interlocking paver sidewalks (`taiz_paver_sidewalk.jpg`) on both sides with pedestrian zebra crosswalks, iron storm drain grates, stone bollards, utility poles, and sagging overhead cables.
- **Provenance & Honesty Policy**:
  - All 10 Phase 01 buildings are individually positioned, rotated parallel to Taiz Street, and tagged with `dataSource`, `confidence`, and `photogrammetryStatus: 'pending_field_photos'`.
  - No provisional procedural building is claimed to be a photogrammetry scan or exact replica without verified field photographs.

## 3. Mandatory Phase 01 Validation Views

In the live web app, clean inspection URL parameters allow reproducing all Phase 01 comparison cameras without altering player HUD/controls:
1. `?view=taiz_street` — Street-level perspective looking south along Taiz Street dual carriageway, median island, crosswalks, Jaami' Al-Rahman (east), and Mazaya Center (west).
2. `?view=taiz_facade` — Close-up facade study of the stone/stucco retail blocks, awnings, signboards, shutters, balconies, AC units, and AO curb grounding.
3. `?view=taiz_intersection` — Elevated view of Al-Mashannah / Taiz Street junction showing crosswalks, median nose, lane markings, and traffic signal gantry.
4. `?view=taiz_driver` — Inside Land Cruiser 2006 GXR cockpit driving south down Taiz Street.
5. `?view=taiz_aerial` — High overview of the entire reconstructed Phase 01 corridor block alignment.

*(Note: Real-world comparison photography cannot be scraped or bundled here due to licensing/access constraints; user-supplied licensed street photos should be paired directly against `?view=taiz_street` and `?view=taiz_facade` for final photogrammetry alignment.)*

## 4. Technical Migration Plan (Web -> Full UE5.4 Production)

1. **Phase 01 (Completed in Web Pilot + GeoJSON Export)**: Lock Taiz Street coordinate origin, dual-carriageway cross-section, provenance schema, LOD/AO/PBR pipeline, and validation cameras.
2. **Phase 02 (Field Capture & Real OSM Extract)**: Supply licensed `.osm` / GeoJSON extract for Ibb city + field facade photographs along Taiz Street, convert via `/unreal_project/IbbCityDrive/IbbGISPipeline/osm_to_ibb_unreal.py`, and replace provisional facades with photogrammetry/scanned meshes.
3. **Phase 03 (UE5.4 World Partition & Mobile Profiling)**: Import splines & DEM into Unreal Engine 5.4, configure HLOD layers, virtual textures, Nanite (PC/console only), and Vulkan/Metal mobile forward shaders for iOS/Android hardware testing.
4. **Phase 04 (Expand Blocks)**: Reconstruct Al-Odain Street, Old Ibb (`إب القديمة`), Sana'a Road, and Jabal Ba'dan switchbacks using the same provenance pipeline.
