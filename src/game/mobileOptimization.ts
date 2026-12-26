import type { GraphicsQuality } from './types';

export interface MobileQualityProfile {
  id: 'performance' | 'balanced' | 'ultra';
  labelAr: string;
  labelEn: string;
  pixelRatioCap: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  chunkStreamingRadiusM: number;
  lodHighDetailDistanceM: number;
  cameraFarM: number;
  maxAnisotropy: number;
  targetFps: number;
  vramBudgetMb: number;
  drawCallBudget: number;
}

/**
 * Hardware-aware visual & memory budgets for web & mobile GPUs.
 * Note: Nanite and Lumen are Unreal Engine 5 desktop/supported-hardware features
 * and are NOT active inside the Three.js / WebGL browser simulator.
 */
export const MOBILE_QUALITY_PROFILES: Record<GraphicsQuality, MobileQualityProfile> = {
  low: {
    id: 'performance',
    labelAr: 'Performance · أداء',
    labelEn: 'Performance',
    pixelRatioCap: 0.9,
    shadowsEnabled: false,
    shadowMapSize: 512,
    chunkStreamingRadiusM: 320,
    lodHighDetailDistanceM: 110,
    cameraFarM: 1150,
    maxAnisotropy: 2,
    targetFps: 60,
    vramBudgetMb: 256,
    drawCallBudget: 180,
  },
  medium: {
    id: 'balanced',
    labelAr: 'Balanced · متوازن',
    labelEn: 'Balanced',
    pixelRatioCap: 1.25,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    chunkStreamingRadiusM: 480,
    lodHighDetailDistanceM: 165,
    cameraFarM: 1650,
    maxAnisotropy: 4,
    targetFps: 60,
    vramBudgetMb: 512,
    drawCallBudget: 320,
  },
  high: {
    id: 'balanced',
    labelAr: 'Balanced · متوازن',
    labelEn: 'Balanced',
    pixelRatioCap: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    chunkStreamingRadiusM: 520,
    lodHighDetailDistanceM: 185,
    cameraFarM: 1800,
    maxAnisotropy: 8,
    targetFps: 60,
    vramBudgetMb: 768,
    drawCallBudget: 400,
  },
  ultra: {
    id: 'ultra',
    labelAr: 'Ultra · فائق',
    labelEn: 'Ultra',
    pixelRatioCap: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    chunkStreamingRadiusM: 640,
    lodHighDetailDistanceM: 240,
    cameraFarM: 2100,
    maxAnisotropy: 16,
    targetFps: 60,
    vramBudgetMb: 1024,
    drawCallBudget: 560,
  },
};

export function getMobileProfile(quality: GraphicsQuality): MobileQualityProfile {
  return MOBILE_QUALITY_PROFILES[quality] || MOBILE_QUALITY_PROFILES.medium;
}
