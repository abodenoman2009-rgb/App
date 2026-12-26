import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  yemeniFacade: THREE.CanvasTexture;
  commercialFacade: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dashboardTex: THREE.CanvasTexture;
  skyGradientDay: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Road asphalt with lane markings, subtle aggregate grain, and edge lines
  const [ac, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#333639';
  actx.fillRect(0, 0, 512, 512);
  // Subtle aggregate speckles
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 38 + Math.floor(Math.random() * 34);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Subtle tire wear paths
  const wear = actx.createLinearGradient(0, 0, 512, 0);
  wear.addColorStop(0.0, 'rgba(0,0,0,0.16)');
  wear.addColorStop(0.18, 'rgba(0,0,0,0.0)');
  wear.addColorStop(0.32, 'rgba(18,18,18,0.22)');
  wear.addColorStop(0.5, 'rgba(0,0,0,0)');
  wear.addColorStop(0.68, 'rgba(18,18,18,0.22)');
  wear.addColorStop(0.82, 'rgba(0,0,0,0)');
  wear.addColorStop(1.0, 'rgba(0,0,0,0.16)');
  actx.fillStyle = wear;
  actx.fillRect(0, 0, 512, 512);

  // Outer white shoulder lines
  actx.fillStyle = '#d9d5cb';
  actx.fillRect(18, 0, 8, 512);
  actx.fillRect(486, 0, 8, 512);

  // Center dashed Yemeni avenue yellow divider
  actx.fillStyle = '#ddb446';
  for (let y = 0; y < 512; y += 96) {
    actx.fillRect(250, y + 12, 12, 52);
  }

  const asphaltMap = new THREE.CanvasTexture(ac);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.ClampToEdgeWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;

  // Asphalt bump
  const [ab, abctx] = makeCanvas(256, 256);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    abctx.fillStyle = `rgb(${v},${v},${v})`;
    abctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltBump = new THREE.CanvasTexture(ab);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;

  // Terrain bump
  const [tb, tbctx] = makeCanvas(256, 256);
  tbctx.fillStyle = '#7f7f7f';
  tbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 70 + Math.floor(Math.random() * 110);
    tbctx.fillStyle = `rgb(${v},${v},${v})`;
    tbctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  const terrainBump = new THREE.CanvasTexture(tb);
  terrainBump.wrapS = THREE.RepeatWrapping;
  terrainBump.wrapT = THREE.RepeatWrapping;
  terrainBump.repeat.set(36, 36);

  // 2. Iconic Yemeni Sandstone Tower House Facade with white gypsum Qamariya arches
  const [yf, yctx] = makeCanvas(512, 512);
  yctx.fillStyle = '#dfd3bf';
  yctx.fillRect(0, 0, 512, 512);

  // Stone course horizontal lines
  yctx.strokeStyle = 'rgba(92, 70, 48, 0.22)';
  yctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 16) {
    yctx.beginPath();
    yctx.moveTo(0, y);
    yctx.lineTo(512, y);
    yctx.stroke();
  }
  // White gypsum horizontal decorative friezes (classic Yemeni highland masonry)
  const floors = 4;
  const fh = 512 / floors;
  for (let f = 0; f < floors; f++) {
    const baseY = f * fh;
    yctx.fillStyle = '#f8f5ee';
    yctx.fillRect(0, baseY + fh - 16, 512, 10);
    yctx.fillStyle = 'rgba(130, 88, 52, 0.35)';
    yctx.fillRect(0, baseY + fh - 6, 512, 4);

    // Alternating geometric diamond band
    yctx.fillStyle = '#f4efe5';
    for (let dx = 12; dx < 512; dx += 24) {
      yctx.beginPath();
      yctx.moveTo(dx, baseY + fh - 26);
      yctx.lineTo(dx + 8, baseY + fh - 20);
      yctx.lineTo(dx, baseY + fh - 14);
      yctx.lineTo(dx - 8, baseY + fh - 20);
      yctx.closePath();
      yctx.fill();
    }

    // Windows with arched Qamariya stained fanlights
    const cols = 4;
    const cw = 512 / cols;
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * 0.27;
      const wy = baseY + 34;
      const ww = cw * 0.46;
      const wh = fh - 64;

      // White gypsum surround frame
      yctx.fillStyle = '#faf7f0';
      yctx.fillRect(wx - 6, wy + 10, ww + 12, wh - 6);
      yctx.beginPath();
      yctx.arc(wx + ww / 2, wy + 12, ww / 2 + 6, Math.PI, 0);
      yctx.fill();

      // Dark wood shuttered window opening
      yctx.fillStyle = '#2d241c';
      yctx.fillRect(wx, wy + 18, ww, wh - 18);

      // Qamariya colored glass crescent arch
      const grad = yctx.createRadialGradient(wx + ww / 2, wy + 16, 3, wx + ww / 2, wy + 16, ww / 2);
      grad.addColorStop(0, '#f2d38a');
      grad.addColorStop(0.55, '#c95c3f');
      grad.addColorStop(1, '#3b7365');
      yctx.fillStyle = grad;
      yctx.beginPath();
      yctx.arc(wx + ww / 2, wy + 16, ww / 2 - 2, Math.PI, 0);
      yctx.fill();

      // Inner mullion cross
      yctx.strokeStyle = '#ece6d8';
      yctx.lineWidth = 3;
      yctx.beginPath();
      yctx.moveTo(wx + ww / 2, wy + 18);
      yctx.lineTo(wx + ww / 2, wy + wh);
      yctx.moveTo(wx, wy + wh * 0.56);
      yctx.lineTo(wx + ww, wy + wh * 0.56);
      yctx.stroke();
    }
  }
  const yemeniFacade = new THREE.CanvasTexture(yf);
  yemeniFacade.colorSpace = THREE.SRGBColorSpace;
  yemeniFacade.wrapS = THREE.RepeatWrapping;
  yemeniFacade.wrapT = THREE.RepeatWrapping;
  yemeniFacade.anisotropy = maxAnisotropy;

  // 3. Commercial Al-Odain / Taiz Street building facade with ground shopfronts
  const [cf, cctx] = makeCanvas(512, 512);
  cctx.fillStyle = '#e4dfd5';
  cctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 380; y += 95) {
    cctx.fillStyle = '#cec6b8';
    cctx.fillRect(0, y + 84, 512, 8);
    for (let c = 0; c < 4; c++) {
      const wx = c * 128 + 26;
      const wy = y + 20;
      cctx.fillStyle = '#334652';
      cctx.fillRect(wx, wy, 76, 52);
      cctx.fillStyle = 'rgba(255,255,255,0.16)';
      cctx.fillRect(wx + 6, wy + 6, 22, 40);
      cctx.strokeStyle = '#f2ede3';
      cctx.lineWidth = 3;
      cctx.strokeRect(wx - 2, wy - 2, 80, 56);
    }
  }
  // Ground-floor shopfront shutters & signboards
  cctx.fillStyle = '#3b4a42';
  cctx.fillRect(0, 384, 512, 32);
  cctx.fillStyle = '#d9b44a';
  cctx.fillRect(16, 392, 140, 16);
  cctx.fillStyle = '#2d5c46';
  cctx.fillRect(184, 392, 144, 16);
  cctx.fillStyle = '#9c422c';
  cctx.fillRect(356, 392, 140, 16);
  for (let s = 0; s < 3; s++) {
    cctx.fillStyle = '#25292c';
    cctx.fillRect(s * 170 + 18, 422, 134, 90);
    cctx.fillStyle = '#d8b46b';
    cctx.fillRect(s * 170 + 24, 428, 122, 52);
  }
  const commercialFacade = new THREE.CanvasTexture(cf);
  commercialFacade.colorSpace = THREE.SRGBColorSpace;
  commercialFacade.wrapS = THREE.RepeatWrapping;
  commercialFacade.wrapT = THREE.ClampToEdgeWrapping;
  commercialFacade.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow disc for vehicles & props
  const [sc, sctx] = makeCanvas(128, 128);
  const sgrad = sctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  sgrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  sgrad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  sgrad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sc);

  // 5. Crisp cockpit dashboard cluster texture
  const [dc, dctx] = makeCanvas(256, 96);
  dctx.fillStyle = '#121518';
  dctx.fillRect(0, 0, 256, 96);
  // Left RPM dial
  dctx.strokeStyle = '#6e767f';
  dctx.lineWidth = 4;
  dctx.beginPath();
  dctx.arc(64, 52, 32, Math.PI * 0.75, Math.PI * 2.25);
  dctx.stroke();
  dctx.strokeStyle = '#d9483b';
  dctx.beginPath();
  dctx.arc(64, 52, 32, Math.PI * 1.8, Math.PI * 2.25);
  dctx.stroke();
  // Right Speed dial
  dctx.strokeStyle = '#6e767f';
  dctx.beginPath();
  dctx.arc(192, 52, 32, Math.PI * 0.75, Math.PI * 2.25);
  dctx.stroke();
  dctx.strokeStyle = '#e6b84c';
  dctx.beginPath();
  dctx.arc(192, 52, 32, Math.PI * 0.9, Math.PI * 1.75);
  dctx.stroke();
  // Center fuel/temp screen
  dctx.fillStyle = '#1b2b22';
  dctx.fillRect(108, 30, 40, 44);
  dctx.fillStyle = '#75d694';
  dctx.fillRect(114, 56, 28, 6);
  const dashboardTex = new THREE.CanvasTexture(dc);
  dashboardTex.colorSpace = THREE.SRGBColorSpace;

  // 6. Subtle sky dome gradient
  const [skc, skctx] = makeCanvas(16, 256);
  const skg = skctx.createLinearGradient(0, 0, 0, 256);
  skg.addColorStop(0.0, '#44729e');
  skg.addColorStop(0.45, '#9abbd1');
  skg.addColorStop(0.75, '#d5dfe3');
  skg.addColorStop(1.0, '#c6d1cb');
  skctx.fillStyle = skg;
  skctx.fillRect(0, 0, 16, 256);
  const skyGradientDay = new THREE.CanvasTexture(skc);
  skyGradientDay.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    asphaltBump,
    terrainBump,
    yemeniFacade,
    commercialFacade,
    contactShadow,
    dashboardTex,
    skyGradientDay,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      terrainBump.dispose();
      yemeniFacade.dispose();
      commercialFacade.dispose();
      contactShadow.dispose();
      dashboardTex.dispose();
      skyGradientDay.dispose();
    },
  };
}
