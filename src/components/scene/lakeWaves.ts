import * as T from 'three';
import { bank,lakeDepth,shoreDistance } from '@/lib/character/crossing';

// Local wave vectors in radians/metre. Time uses the shared swimmer clock.
// Longer waves travel inland from the lake, with smaller cross chop.
const swells=[
  {x:1.14,z:.32,a:.054},
  {x:1.76,z:-1.18,a:.029},
  {x:2.66,z:1.68,a:.016},
].map(v=>({...v,omega:Math.sqrt(9.81*Math.hypot(v.x,v.z))}));

export function waveWeight(x:number,z:number){
  const depth=lakeDepth(shoreDistance(x,z));
  const border=Math.min(bank.right-x,x-bank.left,bank.end-Math.abs(z));
  return T.MathUtils.smoothstep(border,0,2)*(.18+.82*T.MathUtils.smoothstep(depth,0,1.9));
}

export function swellY(x:number,z:number,time:number){
  let dy=0;
  for(const w of swells)dy+=w.a*Math.sin(x*w.x+z*w.z+time*w.omega);
  return dy*waveWeight(x,z);
}

export const swellVertex=swells.map(({x,z,a,omega},i)=>`
  vec2 k${i}=vec2(${x},${z});
  float phase${i}=dot(position.xy*vec2(1.,-1.)+vec2(${(bank.left+bank.right)/2}.0,0.),k${i})+waterTime*${omega};
  transformed.z+=shoreWeight*${a}*sin(phase${i});
  localSlope+=shoreWeight*${a}*cos(phase${i})*k${i};
`).join('\n');

export function covePlane(){
  const width=bank.right-bank.left,center=(bank.right+bank.left)/2;
  const g=new T.PlaneGeometry(width,bank.end*2,130,120);
  const p=g.attributes.position,weight=new Float32Array(p.count);
  for(let i=0;i<p.count;i++)weight[i]=waveWeight(p.getX(i)+center,-p.getY(i));
  g.setAttribute('shoreWeight',new T.BufferAttribute(weight,1));
  return g;
}

// Apply only to the lake bed and habitat. Story's atmospheric fog and
// day/night transitions continue running independently above the surface.
export function waterHaze(shader:Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0],level:number){
  shader.uniforms.coveLevel={value:level};
  shader.fragmentShader='uniform float coveLevel;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float submerged=smoothstep(.01,.34,coveLevel-cameraPosition.y);
    float path=max(0.,length(vViewPosition)-1.45);
    vec3 transmit=exp(-path*vec3(.24,.114,.092));
    vec3 scatter=vec3(.019,.141,.151);
    outgoingLight=mix(outgoingLight,mix(scatter,outgoingLight,transmit),submerged);
    #include <opaque_fragment>
  `);
}
