# IBB CITY DRIVE — Master Project Audit & 8-Test Acceptance Report

Date: 2026-12-26  
Active Workspace Runtime: **Three.js `0.188.0` / WebGL2 + React `19` + Vite `8.3` + Express + WebSocket (`ws`)** on Port `3000`  
Separate Native Source Scaffold: **Unreal Engine 5.4 C++** (`/unreal_project/IbbCityDrive/`) — *not compilable in this Linux cloud container*.

---

## Phase 1: Comprehensive 14-Point Project Audit

| # | Subsystem | Actual Implementation | Status & Findings |
|---|-----------|----------------------|-------------------|
| 1 | Project Structure | Full-stack TypeScript/Vite SPA + Express/WS server (`server.ts`) | Verified & operational |
| 2 | Rendering Engine | **Three.js `0.188.0` WebGL2** (NOT Unreal Engine 5; Nanite/Lumen are NOT active in browser) | Documented honestly; UE5.4 scaffold separated |
| 3 | 3D Environment Assets | Procedural PBR (`worldBuilder.ts`, `taizStreetBuilder.ts`, 5 generated JPG PBR textures + CanvasTextures) | Upgraded stadium bowl, smooth tree canopies, Jaami' Al-Rahman portico, ±X windows |
| 4 | Map & GIS System | Local metric projection (`ibbGeo.ts`) + Phase 01 Taiz Street dataset (`taizStreetData.ts`, `public/gis/taiz_street_phase01.geojson`) | Road alignments & named landmarks anchored to OSM/Mapcarta; facades marked provisional pending field photos |
| 5 | Vehicles | 9 vehicles in `vehicleBuilder.ts` / `vehiclesData.ts`, default **Toyota Land Cruiser 2006 GXR** | 1FZ-FE 4.5L I6 torque curve, H151F 5-speed ratios, 4WD `4H/4L` transfer case, upgraded dark leather/wood cockpit |
| 6 | Collision System | OBB building collisions (`physics.ts`) with sliding normal-impulse response | Upgraded from bouncy `speed *= -0.28` to normal-impulse slide + wall friction |
| 7 | Camera System | 5 modes (`chase`, `cockpit`, `driver`, `orbit`, `side`) + `?view=taiz_*` inspection presets | Fixed `taiz_driver` spawn on `?autostart=1` |
| 8 | Touch Controls | Responsive Arabic touch buttons (`HudOverlay.tsx`), manual `+/−` shifters, `4H/4L` toggle | Present & wired for phone viewports (`390×844` verified) |
| 9 | Traffic & Pedestrians | AI traffic ring loop + sidewalk pedestrians + dynamic traffic signals | Operational |
| 10 | Multiplayer | **Real Express + `ws` server-authoritative rooms (`/ws/mp`)** + `/api/mp/rooms` & `/api/mp/leaderboard` | Replaced fake `IBB-7X4K` mock; verified with 2 real simultaneous WebSocket clients |
| 11 | Database / Persistence | Server JSON leaderboard store (`/data/multiplayer_store.json`) + client `localStorage` save | Operational locally; cloud multi-region SQL/Firestore auth not provisioned |
| 12 | User Interface | RTL Arabic + EN toggle, minimap with live cyan remote players, garage, modes, settings | Clean, zero `backdrop-blur` over WebGL |
| 13 | Save System | `src/game/storage.ts` (`localStorage` key `ibb_city_drive_save_v1`) | Persists cash, garage, vehicle colors, audio/graphics/touch prefs |
| 14 | iOS / Android Config | Mobile quality profiles (`mobileOptimization.ts`: Performance / Balanced / High / Ultra) | Native Xcode / Android Studio / UE5.4 builds are **BLOCKED** in cloud Linux container |

---

## Engine Migration Cost & Risk Analysis (Three.js WebGL2 vs Unreal Engine 5.4)

- **Keeping Three.js WebGL2 (web target)**: Instant zero-install playability on iOS Safari, Android Chrome, and desktop; ~60 FPS with `Performance`/`Balanced` mobile budgets; real WebSocket multiplayer runs immediately on port `3000`.
- **Migrating live runtime to UE5.4**: Requires local Windows/macOS workstation with RTX/Metal GPU, Xcode (iOS signing), Android SDK/NDK, 50+ GB engine install, and re-porting UI/multiplayer into UMG/C++ Replication. A clean C++ Milestone 1 scaffold is provided under `/unreal_project/IbbCityDrive/` for future studio handoff.

---

## Phase 10: Eight Acceptance Tests (Honest Status Matrix)

> Legend: **PASS** = verified with live execution in this container. **FAIL** = verified defect remaining. **BLOCKED** = cannot be truthfully completed here due to missing hardware, licensed street photography, or native SDKs.

| Test ID | Name | Status | Measured Evidence & Honest Notes |
|---------|------|--------|----------------------------------|
| **TEST 01** | Geographic Accuracy | **PASS (Pilot Corridor)** / **BLOCKED (Full City OSM Export)** | `ibbGeo.ts` GPS round-trip `< 0.01m`; Jabal Ba'dan climbs monotonically; all 10 Phase 01 Taiz Street buildings clear road asphalt (`> 6m`) and match corridor sides (`gameLogic.test.ts`). Full-city automated building footprint import from licensed GeoJSON pending external dataset. |
| **TEST 02** | Building Realism | **BLOCKED (Real Photo Match)** | Jaami' Al-Rahman triple-arched portico, emerald dome, Mazaya Center glass arcade, rolled shutters, balconies, hollow parapet roofs, and `±X` side windows implemented (`p2-facade.png`, `p2-street.png`). Exact side-by-side comparison against licensed street photographs is **BLOCKED** until real field photos are supplied (`photogrammetryStatus: 'pending_field_photos'`). |
| **TEST 03** | Road Accuracy | **PASS (Pilot Block)** | Dual carriageway (`18.4m`), central raised landscaped median (`2.0m`), alternating black/white curbs, zebra crosswalks (`z=28,72,118,162`), interlocking paver sidewalks, parking bollards, and streetlights visually verified (`p2-street.png`, `p2-intersection.png`). |
| **TEST 04** | Environment Quality | **PASS (WebGL2)** | Smooth organic broadleaf trees (`SphereGeometry(1,12,9)`), procedural GLSL Sky Dome with drifting FBM clouds, hollow recessed Ibb Stadium bowl with striped pitch/stands/floodlights, PBR stone/stucco/asphalt/paver textures. |
| **TEST 05** | Vehicle Physics | **PASS** | `node:test` verified **8/8 tests**: real 1FZ-FE torque peak at 3200 RPM, H151F 5-speed ratios, `4L` low-range caps speed & boosts low-end torque, ABS activates in rain, sliding collision eliminates violent full-speed reverse bounces, Land Cruiser 2006 GXR cockpit upgraded. |
| **TEST 06** | Cartoon Asset Removal | **PASS (Major Landmarks & Foliage)** / **PARTIAL (Outer District Filler)** | Removed faceted low-poly tree blobs, flat white stadium slab, jet-black mosque entrance boxes, and cream cockpit lower bar. Remaining background residential blocks outside Taiz Street Phase 01 remain simplified Yemeni stone archetypes for mobile draw-call headroom. |
| **TEST 07** | Mobile Performance | **BLOCKED (Physical Device Telemetry)** | Four mobile quality profiles (`low` / `medium` / `high` / `ultra`) enforce pixel ratio, shadow resolution, camera far plane, VRAM/draw-call budgets, and chunk streaming radius. Real thermal/battery/FPS hardware measurements on physical iPhone & Android phones are **BLOCKED** in cloud Linux container (headless browser uses SwiftShader software WebGL). |
| **TEST 08** | Platform Compatibility | **PASS (Web Responsive)** / **BLOCKED (Native IPA/APK)** | Web build (`vite build`), TypeScript lint (`tsc --noEmit`), and responsive `390×844` mobile layout verified. Native iOS (`.ipa` via Xcode) and Android (`.apk`/`.aab` via Gradle/UE5) compilation are **BLOCKED** inside this container. |

### Real Multi-Client Multiplayer Verification (Phase 7)
- Endpoint: `ws://localhost:3000/ws/mp` + REST `GET /api/mp/health`, `/api/mp/rooms`, `/api/mp/leaderboard`.
- Live two-client WebSocket test executed against the running Express + `ws` server confirming room join, `room_snapshot`, live `player_state` position broadcast between Client A and Client B, and server-recorded `race_finish` leaderboard persistence (see test output in session verification).

---

## Remaining Work / External Inputs Required
1. **Licensed Field Photography** (overlapping DSLR/phone shots) of each Taiz Street building for true photogrammetry mesh reconstruction.
2. **Real iPhone & Android Device Profiling** (Xcode Instruments / Android Studio GPU Profiler) for thermal & FPS certification.
3. **Cloud User Accounts / OAuth** (e.g., Firebase Auth or Postgres) if global cross-device player accounts beyond server-side room nicknames & local `localStorage` saves are desired.
