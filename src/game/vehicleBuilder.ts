import * as THREE from 'three';
import type { VehicleSpec } from './types';

export interface BuiltVehicle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Mesh[];
  steeringWheel: THREE.Group;
  brakeLightsMat: THREE.MeshStandardMaterial;
  headlightsMat: THREE.MeshStandardMaterial;
  headlightBeamL: THREE.SpotLight | null;
  paintMat: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

function makeLowerSuvHull(l: number, chassisH: number): THREE.ExtrudeGeometry {
  // Sculpted lower body hull stopping cleanly at the window beltline so the greenhouse & cockpit are genuinely open!
  const hl = l * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hl + 0.12, 0.0); // front lower lip
  shape.lineTo(hl - 0.1, 0.0); // rear lower lip
  shape.quadraticCurveTo(hl, 0.04, hl, 0.24); // rear bumper corner
  shape.lineTo(hl, chassisH + 0.06); // rear tailgate beltline
  shape.lineTo(-0.98, chassisH + 0.06); // flat door beltline
  shape.lineTo(-hl + 0.26, chassisH + 0.02); // sculpted long Land Cruiser hood
  shape.quadraticCurveTo(-hl, chassisH - 0.06, -hl, 0.22); // rounded front nose
  shape.quadraticCurveTo(-hl, 0.02, -hl + 0.12, 0.0);

  return new THREE.ExtrudeGeometry(shape, {
    depth: 1.68,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.09,
    bevelThickness: 0.09,
  });
}

function makeLowerSedanHull(l: number, chassisH: number): THREE.ExtrudeGeometry {
  const hl = l * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hl + 0.1, 0.0);
  shape.lineTo(hl - 0.1, 0.0);
  shape.quadraticCurveTo(hl, 0.05, hl, 0.24);
  shape.lineTo(hl - 0.04, chassisH + 0.06);
  shape.lineTo(-hl + 0.22, chassisH + 0.02);
  shape.quadraticCurveTo(-hl, chassisH - 0.08, -hl, 0.2);
  shape.closePath();

  return new THREE.ExtrudeGeometry(shape, {
    depth: 1.54,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
}

function buildMultiSpokeWheel(
  wr: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  rotorMat: THREE.Material,
  caliperMat: THREE.Material
): THREE.Mesh {
  const tireGeo = new THREE.CylinderGeometry(wr, wr, width, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const wheel = new THREE.Mesh(tireGeo, tireMat);

  // Outer alloy barrel lip
  const barrelGeo = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, width + 0.02, 24);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  wheel.add(barrel);

  // Dark recessed inner dish behind spokes so wheel has real 3D depth
  const dishGeo = new THREE.CylinderGeometry(wr * 0.54, wr * 0.54, width + 0.03, 20);
  dishGeo.rotateZ(Math.PI / 2);
  const dish = new THREE.Mesh(dishGeo, rotorMat);
  wheel.add(dish);

  // 6 sculpted alloy spokes (iconic Land Cruiser 2006 GXR rim!)
  const spokeGeo = new THREE.BoxGeometry(width + 0.045, wr * 0.96, 0.068);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }
  // Center hub cap + lug detail
  const hubGeo = new THREE.CylinderGeometry(wr * 0.19, wr * 0.19, width + 0.065, 14);
  hubGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, rimMat));

  // Subtle brake caliper hint
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.14), caliperMat);
  caliper.position.set(0, wr * 0.18, -wr * 0.25);
  wheel.add(caliper);

  return wheel;
}

export function buildVehicleModel(
  spec: VehicleSpec,
  colorHex: string,
  contactShadowTex: THREE.CanvasTexture,
  dashboardTex: THREE.CanvasTexture,
  isPlayer: boolean,
  isSoftwareGl: boolean,
  woodGrainTex?: THREE.CanvasTexture
): BuiltVehicle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Automotive multi-layer clearcoat metallic PBR paint
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorHex),
      metalness: 0.48,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.9,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.accentColor),
      metalness: 0.35,
      roughness: 0.32,
      clearcoat: 0.6,
    })
  );
  const trimDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1d20,
      metalness: 0.15,
      roughness: 0.78,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6eaed,
      metalness: 0.95,
      roughness: 0.12,
    })
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a04e,
      metalness: 0.85,
      roughness: 0.22,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x203848,
      metalness: 0.25,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: isPlayer ? 0.34 : 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const darkWindowMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x12222d,
      metalness: 0.45,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: isPlayer,
      opacity: isPlayer ? 0.42 : 1.0,
      depthWrite: !isPlayer,
      side: THREE.DoubleSide,
    })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161719,
      roughness: 0.93,
      metalness: 0.03,
    })
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d5da,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4046,
      metalness: 0.7,
      roughness: 0.45,
    })
  );
  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8e2420,
      metalness: 0.3,
      roughness: 0.42,
    })
  );
  const headlightsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      emissive: 0xffe9b5,
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.2,
    })
  );
  const amberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97d1e,
      emissive: 0xba5e0e,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    })
  );
  const brakeLightsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991616,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.28,
      roughness: 0.16,
    })
  );
  const interiorLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a342c, // classic warm beige/grey Land Cruiser 2006 leather
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const woodMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: woodGrainTex ? 0xffffff : 0x5c3018,
      map: woodGrainTex || null,
      roughness: 0.24,
      clearcoat: 0.9,
    })
  );
  const consoleWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: woodGrainTex ? 0xa58468 : 0x452512,
      map: woodGrainTex || null,
      roughness: 0.72,
      metalness: 0.04,
    })
  );

  const w = spec.width;
  const l = spec.length;
  const wr = spec.wheelRadius;
  const clearance = wr * 0.9;
  const chassisH = spec.bodyStyle === 'truck' ? 0.62 : spec.bodyStyle === 'suv' ? 0.68 : 0.52;

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(w * 1.56, l * 1.28)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.05;
  root.add(shadowPlane);

  // Sculpted Primary Body Silhouette with GENUINE OPEN 3D GREENHOUSE
  if (spec.bodyStyle === 'suv') {
    // Lower sculpted Land Cruiser 2006 / 2024 GXR body hull (stops at beltline so interior is open & visible!)
    const suvGeo = trackGeo(makeLowerSuvHull(l, chassisH));
    suvGeo.translate(0, 0, -0.84);
    suvGeo.rotateY(-Math.PI / 2); // Align profile forward (-Z)
    const bodyMesh = new THREE.Mesh(suvGeo, paintMat);
    bodyMesh.position.y = clearance;
    bodyMesh.castShadow = !isSoftwareGl;
    bodyMesh.receiveShadow = true;
    bodyGroup.add(bodyMesh);

    // Subtle hood power bulge
    const hoodDome = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.56, 0.06, l * 0.25)), paintMat);
    hoodDome.position.set(0, clearance + chassisH + 0.14, -l * 0.32);
    bodyGroup.add(hoodDome);

    // Lower cladding & side running boards (sidesteps!)
    const cladding = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.02, 0.26, l * 0.6)), accentMat);
    cladding.position.set(0, clearance + 0.24, 0.04);
    const stepL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.07, spec.wheelBase - 0.85)), trimDarkMat);
    stepL.position.set(-w * 0.49, clearance + 0.02, 0.0);
    const stepR = stepL.clone();
    stepR.position.x = w * 0.49;
    bodyGroup.add(cladding, stepL, stepR);

    // Iconic Gold/Chrome GXR Pinstripe Moulding along doors
    const gxrStripL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.045, l * 0.58)), goldTrimMat);
    gxrStripL.position.set(-w * 0.475, clearance + 0.52, 0.06);
    const gxrStripR = gxrStripL.clone();
    gxrStripR.position.x = w * 0.475;
    bodyGroup.add(gxrStripL, gxrStripR);

    // Door handles
    const handleGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.045, 0.18));
    [-1, 1].forEach((sx) => {
      [-0.25, 0.72].forEach((hz) => {
        const hMesh = new THREE.Mesh(handleGeo, chromeMat);
        hMesh.position.set(sx * (w * 0.478), clearance + chassisH - 0.04, hz);
        bodyGroup.add(hMesh);
      });
    });

    // Flared Wheel Arch Fenders
    const archGeo = trackGeo(new THREE.TorusGeometry(wr + 0.09, 0.085, 10, 22, Math.PI));
    archGeo.rotateY(Math.PI / 2);
    const archPos: Array<[number, number]> = [
      [-w * 0.465, -spec.wheelBase * 0.5],
      [w * 0.465, -spec.wheelBase * 0.5],
      [-w * 0.465, spec.wheelBase * 0.5],
      [w * 0.465, spec.wheelBase * 0.5],
    ];
    archPos.forEach(([ax, az]) => {
      const arch = new THREE.Mesh(archGeo, accentMat);
      arch.position.set(ax, wr + 0.02, az);
      bodyGroup.add(arch);
    });

    // OPEN GREENHOUSE: A, B, C, D pillars + Roof cap + Clear tinted glass panes
    const beltY = clearance + chassisH + 0.13;
    const roofY = clearance + chassisH + 0.82;
    const ghH = roofY - beltY;
    const halfGhW = w * 0.42;

    // Angled A-pillars (windshield sides)
    const aPillarGeo = trackGeo(new THREE.BoxGeometry(0.11, ghH * 1.18, 0.12));
    [-halfGhW, halfGhW].forEach((px) => {
      const aP = new THREE.Mesh(aPillarGeo, paintMat);
      aP.position.set(px, beltY + ghH * 0.5, -0.78);
      aP.rotation.x = 0.52;
      bodyGroup.add(aP);
    });

    // B-pillars (gloss black) & C-pillars (body color) & thick D-pillars (sculpted Land Cruiser tail)
    const bPillarGeo = trackGeo(new THREE.BoxGeometry(0.08, ghH, 0.13));
    const cPillarGeo = trackGeo(new THREE.BoxGeometry(0.09, ghH, 0.16));
    const dPillarGeo = trackGeo(new THREE.BoxGeometry(0.11, ghH, 0.32));
    [-halfGhW, halfGhW].forEach((px) => {
      const bP = new THREE.Mesh(bPillarGeo, trimDarkMat);
      bP.position.set(px, beltY + ghH * 0.5, 0.05);
      const cP = new THREE.Mesh(cPillarGeo, paintMat);
      cP.position.set(px, beltY + ghH * 0.5, 1.05);
      const dP = new THREE.Mesh(dPillarGeo, paintMat);
      dP.position.set(px, beltY + ghH * 0.5, l * 0.45);
      dP.rotation.x = -0.14;
      bodyGroup.add(bP, cP, dP);
    });

    // Upper window drip frames
    const frameRailGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.08, l * 0.62));
    [-halfGhW, halfGhW].forEach((px) => {
      const fr = new THREE.Mesh(frameRailGeo, paintMat);
      fr.position.set(px, roofY - 0.03, 0.72);
      bodyGroup.add(fr);
    });

    // Sculpted Roof Cap + subtle sunroof insert + Rear Spoiler + Luggage Rails
    const roofCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.87, 0.09, l * 0.61)), paintMat);
    roofCap.position.set(0, roofY, 0.72);
    roofCap.castShadow = !isSoftwareGl;
    const sunroof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.46, 0.03, 0.68)), darkWindowMat);
    sunroof.position.set(0, roofY + 0.045, 0.08);
    const spoiler = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 0.08, 0.34)), paintMat);
    spoiler.position.set(0, roofY + 0.02, l * 0.47);
    const railL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.07, l * 0.52)), trimDarkMat);
    railL.position.set(-w * 0.34, roofY + 0.08, 0.78);
    const railR = railL.clone();
    railR.position.x = w * 0.34;
    const crossA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.68, 0.035, 0.07)), trimDarkMat);
    crossA.position.set(0, roofY + 0.1, 0.38);
    const crossB = crossA.clone();
    crossB.position.z = 1.25;
    bodyGroup.add(roofCap, sunroof, spoiler, railL, railR, crossA, crossB);

    // Crystal-clear Tinted Glass Panes (Front, Rear, Side)
    const sideGlassGeo = trackGeo(new THREE.PlaneGeometry(l * 0.57, ghH * 0.94));
    [-halfGhW, halfGhW].forEach((px, idx) => {
      const sg = new THREE.Mesh(sideGlassGeo, glassMat);
      sg.rotation.y = idx === 0 ? -Math.PI / 2 : Math.PI / 2;
      sg.position.set(px + (idx === 0 ? -0.01 : 0.01), beltY + ghH * 0.5, 0.78);
      sg.renderOrder = 2;
      bodyGroup.add(sg);
    });
    const fWin = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 0.79, ghH * 1.12)), glassMat);
    fWin.position.set(0, beltY + ghH * 0.5, -0.78);
    fWin.rotation.x = -0.52;
    fWin.renderOrder = 2;
    const rWin = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 0.76, ghH * 0.96)), glassMat);
    rWin.position.set(0, beltY + ghH * 0.5, l * 0.46);
    rWin.rotation.x = 0.14;
    rWin.renderOrder = 2;
    bodyGroup.add(fWin, rWin);

    // Rear hard-shell Spare Tire Cover mounted FLUSH against tailgate
    const spareBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(wr * 0.84, wr * 0.84, 0.24, 28)), paintMat);
    spareBase.rotation.x = Math.PI / 2;
    spareBase.position.set(0.02, clearance + chassisH * 0.68, l * 0.52 + 0.06);
    const spareRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(wr * 0.84, 0.04, 10, 28)), chromeMat);
    spareRing.position.set(0.02, clearance + chassisH * 0.68, l * 0.52 + 0.18);
    const spareBadge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.04)), goldTrimMat);
    spareBadge.position.set(0.02, clearance + chassisH * 0.68, l * 0.52 + 0.2);
    bodyGroup.add(spareBase, spareRing, spareBadge);

    // Flush Chrome Rear Tailgate Handle + Yemeni License Plate + Bumper (outside bevel +0.09)
    const tailChrome = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.07, 0.04)), chromeMat);
    tailChrome.position.set(0, clearance + chassisH + 0.02, l * 0.5 + 0.08);
    const plate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.52, 0.13, 0.04)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf0ebe0, roughness: 0.4 }))
    );
    plate.position.set(-w * 0.27, clearance + 0.36, l * 0.5 + 0.085);
    const rearBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.04, 0.24, 0.24)), accentMat);
    rearBumper.position.set(0, clearance + 0.1, l * 0.5 - 0.02);
    bodyGroup.add(tailChrome, plate, rearBumper);

    // Flush Front Bumper, Chrome Vertical Multi-Slat Grille & Embedded Fog Lamps (matched to bevel -l*0.5 - 0.09)
    const frontBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.05, 0.26, 0.26)), accentMat);
    frontBumper.position.set(0, clearance + 0.12, -l * 0.5 + 0.02);
    const skidPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.46, 0.11, 0.08)), chromeMat);
    skidPlate.position.set(0, clearance + 0.03, -l * 0.5 - 0.09);
    const grilleFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.48, 0.32, 0.07)), chromeMat);
    grilleFrame.position.set(0, clearance + 0.48, -l * 0.5 - 0.068);
    const grilleDark = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.42, 0.25, 0.08)), trimDarkMat);
    grilleDark.position.set(0, clearance + 0.48, -l * 0.5 - 0.074);
    bodyGroup.add(frontBumper, skidPlate, grilleFrame, grilleDark);
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.25, 0.09)), chromeMat);
      slat.position.set(s * 0.16, clearance + 0.48, -l * 0.5 - 0.079);
      bodyGroup.add(slat);
    }
    // Fog lamps embedded cleanly flush on front bumper face
    const fogGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 14));
    fogGeo.rotateX(Math.PI / 2);
    const fogL = new THREE.Mesh(fogGeo, headlightsMat);
    fogL.position.set(-w * 0.33, clearance + 0.12, -l * 0.5 - 0.098);
    const fogR = fogL.clone();
    fogR.position.x = w * 0.33;
    bodyGroup.add(fogL, fogR);
  } else if (spec.bodyStyle === 'sedan' || spec.bodyStyle === 'taxi') {
    const sedGeo = trackGeo(makeLowerSedanHull(l, chassisH));
    sedGeo.translate(0, 0, -0.77);
    sedGeo.rotateY(-Math.PI / 2);
    const bodyMesh = new THREE.Mesh(sedGeo, paintMat);
    bodyMesh.position.y = clearance;
    bodyMesh.castShadow = !isSoftwareGl;
    bodyMesh.receiveShadow = true;
    bodyGroup.add(bodyMesh);

    const roofCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.78, 0.08, l * 0.44)), paintMat);
    roofCap.position.set(0, clearance + chassisH + 0.58, 0.08);
    const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.8, 0.46, l * 0.44)), glassMat);
    glassBand.position.set(0, clearance + chassisH + 0.32, 0.08);
    bodyGroup.add(roofCap, glassBand);

    if (spec.bodyStyle === 'taxi') {
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.02, 0.1, l * 0.94)), accentMat);
      stripe.position.set(0, clearance + 0.34, 0);
      const sign = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.56, 0.17, 0.22)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd25a, emissiveIntensity: 0.75 }))
      );
      sign.position.set(0, clearance + chassisH + 0.7, 0.05);
      bodyGroup.add(stripe, sign);
    }
  } else if (spec.bodyStyle === 'pickup') {
    // Hilux double cab + bed + roll bar
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.92, chassisH, l)), paintMat);
    cab.position.y = clearance + chassisH * 0.5;
    cab.castShadow = !isSoftwareGl;
    const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.86, 0.62, l * 0.42)), paintMat);
    upper.position.set(0, clearance + chassisH + 0.3, -l * 0.06);
    const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.88, 0.44, l * 0.38)), darkWindowMat);
    glass.position.set(0, clearance + chassisH + 0.3, -l * 0.06);
    const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.84, 0.14, l * 0.38)), trimDarkMat);
    bed.position.set(0, clearance + chassisH + 0.02, l * 0.3);
    const rollBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.8, 0.52, 0.09)), chromeMat);
    rollBar.position.set(0, clearance + chassisH + 0.28, l * 0.18);
    bodyGroup.add(cab, upper, glass, bed, rollBar);
  } else if (spec.bodyStyle === 'minibus') {
    const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, chassisH + 0.2, l)), paintMat);
    lower.position.y = clearance + (chassisH + 0.2) * 0.5;
    const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.96, 0.88, l * 0.94)), paintMat);
    upper.position.y = clearance + chassisH + 0.62;
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.03, 0.22, l * 0.98)), accentMat);
    stripe.position.y = clearance + 0.48;
    const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.98, 0.48, l * 0.86)), darkWindowMat);
    glass.position.y = clearance + chassisH + 0.68;
    bodyGroup.add(lower, upper, stripe, glass);
  } else {
    // Cargo truck
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 0.42, l)), trimDarkMat);
    frame.position.y = clearance + 0.21;
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.92, 1.48, l * 0.28)), paintMat);
    cab.position.set(0, clearance + 0.94, -l * 0.34);
    const ws = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.86, 0.58, 0.08)), darkWindowMat);
    ws.position.set(0, clearance + 1.15, -l * 0.485);
    const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 1.85, l * 0.66)), accentMat);
    box.position.set(0, clearance + 1.24, l * 0.16);
    bodyGroup.add(frame, cab, ws, box);
  }

  // Headlight & Split Taillight Clusters + Amber Corner Indicators (flush OUTSIDE bevel skin!)
  const hlGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.2, 0.06));
  const hlL = new THREE.Mesh(hlGeo, headlightsMat);
  hlL.position.set(-w * 0.31, clearance + 0.46, -l * 0.5 - 0.072);
  const hlR = hlL.clone();
  hlR.position.x = w * 0.31;
  const ambGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.19, 0.08));
  const ambL = new THREE.Mesh(ambGeo, amberMat);
  ambL.position.set(-w * 0.425, clearance + 0.46, -l * 0.5 - 0.052);
  const ambR = ambL.clone();
  ambR.position.x = w * 0.425;
  bodyGroup.add(hlL, hlR, ambL, ambR);

  const tlGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.24, 0.06));
  const tlL = new THREE.Mesh(tlGeo, brakeLightsMat);
  tlL.position.set(-w * 0.33, clearance + 0.52, l * 0.5 + 0.078);
  const tlR = tlL.clone();
  tlR.position.x = w * 0.33;
  const tlRev = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.07, 0.07)), headlightsMat);
  tlRev.position.set(-w * 0.33, clearance + 0.43, l * 0.5 + 0.082);
  const tlRevR = tlRev.clone();
  tlRevR.position.x = w * 0.33;
  bodyGroup.add(tlL, tlR, tlRev, tlRevR);

  // Chrome Side Mirrors with mounting stalk
  const mGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.13, 0.12));
  const mL = new THREE.Mesh(mGeo, chromeMat);
  mL.position.set(-w * 0.54, clearance + chassisH + 0.24, -l * 0.14);
  const mR = mL.clone();
  mR.position.x = w * 0.54;
  bodyGroup.add(mL, mR);

  // Exhaust Pipe tucked cleanly under rear bumper
  const exhaust = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 12)), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(w * 0.32, clearance + 0.01, l * 0.44);
  bodyGroup.add(exhaust);

  // Full 3D Cockpit Interior (Dark leather dash pad, mahogany wood-grain center stack, Optitron gauges, 5-speed + 4WD levers!)
  // NOTE: makeLowerSuvHull/SedanHull bevelSize = 0.09 puts hull top at clearance + chassisH + 0.15; keep cabin trim cleanly above it!
  const dashZ = spec.bodyStyle === 'truck' ? -l * 0.38 : spec.bodyStyle === 'minibus' ? -l * 0.32 : -0.68;
  const dashY = clearance + chassisH + 0.23;
  const cabinDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d1b18, roughness: 0.9, metalness: 0.03 }));
  const cabinTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b2723, roughness: 0.85, metalness: 0.04 }));
  const ventMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.72, metalness: 0.3 }));

  // Opaque dark charcoal cabin trim deck spanning strictly inside the greenhouse (hides solid hull top from cockpit camera!)
  const cabinDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 0.06, 1.85)), cabinDarkMat);
  cabinDeck.position.set(0, clearance + chassisH + 0.165, dashZ + 0.76);
  const lowerFirewall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 0.26, 0.16)), cabinDarkMat);
  lowerFirewall.position.set(0, dashY - 0.05, dashZ - 0.14);
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 0.22, 0.44)), cabinTrimMat);
  dash.position.set(0, dashY + 0.03, dashZ);
  const dashTopCowl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.09, 0.32)), interiorLeatherMat);
  dashTopCowl.position.set(spec.driverEyeOffset[0], dashY + 0.15, dashZ + 0.06);
  const woodStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.8, 0.085, 0.05)), woodMat);
  woodStrip.position.set(0, dashY + 0.02, dashZ + 0.23);
  const centerStack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.26, 0.08)), woodMat);
  centerStack.position.set(0, dashY - 0.04, dashZ + 0.22);
  const acVentL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.09, 0.04)), ventMat);
  acVentL.position.set(-0.11, dashY + 0.03, dashZ + 0.255);
  const acVentR = acVentL.clone();
  acVentR.position.x = 0.11;
  const radioScreen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.04)), ventMat);
  radioScreen.position.set(0, dashY + 0.03, dashZ + 0.255);
  const centerConsole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.92)), cabinTrimMat);
  centerConsole.position.set(0, clearance + chassisH + 0.24, dashZ + 0.56);
  const consoleWood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.022, 0.58)), consoleWoodMat);
  consoleWood.position.set(0, clearance + chassisH + 0.365, dashZ + 0.5);

  // 5-speed Manual Shifter + 4WD Transfer Case (4H/4L) Lever for SUVs/Pickups
  const shifter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.02, 0.22, 8)), trimDarkMat);
  shifter.position.set(-0.045, clearance + chassisH + 0.46, dashZ + 0.44);
  const shifterKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), woodMat);
  shifterKnob.position.set(-0.045, clearance + chassisH + 0.57, dashZ + 0.44);
  if (spec.is4wd) {
    const tCase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.17, 8)), trimDarkMat);
    tCase.position.set(0.065, clearance + chassisH + 0.43, dashZ + 0.46);
    const tKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 10, 10)), trimDarkMat);
    tKnob.position.set(0.065, clearance + chassisH + 0.52, dashZ + 0.46);
    bodyGroup.add(tCase, tKnob);
  }
  bodyGroup.add(
    cabinDeck,
    lowerFirewall,
    dash,
    dashTopCowl,
    woodStrip,
    centerStack,
    acVentL,
    acVentR,
    radioScreen,
    centerConsole,
    consoleWood,
    shifter,
    shifterKnob
  );

  // Optitron backlit gauge screen facing straight toward driver eyes
  const gaugeScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.44, 0.14)),
    trackMat(new THREE.MeshBasicMaterial({ map: dashboardTex }))
  );
  gaugeScreen.position.set(spec.driverEyeOffset[0], dashY + 0.09, dashZ + 0.236);
  bodyGroup.add(gaugeScreen);

  // Front Seats with Headrests
  [-0.42, 0.42].forEach((sx) => {
    const seatBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.54, 0.14)), interiorLeatherMat);
    seatBack.position.set(sx, dashY - 0.06, dashZ + 0.88);
    const headrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.16, 0.1)), interiorLeatherMat);
    headrest.position.set(sx, dashY + 0.29, dashZ + 0.89);
    bodyGroup.add(seatBack, headrest);
  });

  // 4-Spoke Wood & Leather Rotating Steering Wheel + Column Shroud
  const colShroud = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.12, 0.2)), cabinDarkMat);
  colShroud.position.set(spec.driverEyeOffset[0], dashY + 0.06, dashZ + 0.24);
  bodyGroup.add(colShroud);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(spec.driverEyeOffset[0], dashY + 0.08, dashZ + 0.34);
  const wheelRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.165, 0.024, 12, 24)), woodMat);
  const wheelPad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12)), cabinDarkMat);
  wheelPad.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.31, 0.032, 0.026)), trimDarkMat);
  const spokeV1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.15, 0.026)), trimDarkMat);
  spokeV1.position.set(-0.045, -0.08, 0);
  spokeV1.rotation.z = -0.25;
  const spokeV2 = spokeV1.clone();
  spokeV2.position.x = 0.045;
  spokeV2.rotation.z = 0.25;
  steeringWheel.add(wheelRim, wheelPad, spokeH, spokeV1, spokeV2);
  steeringWheel.rotation.x = -0.28;
  bodyGroup.add(steeringWheel);

  // Rearview Mirror mounted cleanly at top edge of open windshield
  const rMirror = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.055, 0.04)), trimDarkMat);
  rMirror.position.set(0, clearance + chassisH + 0.72, dashZ + 0.16);
  const rStalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 0.08, 0.025)), trimDarkMat);
  rStalk.position.set(0, clearance + chassisH + 0.76, dashZ + 0.16);
  bodyGroup.add(rMirror, rStalk);

  // Player SpotLight Headlight Beams (real GPU)
  let headlightBeamL: THREE.SpotLight | null = null;
  if (isPlayer && !isSoftwareGl) {
    headlightBeamL = new THREE.SpotLight(0xfff0c8, 0, 68, Math.PI / 5.2, 0.52, 1.25);
    headlightBeamL.position.set(0, clearance + 0.55, -l * 0.45);
    const target = new THREE.Object3D();
    target.position.set(0, 0, -28);
    bodyGroup.add(target);
    headlightBeamL.target = target;
    bodyGroup.add(headlightBeamL);
  }

  // Four Multi-Spoke Alloy Wheels with Brake Rotors & Calipers
  const halfAxleX = w * 0.485;
  const frontZ = -spec.wheelBase * 0.5;
  const rearZ = spec.wheelBase * 0.5;
  const wheelW = spec.bodyStyle === 'truck' ? 0.36 : 0.3;

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-halfAxleX, wr, frontZ);
  const wFL = buildMultiSpokeWheel(wr, wheelW, tireMat, rimMat, rotorMat, caliperMat);
  frontLeftPivot.add(wFL);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(halfAxleX, wr, frontZ);
  const wFR = buildMultiSpokeWheel(wr, wheelW, tireMat, rimMat, rotorMat, caliperMat);
  frontRightPivot.add(wFR);

  const wRL = buildMultiSpokeWheel(wr, wheelW, tireMat, rimMat, rotorMat, caliperMat);
  wRL.position.set(-halfAxleX, wr, rearZ);
  const wRR = buildMultiSpokeWheel(wr, wheelW, tireMat, rimMat, rotorMat, caliperMat);
  wRR.position.set(halfAxleX, wr, rearZ);

  root.add(frontLeftPivot, frontRightPivot, wRL, wRR);

  return {
    root,
    bodyGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels: [wFL, wFR, wRL, wRR],
    steeringWheel,
    brakeLightsMat,
    headlightsMat,
    headlightBeamL,
    paintMat,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
