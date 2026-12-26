import * as THREE from 'three';

const YEMENI_STONE_URL = '/src/assets/images/ibb_yemeni_stone_1798322256578.jpg';
const ASPHALT_TILE_URL = '/src/assets/images/ibb_asphalt_tile_1798322257684.jpg';
const HIGHLAND_GROUND_URL = '/src/assets/images/ibb_highland_ground_1798322257556.jpg';
const TAIZ_STUCCO_URL = '/src/assets/images/taiz_concrete_stucco_1798322805190.jpg';
const TAIZ_PAVER_URL = '/src/assets/images/taiz_paver_sidewalk_1798322805730.jpg';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export interface ProceduralTextureSet {
  asphaltMap: THREE.Texture;
  roadMarkingsMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  yemeniStoneMap: THREE.Texture;
  yemeniStoneBump: THREE.CanvasTexture;
  taizStuccoMap: THREE.Texture;
  taizStuccoBump: THREE.CanvasTexture;
  taizPaverMap: THREE.Texture;
  crosswalkTex: THREE.CanvasTexture;
  rolledShutterTex: THREE.CanvasTexture;
  highlandGroundMap: THREE.Texture;
  terrainBump: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dashboardTex: THREE.CanvasTexture;
  woodGrainTex: THREE.CanvasTexture;
  dispose: () => void;
}

function loadSeamlessTexture(
  url: string,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isSRGB: boolean
): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Real photorealistic seamless textures generated via generate_image (hosted local files)
  const asphaltMap = loadSeamlessTexture(ASPHALT_TILE_URL, 1, 1, maxAnisotropy, true);
  const yemeniStoneMap = loadSeamlessTexture(YEMENI_STONE_URL, 2, 2, maxAnisotropy, true);
  const taizStuccoMap = loadSeamlessTexture(TAIZ_STUCCO_URL, 2, 2, maxAnisotropy, true);
  const taizPaverMap = loadSeamlessTexture(TAIZ_PAVER_URL, 1, 1, maxAnisotropy, true);
  const highlandGroundMap = loadSeamlessTexture(HIGHLAND_GROUND_URL, 52, 52, maxAnisotropy, true);

  // 2. Transparent crisp road lane markings overlay so photorealistic basalt grain shows underneath
  const [rmc, rmctx] = makeCanvas(512, 512);
  rmctx.clearRect(0, 0, 512, 512);
  // Subtle worn oil/tire darkening in each lane
  rmctx.fillStyle = 'rgba(10,12,14,0.22)';
  rmctx.fillRect(92, 0, 108, 512);
  rmctx.fillRect(312, 0, 108, 512);
  // Slightly weathered outer white lines
  rmctx.fillStyle = 'rgba(232,226,210,0.88)';
  rmctx.fillRect(22, 0, 10, 512);
  rmctx.fillRect(480, 0, 10, 512);
  // Yemeni highway golden-yellow dashed center line
  rmctx.fillStyle = 'rgba(222,175,62,0.92)';
  for (let y = 0; y < 512; y += 128) {
    rmctx.fillRect(249, y + 18, 14, 72);
  }
  const roadMarkingsMap = new THREE.CanvasTexture(rmc);
  roadMarkingsMap.colorSpace = THREE.SRGBColorSpace;
  roadMarkingsMap.wrapS = THREE.ClampToEdgeWrapping;
  roadMarkingsMap.wrapT = THREE.RepeatWrapping;
  roadMarkingsMap.anisotropy = maxAnisotropy;

  // 3. Asphalt micro-relief bump map
  const [ab, abctx] = makeCanvas(512, 512);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const v = 50 + Math.floor(Math.random() * 155);
    abctx.fillStyle = `rgb(${v},${v},${v})`;
    abctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Subtle sealed crack lines
  abctx.strokeStyle = 'rgba(35,35,35,0.5)';
  abctx.lineWidth = 1.5;
  for (let c = 0; c < 6; c++) {
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    abctx.beginPath();
    abctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (Math.random() - 0.5) * 45;
      y += Math.random() * 35;
      abctx.lineTo(x, y);
    }
    abctx.stroke();
  }
  const asphaltBump = new THREE.CanvasTexture(ab);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;

  // 4. Yemeni dressed stone masonry bump map matching ashlar courses
  const [sb, sbctx] = makeCanvas(512, 512);
  sbctx.fillStyle = '#404040'; // deep recessed mortar
  sbctx.fillRect(0, 0, 512, 512);
  const rows = 10;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 5 + (r % 2);
    const cw = 512 / cols;
    const offset = r % 2 === 0 ? 0 : cw * 0.45;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset + 3;
      const by = r * rh + 3;
      const tone = 165 + Math.floor(Math.random() * 65);
      sbctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      sbctx.fillRect(bx, by, cw - 6, rh - 6);
    }
  }
  const yemeniStoneBump = new THREE.CanvasTexture(sb);
  yemeniStoneBump.wrapS = THREE.RepeatWrapping;
  yemeniStoneBump.wrapT = THREE.RepeatWrapping;
  yemeniStoneBump.repeat.set(2, 2);

  // 5. Terrain micro-bump
  const [tb, tbctx] = makeCanvas(256, 256);
  tbctx.fillStyle = '#808080';
  tbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 55 + Math.floor(Math.random() * 145);
    tbctx.fillStyle = `rgb(${v},${v},${v})`;
    tbctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  const terrainBump = new THREE.CanvasTexture(tb);
  terrainBump.wrapS = THREE.RepeatWrapping;
  terrainBump.wrapT = THREE.RepeatWrapping;
  terrainBump.repeat.set(48, 48);

  // 6. Sidewalk stone paving texture
  const [sw, swctx] = makeCanvas(256, 256);
  swctx.fillStyle = '#9c9385';
  swctx.fillRect(0, 0, 256, 256);
  swctx.strokeStyle = 'rgba(55,50,44,0.45)';
  swctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    swctx.beginPath();
    swctx.moveTo(0, y);
    swctx.lineTo(256, y);
    swctx.stroke();
    for (let x = (y % 64 === 0 ? 0 : 16); x < 256; x += 32) {
      swctx.fillStyle = `rgba(255,248,236,${0.02 + Math.random() * 0.08})`;
      swctx.fillRect(x + 2, y + 2, 28, 28);
      swctx.beginPath();
      swctx.moveTo(x, y);
      swctx.lineTo(x, y + 32);
      swctx.stroke();
    }
  }
  const sidewalkMap = new THREE.CanvasTexture(sw);
  sidewalkMap.colorSpace = THREE.SRGBColorSpace;
  sidewalkMap.wrapS = THREE.RepeatWrapping;
  sidewalkMap.wrapT = THREE.RepeatWrapping;

  // 7. Contact shadow disc
  const [sc, sctx] = makeCanvas(128, 128);
  const sgrad = sctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  sgrad.addColorStop(0, 'rgba(0,0,0,0.78)');
  sgrad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  sgrad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sc);

  // 8. Authentic Toyota Land Cruiser 2006 GXR Optitron Gauge Cluster
  const [dc, dctx] = makeCanvas(512, 160);
  dctx.fillStyle = '#090b0d';
  dctx.fillRect(0, 0, 512, 160);
  // Subtle chrome rings
  const drawDial = (cx: number, cy: number, r: number, redStart: number, needleAng: number, ticks: number) => {
    dctx.strokeStyle = '#383d42';
    dctx.lineWidth = 4;
    dctx.beginPath();
    dctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
    dctx.stroke();
    dctx.strokeStyle = '#cfd6dc';
    dctx.lineWidth = 2;
    for (let i = 0; i <= ticks; i++) {
      const a = Math.PI * 0.78 + (i / ticks) * Math.PI * 1.44;
      const inR = i % 2 === 0 ? r - 13 : r - 8;
      dctx.strokeStyle = a > redStart ? '#ef3e36' : '#e6eef2';
      dctx.beginPath();
      dctx.moveTo(cx + Math.cos(a) * inR, cy + Math.sin(a) * inR);
      dctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      dctx.stroke();
    }
    // Glowing orange Optitron needle
    dctx.strokeStyle = '#ff6a2b';
    dctx.lineWidth = 3.5;
    dctx.beginPath();
    dctx.moveTo(cx, cy);
    dctx.lineTo(cx + Math.cos(needleAng) * (r - 12), cy + Math.sin(needleAng) * (r - 12));
    dctx.stroke();
    dctx.fillStyle = '#22262a';
    dctx.beginPath();
    dctx.arc(cx, cy, 7, 0, Math.PI * 2);
    dctx.fill();
  };
  drawDial(128, 86, 58, Math.PI * 1.88, Math.PI * 0.92, 14); // Tachometer
  drawDial(384, 86, 58, 99, Math.PI * 0.85, 16); // Speedometer
  // Center fuel + gear PRND + temp gauges
  dctx.fillStyle = '#141d18';
  dctx.fillRect(216, 26, 80, 108);
  dctx.fillStyle = '#e6b84c';
  dctx.font = 'bold 16px monospace';
  dctx.textAlign = 'center';
  dctx.fillText('GXR', 256, 52);
  dctx.fillStyle = '#5ce08b';
  dctx.fillText('4WD', 256, 78);
  dctx.fillStyle = '#d4dde0';
  dctx.font = 'bold 13px monospace';
  dctx.fillText('P R N D', 256, 108);
  dctx.fillStyle = '#3dc26e';
  dctx.fillRect(228, 118, 56, 6);
  const dashboardTex = new THREE.CanvasTexture(dc);
  dashboardTex.colorSpace = THREE.SRGBColorSpace;
  dashboardTex.anisotropy = maxAnisotropy;

  // 9. Walnut wood-grain console texture (classic Land Cruiser 2006 GXR trim!)
  const [wc, wctx] = makeCanvas(256, 128);
  wctx.fillStyle = '#4e2812';
  wctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    wctx.fillStyle = `rgba(${30 + Math.sin(y * 0.19) * 18}, ${14 + Math.cos(y * 0.11) * 8}, 6, 0.35)`;
    wctx.fillRect(0, y, 256, 2);
  }
  const woodGrainTex = new THREE.CanvasTexture(wc);
  woodGrainTex.colorSpace = THREE.SRGBColorSpace;

  // 10. Weathered concrete stucco bump map
  const [stcb, stcctx] = makeCanvas(256, 256);
  stcctx.fillStyle = '#808080';
  stcctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    stcctx.fillStyle = `rgb(${v},${v},${v})`;
    stcctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const taizStuccoBump = new THREE.CanvasTexture(stcb);
  taizStuccoBump.wrapS = THREE.RepeatWrapping;
  taizStuccoBump.wrapT = THREE.RepeatWrapping;
  taizStuccoBump.repeat.set(2, 2);

  // 11. Transparent pedestrian zebra crosswalk overlay for Taiz Street intersections
  const [cwc, cwctx] = makeCanvas(512, 256);
  cwctx.clearRect(0, 0, 512, 256);
  cwctx.fillStyle = 'rgba(235, 229, 214, 0.86)';
  for (let x = 22; x < 490; x += 58) {
    cwctx.fillRect(x, 18, 34, 220);
  }
  const crosswalkTex = new THREE.CanvasTexture(cwc);
  crosswalkTex.colorSpace = THREE.SRGBColorSpace;
  crosswalkTex.anisotropy = maxAnisotropy;

  // 12. Corrugated steel rolled shop shutter texture (authentic Yemeni retail ground floors)
  const [shc, shctx] = makeCanvas(256, 256);
  shctx.fillStyle = '#474f56';
  shctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    shctx.fillStyle = y % 16 === 0 ? '#5b646c' : '#353c42';
    shctx.fillRect(0, y, 256, 4);
    shctx.fillStyle = '#252a2f';
    shctx.fillRect(0, y + 6, 256, 2);
  }
  shctx.fillStyle = '#737c84';
  shctx.fillRect(0, 232, 256, 24);
  const rolledShutterTex = new THREE.CanvasTexture(shc);
  rolledShutterTex.colorSpace = THREE.SRGBColorSpace;
  rolledShutterTex.wrapS = THREE.RepeatWrapping;
  rolledShutterTex.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphaltMap,
    roadMarkingsMap,
    asphaltBump,
    yemeniStoneMap,
    yemeniStoneBump,
    taizStuccoMap,
    taizStuccoBump,
    taizPaverMap,
    crosswalkTex,
    rolledShutterTex,
    highlandGroundMap,
    terrainBump,
    sidewalkMap,
    contactShadow,
    dashboardTex,
    woodGrainTex,
    dispose: () => {
      asphaltMap.dispose();
      roadMarkingsMap.dispose();
      asphaltBump.dispose();
      yemeniStoneMap.dispose();
      yemeniStoneBump.dispose();
      taizStuccoMap.dispose();
      taizStuccoBump.dispose();
      taizPaverMap.dispose();
      crosswalkTex.dispose();
      rolledShutterTex.dispose();
      highlandGroundMap.dispose();
      terrainBump.dispose();
      sidewalkMap.dispose();
      contactShadow.dispose();
      dashboardTex.dispose();
      woodGrainTex.dispose();
    },
  };
}
