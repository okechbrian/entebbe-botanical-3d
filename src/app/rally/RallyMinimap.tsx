'use client';

import { useEffect, useRef } from 'react';
import satelliteMeta from '@/data/satellite-meta.json';
import type { Race } from './race';

/**
 * Compute normalized [0..1] satellite UV for a world (x, z) coordinate.
 */
export function worldToSatelliteUV(x: number, z: number) {
  const u = (x - satelliteMeta.minX) / (satelliteMeta.maxX - satelliteMeta.minX);
  const v = (z - satelliteMeta.minZ) / (satelliteMeta.maxZ - satelliteMeta.minZ);
  return { u, v };
}

/**
 * High Pass-inspired circular heading-up aerial/contour minimap for Red Earth Rally.
 * Renders the real Entebbe satellite mosaic rotated to the player's heading with the
 * rally route spline, rival dots, and central directional arrow.
 */
export function RallyMinimap({ race }: { race: Race }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = '/textures/entebbe-satellite.jpg';
    img.onload = () => {
      imgRef.current = img;
    };
  }, []);

  const { player, track, drivers } = race;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const pxPerMeter = 0.62; // ~190m radius visible cleanly around the car

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Base deep-forest fallback before aerial image loads
    ctx.fillStyle = '#15251e';
    ctx.fillRect(0, 0, size, size);

    // Rotate map heading-up so car travel direction always points straight up
    const angle = player.yaw;
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angle);

    // Draw real Entebbe aerial satellite image in world space
    const sat = imgRef.current;
    if (sat && sat.complete && sat.naturalWidth > 0) {
      const worldW = (satelliteMeta.maxX - satelliteMeta.minX) * pxPerMeter;
      const worldH = (satelliteMeta.maxZ - satelliteMeta.minZ) * pxPerMeter;
      const dx = (satelliteMeta.minX - player.x) * pxPerMeter;
      const dz = (satelliteMeta.minZ - player.z) * pxPerMeter;
      ctx.globalAlpha = 0.86;
      ctx.drawImage(sat, dx, dz, worldW, worldH);
      ctx.globalAlpha = 1;
    }

    // Subtle dark topographic contrast wash
    ctx.fillStyle = 'rgba(11, 22, 18, 0.24)';
    ctx.fillRect(-size, -size, size * 2, size * 2);

    // Draw course road casing + crisp ivory centerline
    const pts = track.road;
    const strokeRoad = (width: number, color: string) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const rx = (pts[i].x - player.x) * pxPerMeter;
        const rz = (pts[i].z - player.z) * pxPerMeter;
        if (i === 0) ctx.moveTo(rx, rz);
        else ctx.lineTo(rx, rz);
      }
      if (track.loop) ctx.closePath();
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    strokeRoad(7.5, 'rgba(16, 20, 22, 0.85)');
    strokeRoad(4.4, '#f7f3e3');

    // Finish/start chequered marker
    const endPt = pts[track.loop ? 0 : pts.length - 1];
    const fx = (endPt.x - player.x) * pxPerMeter;
    const fz = (endPt.z - player.z) * pxPerMeter;
    ctx.fillStyle = '#ffba40';
    ctx.beginPath();
    ctx.arc(fx, fz, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Rival car dots
    for (let i = 1; i < drivers.length; i++) {
      const rival = drivers[i];
      const rx = (rival.x - player.x) * pxPerMeter;
      const rz = (rival.z - player.z) * pxPerMeter;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#08141a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, rz, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // Player directional chevron arrow (always pointing straight up)
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#e6392e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Clean circular glass bezel rim
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [player.x, player.z, player.yaw, track, drivers]);

  return (
    <canvas
      ref={canvasRef}
      width={148}
      height={148}
      aria-label="Course aerial minimap"
      className="rr-minimap"
    />
  );
}
