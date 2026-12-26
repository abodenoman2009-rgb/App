import * as THREE from 'three';
import {
  TAIZ_CORRIDOR_ROT_Y,
  TAIZ_STREET_PHASE01_BUILDINGS,
  TAIZ_STREET_SPEC,
  taizCenterXAtZ,
  type TaizPhase01Building,
} from './gis/taizStreetData';
import { groundHeightAt } from './ibbGeo';
import type { ProceduralTextureSet } from './textures';

export interface BuiltTaizPhase01 {
  group: THREE.Group;
  dispose: () => void;
}

function makeCommercialSign(bgHex: string, accentHex: string, seedIdx: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 86);

  // Subtle top highlight bevel
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(8, 8, 496, 36);

  // Emblem icon block
  ctx.fillStyle = accentHex;
  ctx.fillRect(22, 20, 56, 56);
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(50, 48, 16, 0, Math.PI * 2);
  ctx.fill();

  // Crisp Arabic retail shop signage glyphs rendered on clean canvas
  const labels = [
    'مركز تعز التجاري',
    'مزايا سنتر - إب',
    'صيدلية وتجهيزات',
    'مؤسسة النجاح للتجارة',
    'أسواق إب الحديثة',
    'أزياء وملابس جاهزة',
    'جامع الرحمن - شارع تعز',
    'مكاتب ومستلزمات',
    'إلكترونيات واتصالات',
    'مجمع الخير التجاري',
  ];
  ctx.fillStyle = '#f8f3e6';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(labels[seedIdx % labels.length], 484, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMedianTreeGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 14, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump = 0.92 + 0.09 * Math.sin(x * 3.5 + y * 2.4) + 0.07 * Math.cos(z * 3.9 - x * 2.0);
    pos.setXYZ(i, x * bump * 1.12, y * bump * 0.72, z * bump * 1.12);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildTaizStreetPhase01(
  textures: ProceduralTextureSet,
  streetLampMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean
): BuiltTaizPhase01 {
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

  // Shared PBR Materials for Phase 01 Taiz Street
  const stoneWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.yemeniStoneMap,
      bumpMap: textures.yemeniStoneBump,
      bumpScale: 0.24,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const stuccoWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.taizStuccoMap,
      bumpMap: textures.taizStuccoBump,
      bumpScale: 0.18,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const basaltMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x45474a, roughness: 0.9, metalness: 0.04 })
  );
  const woodDoorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x563922, roughness: 0.76, metalness: 0.05 })
  );
  const alcoveDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x221f1c, roughness: 0.92 })
  );
  const gypsumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4f0e7, roughness: 0.68, metalness: 0.02 })
  );
  const curbWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.78 }));
  const curbBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.84 }));
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x998972, roughness: 0.94 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2f34, metalness: 0.72, roughness: 0.36 }));
  const aluMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xaab2b8, metalness: 0.8, roughness: 0.28 }));
  const shutterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rolledShutterTex,
      roughness: 0.52,
      metalness: 0.65,
    })
  );
  const windowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x162936,
      roughness: 0.09,
      metalness: 0.6,
      clearcoat: 1.0,
    })
  );
  const aoGroundMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0d0f0d,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  const domeGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1c633f, roughness: 0.35, metalness: 0.3 })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4a542, metalness: 0.82, roughness: 0.24 })
  );
  const medianSoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8db278,
      map: textures.highlandGroundMap,
      roughness: 0.92,
    })
  );
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5a4230, roughness: 0.95 }));
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x366937, roughness: 0.88 }));
  const foliageTopMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c8241, roughness: 0.86 }));
  const tankBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f5b8f, roughness: 0.45 }));
  const tankWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.5 }));
  const acMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc5c8cb, roughness: 0.62, metalness: 0.35 }));
  const qamariyaMats = [0xd48e2a, 0x2b8d63, 0x2d68a8, 0xa83b3b].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.22, roughness: 0.35 }))
  );

  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.16, 8.2, 8));
  const armGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.12, 0.12));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.16, 0.32));
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 8));
  const tankGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.38, 10));
  const acGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.54, 0.42));
  const dishGeo = trackGeo(new THREE.ConeGeometry(0.55, 0.22, 10, 1, true));
  const qamGeo = trackGeo(new THREE.CircleGeometry(0.5, 10, 0, Math.PI));
  const medianTreeGeo = trackGeo(makeMedianTreeGeo());
  const medianTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.2, 2.7, 7));

  // 1. Pedestrian Zebra Crosswalks across Taiz Street dual carriageway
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
  const cwGeo = trackGeo(new THREE.PlaneGeometry(TAIZ_STREET_SPEC.carriagewayWidthM - 1.2, 4.4));
  cwGeo.rotateX(-Math.PI / 2);

  for (const cz of TAIZ_STREET_SPEC.crosswalkZ) {
    const cx = taizCenterXAtZ(cz);
    const cy = groundHeightAt(cx, cz) + 0.185;
    const cw = new THREE.Mesh(cwGeo, cwMat);
    cw.position.set(cx, cy, cz);
    cw.rotation.y = TAIZ_CORRIDOR_ROT_Y;
    group.add(cw);
  }

  // 2. Raised Central Landscaped Median ("الجزيرة الوسطية") with Alternating Black/White Curbs, Trees & Dual-Arm Streetlights
  const medianSpans: Array<[number, number]> = [
    [32, 68],
    [76, 114],
    [122, 158],
    [166, 224],
  ];
  for (const [zStart, zEnd] of medianSpans) {
    const len = zEnd - zStart;
    const zMid = (zStart + zEnd) * 0.5;
    const xMid = taizCenterXAtZ(zMid);
    const yMid = groundHeightAt(xMid, zMid);

    const medGroup = new THREE.Group();
    medGroup.position.set(xMid, yMid + 0.14, zMid);
    medGroup.rotation.y = TAIZ_CORRIDOR_ROT_Y;

    // AO shadow strip under median curbs
    const medAo = new THREE.Mesh(unitBox, aoGroundMat);
    medAo.scale.set(TAIZ_STREET_SPEC.medianWidthM + 0.7, 0.04, len + 0.7);
    medAo.position.y = 0.02;
    medGroup.add(medAo);

    // Alternating black/white painted Yemeni curb blocks along both edges
    const blockCount = Math.floor(len / 2.2);
    const bLen = len / blockCount;
    for (let i = 0; i < blockCount; i++) {
      const bz = -len * 0.5 + (i + 0.5) * bLen;
      const mat = i % 2 === 0 ? curbWhiteMat : curbBlackMat;
      for (const sx of [-1, 1]) {
        const curb = new THREE.Mesh(unitBox, mat);
        curb.scale.set(0.24, 0.34, bLen);
        curb.position.set(sx * (TAIZ_STREET_SPEC.medianWidthM * 0.5 - 0.12), 0.17, bz);
        medGroup.add(curb);
      }
    }

    // Inner planted median soil/grass bed
    const bed = new THREE.Mesh(unitBox, medianSoilMat);
    bed.scale.set(TAIZ_STREET_SPEC.medianWidthM - 0.44, 0.28, len - 0.3);
    bed.position.y = 0.14;
    bed.receiveShadow = true;
    medGroup.add(bed);

    // Dual-arm streetlight in center + organic trees flanking it
    const pole = new THREE.Mesh(poleGeo, darkSteelMat);
    pole.position.set(0, 4.2, 0);
    const arm = new THREE.Mesh(armGeo, darkSteelMat);
    arm.position.set(0, 8.2, 0);
    const lampL = new THREE.Mesh(lampHeadGeo, streetLampMat);
    lampL.position.set(-1.15, 8.08, 0);
    const lampR = lampL.clone();
    lampR.position.x = 1.15;
    medGroup.add(pole, arm, lampL, lampR);

    for (const tz of [-len * 0.3, len * 0.3]) {
      const trunk = new THREE.Mesh(medianTrunkGeo, trunkMat);
      trunk.position.set(0, 1.5, tz);
      const canopyMain = new THREE.Mesh(medianTreeGeo, foliageMat);
      canopyMain.scale.set(1.38, 1.12, 1.38);
      canopyMain.position.set(0, 3.15, tz);
      canopyMain.castShadow = !isSoftwareGl;
      const canopyTop = new THREE.Mesh(medianTreeGeo, foliageTopMat);
      canopyTop.scale.set(0.95, 0.78, 0.95);
      canopyTop.position.set(0.35, 3.72, tz - 0.25);
      const canopySide = new THREE.Mesh(medianTreeGeo, foliageMat);
      canopySide.scale.set(0.88, 0.72, 0.88);
      canopySide.position.set(-0.55, 3.05, tz + 0.38);
      medGroup.add(trunk, canopyMain, canopyTop, canopySide);
    }

    group.add(medGroup);
  }

  // Sidewalk steel/stone parking bollards along Phase 01 commercial frontages
  const bollardSpots: Array<[number, number, number]> = [];
  for (let z = 34; z <= 162; z += 12) {
    if (Math.abs(z - 72) < 4 || Math.abs(z - 118) < 4) continue;
    const cx = taizCenterXAtZ(z);
    bollardSpots.push([cx - 9.8, groundHeightAt(cx - 9.8, z) + 0.46, z]);
    bollardSpots.push([cx + 9.8, groundHeightAt(cx + 9.8, z) + 0.46, z]);
  }
  const bollards = new THREE.InstancedMesh(bollardGeo, curbWhiteMat, bollardSpots.length);
  const dummy = new THREE.Object3D();
  bollardSpots.forEach(([x, y, z], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollards.setMatrixAt(i, dummy.matrix);
  });
  group.add(bollards);

  // 3. Individual Bespoke Multi-LOD Buildings along Taiz Street Phase 01
  const buildTaizBuilding = (b: TaizPhase01Building, idx: number): THREE.LOD => {
    const lod = new THREE.LOD();
    const gy = groundHeightAt(b.x, b.z);
    lod.position.set(b.x, gy, b.z);
    lod.rotation.y = b.rotationY;

    const wallMat = b.facadeMaterial === 'yemeni_stone' ? stoneWallMat : stuccoWallMat;
    const awningMat = trackMat(new THREE.MeshStandardMaterial({ color: b.awningColor, roughness: 0.78 }));
    const signTex = makeCommercialSign(b.signBg, b.signAccent, idx);
    extraTex.push(signTex);
    const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
    const qMat = qamariyaMats[idx % qamariyaMats.length];

    // === LOD 0: Full Detailed Architectural Reconstruction (< 165m) ===
    const hi = new THREE.Group();

    // AO Grounding Skirt (physically anchors building into interlocking paver sidewalk!)
    const aoSkirt = new THREE.Mesh(unitBox, aoGroundMat);
    aoSkirt.scale.set(b.width + 1.8, 0.08, b.depth + 1.8);
    aoSkirt.position.y = 0.05;
    hi.add(aoSkirt);

    if (b.archetype === 'taiz_mosque_rahman') {
      // Jaami' Al-Rahman (جامع الرحمن – شارع تعز): Courtyard plinth, stone hall, hollow parapet roof, arched portico, dome & minaret
      const plinth = new THREE.Mesh(unitBox, basaltMat);
      plinth.scale.set(b.width + 2.6, 0.92, b.depth + 2.6);
      plinth.position.y = 0.46;
      const hall = new THREE.Mesh(unitBox, stoneWallMat);
      hall.scale.set(b.width, b.heightM, b.depth);
      hall.position.y = b.heightM * 0.5 + 0.8;
      hall.castShadow = !isSoftwareGl;
      hall.receiveShadow = true;

      // Hollow 4-wall cream gypsum parapet revealing recessed sandy mosque terrace
      const mRoofDeck = new THREE.Mesh(unitBox, roofMat);
      mRoofDeck.scale.set(b.width * 0.96, 0.32, b.depth * 0.96);
      mRoofDeck.position.y = b.heightM + 0.82;
      const mpT = 0.42;
      const mpH = 0.95;
      const mpY = b.heightM + 1.15;
      const mpF = new THREE.Mesh(unitBox, gypsumMat);
      mpF.scale.set(b.width + 0.6, mpH, mpT);
      mpF.position.set(0, mpY, b.depth * 0.5 + 0.08);
      const mpB = mpF.clone();
      mpB.position.z = -(b.depth * 0.5 + 0.08);
      const mpL = new THREE.Mesh(unitBox, gypsumMat);
      mpL.scale.set(mpT, mpH, b.depth + 0.6);
      mpL.position.set(-(b.width * 0.5 + 0.08), mpY, 0);
      const mpR = mpL.clone();
      mpR.position.x = b.width * 0.5 + 0.08;
      // Decorative mid-wall gypsum belt
      const mBelt = new THREE.Mesh(unitBox, gypsumMat);
      mBelt.scale.set(b.width + 0.35, 0.28, b.depth + 0.35);
      mBelt.position.y = 6.2;

      // Tall arched mosque windows with gypsum frames & Qamariya stained glass on ±X and front/back upper walls
      for (const sx of [-1, 1]) {
        for (const wz of [-6.0, -2.0, 2.0, 6.0]) {
          const wf = new THREE.Mesh(unitBox, gypsumMat);
          wf.scale.set(0.28, 2.45, 1.5);
          wf.position.set(sx * (b.width * 0.5 + 0.06), 4.2, wz);
          const wp = new THREE.Mesh(unitBox, windowGlassMat);
          wp.scale.set(0.22, 2.0, 1.12);
          wp.position.set(sx * (b.width * 0.5 + 0.14), 4.15, wz);
          const qm = new THREE.Mesh(qamGeo, qamariyaMats[1]);
          qm.rotation.y = sx * Math.PI * 0.5;
          qm.scale.set(1.15, 1.0, 1);
          qm.position.set(sx * (b.width * 0.5 + 0.2), 5.38, wz);
          // Upper clerestory row
          const uf = new THREE.Mesh(unitBox, gypsumMat);
          uf.scale.set(0.24, 1.45, 1.3);
          uf.position.set(sx * (b.width * 0.5 + 0.05), 8.2, wz);
          const up = new THREE.Mesh(unitBox, windowGlassMat);
          up.scale.set(0.18, 1.1, 0.96);
          up.position.set(sx * (b.width * 0.5 + 0.12), 8.2, wz);
          hi.add(wf, wp, qm, uf, up);
        }
      }
      // Front upper clerestory windows flanking the portico
      for (const wx of [-8.0, 8.0]) {
        const wf = new THREE.Mesh(unitBox, gypsumMat);
        wf.scale.set(1.5, 2.35, 0.28);
        wf.position.set(wx, 4.3, b.depth * 0.5 + 0.06);
        const wp = new THREE.Mesh(unitBox, windowGlassMat);
        wp.scale.set(1.12, 1.9, 0.22);
        wp.position.set(wx, 4.25, b.depth * 0.5 + 0.14);
        const qm = new THREE.Mesh(qamGeo, qamariyaMats[1]);
        qm.scale.set(1.12, 1.0, 1);
        qm.position.set(wx, 5.42, b.depth * 0.5 + 0.22);
        hi.add(wf, wp, qm);
      }

      // Authentic Triple-Arched Cream Gypsum Entrance Portico facing Taiz Street (+Z local)
      const porticoRoof = new THREE.Mesh(unitBox, gypsumMat);
      porticoRoof.scale.set(12.2, 0.65, 3.0);
      porticoRoof.position.set(0, 6.25, b.depth * 0.5 + 1.35);
      const porticoTrim = new THREE.Mesh(unitBox, domeGreenMat);
      porticoTrim.scale.set(12.4, 0.26, 3.15);
      porticoTrim.position.set(0, 6.66, b.depth * 0.5 + 1.35);
      const porticoBack = new THREE.Mesh(unitBox, stoneWallMat);
      porticoBack.scale.set(11.6, 5.2, 0.45);
      porticoBack.position.set(0, 3.4, b.depth * 0.5 + 0.12);
      const porticoStep = new THREE.Mesh(unitBox, gypsumMat);
      porticoStep.scale.set(12.6, 0.42, 3.4);
      porticoStep.position.set(0, 0.92, b.depth * 0.5 + 1.5);
      hi.add(porticoRoof, porticoTrim, porticoBack, porticoStep);

      // Four cream gypsum arcade columns separating the 3 recessed arched bays
      for (const px of [-5.5, -1.85, 1.85, 5.5]) {
        const col = new THREE.Mesh(unitBox, gypsumMat);
        col.scale.set(0.68, 5.15, 0.72);
        col.position.set(px, 3.55, b.depth * 0.5 + 2.48);
        const sideWall = new THREE.Mesh(unitBox, gypsumMat);
        if (Math.abs(px) > 5) {
          sideWall.scale.set(0.55, 5.15, 2.55);
          sideWall.position.set(px, 3.55, b.depth * 0.5 + 1.3);
          hi.add(sideWall);
        }
        hi.add(col);
      }
      // Three recessed wooden mosque doors + gypsum arch spandrels + emerald Qamariya fanlights
      for (const ax of [-3.68, 0, 3.68]) {
        const spandrel = new THREE.Mesh(unitBox, gypsumMat);
        spandrel.scale.set(3.0, 1.45, 0.65);
        spandrel.position.set(ax, 5.4, b.depth * 0.5 + 2.46);
        const alcove = new THREE.Mesh(unitBox, alcoveDarkMat);
        alcove.scale.set(2.3, 3.85, 0.35);
        alcove.position.set(ax, 2.95, b.depth * 0.5 + 0.35);
        const door = new THREE.Mesh(unitBox, woodDoorMat);
        door.scale.set(1.85, 3.25, 0.2);
        door.position.set(ax, 2.75, b.depth * 0.5 + 0.45);
        const qam = new THREE.Mesh(qamGeo, qamariyaMats[1]);
        qam.scale.set(1.85, 1.35, 1);
        qam.position.set(ax, 4.72, b.depth * 0.5 + 2.82);
        hi.add(spandrel, alcove, door, qam);
      }

      // Signboard mounted cleanly on the upper frieze ABOVE the triple-arched portico
      const sign = new THREE.Mesh(unitBox, signMat);
      sign.scale.set(9.4, 1.25, 0.24);
      sign.position.set(0, 7.62, b.depth * 0.5 + 0.32);
      hi.add(sign);

      // Octagonal drum + ribbed emerald dome + brass crescent spire
      const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.6, 5.9, 2.4, 8)), gypsumMat);
      drum.position.set(0, b.heightM + 1.9, 0);
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(5.7, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        domeGreenMat
      );
      dome.position.set(0, b.heightM + 2.9, 0);
      const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.18, 2.9, 8)), goldMat);
      spire.position.set(0, b.heightM + 9.2, 0);

      // Tall Square-to-Octagonal Yemeni Minaret facing front corner
      const mx = b.width * 0.36;
      const mz = b.depth * 0.36;
      const mBase = new THREE.Mesh(unitBox, stoneWallMat);
      mBase.scale.set(3.8, 11, 3.8);
      mBase.position.set(mx, 5.8, mz);
      const mShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.9, 13.5, 8)), gypsumMat);
      mShaft.position.set(mx, 17.8, mz);
      mShaft.castShadow = !isSoftwareGl;
      const mBalc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.25, 1.85, 0.72, 8)), stoneWallMat);
      mBalc.position.set(mx, 24.4, mz);
      const mCrown = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(1.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        domeGreenMat
      );
      mCrown.position.set(mx, 28.1, mz);
      const mSpire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.12, 2.2, 6)), goldMat);
      mSpire.position.set(mx, 30.2, mz);
      const mTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.35, 1.5, 3.6, 12)), gypsumMat);
      mTop.position.set(mx, 26.4, mz);

      hi.add(plinth, hall, mBelt, mRoofDeck, mpF, mpB, mpL, mpR, drum, dome, spire, mBase, mShaft, mBalc, mTop, mCrown, mSpire);
    } else {
      // Commercial / Mixed-Use Taiz Street Block (Stone or Stucco)
      const plinth = new THREE.Mesh(unitBox, basaltMat);
      plinth.scale.set(b.width + 0.3, 1.4, b.depth + 0.3);
      plinth.position.y = 0.7;

      const body = new THREE.Mesh(unitBox, wallMat);
      body.scale.set(b.width, b.heightM, b.depth);
      body.position.y = b.heightM * 0.5;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = true;
      hi.add(plinth, body);

      // Ground-floor frontage facing Taiz Street (+Z local)
      const shopCount = Math.max(2, Math.floor(b.width / 4.8));
      const bayW = (b.width - 1.2) / shopCount;
      for (let si = 0; si < shopCount; si++) {
        const sx = -b.width * 0.5 + 0.6 + (si + 0.5) * bayW;
        if (b.hasGlassArcade) {
          // Modern retail mall curtain glass bay + aluminum mullions
          const glass = new THREE.Mesh(unitBox, windowGlassMat);
          glass.scale.set(bayW - 0.55, 3.4, 0.18);
          glass.position.set(sx, 1.85, b.depth * 0.5 + 0.08);
          const mullion = new THREE.Mesh(unitBox, aluMat);
          mullion.scale.set(0.14, 3.6, 0.28);
          mullion.position.set(sx - bayW * 0.5 + 0.1, 1.9, b.depth * 0.5 + 0.1);
          hi.add(glass, mullion);
        } else {
          // Authentic rolled steel shop shutter + stone pilasters
          const shut = new THREE.Mesh(unitBox, shutterMat);
          shut.scale.set(bayW - 0.75, 2.95, 0.18);
          shut.position.set(sx, 1.65, b.depth * 0.5 + 0.07);
          const col = new THREE.Mesh(unitBox, gypsumMat);
          col.scale.set(0.42, 3.6, 0.42);
          col.position.set(sx - bayW * 0.5 + 0.1, 1.8, b.depth * 0.5 + 0.12);
          hi.add(shut, col);
        }
      }

      // Ground-floor angled shopfront awning + bold crisp signboard fascia
      const awning = new THREE.Mesh(unitBox, awningMat);
      awning.scale.set(b.width + 0.6, 0.2, 2.2);
      awning.position.set(0, 3.55, b.depth * 0.5 + 0.98);
      awning.rotation.x = 0.22;
      const sign = new THREE.Mesh(unitBox, signMat);
      sign.scale.set(b.width * 0.88, 1.05, 0.24);
      sign.position.set(0, 4.25, b.depth * 0.5 + 0.16);
      hi.add(awning, sign);

      // Floor cornice belts, recessed windows, Qamariya fanlights, balconies, and AC units
      const floorH = b.heightM / b.floors;
      const winCount = Math.max(3, Math.floor(b.width / 3.4));
      for (let f = 1; f < b.floors; f++) {
        const fy = (f + 0.5) * floorH;
        const belt = new THREE.Mesh(unitBox, gypsumMat);
        belt.scale.set(b.width + 0.36, 0.24, b.depth + 0.36);
        belt.position.y = f * floorH;
        hi.add(belt);

        for (let wi = 0; wi < winCount; wi++) {
          const wx = ((wi + 0.5) / winCount - 0.5) * (b.width - 1.8);
          const frame = new THREE.Mesh(unitBox, gypsumMat);
          frame.scale.set(1.22, 1.48, 0.24);
          frame.position.set(wx, fy, b.depth * 0.5 + 0.04);
          const pane = new THREE.Mesh(unitBox, windowGlassMat);
          pane.scale.set(0.96, 1.24, 0.18);
          pane.position.set(wx, fy, b.depth * 0.5 + 0.1);
          hi.add(frame, pane);

          if (b.facadeMaterial === 'yemeni_stone' || b.hasGlassArcade) {
            const qam = new THREE.Mesh(qamGeo, qMat);
            qam.position.set(wx, fy + 0.84, b.depth * 0.5 + 0.18);
            hi.add(qam);
          }
          // Back wall framed windows so every viewing angle reads crisp
          if (wi % 2 === 0) {
            const bf = new THREE.Mesh(unitBox, gypsumMat);
            bf.scale.set(1.18, 1.4, 0.22);
            bf.position.set(wx, fy, -(b.depth * 0.5 + 0.04));
            const bp = new THREE.Mesh(unitBox, windowGlassMat);
            bp.scale.set(0.92, 1.15, 0.18);
            bp.position.set(wx, fy, -(b.depth * 0.5 + 0.1));
            hi.add(bf, bp);
          }
        }

        // ±X side-wall framed gypsum windows so aerial & diagonal views never see blank slabs
        const sideWinCount = Math.max(2, Math.floor(b.depth / 4.2));
        for (const sx of [-1, 1]) {
          for (let swi = 0; swi < sideWinCount; swi++) {
            const wz = ((swi + 0.5) / sideWinCount - 0.5) * (b.depth - 2.4);
            const sf = new THREE.Mesh(unitBox, gypsumMat);
            sf.scale.set(0.22, 1.4, 1.18);
            sf.position.set(sx * (b.width * 0.5 + 0.04), fy, wz);
            const sp = new THREE.Mesh(unitBox, windowGlassMat);
            sp.scale.set(0.18, 1.15, 0.92);
            sp.position.set(sx * (b.width * 0.5 + 0.1), fy, wz);
            hi.add(sf, sp);
          }
        }

        // Cantilevered concrete balconies with steel railings on alternating floors
        if (b.hasBalconies && f >= 1 && f % 2 === 1) {
          const bx = (f + idx) % 2 === 0 ? -b.width * 0.22 : b.width * 0.22;
          const slab = new THREE.Mesh(unitBox, gypsumMat);
          slab.scale.set(3.4, 0.22, 1.35);
          slab.position.set(bx, f * floorH + 0.18, b.depth * 0.5 + 0.65);
          const railTop = new THREE.Mesh(unitBox, darkSteelMat);
          railTop.scale.set(3.35, 0.08, 0.08);
          railTop.position.set(bx, f * floorH + 1.12, b.depth * 0.5 + 1.28);
          for (let ri = -3; ri <= 3; ri++) {
            const bar = new THREE.Mesh(unitBox, darkSteelMat);
            bar.scale.set(0.05, 0.9, 0.05);
            bar.position.set(bx + ri * 0.48, f * floorH + 0.68, b.depth * 0.5 + 1.28);
            hi.add(bar);
          }
          hi.add(slab, railTop);
        }

        // Wall-mounted AC condenser boxes
        if (b.hasAcUnits && f === 1) {
          const ac = new THREE.Mesh(acGeo, acMat);
          ac.position.set(b.width * 0.38, f * floorH + 0.6, b.depth * 0.5 + 0.26);
          hi.add(ac);
        }
      }

      // Vertical rainwater drainpipe on building corner
      const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, b.heightM, 6)), aluMat);
      pipe.position.set(b.width * 0.48, b.heightM * 0.5, b.depth * 0.5 + 0.12);
      hi.add(pipe);

      // Hollow 4-wall parapet rooftop revealing warm sandy terrace + water tanks + stair bulkhead + dish
      const roof = new THREE.Mesh(unitBox, roofMat);
      roof.scale.set(b.width * 0.96, 0.28, b.depth * 0.96);
      roof.position.y = b.heightM + 0.12;
      const pT = 0.34;
      const pH = 0.78;
      const pY = b.heightM + pH * 0.5;
      const pF = new THREE.Mesh(unitBox, gypsumMat);
      pF.scale.set(b.width + 0.44, pH, pT);
      pF.position.set(0, pY, b.depth * 0.5 + 0.05);
      const pB = pF.clone();
      pB.position.z = -(b.depth * 0.5 + 0.05);
      const pL = new THREE.Mesh(unitBox, gypsumMat);
      pL.scale.set(pT, pH, b.depth + 0.44);
      pL.position.set(-(b.width * 0.5 + 0.05), pY, 0);
      const pR = pL.clone();
      pR.position.x = b.width * 0.5 + 0.05;
      hi.add(roof, pF, pB, pL, pR);

      if (b.hasRooftopTanks) {
        const stair = new THREE.Mesh(unitBox, wallMat);
        stair.scale.set(2.8, 2.3, 2.8);
        stair.position.set(-b.width * 0.24, b.heightM + 1.15, -b.depth * 0.2);
        const tankA = new THREE.Mesh(tankGeo, idx % 2 === 0 ? tankBlueMat : tankWhiteMat);
        tankA.position.set(b.width * 0.22, b.heightM + 0.85, b.depth * 0.15);
        const tankB = new THREE.Mesh(tankGeo, tankWhiteMat);
        tankB.position.set(b.width * 0.22 - 1.55, b.heightM + 0.85, b.depth * 0.15);
        hi.add(stair, tankA, tankB);
      }
      if (b.hasSatelliteDish) {
        const dish = new THREE.Mesh(dishGeo, tankWhiteMat);
        dish.position.set(0.5, b.heightM + 1.35, -b.depth * 0.25);
        dish.rotation.x = Math.PI * 0.65;
        hi.add(dish);
      }
    }

    // === LOD 1: Lightweight Distant Proxy Mesh (>= 165m) ===
    const low = new THREE.Group();
    const proxy = new THREE.Mesh(unitBox, wallMat);
    proxy.scale.set(b.width, b.heightM, b.depth);
    proxy.position.y = b.heightM * 0.5;
    const proxyRoof = new THREE.Mesh(unitBox, gypsumMat);
    proxyRoof.scale.set(b.width + 0.35, 0.55, b.depth + 0.35);
    proxyRoof.position.y = b.heightM + 0.25;
    low.add(proxy, proxyRoof);

    lod.addLevel(hi, 0);
    lod.addLevel(low, 165);
    return lod;
  };

  TAIZ_STREET_PHASE01_BUILDINGS.forEach((b, idx) => {
    group.add(buildTaizBuilding(b, idx));
  });

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      extraTex.forEach((t) => t.dispose());
    },
  };
}
