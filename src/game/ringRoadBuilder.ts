import * as THREE from 'three';
import {
  RING_SEG01_BUILDINGS,
  RING_SEG01_SPEC,
  sampleRingSeg01,
  type RingRoadBuildingDef,
} from './gis/ringRoadData';
import { groundHeightAt } from './ibbGeo';
import type { ProceduralTextureSet } from './textures';

export interface BuiltRingRoadSeg01 {
  group: THREE.Group;
  dispose: () => void;
}

function makeNeutralProvisionalSign(
  bgHex: string,
  accentHex: string,
  textAr: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 86);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(8, 8, 496, 36);

  // Simple geometric marker icon (no invented corporate logos)
  ctx.fillStyle = accentHex;
  ctx.fillRect(22, 22, 52, 52);
  ctx.fillStyle = bgHex;
  ctx.fillRect(34, 34, 28, 28);

  ctx.fillStyle = '#f8f3e6';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(textAr, 486, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmoothCrownGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 14, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump = 0.92 + 0.08 * Math.sin(x * 3.4 + y * 2.1) + 0.06 * Math.cos(z * 3.7 - x * 1.9);
    pos.setXYZ(i, x * bump * 1.12, y * bump * 0.72, z * bump * 1.12);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Reconstructs Segment 01 of Ibb Ring Road (الدائري الغربي: جولة غرب العدين ↔ الجنوب الغربي)
 * with continuous elevation/heading alignment, dual-side interlocking sidewalks, paved shop parking aprons,
 * alternating black/white Yemeni curbs, raised median islands, crosswalks, storm drains, utility poles,
 * smooth broadleaf trees, and 12 individual non-repetitive THREE.LOD PBR buildings.
 */
export function buildRingRoadSeg01(
  textures: ProceduralTextureSet,
  streetLampMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean
): BuiltRingRoadSeg01 {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const extraTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared PBR Materials
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.taizPaverMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8d3c8,
      map: textures.taizPaverMap,
      roughness: 0.92,
      metalness: 0.01,
      side: THREE.DoubleSide,
    })
  );
  const asphaltPatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3d40,
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.1,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const curbWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.78 }));
  const curbBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.84 }));
  const basaltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x434649, roughness: 0.9, metalness: 0.04 }));
  const gypsumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f0e7, roughness: 0.68 }));
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x998972, roughness: 0.94 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2f34, metalness: 0.7, roughness: 0.38 }));
  const aluMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb1b8be, metalness: 0.78, roughness: 0.28 }));
  const drainMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d2124, metalness: 0.8, roughness: 0.5 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x543822, roughness: 0.78 }));
  const alcoveDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c1a17, roughness: 0.95 }));
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffc668,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    })
  );
  const shutterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rolledShutterTex,
      roughness: 0.52,
      metalness: 0.64,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x162936,
      roughness: 0.08,
      metalness: 0.62,
      clearcoat: 1.0,
    })
  );
  const aoGroundMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0d0f0d,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  const medianSoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8db278,
      map: textures.highlandGroundMap,
      roughness: 0.92,
    })
  );
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x56402e, roughness: 0.95 }));
  const foliageA = trackMat(new THREE.MeshStandardMaterial({ color: 0x356936, roughness: 0.88 }));
  const foliageB = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b8040, roughness: 0.86 }));
  const tankBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f5b8f, roughness: 0.45 }));
  const tankWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.5 }));
  const acMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc5c8cb, roughness: 0.62, metalness: 0.35 }));
  const wireMat = trackMat(new THREE.LineBasicMaterial({ color: 0x1b1e22, transparent: true, opacity: 0.62 }));
  const qamariyaMats = [0xd48e2a, 0x2b8d63, 0x2d68a8].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.2, roughness: 0.35 }))
  );
  const cwMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.crosswalkTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.76,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );

  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.16, 8.2, 8));
  const armGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.12, 0.12));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.16, 0.32));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.12, 0.12));
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 0.7, 8));
  const tankGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.38, 10));
  const acGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.54, 0.42));
  const dishGeo = trackGeo(new THREE.ConeGeometry(0.55, 0.22, 10, 1, true));
  const qamGeo = trackGeo(new THREE.CircleGeometry(0.46, 10, 0, Math.PI));
  const treeCrownGeo = trackGeo(makeSmoothCrownGeometry());
  const treeTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.2, 2.7, 7));
  const drainGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.06, 1.05));

  // 1. Continuous curved Sidewalks + alternating black/white curbs + drainage grates + outer parking aprons
  const hw = RING_SEG01_SPEC.carriagewayWidthM * 0.5;
  const sw = RING_SEG01_SPEC.sidewalkWidthM;
  const sampleCount = 32;
  const samples = Array.from({ length: sampleCount + 1 }, (_, i) => sampleRingSeg01(i / sampleCount));

  for (const side of [-1, 1]) {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    let lenAcc = 0;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (i > 0) lenAcc += Math.hypot(s.x - samples[i - 1].x, s.z - samples[i - 1].z);
      const inner = hw + 0.06;
      const outer = hw + sw;
      const rx = s.nx * side;
      const rz = s.nz * side;
      const yBase = s.y + 0.16;

      pos.push(s.x + rx * inner, yBase - 0.06, s.z + rz * inner);
      pos.push(s.x + rx * inner, yBase + 0.26, s.z + rz * inner);
      pos.push(s.x + rx * outer, yBase + 0.26, s.z + rz * outer);
      pos.push(s.x + rx * outer, yBase - 0.14, s.z + rz * outer);
      const v = lenAcc / 3.2;
      uv.push(0, v, 0.15, v, 0.85, v, 1, v);

      if (i < samples.length - 1) {
        const b = i * 4;
        for (let q = 0; q < 3; q++) {
          idx.push(b + q, b + q + 1, b + 4 + q);
          idx.push(b + q + 1, b + 4 + q + 1, b + 4 + q);
        }
      }
    }
    const swGeo = trackGeo(new THREE.BufferGeometry());
    swGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    swGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    swGeo.setIndex(idx);
    swGeo.computeVertexNormals();
    const swMesh = new THREE.Mesh(swGeo, sidewalkMat);
    swMesh.receiveShadow = true;
    group.add(swMesh);

    // Alternating Yemeni black/white curb blocks & periodic storm drain grates
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const midX = (a.x + b.x) * 0.5 + a.nx * side * (hw + 0.12);
      const midZ = (a.z + b.z) * 0.5 + a.nz * side * (hw + 0.12);
      const midY = (a.y + b.y) * 0.5 + 0.29;
      const curb = new THREE.Mesh(unitBox, i % 2 === 0 ? curbWhiteMat : curbBlackMat);
      curb.scale.set(0.24, 0.28, segLen + 0.08);
      curb.position.set(midX, midY, midZ);
      curb.rotation.y = a.headingRad;
      group.add(curb);

      if (i % 5 === 2) {
        const drain = new THREE.Mesh(drainGeo, drainMat);
        drain.position.set(
          (a.x + b.x) * 0.5 + a.nx * side * (hw - 0.35),
          (a.y + b.y) * 0.5 + 0.19,
          (a.z + b.z) * 0.5 + a.nz * side * (hw - 0.35)
        );
        drain.rotation.y = a.headingRad;
        group.add(drain);
      }
    }
  }

  // 2. Pedestrian Zebra Crosswalks across turning breaks
  const cwGeo = trackGeo(new THREE.PlaneGeometry(RING_SEG01_SPEC.carriagewayWidthM - 1.2, 4.2));
  cwGeo.rotateX(-Math.PI / 2);
  for (const t of RING_SEG01_SPEC.crosswalkParams) {
    const s = sampleRingSeg01(t);
    const cw = new THREE.Mesh(cwGeo, cwMat);
    cw.position.set(s.x, s.y + 0.21, s.z);
    cw.rotation.y = s.headingRad;
    group.add(cw);
  }

  // 3. Raised Landscaped Central Median Islands with breaks at crosswalks, dual-arm streetlamps & broadleaf trees
  const medianSpans: Array<[number, number]> = [
    [0.09, 0.19],
    [0.25, 0.47],
    [0.53, 0.75],
    [0.81, 0.92],
  ];
  for (const [t0, t1] of medianSpans) {
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const a = sampleRingSeg01(t0 + ((t1 - t0) * i) / steps);
      const b = sampleRingSeg01(t0 + ((t1 - t0) * (i + 1)) / steps);
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const my = (a.y + b.y) * 0.5 + 0.17;

      const medG = new THREE.Group();
      medG.position.set(mx, my, mz);
      medG.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);

      const bed = new THREE.Mesh(unitBox, medianSoilMat);
      bed.scale.set(RING_SEG01_SPEC.medianWidthM - 0.36, 0.28, segLen + 0.12);
      bed.position.y = 0.14;
      bed.receiveShadow = true;
      medG.add(bed);

      for (const sx of [-1, 1]) {
        const curb = new THREE.Mesh(unitBox, i % 2 === 0 ? curbWhiteMat : curbBlackMat);
        curb.scale.set(0.2, 0.32, segLen + 0.14);
        curb.position.set(sx * (RING_SEG01_SPEC.medianWidthM * 0.5 - 0.1), 0.16, 0);
        medG.add(curb);
      }

      // Streetlamp & smooth median tree on alternating island blocks
      if (i % 3 === 1) {
        const pole = new THREE.Mesh(poleGeo, steelMat);
        pole.position.set(0, 4.1, 0);
        const arm = new THREE.Mesh(armGeo, steelMat);
        arm.position.set(0, 8.1, 0);
        const headL = new THREE.Mesh(lampHeadGeo, streetLampMat);
        headL.position.set(-1.15, 7.98, 0);
        const headR = new THREE.Mesh(lampHeadGeo, streetLampMat);
        headR.position.set(1.15, 7.98, 0);
        medG.add(pole, arm, headL, headR);
      } else if (i % 2 === 0) {
        const trunk = new THREE.Mesh(treeTrunkGeo, trunkMat);
        trunk.position.set(0, 1.45, 0);
        const c1 = new THREE.Mesh(treeCrownGeo, foliageA);
        c1.scale.set(1.25, 1.05, 1.25);
        c1.position.set(0, 3.1, 0);
        const c2 = new THREE.Mesh(treeCrownGeo, foliageB);
        c2.scale.set(0.88, 0.78, 0.9);
        c2.position.set(0.55, 3.3, 0.35);
        medG.add(trunk, c1, c2);
      }

      group.add(medG);
    }
  }

  // 4. Outer Utility Poles & Sagging Overhead Cables along West Sidewalk
  let prevWireTop: THREE.Vector3 | null = null;
  for (let i = 2; i < samples.length - 1; i += 6) {
    const s = samples[i];
    const px = s.x + s.nx * (hw + sw - 0.38);
    const pz = s.z + s.nz * (hw + sw - 0.38);
    const py = s.y + 0.28;
    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.scale.set(0.9, 1.05, 0.9);
    pole.position.set(px, py + 4.3, pz);
    const cross = new THREE.Mesh(crossArmGeo, steelMat);
    cross.position.set(px, py + 7.9, pz);
    cross.rotation.y = s.headingRad;
    group.add(pole, cross);

    const top = new THREE.Vector3(px, py + 7.92, pz);
    if (prevWireTop) {
      const mid = prevWireTop.clone().lerp(top, 0.5);
      mid.y -= 0.72;
      const curve = new THREE.QuadraticBezierCurve3(prevWireTop, mid, top);
      const wGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(curve.getPoints(8)));
      group.add(new THREE.Line(wGeo, wireMat));
    }
    prevWireTop = top;
  }

  // 5. Individual Non-Repetitive THREE.LOD PBR Buildings & Paved Shop Parking Aprons
  const makeWallMat = (b: RingRoadBuildingDef) => {
    const isStone = b.facadeMaterial === 'yemeni_stone';
    return trackMat(
      new THREE.MeshStandardMaterial({
        color: b.tintHex,
        map: isStone ? textures.yemeniStoneMap : textures.taizStuccoMap,
        bumpMap: isStone ? textures.yemeniStoneBump : textures.taizStuccoBump,
        bumpScale: isStone ? 0.24 : 0.16,
        roughness: isStone ? 0.84 : 0.88,
        metalness: 0.02,
      })
    );
  };

  RING_SEG01_BUILDINGS.forEach((b, idx) => {
    const lod = new THREE.LOD();
    const gy = groundHeightAt(b.x, b.z);
    lod.position.set(b.x, gy, b.z);
    lod.rotation.y = b.rotationY;

    const wallMat = makeWallMat(b);
    const awningMat = trackMat(new THREE.MeshStandardMaterial({ color: b.awningColor, roughness: 0.8 }));
    const signTex = makeNeutralProvisionalSign(b.signBg, b.signAccent, b.signTextAr);
    extraTex.push(signTex);
    const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.52 }));
    const qMat = qamariyaMats[idx % qamariyaMats.length];

    // HIGH-DETAIL LOD (0..185m)
    const hi = new THREE.Group();

    // AO grounding shadow apron
    const ao = new THREE.Mesh(unitBox, aoGroundMat);
    ao.scale.set(b.width + 1.4, 0.05, b.depth + 1.4);
    ao.position.y = 0.03;
    hi.add(ao);

    // Wide paved customer parking apron extending toward the sidewalk so Land Cruiser can pull right in
    if (b.hasParkingApron) {
      const apronDepth = 7.4;
      const apron = new THREE.Mesh(unitBox, apronMat);
      apron.scale.set(b.width + 3.2, 0.22, apronDepth);
      apron.position.set(0, 0.08, b.depth * 0.5 + apronDepth * 0.5 - 0.1);
      apron.receiveShadow = true;
      hi.add(apron);

      // Subtle painted parking stall dividers
      const stalls = Math.max(2, Math.floor(b.width / 4.2));
      for (let st = 0; st <= stalls; st++) {
        const sx = ((st / stalls) - 0.5) * (b.width + 1.0);
        const line = new THREE.Mesh(unitBox, curbWhiteMat);
        line.scale.set(0.14, 0.04, 4.6);
        line.position.set(sx, 0.2, b.depth * 0.5 + 3.4);
        hi.add(line);
      }

      // Protective parking bollards along building edge (leaving drive-in apron open)
      for (const bx of [-b.width * 0.48, b.width * 0.48]) {
        const bol = new THREE.Mesh(bollardGeo, steelMat);
        bol.position.set(bx, 0.52, b.depth * 0.5 + 1.0);
        hi.add(bol);
      }

      // Small asphalt driveway apron lip connecting cleanly to sidewalk curb
      const lip = new THREE.Mesh(unitBox, asphaltPatchMat);
      lip.scale.set(b.width * 0.65, 0.16, 1.4);
      lip.position.set(0, 0.08, b.depth * 0.5 + apronDepth + 0.5);
      hi.add(lip);
    }

    // Dressed basalt lower plinth
    const plinthH = 0.85;
    const plinth = new THREE.Mesh(unitBox, basaltMat);
    plinth.scale.set(b.width + 0.34, plinthH, b.depth + 0.34);
    plinth.position.y = plinthH * 0.5;
    plinth.receiveShadow = true;
    hi.add(plinth);

    // Main structural facade mass
    const body = new THREE.Mesh(unitBox, wallMat);
    body.scale.set(b.width, b.heightM, b.depth);
    body.position.y = b.heightM * 0.5;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    hi.add(body);

    // Ground-floor Shop Bays: distinct shuttered, half-open, glass arcade, and interior warm lighting
    const shopH = 3.55;
    const baySpan = (b.width - 1.4) / b.shopBays;
    for (let bi = 0; bi < b.shopBays; bi++) {
      const bx = -b.width * 0.5 + 0.7 + (bi + 0.5) * baySpan;
      const bw = baySpan - 0.6;

      // Pilaster column dividing shop bays
      const pilaster = new THREE.Mesh(unitBox, gypsumMat);
      pilaster.scale.set(0.46, shopH + 0.2, 0.44);
      pilaster.position.set(bx - baySpan * 0.5, shopH * 0.5, b.depth * 0.5 + 0.14);
      hi.add(pilaster);

      // Recessed dark shop alcove
      const recess = new THREE.Mesh(unitBox, alcoveDarkMat);
      recess.scale.set(bw, shopH - 0.35, 0.24);
      recess.position.set(bx, (shopH - 0.35) * 0.5 + 0.18, b.depth * 0.5 + 0.04);
      hi.add(recess);

      if (b.hasGlassArcade) {
        const gPane = new THREE.Mesh(unitBox, glassMat);
        gPane.scale.set(bw - 0.2, shopH - 0.55, 0.1);
        gPane.position.set(bx, (shopH - 0.55) * 0.5 + 0.22, b.depth * 0.5 + 0.12);
        const mullion = new THREE.Mesh(unitBox, aluMat);
        mullion.scale.set(0.08, shopH - 0.5, 0.14);
        mullion.position.set(bx, (shopH - 0.5) * 0.5 + 0.2, b.depth * 0.5 + 0.15);
        hi.add(gPane, mullion);
      } else if (b.hasRolledShutters) {
        // Alternate open / half-open / closed shutters for lively street authenticity
        const mode = (idx + bi) % 3;
        const shH = mode === 0 ? shopH - 0.45 : mode === 1 ? (shopH - 0.45) * 0.42 : (shopH - 0.45) * 0.22;
        const shutter = new THREE.Mesh(unitBox, shutterMat);
        shutter.scale.set(bw - 0.12, shH, 0.14);
        shutter.position.set(bx, shopH - 0.22 - shH * 0.5, b.depth * 0.5 + 0.12);
        hi.add(shutter);
        if (mode !== 0 && b.interiorGlow) {
          const glow = new THREE.Mesh(unitBox, warmGlowMat);
          glow.scale.set(bw * 0.72, 0.12, 0.08);
          glow.position.set(bx, shopH - 0.36 - shH, b.depth * 0.5 + 0.08);
          hi.add(glow);
        }
      }
    }
    // Right end pilaster
    const endPil = new THREE.Mesh(unitBox, gypsumMat);
    endPil.scale.set(0.46, shopH + 0.2, 0.44);
    endPil.position.set(b.width * 0.5 - 0.2, shopH * 0.5, b.depth * 0.5 + 0.14);
    hi.add(endPil);

    // Neutral provisional Arabic signboard fascia
    const sign = new THREE.Mesh(unitBox, signMat);
    sign.scale.set(b.width * 0.88, 0.96, 0.22);
    sign.position.set(0, shopH + 0.62, b.depth * 0.5 + 0.22);
    hi.add(sign);

    // Sun awning / steel shop canopy
    if (b.hasCanopy) {
      const awning = new THREE.Mesh(unitBox, awningMat);
      awning.scale.set(b.width * 0.96, 0.18, 2.05);
      awning.position.set(0, shopH + 0.02, b.depth * 0.5 + 1.02);
      awning.rotation.x = 0.2;
      hi.add(awning);
    }

    // Upper floor gypsum bands, recessed framed windows on BOTH front & side walls, qamariya fanlights & balconies
    const upperStartY = shopH + 1.1;
    const upperFloorCount = Math.max(1, b.floors - 1);
    const upperFloorH = (b.heightM - upperStartY) / upperFloorCount;
    for (let f = 0; f < upperFloorCount; f++) {
      const bandY = upperStartY + f * upperFloorH;
      const band = new THREE.Mesh(unitBox, gypsumMat);
      band.scale.set(b.width + 0.36, 0.22, b.depth + 0.36);
      band.position.y = bandY;
      hi.add(band);

      const wy = bandY + upperFloorH * 0.52;
      const winCount = Math.max(2, Math.floor(b.width / 3.4));
      for (let wi = 0; wi < winCount; wi++) {
        const wx = ((wi + 0.5) / winCount - 0.5) * (b.width - 2.2);
        const frame = new THREE.Mesh(unitBox, gypsumMat);
        frame.scale.set(1.36, 1.56, 0.2);
        frame.position.set(wx, wy, b.depth * 0.5 + 0.05);
        const pane = new THREE.Mesh(unitBox, glassMat);
        pane.scale.set(1.06, 1.24, 0.14);
        pane.position.set(wx, wy, b.depth * 0.5 + 0.1);
        hi.add(frame, pane);

        if (b.facadeMaterial === 'yemeni_stone') {
          const qam = new THREE.Mesh(qamGeo, qMat);
          qam.position.set(wx, wy + 0.88, b.depth * 0.5 + 0.16);
          hi.add(qam);
        }
      }

      // Side elevation windows so angles looking down the ring road stay detailed
      const sideWins = Math.max(1, Math.floor(b.depth / 4.8));
      for (const sx of [-1, 1]) {
        for (let si = 0; si < sideWins; si++) {
          const wz = ((si + 0.5) / sideWins - 0.5) * (b.depth - 2.8);
          const sf = new THREE.Mesh(unitBox, gypsumMat);
          sf.scale.set(0.2, 1.48, 1.28);
          sf.position.set(sx * (b.width * 0.5 + 0.04), wy, wz);
          const sp = new THREE.Mesh(unitBox, glassMat);
          sp.scale.set(0.14, 1.18, 1.0);
          sp.position.set(sx * (b.width * 0.5 + 0.1), wy, wz);
          hi.add(sf, sp);
        }
      }

      if (b.hasBalconies && f === 0) {
        const balX = ((idx % 2 === 0 ? 1 : -1) * b.width) * 0.2;
        const balSlab = new THREE.Mesh(unitBox, gypsumMat);
        balSlab.scale.set(4.2, 0.24, 1.25);
        balSlab.position.set(balX, bandY + 0.12, b.depth * 0.5 + 0.62);
        const balRail = new THREE.Mesh(unitBox, woodMat);
        balRail.scale.set(4.1, 0.96, 0.12);
        balRail.position.set(balX, bandY + 0.66, b.depth * 0.5 + 1.18);
        hi.add(balSlab, balRail);
      }

      if (b.hasAcUnits && f === 0) {
        const ac = new THREE.Mesh(acGeo, acMat);
        ac.position.set(b.width * 0.36, bandY + 1.1, b.depth * 0.5 + 0.24);
        hi.add(ac);
      }
    }

    // Hollow 4-wall parapet rooftop + stair bulkhead + water tanks + satellite dish
    const roofDeck = new THREE.Mesh(unitBox, roofMat);
    roofDeck.scale.set(b.width * 0.96, 0.22, b.depth * 0.96);
    roofDeck.position.y = b.heightM + 0.1;
    const pThick = 0.36;
    const pH = 0.85;
    const pY = b.heightM + pH * 0.5;
    const pF = new THREE.Mesh(unitBox, gypsumMat);
    pF.scale.set(b.width + 0.4, pH, pThick);
    pF.position.set(0, pY, b.depth * 0.5 + 0.04);
    const pB = pF.clone();
    pB.position.z = -(b.depth * 0.5 + 0.04);
    const pL = new THREE.Mesh(unitBox, gypsumMat);
    pL.scale.set(pThick, pH, b.depth + 0.4);
    pL.position.set(-(b.width * 0.5 + 0.04), pY, 0);
    const pR = pL.clone();
    pR.position.x = b.width * 0.5 + 0.04;
    hi.add(roofDeck, pF, pB, pL, pR);

    const stairBox = new THREE.Mesh(unitBox, wallMat);
    stairBox.scale.set(2.4, 2.3, 2.4);
    stairBox.position.set(-b.width * 0.22, b.heightM + 1.15, -b.depth * 0.18);
    hi.add(stairBox);

    if (b.hasRooftopTanks) {
      const t1 = new THREE.Mesh(tankGeo, idx % 2 === 0 ? tankBlueMat : tankWhiteMat);
      t1.position.set(b.width * 0.24, b.heightM + 0.88, b.depth * 0.16);
      hi.add(t1);
    }
    if (b.hasSatelliteDish) {
      const dish = new THREE.Mesh(dishGeo, tankWhiteMat);
      dish.position.set(0, b.heightM + 1.25, -b.depth * 0.22);
      dish.rotation.x = Math.PI * 0.65;
      hi.add(dish);
    }

    // LOW-DETAIL LOD (185m+)
    const lo = new THREE.Group();
    const loBody = new THREE.Mesh(unitBox, wallMat);
    loBody.scale.set(b.width, b.heightM, b.depth);
    loBody.position.y = b.heightM * 0.5;
    const loCrown = new THREE.Mesh(unitBox, gypsumMat);
    loCrown.scale.set(b.width + 0.3, 0.55, b.depth + 0.3);
    loCrown.position.y = b.heightM + 0.2;
    lo.add(loBody, loCrown);

    lod.addLevel(hi, 0);
    lod.addLevel(lo, 185);
    group.add(lod);
  });

  // 6. Roadway Signage Markers at Segment 01 Start & End (Arabic + Segment status)
  for (const marker of [
    { t: 0.08, side: 1, title: 'بداية الدائري الغربي - مقطع 01' },
    { t: 0.94, side: 1, title: 'نهاية مقطع 01 ← الملعب والجامعة' },
  ]) {
    const s = sampleRingSeg01(marker.t);
    const sx = s.x + s.nx * marker.side * (hw + sw + 0.6);
    const sz = s.z + s.nz * marker.side * (hw + sw + 0.6);
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 8)), steelMat);
    post.position.set(sx, s.y + 2.2, sz);
    const boardTex = makeNeutralProvisionalSign('#134e3a', '#eab308', marker.title);
    extraTex.push(boardTex);
    const boardMat = trackMat(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.45 }));
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.78, 0.12)), boardMat);
    board.position.set(sx, s.y + 4.3, sz);
    board.rotation.y = s.headingRad + Math.PI;
    group.add(post, board);
  }

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      extraTex.forEach((t) => t.dispose());
    },
  };
}
