import { useCallback, useEffect, useRef, useState } from 'react';
import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  Camera,
  Compass,
  Gauge,
  Layers,
  MapPin,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  createInitialGeoDriveState,
  IBB_G3D_LANDMARK_LIST,
  IBB_G3D_LANDMARKS,
  offsetWgs84,
  stepGeoDrivePhysics,
  type G3DLandmarkId,
  type GeoDriveInput,
} from '../game/geospatialDrive';
import { buildVehicleModel } from '../game/vehicleBuilder';
import { VEHICLE_SPECS } from '../game/vehiclesData';
import type { TransmissionMode } from '../game/types';

// Attribution token required for Google Maps Platform integration via AI Studio
const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

type G3DCameraMode = 'chase' | 'driver' | 'aerial';

interface CoverageSnapshot {
  rootStatus: string;
  tilesLoaded: number;
  tilesFailed: number;
  minGeometricError: number | null;
  lastError: string | null;
  surfaceHeightM: number | null;
  fps: number;
  coverageLabelAr: string;
  usingFallbackCar: boolean;
}

interface Google3DTilesViewProps {
  initialSpot?: G3DLandmarkId;
  initialCam?: G3DCameraMode;
  transmission: TransmissionMode;
  onExitToLocal: () => void;
}

function makeDummyCanvasTexture(fill: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 16, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

async function exportLandCruiserGlbUrl(colorHex: string): Promise<string | null> {
  try {
    const spec = VEHICLE_SPECS.land_cruiser_2006;
    const shadowTex = makeDummyCanvasTexture('rgba(0,0,0,0)');
    const dashTex = makeDummyCanvasTexture('#1c2224');
    const woodTex = makeDummyCanvasTexture('#5a351e');
    const built = buildVehicleModel(spec, colorHex, shadowTex, dashTex, true, false, woodTex);

    // Strip the ground contact shadow plane and lights so glTF export is clean & warning-free
    const toRemove: THREE.Object3D[] = [];
    built.root.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        toRemove.push(obj);
      } else if (
        obj instanceof THREE.Mesh &&
        obj.material instanceof THREE.MeshBasicMaterial &&
        obj.material.transparent
      ) {
        obj.visible = false;
      }
    });
    toRemove.forEach((o) => o.parent?.remove(o));
    // Rotate Three.js (-Z forward) by PI so glTF forward matches Cesium HPR(heading - PI/2) travel direction
    built.root.rotation.y = Math.PI;
    built.root.updateMatrixWorld(true);

    const exporter = new GLTFExporter();
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        built.root,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            const json = JSON.stringify(result);
            resolve(new TextEncoder().encode(json).buffer);
          }
        },
        (err) => reject(err),
        { binary: true }
      );
    });

    built.dispose();
    shadowTex.dispose();
    dashTex.dispose();
    woodTex.dispose();

    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export function Google3DTilesView({
  initialSpot = 'center',
  initialCam = 'aerial',
  transmission,
  onExitToLocal,
}: Google3DTilesViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const carEntityRef = useRef<Cesium.Entity | null>(null);
  const glbUrlRef = useRef<string | null>(null);
  const activeLandmarkRef = useRef<G3DLandmarkId>(initialSpot);
  const camModeRef = useRef<G3DCameraMode>(initialCam);
  const tilesLoadedRef = useRef(0);
  const driveRef = useRef(createInitialGeoDriveState(IBB_G3D_LANDMARKS[initialSpot]));
  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef<GeoDriveInput>({ throttle: 0, brake: 0, steer: 0, handbrake: false });
  const pendingShiftRef = useRef<number>(0);
  const transmissionRef = useRef<TransmissionMode>(transmission);
  transmissionRef.current = transmission;

  const [activeSpot, setActiveSpot] = useState<G3DLandmarkId>(initialSpot);
  const [camMode, setCamMode] = useState<G3DCameraMode>(initialCam);
  const [hudDrive, setHudDrive] = useState({
    speedKmh: 0,
    gear: 1,
    rpm: 850,
    driveMode: '4H' as '4H' | '4L',
    lat: IBB_G3D_LANDMARKS[initialSpot].lat,
    lon: IBB_G3D_LANDMARKS[initialSpot].lon,
    heightM: IBB_G3D_LANDMARKS[initialSpot].fallbackHeightM,
    headingDeg: IBB_G3D_LANDMARKS[initialSpot].headingDeg,
    odometerKm: 0,
  });
  const [cov, setCov] = useState<CoverageSnapshot>({
    rootStatus: 'checking',
    tilesLoaded: 0,
    tilesFailed: 0,
    minGeometricError: null,
    lastError: null,
    surfaceHeightM: null,
    fps: 0,
    coverageLabelAr: 'جاري الاتصال بخادم خرائط جوجل ثلاثية الأبعاد...',
    usingFallbackCar: false,
  });

  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

  const jumpToLandmark = useCallback((id: G3DLandmarkId) => {
    const lm = IBB_G3D_LANDMARKS[id];
    activeLandmarkRef.current = id;
    setActiveSpot(id);
    driveRef.current = createInitialGeoDriveState(lm);
    const viewer = viewerRef.current;
    if (viewer && !viewer.isDestroyed()) {
      const target = Cesium.Cartesian3.fromDegrees(lm.lon, lm.lat, lm.fallbackHeightM);
      const hasTiles = tilesLoadedRef.current > 0;
      const back = offsetWgs84(lm.lat, lm.lon, Cesium.Math.toRadians(lm.headingDeg) + Math.PI, hasTiles ? 180 : 16);
      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(back.lon, back.lat, lm.fallbackHeightM + (hasTiles ? 140 : 9.5)),
        orientation: {
          heading: Cesium.Math.toRadians(lm.headingDeg),
          pitch: Cesium.Math.toRadians(hasTiles ? -36 : -24),
          roll: 0,
        },
      });
      if (carEntityRef.current) {
        carEntityRef.current.position = new Cesium.ConstantPositionProperty(target);
      }
    }
  }, []);

  const cycleCamera = useCallback(() => {
    const order: G3DCameraMode[] = ['chase', 'driver', 'aerial'];
    const next = order[(order.indexOf(camModeRef.current) + 1) % order.length];
    camModeRef.current = next;
    setCamMode(next);
  }, []);

  const toggleDriveMode = useCallback(() => {
    driveRef.current.driveMode = driveRef.current.driveMode === '4H' ? '4L' : '4H';
  }, []);

  const resetVehicle = useCallback(() => {
    jumpToLandmark(activeLandmarkRef.current);
  }, [jumpToLandmark]);

  // Keyboard bindings
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current.add(k);
      if (k === 'c') cycleCamera();
      if (k === 't') toggleDriveMode();
      if (k === 'r') resetVehicle();
      if (k === 'e') pendingShiftRef.current = 1;
      if (k === 'q') pendingShiftRef.current = -1;
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [cycleCamera, toggleDriveMode, resetVehicle]);

  // Initialize CesiumJS Viewer + Google Photorealistic 3D Tiles + Driveable Land Cruiser 2006
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let heightTimer = 0;
    let samplingHeight = false;
    let frameCount = 0;
    let fpsAccum = 0;
    let currentFps = 0;

    let tilesLoaded = 0;
    let tilesFailed = 0;
    let minGeometricError: number | null = null;
    let lastError: string | null = null;
    let rootStatus = apiKey ? 'connecting' : 'no-key';
    let surfaceHeightM: number | null = null;
    let usingFallbackCar = false;

    const isMobile = window.innerWidth < 768;

    const syncGlobalDebug = () => {
      (window as unknown as Record<string, unknown>).__IBB_G3D_STATUS__ = {
        spot: activeLandmarkRef.current,
        camMode: camModeRef.current,
        rootStatus,
        tilesLoaded,
        tilesFailed,
        minGeometricError,
        lastError,
        surfaceHeightM,
        fps: currentFps,
        lat: Number(driveRef.current.lat.toFixed(6)),
        lon: Number(driveRef.current.lon.toFixed(6)),
        heightM: Number(driveRef.current.heightM.toFixed(1)),
        speedKmh: Number((driveRef.current.speedMs * 3.6).toFixed(1)),
        usingFallbackCar,
      };
    };

    const emitCov = () => {
      let coverageLabelAr = 'جارٍ التحقق من تغطية إب...';
      if (rootStatus === 'no-key') {
        coverageLabelAr = 'مفتاح Google Maps غير متوفر في بيئة التشغيل الحالية';
      } else if (rootStatus === '429') {
        coverageLabelAr = 'تم تجاوز حصة الطلبات (HTTP 429)';
      } else if (rootStatus === '403' || rootStatus === '401') {
        coverageLabelAr = `خدمة Map Tiles API غير مفعلة على المفتاح التجريبي الحالي (HTTP ${rootStatus})`;
      } else if (tilesLoaded > 0 && minGeometricError !== null && minGeometricError < 4) {
        coverageLabelAr = 'تغطية مجسمة عالية الدقة متوفرة في هذا الموقع';
      } else if (tilesLoaded > 0 && minGeometricError !== null && minGeometricError < 20) {
        coverageLabelAr = 'تغطية متوسطة الدقة (تحقق بصرياً من تفاصيل المباني)';
      } else if (tilesLoaded > 0) {
        coverageLabelAr = 'تضاريس / دقة منخفضة فقط (لا توجد مبانٍ ثلاثية الأبعاد عالية الدقة هنا)';
      } else if (tilesFailed > 0 && tilesLoaded === 0) {
        coverageLabelAr = 'تعذر تحميل البلاطات ثلاثية الأبعاد';
      }
      setCov({
        rootStatus,
        tilesLoaded,
        tilesFailed,
        minGeometricError,
        lastError,
        surfaceHeightM,
        fps: currentFps,
        coverageLabelAr,
        usingFallbackCar,
      });
      syncGlobalDebug();
    };

    emitCov();

    if (!window.CESIUM_BASE_URL) {
      window.CESIUM_BASE_URL = '/cesium/';
    }
    Cesium.RequestScheduler.requestsByServer['tile.googleapis.com:443'] = isMobile ? 10 : 18;

    let viewer: Cesium.Viewer;
    try {
      viewer = new Cesium.Viewer(el, {
        baseLayer: false,
        globe: false,
        skyBox: false,
        skyAtmosphere: false,
        baseLayerPicker: false,
        geocoder: false,
        timeline: false,
        animation: false,
        homeButton: false,
        infoBox: false,
        selectionIndicator: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        shadows: false,
        msaaSamples: isMobile ? 1 : 2,
      });
    } catch (err) {
      rootStatus = 'webgl-error';
      lastError = err instanceof Error ? err.message : 'WebGL initialization failed';
      emitCov();
      return;
    }

    viewerRef.current = viewer;
    viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#14201b');
    if (viewer.scene.sun) viewer.scene.sun.show = false;
    if (viewer.scene.moon) viewer.scene.moon.show = false;

    // Subtle WGS84 reference grid & landmark markers shown ONLY while live 3D tiles are unavailable
    const refEntities: Cesium.Entity[] = [];
    const buildRefGrid = () => {
      refEntities.forEach((ent) => viewer.entities.remove(ent));
      refEntities.length = 0;
      const centerLat = 13.963;
      const centerLon = 44.172;
      const baseAlt = 2005;
      const stepDeg = 0.005;
      const gridColor = Cesium.Color.fromCssColorString('#2d6b4d').withAlpha(0.45);
      for (let i = -8; i <= 8; i++) {
        refEntities.push(
          viewer.entities.add({
            polyline: {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                centerLon - 0.04, centerLat + i * stepDeg, baseAlt,
                centerLon + 0.04, centerLat + i * stepDeg, baseAlt,
              ]),
              width: 1,
              material: gridColor,
            },
          })
        );
        refEntities.push(
          viewer.entities.add({
            polyline: {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                centerLon + i * stepDeg, centerLat - 0.035, baseAlt,
                centerLon + i * stepDeg, centerLat + 0.035, baseAlt,
              ]),
              width: 1,
              material: gridColor,
            },
          })
        );
      }
      for (const lm of IBB_G3D_LANDMARK_LIST) {
        refEntities.push(
          viewer.entities.add({
            position: Cesium.Cartesian3.fromDegrees(lm.lon, lm.lat, lm.fallbackHeightM + 4),
            point: {
              pixelSize: 9,
              color: Cesium.Color.fromCssColorString('#f4c44e'),
              outlineColor: Cesium.Color.fromCssColorString('#0f1713'),
              outlineWidth: 2,
            },
            label: {
              text: `${lm.nameEn}\n(${lm.lat.toFixed(4)}, ${lm.lon.toFixed(4)})`,
              font: '600 12px sans-serif',
              fillColor: Cesium.Color.fromCssColorString('#f4efe4'),
              outlineColor: Cesium.Color.fromCssColorString('#0d1511'),
              outlineWidth: 3,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, -24),
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
          })
        );
      }
    };
    buildRefGrid();
    const setRefGridVisible = (visible: boolean) => {
      refEntities.forEach((ent) => {
        ent.show = visible;
      });
    };

    const startLm = IBB_G3D_LANDMARKS[activeLandmarkRef.current];
    const startCamBack = offsetWgs84(startLm.lat, startLm.lon, Cesium.Math.toRadians(startLm.headingDeg) + Math.PI, 16);
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(startCamBack.lon, startCamBack.lat, startLm.fallbackHeightM + 9.5),
      orientation: {
        heading: Cesium.Math.toRadians(startLm.headingDeg),
        pitch: Cesium.Math.toRadians(-24),
        roll: 0,
      },
    });

    // Add driveable Toyota Land Cruiser 2006 GXR entity (GLB exported from project builder, with box fallback)
    const addVehicleEntity = (glbUrl: string | null) => {
      if (disposed || viewer.isDestroyed()) return;
      if (carEntityRef.current) {
        viewer.entities.remove(carEntityRef.current);
      }
      const pos = Cesium.Cartesian3.fromDegrees(
        driveRef.current.lon,
        driveRef.current.lat,
        driveRef.current.heightM
      );
      const hpr = new Cesium.HeadingPitchRoll(
        driveRef.current.headingRad - Math.PI / 2,
        driveRef.current.pitchRad,
        driveRef.current.rollRad
      );
      const orientation = Cesium.Transforms.headingPitchRollQuaternion(pos, hpr);

      if (glbUrl) {
        usingFallbackCar = false;
        carEntityRef.current = viewer.entities.add({
          name: 'Toyota Land Cruiser 2006 GXR',
          position: pos,
          orientation,
          model: {
            uri: glbUrl,
            scale: 1.0,
            minimumPixelSize: 44,
          },
        });
      } else {
        usingFallbackCar = true;
        carEntityRef.current = viewer.entities.add({
          name: 'Toyota Land Cruiser 2006 GXR',
          position: pos,
          orientation,
          box: {
            dimensions: new Cesium.Cartesian3(4.89, 1.94, 1.88),
            material: Cesium.Color.fromCssColorString('#e5d7b8'),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#3e3a32'),
          },
        });
      }
      emitCov();
    };

    // Start with immediate box fallback, upgrade seamlessly to GLB once exported
    addVehicleEntity(null);
    exportLandCruiserGlbUrl(VEHICLE_SPECS.land_cruiser_2006.defaultColor).then((url) => {
      if (disposed) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (url) {
        glbUrlRef.current = url;
        addVehicleEntity(url);
      }
    });

    // Probe root.json & stream official Google Photorealistic 3D Tiles
    const loadTiles = async () => {
      if (!apiKey) {
        rootStatus = 'no-key';
        emitCov();
        return;
      }

      const rootUrl = `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(apiKey)}&solution_id=${GMP_SOLUTION_ID}`;

      try {
        const probeRes = await fetch(rootUrl, {
          headers: { 'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID },
        });
        rootStatus = String(probeRes.status);
        if (probeRes.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          lastError = 'HTTP 429 Quota Exceeded on root.json';
          emitCov();
          return;
        }
        if (!probeRes.ok) {
          const text = await probeRes.text().catch(() => '');
          if (/RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded/i.test(text)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          lastError = `root.json HTTP ${probeRes.status}`;
          emitCov();
          return;
        }
      } catch (err) {
        rootStatus = 'network-error';
        lastError = err instanceof Error ? err.message : 'Network error';
        emitCov();
        return;
      }

      if (disposed || viewer.isDestroyed()) return;

      try {
        const resource = new Cesium.Resource({
          url: rootUrl,
          headers: {
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
          },
        });
        const tileset = await Cesium.Cesium3DTileset.fromUrl(resource, {
          // Mandatory Google copyright & logo attribution display on screen
          showCreditsOnScreen: true,
          maximumScreenSpaceError: isMobile ? 28 : 16,
          progressiveResolutionHeightFraction: 0.5,
          dynamicScreenSpaceError: true,
          cacheBytes: isMobile ? 128 * 1024 * 1024 : 256 * 1024 * 1024,
        });

        if (disposed || viewer.isDestroyed()) return;

        tileset.tileLoad.addEventListener((tile) => {
          tilesLoaded += 1;
          tilesLoadedRef.current = tilesLoaded;
          if (tilesLoaded === 1) {
            setRefGridVisible(false);
          }
          const ge = tile.geometricError;
          if (Number.isFinite(ge) && ge > 0) {
            minGeometricError = minGeometricError === null ? ge : Math.min(minGeometricError, ge);
          }
        });

        tileset.tileFailed.addEventListener((errEvt) => {
          tilesFailed += 1;
          const msg = String(errEvt?.message || errEvt?.url || 'Tile load failed');
          lastError = msg.slice(0, 120);
          if (/429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT/i.test(msg)) {
            rootStatus = '429';
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        });

        viewer.scene.primitives.add(tileset);
        emitCov();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastError = msg.slice(0, 140);
        if (/429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT/i.test(msg)) {
          rootStatus = '429';
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        emitCov();
      }
    };

    loadTiles();

    // Main driving & camera loop
    const tick = (now: number) => {
      if (disposed || viewer.isDestroyed()) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      frameCount += 1;
      fpsAccum += dt;
      if (fpsAccum >= 0.75) {
        currentFps = Math.round(frameCount / fpsAccum);
        frameCount = 0;
        fpsAccum = 0;
      }

      const keys = keysRef.current;
      const throttle = Math.max(keys.has('w') || keys.has('arrowup') ? 1 : 0, touchRef.current.throttle);
      const brake = Math.max(keys.has('s') || keys.has('arrowdown') ? 1 : 0, touchRef.current.brake);
      let steer = 0;
      if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
      if (keys.has('d') || keys.has('arrowright')) steer += 1;
      if (Math.abs(touchRef.current.steer) > 0.05) steer = touchRef.current.steer;
      const handbrake = keys.has(' ') || touchRef.current.handbrake;

      const shift = pendingShiftRef.current;
      pendingShiftRef.current = 0;

      const d = driveRef.current;
      stepGeoDrivePhysics(
        d,
        { throttle, brake, steer, handbrake, shiftUp: shift > 0, shiftDown: shift < 0 },
        VEHICLE_SPECS.land_cruiser_2006,
        transmissionRef.current,
        dt
      );

      // Update vehicle entity transform
      const carPos = Cesium.Cartesian3.fromDegrees(d.lon, d.lat, d.heightM + 0.08);
      if (carEntityRef.current) {
        const hpr = new Cesium.HeadingPitchRoll(d.headingRad - Math.PI / 2, d.pitchRad, d.rollRad);
        carEntityRef.current.position = new Cesium.ConstantPositionProperty(carPos);
        carEntityRef.current.orientation = new Cesium.ConstantProperty(
          Cesium.Transforms.headingPitchRollQuaternion(carPos, hpr)
        );
      }

      // Throttled real 3D Tiles surface height sampling via sampleHeightMostDetailed
      heightTimer += dt;
      if (heightTimer >= 0.28 && !samplingHeight && tilesLoaded > 0) {
        heightTimer = 0;
        samplingHeight = true;
        const samplePt = Cesium.Cartographic.fromDegrees(d.lon, d.lat, d.heightM);
        const exclude = carEntityRef.current ? [carEntityRef.current] : [];
        viewer.scene
          .sampleHeightMostDetailed([samplePt], exclude)
          .then((res) => {
            const h = res?.[0]?.height;
            if (typeof h === 'number' && Number.isFinite(h) && h > 500 && h < 4500) {
              const prevH = surfaceHeightM ?? h;
              surfaceHeightM = h;
              const dh = h - prevH;
              if (Math.abs(d.speedMs) > 0.6 && Math.abs(dh) < 12) {
                d.slopeRad = Math.atan2(dh, Math.max(0.5, Math.abs(d.speedMs) * 0.28));
              }
              d.heightM += (h - d.heightM) * 0.45;
            }
          })
          .catch(() => {
            // keep last known valid elevation
          })
          .finally(() => {
            samplingHeight = false;
          });
      }

      // Update camera mode smoothly
      const mode = camModeRef.current;
      if (mode === 'chase') {
        const back = offsetWgs84(d.lat, d.lon, d.headingRad + Math.PI, 10.5);
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(back.lon, back.lat, d.heightM + 4.4),
          orientation: {
            heading: d.headingRad,
            pitch: Cesium.Math.toRadians(-14),
            roll: 0,
          },
        });
      } else if (mode === 'driver') {
        const front = offsetWgs84(d.lat, d.lon, d.headingRad, 1.3);
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(front.lon, front.lat, d.heightM + 1.95),
          orientation: {
            heading: d.headingRad,
            pitch: Cesium.Math.toRadians(-5),
            roll: d.rollRad * 0.3,
          },
        });
      }
      // Note: In 'aerial' mode, user can freely orbit/pan with mouse/touch to inspect Ibb's 3D coverage!

      hudTimer += dt;
      if (hudTimer >= 0.16) {
        hudTimer = 0;
        setHudDrive({
          speedKmh: Math.round(Math.abs(d.speedMs) * 3.6),
          gear: d.gear,
          rpm: Math.round(d.rpm),
          driveMode: d.driveMode,
          lat: d.lat,
          lon: d.lon,
          heightM: Math.round(d.heightM),
          headingDeg: Math.round((d.headingRad * 180) / Math.PI) % 360,
          odometerKm: d.odometerKm,
        });
        emitCov();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (glbUrlRef.current) {
        URL.revokeObjectURL(glbUrlRef.current);
        glbUrlRef.current = null;
      }
      if (!viewer.isDestroyed()) {
        viewer.destroy();
      }
      viewerRef.current = null;
      carEntityRef.current = null;
    };
  }, [apiKey]);

  const gearLabel = hudDrive.gear === -1 ? 'R' : hudDrive.gear === 0 ? 'N' : String(hudDrive.gear);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#14201b]">
      {/* CesiumJS WebGL canvas — mandatory Google logo/credits remain fully visible at bottom */}
      <div
        ref={containerRef}
        data-testid="google-3d-tiles-mount"
        className="fixed inset-0 w-full h-full"
      />

      {/* Top Overlay: Switch back to Local PBR + Landmark Quick-Jump + Coverage Status */}
      <div className="pointer-events-none fixed top-3 inset-x-3 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-[#0e1612]/90 border border-white/15 rounded-lg p-1.5">
          <button
            type="button"
            onClick={onExitToLocal}
            className="h-9 px-3 flex items-center gap-1.5 rounded-md bg-[#d9ab43] hover:bg-[#e5b850] text-[#111712] text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>المحاكي المحلي PBR</span>
          </button>
          <button
            type="button"
            onClick={cycleCamera}
            className="h-9 px-2.5 flex items-center gap-1.5 rounded-md bg-white/10 hover:bg-white/20 text-[#f4efe4] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-[#d9ab43]" />
            <span>{camMode === 'chase' ? 'خلف السيارة' : camMode === 'driver' ? 'السائق' : 'جوية حرة'}</span>
          </button>
          <button
            type="button"
            onClick={resetVehicle}
            aria-label="إعادة السيارة للموقع"
            className="w-9 h-9 flex items-center justify-center rounded-md bg-white/10 hover:bg-white/20 text-[#f4efe4] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Landmark Quick-Jump Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 bg-[#0e1612]/90 border border-white/15 rounded-lg p-1">
          {IBB_G3D_LANDMARK_LIST.map((lm) => (
            <button
              key={lm.id}
              type="button"
              onClick={() => jumpToLandmark(lm.id)}
              className={`h-8 px-2.5 flex items-center gap-1 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                activeSpot === lm.id
                  ? 'bg-[#2c7a4d] text-[#f7f3ea]'
                  : 'bg-transparent text-[#cbd2cd] hover:bg-white/10'
              }`}
            >
              <MapPin className="w-3 h-3" />
              <span>{lm.nameAr}</span>
            </button>
          ))}
        </div>

        {/* Live 3D Tiles Coverage & Streaming Diagnostic Chip */}
        <div className="bg-[#0e1612]/92 border border-white/15 rounded-lg px-3 py-2 text-[11px] text-[#e5e2d9] max-w-xs">
          <div className="flex items-center gap-1.5 font-bold text-[#f4c44e]">
            {cov.rootStatus === 'no-key' || cov.rootStatus === '403' || cov.rootStatus === '429' ? (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Compass className="w-3.5 h-3.5 text-[#56c485] shrink-0" />
            )}
            <span className="truncate">Google Photorealistic 3D Tiles</span>
          </div>
          <div className="mt-1 text-[#cbd2cd] leading-snug">{cov.coverageLabelAr}</div>
          <div dir="ltr" className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono-num text-[10px] text-[#9aa8a0] text-left">
            <span>HTTP: {cov.rootStatus}</span>
            <span>Tiles: {cov.tilesLoaded}</span>
            <span>Fail: {cov.tilesFailed}</span>
            <span>LOD: {cov.minGeometricError !== null ? `${cov.minGeometricError.toFixed(1)}m` : '—'}</span>
            <span>FPS: {cov.fps}</span>
          </div>
          {cov.lastError && (
            <div dir="ltr" className="mt-1 text-[10px] text-amber-300 break-all text-left">{cov.lastError}</div>
          )}
          {cov.rootStatus === '403' && (
            <a
              href="https://developers.google.com/maps/documentation/tile/3d-tiles?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block text-[10px] text-[#38bdf8] underline hover:text-[#7dd3fc] pointer-events-auto"
            >
              تفعيل Map Tiles API على مفتاح Google Cloud الخاص بك
            </a>
          )}
        </div>
      </div>

      {/* Bottom Right (above Cesium credit bar so credits stay 100% unobstructed!): Speedometer & WGS84 */}
      <div className="pointer-events-none fixed bottom-11 right-3 z-20 flex flex-col items-end gap-2">
        <div className="bg-[#0e1511]/92 border border-white/15 rounded-xl px-3.5 py-2.5 min-w-[205px]">
          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-1.5">
              <Gauge className="w-4 h-4 text-[#d9ab43] self-center" />
              <span className="font-mono-num text-3xl font-bold leading-none text-[#f6f2e8]">
                {hudDrive.speedKmh}
              </span>
              <span className="text-[11px] font-semibold text-[#aeb8b1]">كم/س</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleDriveMode}
                className={`pointer-events-auto px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                  hudDrive.driveMode === '4L' ? 'bg-[#d9ab43] text-[#111712]' : 'bg-white/12 text-[#d4dbd5]'
                }`}
              >
                {hudDrive.driveMode}
              </button>
              <span className="font-mono-num text-xl font-bold text-[#f4c44e]">{gearLabel}</span>
            </div>
          </div>
          <div dir="ltr" className="mt-1.5 text-[10px] font-mono-num text-[#9aa8a0] flex flex-col gap-0.5 text-left">
            <span>
              WGS84: {hudDrive.lat.toFixed(5)}°N, {hudDrive.lon.toFixed(5)}°E
            </span>
            <span>
              Alt: {hudDrive.heightM}m · Hdg: {hudDrive.headingDeg}° · {hudDrive.odometerKm.toFixed(2)} km
            </span>
          </div>
          <div className="mt-1 text-[10px] text-[#aeb8b1]">
            لاندكروزر 2006 · WASD قيادة · C كاميرا · R إعادة
          </div>
        </div>
      </div>

      {/* Mobile Touch Controls (positioned cleanly above Cesium credits on left) */}
      <div className="pointer-events-auto fixed bottom-12 left-3 z-20 flex items-center gap-1.5 sm:hidden">
        <button
          type="button"
          aria-label="يسار"
          onTouchStart={() => { touchRef.current.steer = -1; }}
          onTouchEnd={() => { touchRef.current.steer = 0; }}
          className="w-12 h-12 rounded-full bg-[#0e1511]/88 border border-white/25 text-white font-bold"
        >
          ◀
        </button>
        <button
          type="button"
          aria-label="يمين"
          onTouchStart={() => { touchRef.current.steer = 1; }}
          onTouchEnd={() => { touchRef.current.steer = 0; }}
          className="w-12 h-12 rounded-full bg-[#0e1511]/88 border border-white/25 text-white font-bold"
        >
          ▶
        </button>
        <button
          type="button"
          aria-label="فرامل"
          onTouchStart={() => { touchRef.current.brake = 1; }}
          onTouchEnd={() => { touchRef.current.brake = 0; }}
          className="w-12 h-12 rounded-lg bg-[#691e1e]/88 border border-red-400/50 text-white text-xs font-bold"
        >
          فرامل
        </button>
        <button
          type="button"
          aria-label="بنزين"
          onTouchStart={() => { touchRef.current.throttle = 1; }}
          onTouchEnd={() => { touchRef.current.throttle = 0; }}
          className="w-12 h-14 rounded-lg bg-[#1d5e3c]/92 border border-[#56c485]/60 text-white text-xs font-bold"
        >
          بنزين
        </button>
      </div>
    </div>
  );
}
