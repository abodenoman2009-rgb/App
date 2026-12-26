# Google Maps Photorealistic 3D Tiles — Ibb, Yemen Coverage & Integration Report

**Date**: 2026-12-26  
**Project**: IBB CITY DRIVE  
**Renderer**: CesiumJS `1.148.1` (WebGL) integrated alongside the existing Three.js `0.188.0` local PBR simulator  
**Endpoint**: `https://tile.googleapis.com/v1/3dtiles/root.json?key=...&solution_id=gmp_mcp_codeassist_v1_aistudio`

---

## 1. Live Runtime Probe Result (Honest Verification)

During live browser verification against the AI Studio-provisioned demo Google Maps Platform key (`VITE_GOOGLE_MAPS_API_KEY`):

| Metric | Observed Value |
| --- | --- |
| Endpoint | `https://tile.googleapis.com/v1/3dtiles/root.json` |
| HTTP Status | **`403`** (`PERMISSION_DENIED` / `ACCESS_DENIED`) |
| Error Service | `tile.googleapis.com` (`"Permission denied on the service."`) |
| Tested With Header & Query Param | Identical `HTTP 403` both with and without `X-Goog-Maps-Solution-ID` |
| Tiles Loaded | `0` (blocked by API key service permissions on the demo key) |
| Tiles Failed | `0` (stopped cleanly on `root.json` preflight probe) |
| Min Geometric Error (LOD) | `null` (no tiles returned) |
| Sampled Surface Height | `null` (uses fallback WGS84 ellipsoid altitude per landmark) |

**Root Cause**: The free AI Studio demo project key provisioned via the demo flow does **not** have the **Map Tiles API (`tile.googleapis.com`)** enabled/permitted. To stream live Google Photorealistic 3D Tiles, attach a billing-enabled Google Cloud API key with **Map Tiles API** enabled (`VITE_GOOGLE_MAPS_API_KEY`).

---

## 2. Official Public Coverage Reality for Ibb, Yemen

Even after attaching a billing-enabled key with Map Tiles API enabled, publicly documented Google Photorealistic 3D Tiles coverage spans 2,500+ cities across ~49 countries. **Ibb, Yemen is not broadly covered by high-resolution textured 3D building meshes**. When connected to a live Map Tiles API key, verify each landmark directly via the built-in diagnostic chip (`Tiles`, `Fail`, `LOD` geometric error):

| Landmark | WGS84 Coordinates | Approx. Ellipsoid Alt | Live Tile Status | Expected Coverage Profile |
| --- | --- | --- | --- | --- |
| Ibb City Center (`مركز مدينة إب`) | `13.9667° N, 44.1667° E` | `~2040 m` | Blocked (`HTTP 403` demo key) | Terrain / low-LOD fallback expected until official 3D coverage expands |
| Taiz Street (`شارع تعز`) | `13.9541° N, 44.1792° E` | `~1995 m` | Blocked (`HTTP 403` demo key) | Local Phase 01 PBR reconstruction remains active |
| Ibb Ring Road (`الدائري الغربي`) | `13.9662° N, 44.1562° E` | `~2015 m` | Blocked (`HTTP 403` demo key) | Local Segment 01 reconstruction remains active |
| Ibb University (`جامعة إب`) | `13.96071° N, 44.17248° E` | `~2010 m` | Blocked (`HTTP 403` demo key) | Terrain / satellite mesh fallback likely |
| Jabal Ba'dan (`جبل بعدان`) | `13.9680° N, 44.2050° E` | `~2680 m` | Blocked (`HTTP 403` demo key) | Large-scale mountain terrain geometry |

---

## 3. Dual-Engine Architecture (No Destructive Changes)

- **Engine 1 — Google Photorealistic 3D Tiles (`CesiumJS`)**:
  - Accessible via the title button **خريطة جوجل 3D** or URL query `?engine=google3d&spot=center|taiz|ring|university|baadan&cam=chase|driver|aerial`.
  - Streams live official OGC 3D Tiles without scraping, bulk downloading, caching, or redistributing Google content.
  - Mandatory attribution kept enabled (`showCreditsOnScreen: true`, `.cesium-viewer-bottom` completely unobstructed).
  - Real-world WGS84/ENU driving engine (`src/game/geospatialDrive.ts`) driving our exported **Toyota Land Cruiser 2006 GXR** GLB model (`4.89m × 1.94m × 1.88m`, 5-speed transmission, `4H/4L` transfer case, `sampleHeightMostDetailed` elevation clamp).
  - Automatically hides the dark WGS84 reference grid as soon as the first real Google 3D tile loads (`tilesLoaded === 1`).
  - Two-tier demo quota defense (`window.gm_authFailure`, `console.error` tap, HTTP `429`/`RESOURCE_EXHAUSTED` handler) showing a sticky top amber warning banner only when triggered.
- **Engine 2 — Local PBR Reconstruction (`Three.js`)**:
  - Preserved 100% intact with all 9 vehicles, 10 modes, live WebSocket multiplayer (`/ws/mp`), Taiz Street Phase 01, Ibb Ring Road Segment 01, and Ibb Stadium.
  - Acts as the high-detail drivable fallback where Google Photorealistic 3D Tiles coverage is unavailable or not yet enabled.

---

## 4. Mobile Performance & Engine Architecture Note (iPhone / Android)

- **CesiumJS (Current Web App)**:
  - Runs in mobile Safari/Chrome/WebView with adaptive settings (`maximumScreenSpaceError: 28` on `<768px`, `16` on desktop; `requestsByServer: 10` mobile / `18` desktop; `cacheBytes: 128MB` mobile / `256MB` desktop; MSAA `1` on mobile).
  - Includes touch buttons (`◀`, `▶`, `فرامل`, `بنزين`) positioned cleanly above the Cesium attribution strip.
- **Unreal Engine 5 / Cesium for Unreal (Future Native Path)**:
  - This repository is a **Web (React + Vite + Three.js + CesiumJS)** simulator, **not** Unreal Engine 5. If native 60 FPS iOS/Android shipping with Nanite/Lumen photorealistic corridors and offline asset streaming is required later, the recommended migration target is **Unreal Engine 5 + Cesium for Unreal**, keeping the same WGS84 coordinates and Map Tiles API session pattern.

---

## 5. Compliance & Terms Checklist

- [x] Official Google Map Tiles API endpoint used directly (`tile.googleapis.com/v1/3dtiles/root.json`).
- [x] Solution attribution token set (`gmp_mcp_codeassist_v1_aistudio`).
- [x] `showCreditsOnScreen: true` enabled and Cesium/Google attribution bar unobstructed.
- [x] API key loaded exclusively from `import.meta.env.VITE_GOOGLE_MAPS_API_KEY` (no hardcoded keys, no API-key input UI).
- [x] Zero scraping, offline caching, extraction, or redistribution of Google 3D geometry.
- [x] Honest reporting of `HTTP 403` demo-key limitation and public Ibb coverage status.
