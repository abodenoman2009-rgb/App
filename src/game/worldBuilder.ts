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
import { isInsideTaizPhase01Pilot } from './gis/taizStreetData';
import { isInsideRingSeg01Pilot } from './gis/ringRoadData';
import { buildTaizStreetPhase01 } from './taizStreetBuilder';
import { buildRingRoadSeg01 } from './ringRoadBuilder';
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
  asphaltMat: THREE.MeshStandardMaterial;
  trafficSignals: TrafficSignalMesh[];
  dispose: () => void;
}

function makeSeededRng(initialSeed: number): () => number {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildRoadLayers(
  seg: RoadSegment,
  asphaltMat: THREE.MeshStandardMaterial,
  markingsMat: THREE.MeshStandardMaterial,
  sidewalkMat: THREE.MeshStandardMaterial
): { asphalt: THREE.Mesh; markings: THREE.Mesh; curbs: THREE.Mesh[] } {
  const pts = seg.points;
  const hw = seg.width * 0.5;
  const positions: number[] = [];
  const uvsAsphalt: number[] = [];
  const markPositions: number[] = [];
  const uvsMark: number[] = [];
  const indices: number[] = [];
  let accumLen = 0;

  const yBase = 0.14 + (seg.type === 'ring' ? 0.02 : seg.type === 'mountain' ? 0.04 : 0);

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) accumLen += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const rx = -tz;
    const rz = tx;

    positions.push(p.x - rx * hw, p.y + yBase, p.z - rz * hw);
    positions.push(p.x + rx * hw, p.y + yBase, p.z + rz * hw);
    uvsAsphalt.push(0, accumLen / 8, seg.width / 8, accumLen / 8);

    // Markings ribbon +0.03 above asphalt so basalt texture reads cleanly underneath
    markPositions.push(p.x - rx * hw, p.y + yBase + 0.03, p.z - rz * hw);
    markPositions.push(p.x + rx * hw, p.y + yBase + 0.03, p.z + rz * hw);
    uvsMark.push(0, accumLen / 18, 1, accumLen / 18);

    if (i < pts.length - 1) {
      const base = i * 2;
      // Counter-clockwise winding viewed from +Y so normals point UP
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const asphaltGeo = new THREE.BufferGeometry();
  asphaltGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  asphaltGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvsAsphalt, 2));
  asphaltGeo.setIndex(indices);
  asphaltGeo.computeVertexNormals();
  const asphalt = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphalt.receiveShadow = true;

  const markGeo = new THREE.BufferGeometry();
  markGeo.setAttribute('position', new THREE.Float32BufferAttribute(markPositions, 3));
  markGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvsMark, 2));
  markGeo.setIndex(indices);
  markGeo.computeVertexNormals();
  const markings = new THREE.Mesh(markGeo, markingsMat);
  markings.receiveShadow = true;

  // Raised stone sidewalks & curbs flanking urban avenues & old city streets
  const curbs: THREE.Mesh[] = [];
  if (seg.type === 'avenue' || seg.type === 'old_city') {
    const curbW = seg.type === 'avenue' ? 2.4 : 1.5;
    const curbH = 0.28;
    for (const side of [-1, 1]) {
      const cPos: number[] = [];
      const cUv: number[] = [];
      const cIdx: number[] = [];
      let lenAcc = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        if (i > 0) lenAcc += Math.hypot(p.x - prev.x, p.z - prev.z);
        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const l = Math.hypot(tx, tz) || 1;
        tx /= l;
        tz /= l;
        const rx = -tz * side;
        const rz = tx * side;
        const inner = hw + 0.05;
        const outer = hw + curbW;
        // 4 vertices per cross-section: street lip bottom -> lip top -> outer sidewalk top -> outer skirt
        cPos.push(p.x + rx * inner, p.y + yBase - 0.05, p.z + rz * inner);
        cPos.push(p.x + rx * inner, p.y + yBase + curbH, p.z + rz * inner);
        cPos.push(p.x + rx * outer, p.y + yBase + curbH, p.z + rz * outer);
        cPos.push(p.x + rx * outer, p.y + yBase - 0.15, p.z + rz * outer);
        const v = lenAcc / 3.5;
        cUv.push(0, v, 0.15, v, 0.85, v, 1, v);
        if (i < pts.length - 1) {
          const b = i * 4;
          for (let q = 0; q < 3; q++) {
            cIdx.push(b + q, b + q + 1, b + 4 + q);
            cIdx.push(b + q + 1, b + 4 + q + 1, b + 4 + q);
          }
        }
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
      cGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
      cGeo.setIndex(cIdx);
      cGeo.computeVertexNormals();
      const cMesh = new THREE.Mesh(cGeo, sidewalkMat);
      cMesh.receiveShadow = true;
      curbs.push(cMesh);
    }
  }

  return { asphalt, markings, curbs };
}

function makeOrganicFoliageGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 12, 9);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump =
      0.92 +
      0.09 * Math.sin(x * 3.5 + y * 2.3) +
      0.07 * Math.cos(z * 3.9 - x * 2.0);
    pos.setXYZ(i, x * bump * 1.12, y * bump * 0.72, z * bump * 1.12);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeFootballPitchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f7a3e' : '#286a35';
    ctx.fillRect((i * 512) / 12, 0, 512 / 12 + 1, 256);
  }
  ctx.strokeStyle = 'rgba(245,248,242,0.88)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 220);
  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(256, 18);
  ctx.lineTo(256, 238);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 34, 0, Math.PI * 2);
  ctx.stroke();
  // Penalty boxes
  ctx.strokeRect(18, 66, 68, 124);
  ctx.strokeRect(426, 66, 68, 124);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.0, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.8 + 0.25 * Math.sin(x * 2.9 + z * 3.3) * Math.cos(y * 2.5);
    pos.setXYZ(i, x * n * 1.25, y * n * 0.65, z * n * 1.1);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeSignboardTexture(bgHex: string, accentHex: string, bars: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  // Stylized geometric calligraphy-like fascia motif (clean & sharp without broken fonts)
  ctx.fillStyle = accentHex;
  ctx.fillRect(16, 16, 36, 32);
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(34, 32, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4efe2';
  let cx = 68;
  for (let i = 0; i < bars; i++) {
    const bw = 22 + ((i * 17) % 28);
    ctx.fillRect(cx, 22, bw, 8);
    ctx.fillRect(cx + 4, 36, Math.max(10, bw - 8), 6);
    cx += bw + 10;
    if (cx > 235) break;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  const extraTex: THREE.Texture[] = [];
  const trafficSignals: TrafficSignalMesh[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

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

  // 1. Lush Photorealistic Highland Terrain of Ibb ("اللواء الأخضر")
  const segs = 136;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(TERRAIN_EXTENT, TERRAIN_EXTENT, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const h = groundHeightAt(vx, vz);
    posAttr.setY(i, h);

    // Subtle bright-neutral modulation so photorealistic highlandGroundMap stays crisp & rich
    const road = queryClosestRoad(vx, vz);
    const nNoise = Math.sin(vx * 0.027) * Math.cos(vz * 0.031) * 0.06;
    if (road.distance < 3.0) {
      col.setRGB(0.54, 0.52, 0.48); // darker compacted roadbed beneath asphalt
    } else if (road.distance < 7.2) {
      col.setRGB(0.92 + nNoise, 0.84 + nNoise, 0.7); // warm Yemeni soil shoulder
    } else if (h < 12) {
      col.setRGB(0.86 + nNoise, 0.96 + nNoise, 0.8); // lush valley grass
    } else if (h < 45) {
      // Terraced Jabal Ba'dan agricultural contour shading
      const terrace = Math.floor(h * 0.45) % 2 === 0 ? 0.08 : -0.09;
      col.setRGB(0.82 + terrace + nNoise, 0.94 + terrace + nNoise, 0.74 + terrace * 0.5);
    } else if (h < 88) {
      col.setRGB(0.76 + nNoise, 0.86 + nNoise, 0.72); // highland olive/meadow
    } else {
      col.setRGB(0.98 + nNoise, 0.86 + nNoise, 0.68); // exposed sandstone ridge caps
    }
    colors[i * 3] = Math.min(1.05, Math.max(0.2, col.r));
    colors[i * 3 + 1] = Math.min(1.05, Math.max(0.2, col.g));
    colors[i * 3 + 2] = Math.min(1.05, Math.max(0.2, col.b));
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.highlandGroundMap,
      vertexColors: true,
      bumpMap: textures.terrainBump,
      bumpScale: 0.42,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Scattered basalt & sandstone boulders along slopes/terraces
  const rockGeo = trackGeo(makeRockGeometry());
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.yemeniStoneMap,
      bumpMap: textures.yemeniStoneBump,
      bumpScale: 0.25,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const rockCount = 140;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const rRng = makeSeededRng(42071);
  const rDummy = new THREE.Object3D();
  const rCol = new THREE.Color();
  let rPlaced = 0;
  for (let i = 0; i < 650 && rPlaced < rockCount; i++) {
    const ang = rRng() * Math.PI * 2;
    const rad = 42 + rRng() * 480;
    const rx = Math.cos(ang) * rad;
    const rz = Math.sin(ang) * rad;
    if (queryClosestRoad(rx, rz).distance < 10) continue;
    const ry = groundHeightAt(rx, rz);
    if (ry < 5 && rad < 150) continue;
    const s = 1.2 + rRng() * 3.4;
    rDummy.position.set(rx, ry + s * 0.16, rz);
    rDummy.rotation.set(rRng() * 0.4, rRng() * Math.PI * 2, rRng() * 0.4);
    rDummy.scale.set(s * (0.9 + rRng() * 0.5), s * (0.55 + rRng() * 0.45), s * (0.9 + rRng() * 0.5));
    rDummy.updateMatrix();
    rocks.setMatrixAt(rPlaced, rDummy.matrix);
    const shade = 0.65 + rRng() * 0.35;
    rCol.setRGB(shade, shade * 0.94, shade * 0.86);
    rocks.setColorAt(rPlaced, rCol);
    rPlaced++;
  }
  rocks.count = rPlaced;
  rocks.computeBoundingSphere();
  group.add(rocks);

  // 2. Layered Photorealistic Ibb Road Corridors + Curbs + Guardrails + Storm Drains
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.12,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const markingsMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadMarkingsMap,
      transparent: true,
      depthWrite: false,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.taizPaverMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const railMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xaab0b6, metalness: 0.62, roughness: 0.38 }));
  const drainMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x222629, metalness: 0.75, roughness: 0.52 }));
  const postGeo = trackGeo(new THREE.BoxGeometry(0.24, 1.05, 0.24));
  const beamGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.28, 1.0));
  const drainGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.06, 0.9));

  const drainPositions: Array<[number, number, number, number]> = [];

  for (const seg of ROAD_SEGMENTS) {
    const { asphalt, markings, curbs } = buildRoadLayers(seg, asphaltMat, markingsMat, sidewalkMat);
    geos.push(asphalt.geometry, markings.geometry);
    group.add(asphalt, markings);
    for (const c of curbs) {
      geos.push(c.geometry);
      group.add(c);
    }

    if (seg.type === 'avenue') {
      for (let i = 1; i < seg.points.length - 1; i += 3) {
        const a = seg.points[i];
        const b = seg.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        const rx = -dz / l;
        const rz = dx / l;
        const rot = Math.atan2(dx, dz);
        const side = i % 2 === 0 ? 1 : -1;
        drainPositions.push([
          a.x + rx * side * (seg.width * 0.48),
          a.y + 0.17,
          a.z + rz * side * (seg.width * 0.48),
          rot,
        ]);
      }
    }

    // Continuous highway guardrails along Jabal Ba'dan hairpins
    if (seg.hasGuardrail) {
      for (let i = 0; i < seg.points.length - 1; i++) {
        const a = seg.points[i];
        const b = seg.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const rx = -dz / len;
        const rz = dx / len;
        const hw = seg.width * 0.52;
        if (i % 2 === 0) {
          const post = new THREE.Mesh(postGeo, railMat);
          post.position.set(a.x + rx * hw, a.y + 0.58, a.z + rz * hw);
          group.add(post);
        }
        const beam = new THREE.Mesh(beamGeo, railMat);
        beam.scale.set(1, 1, len * 1.02);
        beam.position.set((a.x + b.x) * 0.5 + rx * hw, (a.y + b.y) * 0.5 + 0.85, (a.z + b.z) * 0.5 + rz * hw);
        beam.rotation.y = Math.atan2(dx, dz);
        group.add(beam);
      }
    }
  }

  if (drainPositions.length > 0) {
    const drains = new THREE.InstancedMesh(drainGeo, drainMat, drainPositions.length);
    drainPositions.forEach(([x, y, z, rot], idx) => {
      rDummy.position.set(x, y, z);
      rDummy.rotation.set(0, rot, 0);
      rDummy.scale.set(1, 1, 1);
      rDummy.updateMatrix();
      drains.setMatrixAt(idx, rDummy.matrix);
    });
    group.add(drains);
  }

  // 3. Roundabout Pads, Bollards & Sculpted Al-Mashannah Monument Tower at (0, 0)
  const basaltMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.9, metalness: 0.04 })
  );
  const stoneLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4eee0,
      map: textures.yemeniStoneMap,
      bumpMap: textures.yemeniStoneBump,
      bumpScale: 0.14,
      roughness: 0.78,
    })
  );
  const gypsumWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.65 }));
  const stoneGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.78, roughness: 0.25 })
  );
  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8db278,
      map: textures.highlandGroundMap,
      roughness: 0.92,
    })
  );
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d7f9c,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const darkArchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f1c19, roughness: 0.95 }));
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 0.78, 8));

  for (const node of ROAD_NODES) {
    if (!node.isRoundabout || !node.radius) continue;
    const padGeo = trackGeo(new THREE.CylinderGeometry(node.radius, node.radius, 0.22, 36));
    const pad = new THREE.Mesh(padGeo, asphaltMat);
    pad.position.set(node.x, node.y + 0.05, node.z);
    pad.receiveShadow = true;
    group.add(pad);

    // Outer curb ring around inner island
    const curbGeo = trackGeo(new THREE.TorusGeometry(node.radius * 0.45, 0.28, 10, 32));
    curbGeo.rotateX(Math.PI / 2);
    const curb = new THREE.Mesh(curbGeo, gypsumWhiteMat);
    curb.position.set(node.x, node.y + 0.34, node.z);
    group.add(curb);

    const islandGeo = trackGeo(new THREE.CylinderGeometry(node.radius * 0.42, node.radius * 0.46, 0.65, 28));
    const island = new THREE.Mesh(islandGeo, lawnMat);
    island.position.set(node.x, node.y + 0.32, node.z);
    island.receiveShadow = true;
    group.add(island);

    // Decorative basalt bollards ringing roundabout islands
    const bCount = node.id === 'mashannah' ? 16 : 10;
    for (let i = 0; i < bCount; i++) {
      const a = (i / bCount) * Math.PI * 2;
      const br = node.radius * 0.49;
      const bol = new THREE.Mesh(bollardGeo, i % 2 === 0 ? gypsumWhiteMat : basaltMat);
      bol.position.set(node.x + Math.cos(a) * br, node.y + 0.46, node.z + Math.sin(a) * br);
      group.add(bol);
    }

    if (node.id === 'mashannah') {
      const mon = new THREE.Group();
      mon.position.set(0, 0.4, 0);
      // Stepped octagonal basalt plinth + tiered water fountain basin
      const step1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.2, 6.6, 0.55, 8)), basaltMat);
      step1.position.y = 0.25;
      const basinWall = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.1, 5.4, 0.85, 24)), gypsumWhiteMat);
      basinWall.position.y = 0.72;
      const waterDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.65, 4.65, 0.22, 24)), waterMat);
      waterDisc.position.y = 1.05;
      const innerRipple = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.6, 0.08, 6, 28)), gypsumWhiteMat);
      innerRipple.rotation.x = Math.PI / 2;
      innerRipple.position.y = 1.19;

      // Arched Yemeni sandstone base
      const lowerBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 5.4, 3.4)), stoneLightMat);
      lowerBase.position.y = 3.7;
      lowerBase.castShadow = !isSoftwareGl;
      lowerBase.receiveShadow = true;

      for (let side = 0; side < 4; side++) {
        const ang = side * (Math.PI / 2);
        const archRec = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.45, 2.8, 0.22)), darkArchMat);
        archRec.position.set(Math.sin(ang) * 1.66, 2.9, Math.cos(ang) * 1.66);
        archRec.rotation.y = ang;
        const archTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 0.24, 0.28)), gypsumWhiteMat);
        archTrim.position.set(Math.sin(ang) * 1.68, 4.42, Math.cos(ang) * 1.68);
        archTrim.rotation.y = ang;
        mon.add(archRec, archTrim);
      }

      // White gypsum cornice collar + sculpted octagonal shaft with bands
      const collar1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.85, 0.42, 3.85)), gypsumWhiteMat);
      collar1.position.y = 6.55;
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.05, 1.58, 8.8, 8)), stoneLightMat);
      shaft.position.y = 11.1;
      shaft.castShadow = !isSoftwareGl;
      for (const bandY of [8.6, 11.2, 13.8, 15.5]) {
        const bandR = 1.58 - ((bandY - 6.7) / 8.8) * 0.52 + 0.1;
        const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(bandR, bandR, 0.34, 8)), gypsumWhiteMat);
        band.position.y = bandY;
        mon.add(band);
      }

      // Golden ribbed crown dome + crescent spire
      const crownDome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(1.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        stoneGoldMat
      );
      crownDome.position.y = 15.7;
      const finial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.14, 1.9, 8)), stoneGoldMat);
      finial.position.y = 17.6;
      const orb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 10)), stoneGoldMat);
      orb.position.y = 17.1;

      mon.add(step1, basinWall, waterDisc, innerRipple, lowerBase, collar1, shaft, crownDome, finial, orb);
      group.add(mon);
    } else if (node.id === 'baadan_summit') {
      const pav = new THREE.Group();
      pav.position.set(node.x, node.y + 0.4, node.z);
      const deck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.5, 0.55, 12)), stoneLightMat);
      deck.position.y = 0.28;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const colM = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 4.4, 8)), gypsumWhiteMat);
        colM.position.set(Math.cos(a) * 3.1, 2.5, Math.sin(a) * 3.1);
        pav.add(colM);
      }
      const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.5, 3.6, 0.45, 12)), gypsumWhiteMat);
      drum.position.y = 4.85;
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(2.9, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
        stoneGoldMat
      );
      dome.position.y = 5.05;
      pav.add(deck, drum, dome);
      group.add(pav);
    }
  }

  // 4. Shared Multi-Part PBR Yemeni Architectural Materials (NO plain untextured cubes!)
  const stonePalette = [0xffffff, 0xf2e4cf, 0xe8d5bb, 0xd8c3aa, 0xead8c8, 0xe4dfd4];
  const stoneWallMats = stonePalette.map((tint) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: tint,
        map: textures.yemeniStoneMap,
        bumpMap: textures.yemeniStoneBump,
        bumpScale: 0.22,
        roughness: 0.86,
        metalness: 0.02,
      })
    )
  );
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.82 }));
  const windowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a2832,
      roughness: 0.12,
      metalness: 0.55,
      clearcoat: 0.9,
    })
  );
  const qamariyaMats = [0xd48e2a, 0x2b8d63, 0x2d68a8, 0xa83b3b].map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      })
    )
  );
  const awningMats = [0x9e4328, 0x265c42, 0x274264, 0x8a6d32, 0x6f2d34].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82 }))
  );
  const signboardMats = [
    ['#1d4f38', '#e5b84c', 4],
    ['#213b5c', '#f2e8cf', 3],
    ['#6f2924', '#f2c14e', 4],
    ['#3b3024', '#e5c16a', 3],
  ].map(([bg, acc, bars]) => {
    const tex = makeSignboardTexture(bg as string, acc as string, bars as number);
    extraTex.push(tex);
    return trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  });
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b8c76, roughness: 0.94 }));
  const mosqueDomeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f633e, roughness: 0.36, metalness: 0.28 })
  );
  const tankBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x235c8f, roughness: 0.48 }));
  const tankWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.55 }));
  const acBoxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2c5c8, roughness: 0.65, metalness: 0.3 }));

  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const winPaneGeo = trackGeo(new THREE.BoxGeometry(0.92, 1.25, 0.14));
  const winFrameGeo = trackGeo(new THREE.BoxGeometry(1.12, 1.42, 0.22));
  const qamariyaGeo = trackGeo(new THREE.CircleGeometry(0.52, 10, 0, Math.PI));
  const tankGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.35, 10));
  const acGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.55, 0.42));
  const dishGeo = trackGeo(new THREE.ConeGeometry(0.55, 0.22, 10, 1, true));
  const bRng = makeSeededRng(7331);

  const addWindowRow = (
    parent: THREE.Group,
    width: number,
    depth: number,
    floorY: number,
    qMat: THREE.Material,
    isHeroFront: boolean
  ) => {
    const winCountX = Math.max(2, Math.min(4, Math.floor(width / 3.4)));
    for (const faceZ of [1, -1]) {
      for (let wi = 0; wi < winCountX; wi++) {
        const wx = ((wi + 0.5) / winCountX - 0.5) * (width - 2.0);
        const frame = new THREE.Mesh(winFrameGeo, gypsumWhiteMat);
        frame.position.set(wx, floorY, faceZ * (depth * 0.5 + 0.02));
        const glass = new THREE.Mesh(winPaneGeo, windowGlassMat);
        glass.position.set(wx, floorY, faceZ * (depth * 0.5 + 0.08));
        parent.add(frame, glass);

        if (isHeroFront || faceZ === 1) {
          const qam = new THREE.Mesh(qamariyaGeo, qMat);
          qam.position.set(wx, floorY + 0.78, faceZ * (depth * 0.5 + 0.15));
          if (faceZ === -1) qam.rotation.y = Math.PI;
          parent.add(qam);
        }
      }
    }
    const winCountZ = Math.max(1, Math.min(3, Math.floor(depth / 3.8)));
    for (const faceX of [1, -1]) {
      for (let wi = 0; wi < winCountZ; wi++) {
        const wz = ((wi + 0.5) / winCountZ - 0.5) * (depth - 2.2);
        const frame = new THREE.Mesh(winFrameGeo, gypsumWhiteMat);
        frame.rotation.y = Math.PI / 2;
        frame.position.set(faceX * (width * 0.5 + 0.02), floorY, wz);
        const glass = new THREE.Mesh(winPaneGeo, windowGlassMat);
        glass.rotation.y = Math.PI / 2;
        glass.position.set(faceX * (width * 0.5 + 0.08), floorY, wz);
        parent.add(frame, glass);
        if (isHeroFront) {
          const qam = new THREE.Mesh(qamariyaGeo, qMat);
          qam.rotation.y = faceX === 1 ? Math.PI / 2 : -Math.PI / 2;
          qam.position.set(faceX * (width * 0.5 + 0.15), floorY + 0.78, wz);
          parent.add(qam);
        }
      }
    }
  };

  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi];
    // Phase 01 Taiz Street & Ring Road Segment 01 buildings are built as bespoke multi-LOD assets
    if (b.id.startsWith('taiz_p01_') || b.id.startsWith('ring_s01_')) continue;
    const cg = getChunkGroup(b.x, b.z);
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, b.y, b.z);
    bGroup.rotation.y = b.rotationY;

    const wallMat = stoneWallMats[bi % stoneWallMats.length];
    const qMat = qamariyaMats[bi % qamariyaMats.length];
    const awningMat = awningMats[bi % awningMats.length];
    const signMat = signboardMats[bi % signboardMats.length];
    const isNearCenter = Math.hypot(b.x, b.z) < 260;

    if (b.style === 'mosque') {
      // Iconic Great Mosque of Old Ibb with courtyard, ribbed emerald dome & multi-tier Yemeni minaret
      const plinth = new THREE.Mesh(unitBox, basaltMat);
      plinth.scale.set(b.width + 4.5, 1.2, b.depth + 4.5);
      plinth.position.y = 0.6;
      const mainHall = new THREE.Mesh(unitBox, gypsumWhiteMat);
      mainHall.scale.set(b.width, b.height, b.depth);
      mainHall.position.y = b.height * 0.5 + 1.0;
      mainHall.castShadow = !isSoftwareGl;
      mainHall.receiveShadow = true;

      // Gypsum cornice band & crenellations
      const cornice = new THREE.Mesh(unitBox, stoneGoldMat);
      cornice.scale.set(b.width + 0.6, 0.45, b.depth + 0.6);
      cornice.position.y = b.height + 1.05;

      // Arched entrance portico
      const portico = new THREE.Mesh(unitBox, stoneWallMats[0]);
      portico.scale.set(7.5, 6.2, 2.8);
      portico.position.set(0, 4.1, b.depth * 0.5 + 1.1);
      const portArch = new THREE.Mesh(unitBox, darkArchMat);
      portArch.scale.set(3.2, 4.4, 3.0);
      portArch.position.set(0, 3.2, b.depth * 0.5 + 1.12);

      // Octagonal drum + ribbed green dome + golden crescent finial
      const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.8, 7.1, 2.6, 8)), gypsumWhiteMat);
      drum.position.set(0, b.height + 2.2, 0);
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(6.9, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        mosqueDomeMat
      );
      dome.position.set(0, b.height + 3.2, 0);
      const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.22, 3.2, 8)), stoneGoldMat);
      spire.position.set(0, b.height + 10.6, 0);

      // Multi-tier Yemeni minaret
      const mx = b.width * 0.42;
      const mz = -b.depth * 0.34;
      const mBase = new THREE.Mesh(unitBox, basaltMat);
      mBase.scale.set(4.4, 10, 4.4);
      mBase.position.set(mx, 5.5, mz);
      const mMid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 2.15, 13, 8)), stoneWallMats[1]);
      mMid.position.set(mx, 17, mz);
      const mBalcony = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.5, 2.1, 0.75, 8)), gypsumWhiteMat);
      mBalcony.position.set(mx, 23.6, mz);
      const mTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 1.65, 5.2, 12)), gypsumWhiteMat);
      mTop.position.set(mx, 26.6, mz);
      const mDome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(1.55, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        mosqueDomeMat
      );
      mDome.position.set(mx, 29.2, mz);
      const mSpire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 2.6, 6)), stoneGoldMat);
      mSpire.position.set(mx, 31.5, mz);
      mMid.castShadow = !isSoftwareGl;

      bGroup.add(plinth, mainHall, cornice, portico, portArch, drum, dome, spire, mBase, mMid, mBalcony, mTop, mDome, mSpire);
    } else if (b.style === 'stadium') {
      // Ibb Stadium (ملعب 22 مايو / الثورة): Hollow recessed bowl with terraced seating, striped football pitch & floodlight masts
      const pitchTex = makeFootballPitchTexture();
      extraTex.push(pitchTex);
      const pitchMat = trackMat(new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.9 }));
      const seatBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26547c, roughness: 0.75 }));
      const seatCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.8 }));

      // Raised concrete foundation + crisp striped pitch cleanly above local hillside slope
      const pitchY = 1.65;
      const baseSlab = new THREE.Mesh(unitBox, basaltMat);
      baseSlab.scale.set(b.width + 0.6, pitchY, b.depth + 0.6);
      baseSlab.position.y = pitchY * 0.5;
      const pitch = new THREE.Mesh(unitBox, pitchMat);
      pitch.scale.set(b.width * 0.78, 0.25, b.depth * 0.72);
      pitch.position.y = pitchY + 0.14;
      pitch.receiveShadow = true;

      // 4 perimeter spectator stand walls enclosing the recessed field (NO flat solid white roof!)
      const wallH = b.height * 0.78;
      const wallT = b.depth * 0.14;
      const standN = new THREE.Mesh(unitBox, stoneWallMats[0]);
      standN.scale.set(b.width, wallH, wallT);
      standN.position.set(0, pitchY + wallH * 0.5, -(b.depth * 0.5 - wallT * 0.5));
      const standS = standN.clone();
      standS.position.z = b.depth * 0.5 - wallT * 0.5;
      const standW = new THREE.Mesh(unitBox, stoneWallMats[0]);
      standW.scale.set(wallT, wallH, b.depth - wallT * 1.6);
      standW.position.set(-(b.width * 0.5 - wallT * 0.5), pitchY + wallH * 0.5, 0);
      const standE = standW.clone();
      standE.position.x = b.width * 0.5 - wallT * 0.5;

      // Inner stepped seating tiers
      const tierN = new THREE.Mesh(unitBox, seatBlueMat);
      tierN.scale.set(b.width * 0.84, wallH * 0.44, 2.8);
      tierN.position.set(0, pitchY + wallH * 0.24, -(b.depth * 0.36));
      const tierS = new THREE.Mesh(unitBox, seatCreamMat);
      tierS.scale.set(b.width * 0.84, wallH * 0.44, 2.8);
      tierS.position.set(0, pitchY + wallH * 0.24, b.depth * 0.36);

      // Sun canopy over main west grandstand
      const canopy = new THREE.Mesh(unitBox, gypsumWhiteMat);
      canopy.scale.set(b.width * 0.65, 0.45, wallT * 1.35);
      canopy.position.set(0, pitchY + wallH + 1.4, -(b.depth * 0.5 - wallT * 0.55));
      const roofColGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.24, 1.5, 6));
      for (let cx = -2; cx <= 2; cx++) {
        const col = new THREE.Mesh(roofColGeo, railMat);
        col.position.set(cx * b.width * 0.14, pitchY + wallH + 0.65, -(b.depth * 0.5 - wallT * 0.4));
        bGroup.add(col);
      }

      // Goalposts at both ends
      const goalGeo = trackGeo(new THREE.BoxGeometry(0.2, 1.9, 5.6));
      const goalL = new THREE.Mesh(goalGeo, gypsumWhiteMat);
      goalL.position.set(-b.width * 0.34, pitchY + 1.15, 0);
      const goalR = goalL.clone();
      goalR.position.x = b.width * 0.34;

      bGroup.add(baseSlab, pitch, standN, standS, standW, standE, tierN, tierS, canopy, goalL, goalR);

      const poleGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.5, 24, 8));
      const headGeo = trackGeo(new THREE.BoxGeometry(3.2, 1.3, 0.55));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pole = new THREE.Mesh(poleGeo, railMat);
          pole.position.set(sx * b.width * 0.47, 12, sz * b.depth * 0.47);
          const head = new THREE.Mesh(headGeo, tankWhiteMat);
          head.position.set(sx * b.width * 0.47, 24.2, sz * b.depth * 0.47);
          head.lookAt(0, 0, 0);
          bGroup.add(pole, head);
        }
      }
    } else if (b.style === 'university') {
      const plinth = new THREE.Mesh(unitBox, basaltMat);
      plinth.scale.set(b.width + 0.8, 1.0, b.depth * 0.68 + 0.8);
      plinth.position.y = 0.5;
      const mainWing = new THREE.Mesh(unitBox, stoneWallMats[2]);
      mainWing.scale.set(b.width, b.height, b.depth * 0.65);
      mainWing.position.y = b.height * 0.5 + 0.6;
      mainWing.castShadow = !isSoftwareGl;
      const roofBand = new THREE.Mesh(unitBox, mosqueDomeMat);
      roofBand.scale.set(b.width + 0.9, 1.35, b.depth * 0.69);
      roofBand.position.y = b.height + 1.1;
      // Arched entry columns
      for (let cx = -3; cx <= 3; cx++) {
        const pCol = new THREE.Mesh(unitBox, gypsumWhiteMat);
        pCol.scale.set(0.55, 4.6, 0.55);
        pCol.position.set(cx * 3.2, 2.7, b.depth * 0.34 + 0.6);
        bGroup.add(pCol);
      }
      addWindowRow(bGroup, b.width, b.depth * 0.65, b.height * 0.58, qMat, true);
      bGroup.add(plinth, mainWing, roofBand);
    } else if (b.style === 'market_stall') {
      const base = new THREE.Mesh(unitBox, wallMat);
      base.scale.set(b.width, b.height, b.depth);
      base.position.y = b.height * 0.5;
      base.receiveShadow = true;
      const awning = new THREE.Mesh(unitBox, awningMat);
      awning.scale.set(b.width + 2.2, 0.28, b.depth + 3.2);
      awning.position.set(0, 3.3, 0.7);
      awning.rotation.x = 0.14;
      const sign = new THREE.Mesh(unitBox, signMat);
      sign.scale.set(b.width * 0.85, 0.78, 0.18);
      sign.position.set(0, 3.75, b.depth * 0.5 + 0.2);
      bGroup.add(base, awning, sign);
    } else {
      // Multi-part Yemeni Tower & Commercial Building Archetypes
      const plinthH = Math.min(2.2, b.height * 0.2);
      const plinth = new THREE.Mesh(unitBox, basaltMat);
      plinth.scale.set(b.width + 0.28, plinthH, b.depth + 0.28);
      plinth.position.y = plinthH * 0.5;
      plinth.receiveShadow = true;

      const body = new THREE.Mesh(unitBox, wallMat);
      body.scale.set(b.width, b.height, b.depth);
      body.position.y = b.height * 0.5;
      body.castShadow = !isSoftwareGl && b.height > 7 && isNearCenter;
      body.receiveShadow = true;

      // Ground-floor wooden arched entrance or commercial shopfront awning + signboard
      if (b.style === 'commercial') {
        const shopGlass = new THREE.Mesh(unitBox, darkArchMat);
        shopGlass.scale.set(b.width * 0.78, 2.75, 0.2);
        shopGlass.position.set(0, 1.5, b.depth * 0.5 + 0.04);
        const awning = new THREE.Mesh(unitBox, awningMat);
        awning.scale.set(b.width + 0.8, 0.22, 1.9);
        awning.position.set(0, 3.1, b.depth * 0.5 + 0.85);
        awning.rotation.x = 0.24;
        const sign = new THREE.Mesh(unitBox, signMat);
        sign.scale.set(b.width * 0.84, 0.86, 0.22);
        sign.position.set(0, 3.68, b.depth * 0.5 + 0.15);
        bGroup.add(shopGlass, awning, sign);
      } else {
        const door = new THREE.Mesh(unitBox, darkWoodMat);
        door.scale.set(1.65, 2.7, 0.24);
        door.position.set(0, 1.35, b.depth * 0.5 + 0.06);
        const doorFrame = new THREE.Mesh(unitBox, gypsumWhiteMat);
        doorFrame.scale.set(2.1, 3.0, 0.18);
        doorFrame.position.set(0, 1.5, b.depth * 0.5 + 0.02);
        bGroup.add(doorFrame, door);
      }

      // Authentic white Yemeni gypsum cornice belts (hizam) dividing each floor
      const floorH = 3.2;
      const floors = Math.max(2, Math.floor(b.height / floorH));
      for (let f = 1; f <= floors; f++) {
        const fy = Math.min(b.height, f * floorH);
        const band = new THREE.Mesh(unitBox, gypsumWhiteMat);
        band.scale.set(b.width + 0.38, 0.26, b.depth + 0.38);
        band.position.y = fy;
        bGroup.add(band);

        // Add recessed windows + colored crescent Qamariya arches on central & visible floors
        if (isNearCenter && f >= 2) {
          addWindowRow(bGroup, b.width, b.depth, fy - 1.55, qMat, b.style === 'yemeni_tower');
        }
      }

      // Projecting wooden mashrabiya balcony box on alternating Yemeni towers
      if (isNearCenter && b.style === 'yemeni_tower' && b.height >= 10 && bi % 2 === 0) {
        const balY = 6.2;
        const balFloor = new THREE.Mesh(unitBox, gypsumWhiteMat);
        balFloor.scale.set(2.8, 0.25, 1.25);
        balFloor.position.set((bi % 4 === 0 ? -1 : 1) * (b.width * 0.18), balY, b.depth * 0.5 + 0.55);
        const balRail = new THREE.Mesh(unitBox, darkWoodMat);
        balRail.scale.set(2.7, 0.95, 0.14);
        balRail.position.set(balFloor.position.x, balY + 0.55, b.depth * 0.5 + 1.12);
        bGroup.add(balFloor, balRail);
      }

      // Hollow 4-wall gypsum parapet crown revealing warm recessed Yemeni rooftop terrace
      const roof = new THREE.Mesh(unitBox, roofMat);
      roof.scale.set(b.width * 0.96, 0.26, b.depth * 0.96);
      roof.position.y = b.height + 0.13;
      const pThick = 0.34;
      const pH = 0.72;
      const pY = b.height + pH * 0.5;
      const pFront = new THREE.Mesh(unitBox, gypsumWhiteMat);
      pFront.scale.set(b.width + 0.44, pH, pThick);
      pFront.position.set(0, pY, b.depth * 0.5 + 0.05);
      const pBack = pFront.clone();
      pBack.position.z = -(b.depth * 0.5 + 0.05);
      const pLeft = new THREE.Mesh(unitBox, gypsumWhiteMat);
      pLeft.scale.set(pThick, pH, b.depth + 0.44);
      pLeft.position.set(-(b.width * 0.5 + 0.05), pY, 0);
      const pRight = pLeft.clone();
      pRight.position.x = b.width * 0.5 + 0.05;
      bGroup.add(plinth, body, roof, pFront, pBack, pLeft, pRight);

      // Rooftop stair bulkhead & Yemeni water tanks
      if (b.height >= 8) {
        const stairBox = new THREE.Mesh(unitBox, wallMat);
        stairBox.scale.set(2.2, 2.2, 2.2);
        stairBox.position.set(-b.width * 0.22, b.height + 1.1, -b.depth * 0.18);
        const tank = new THREE.Mesh(tankGeo, bi % 3 === 0 ? tankBlueMat : tankWhiteMat);
        tank.position.set(b.width * 0.24, b.height + 0.85, b.depth * 0.18);
        bGroup.add(stairBox, tank);
      }
      if (isNearCenter && bRng() > 0.35) {
        const ac = new THREE.Mesh(acGeo, acBoxMat);
        ac.position.set(b.width * 0.34, Math.min(b.height - 2.2, 4.9), b.depth * 0.5 + 0.22);
        bGroup.add(ac);
      }
      if (isNearCenter && b.style === 'yemeni_tower' && bi % 3 === 1) {
        const dish = new THREE.Mesh(dishGeo, tankWhiteMat);
        dish.position.set(0, b.height + 1.25, -b.depth * 0.2);
        dish.rotation.x = Math.PI * 0.65;
        bGroup.add(dish);
      }
    }

    cg.add(bGroup);
  }

  // 5. Fuel Stations along Al-Odain and Taiz Streets
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2352c, roughness: 0.42 }));
  const fuelWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf2eee5, roughness: 0.55 }));
  for (const lm of LANDMARKS) {
    if (lm.type !== 'fuel') continue;
    const fg = new THREE.Group();
    fg.position.set(lm.x, lm.y, lm.z);
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14, 0.9, 8)), canopyMat);
    canopy.position.y = 5.2;
    const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.3, 0.38, 8.3)), fuelWhiteMat);
    trim.position.y = 5.75;
    fg.add(canopy, trim);
    for (const px of [-5, 5]) {
      for (const pz of [-2.4, 2.4]) {
        const colM = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 10)), fuelWhiteMat);
        colM.position.set(px, 2.6, pz);
        fg.add(colM);
      }
    }
    const pump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 1.85, 0.72)), fuelWhiteMat);
    pump.position.set(0, 0.92, 0);
    fg.add(pump);
    group.add(fg);
  }

  // 6. Dual-Arm Avenue Streetlamps, Utility Poles + Overhead Wires & Cycling Traffic Lights
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4045, metalness: 0.62, roughness: 0.38 }));
  const wireMat = trackMat(new THREE.LineBasicMaterial({ color: 0x1d2024, transparent: true, opacity: 0.65 }));
  const streetLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0c4,
      emissive: 0xffc668,
      emissiveIntensity: 0.14,
      roughness: 0.25,
    })
  );
  const lampGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.16, 7.8, 8));
  const armGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.12, 0.12));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.18, 0.36));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(1.8, 0.14, 0.14));

  for (const seg of ROAD_SEGMENTS) {
    if (seg.type === 'mountain') continue;
    const step = Math.max(1, Math.floor(seg.points.length / 8));
    let prevWireTop: THREE.Vector3 | null = null;
    for (let i = 0; i < seg.points.length - 1; i += step) {
      const a = seg.points[i];
      const b = seg.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const side = sideSign * (seg.width * 0.57);
      const px = a.x + rx * side;
      const pz = a.z + rz * side;
      const rotY = Math.atan2(rx * -sideSign, rz * -sideSign);

      const pole = new THREE.Mesh(lampGeo, poleMat);
      pole.position.set(px, a.y + 3.9, pz);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(px - rx * sideSign * 0.65, a.y + 7.75, pz - rz * sideSign * 0.65);
      arm.rotation.y = rotY + Math.PI / 2;
      const bulb = new THREE.Mesh(bulbGeo, streetLampMat);
      bulb.position.set(px - rx * sideSign * 1.15, a.y + 7.62, pz - rz * sideSign * 1.15);
      bulb.rotation.y = rotY + Math.PI / 2;
      group.add(pole, arm, bulb);

      // Subtle sagging overhead utility line along avenues (same side consecutive poles)
      if (seg.type === 'avenue') {
        const cross = new THREE.Mesh(crossArmGeo, poleMat);
        cross.position.set(px, a.y + 7.15, pz);
        cross.rotation.y = rotY;
        group.add(cross);
        const top = new THREE.Vector3(px, a.y + 7.18, pz);
        if (prevWireTop && top.distanceTo(prevWireTop) < 95) {
          const mid = prevWireTop.clone().lerp(top, 0.5);
          mid.y -= 0.72;
          const curve = new THREE.QuadraticBezierCurve3(prevWireTop, mid, top);
          const wireGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(8)));
          group.add(new THREE.Line(wireGeo, wireMat));
        }
        prevWireTop = top;
      }
    }
  }

  // Traffic Light Gantries on outer road shoulders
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
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.2, 5.8, 8)), poleMat);
    post.position.set(0, 2.9, 0);
    const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 1.65, 0.45)), poleMat);
    box.position.set(0, 5.2, 0);
    const redMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x330000 }));
    const yellowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x332800 }));
    const greenMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1ee66c }));
    const lg = trackGeo(new THREE.SphereGeometry(0.16, 8, 8));
    const rM = new THREE.Mesh(lg, redMat);
    rM.position.set(0, 5.65, 0.24);
    const yM = new THREE.Mesh(lg, yellowMat);
    yM.position.set(0, 5.2, 0.24);
    const gM = new THREE.Mesh(lg, greenMat);
    gM.position.set(0, 4.75, 0.24);
    sg.add(post, box, rM, yM, gM);
    group.add(sg);
    trafficSignals.push({ red: redMat, yellow: yellowMat, green: greenMat, phaseOffset: idx * 4.2 });
  });

  // 7. Organic Broadleaf Yemeni Acacia & Highland Olive Trees (ZERO cones!)
  const treeCount = 340;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.36, 3.6, 7));
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.16, 2.1, 6));
  const foliageGeo = trackGeo(makeOrganicFoliageGeometry());
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.96 }));
  const crownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const branches = new THREE.InstancedMesh(branchGeo, trunkMat, treeCount);
  const crownsA = new THREE.InstancedMesh(foliageGeo, crownMat, treeCount);
  const crownsB = new THREE.InstancedMesh(foliageGeo, crownMat, treeCount);
  const crownsC = new THREE.InstancedMesh(foliageGeo, crownMat, treeCount);

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  const tRng = makeSeededRng(99123);
  let placed = 0;

  for (let attempts = 0; attempts < 2200 && placed < treeCount; attempts++) {
    const angle = tRng() * Math.PI * 2;
    const rad = 26 + tRng() * 520;
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    if (queryClosestRoad(tx, tz).distance < 8.8) continue;
    if (isInsideTaizPhase01Pilot(tx, tz)) continue;
    if (isInsideRingSeg01Pilot(tx, tz)) continue;
    let blocked = false;
    for (let i = 0; i < buildings.length; i += 2) {
      const b = buildings[i];
      if (Math.abs(tx - b.x) < b.width * 0.72 + 3.2 && Math.abs(tz - b.z) < b.depth * 0.72 + 3.2) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const ty = groundHeightAt(tx, tz);
    const scale = 0.8 + tRng() * 0.85;
    const yaw = tRng() * Math.PI * 2;

    // Slightly leaning organic trunk
    dummy.position.set(tx, ty + 1.65 * scale, tz);
    dummy.rotation.set((tRng() - 0.5) * 0.14, yaw, (tRng() - 0.5) * 0.14);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    // Forked secondary branch
    dummy.position.set(tx + Math.cos(yaw) * 0.55 * scale, ty + 2.85 * scale, tz + Math.sin(yaw) * 0.55 * scale);
    dummy.rotation.set(0.45, yaw, 0.52);
    dummy.scale.set(scale * 0.9, scale * 0.9, scale * 0.9);
    dummy.updateMatrix();
    branches.setMatrixAt(placed, dummy.matrix);

    // 3 irregular overlapping broadleaf canopy clusters
    dummy.position.set(tx, ty + 3.9 * scale, tz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(2.45 * scale, 1.9 * scale, 2.35 * scale);
    dummy.updateMatrix();
    crownsA.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx + Math.cos(yaw) * 1.15 * scale, ty + 3.55 * scale, tz + Math.sin(yaw) * 1.15 * scale);
    dummy.rotation.set(0.2, yaw + 1.4, -0.1);
    dummy.scale.set(1.75 * scale, 1.45 * scale, 1.85 * scale);
    dummy.updateMatrix();
    crownsB.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx - Math.cos(yaw) * 0.85 * scale, ty + 4.45 * scale, tz - Math.sin(yaw) * 0.85 * scale);
    dummy.rotation.set(-0.15, yaw + 2.8, 0.15);
    dummy.scale.set(1.65 * scale, 1.38 * scale, 1.72 * scale);
    dummy.updateMatrix();
    crownsC.setMatrixAt(placed, dummy.matrix);

    // Varied authentic Yemeni olive / deep emerald / forest foliage hues
    const rTint = 0.12 + tRng() * 0.1;
    const gTint = 0.28 + tRng() * 0.18;
    const bTint = 0.08 + tRng() * 0.06;
    cColor.setRGB(rTint, gTint, bTint);
    crownsA.setColorAt(placed, cColor);
    cColor.setRGB(rTint * 0.92, gTint * 1.08, bTint * 0.9);
    crownsB.setColorAt(placed, cColor);
    cColor.setRGB(rTint * 1.08, gTint * 1.14, bTint * 1.04);
    crownsC.setColorAt(placed, cColor);
    placed++;
  }
  [trunks, branches, crownsA, crownsB, crownsC].forEach((m) => {
    m.count = placed;
    m.computeBoundingSphere();
    group.add(m);
  });

  // 8. Phase 01 Reconstructed Taiz Street Pilot Corridor (Dual carriageway median, crosswalks, Jaami' Al-Rahman, Mazaya Center & bespoke multi-LOD buildings)
  const taizPhase01 = buildTaizStreetPhase01(textures, streetLampMat, isSoftwareGl);
  group.add(taizPhase01.group);

  // 9. Segment 01 Reconstructed Ibb West Ring Road (الدائري الغربي: جولة غرب العدين ↔ الجنوب الغربي)
  const ringSeg01 = buildRingRoadSeg01(textures, streetLampMat, isSoftwareGl);
  group.add(ringSeg01.group);

  return {
    group,
    chunkGroups,
    streetLampMat,
    asphaltMat,
    trafficSignals,
    dispose: () => {
      taizPhase01.dispose();
      ringSeg01.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      extraTex.forEach((t) => t.dispose());
    },
  };
}
