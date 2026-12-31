import * as T from 'three';
import { chassis, cars, poloId, type Driver } from './race';
import { finishMaterialParams, RIM_HEX, type CarCustomization } from './customization';
import { bakeVehicleAO } from './vehicleBody';
import { crumple } from './dents';
import { coat } from './mud';
import { gate } from './poloInstruments';

function registration(label: string, front: boolean) {
  let map: T.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 86;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fafaf2';
      ctx.fillRect(0, 0, 384, 86);
      ctx.fillStyle = '#101318';
      ctx.font = 'bold 70px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(label, 192, 68, 368);
      map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
    }
  }
  const g = new T.PlaneGeometry(.504,.106);
  if (front) g.rotateY(Math.PI);
  g.translate(0, front ? .428 : .345, front ? -2.012 : 1.986);
  return new T.Mesh(g, new T.MeshStandardMaterial({ color: '#fafaf2', map: map ?? undefined, roughness: .54 }));
}

// The GLB is cached by the loader. Keep mutable geometry, pivots and lamp
// materials local to each car. Only the immutable texture maps are shared.
export function racingPolo(asset: T.Group, ghost: boolean, custom?: CarCustomization) {
  const group = new T.Group(), body = new T.Group();
  group.add(body);
  const spec = chassis(poloId);
  const wheels: T.Group[] = [];
  for (const side of [-1,1]) for (const z of [-spec.front,spec.rear]) {
    const w = new T.Group();
    w.position.set(side*spec.halfTrack,spec.radius,z);
    w.scale.x = side;
    wheels.push(w);
    group.add(w);
  }
  const pivots = {
    Helm: new T.Group(), Tach: new T.Group(), Speed: new T.Group(), Selector: new T.Group(),
  };
  pivots.Helm.position.set(.338,.83,-.302);
  pivots.Tach.position.set(.255,.881,-.473);
  pivots.Speed.position.set(.422,.881,-.473);
  body.add(...Object.values(pivots));
  const finishes = new Map<string,T.MeshPhysicalMaterial>();
  const exterior = new Set<T.MeshPhysicalMaterial>();
  const axis = new T.Vector3(0,.052,.17).normalize();
  for (const src of asset.children) {
    if (!(src instanceof T.Mesh)) continue;
    const name = src.name;
    const prefix = name.split('_')[0];
    const wheel = prefix === 'Wheel' || name.startsWith('Sidewall');
    // One unmirrored wheel prototype, positioned by the physics chassis.
    if (wheel && (src.position.x < 0 || src.position.z > 0)) continue;
    const shell = prefix === 'Coachwork';
    if (ghost && !(shell || wheel || ['Left','Right','HighStop'].includes(prefix))) continue;
    if (name === 'PlateFront' || name === 'PlateRear') {
      body.add(registration(custom?.plate || 'A 906 BBV', name === 'PlateFront'));
      continue;
    }
    const original = src.material as T.MeshStandardMaterial;
    const key = shell || wheel || prefix==='Left' || prefix==='Right' || prefix==='HighStop'
      ? name : 'Cabin_' + original.name;
    const geo = src.geometry.clone() as T.BufferGeometry;
    if (!wheel) geo.applyMatrix4(src.matrix);
    const pivot = Object.hasOwn(pivots,prefix) ? pivots[prefix as keyof typeof pivots] : undefined;
    if (pivot) geo.translate(-pivot.position.x,-pivot.position.y,-pivot.position.z);
    const ao = !ghost && (wheel || name==='Coachwork_Black' || name==='Coachwork_Satin');
    if (ao) bakeVehicleAO(geo,wheel,spec.front);
    let mat = finishes.get(key);
    if (!mat) {
      mat = new T.MeshPhysicalMaterial();
      T.MeshStandardMaterial.prototype.copy.call(mat,original);
      mat.vertexColors = ao;
      mat.side = T.DoubleSide;
      mat.normalScale.setScalar(.5);
      if (name==='Coachwork_Black') {
        mat.name = 'Onyx'; // local reflection pass
        mat.color.set(custom?.paint ?? cars[poloId].paint);
        Object.assign(mat,finishMaterialParams(custom?.finish ?? 'metallic'));
        mat.normalScale.setScalar(.36);
      } else if (name==='Wheel_Alloy') {
        mat.color.set(RIM_HEX[custom?.rim ?? 'silver']);
        mat.metalness = custom?.rim === 'black' ? .46 : .8;
      } else if (original.name==='Glass' || original.name==='Lens') {
        mat.transparent = true;
        mat.depthWrite = false;
        mat.opacity = original.name==='Glass' ? .72 : .2;
        mat.clearcoat = 1;
        mat.clearcoatRoughness = .05;
        if (original.name==='Glass') mat.color.set(0x142433);
      } else if (original.name==='Tail' || original.name==='Red') {
        mat.clearcoat = 1;
      }
      if (ghost) {
        mat.transparent = true;
        mat.depthWrite = false;
        mat.opacity *= .26;
      }
      finishes.set(key,mat);
    }
    if (shell || wheel) exterior.add(mat);
    const attach = (parent: T.Group) => {
      const part = new T.Mesh(geo,mat);
      part.name = name;
      part.castShadow = !ghost && !mat.transparent && (shell || wheel);
      part.receiveShadow = !ghost;
      parent.add(part);
    };
    if (wheel) wheels.forEach(attach);
    else attach(pivot ?? body);
  }
  const lamp = (key: string, color: number) => {
    const m = finishes.get(key);
    if (!m) throw new Error('Missing Polo lamp ' + key);
    m.emissive.setHex(color);
    m.emissiveIntensity = 0;
    return m;
  };
  const headlamps = ['Left','Right'].map(side => [lamp(side+'_Beam',0xfff1b9)]);
  const signals = ['Left','Right'].map(side => lamp(side+'_Amber',0xff7300));
  const lights = [lamp('Coachwork_Tail',0xff1606),lamp('HighStop_Tail',0xff2005)];
  const scales = [['Dial',0x437aff],['Needle',0xff1510],['LCD',0xff5816]] as const;
  const dash = ghost ? [] : scales.map(([name,color]) => lamp('Cabin_'+name,color));
  function instruments(v: Driver, power: number) {
    const live = v.electric.key !== 'off';
    pivots.Helm.quaternion.setFromAxisAngle(axis,-8.5*v.lock);
    pivots.Tach.rotation.z = live ? -4.775*Math.min(1,v.rpm/8000) : 0;
    pivots.Speed.rotation.z = live ? -4.775*Math.min(1,v.speed*3.6/240) : 0;
    const slot = gate(v.gear,v.manual);
    pivots.Selector.position.set(slot.x*.022,0,slot.z*.042);
    for (const mat of dash) mat.emissiveIntensity = live ? .15+power : 0;
  }
  return { group, body, wheels, signals, lights, headlamps, instruments,
    mud: ghost ? {value:0} : coat(exterior), dent: crumple(body,.23) };
}
