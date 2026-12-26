# IBB CITY DRIVE – Architecture, Milestones & Honest Build Status

## Important Environment Transparency
This AI Studio cloud workspace runs a Linux web toolchain (React, TypeScript, Vite, Three.js, Node.js). It does **not** include the Unreal Engine 5.4 Editor, UnrealBuildTool (UBT), Xcode/iOS SDK, Android NDK, or a running PostgreSQL/dedicated UE5 server cluster.

Accordingly:
- **Verified & Running Here**: The live browser-based 3D driving simulator (`src/`), using real relative Ibb City road geography, 9 Yemeni vehicles, physics with ABS/TCS/fuel/damage, Arabic/English bilingual UI, custom race route creation, traffic AI, weather/time-of-day, and `localStorage` persistence.
- **Provided as Real Source Scaffold (Requires Local UE5.4+ Build)**: `/unreal_project/IbbCityDrive/` containing a valid UE5.4 `.uproject`, `Target.cs`, `Build.cs`, C++ vehicle/game/GIS modules, mobile-optimized `.ini` configs, Python OSM-to-UE5 GIS pipeline, and PostgreSQL schema.

## How to Open & Build the Unreal Engine 5 Project Locally
1. Install **Unreal Engine 5.4+** via Epic Games Launcher (with Android/iOS target support enabled) and Visual Studio 2022 (Windows) or Xcode 15+ (macOS).
2. Right-click `unreal_project/IbbCityDrive/IbbCityDrive.uproject` → **Generate Visual Studio / Xcode project files**.
3. Build the `IbbCityDriveEditor` target and open the project.
4. Prepare your real licensed OpenStreetMap GeoJSON extract for Ibb (`13.92°N–14.02°N, 44.12°E–44.23°E`) and run:
   ```bash
   python3 IbbGISPipeline/osm_to_ibb_unreal.py --osm ibb_roads.geojson --out ibb_ue5_splines.json
   ```
5. Provision PostgreSQL using `Backend/schema.sql` before enabling live player accounts or authoritative race leaderboards.

## Honest Milestone Tracker
| Milestone | Status | Evidence |
|---|---|---|
| M1: UE5 Project & Drivable Vehicle | Source scaffold written (uncompiled in web container) | `/unreal_project/IbbCityDrive/IbbCityDrive.uproject`, `IbbVehiclePawn.h/.cpp` |
| M2: Ibb Road Data & Terrain GIS Pipeline | Python converter & C++ WGS84 projection written; live relative Ibb model playable in web app | `IbbGISPipeline/osm_to_ibb_unreal.py`, `src/game/ibbGeo.ts` |
| M3: Initial Playable City District | Playable in browser simulator (Al-Odain, Mashannah, Taiz St, Old Ibb, Jabal Ba'dan) | Live Three.js preview |
| M4: City-Wide World Partition Streaming | Chunk-based visibility streaming active in web app; UE5 World Partition pending Editor map authoring | `src/game/IbbEngine.ts` |
| M5: Vehicle Collection & Realistic Driving | 9 vehicles playable in browser with torque/gear/ABS/TCS/fuel/damage | `src/game/vehiclesData.ts`, `src/game/physics.ts` |
| M6: Traffic AI | Autonomous ring-road vehicles, taxis, minibuses, pedestrians, cycling lights in browser | `src/game/IbbEngine.ts` |
| M7: Authoritative Dedicated Multiplayer | Pending real server deployment (room-code preview + PostgreSQL schema ready; not yet multi-client tested) | `Backend/schema.sql` |
| M8: Races, Custom Routes & Progression | Playable street race, mountain climb, taxi/cargo missions, and custom route builder in browser | `src/game/missions.ts` |
| M9: iOS & Android Hardware Optimization | Responsive touch controls, steering wheel UI, and Low/Medium/High/Ultra configs provided; device profiling pending local SDKs | `Config/DefaultEngine.ini`, `src/components/HudOverlay.tsx` |
| M10: Production Mobile Builds & Release | Pending local macOS/Windows UE5 packaging | This guide |

## Data & Licensing Policy
- **OpenStreetMap**: Requires `© OpenStreetMap contributors` attribution under ODbL.
- **Google Maps / Google Earth**: Reference use only where permitted by applicable terms; no scraping or redistribution of restricted 3D tiles or imagery.
