'use client';

import { CycleContext } from './CycleContext';
import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
import { latLonToENU, sampleElevation } from '@/lib/gis/projection';
import { useGardenStore } from '@/lib/store/useGardenStore';

function groundAt(lat: number, lon: number): [number, number, number] {
  const [x, z] = latLonToENU(lat, lon);
  return [x, sampleElevation(x, z, gardensGIS.elevationGrid), z];
}

// A single additive pass. Fade the silhouette using the angle to the side
// wall, then fade the ends and distant shafts independently of scene fog.
function CanopyLight({points,sun,blocked}:{
  points:number[][];sun:readonly number[];blocked:boolean;
}){
  const cycle=useContext(CycleContext);
  const ref=useRef<THREE.InstancedMesh>(null);
  const uniforms=useMemo(()=>({
    slope:{value:new THREE.Vector2()}, radiance:{value:new THREE.Color()},
  }),[]);
  useLayoutEffect(()=>{
    const matrix=new THREE.Matrix4();
    points.forEach(([x,y,z],i)=>{
      const r=.84+.14*(i%4);
      matrix.makeScale(r,1,r).setPosition(x,y+10.5,z);
      ref.current!.setMatrixAt(i,matrix);
    });
    ref.current!.instanceMatrix.needsUpdate=true;
  },[points]);
  useFrame(()=>{
    const c=cycle?.now;
    const energy=c ? canopyEnergy(c) : blocked?0:1;
    ref.current!.visible=energy>.001;
    if(!ref.current!.visible)return;
    const y=c?16+Math.abs(c.elevation)*38:sun[1];
    uniforms.slope.value.set(c?46*Math.cos(c.angle):sun[0],c?-10:sun[2])
      .multiplyScalar(1/Math.max(1,y)).clampLength(0,.68);
    const warmth=c?c.twilight:Math.min(1,uniforms.slope.value.length());
    uniforms.radiance.value.setRGB(1,.96-.23*warmth,.78-.39*warmth).multiplyScalar(.068*energy);
  });
  return <instancedMesh ref={ref} args={[undefined,undefined,points.length]} renderOrder={2} frustumCulled={false}>
    <cylinderGeometry args={[1.15,4.4,24,16,1,true]}/>
    <shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.BackSide}
      blending={THREE.AdditiveBlending}
      vertexShader={`
        uniform vec2 slope;
        varying vec3 wall, eye;
        varying float height;
        void main(){
          vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
          p.xz+=slope*position.y;
          wall=mat3(viewMatrix)*vec3(normal.x,normal.y*instanceMatrix[0].x-dot(normal.xz,slope),normal.z);
          height=uv.y;
          vec4 v=modelViewMatrix*vec4(p,1.);
          eye=-v.xyz;
          gl_Position=projectionMatrix*v;
        }`}
      fragmentShader={`
        uniform vec3 radiance;
        varying vec3 wall, eye;
        varying float height;
        void main(){
          float d=length(eye);
          float edge=abs(dot(normalize(wall),normalize(eye)));
          float envelope=4.*height*(1.-height);
          float fade=smoothstep(1.,6.,d)*(1.-smoothstep(35.,115.,d));
          gl_FragColor=vec4(radiance,fade*edge*edge*envelope*envelope);
        }`}/>
  </instancedMesh>;
}

export function canopyEnergy(c:{night:boolean;daylight:number;rain:number;clouds:number;mist:number}){
  return c.night?0:c.daylight*(1-c.rain)*(1-.94*c.clouds)*(1-.52*c.mist);
}

/**
 * Pure placement descriptor generator (also unit-testable in Vitest without WebGL).
 */
export function buildUgandanWildlifePlacements() {
  // 6 Great Blue Turacos swooping along the Tarzan rainforest & central avenues
  const turacos = [
    { cx: -65, cz: -75, rx: 46, rz: 34, alt: 10.5, speed: 0.34, phase: 0.0 },
    { cx: 10, cz: -120, rx: 52, rz: 38, alt: 12.2, speed: 0.29, phase: 1.4 },
    { cx: -140, cz: -35, rx: 44, rz: 30, alt: 9.8, speed: 0.36, phase: 2.7 },
    { cx: 95, cz: -45, rx: 48, rz: 36, alt: 11.4, speed: 0.31, phase: 3.9 },
    { cx: -15, cz: 45, rx: 50, rz: 34, alt: 10.8, speed: 0.33, phase: 5.1 },
    { cx: 185, cz: 110, rx: 55, rz: 40, alt: 13.0, speed: 0.27, phase: 0.8 },
  ];

  // 4 Grey Crowned Cranes (Uganda's national bird) gliding gracefully near the Lake Victoria lawns & cove
  const cranes = [
    { cx: 295, cz: 145, rx: 68, rz: 52, alt: 15.5, speed: 0.21, phase: 0.4 },
    { cx: 255, cz: -40, rx: 60, rz: 46, alt: 14.2, speed: 0.23, phase: 2.2 },
    { cx: 140, cz: 195, rx: 64, rz: 48, alt: 16.0, speed: 0.19, phase: 4.1 },
    { cx: -85, cz: 85, rx: 58, rz: 44, alt: 14.8, speed: 0.22, phase: 5.4 },
  ];

  // Foraging Vervet Monkeys (verified on open lawns & Tarzan trails in Entebbe Botanical Gardens)
  const vervets = [
    groundAt(0.06328, 32.47635),
    groundAt(0.06385, 32.47765),
    groundAt(0.06448, 32.47832),
    groundAt(0.06265, 32.47915),
    groundAt(0.06172, 32.48035),
    groundAt(0.06042, 32.48125),
  ];

  // Black-and-White Colobus Monkeys perched high in the Tarzan rainforest canopy
  const colobus = [
    groundAt(0.06452, 32.47855),
    groundAt(0.06415, 32.47892),
    groundAt(0.06365, 32.47812),
    groundAt(0.06295, 32.47958),
  ].map(([x, y, z], i) => [x, y + 5.8 + (i % 2) * 1.6, z] as [number, number, number]);

  // Marabou Stork standing calmly by the lakeside bench (observed in Entebbe Botanical Gardens tour)
  const marabou = groundAt(0.06052, 32.48188);

  // Nile Crocodiles gliding just beneath the Lake Victoria cove surface & lily pads
  const crocodiles = [
    { cx: 365, cz: 215, rx: 14, rz: 9, speed: 0.16, phase: 0.0 },
    { cx: 342, cz: 135, rx: 12, rz: 8, speed: 0.19, phase: 2.4 },
    { cx: 315, cz: -12, rx: 15, rz: 10, speed: 0.15, phase: 4.3 },
  ];

  // Nile Monitor Lizards basking on the eastern rocky headland boulders
  const monitors = [
    groundAt(0.06118, 32.48238),
    groundAt(0.06094, 32.48236),
  ];

  // Volumetric backlit rainforest sunbeam shafts along Tarzan's Jungle & heritage trails
  const sunShafts = [
    groundAt(0.06445, 32.47842),
    groundAt(0.06422, 32.47805),
    groundAt(0.06392, 32.47768),
    groundAt(0.06358, 32.47725),
    groundAt(0.06325, 32.47665),
    groundAt(0.06285, 32.47895),
    groundAt(0.06235, 32.47965),
    groundAt(0.06185, 32.48045),
    groundAt(0.06125, 32.48115),
    groundAt(0.06065, 32.48155),
    groundAt(0.06465, 32.47885),
    groundAt(0.06395, 32.47915),
  ];

  return { turacos, cranes, vervets, colobus, marabou, crocodiles, monitors, sunShafts };
}

/**
 * Active Entebbe Botanical Gardens wildlife & backlit tropical rainforest light shafts.
 * Inspired by real Entebbe Botanical Gardens walking tours and the misty jungle atmosphere benchmark.
 */
export function UgandanWildlife3D({ isNight = false, isRain = false, sun=[14,28,-8] }: { sun?:readonly number[]; isNight?: boolean; isRain?: boolean }) {
  const data = useMemo(() => buildUgandanWildlifePlacements(), []);
  const turacoRefs = useRef<(THREE.Group | null)[]>([]);
  const turacoWingLRefs = useRef<(THREE.Mesh | null)[]>([]);
  const turacoWingRRefs = useRef<(THREE.Mesh | null)[]>([]);
  const craneRefs = useRef<(THREE.Group | null)[]>([]);
  const craneWingLRefs = useRef<(THREE.Mesh | null)[]>([]);
  const craneWingRRefs = useRef<(THREE.Mesh | null)[]>([]);
  const crocRefs = useRef<(THREE.Group | null)[]>([]);
  const vervetRefs = useRef<(THREE.Group | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const waterY = useGardenStore.getState().hydrology.waterLevelY;

    // Swooping Great Blue Turacos (vivid cobalt-blue birds weaving through canopy)
    data.turacos.forEach((b, i) => {
      const grp = turacoRefs.current[i];
      if (!grp) return;
      const ang = t * b.speed + b.phase;
      const x = b.cx + Math.cos(ang) * b.rx;
      const z = b.cz + Math.sin(ang * 1.15) * b.rz;
      const dx = -Math.sin(ang) * b.rx * b.speed;
      const dz = Math.cos(ang * 1.15) * b.rz * b.speed * 1.15;
      const groundY = sampleElevation(x, z, gardensGIS.elevationGrid);
      grp.position.set(x, groundY + b.alt + Math.sin(ang * 2.2) * 1.8, z);
      grp.rotation.set(0, Math.atan2(dx, dz), Math.sin(ang) * 0.22);
      const flap = Math.sin(t * 9.5 + i * 1.7) * 0.65;
      if (turacoWingLRefs.current[i]) turacoWingLRefs.current[i]!.rotation.z = flap;
      if (turacoWingRRefs.current[i]) turacoWingRRefs.current[i]!.rotation.z = -flap;
    });

    // Soaring Grey Crowned Cranes (wide rhythmic wingbeats over lakeside lawns)
    data.cranes.forEach((b, i) => {
      const grp = craneRefs.current[i];
      if (!grp) return;
      const ang = t * b.speed + b.phase;
      const x = b.cx + Math.cos(ang) * b.rx;
      const z = b.cz + Math.sin(ang) * b.rz;
      const dx = -Math.sin(ang) * b.rx;
      const dz = Math.cos(ang) * b.rz;
      const groundY = sampleElevation(x, z, gardensGIS.elevationGrid);
      grp.position.set(x, groundY + b.alt + Math.sin(ang * 1.5) * 1.4, z);
      grp.rotation.set(0, Math.atan2(dx, dz), 0.14);
      const flap = Math.sin(t * 5.2 + i * 2.1) * 0.52;
      if (craneWingLRefs.current[i]) craneWingLRefs.current[i]!.rotation.z = flap;
      if (craneWingRRefs.current[i]) craneWingRRefs.current[i]!.rotation.z = -flap;
    });

    // Gliding Nile Crocodiles half-submerged along Lake Victoria shoreline
    data.crocodiles.forEach((c, i) => {
      const grp = crocRefs.current[i];
      if (!grp) return;
      const ang = t * c.speed + c.phase;
      const x = c.cx + Math.cos(ang) * c.rx;
      const z = c.cz + Math.sin(ang) * c.rz;
      const dx = -Math.sin(ang) * c.rx;
      const dz = Math.cos(ang) * c.rz;
      grp.position.set(x, waterY - 0.04 + Math.sin(t * 1.4 + i) * 0.03, z);
      grp.rotation.set(0, Math.atan2(dx, dz), 0);
    });

    // Subtle foraging bob on Vervet Monkeys
    data.vervets.forEach((_, i) => {
      const grp = vervetRefs.current[i];
      if (!grp) return;
      grp.rotation.y = Math.sin(t * 0.75 + i * 1.9) * 0.55 + i * 1.1;
    });

  });

  return (
    <group name="ugandan-wildlife-and-godrays">
      <CanopyLight points={data.sunShafts} sun={sun} blocked={isNight||isRain}/>

      {/* 2. Swooping Great Blue Turacos */}
      {data.turacos.map((_, i) => (
        <group
          key={`turaco-${i}`}
          ref={(el) => {
            turacoRefs.current[i] = el;
          }}
        >
          {/* Cobalt body + crest + long turquoise-gold tail */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[0.14, 0.42, 5, 8]} />
            <meshStandardMaterial color="#1d63b8" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.14, 0.24]}>
            <coneGeometry args={[0.07, 0.18, 5]} />
            <meshStandardMaterial color="#0f294a" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.04, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.045, 0.14, 5]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.02, -0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <boxGeometry args={[0.16, 0.56, 0.03]} />
            <meshStandardMaterial color="#0ea5e9" roughness={0.5} />
          </mesh>
          {/* Flapping cobalt wings */}
          <mesh
            ref={(el) => {
              turacoWingLRefs.current[i] = el;
            }}
            position={[-0.42, 0.04, 0.02]}
          >
            <boxGeometry args={[0.78, 0.035, 0.28]} />
            <meshStandardMaterial color="#2563eb" roughness={0.5} />
          </mesh>
          <mesh
            ref={(el) => {
              turacoWingRRefs.current[i] = el;
            }}
            position={[0.42, 0.04, 0.02]}
          >
            <boxGeometry args={[0.78, 0.035, 0.28]} />
            <meshStandardMaterial color="#2563eb" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* 3. Soaring Grey Crowned Cranes (Uganda's National Bird) */}
      {data.cranes.map((_, i) => (
        <group
          key={`crane-${i}`}
          ref={(el) => {
            craneRefs.current[i] = el;
          }}
        >
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[0.16, 0.56, 5, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.62} />
          </mesh>
          {/* Extended neck + golden crown tuft */}
          <mesh position={[0, 0.08, 0.52]} rotation={[Math.PI / 2.2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.06, 0.54, 6]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.22, 0.76]}>
            <dodecahedronGeometry args={[0.12, 0]} />
            <meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={0.35} roughness={0.5} />
          </mesh>
          <mesh
            ref={(el) => {
              craneWingLRefs.current[i] = el;
            }}
            position={[-0.78, 0.05, 0.05]}
          >
            <boxGeometry args={[1.45, 0.04, 0.44]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.55} />
          </mesh>
          <mesh
            ref={(el) => {
              craneWingRRefs.current[i] = el;
            }}
            position={[0.78, 0.05, 0.05]}
          >
            <boxGeometry args={[1.45, 0.04, 0.44]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.55} />
          </mesh>
        </group>
      ))}

      {/* 4. Foraging Vervet Monkeys (Olive-grey back, pale belly, black face, long tail) */}
      {data.vervets.map((pos, i) => (
        <group
          key={`vervet-${i}`}
          ref={(el) => {
            vervetRefs.current[i] = el;
          }}
          position={[pos[0], pos[1] + 0.34, pos[2]]}
        >
          <mesh castShadow>
            <capsuleGeometry args={[0.17, 0.32, 6, 8]} />
            <meshStandardMaterial color="#8f977d" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.02, 0.08]}>
            <capsuleGeometry args={[0.12, 0.24, 5, 6]} />
            <meshStandardMaterial color="#e7e5d8" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.24, 0.16]} castShadow>
            <sphereGeometry args={[0.135, 8, 8]} />
            <meshStandardMaterial color="#18181b" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.16, -0.34]} rotation={[0.92, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.036, 0.68, 5]} />
            <meshStandardMaterial color="#7d846c" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* 5. Black-and-White Colobus Monkeys perched in Tarzan's Jungle canopy */}
      {data.colobus.map((pos, i) => (
        <group key={`colobus-${i}`} position={pos} rotation={[0, i * 1.4, 0]}>
          {/* Overhanging mossy perch branch */}
          <mesh position={[0, -0.22, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.15, 2.8, 7]} />
            <meshStandardMaterial color="#4a3420" roughness={0.92} />
          </mesh>
          {/* Jet-black body + iconic white U-mantle & long plumed white tail */}
          <mesh position={[0, 0.26, 0]}>
            <capsuleGeometry args={[0.21, 0.38, 6, 8]} />
            <meshStandardMaterial color="#111317" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.22, -0.14]}>
            <capsuleGeometry args={[0.19, 0.34, 6, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.56, 0.08]}>
            <sphereGeometry args={[0.15, 8, 8]} />
            <meshStandardMaterial color="#111317" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.42, -0.24]} rotation={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.065, 0.03, 1.15, 6]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* 6. Marabou Stork standing near lakeside concrete bench */}
      <group position={[data.marabou[0], data.marabou[1], data.marabou[2]]} rotation={[0, -0.6, 0]}>
        {[-0.1, 0.1].map((lx, li) => (
          <mesh key={li} position={[lx, 0.44, 0]}>
            <cylinderGeometry args={[0.024, 0.024, 0.88, 6]} />
            <meshStandardMaterial color="#d6d3c9" roughness={0.75} />
          </mesh>
        ))}
        <mesh position={[0, 1.02, 0]} rotation={[0.22, 0, 0]} castShadow>
          <capsuleGeometry args={[0.24, 0.45, 6, 10]} />
          <meshStandardMaterial color="#334155" roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.02, 0.12]}>
          <capsuleGeometry args={[0.18, 0.38, 6, 8]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.78} />
        </mesh>
        <mesh position={[0, 1.44, 0.14]}>
          <sphereGeometry args={[0.12, 8, 8]} />
          <meshStandardMaterial color="#e8a598" roughness={0.75} />
        </mesh>
        <mesh position={[0, 1.38, 0.38]} rotation={[Math.PI / 1.9, 0, 0]}>
          <coneGeometry args={[0.055, 0.38, 6]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.5} />
        </mesh>
      </group>

      {/* 7. Gliding Nile Crocodiles along Lake Victoria Cove & Lily Pads */}
      {data.crocodiles.map((_, i) => (
        <group
          key={`croc-${i}`}
          ref={(el) => {
            crocRefs.current[i] = el;
          }}
        >
          <mesh scale={[0.52, 0.24, 2.2]}>
            <sphereGeometry args={[0.85, 10, 8]} />
            <meshStandardMaterial color="#364d32" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.04, 1.85]} scale={[0.32, 0.16, 0.95]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#2f442b" roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.02, -1.95]} scale={[0.24, 0.15, 1.4]}>
            <coneGeometry args={[0.8, 1.2, 6]} />
            <meshStandardMaterial color="#2c4028" roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* 8. Basking Nile Monitor Lizards on Rocky Headland Boulders */}
      {data.monitors.map((pos, i) => (
        <group key={`monitor-${i}`} position={[pos[0], pos[1] + 0.55, pos[2]]} rotation={[0, i * 1.8 + 0.4, 0]}>
          <mesh scale={[0.26, 0.16, 0.92]}>
            <sphereGeometry args={[0.65, 8, 6]} />
            <meshStandardMaterial color="#425236" roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.02, -0.78]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.09, 0.85, 5]} />
            <meshStandardMaterial color="#38472e" roughness={0.62} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
