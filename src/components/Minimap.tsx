import { useEffect, useRef } from 'react';
import { LANDMARKS, ROAD_NODES, ROAD_SEGMENTS } from '../game/ibbGeo';
import type { ActiveMissionState } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  trafficDots: Array<{ x: number; z: number; isRacer?: boolean; isRemotePlayer?: boolean }>;
  activeMission: ActiveMissionState | null;
}

export function Minimap({ playerX, playerZ, playerHeading, trafficDots, activeMission }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = 0.28; // Zoomed cleanly onto surrounding city blocks

    ctx.clearRect(0, 0, size, size);

    // Highland terrain backing
    ctx.fillStyle = '#151e18';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    const toX = (wx: number) => (wx - playerX) * scale;
    const toY = (wz: number) => (wz - playerZ) * scale;

    // Subtle map grid rings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();

    // Draw real Ibb road corridors
    for (const seg of ROAD_SEGMENTS) {
      ctx.beginPath();
      seg.points.forEach((p, idx) => {
        const mx = toX(p.x);
        const my = toY(p.z);
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.strokeStyle = seg.type === 'mountain' ? '#587854' : seg.type === 'ring' ? '#8c8a7e' : '#a8a596';
      ctx.lineWidth = seg.type === 'avenue' ? 3.5 : 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Roundabouts
    for (const node of ROAD_NODES) {
      if (!node.isRoundabout) continue;
      ctx.fillStyle = '#2f6d47';
      ctx.beginPath();
      ctx.arc(toX(node.x), toY(node.z), (node.radius || 12) * scale * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Landmarks (Fuel stations & Mosque)
    for (const lm of LANDMARKS) {
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      if (Math.abs(lx) > half + 8 || Math.abs(ly) > half + 8) continue;
      if (lm.type === 'fuel') {
        ctx.fillStyle = '#e05344';
        ctx.fillRect(lx - 3, ly - 3, 6, 6);
      } else if (lm.type === 'mosque') {
        ctx.fillStyle = '#48b876';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Traffic, Race opponents & Live Multiplayer Players
    for (const t of trafficDots) {
      const tx = toX(t.x);
      const ty = toY(t.z);
      if (Math.abs(tx) > half + 4 || Math.abs(ty) > half + 4) continue;
      if (t.isRemotePlayer) {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0e1410';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = t.isRacer ? '#f28b3b' : '#b8c4c2';
        ctx.beginPath();
        ctx.arc(tx, ty, t.isRacer ? 3 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active Mission Checkpoint
    if (activeMission && activeMission.active) {
      const cp = activeMission.checkpoints[activeMission.currentIndex];
      if (cp) {
        const cx = toX(cp.x);
        const cy = toY(cp.z);
        const dist = Math.hypot(cx, cy);
        const clampR = half - 10;
        const dx = dist > clampR ? (cx / dist) * clampR : cx;
        const dy = dist > clampR ? (cy / dist) * clampR : cy;
        ctx.fillStyle = cp.kind === 'pickup' ? '#49d68b' : '#f4c44e';
        ctx.strokeStyle = '#0e1410';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(dx, dy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Player heading arrow
    ctx.rotate(-playerHeading);
    ctx.fillStyle = '#f4c44e';
    ctx.strokeStyle = '#0d1410';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }, [playerX, playerZ, playerHeading, trafficDots, activeMission]);

  return (
    <canvas
      ref={canvasRef}
      width={148}
      height={148}
      aria-label="خريطة مدينة إب المصغرة"
      className="block w-[132px] h-[132px] sm:w-[148px] sm:h-[148px] rounded-full border-2 border-[#d9ab43]/55"
    />
  );
}
