'use client';

import { ENTRY_GATES, gardensGIS } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { useGLTF, useTexture } from '@react-three/drei';
import { useMemo, useLayoutEffect, useRef } from 'react';
import * as T from 'three';

// One small mesh of seeded verge clumps. Follow the surveyed slope without
// changing the surface used for walking, navigation or collision.
function Verge() {
  const geometry = useMemo(() => {
    const gate = ENTRY_GATES[0];
    const ground = (x:number,z:number) => sampleElevation(gate.x+z,gate.z-x,gardensGIS.elevationGrid);
    const base = ground(0,0);
    const vertices:number[] = [], colors:number[] = [];
    let seed = 367;
    const rand = () => (seed = seed*16807 % 2147483647)/2147483647;
    for (let j=0; j<290; j++) {
      const z = -1.1-rand()*12;
      const x = (j%2 ? 1 : -1)*(2.75+Math.min(2.2,-z*.17)+rand()**2*5);
      const y = ground(x,z)-base-.045;
      const size = .11+rand()*.24;
      for (let k=0;k<9;k++) {
        const angle = rand()*Math.PI*2;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        const bx = x+.12*dx,bz = z+.12*dz;
        const h = size*(.5+rand()*.6);
        vertices.push(bx-.02*dz,y,bz+.02*dx,bx+.02*dz,y,bz-.02*dx,bx+dx*h*.6,y+h,bz+dz*h*.6);
        colors.push(.03,.055,.01,.04,.08,.014,.14+rand()*.19,.28+rand()*.18,.042);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    return geo;
  },[]);
  return <mesh geometry={geometry} receiveShadow>
    <meshStandardMaterial side={T.DoubleSide} vertexColors roughness={.95}/>
  </mesh>;
}

function Hedge() {
  const leaves = useTexture('/rally/fig.webp');
  const sprays = useRef<T.InstancedMesh>(null);
  const cores = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    let seed = 1898;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const obj = new T.Object3D();
    let core = 0, spray = 0;
    for (const side of [-1, 1]) {
      for (let j = 0; j < 24; j++) {
        const x = side * (4.56 + j * .38);
        const y = .71 + .16 * random() - .007 * x;
        obj.position.set(x,y,.29);
        obj.rotation.set(0,random(),0);
        obj.scale.set(.63,y+.14,.67);
        obj.updateMatrix();
        cores.current!.setMatrixAt(core++,obj.matrix);
        for (let k = 0; k < 16; k++) {
          const a = random() * Math.PI * 2;
          const height = random();
          obj.position.set(x + .46 * Math.cos(a), .39 + height * 1.12 - .007*x, .29 + .59*Math.sin(a));
          obj.rotation.set(random()-.5, -a+1.57, random()*3);
          obj.scale.setScalar(.64 + random()*.54);
          obj.updateMatrix();
          sprays.current!.setMatrixAt(spray,obj.matrix);
          sprays.current!.setColorAt(spray++,new T.Color().setScalar(.49 + height*.85));
        }
      }
    }
  }, []);
  return <>
    <instancedMesh ref={cores} args={[undefined,undefined,48]} castShadow receiveShadow>
      <icosahedronGeometry args={[1,1]}/>
      <meshStandardMaterial color="#28411c" roughness={.94}/>
    </instancedMesh>
    <instancedMesh ref={sprays} args={[undefined,undefined,768]} receiveShadow>
      <planeGeometry/>
      <meshStandardMaterial map={leaves} side={T.DoubleSide} alphaTest={.48} roughness={.86}/>
    </instancedMesh>
  </>;
}

export function GateBoard({ texture, width }: { texture: T.Texture; width: number }) {
  return <>{[-1,1].map(side => (
    <mesh key={side} position={[0,0,side*.078]} rotation={[0,side<0?Math.PI:0,0]}>
      <planeGeometry args={[width,width*.36]}/>
      <meshStandardMaterial map={texture} roughness={.7}/>
    </mesh>
  ))}</>;
}

export function BerkeleyGate({ texture }: { texture: T.Texture }) {
  const { scene } = useGLTF('/models/berkeley-gate.glb',false,false);
  const [wall,grit] = useTexture(['/rally/plastered_wall_diff_1k.jpg','/rally/gravel.webp']);
  const plaster = useMemo(() => {
    const map = wall.clone();
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    return map;
  },[wall]);
  useLayoutEffect(() => () => plaster.dispose(), [plaster]);
  return <>
    {scene.children.map(object => {
      const { geometry, material } = object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      const masonry = material.name === 'Limewash' || material.name === 'Footing';
      return <mesh key={object.uuid} geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color={material.color} roughness={material.roughness}
          metalness={material.metalness} map={masonry?plaster:null}
          bumpMap={masonry?grit:null} bumpScale={.012} side={material.side}/>
      </mesh>;
    })}
    <Hedge/>
    <Verge/>
    <group position={[-6.4,1.87,-1.16]}><GateBoard texture={texture} width={4.35}/></group>
  </>;
}
