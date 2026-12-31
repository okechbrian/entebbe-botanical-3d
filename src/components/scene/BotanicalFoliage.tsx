'use client';

import { useGLTF } from '@react-three/drei';
import { habitatAt, stampTrees, understory } from '@/lib/geometry/forestFloor';
import { nearbyInstances } from '@/lib/geometry/nearbyInstances';
import { useWoodland } from '@/components/scene/useWoodland';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ENTRY_GATES, gardensGIS } from '@/lib/gis/data';
import { site, order, type Point } from '@/lib/adventure/fieldbook';
import { leafClump, leafMaterial } from '@/lib/geometry/understory';
import { clearingWeight, origin } from '@/lib/adventure/motor';
import { rimDistance } from '@/lib/character/crossing';
import { pointInPolygon2D, sampleElevation } from '@/lib/gis/projection';
import { useGardenSurfaces } from '@/components/scene/useGardenSurfaces';
import {
  applyWindSwayShader,
  createButtressTrunkGeometry,
  createCurvedPalmTrunkGeometry,
  createPalmCrownGeometry,
  createPapyrusUmbelGeometry,
  windUniforms,
} from '@/lib/geometry/botanicalGeometries';
import { useGardenStore } from '@/lib/store/useGardenStore';

function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function minDistToTrails(x: number, z: number): number {
  let minD = Infinity;
  for (const edge of gardensGIS.edges) {
    const pts = edge.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0];
      const az = pts[i][1];
      const bx = pts[i + 1][0];
      const bz = pts[i + 1][1];
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
      const d = Math.hypot(x - (ax + t * vx), z - (az + t * vz));
      if (d < minD) minD = d;
    }
  }
  return minD;
}

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  kind: 'rainforest_fig' | 'palm' | 'arboretum' | 'medicinal';
}

export function BotanicalFoliage({ adventure=false, floor }: { adventure?:boolean; floor:THREE.DataTexture }) {
  const quality = useGardenStore((s) => s.quality);
  const {nodes}=useGLTF('/models/forest-floor.glb');
  const thicketRef=useRef<THREE.InstancedMesh>(null);
  const rosetteRef=useRef<THREE.InstancedMesh>(null);
  const woodland = useWoodland();
  const { bark } = useGardenSurfaces();

  const batches = useRef<ReturnType<typeof nearbyInstances>[]>([]);
  const figTrunkRef = useRef<THREE.InstancedMesh>(null);
  const figCanopyRef = useRef<THREE.InstancedMesh>(null);
  const lianaRef = useRef<THREE.InstancedMesh>(null);

  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);

  const arbTrunkRef = useRef<THREE.InstancedMesh>(null);
  const arbCanopyRef = useRef<THREE.InstancedMesh>(null);

  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const blossomRef = useRef<THREE.InstancedMesh>(null);
  const papyrusStemRef = useRef<THREE.InstancedMesh>(null);
  const papyrusHeadRef = useRef<THREE.InstancedMesh>(null);

  // Sculpted organic botanical geometries + GPU wind-sway materials
  const assets = useMemo(() => {
    const figTrunkGeo = createButtressTrunkGeometry();
    const palmTrunkGeo = createCurvedPalmTrunkGeometry();
    const palmCrownGeo = createPalmCrownGeometry();
    const papyrusHeadGeo = createPapyrusUmbelGeometry();


    const palmCrownMat = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    applyWindSwayShader(palmCrownMat, 0.34);


    const papyrusMat = new THREE.MeshStandardMaterial({
      color: '#7ba644',
      roughness: 0.8,
    });
    applyWindSwayShader(papyrusMat, 0.28);

    const lianaMat = leafMaterial(.038);
    const rosetteMat = leafMaterial(.068);

    return {
      shrubs:leafClump('broad'), foliage:leafMaterial(.14), flowers:leafClump('flower'),
      figTrunkGeo,
      palmTrunkGeo,
      palmCrownGeo,
      papyrusHeadGeo,
      palmCrownMat,
      papyrusMat,
      lianaMat, rosetteMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.shrubs.dispose();assets.foliage.dispose();assets.flowers.dispose();
      assets.figTrunkGeo.dispose();
      assets.palmTrunkGeo.dispose();
      assets.palmCrownGeo.dispose();
      assets.papyrusHeadGeo.dispose();
      assets.palmCrownMat.dispose();
      assets.papyrusMat.dispose();
      assets.lianaMat.dispose();assets.rosetteMat.dispose();
    };
  }, [assets]);

  const live = useGardenStore(s=>s.mode==='tour' && s.gpsMode==='live');
  const placements = useMemo(() => {
    const rand = createRng(20261898);
    const trees: TreePlacement[] = [];
    const shrubs: { x: number; y: number; z: number; scale: number; rotY: number }[] = [];
    const blossoms: { x: number; y: number; z: number; scale: number; hue: number }[] = [];
    const papyrus: { x: number; y: number; z: number; scale: number }[] = [];

    const maxAttempts = quality === 'ultra' ? 1800 : quality === 'high' ? 1200 : 650;
    const minShoreDist = 4.2;

    const shoreXAtZ = (z: number) => {
      let bestX = 280;
      let bestDz = Infinity;
      for (const p of gardensGIS.shoreline) {
        const dz = Math.abs(p[1] - z);
        if (dz < bestDz) {
          bestDz = dz;
          bestX = p[0];
        }
      }
      return bestX;
    };

    // 1. Dedicated Trail-Corridor Jungle & Avenue Framing (guarantees lush trees, ferns, and tropical flowers right beside every trail!)
    const corridorStep = quality === 'balanced' ? 13 : 8.5;
    for (const edge of gardensGIS.edges) {
      const pts = edge.points;
      for (let sIdx = 0; sIdx < pts.length - 1; sIdx++) {
        const a = pts[sIdx];
        const b = pts[sIdx + 1];
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segLen < 3) continue;
        const tx = (b[0] - a[0]) / segLen;
        const tz = (b[1] - a[1]) / segLen;
        const rx = -tz;
        const rz = tx;
        const steps = Math.max(1, Math.floor(segLen / corridorStep));

        for (let k = 0; k < steps; k++) {
          const u = (k + 0.25 + rand() * 0.5) / steps;
          const cx = a[0] + (b[0] - a[0]) * u;
          const cz = a[1] + (b[1] - a[1]) * u;

          if (adventure && clearingWeight(cx-origin.x,cz-origin.z)>0) continue;
          for (const side of [-1, 1] as const) {
            // Trailside fern/shrub + wildflower border (4.0m - 6.8m from centerline)
            if (rand() < (quality === 'balanced' ? 0.52 : 0.78)) {
              const sOff = (4.1 + rand() * 2.7) * side;
              const sx = cx + rx * sOff + (rand() - 0.5) * 1.4;
              const sz = cz + rz * sOff + (rand() - 0.5) * 1.4;
              if (sx <= shoreXAtZ(sz) - 3.2 && minDistToTrails(sx, sz) >= 3.65) {
                const sy = sampleElevation(sx, sz, gardensGIS.elevationGrid);
                const sc = 0.75 + rand() * 0.95;
                shrubs.push({ x: sx, y: sy, z: sz, scale: sc, rotY: rand() * Math.PI * 2 });
                if (rand() < 0.62) {
                  blossoms.push({
                    x: sx + (rand() - 0.5) * 0.7,
                    y: sy + 0.85 * sc,
                    z: sz + (rand() - 0.5) * 0.7,
                    scale: 0.7 + rand() * 0.7,
                    hue: rand(),
                  });
                }
              }
            }

            // Towering trailside canopy trees (5.4m - 15.5m from centerline)
            if (rand() < (quality === 'balanced' ? 0.58 : 0.85)) {
              const tOff = (5.5 + rand() * 10.0) * side;
              const wx = cx + rx * tOff + (rand() - 0.5) * 2.5;
              const wz = cz + rz * tOff + (rand() - 0.5) * 2.5;
              if (wx <= shoreXAtZ(wz) - minShoreDist && minDistToTrails(wx, wz) >= 4.2) {
                const wy = sampleElevation(wx, wz, gardensGIS.elevationGrid);
                let kind: TreePlacement['kind'] = 'arboretum';
                if (edge.zone === 'rainforest') {
                  kind = rand() < 0.76 ? 'rainforest_fig' : 'palm';
                } else if (edge.zone === 'lakeshore') {
                  kind = rand() < 0.72 ? 'palm' : 'arboretum';
                } else if (edge.zone === 'arboretum') {
                  kind = rand() < 0.48 ? 'palm' : 'arboretum';
                } else if (edge.zone === 'medicinal') {
                  kind = rand() < 0.5 ? 'medicinal' : 'arboretum';
                } else {
                  kind = rand() < 0.38 ? 'palm' : 'arboretum';
                }
                trees.push({
                  x: wx,
                  y: wy,
                  z: wz,
                  scale: (kind === 'rainforest_fig' ? 1.15 : 0.92) + rand() * 0.75,
                  rotY: rand() * Math.PI * 2,
                  kind,
                });
              }
            }
          }
        }
      }
    }

    // 2. Broader Park & Peninsula Canopy Fill
    for (let i = 0; i < maxAttempts; i++) {
      const x = -280 + rand() * 820;
      const z = -540 + rand() * 1080;
      if (adventure && clearingWeight(x-origin.x,z-origin.z)>0) continue;
      if (!pointInPolygon2D(x, z, gardensGIS.parkBoundary)) continue;
      if (x > shoreXAtZ(z) - minShoreDist) continue;

      const trailDist = minDistToTrails(x, z);
      if (trailDist < 3.7) continue;

      const y = sampleElevation(x, z, gardensGIS.elevationGrid);
      const inRainforest = z < -50 && x > -55 && x < 220;
      const inMedicinal = x >= -190 && x <= 25 && z >= -50 && z <= 135;
      const inArboretum = z > 125 && x < 230;

      if (trailDist < 7.5 && rand() < 0.55) {
        shrubs.push({ x, y, z, scale: 0.7 + rand() * 0.9, rotY: rand() * Math.PI * 2 });
        continue;
      }

      let kind: TreePlacement['kind'] = 'arboretum';
      if (inRainforest) kind = rand() < 0.8 ? 'rainforest_fig' : 'arboretum';
      else if (inArboretum) kind = rand() < 0.52 ? 'palm' : 'arboretum';
      else if (inMedicinal) kind = rand() < 0.45 ? 'medicinal' : 'arboretum';
      else if (x > 180) kind = rand() < 0.58 ? 'palm' : 'arboretum';

      trees.push({
        x,
        y,
        z,
        scale: (kind === 'rainforest_fig' ? 1.12 : 0.88) + rand() * 0.72,
        rotY: rand() * Math.PI * 2,
        kind,
      });
    }

    // Broken background canopy beyond the west fence. Leave the road and gate axis open.
    const [north,south] = ENTRY_GATES;
    const groveRand = createRng(1898);
    const groves = quality === 'balanced' ? 16 : 28;
    for (let i=0; i<groves; i++) {
      const cx = north.x - 32 - groveRand()*64;
      const cz = north.z + (i%2 ? 1 : -1)*(24 + groveRand()*175);
      for (let j=0; j<4; j++) {
        const x = cx + groveRand()*16-8, z = cz + groveRand()*16-8;
        if (pointInPolygon2D(x,z,gardensGIS.parkBoundary) || minDistToTrails(x,z)<8 ||
            x > shoreXAtZ(z)-minShoreDist) continue;
        trees.push({ x,z,y:sampleElevation(x,z,gardensGIS.elevationGrid),
          kind:'arboretum',scale:.7+groveRand()*.68,rotY:groveRand()*Math.PI*2 });
      }
    }

    // Stagger the avenue beyond the ticket office, keeping the mapped path clear.
    for (let i=0; i<36; i++) {
      const x = north.x + 10 + groveRand()*49;
      const z = north.z + (i%2 ? 1 : -1)*(6 + groveRand()*24);
      if (!pointInPolygon2D(x,z,gardensGIS.parkBoundary) || minDistToTrails(x,z)<6) continue;
      trees.push({ x,z,y:sampleElevation(x,z,gardensGIS.elevationGrid),
        kind:i%5 ? 'arboretum' : 'palm',scale:.74+groveRand()*.58,rotY:groveRand()*Math.PI*2 });
    }

    const reedStep = quality === 'balanced' ? 3 : 1;
    for (let i = 0; i < gardensGIS.shoreline.length; i += reedStep) {
      const p = gardensGIS.shoreline[i];
      if (p[1] < -550 || p[1] > 560) continue;
      const clusterCount = quality === 'ultra' ? 6 : 3;
      for (let c = 0; c < clusterCount; c++) {
        const px = p[0] - 2 + (rand() - 0.5) * 9;
        const pz = p[1] + (rand() - 0.5) * 9;
        const py = Math.max(0.05, sampleElevation(px, pz, gardensGIS.elevationGrid) - 0.2);
        papyrus.push({ x: px, y: py, z: pz, scale: 0.8 + rand() * 0.75 });
      }
    }

    // Keep the specimen silhouettes and the sprint line clear, even on Ultra.
    const sites=order.filter(id=>id!=='rainforest').map(id=>({...site(id),id}));
    const outsideSite=(p:Point)=>
      !(Math.abs(p.x-north.x)<7 && Math.abs(p.z-north.z)<14) &&
      Math.hypot(p.x-south.x,p.z-south.z)>8 && (live||rimDistance(p.x,p.z)<-5) && (!adventure||!sites.some(s=>
      Math.abs(p.x-s.x)<9 && p.z<s.z+6 && p.z>s.z-(s.id==='arboretum'?30:11)));
    const canopy=trees.filter(outsideSite);
    // Keep the established tree and trail layout identical across regeneration.
    const thickets=[];
    const rosettes=[];
    const scatter=createRng(381);
    for(const t of canopy){
      const id=habitatAt(t.x,t.z);
      const style=understory[id];
      const count=quality==='balanced'?Math.ceil(style.density*.72):style.density;
      for(let i=0;i<count;i++){
        const angle=t.rotY+i*2.4;
        const r=(t.kind==='rainforest_fig'?2.4:1.05)*t.scale+scatter()*2.4;
        const x=t.x+Math.cos(angle)*r, z=t.z+Math.sin(angle)*r;
        const size=.46+scatter()*.73;
        if(!outsideSite({x,z}) || x>shoreXAtZ(z)-4 || minDistToTrails(x,z)<3.4+style.width*size)continue;
        if(adventure && clearingWeight(x-origin.x,z-origin.z)>0)continue;
        const y=sampleElevation(x,z,gardensGIS.elevationGrid);
        rosettes.push({x,z,y,angle,size,style});
        if(i===0 || (id==='rainforest' && i%2===0))thickets.push({x,z,y,angle,size,style});
      }
    }
    // Broken drifts along both sides of surveyed trails. The large plants
    // stay back from the walking line, even at bends and intersections.
    for(const edge of gardensGIS.edges){
      const style=understory[edge.zone];
      const step=(quality==='balanced'?24:17)/style.density;
      for(let j=1;j<edge.points.length;j++){
        const [ax,az]=edge.points[j-1], [bx,bz]=edge.points[j];
        const length=Math.hypot(bx-ax,bz-az);
        for(let along=scatter()*step;along<length;along+=step){
          const offset=(scatter()<.5?-1:1)*(4.8+scatter()*6);
          const x=ax+((bx-ax)*along-(bz-az)*offset)/length;
          const z=az+((bz-az)*along+(bx-ax)*offset)/length;
          if(!outsideSite({x,z}) || x>shoreXAtZ(z)-4 || minDistToTrails(x,z)<4.55)continue;
          if(adventure && clearingWeight(x-origin.x,z-origin.z)>0)continue;
          const y=sampleElevation(x,z,gardensGIS.elevationGrid);
          const angle=scatter()*Math.PI*2;
          const size=.57+.52*scatter();
          if(scatter()<.52)thickets.push({x,y,z,angle,size,style});
          else rosettes.push({x,y,z,angle,size,style});
        }
      }
    }
    return {
      rosettes, thickets, canopy,
      figs: canopy.filter((t) => t.kind === 'rainforest_fig'),
      palms: canopy.filter((t) => t.kind === 'palm'),
      arbs: canopy.filter((t) => t.kind === 'arboretum' || t.kind === 'medicinal'),
      shrubs:shrubs.filter(outsideSite),
      blossoms:blossoms.filter(outsideSite),
      papyrus:papyrus.filter(outsideSite),
    };
  }, [quality, adventure,live]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    stampTrees(floor,placements.canopy);
    // Low secondary crowns break up bare trunk lines. Keep the lowest
    // leaves below grade and the entire patch inside the trail setback.
    placements.thickets.forEach(({x,z,y,angle,size,style},i)=>{
      dummy.position.set(x,y+.23*style.height*size,z);
      dummy.rotation.set(.18*Math.cos(angle),angle,.3*Math.sin(angle));
      dummy.scale.set(.59*style.width,.43*style.height,.56*style.width).multiplyScalar(size);
      dummy.updateMatrix();
      thicketRef.current?.setMatrixAt(i,dummy.matrix);
      thicketRef.current?.setColorAt(i,color.set(style.tint).multiplyScalar(1.14+.12*(i%4)));
    });
    const rosette=rosetteRef.current;
    placements.rosettes.forEach(({x,y,z,size,angle,style},i)=>{
      dummy.position.set(x,y,z);
      dummy.rotation.set(0,angle,0);
      dummy.scale.set(style.width,style.height,style.width).multiplyScalar(size);
      dummy.updateMatrix();
      rosette?.setMatrixAt(i,dummy.matrix);
      rosette?.setColorAt(i,color.set(style.tint).multiplyScalar(.78+.08*(i%5)));
    });

    // 1. Giant Rainforest Buttress Figs + Hanging Lianas
    placements.figs.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.25, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      figTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      // Two staggered leaf sprays share the woodland texture and one draw.
      for(let layer=0;layer<2;layer++){
        const offset=(layer?1.94:-1.32)*t.scale;
        dummy.position.set(t.x+Math.cos(t.rotY)*offset,t.y+(layer?10.6:12.3)*t.scale,
          t.z+Math.sin(t.rotY)*offset);
        dummy.rotation.set(.08,t.rotY+layer*1.7,.14);
        dummy.scale.set(layer?1.65:1.93,layer?1.04:1.34,1.65).multiplyScalar(t.scale);
        dummy.updateMatrix();
        figCanopyRef.current?.setMatrixAt(i*2+layer,dummy.matrix);
        color.set(layer?'#b0c899':'#e3efa9').multiplyScalar(1+.075*(i%5));
        figCanopyRef.current?.setColorAt(i*2+layer,color);
      }

      dummy.position.set(
        t.x + Math.cos(t.rotY) * 2.8 * t.scale,
        t.y + 7.2 * t.scale,
        t.z + Math.sin(t.rotY) * 2.8 * t.scale
      );
      dummy.rotation.set(0.05, t.rotY, 0.04);
      dummy.scale.set(1, t.scale * 0.9, 1);
      dummy.updateMatrix();
      lianaRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (figTrunkRef.current) figTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (figCanopyRef.current) {
      figCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (figCanopyRef.current.instanceColor) figCanopyRef.current.instanceColor.needsUpdate = true;
    }
    if (lianaRef.current) lianaRef.current.instanceMatrix.needsUpdate = true;

    // 2. Curved Royal & Oil Palms with Arched Fronds
    placements.palms.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      palmTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      // Crown sits at tip of curved palm trunk (0.15, 11.2, 0.1) rotated by rotY
      const cosR = Math.cos(t.rotY);
      const sinR = Math.sin(t.rotY);
      const tipX = (0.15 * cosR + 0.1 * sinR) * t.scale;
      const tipZ = (-0.15 * sinR + 0.1 * cosR) * t.scale;
      dummy.position.set(t.x + tipX, t.y + 11.0 * t.scale, t.z + tipZ);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      palmCrownRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.28 + (i % 4) * 0.015, 0.62, 0.27 + (i % 3) * 0.03);
      palmCrownRef.current?.setColorAt(i, color);
    });
    if (palmTrunkRef.current) palmTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (palmCrownRef.current) {
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      if (palmCrownRef.current.instanceColor) palmCrownRef.current.instanceColor.needsUpdate = true;
    }

    // 3. Forked Arboretum & Medicinal Shade Trees
    placements.arbs.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      arbTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 8.3 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      arbCanopyRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.3 + (i % 6) * 0.015, 0.21, 0.52 + (i % 4) * 0.095);
      arbCanopyRef.current?.setColorAt(i, color);
    });
    if (arbTrunkRef.current) arbTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (arbCanopyRef.current) {
      arbCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (arbCanopyRef.current.instanceColor) arbCanopyRef.current.instanceColor.needsUpdate = true;
    }

    // 4. Ferns & Medicinal Shrubs
    placements.shrubs.forEach((s, i) => {
      dummy.position.set(s.x, s.y - .04, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scale * 1.25, s.scale * 0.72, s.scale * 1.25);
      dummy.updateMatrix();
      shrubRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.29 + (i % 5) * 0.018, 0.58, 0.25 + (i % 4) * 0.035);
      shrubRef.current?.setColorAt(i, color);
    });
    if (shrubRef.current) {
      shrubRef.current.instanceMatrix.needsUpdate = true;
      if (shrubRef.current.instanceColor) shrubRef.current.instanceColor.needsUpdate = true;
    }

    // 4b. Tropical Wildflower & Heliconia Blossoms along Trails
    const blossomPalette = ['#f43f5e', '#fb923c', '#facc15', '#e879f9', '#ff5733'];
    placements.blossoms.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(.5, i * 1.1, .28);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      blossomRef.current?.setMatrixAt(i, dummy.matrix);
      color.set(blossomPalette[i % blossomPalette.length]);
      blossomRef.current?.setColorAt(i, color);
    });
    if (blossomRef.current) {
      blossomRef.current.instanceMatrix.needsUpdate = true;
      if (blossomRef.current.instanceColor) blossomRef.current.instanceColor.needsUpdate = true;
    }

    // 5. Papyrus Wetland Reeds with Umbel Tufts
    placements.papyrus.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 1.4 * p.scale, p.z);
      dummy.rotation.set(0.05, i * 0.7, 0.04);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      papyrusStemRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 2.85 * p.scale, p.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      papyrusHeadRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (papyrusStemRef.current) papyrusStemRef.current.instanceMatrix.needsUpdate = true;
    if (papyrusHeadRef.current) papyrusHeadRef.current.instanceMatrix.needsUpdate = true;
    const balanced = quality === 'balanced';
    const detail = balanced ? 56 : 96;
    const trees = balanced ? 145 : 245;
    batches.current = [];
    for (const ref of [figTrunkRef, figCanopyRef, palmTrunkRef, palmCrownRef, arbTrunkRef, arbCanopyRef]) {
      if (ref.current) batches.current.push(nearbyInstances(ref.current, trees));
    }
    if(thicketRef.current)batches.current.push(nearbyInstances(thicketRef.current,balanced?65:92));
    if(rosette)batches.current.push(nearbyInstances(rosette,balanced?38:64));
    for (const ref of [shrubRef, blossomRef, papyrusStemRef, papyrusHeadRef, lianaRef]) {
      if (ref.current) batches.current.push(nearbyInstances(ref.current, detail));
    }
  }, [placements, quality, floor]);

  // Advance shared GPU wind-sway clock uniform
  useFrame(({ clock, camera }) => {
    for (const update of batches.current) update(camera.position.x, camera.position.z);
    if(!adventure)windUniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <group>
      {/* Giant Rainforest Buttress Figs */}
      {placements.figs.length > 0 && (
        <>
          <instancedMesh
            ref={figTrunkRef}
            args={[assets.figTrunkGeo, undefined, placements.figs.length]}
            frustumCulled={false}
            castShadow={adventure || quality !== 'balanced'}
            receiveShadow={quality === 'ultra'}
          >
            <meshStandardMaterial
              color="#96846b"
              map={bark}
              bumpMap={bark}
              bumpScale={0.18}
              roughness={0.94}
            />
          </instancedMesh>
          <instancedMesh
            ref={figCanopyRef}
            args={[woodland.crown, woodland.canopy, placements.figs.length*2]}
            frustumCulled={false}
            castShadow={adventure || quality !== 'balanced'}
            receiveShadow={quality === 'ultra'}
          />
          <instancedMesh
            ref={lianaRef}
            args={[(nodes.Liana as THREE.Mesh).geometry, assets.lianaMat, placements.figs.length]}
            frustumCulled={false}
          />
        </>
      )}

      {/* Curved Royal & Oil Palms with Arched Fronds */}
      {placements.palms.length > 0 && (
        <>
          <instancedMesh
            ref={palmTrunkRef}
            args={[assets.palmTrunkGeo, undefined, placements.palms.length]}
            frustumCulled={false}
            castShadow={adventure || quality !== 'balanced'}
          >
            <meshStandardMaterial color="#85715c" roughness={0.92} />
          </instancedMesh>
          <instancedMesh
            ref={palmCrownRef}
            args={[assets.palmCrownGeo, assets.palmCrownMat, placements.palms.length]}
            frustumCulled={false}
            castShadow={adventure || quality !== 'balanced'}
          />
        </>
      )}

      {/* Forked Arboretum & Medicinal Shade Trees */}
      {placements.arbs.length > 0 && (
        <>
          <instancedMesh
            ref={arbTrunkRef}
            args={[woodland.trunk, undefined, placements.arbs.length]}
            frustumCulled={false}
            castShadow={adventure || quality !== 'balanced'}
            receiveShadow={quality === 'ultra'}
          >
            <meshStandardMaterial
              color="#96846b"
              map={bark}
              bumpMap={bark}
              bumpScale={0.12}
              roughness={0.92}
            />
          </instancedMesh>
          <instancedMesh
            ref={arbCanopyRef}
            args={[woodland.crown, woodland.canopy, placements.arbs.length]}
            frustumCulled={false}
            castShadow={adventure || quality !== 'balanced'}
            receiveShadow={quality === 'ultra'}
          />
        </>
      )}

      {/* Ferns & Medicinal Shrubs */}
      {placements.shrubs.length > 0 && (
        <instancedMesh
          ref={shrubRef}
          args={[assets.shrubs, assets.foliage, placements.shrubs.length]}
          frustumCulled={false}
          receiveShadow={quality === 'ultra'}
        />
      )}

      {/* Tropical Heliconia & Hibiscus Trailside Blossoms */}
      {placements.blossoms.length > 0 && (
        <instancedMesh
          ref={blossomRef}
          args={[assets.flowers, undefined, placements.blossoms.length]}
          frustumCulled={false}
        >

          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            side={THREE.DoubleSide} vertexColors emissiveIntensity={0.05}
            roughness={0.6}
          />
        </instancedMesh>
      )}

      {/* Lake Victoria Papyrus Wetland Reeds */}
      {placements.papyrus.length > 0 && (
        <>
          <instancedMesh
            ref={papyrusStemRef}
            args={[undefined, undefined, placements.papyrus.length]}
            frustumCulled={false}
          >
            <cylinderGeometry args={[0.04, 0.07, 2.8, 5]} />
            <meshStandardMaterial color="#588c3b" roughness={0.85} />
          </instancedMesh>
          <instancedMesh
            ref={papyrusHeadRef}
            args={[assets.papyrusHeadGeo, assets.papyrusMat, placements.papyrus.length]}
            frustumCulled={false}
          />
        </>
      )}

      <instancedMesh ref={thicketRef} frustumCulled={false} receiveShadow
        args={[woodland.crown,woodland.canopy,placements.thickets.length]} />
      <instancedMesh ref={rosetteRef} frustumCulled={false} receiveShadow
        args={[(nodes.Rosette as THREE.Mesh).geometry,assets.rosetteMat,placements.rosettes.length]} />
    </group>
  );
}
