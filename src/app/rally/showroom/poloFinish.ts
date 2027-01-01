export { turntable } from './turntable';
import occlusion from './polo-occlusion.json';
export const visibility=occlusion.visibility;
import { DoubleSide, Vector3, MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, type Texture } from 'three/webgpu';
import { attribute, cameraViewMatrix, float, mix, smoothstep, normalView, pmremTexture,
  positionViewDirection, positionWorld, uniform, vec3 } from 'three/tsl';

// The clear coat reflects the strip lights while the base layer retains the
// studio car's fine orange-peel normals. Occlusion is baked in glTF order.
export function poloFinish(environment:Texture) {
  const light = uniform(1);
  const tint = uniform(new Vector3(1,1,1));
  const facing = normalView.dot(positionViewDirection).abs().clamp();
  const edge = facing.oneMinus().pow(5);
  const ao = attribute('paintVisibility','float');
  const skirt = smoothstep(.12,.55,positionWorld.y);

  const paint = new MeshPhysicalNodeMaterial({side:DoubleSide});
  paint.name='Black';
  paint.colorNode = mix(vec3(.003,.0036,.0046),vec3(.008,.009,.011),skirt);
  paint.aoNode = mix(.36,1,ao).mul(mix(.74,1,skirt));
  paint.metalnessNode = float(.42);
  paint.roughnessNode = mix(.34,.22,ao);
  paint.clearcoatNode = mix(.62,1,ao);
  paint.clearcoatRoughnessNode = mix(.15,.078,ao).add(edge.mul(.022));

  // A single filtered studio lookup per glass fragment. Looking through a
  // window keeps the interior readable, while shallow angles reflect more.
  const ray = positionViewDirection.negate().reflect(normalView).transformDirection(cameraViewMatrix);
  function glazing(lens:boolean){
    const mat = new MeshBasicNodeMaterial({side:DoubleSide,transparent:true,depthWrite:false});
    mat.name=lens?'Lens':'Glass';
    mat.forceSinglePass=true;
    mat.lights=false;
    const reflected = pmremTexture(environment,ray,lens ? .115:.075).rgb;
    // Roll off the bright strip lights before alpha blending multiple panes.
    const highlights = reflected.div(reflected.mul(lens ? .28 : .52).add(1));
    const fresnel = mix(lens ? .032 : .04,.56,edge);
    const opacity = lens ? mix(.15,.48,edge) : mix(.43,.78,edge);
    const absorption = lens ? vec3(.013,.016,.018) : vec3(.013,.028,.035);
    mat.colorNode = absorption.add(highlights.mul(fresnel).div(opacity)).mul(light).mul(tint);
    mat.opacityNode = opacity;
    return mat;
  }
  const glass = glazing(false);
  const lens = glazing(true);
  return {
    paint,glass,lens,
    lighting(mode:number){
      light.value=[1,.68,.26][mode];
      const [r,g,b]=[[1,1,1],[1,.79,.59],[.57,.73,1]][mode];
      tint.value.set(r,g,b);
    },
  };
}
