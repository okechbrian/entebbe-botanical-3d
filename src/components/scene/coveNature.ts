import * as T from 'three';
import { lane, lakeBed, shoreDistance, surgeLift, toWorld } from '@/lib/character/crossing';
import { gardensGIS } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';

export const rand=(i:number)=>T.MathUtils.euclideanModulo(Math.sin(i*341.7+1.53)*43758.54,1);

function sculpt(){
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  const vertex=(x:number,y:number,z:number,color:number,light=1)=>{
    positions.push(x,y,z);
    new T.Color(color).multiplyScalar(light).toArray(colors,colors.length);
    return positions.length/3-1;
  };
  function quad(a:number,b:number,c:number,d:number){indices.push(a,b,c,a,c,d);}
  function finish(){
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    return mesh;
  }
  return {vertex,quad,finish,indices};
}

// Deep-bodied cichlid silhouette, from the caudal peduncle to the lips.
export function cichlid(){
  const {vertex,quad,finish,indices}=sculpt();
  const rings=[
    [-.26,.013,.026,.002],[-.20,.022,.035,0],[-.16,.036,.064,.008],
    [-.11,.048,.091,.012],[-.06,.059,.109,.014],[-.01,.066,.117,.014],
    [.05,.069,.12,.013],[.093,.065,.113,.01],[.109,.064,.108,.01],
    [.123,.064,.102,.009],[.16,.057,.091,.004],[.2,.043,.066,0],
    [.235,.026,.033,-.009],[.255,.018,.015,-.01],[.26,.001,.002,-.009],
  ];
  const n=16;
  rings.forEach(([z,rx,ry,lift],j)=>{
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,side=Math.cos(a),h=Math.sin(a);
      const gill=j===8&&Math.abs(h)<.78;
      const color=gill?0x384c43:h<-.4?0xeee3b7:h>.5?0x275951:z>.23?0xb7865a:0x85b7a3;
      const v=vertex(rx*side,lift+h*ry,z+(gill?.015*h*h:0),color,
        (j<8&&j%2===0?.68:1)*(i===0||i===8?1.18:1));
      const next=i===n-1?v+1-n:v+1;
      if(j)quad(v-n,next-n,next,v);
    }
  });
  // Fin rays fan out from the spine. The paired pectorals sweep backwards.
  for(let i=0;i<=12;i++){
    const t=i/12,h=t*2-1,shade=i%2?.67:1;
    const v=vertex(0,h*.026,-.24,0x926037);
    vertex(0,h*.112,-.326-.066*h*h,0xe79745,shade);
    const z=.115-.305*t;
    const y=.111+.028*Math.sin(t*4.2)-.04*t;
    vertex(0,y-.018,z,0x365c4e);
    vertex(0,y+.055*Math.sin(Math.PI*t)+.011*shade,z-.035,0xc99347,shade);
    if(i){quad(v-4,v-3,v+1,v);quad(v-2,v-1,v+3,v+2);}
  }
  for(const sign of [-1,1]){
    for(let i=0;i<=8;i++){
      const t=i/8;
      const v=vertex(sign*.058,-.002-.04*t,.097,0x497463);
      vertex(sign*(.086+.039*Math.sin(t*3)),-.012-.07*t,-.028+.05*t,0xd7bd69,i%2?.7:1);
      vertex(sign*.023,-.075,.042-.07*t,0x789b76);
      vertex(sign*.033,-.135+.043*t,-.052-.076*t,0xce974c);
      if(i){quad(v-4,v-3,v+1,v);quad(v-2,v-1,v+3,v+2);}
    }
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/6;
      const v=vertex(sign*.045,.032+.021*Math.cos(a),.177+.021*Math.sin(a),0xffc667);
      vertex(sign*.054,.032+.014*Math.cos(a),.177+.014*Math.sin(a),0x231c11);
      vertex(sign*.058,.032,.177,0x07171d);
      if(i){quad(v-3,v-2,v+1,v);indices.push(v-2,v+1,v+2);}
    }
  }
  return finish();
}

export function weatheredRock(){
  const g=new T.DodecahedronGeometry(1,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=1+.12*Math.sin(x*5+z*3)*Math.cos(y*4)+.07*Math.sin(z*7-y*3);
    p.setXYZ(i,r*x+.14*y,Math.min(.74+.12*x,y*r),r*z);
  }
  g.computeVertexNormals();
  return g;
}

// Tapered leaf ribbons and dangling rays on an umbrella-shaped papyrus head.
export function marshClump(){
  const {vertex,quad,finish}=sculpt();
  for(let blade=0;blade<18;blade++){
    const angle=blade*2.4,c=Math.cos(angle),s=Math.sin(angle);
    const length=.52+rand(blade+43)*.74;
    for(let j=0;j<=6;j++){
      const t=j/6,w=.042*(1-t*t),r=.08+t*t*(.31+rand(blade)*.4);
      const y=length*(t-.49*t*t*t);
      const v=vertex(r*c-w*s,y,r*s+w*c,blade%4?0x689438:0xb19b46,.42+t);
      vertex(r*c+w*s,y+.009,r*s-w*c,0x95ad4c,.45+t);
      if(j)quad(v-2,v-1,v+1,v);
    }
  }
  for(let stem=0;stem<3;stem++){
    const x=.19*Math.cos(stem*2.1),z=.19*Math.sin(stem*2.1),h=1.12+.34*stem;
    for(let i=0;i<14;i++){
      const a=2.4*i,c=Math.cos(a),s=Math.sin(a);
      if(i<2){
        const k=vertex(x*.5-.018*c,-.06,z*.5-.018*s,0x424f22);
        vertex(x*.5+.018*c,-.06,z*.5+.018*s,0x424f22);
        vertex(x+.009*c,h,z+.009*s,0xacc55a);
        vertex(x-.009*c,h,z-.009*s,0xacc55a);quad(k,k+1,k+2,k+3);
      }
      const r=.17+rand(i+stem)*.17;
      const v=vertex(x,h,z,0x658026);
      vertex(x+c*r*.45-.026*s,h+.14,z+s*r*.45+.026*c,0xb0c14a);
      vertex(x+c*r,h+.25-r,z+s*r,i%3?0x819839:0xc3a346);
      vertex(x+c*r*.45+.026*s,h+.14,z+s*r*.45-.026*c,0x9eb443);
      quad(v,v+1,v+2,v+3);
    }
  }
  return finish();
}

export function marshSites(level:number){
  const sites=[];
  for(let i=0;i<1250;i++){
    const x=-12+rand(i+901)*25,z=-16+rand(i+215)*32;
    const d=shoreDistance(x,z);
    if(d< -3.5||d>1.1||Math.abs(x-.6)<3.45||Math.sin(x*1.52+z*.79)<-.32)continue;
    const p=toWorld(x,z);
    const ground=sampleElevation(p.x,p.z,gardensGIS.elevationGrid)+.1;
    const y=lakeBed(d,ground)+surgeLift(d,level)-level+lane.water;
    sites.push({x,y:y-.07,z,size:.46+rand(i+59)*.69});
  }
  return sites;
}
