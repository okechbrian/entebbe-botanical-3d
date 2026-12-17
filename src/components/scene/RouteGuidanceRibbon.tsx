'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS, trailGraph } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { useGardenStore } from '@/lib/store/useGardenStore';

/**
 * Generates a crisp animated directional chevron CanvasTexture for the glowing 3D walking route ribbon.
 */
function createChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 256);

  // Soft cyan-emerald core glow strip
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
  grad.addColorStop(0.25, 'rgba(56, 189, 248, 0.35)');
  grad.addColorStop(0.5, 'rgba(110, 231, 183, 0.72)');
  grad.addColorStop(0.75, 'rgba(56, 189, 248, 0.35)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Forward-pointing directional chevrons
  ctx.strokeStyle = 'rgba(240, 253, 250, 0.95)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [72, 200]) {
    ctx.beginPath();
    ctx.moveTo(26, cy + 34);
    ctx.lineTo(64, cy - 16);
    ctx.lineTo(102, cy + 34);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function RouteGuidanceRibbon() {
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const forward = useGardenStore((s) => s.forward);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);

  const chevronTex = useMemo(() => createChevronTexture(), []);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  useEffect(() => {
    return () => {
      chevronTex.dispose();
    };
  }, [chevronTex]);

  const ribbonData = useMemo(() => {
    if (plannedRoute.length === 0) return null;

    // Collect world waypoints along current edge + remaining A* planned route
    const rawPts: THREE.Vector3[] = [];
    const pushPoint = (x: number, z: number) => {
      const prev = rawPts[rawPts.length - 1];
      if (!prev || Math.hypot(x - prev.x, z - prev.z) > 1.2) {
        const y = sampleElevation(x, z, gardensGIS.elevationGrid) + 0.24;
        rawPts.push(new THREE.Vector3(x, y, z));
      }
    };

    const curPts = trailGraph.getDirectedPoints(currentEdgeId, forward);
    for (const [x, z] of curPts) pushPoint(x, z);
    for (const step of plannedRoute) {
      const pts = trailGraph.getDirectedPoints(step.edge.id, step.forward);
      for (const [x, z] of pts) pushPoint(x, z);
    }

    if (rawPts.length < 2) return null;

    // Resample cleanly along a centripetal Catmull-Rom curve for smooth ground hugging
    const curve =
      rawPts.length >= 3
        ? new THREE.CatmullRomCurve3(rawPts, false, 'centripetal', 0.5)
        : new THREE.LineCurve3(rawPts[0], rawPts[1]);

    const totalLen = curve.getLength();
    const divisions = Math.max(12, Math.min(360, Math.ceil(totalLen / 2.2)));
    const halfW = 0.72;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= divisions; i++) {
      const u = i / divisions;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      const tLen = Math.hypot(t.x, t.z) || 1;
      const rx = -t.z / tLen;
      const rz = t.x / tLen;

      const lx = p.x - rx * halfW;
      const lz = p.z - rz * halfW;
      const rxp = p.x + rx * halfW;
      const rzp = p.z + rz * halfW;

      const ly = sampleElevation(lx, lz, gardensGIS.elevationGrid) + 0.23;
      const ry = sampleElevation(rxp, rzp, gardensGIS.elevationGrid) + 0.23;

      positions.push(lx, ly, lz, rxp, ry, rzp);
      const vCoord = (u * totalLen) / 3.2;
      uvs.push(0, vCoord, 1, vCoord);

      if (i > 0) {
        const b = (i - 1) * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, [currentEdgeId, forward, plannedRoute]);

  useEffect(() => {
    return () => {
      ribbonData?.dispose();
    };
  }, [ribbonData]);

  // Animate directional chevrons streaming forward along the route
  useFrame((_, delta) => {
    if (matRef.current?.map) {
      matRef.current.map.offset.y -= delta * 1.35;
    }
  });

  if (!ribbonData) return null;

  return (
    <mesh geometry={ribbonData} renderOrder={4}>
      <meshBasicMaterial
        ref={matRef}
        map={chevronTex}
        transparent
        opacity={0.92}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
