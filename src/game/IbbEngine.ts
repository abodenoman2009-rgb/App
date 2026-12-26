import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  ActiveMissionState,
  BuildingDef,
  CameraMode,
  GameModeId,
  GameScreenState,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  MissionSummary,
  PhysicsState,
  TimeOfDay,
  TransmissionMode,
  VehicleId,
  WeatherMode,
} from './types';
import {
  generateCityBuildings,
  getAreaNameAr,
  getRingRoadLoop,
  groundHeightAt,
  isPointNearFuelStation,
} from './ibbGeo';
import { VEHICLE_SPECS } from './vehiclesData';
import { createInitialPhysicsState, stepVehiclePhysics } from './physics';
import { buildMissionSummary, createCustomRouteMission, createMissionForMode, stepMission } from './missions';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { buildVehicleModel, type BuiltVehicle } from './vehicleBuilder';
import { buildIbbWorld, type BuiltWorld } from './worldBuilder';
import { EngineAudio } from './audio';
import { getMobileProfile } from './mobileOptimization';
import { taizCenterXAtZ } from './gis/taizStreetData';
import { sampleRingSeg01 } from './gis/ringRoadData';
import type { RemotePlayerState } from './multiplayerClient';

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onMissionComplete: (summary: MissionSummary) => void;
  onCashEarned: (amount: number, distKm: number) => void;
}

interface TrafficAgent {
  vehicle: BuiltVehicle;
  waypoints: Array<{ x: number; z: number; y: number }>;
  idx: number;
  t: number;
  speed: number;
  laneOffset: number;
  isRacer: boolean;
  x: number;
  z: number;
}

interface PedestrianAgent {
  mesh: THREE.Group;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  phase: number;
  speed: number;
}

interface RemotePlayerVisual {
  vehicle: BuiltVehicle;
  label: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  vehicleId: VehicleId;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetHeading: number;
  speed: number;
}

function makeCallsignSprite(name: string): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(14, 22, 18, 0.85)';
  ctx.fillRect(10, 8, 236, 48);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 8, 236, 48);
  ctx.fillStyle = '#f4f8fa';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 18), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.4, 1.1, 1);
  sprite.position.set(0, 2.85, 0);
  return { sprite, tex };
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class IbbEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private textures: ProceduralTextureSet;
  private world: BuiltWorld;
  private buildings: BuildingDef[];
  private audio = new EngineAudio();

  private playerVehicle!: BuiltVehicle;
  private currentVehicleId: VehicleId = 'land_cruiser_2006';
  private currentColor = '#e5d7b8';
  private physics: PhysicsState = createInitialPhysicsState();
  private screenState: GameScreenState = 'title';
  private cameraMode: CameraMode = 'chase';
  private transmission: TransmissionMode = 'auto';
  private weather: WeatherMode = 'mist';
  private timeOfDay: TimeOfDay = 'morning';
  private quality: GraphicsQuality = 'high';
  private cash = 4500;

  private activeMission: ActiveMissionState | null = null;
  private checkpointBeacon: THREE.Group;
  private checkpointRing: THREE.Mesh;
  private checkpointPillar: THREE.Mesh;

  private trafficAgents: TrafficAgent[] = [];
  private remotePlayers = new Map<string, RemotePlayerVisual>();
  private pedestrians: PedestrianAgent[] = [];
  private rainPoints: THREE.Points;
  private rainPositions: Float32Array;

  private input: InputState = {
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

  private camPos = new THREE.Vector3(-82, 16, 26);
  private camLook = new THREE.Vector3(0, 4, 0);
  private orbitAngle = 0.65;
  private titleTime = 0;
  private trauma = 0;
  private collisionFlash = 0;
  private lastFrameMs = 0;
  private hudAccum = 0;
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private hornCooldown = 0;
  private lastMissionSeed = 0;
  private inspectView: string | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initialVehicle: VehicleId, initialColor?: string) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentVehicleId = initialVehicle;
    this.currentColor = initialColor || VEHICLE_SPECS[initialVehicle].defaultColor;
    this.isSoftwareGl = detectSoftwareGl();
    try {
      this.inspectView = new URLSearchParams(window.location.search).get('view');
    } catch {
      this.inspectView = null;
    }
    if (this.inspectView === 'taiz_driver') {
      this.physics = createInitialPhysicsState(taizCenterXAtZ(36) - 4.4, 36, Math.PI - 0.092);
      this.cameraMode = 'cockpit';
    } else if (this.inspectView === 'ring_seg01_driver') {
      const s = sampleRingSeg01(0.18);
      // Right-hand lane heading south along West Ring Road Segment 01
      this.physics = createInitialPhysicsState(s.x + s.nx * 3.4, s.z + s.nz * 3.4, Math.PI + s.headingRad);
      this.cameraMode = 'cockpit';
    }

    // Renderer configured cleanly for both real GPU & software WebGL
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Scene & Environment reflections (RoomEnvironment on every device)
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.25,
      1900
    );

    // Warm key directional light + cool sky/ground HemisphereLight
    this.sunLight = new THREE.DirectionalLight(0xffe1b5, 1.55);
    this.sunLight.position.set(160, 220, 110);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 600;
      const d = 140;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x7caad4, 0x263b1e, 0.58);
    this.scene.add(this.hemiLight);

    // Realistic procedural atmospheric Sky Dome with sun halo & drifting FBM highland clouds
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x2f6aa8) },
        uHorizon: { value: new THREE.Color(0xb6cde0) },
        uSunColor: { value: new THREE.Color(0xffe7b8) },
        uSunDir: { value: new THREE.Vector3(0.55, 0.65, 0.4).normalize() },
        uCloudColor: { value: new THREE.Color(0xf4f3ef) },
        uCloudOpacity: { value: 0.55 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uCloudColor;
        uniform float uCloudOpacity;
        uniform float uTime;
        varying vec3 vDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.07;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

          // Sun disc & soft atmospheric scatter halo
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 12.0) * 0.28;
          col += uSunColor * smoothstep(0.996, 0.9992, sunAmt) * 0.95;

          // Layered drifting highland clouds above horizon
          if (dir.y > 0.03) {
            vec2 uv = dir.xz / (dir.y + 0.18) * 1.45;
            uv += vec2(uTime * 0.012, uTime * 0.005);
            float n = fbm(uv);
            float clouds = smoothstep(0.46, 0.78, n);
            float fade = smoothstep(0.03, 0.22, dir.y);
            col = mix(col, uCloudColor, clouds * fade * uCloudOpacity);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyGeo = new THREE.SphereGeometry(1480, 32, 20);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyMesh);

    // Generate textures & Ibb City World
    this.textures = createProceduralTextures(this.isSoftwareGl ? 1 : this.renderer.capabilities.getMaxAnisotropy());
    this.buildings = generateCityBuildings();
    this.world = buildIbbWorld(this.buildings, this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);

    // Build player vehicle
    this.spawnPlayerVehicle(this.currentVehicleId, this.currentColor);

    // 3D Mission Checkpoint Beacon
    this.checkpointBeacon = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(6.5, 0.52, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    this.checkpointRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4c44e, transparent: true, opacity: 0.9 })
    );
    const pillarGeo = new THREE.CylinderGeometry(3.8, 5.2, 48, 20, 1, true);
    this.checkpointPillar = new THREE.Mesh(
      pillarGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe6b647,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.checkpointPillar.position.y = 24;
    this.checkpointBeacon.add(this.checkpointRing, this.checkpointPillar);
    this.checkpointBeacon.visible = false;
    this.scene.add(this.checkpointBeacon);

    // AI Traffic & Sidewalk Pedestrians
    this.spawnTraffic();
    this.spawnPedestrians();

    // Pooled rain particles
    const rainCount = 900;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 3 + 1] = Math.random() * 45;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcadce6,
      size: 0.35,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Apply initial atmosphere
    this.applyAtmosphere();

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // ResizeObserver for crisp layout transitions
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Bind window keyboard listeners
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleWindowBlur);

    // Pre-compile shaders on real GPU only
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Start render loop
    this.lastFrameMs = performance.now();
    this.tick();
  }

  private spawnPlayerVehicle(id: VehicleId, color: string): void {
    if (this.playerVehicle) {
      this.scene.remove(this.playerVehicle.root);
      this.playerVehicle.dispose();
    }
    this.currentVehicleId = id;
    this.currentColor = color;
    const spec = VEHICLE_SPECS[id];
    this.playerVehicle = buildVehicleModel(
      spec,
      color,
      this.textures.contactShadow,
      this.textures.dashboardTex,
      true,
      this.isSoftwareGl,
      this.textures.woodGrainTex
    );
    this.playerVehicle.root.position.set(this.physics.x, this.physics.y, this.physics.z);
    this.playerVehicle.root.rotation.y = this.physics.heading;
    this.scene.add(this.playerVehicle.root);
  }

  private spawnTraffic(): void {
    const ring = getRingRoadLoop();
    const vehicleChoices: VehicleId[] = ['yemeni_taxi', 'corolla', 'hilux', 'minibus', 'accent', 'land_cruiser_2006'];
    const trafficColors = ['#eab31a', '#d7dadb', '#edeae2', '#264f70', '#8f2c2c', '#49594b'];

    for (let i = 0; i < 8; i++) {
      const vid = vehicleChoices[i % vehicleChoices.length];
      const v = buildVehicleModel(
        VEHICLE_SPECS[vid],
        trafficColors[i % trafficColors.length],
        this.textures.contactShadow,
        this.textures.dashboardTex,
        false,
        this.isSoftwareGl,
        this.textures.woodGrainTex
      );
      const startIdx = Math.floor((i / 8) * ring.length);
      const isRacer = i < 3;
      this.scene.add(v.root);
      this.trafficAgents.push({
        vehicle: v,
        waypoints: ring,
        idx: startIdx,
        t: 0,
        speed: isRacer ? 15 + i * 1.4 : 11 + (i % 3) * 2.5,
        laneOffset: isRacer ? (i - 1) * 3.1 : i % 2 === 0 ? 3.2 : -3.2,
        isRacer,
        x: ring[startIdx].x,
        z: ring[startIdx].z,
      });
    }
  }

  private spawnPedestrians(): void {
    const spots: Array<[number, number, number, number]> = [
      [-52, -9.5, -18, -9.5],
      [-50, 12.0, -18, 12.0],
      [-24, 96, -24, 138],
      [6, 96, 6, 136],
      [96, -26, 132, -28],
      [126, -2, 158, -14],
    ];
    const robeColors = [0xebe5d5, 0x3b4d3e, 0x6b5340, 0x3c4d63, 0xa89f8e];
    const headMat = new THREE.MeshStandardMaterial({ color: 0xc29873, roughness: 0.8 });
    const bodyGeo = new THREE.CylinderGeometry(0.26, 0.34, 1.35, 8);
    const headGeo = new THREE.SphereGeometry(0.22, 8, 8);

    spots.forEach(([sx, sz, ex, ez], i) => {
      const ped = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: robeColors[i % robeColors.length], roughness: 0.9 }));
      body.position.y = 0.68;
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 1.56;
      ped.add(body, head);
      this.scene.add(ped);
      this.pedestrians.push({
        mesh: ped,
        startX: sx,
        startZ: sz,
        endX: ex,
        endZ: ez,
        phase: i * 0.17,
        speed: 0.08 + (i % 3) * 0.025,
      });
    });
  }

  private applyAtmosphere(): void {
    let zenithHex = 0x3b84c4;
    let horizonHex = 0xc9dff0;
    let cloudHex = 0xfaf9f5;
    let cloudOpacity = 0.6;
    let fogHex = 0xb5cfdf;
    let fogDensity = 0.0009;
    let sunColor = 0xffe8c2;
    let sunIntensity = 1.8;
    let hemiSky = 0x8cc2eb;
    let hemiGround = 0x324c28;
    let hemiInt = 0.72;
    let sunPos: [number, number, number] = [160, 210, 100];
    let nightLights = false;

    if (this.timeOfDay === 'noon') {
      zenithHex = 0x2162a6;
      horizonHex = 0xadd0ec;
      cloudOpacity = 0.45;
      fogHex = 0x9ec1de;
      sunColor = 0xffffff;
      sunIntensity = 1.85;
      sunPos = [40, 280, 70];
      fogDensity = 0.00085;
    } else if (this.timeOfDay === 'sunset') {
      zenithHex = 0x3b4166;
      horizonHex = 0xd98752;
      cloudHex = 0xffcfa0;
      cloudOpacity = 0.62;
      fogHex = 0xb57c58;
      sunColor = 0xffab5e;
      sunIntensity = 1.55;
      hemiSky = 0x876c91;
      hemiGround = 0x2d261a;
      hemiInt = 0.56;
      sunPos = [-240, 95, 80];
      fogDensity = 0.00145;
      nightLights = true;
    } else if (this.timeOfDay === 'night') {
      zenithHex = 0x050a14;
      horizonHex = 0x162233;
      cloudHex = 0x233042;
      cloudOpacity = 0.25;
      fogHex = 0x101824;
      sunColor = 0x708fba;
      sunIntensity = 0.48;
      hemiSky = 0x21334d;
      hemiGround = 0x111711;
      hemiInt = 0.45;
      sunPos = [-120, 180, -80];
      fogDensity = 0.0022;
      nightLights = true;
    }

    if (this.weather === 'mist') {
      fogDensity = Math.max(fogDensity, 0.00108);
      fogHex = this.timeOfDay === 'night' ? 0x16202c : 0xc0d5db;
      horizonHex = this.timeOfDay === 'night' ? horizonHex : 0xcbe0e6;
      cloudOpacity = Math.max(cloudOpacity, 0.68);
    } else if (this.weather === 'overcast') {
      sunIntensity *= 0.72;
      fogDensity = Math.max(fogDensity, 0.0019);
      zenithHex = this.timeOfDay === 'night' ? zenithHex : 0x5c6f7c;
      horizonHex = this.timeOfDay === 'night' ? horizonHex : 0x99a8b0;
      cloudHex = this.timeOfDay === 'night' ? cloudHex : 0xb5c0c6;
      cloudOpacity = 0.88;
      fogHex = this.timeOfDay === 'night' ? fogHex : 0x909da4;
    } else if (this.weather === 'rain_fog') {
      sunIntensity *= 0.58;
      fogDensity = 0.0034;
      zenithHex = this.timeOfDay === 'night' ? 0x091119 : 0x455661;
      horizonHex = this.timeOfDay === 'night' ? 0x15202b : 0x7c8e96;
      cloudHex = this.timeOfDay === 'night' ? 0x1d2934 : 0x7c8b92;
      cloudOpacity = 0.94;
      fogHex = this.timeOfDay === 'night' ? 0x131d27 : 0x788890;
      nightLights = true;
    }

    // Update sky dome uniforms & fallback background
    this.skyMat.uniforms.uZenith.value.setHex(zenithHex);
    this.skyMat.uniforms.uHorizon.value.setHex(horizonHex);
    this.skyMat.uniforms.uSunColor.value.setHex(sunColor);
    this.skyMat.uniforms.uSunDir.value.set(...sunPos).normalize();
    this.skyMat.uniforms.uCloudColor.value.setHex(cloudHex);
    this.skyMat.uniforms.uCloudOpacity.value = cloudOpacity;

    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(fogHex, fogDensity);
    this.sunLight.color.setHex(sunColor);
    this.sunLight.intensity = sunIntensity;
    this.sunLight.position.set(...sunPos);
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGround);
    this.hemiLight.intensity = hemiInt;

    // Wet rain asphalt sheen vs dry matte stone asphalt
    const isWet = this.weather === 'rain_fog';
    this.world.asphaltMat.roughness = isWet ? 0.24 : 0.86;
    this.world.asphaltMat.metalness = isWet ? 0.26 : 0.04;
    this.world.asphaltMat.needsUpdate = true;

    this.physics.headlightsOn = nightLights;
    this.world.streetLampMat.emissiveIntensity = nightLights ? 2.4 : 0.14;
    this.playerVehicle.headlightsMat.emissiveIntensity = nightLights ? 2.2 : 0.45;
    if (this.playerVehicle.headlightBeamL) {
      this.playerVehicle.headlightBeamL.intensity = nightLights ? 36 : 0;
    }
    this.rainPoints.visible = isWet;
  }

  public setScreenState(state: GameScreenState): void {
    const prev = this.screenState;
    this.screenState = state;
    if (state === 'playing') {
      this.clearHeldInputs();
      if (prev === 'title') {
        this.snapCameraBehindPlayer();
      }
    }
    if (state === 'paused' || state === 'title') {
      this.audio.update(900, 0, false, false);
    }
  }

  public setVehicle(id: VehicleId, color?: string): void {
    const col = color || VEHICLE_SPECS[id].defaultColor;
    this.spawnPlayerVehicle(id, col);
    this.applyAtmosphere();
  }

  public setVehicleColor(color: string): void {
    this.currentColor = color;
    this.playerVehicle.paintMat.color.set(color);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'cockpit', 'driver', 'orbit', 'side'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.cameraMode;
  }

  public setTransmission(mode: TransmissionMode): void {
    this.transmission = mode;
  }

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.applyAtmosphere();
  }

  public setTimeOfDay(time: TimeOfDay): void {
    this.timeOfDay = time;
    this.applyAtmosphere();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const profile = getMobileProfile(quality);
    if (this.isSoftwareGl) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.sunLight.castShadow = profile.shadowsEnabled;
    if (profile.shadowsEnabled) {
      this.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    }
    this.camera.far = profile.cameraFarM;
    this.camera.updateProjectionMatrix();
  }

  public setAudioConfig(master: number, engine: number, muted: boolean): void {
    this.audio.setConfig(master, engine, muted);
  }

  public setCash(cash: number): void {
    this.cash = cash;
  }

  public startMode(modeId: GameModeId): void {
    this.lastMissionSeed += 1;
    this.activeMission = createMissionForMode(modeId, this.lastMissionSeed);
    if (this.inspectView === 'taiz_driver') {
      this.physics = createInitialPhysicsState(taizCenterXAtZ(36) - 4.4, 36, Math.PI - 0.092);
      this.cameraMode = 'cockpit';
    } else if (this.inspectView === 'ring_seg01_driver') {
      const s = sampleRingSeg01(0.18);
      this.physics = createInitialPhysicsState(s.x + s.nx * 3.4, s.z + s.nz * 3.4, Math.PI + s.headingRad);
      this.cameraMode = 'cockpit';
    } else {
      this.physics =
        modeId === 'mountain'
          ? createInitialPhysicsState(195, 32, -Math.PI / 2)
          : modeId === 'street_race' || modeId === 'multiplayer'
            ? createInitialPhysicsState(-15, -245, Math.PI / 2)
            : createInitialPhysicsState(-62, 5.2, -Math.PI / 2);
    }

    this.playerVehicle.root.position.set(this.physics.x, this.physics.y + 0.16, this.physics.z);
    this.playerVehicle.root.rotation.y = this.physics.heading;

    if (modeId === 'night_drive') {
      this.timeOfDay = 'night';
      this.weather = 'clear';
    } else if (modeId === 'rain_fog') {
      this.timeOfDay = 'morning';
      this.weather = 'rain_fog';
    } else if (modeId === 'mountain') {
      this.timeOfDay = 'morning';
      this.weather = 'mist';
    } else if (modeId === 'street_race' || modeId === 'multiplayer') {
      this.timeOfDay = 'sunset';
      this.weather = 'clear';
    }
    this.applyAtmosphere();
    this.updateCheckpointVisual();
    this.snapCameraBehindPlayer();
    this.audio.unlock();
  }

  public startCustomRoute(nodeIds: string[]): void {
    this.activeMission = createCustomRouteMission(nodeIds);
    const startCp = this.activeMission.checkpoints[0];
    this.physics = createInitialPhysicsState(-62, 6.2, -Math.PI / 2);
    if (startCp && Math.hypot(startCp.x - (-62), startCp.z - 6.2) < 10) {
      this.physics = createInitialPhysicsState(-62, 6.2, -Math.PI / 2);
    }
    this.playerVehicle.root.position.set(this.physics.x, this.physics.y, this.physics.z);
    this.playerVehicle.root.rotation.y = this.physics.heading;
    this.applyAtmosphere();
    this.updateCheckpointVisual();
    this.snapCameraBehindPlayer();
    this.audio.unlock();
  }

  public resetVehiclePosition(): void {
    this.physics = createInitialPhysicsState(-62, 5.2, -Math.PI / 2);
    this.snapCameraBehindPlayer();
  }

  public refuelAndRepair(): boolean {
    if (this.cash < 120 && this.physics.fuel > 30 && this.physics.damage < 40) return false;
    this.physics.fuel = 100;
    this.physics.damage = 0;
    this.audio.playCheckpoint();
    return true;
  }

  public toggleHeadlights(): void {
    this.physics.headlightsOn = !this.physics.headlightsOn;
    const on = this.physics.headlightsOn;
    this.playerVehicle.headlightsMat.emissiveIntensity = on ? 2.2 : 0.45;
    if (this.playerVehicle.headlightBeamL) {
      this.playerVehicle.headlightBeamL.intensity = on ? 36 : 0;
    }
  }

  public triggerHorn(): void {
    if (this.hornCooldown <= 0) {
      this.audio.unlock();
      this.audio.playHorn();
      this.hornCooldown = 0.4;
    }
  }

  public toggleDriveMode(): void {
    const spec = VEHICLE_SPECS[this.currentVehicleId];
    if (!spec.is4wd) return;
    this.physics.driveMode = this.physics.driveMode === '4L' ? '4H' : '4L';
  }

  public shiftManual(dir: 1 | -1): void {
    if (dir === 1) this.input.shiftUp = true;
    else this.input.shiftDown = true;
  }

  public getPlayerTransform(): {
    x: number;
    y: number;
    z: number;
    heading: number;
    speed: number;
    gear: number;
    vehicleId: VehicleId;
    color: string;
  } {
    return {
      x: this.physics.x,
      y: this.physics.y,
      z: this.physics.z,
      heading: this.physics.heading,
      speed: this.physics.speed,
      gear: this.physics.gear,
      vehicleId: this.currentVehicleId,
      color: this.currentColor,
    };
  }

  public upsertRemotePlayer(p: RemotePlayerState): void {
    const existing = this.remotePlayers.get(p.id);
    if (existing && existing.vehicleId === p.vehicleId) {
      existing.targetX = p.x;
      existing.targetY = p.y;
      existing.targetZ = p.z;
      existing.targetHeading = p.heading;
      existing.speed = p.speed;
      return;
    }
    if (existing) {
      this.removeRemotePlayer(p.id);
    }
    const spec = VEHICLE_SPECS[p.vehicleId] || VEHICLE_SPECS.land_cruiser_2006;
    const v = buildVehicleModel(
      spec,
      p.color || spec.defaultColor,
      this.textures.contactShadow,
      this.textures.dashboardTex,
      false,
      this.isSoftwareGl,
      this.textures.woodGrainTex
    );
    const { sprite, tex } = makeCallsignSprite(p.name || 'سائق');
    v.root.add(sprite);
    v.root.position.set(p.x, p.y + 0.16, p.z);
    v.root.rotation.y = p.heading;
    this.scene.add(v.root);
    this.remotePlayers.set(p.id, {
      vehicle: v,
      label: sprite,
      labelTex: tex,
      vehicleId: spec.id,
      targetX: p.x,
      targetY: p.y,
      targetZ: p.z,
      targetHeading: p.heading,
      speed: p.speed,
    });
  }

  public removeRemotePlayer(id: string): void {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.scene.remove(rp.vehicle.root);
    rp.labelTex.dispose();
    (rp.label.material as THREE.SpriteMaterial).dispose();
    rp.vehicle.dispose();
    this.remotePlayers.delete(id);
  }

  public clearRemotePlayers(): void {
    for (const id of Array.from(this.remotePlayers.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  public setTouchInput(partial: Partial<Pick<InputState, 'touchThrottle' | 'touchBrake' | 'touchSteer' | 'handbrake'>>): void {
    Object.assign(this.input, partial);
  }

  public clearHeldInputs(): void {
    this.input.throttle = false;
    this.input.brake = false;
    this.input.left = false;
    this.input.right = false;
    this.input.handbrake = false;
    this.input.horn = false;
    this.input.touchThrottle = 0;
    this.input.touchBrake = 0;
    this.input.touchSteer = 0;
  }

  private snapCameraBehindPlayer(): void {
    const spec = VEHICLE_SPECS[this.currentVehicleId];
    const bx = Math.sin(this.physics.heading) * spec.chaseDistance;
    const bz = Math.cos(this.physics.heading) * spec.chaseDistance;
    this.camPos.set(this.physics.x + bx, this.physics.y + spec.chaseHeight + 1.2, this.physics.z + bz);
    this.camLook.set(this.physics.x, this.physics.y + 1.4, this.physics.z);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    if (this.screenState !== 'playing') return;
    this.audio.unlock();
    if (k === 'w' || k === 'arrowup') this.input.throttle = true;
    if (k === 's' || k === 'arrowdown') this.input.brake = true;
    if (k === 'a' || k === 'arrowleft') this.input.left = true;
    if (k === 'd' || k === 'arrowright') this.input.right = true;
    if (k === ' ') this.input.handbrake = true;
    if (k === 'h') {
      this.input.horn = true;
      this.triggerHorn();
    }
    if (k === 'e' || k === 'shift') this.input.shiftUp = true;
    if (k === 'q' || k === 'control') this.input.shiftDown = true;
    if (k === 'c') this.cycleCamera();
    if (k === 'l') this.toggleHeadlights();
    if (k === 't') this.toggleDriveMode();
    if (k === 'r') this.resetVehiclePosition();
    if (k === 'f' && isPointNearFuelStation(this.physics.x, this.physics.z)) {
      this.refuelAndRepair();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') this.input.throttle = false;
    if (k === 's' || k === 'arrowdown') this.input.brake = false;
    if (k === 'a' || k === 'arrowleft') this.input.left = false;
    if (k === 'd' || k === 'arrowright') this.input.right = false;
    if (k === ' ') this.input.handbrake = false;
    if (k === 'h') this.input.horn = false;
  };

  private handleWindowBlur = (): void => {
    this.clearHeldInputs();
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private updateCheckpointVisual(): void {
    if (!this.activeMission || !this.activeMission.active) {
      this.checkpointBeacon.visible = false;
      return;
    }
    const cp = this.activeMission.checkpoints[this.activeMission.currentIndex];
    if (!cp) {
      this.checkpointBeacon.visible = false;
      return;
    }
    this.checkpointBeacon.visible = true;
    this.checkpointBeacon.position.set(cp.x, cp.y + 0.5, cp.z);
    const col = cp.kind === 'pickup' ? 0x3ec47d : cp.kind === 'race' ? 0xef833a : 0xf4c44e;
    (this.checkpointRing.material as THREE.MeshBasicMaterial).color.setHex(col);
    (this.checkpointPillar.material as THREE.MeshBasicMaterial).color.setHex(col);
  }

  private updateTraffic(dt: number, elapsed: number): void {
    const raceActive =
      this.activeMission?.active &&
      (this.activeMission.modeId === 'street_race' || this.activeMission.modeId === 'multiplayer');
    for (const agent of this.trafficAgents) {
      const a = agent.waypoints[agent.idx];
      const nextIdx = (agent.idx + 1) % agent.waypoints.length;
      const b = agent.waypoints[nextIdx];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const mult = agent.isRacer && raceActive ? 1.55 : 1.0;
      agent.t += (agent.speed * mult * dt) / segLen;
      while (agent.t >= 1) {
        agent.t -= 1;
        agent.idx = (agent.idx + 1) % agent.waypoints.length;
      }
      const p0 = agent.waypoints[agent.idx];
      const p1 = agent.waypoints[(agent.idx + 1) % agent.waypoints.length];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;
      const px = p0.x + dx * agent.t + rx * agent.laneOffset;
      const pz = p0.z + dz * agent.t + rz * agent.laneOffset;
      const py = groundHeightAt(px, pz);
      agent.x = px;
      agent.z = pz;
      agent.vehicle.root.position.set(px, py + 0.16, pz);
      agent.vehicle.root.rotation.y = Math.atan2(-dx, -dz);
      agent.vehicle.wheels.forEach((w) => {
        w.rotation.x -= agent.speed * dt * 2.1;
      });
    }

    // Pedestrian sidewalk walks
    for (const ped of this.pedestrians) {
      const cycle = (Math.sin(elapsed * ped.speed * 4 + ped.phase * Math.PI * 2) + 1) * 0.5;
      const x = ped.startX + (ped.endX - ped.startX) * cycle;
      const z = ped.startZ + (ped.endZ - ped.startZ) * cycle;
      ped.mesh.position.set(x, groundHeightAt(x, z), z);
    }

    // Traffic lights cycle (Green -> Yellow -> Red)
    for (const sig of this.world.trafficSignals) {
      const cyc = (elapsed + sig.phaseOffset) % 12;
      if (cyc < 5.5) {
        sig.green.color.setHex(0x28f278);
        sig.yellow.color.setHex(0x332800);
        sig.red.color.setHex(0x330000);
      } else if (cyc < 7.2) {
        sig.green.color.setHex(0x0b3319);
        sig.yellow.color.setHex(0xffc933);
        sig.red.color.setHex(0x330000);
      } else {
        sig.green.color.setHex(0x0b3319);
        sig.yellow.color.setHex(0x332800);
        sig.red.color.setHex(0xff3838);
      }
    }
  }

  private updateChunks(): void {
    const px = this.inspectView?.startsWith('taiz_')
      ? taizCenterXAtZ(96)
      : this.inspectView?.startsWith('ring_seg01_')
        ? -238
        : this.physics.x;
    const pz = this.inspectView?.startsWith('taiz_')
      ? 96
      : this.inspectView?.startsWith('ring_seg01_')
        ? 108
        : this.physics.z;
    const maxDist = getMobileProfile(this.quality).chunkStreamingRadiusM;
    this.world.chunkGroups.forEach((cg, key) => {
      const [cx, cz] = key.split('_').map(Number);
      const centerX = (cx + 0.5) * 180;
      const centerZ = (cz + 0.5) * 180;
      cg.visible = Math.hypot(px - centerX, pz - centerZ) < maxDist;
    });
  }

  private updateCamera(dt: number): void {
    if (this.inspectView && this.inspectView !== 'taiz_driver' && this.inspectView !== 'ring_seg01_driver') {
      if (this.inspectView === 'taiz_street') {
        this.camera.fov = 58;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(taizCenterXAtZ(20) - 4.2, 4.0, 20);
        this.camera.lookAt(taizCenterXAtZ(124), 5.6, 124);
        return;
      }
      if (this.inspectView === 'taiz_facade') {
        this.camera.fov = 54;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(taizCenterXAtZ(50) - 7.8, 5.2, 50);
        this.camera.lookAt(taizCenterXAtZ(72) + 21.8, 7.6, 72);
        return;
      }
      if (this.inspectView === 'taiz_intersection') {
        this.camera.fov = 54;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(22, 18, 2);
        this.camera.lookAt(taizCenterXAtZ(44), 2.5, 44);
        return;
      }
      if (this.inspectView === 'taiz_aerial') {
        this.camera.fov = 54;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(66, 56, 26);
        this.camera.lookAt(taizCenterXAtZ(96), 4, 96);
        return;
      }
      if (this.inspectView === 'ring_seg01_street') {
        const s = sampleRingSeg01(0.18);
        const look = sampleRingSeg01(0.72);
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(s.x + s.nx * 4.2, s.y + 3.4, s.z + s.nz * 4.2);
        this.camera.lookAt(look.x + look.nx * 1.4, look.y + 4.4, look.z + look.nz * 1.4);
        return;
      }
      if (this.inspectView === 'ring_seg01_aerial') {
        const mid = sampleRingSeg01(0.5);
        this.camera.fov = 54;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(mid.x - 62, mid.y + 52, mid.z - 68);
        this.camera.lookAt(mid.x, mid.y + 3.5, mid.z + 18);
        return;
      }
      if (this.inspectView === 'stadium_aerial') {
        this.camera.fov = 52;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(-48, 56, 152);
        this.camera.lookAt(-108, 2.5, 215);
        return;
      }
    }

    const spec = VEHICLE_SPECS[this.currentVehicleId];
    if (this.screenState === 'title') {
      this.titleTime += dt;
      const ang = this.titleTime * 0.08 + 2.65;
      const r = 98;
      this.camera.position.set(Math.cos(ang) * r, 32 + Math.sin(this.titleTime * 0.25) * 3, Math.sin(ang) * r);
      this.camera.lookAt(20, 9, -6);
      return;
    }

    const h = this.physics.heading;
    const fx = -Math.sin(h);
    const fz = -Math.cos(h);
    const rx = Math.cos(h);
    const rz = -Math.sin(h);

    if (this.cameraMode === 'chase') {
      const speedBoost = Math.min(1.6, Math.abs(this.physics.speed) * 0.045);
      const dist = spec.chaseDistance + speedBoost;
      _vecA.set(
        this.physics.x - fx * dist,
        this.physics.y + spec.chaseHeight + 0.45,
        this.physics.z - fz * dist
      );
      const minY = groundHeightAt(_vecA.x, _vecA.z) + 1.5;
      if (_vecA.y < minY) _vecA.y = minY;
      _vecB.set(this.physics.x + fx * 6, this.physics.y + 1.45, this.physics.z + fz * 6);
      const k = 1 - Math.exp(-7.5 * dt);
      this.camPos.lerp(_vecA, k);
      this.camLook.lerp(_vecB, k);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 56 + Math.min(14, Math.abs(this.physics.speed) * 0.4), 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'cockpit' || this.cameraMode === 'driver') {
      const off = this.cameraMode === 'driver' ? spec.driverEyeOffset : spec.cockpitCamOffset;
      _vecA.set(
        this.physics.x + rx * off[0] + fx * (-off[2] - 0.08),
        this.physics.y + 0.16 + off[1] + 0.05,
        this.physics.z + rz * off[0] + fz * (-off[2] - 0.08)
      );
      _vecB.set(_vecA.x + fx * 25, _vecA.y - 1.35 + this.physics.slope * 18, _vecA.z + fz * 25);
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'orbit') {
      this.orbitAngle += dt * 0.35;
      const d = spec.chaseDistance * 1.15;
      _vecA.set(
        this.physics.x + Math.cos(this.orbitAngle) * d,
        this.physics.y + 3.2,
        this.physics.z + Math.sin(this.orbitAngle) * d
      );
      this.camPos.lerp(_vecA, 1 - Math.exp(-6 * dt));
      this.camLook.set(this.physics.x, this.physics.y + 1.15, this.physics.z);
    } else {
      // Side hero exterior tracking view
      _vecA.set(this.physics.x + rx * 6.8 - fx * 1.8, this.physics.y + 2.0, this.physics.z + rz * 6.8 - fz * 1.8);
      this.camPos.lerp(_vecA, 1 - Math.exp(-7 * dt));
      this.camLook.set(this.physics.x + fx * 1.2, this.physics.y + 1.15, this.physics.z + fz * 1.2);
    }

    this.camera.position.copy(this.camPos);
    if (this.trauma > 0.01) {
      const shake = this.trauma * this.trauma * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 1.8);
    }
    this.camera.lookAt(this.camLook);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    const elapsed = now / 1000;

    if (this.hornCooldown > 0) this.hornCooldown -= rawDt;
    if (this.collisionFlash > 0) this.collisionFlash = Math.max(0, this.collisionFlash - rawDt * 2.5);

    // Move shadow camera anchor with player
    this.sunLight.target.position.set(this.physics.x, this.physics.y, this.physics.z);
    if (!this.isSoftwareGl && this.timeOfDay !== 'night') {
      this.sunLight.position.set(this.physics.x + 120, this.physics.y + 180, this.physics.z + 90);
    }

    // Active simulation step
    let checkpointDistM: number | null = null;
    if (this.screenState === 'playing') {
      const prevOdo = this.physics.odometerKm;
      const spec = VEHICLE_SPECS[this.currentVehicleId];
      const res = stepVehiclePhysics(
        this.physics,
        this.input,
        spec,
        this.transmission,
        this.weather,
        rawDt,
        this.buildings
      );
      // Clear edge-triggered shifts
      this.input.shiftUp = false;
      this.input.shiftDown = false;

      if (res.impactStrength > 0) {
        this.trauma = Math.min(1, this.trauma + res.impactStrength * 0.9);
        this.collisionFlash = Math.min(1, res.impactStrength);
        this.audio.playImpact(res.impactStrength);
      }

      // Apply vehicle transforms, suspension heave & articulated parts (flush on elevated basalt road ribbon +0.16m)
      this.playerVehicle.root.position.set(this.physics.x, this.physics.y + 0.16, this.physics.z);
      this.playerVehicle.root.rotation.order = 'YXZ';
      this.playerVehicle.root.rotation.y = this.physics.heading;
      this.playerVehicle.root.rotation.x = this.physics.slope;
      this.playerVehicle.bodyGroup.position.y = this.physics.suspensionHeave;
      this.playerVehicle.bodyGroup.rotation.x = this.physics.pitch;
      this.playerVehicle.bodyGroup.rotation.z = this.physics.roll;
      this.playerVehicle.frontLeftPivot.rotation.y = this.physics.steerAngle;
      this.playerVehicle.frontRightPivot.rotation.y = this.physics.steerAngle;
      this.playerVehicle.steeringWheel.rotation.z = this.physics.steerAngle * 2.4;
      this.playerVehicle.brakeLightsMat.emissiveIntensity = this.physics.braking ? 2.4 : 0.2;
      for (const w of this.playerVehicle.wheels) {
        w.rotation.x = -this.physics.wheelRotation;
      }

      // Audio update
      this.audio.update(this.physics.rpm, this.physics.throttle, this.weather === 'rain_fog', true);

      // Mission progression
      if (this.activeMission && this.activeMission.active) {
        const deltaKm = Math.max(0, this.physics.odometerKm - prevOdo);
        const mRes = stepMission(this.activeMission, this.physics.x, this.physics.z, deltaKm, this.physics.damage, rawDt);
        checkpointDistM = mRes.distanceToNextM;
        if (mRes.checkpointHit) {
          this.audio.playCheckpoint();
          this.updateCheckpointVisual();
        }
        if (mRes.finished) {
          const summary = buildMissionSummary(this.activeMission, this.physics.damage);
          if (summary.success) {
            this.callbacks.onCashEarned(summary.earnings, this.activeMission.distanceDrivenKm);
          }
          this.checkpointBeacon.visible = false;
          this.callbacks.onMissionComplete(summary);
        }
      }
    } else if (this.screenState === 'title') {
      // Gentle idle engine pose on title tour
      this.playerVehicle.root.position.set(this.physics.x, this.physics.y + 0.16, this.physics.z);
    }

    // Traffic, pedestrians, signals & rain
    if (this.screenState !== 'paused') {
      this.updateTraffic(rawDt, elapsed);
      // Smoothly interpolate connected remote multiplayer vehicles
      const rpLerp = 1 - Math.exp(-10 * rawDt);
      for (const rp of this.remotePlayers.values()) {
        rp.vehicle.root.position.x += (rp.targetX - rp.vehicle.root.position.x) * rpLerp;
        rp.vehicle.root.position.y += (rp.targetY + 0.16 - rp.vehicle.root.position.y) * rpLerp;
        rp.vehicle.root.position.z += (rp.targetZ - rp.vehicle.root.position.z) * rpLerp;
        let dh = rp.targetHeading - rp.vehicle.root.rotation.y;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        rp.vehicle.root.rotation.y += dh * rpLerp;
        for (const w of rp.vehicle.wheels) {
          w.rotation.x -= rp.speed * rawDt * 2.1;
        }
      }
      if (this.checkpointBeacon.visible) {
        this.checkpointRing.rotation.z = elapsed * 1.4;
        this.checkpointRing.position.y = 1.6 + Math.sin(elapsed * 3) * 0.45;
      }
      if (this.rainPoints.visible) {
        this.rainPoints.position.set(this.physics.x, this.physics.y, this.physics.z);
        for (let i = 0; i < this.rainPositions.length; i += 3) {
          this.rainPositions[i + 1] -= 32 * rawDt;
          if (this.rainPositions[i + 1] < 0) {
            this.rainPositions[i + 1] = 42;
          }
        }
        this.rainPoints.geometry.attributes.position.needsUpdate = true;
      }
    }

    this.updateChunks();
    this.updateCamera(rawDt);

    // Keep atmospheric sky dome centered on camera and drift clouds subtly
    this.skyMesh.position.copy(this.camera.position);
    this.skyMat.uniforms.uTime.value = elapsed;

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Throttled HUD updates (<= 10Hz) so React never fights 60Hz loop
    this.hudAccum += rawDt;
    if (this.hudAccum >= 0.1 && this.screenState === 'playing') {
      this.hudAccum = 0;
      const trafficDots: Array<{ x: number; z: number; isRacer?: boolean; isRemotePlayer?: boolean }> =
        this.trafficAgents.map((a) => ({ x: a.x, z: a.z, isRacer: a.isRacer }));
      for (const rp of this.remotePlayers.values()) {
        trafficDots.push({ x: rp.vehicle.root.position.x, z: rp.vehicle.root.position.z, isRemotePlayer: true });
      }
      _vecC.set(this.physics.x, this.physics.y, this.physics.z);
      this.callbacks.onHudUpdate({
        speedKmh: Math.round(Math.abs(this.physics.speed) * 3.6),
        rpm: Math.round(this.physics.rpm),
        gear: this.physics.gear,
        fuel: Math.round(this.physics.fuel),
        damage: Math.round(this.physics.damage),
        odometerKm: Number(this.physics.odometerKm.toFixed(2)),
        cash: this.cash,
        absActive: this.physics.absActive,
        tcsActive: this.physics.tcsActive,
        drifting: this.physics.drifting,
        headlightsOn: this.physics.headlightsOn,
        slopeDeg: Math.round((this.physics.slope * 180) / Math.PI),
        elevationM: Math.round(2050 + this.physics.y * 5), // Real Ibb elevation ~2050m rising to ~2420m at Ba'dan!
        areaNameAr: getAreaNameAr(this.physics.x, this.physics.z),
        cameraMode: this.cameraMode,
        transmission: this.transmission,
        driveMode: VEHICLE_SPECS[this.currentVehicleId].is4wd ? this.physics.driveMode : '2H',
        is4wdVehicle: Boolean(VEHICLE_SPECS[this.currentVehicleId].is4wd),
        timeOfDay: this.timeOfDay,
        weather: this.weather,
        playerX: this.physics.x,
        playerZ: this.physics.z,
        playerHeading: this.physics.heading,
        activeMission: this.activeMission ? { ...this.activeMission } : null,
        checkpointDistanceM: checkpointDistM !== null ? Math.round(checkpointDistM) : null,
        fpsHint: this.isSoftwareGl ? 15 : 60,
        trafficDots,
        collisionFlash: this.collisionFlash,
        refuelAvailable: isPointNearFuelStation(this.physics.x, this.physics.z),
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleWindowBlur);
    this.audio.dispose();
    this.playerVehicle?.dispose();
    this.clearRemotePlayers();
    this.trafficAgents.forEach((a) => a.vehicle.dispose());
    this.world.dispose();
    this.textures.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.renderer.dispose();
  }
}
