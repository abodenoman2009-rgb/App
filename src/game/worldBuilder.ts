import * as THREE from 'three';
import {
  LANDMARKS,
  ROAD_NODES,
  ROAD_SEGMENTS,
  TERRAIN_EXTENT,
  chunkKey,
  groundHeightAt,
  queryClosestRoad,
} from './ibbGeo';
import type { BuildingDef, RoadSegment } from './types';
import type { ProceduralTextureSet } from './textures';

export interface TrafficSignalMesh {
  red: THREE.MeshBasicMaterial;
  yellow: THREE.MeshBasicMaterial;
  green: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  chunkGroups: Map<string, THREE.Group>;
  streetLampMat: THREE.MeshStandardMaterial;
  trafficSignals: TrafficSignalMesh[];
  dispose: () => void;
}

function buildRoadRibbon(
  seg: RoadSegment,
  asphaltMap: THREE.CanvasTexture,
  asphaltBump: THREE.CanvasTexture
): THREE.Mesh {
  const pts = seg.points;
  const hw = seg.width * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let accumLen = 0;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) {
      accumLen += Math.hypot(p.x - prev.x, p.z - prev.z);
    }
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // Perpendicular right vector
    const rx = -tz;
    const rz = tx;
    const yOff = 0.14 + (seg.type === 'ring' ? 0.02 : seg.type === 'mountain' ? 0.04 : 0);
    positions.push(p.x - rx * hw, p.y + yOff, p.z - rz * hw);
    positions.push(p.x + rx * hw, p.y + yOff, p.z + rz * hw);
    const vCoord = accumLen / 18;
    uvs.push(0, vCoord, 1, vCoord);

    if (i < pts.length - 1) {
      const base = i * 2;
      // Counter-clockwise winding viewed from +Y so asphalt normals point UP
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildIbbWorld(
  buildings: BuildingDef[],
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): BuiltWorld {
  const group = new THREE.Group();
  const chunkGroups = new Map<string, THREE.Group>();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trafficSignals: TrafficSignalMesh[] = [];

  const getChunkGroup = (x: number, z: number): THREE.Group => {
    const k = chunkKey(x, z, 180);
    let cg = chunkGroups.get(k);
    if (!cg) {
      cg = new THREE.Group();
      chunkGroups.set(k, cg);
      group.add(cg);
    }
    return cg;
  };

  // 1. Lush Green Highland Terrain of Ibb ("اللواء الأخضر") extending cleanly to horizon
  const segs = 128;
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_EXTENT, TERRAIN_EXTENT, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const h = groundHeightAt(vx, vz);
    posAttr.setY(i, h);

    const road = queryClosestRoad(vx, vz);
    const nNoise = Math.sin(vx * 0.031) * Math.cos(vz * 0.029) * 0.035;
    if (road.distance < 2.6) {
      col.setRGB(0.24, 0.25, 0.22); // dark gravel roadbed beneath asphalt
    } else if (road.distance < 6.5) {
      col.setRGB(0.42 + nNoise, 0.39 + nNoise, 0.3); // warm earthy Yemeni shoulder
    } else if (h < 12) {
      // Rich green valley farms & urban lawns
      col.setRGB(0.16 + nNoise, 0.33 + nNoise, 0.13);
    } else if (h < 42) {
      // Iconic emerald terraced agriculture of Jabal Ba'dan
      const strip = Math.floor(h * 0.42) % 2 === 0 ? 0.055 : -0.025;
      col.setRGB(0.15 + strip + nNoise, 0.31 + strip + nNoise, 0.11);
    } else if (h < 82) {
      // Highland pine & mountain meadow slopes
      col.setRGB(0.14 + nNoise, 0.26 + nNoise, 0.12);
    } else {
      // Warm sandstone high ridges
      col.setRGB(0.32 + nNoise, 0.29 + nNoise, 0.21);
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  geos.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: textures.terrainBump,
    bumpScale: 0.35,
    roughness: 0.96,
    metalness: 0.0,
  });
  mats.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Real Ibb Road Corridors (smooth ribbons slightly elevated with polygonOffset)
  for (const seg of ROAD_SEGMENTS) {
    const roadMesh = buildRoadRibbon(seg, textures.asphaltMap, textures.asphaltBump);
    geos.push(roadMesh.geometry);
    mats.push(roadMesh.material as THREE.Material);
    group.add(roadMesh);

    // Mountain guardrails along Jabal Ba'dan hairpins
    if (seg.hasGuardrail) {
      const postGeo = new THREE.BoxGeometry(0.28, 1.0, 0.28);
      const railMat = new THREE.MeshStandardMaterial({ color: 0xadb3b8, metalness: 0.55, roughness: 0.42 });
      geos.push(postGeo);
      mats.push(railMat);
      for (let i = 0; i < seg.points.length - 1; i += 2) {
        const a = seg.points[i];
        const b = seg.points[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const rx = -(b.z - a.z) / len;
        const rz = (b.x - a.x) / len;
        const post = new THREE.Mesh(postGeo, railMat);
        post.position.set(a.x + rx * (seg.width * 0.52), a.y + 0.58, a.z + rz * (seg.width * 0.52));
        group.add(post);
      }
    }
  }

  // 3. Roundabout Pads & Iconic Al-Mashannah Monument Tower at (0, 0)
  const islandAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x35383b, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1 });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x2d6b39, roughness: 0.92 });
  const stoneLightMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.72 });
  const stoneGoldMat = new THREE.MeshStandardMaterial({ color: 0xc99c3f, metalness: 0.68, roughness: 0.3 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2d7f9c, roughness: 0.14, metalness: 0.25 });
  mats.push(islandAsphaltMat, lawnMat, stoneLightMat, stoneGoldMat, waterMat);

  for (const node of ROAD_NODES) {
    if (!node.isRoundabout || !node.radius) continue;
    const padGeo = new THREE.CylinderGeometry(node.radius, node.radius, 0.22, 32);
    geos.push(padGeo);
    const pad = new THREE.Mesh(padGeo, islandAsphaltMat);
    pad.position.set(node.x, node.y + 0.04, node.z);
    pad.receiveShadow = true;
    group.add(pad);

    // Inner landscaped island
    const islandGeo = new THREE.CylinderGeometry(node.radius * 0.42, node.radius * 0.46, 0.65, 24);
    geos.push(islandGeo);
    const island = new THREE.Mesh(islandGeo, lawnMat);
    island.position.set(node.x, node.y + 0.34, node.z);
    group.add(island);

    // Curb ring
    const curbGeo = new THREE.TorusGeometry(node.radius * 0.45, 0.24, 8, 28);
    curbGeo.rotateX(Math.PI / 2);
    geos.push(curbGeo);
    const curb = new THREE.Mesh(curbGeo, stoneLightMat);
    curb.position.set(node.x, node.y + 0.22, node.z);
    group.add(curb);

    // Hero tall landmark monument at Al-Mashannah (0, 0) visible right on spawn!
    if (node.id === 'mashannah') {
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.9, 24), waterMat);
      basin.position.set(0, 0.72, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.5, 3.2), stoneLightMat);
      base.position.set(0, 3.6, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.55, 8.2, 8), stoneLightMat);
      shaft.position.set(0, 9.8, 0);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.2, 8), stoneGoldMat);
      crown.position.set(0, 15.2, 0);
      base.castShadow = !isSoftwareGl;
      shaft.castShadow = !isSoftwareGl;
      group.add(basin, base, shaft, crown);
    } else if (node.id === 'baadan_summit') {
      // Viewing pavilion at Jabal Ba'dan summit
      const pavilion = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.5, 12), stoneLightMat);
      pavilion.position.set(node.x, node.y + 0.5, node.z);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), stoneGoldMat);
      dome.position.set(node.x, node.y + 5.2, node.z);
      group.add(pavilion, dome);
    }
  }

  // 4. Shared PBR Building Materials (Yemeni Sandstone + White Qamariya & Commercial)
  const yemeniWallMat = new THREE.MeshStandardMaterial({
    map: textures.yemeniFacade,
    roughness: 0.82,
    metalness: 0.04,
  });
  const commercialWallMat = new THREE.MeshStandardMaterial({
    map: textures.commercialFacade,
    roughness: 0.78,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xa69882, roughness: 0.92 });
  const mosqueDomeMat = new THREE.MeshStandardMaterial({ color: 0x2a6c46, roughness: 0.42, metalness: 0.25 });
  const trimWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e7, roughness: 0.65 });
  mats.push(yemeniWallMat, commercialWallMat, roofMat, mosqueDomeMat, trimWhiteMat);

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  geos.push(unitBox);

  for (const b of buildings) {
    const cg = getChunkGroup(b.x, b.z);
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, b.y, b.z);
    bGroup.rotation.y = b.rotationY;

    if (b.style === 'mosque') {
      // Iconic Great Mosque of Old Ibb with green dome & towering minaret
      const mainHall = new THREE.Mesh(unitBox, trimWhiteMat);
      mainHall.scale.set(b.width, b.height, b.depth);
      mainHall.position.y = b.height * 0.5;
      mainHall.castShadow = !isSoftwareGl;
      mainHall.receiveShadow = true;

      const dome = new THREE.Mesh(new THREE.SphereGeometry(6.8, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mosqueDomeMat);
      dome.position.set(0, b.height, 0);

      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 29, 12), trimWhiteMat);
      minaret.position.set(b.width * 0.42, 14.5, -b.depth * 0.35);
      minaret.castShadow = !isSoftwareGl;

      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.65, 5.2, 12), stoneGoldMat);
      spire.position.set(b.width * 0.42, 31.4, -b.depth * 0.35);

      bGroup.add(mainHall, dome, minaret, spire);
    } else if (b.style === 'stadium') {
      // Al-Thawra Stadium bowl with lush green pitch
      const bowl = new THREE.Mesh(unitBox, stoneLightMat);
      bowl.scale.set(b.width, b.height * 0.72, b.depth);
      bowl.position.y = b.height * 0.36;
      const pitch = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.76, 0.35, b.depth * 0.72), lawnMat);
      pitch.position.y = b.height * 0.72 + 0.1;
      bGroup.add(bowl, pitch);
      // 4 floodlight towers
      const poleGeo = new THREE.CylinderGeometry(0.35, 0.5, 20, 8);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pole = new THREE.Mesh(poleGeo, trimWhiteMat);
          pole.position.set(sx * b.width * 0.48, 10, sz * b.depth * 0.48);
          bGroup.add(pole);
        }
      }
    } else if (b.style === 'university') {
      const mainWing = new THREE.Mesh(unitBox, commercialWallMat);
      mainWing.scale.set(b.width, b.height, b.depth * 0.65);
      mainWing.position.y = b.height * 0.5;
      const roofBand = new THREE.Mesh(unitBox, mosqueDomeMat);
      roofBand.scale.set(b.width + 0.8, 1.4, b.depth * 0.68);
      roofBand.position.y = b.height + 0.6;
      bGroup.add(mainWing, roofBand);
    } else if (b.style === 'market_stall') {
      const base = new THREE.Mesh(unitBox, commercialWallMat);
      base.scale.set(b.width, b.height, b.depth);
      base.position.y = b.height * 0.5;
      const awning = new THREE.Mesh(unitBox, new THREE.MeshStandardMaterial({ color: 0xa54d30, roughness: 0.85 }));
      awning.scale.set(b.width + 2.4, 0.5, b.depth + 3.0);
      awning.position.y = 3.6;
      bGroup.add(base, awning);
    } else {
      const wallMat = b.style === 'yemeni_tower' ? yemeniWallMat : commercialWallMat;
      const body = new THREE.Mesh(unitBox, wallMat);
      body.scale.set(b.width, b.height, b.depth);
      body.position.y = b.height * 0.5;
      body.castShadow = !isSoftwareGl && b.height > 8;
      body.receiveShadow = true;

      // White Yemeni parapet crown & rooftop water tank silhouette
      const parapet = new THREE.Mesh(unitBox, trimWhiteMat);
      parapet.scale.set(b.width + 0.45, 0.65, b.depth + 0.45);
      parapet.position.y = b.height + 0.28;

      const roof = new THREE.Mesh(unitBox, roofMat);
      roof.scale.set(b.width * 0.9, 0.35, b.depth * 0.9);
      roof.position.y = b.height + 0.1;

      bGroup.add(body, roof, parapet);
      if (b.style === 'yemeni_tower') {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 10), stoneLightMat);
        tank.position.set(b.width * 0.22, b.height + 1.0, b.depth * 0.15);
        bGroup.add(tank);
      }
    }

    cg.add(bGroup);
  }

  // 5. Fuel Stations along Al-Odain and Taiz Streets
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xc2352c, roughness: 0.45 });
  const fuelWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf0ece3, roughness: 0.6 });
  mats.push(canopyMat, fuelWhiteMat);
  for (const lm of LANDMARKS) {
    if (lm.type !== 'fuel') continue;
    const fg = new THREE.Group();
    fg.position.set(lm.x, lm.y, lm.z);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 8), canopyMat);
    canopy.position.y = 5.2;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.4, 8.3), fuelWhiteMat);
    trim.position.y = 5.7;
    fg.add(canopy, trim);
    for (const px of [-5, 5]) {
      for (const pz of [-2.4, 2.4]) {
        const colM = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 8), fuelWhiteMat);
        colM.position.set(px, 2.6, pz);
        fg.add(colM);
      }
    }
    const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 0.7), fuelWhiteMat);
    pump.position.set(0, 0.9, 0);
    fg.add(pump);
    group.add(fg);
  }

  // 6. Streetlamps & Cycling Traffic Lights along main avenues
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4045, metalness: 0.6, roughness: 0.4 });
  const streetLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffc668,
    emissiveIntensity: 0.12,
    roughness: 0.25,
  });
  mats.push(poleMat, streetLampMat);

  const lampGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.6, 6);
  const bulbGeo = new THREE.BoxGeometry(0.95, 0.22, 0.42);
  geos.push(lampGeo, bulbGeo);

  for (const seg of ROAD_SEGMENTS) {
    if (seg.type === 'mountain') continue;
    for (let i = 0; i < seg.points.length - 1; i += Math.max(1, Math.floor(seg.points.length / 8))) {
      const a = seg.points[i];
      const b = seg.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const rx = -(b.z - a.z) / len;
      const rz = (b.x - a.x) / len;
      const side = (i % 2 === 0 ? 1 : -1) * (seg.width * 0.56);
      const pole = new THREE.Mesh(lampGeo, poleMat);
      pole.position.set(a.x + rx * side, a.y + 3.8, a.z + rz * side);
      const bulb = new THREE.Mesh(bulbGeo, streetLampMat);
      bulb.position.set(a.x + rx * (side * 0.88), a.y + 7.6, a.z + rz * (side * 0.88));
      group.add(pole, bulb);
    }
  }

  // Traffic Light Gantries positioned cleanly on outer road shoulders
  const signalCoords: Array<[number, number, number]> = [
    [-22, 10.5, -Math.PI / 2],
    [-21, 118, 0],
    [108, -7.5, -Math.PI / 2],
  ];
  signalCoords.forEach(([sx, sz, rot], idx) => {
    const sy = groundHeightAt(sx, sz);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = rot;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.8, 8), poleMat);
    post.position.set(0, 2.9, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.65, 0.45), poleMat);
    box.position.set(0, 5.2, 0);
    const redMat = new THREE.MeshBasicMaterial({ color: 0x330000 });
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0x332800 });
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x1ee66c });
    const lg = new THREE.SphereGeometry(0.16, 8, 8);
    const rM = new THREE.Mesh(lg, redMat);
    rM.position.set(0, 5.65, 0.24);
    const yM = new THREE.Mesh(lg, yellowMat);
    yM.position.set(0, 5.2, 0.24);
    const gM = new THREE.Mesh(lg, greenMat);
    gM.position.set(0, 4.75, 0.24);
    sg.add(post, box, rM, yM, gM);
    group.add(sg);
    trafficSignals.push({ red: redMat, yellow: yellowMat, green: greenMat, phaseOffset: idx * 4.2 });
    mats.push(redMat, yellowMat, greenMat);
  });

  // 7. Instanced Lush Trees & Highland Cypress across Ibb slopes (zero per-tree draw call bloat)
  const treeCount = 360;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 3.0, 6);
  const crownGeoA = new THREE.ConeGeometry(2.5, 4.6, 7);
  const crownGeoB = new THREE.ConeGeometry(1.75, 4.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453020, roughness: 0.96 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  geos.push(trunkGeo, crownGeoA, crownGeoB);
  mats.push(trunkMat, crownMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownsA = new THREE.InstancedMesh(crownGeoA, crownMat, treeCount);
  const crownsB = new THREE.InstancedMesh(crownGeoB, crownMat, treeCount);
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  let placed = 0;
  let seed = 99123;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let attempts = 0; attempts < 2000 && placed < treeCount; attempts++) {
    const angle = rnd() * Math.PI * 2;
    const rad = 28 + rnd() * 520;
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    const q = queryClosestRoad(tx, tz);
    if (q.distance < 8.5) continue;
    let blocked = false;
    for (let i = 0; i < buildings.length; i += 2) {
      const b = buildings[i];
      if (Math.abs(tx - b.x) < b.width * 0.7 + 3 && Math.abs(tz - b.z) < b.depth * 0.7 + 3) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const ty = groundHeightAt(tx, tz);
    const scale = 0.85 + rnd() * 0.7;
    dummy.position.set(tx, ty + 1.4 * scale, tz);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.y = rnd() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx, ty + 3.9 * scale, tz);
    dummy.updateMatrix();
    crownsA.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx, ty + 6.3 * scale, tz);
    dummy.updateMatrix();
    crownsB.setMatrixAt(placed, dummy.matrix);

    // Rich deep Yemeni highland emerald & olive foliage
    const gShade = 0.24 + rnd() * 0.16;
    cColor.setRGB(0.08 + rnd() * 0.06, gShade, 0.08 + rnd() * 0.05);
    crownsA.setColorAt(placed, cColor);
    cColor.multiplyScalar(1.12);
    crownsB.setColorAt(placed, cColor);
    placed++;
  }
  trunks.count = placed;
  crownsA.count = placed;
  crownsB.count = placed;
  trunks.computeBoundingSphere();
  crownsA.computeBoundingSphere();
  crownsB.computeBoundingSphere();
  group.add(trunks, crownsA, crownsB);

  return {
    group,
    chunkGroups,
    streetLampMat,
    trafficSignals,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
