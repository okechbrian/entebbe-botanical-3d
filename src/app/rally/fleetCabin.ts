import * as T from 'three';
import { chassis, type Driver } from './race';
import { flashes } from './poloElectrics';
import { beamLevel, type Climate } from './weather';

// Interior trim, instrument illumination and dial ranges for each model.
export const cabins = [
  null,
  { trim:'#815035', lower:'#ab9781', light:'#c2edff', speed:180, rpm:8, spokes:4, name:'PREMIO', eye:1.18 },
  { trim:'#9da4ae', lower:'#363b46', light:'#ffa788', speed:240, rpm:8, spokes:3, name:'FORESTER XT', eye:1.29 },
  { trim:'#82432a', lower:'#bdab93', light:'#e4faff', speed:180, rpm:8, spokes:3, name:'HARRIER', eye:1.36 },
  { trim:'#818891', lower:'#545964', light:'#ffc786', speed:180, rpm:6, spokes:4, name:'HIACE', eye:1.56 },
  { trim:'#784229', lower:'#99836f', light:'#fff0c0', speed:200, rpm:6, spokes:4, name:'PRADO', eye:1.54 },
];

export function fleetInstruments(asset:T.Group, body:T.Group, ghost:boolean) {
  const parts = { Helm:new T.Group(), Tach:new T.Group(), Speed:new T.Group(), Shifter:new T.Group() };
  const needle = new T.MeshStandardMaterial({color:0xff3218, emissive:0xff1900});
  if (!ghost) {
    for (const src of asset.children) {
      if (!(src instanceof T.Mesh) || !src.userData.pivot) continue;
      const role = src.name.split('_')[0] as keyof typeof parts;
      const pivot = parts[role];
      if (!pivot.parent) {
        pivot.position.fromArray(src.userData.pivot);
        pivot.name = role;
        body.add(pivot);
      }
      const geo = src.geometry.clone().applyMatrix4(src.matrix);
      geo.translate(-pivot.position.x,-pivot.position.y,-pivot.position.z);
      const mesh = new T.Mesh(geo, src.material.name === 'Needle' ? needle : src.material.clone());
      if (src.material.name === 'Leather' || src.material.name === 'Trim') {
        mesh.material.color.setHex(0x222429);
        mesh.material.roughness = .57;
      }
      mesh.name = src.name;
      pivot.add(mesh);
    }
  }
  const finish = (name:string) => (body.children.find(m => m instanceof T.Mesh && m.material.name === name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial> | undefined)?.material;
  const reverse = finish('Reverse'), dial = finish('Dial');
  reverse?.emissive.setHex(0xfffbe9);
  dial?.emissive.setHex(0xd9eaff);
  const axis = new T.Vector3(0,.04,.17).normalize();
  return (v:Driver, power:number) => {
    const spec = cabins[v.id]!;
    const backing = v.reverse > .32 || v.forward < -.65;
    if (reverse) reverse.emissiveIntensity = backing ? 2.6 : 0;
    if (dial) dial.emissiveIntensity = .18 + power;
    needle.emissiveIntensity = .26 + power;
    parts.Helm.quaternion.setFromAxisAngle(axis,-8.5*v.lock);
    parts.Tach.rotation.z = -4.72*Math.min(1,v.rpm/(spec.rpm*1000));
    parts.Speed.rotation.z = -4.72*Math.min(1,v.speed*3.6/spec.speed);
    parts.Shifter.rotation.x = backing ? -.32 : .16 + v.shiftDirection * Math.min(.25,v.shiftTime);
    parts.Shifter.rotation.z = v.manual ? -.12 : 0;
  };
}

export function clusterDisplay(c:CanvasRenderingContext2D, id:number) {
  const spec = cabins[id]!;
  const redline = chassis(id).shiftAt;
  let last = '';
  return (v:Driver, weather:Climate) => {
    const speed = Math.round(v.speed*3.6), rpm = Math.round(v.rpm/25)*25;
    const gear = v.reverse > .32 || v.forward < -.65 ? 'R' : (v.manual ? 'M' : 'D')+v.gear;
    const left = flashes(v,-1), right = flashes(v,1), lights = beamLevel(weather) > .1;
    const engine = v.damage.engine > .01, brake = v.electric.handbrake;
    const key = [speed,rpm,gear,left,right,lights,engine,brake].join('/');
    if (key === last) return false;
    last = key;
    c.fillStyle = '#090c10';
    c.fillRect(0,0,960,306);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const label = (text:string,x:number,y:number,size:number,color=spec.light) => {
      c.fillStyle = color;
      c.font = 'bold '+size+'px Arial';
      c.fillText(text,x,y);
    };
    function dial(x:number,value:number,max:number,step:number,unit:string) {
      const face = c.createLinearGradient(0,10,0,293);
      face.addColorStop(0,'#343b46');
      face.addColorStop(.62,'#0b1016');
      face.addColorStop(1,'#1b2229');
      c.beginPath();
      c.arc(x,153,141,0,Math.PI*2);
      c.fillStyle = face;
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = '#8996a2';
      c.stroke();
      const angle = (n:number) => 2.36 + 4.72*Math.min(1,n/max);
      for (let i=0;i<=5*max/step;i++) {
        const n = i*step/5, a = angle(n), dx = Math.cos(a), dy = Math.sin(a);
        const major = i%5 === 0;
        const color = step === 1 && n*1000 >= redline ? '#ff4934' : spec.light;
        c.strokeStyle = color;
        c.lineWidth = major ? 5 : 2;
        c.beginPath();
        c.moveTo(x+dx*132,153+dy*132);
        c.lineTo(x+dx*(major?114:124),153+dy*(major?114:124));
        c.stroke();
        if (major) label(String(n),x+97*dx,153+97*dy,step===1?27:21,color);
      }
      label(unit,x,220,18);
      c.strokeStyle = '#ff452b';
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(x,153);
      c.lineTo(x+118*Math.cos(angle(value)),153+118*Math.sin(angle(value)));
      c.stroke();
      c.fillStyle = '#bcc4ca';
      c.beginPath();
      c.arc(x,153,12,0,2*Math.PI);
      c.fill();
    }
    dial(213,rpm/1000,spec.rpm,1,'×1000 r/min');
    dial(747,speed,spec.speed,20,'km/h');
    label(spec.name,480,43,24);
    label(gear,480,108,58,rpm>=redline?'#ff5436':spec.light);
    label(String(speed),480,178,62,'#ffffff');
    label('km/h',480,220,22);
    if (left) label('◀',384,49,40,'#48ff78');
    if (right) label('▶',576,49,40,'#48ff78');
    if (engine) label('CHECK',408,266,24,'#ffad2e');
    if (brake) label('(!)',480,266,26,'#ff4c2c');
    if (lights) label('D≡',552,266,26,'#58ccff');
    return true;
  };
}
