import * as THREE from 'three';
import type { VehicleSpec } from './types';

export interface BuiltVehicle {
  root: THREE.Group;
  bodyGroup: THREE.Group; // pitches/rolls for suspension feel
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

export function buildVehicleModel(
  spec: VehicleSpec,
  colorHex: string,
  contactShadowTex: THREE.CanvasTexture,
  dashboardTex: THREE.CanvasTexture,
  isPlayer: boolean,
  isSoftwareGl: boolean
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

  // PBR Paint & trim materials with deliberate roughness contrast
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorHex),
      metalness: 0.42,
      roughness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentColor),
      metalness: 0.2,
      roughness: 0.42,
    })
  );
  const trimDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e21,
      metalness: 0.15,
      roughness: 0.82,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dcdf,
      metalness: 0.92,
      roughness: 0.18,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b2b34,
      metalness: 0.1,
      roughness: 0.08,
      transparent: true,
      opacity: isPlayer ? 0.34 : 0.68,
      depthWrite: false,
    })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x191a1c,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9cdd1,
      metalness: 0.85,
      roughness: 0.24,
    })
  );
  const headlightsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffe4aa,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    })
  );
  const brakeLightsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f1a1a,
      emissive: 0xff2222,
      emissiveIntensity: 0.2,
      roughness: 0.22,
    })
  );
  const interiorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26292d,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  const w = spec.width;
  const l = spec.length;
  const wr = spec.wheelRadius;
  const clearance = wr * 0.88;

  // 1. Contact shadow disc flush under vehicle
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 1.48, l * 1.24)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  // 2. Primary Silhouette by Body Style
  const chassisH = spec.bodyStyle === 'truck' ? 0.58 : spec.bodyStyle === 'suv' ? 0.68 : 0.54;
  const chassisBaseY = clearance + chassisH * 0.5;
  const chassisMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, chassisH, l)), paintMat);
  chassisMesh.position.y = chassisBaseY;
  chassisMesh.castShadow = !isSoftwareGl;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // Lower dark bumper / rocker skirt
  const skirt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.04, 0.2, l + 0.06)), trimDarkMat);
  skirt.position.y = clearance + 0.06;
  bodyGroup.add(skirt);

  // Sculpted upper cabin / greenhouse
  const cabTopY = chassisBaseY + chassisH * 0.5;
  if (spec.bodyStyle === 'suv') {
    // Iconic Land Cruiser boxy tall rear cabin
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.88, 0.72, l * 0.66)), paintMat);
    cabin.position.set(0, cabTopY + 0.34, l * 0.1);
    cabin.castShadow = !isSoftwareGl;
    bodyGroup.add(cabin);

    const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.9, 0.48, l * 0.62)), glassMat);
    glassBand.position.set(0, cabTopY + 0.34, l * 0.1);
    glassBand.renderOrder = 2;
    bodyGroup.add(glassBand);

    // Crisp tinted front windshield & rear tailgate window (visible in chase view!)
    const rearGlassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x16222a, roughness: 0.14, metalness: 0.45 })
    );
    const rearWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.72, 0.42, 0.08)), rearGlassMat);
    rearWin.position.set(0, cabTopY + 0.36, l * 0.435);
    const frontWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.74, 0.46, 0.08)), rearGlassMat);
    frontWin.position.set(0, cabTopY + 0.34, -l * 0.235);
    bodyGroup.add(rearWin, frontWin);

    // Roof rack accent
    const rackL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, l * 0.54)), trimDarkMat);
    rackL.position.set(-w * 0.36, cabTopY + 0.74, l * 0.1);
    const rackR = rackL.clone();
    rackR.position.x = w * 0.36;
    const plate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.14, 0.06)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c44e, roughness: 0.4 }))
    );
    plate.position.set(-w * 0.22, chassisBaseY - 0.12, l * 0.51);
    bodyGroup.add(rackL, rackR, plate);
    // Spare tire on rear tailgate with chrome hub
    const spare = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(wr * 0.88, wr * 0.88, 0.26, 16)), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, chassisBaseY + 0.3, l * 0.52);
    const spareRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(wr * 0.42, wr * 0.42, 0.28, 12)), chromeMat);
    spareRim.rotation.x = Math.PI / 2;
    spareRim.position.set(0, chassisBaseY + 0.3, l * 0.525);
    bodyGroup.add(spare, spareRim);
  } else if (spec.bodyStyle === 'pickup') {
    // Hilux double cab + rear open cargo bed + roll bar
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.88, 0.64, l * 0.42)), paintMat);
    cab.position.set(0, cabTopY + 0.3, -l * 0.04);
    cab.castShadow = !isSoftwareGl;
    bodyGroup.add(cab);

    const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.9, 0.46, l * 0.38)), glassMat);
    glassBand.position.set(0, cabTopY + 0.3, -l * 0.04);
    glassBand.renderOrder = 2;
    bodyGroup.add(glassBand);

    // Cargo bed liner
    const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.86, 0.14, l * 0.36)), trimDarkMat);
    bed.position.set(0, cabTopY + 0.02, l * 0.31);
    bodyGroup.add(bed);
    // Roll bar behind cab
    const rollBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 0.54, 0.1)), chromeMat);
    rollBar.position.set(0, cabTopY + 0.3, l * 0.19);
    bodyGroup.add(rollBar);
  } else if (spec.bodyStyle === 'minibus') {
    // Yemeni Ibb white/blue minibus (Dabab)
    const bodyUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.94, 0.92, l * 0.92)), paintMat);
    bodyUpper.position.set(0, cabTopY + 0.44, 0);
    bodyUpper.castShadow = !isSoftwareGl;
    bodyGroup.add(bodyUpper);

    // Classic Yemeni stripe band
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.97, 0.22, l * 0.94)), accentMat);
    stripe.position.set(0, chassisBaseY + 0.08, 0);
    bodyGroup.add(stripe);

    const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.96, 0.5, l * 0.86)), glassMat);
    glassBand.position.set(0, cabTopY + 0.48, 0);
    glassBand.renderOrder = 2;
    bodyGroup.add(glassBand);
  } else if (spec.bodyStyle === 'truck') {
    // Forward cab + large cargo box container
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.92, 1.15, l * 0.28)), paintMat);
    cab.position.set(0, cabTopY + 0.55, -l * 0.34);
    cab.castShadow = !isSoftwareGl;
    bodyGroup.add(cab);

    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.86, 0.56, 0.14)), glassMat);
    windshield.position.set(0, cabTopY + 0.72, -l * 0.47);
    windshield.renderOrder = 2;
    bodyGroup.add(windshield);

    const cargoBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 1.0, 1.72, l * 0.66)), accentMat);
    cargoBox.position.set(0, cabTopY + 0.82, l * 0.16);
    cargoBox.castShadow = !isSoftwareGl;
    bodyGroup.add(cargoBox);
  } else {
    // Sedan / Yemeni Taxi
    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.84, 0.52, l * 0.5)), paintMat);
    cabin.position.set(0, cabTopY + 0.24, l * 0.02);
    cabin.castShadow = !isSoftwareGl;
    bodyGroup.add(cabin);

    const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.86, 0.38, l * 0.46)), glassMat);
    glassBand.position.set(0, cabTopY + 0.24, l * 0.02);
    glassBand.renderOrder = 2;
    bodyGroup.add(glassBand);

    // Classic Yemeni Taxi illuminated sign & white stripe
    if (spec.bodyStyle === 'taxi') {
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.03, 0.12, l * 0.94)), accentMat);
      stripe.position.set(0, chassisBaseY + 0.08, 0);
      bodyGroup.add(stripe);

      const signMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffd25a,
          emissiveIntensity: 0.7,
          roughness: 0.2,
        })
      );
      const sign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.17, 0.22)), signMat);
      sign.position.set(0, cabTopY + 0.58, -0.05);
      bodyGroup.add(sign);
    }
  }

  // 3. Detailed Interior Cabin (visible in cockpit & driver camera views)
  const dashZ = spec.bodyStyle === 'truck' ? -l * 0.41 : spec.bodyStyle === 'minibus' ? -l * 0.36 : -l * 0.2;
  const dashY = cabTopY + 0.08;
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.78, 0.28, 0.36)), interiorMat);
  dash.position.set(0, dashY, dashZ);
  bodyGroup.add(dash);

  const gaugeScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.46, 0.17)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: dashboardTex,
      })
    )
  );
  gaugeScreen.position.set(spec.driverEyeOffset[0], dashY + 0.06, dashZ + 0.19);
  bodyGroup.add(gaugeScreen);

  // Moving Steering Wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(spec.driverEyeOffset[0], dashY + 0.08, dashZ + 0.24);
  const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.17, 0.025, 10, 20)), trimDarkMat);
  const spoke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.035, 0.03)), chromeMat);
  const spokeV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.16, 0.03)), chromeMat);
  spokeV.position.y = -0.08;
  steeringWheel.add(rim, spoke, spokeV);
  steeringWheel.rotation.x = -0.25;
  bodyGroup.add(steeringWheel);

  // 4. Side Mirrors, Grille, Headlights, Taillights & Exhaust
  const mirrorL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.11, 0.12)), trimDarkMat);
  mirrorL.position.set(-w * 0.54, cabTopY + 0.12, dashZ + 0.02);
  const mirrorR = mirrorL.clone();
  mirrorR.position.x = w * 0.54;
  bodyGroup.add(mirrorL, mirrorR);

  const grille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.54, chassisH * 0.42, 0.08)), chromeMat);
  grille.position.set(0, chassisBaseY + 0.02, -l * 0.5 - 0.01);
  bodyGroup.add(grille);

  const hlGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.17, 0.08));
  const hlL = new THREE.Mesh(hlGeo, headlightsMat);
  hlL.position.set(-w * 0.34, chassisBaseY + 0.06, -l * 0.5 - 0.01);
  const hlR = hlL.clone();
  hlR.position.x = w * 0.34;
  bodyGroup.add(hlL, hlR);

  const tlGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.17, 0.08));
  const tlL = new THREE.Mesh(tlGeo, brakeLightsMat);
  tlL.position.set(-w * 0.33, chassisBaseY + 0.08, l * 0.5 + 0.01);
  const tlR = tlL.clone();
  tlR.position.x = w * 0.33;
  bodyGroup.add(tlL, tlR);

  const exhaust = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 10)), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(w * 0.28, clearance - 0.04, l * 0.5);
  bodyGroup.add(exhaust);

  // Subtle player headlight beam for night/fog driving (single SpotLight only on player GPU)
  let headlightBeamL: THREE.SpotLight | null = null;
  if (isPlayer && !isSoftwareGl) {
    headlightBeamL = new THREE.SpotLight(0xfff0c8, 0, 58, Math.PI / 5.5, 0.55, 1.3);
    headlightBeamL.position.set(0, chassisBaseY + 0.2, -l * 0.45);
    const target = new THREE.Object3D();
    target.position.set(0, 0, -24);
    bodyGroup.add(target);
    headlightBeamL.target = target;
    bodyGroup.add(headlightBeamL);
  }

  // 5. Four Articulated Wheels (Front Steering Pivots)
  const tireGeo = trackGeo(new THREE.CylinderGeometry(wr, wr, 0.29, 16));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(wr * 0.58, wr * 0.58, 0.31, 12));
  rimGeo.rotateZ(Math.PI / 2);

  const halfAxleX = w * 0.48;
  const frontZ = -spec.wheelBase * 0.5;
  const rearZ = spec.wheelBase * 0.5;

  const makeWheelMesh = () => {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rimMesh);
    tire.castShadow = !isSoftwareGl;
    return tire;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-halfAxleX, wr, frontZ);
  const wFL = makeWheelMesh();
  frontLeftPivot.add(wFL);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(halfAxleX, wr, frontZ);
  const wFR = makeWheelMesh();
  frontRightPivot.add(wFR);

  const wRL = makeWheelMesh();
  wRL.position.set(-halfAxleX, wr, rearZ);
  const wRR = makeWheelMesh();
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
