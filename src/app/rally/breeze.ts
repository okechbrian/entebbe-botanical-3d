import * as T from 'three';

export type Wind = { clock: { value: number }; strength: { value: number } };
export function breeze(material: T.Material, wind: Wind, kind: 'grass' | 'frond' | 'canopy' | 'flag' | 'verge' | 'feather') {
  const original = material.onBeforeCompile;
  const flex = {
    grass: '(.10*(position.y+1.))',
    frond: '(.067*position.x*position.x)',
    canopy: '(.014*(position.y+1.25))',
    flag: '(.21*position.x)',
    verge: '(.20*max(position.y,0.)*max(position.y,0.))',
    feather: '(.014*dot(position.xz,position.xz))',
  }[kind];
  const code = `
    vec3 base=instanceMatrix[3].xyz;
    float phase=base.x*.31+base.z*.16;
    float wave=sin(phase+windClock*2.2-position.x*3.)+.37*sin(windClock*4.4+phase*.61-position.x*6.);
    float bend=windStrength*wave*${flex};
    transformed.z+=bend;
    transformed.x+=bend*.34;
    transformed.y-=abs(bend)*.23;
  `;
  material.customProgramCacheKey = () => 'garden-breeze-' + kind;
  material.onBeforeCompile = (shader, renderer) => {
    original.call(material, shader, renderer);
    shader.uniforms.windClock = wind.clock;
    shader.uniforms.windStrength = wind.strength;
    shader.vertexShader =
      'uniform float windClock,windStrength;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code);
  };
}

export function pennant() {
  const g = new T.PlaneGeometry(1, 1, 12, 4);
  const p = g.attributes.position,
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = p.getY(i);
    p.setXYZ(i, u, v * (1 - 0.47 * u) - u * 0.15, 0);
    const c = new T.Color(Math.abs(v) > 0.35 ? '#ffe4a3' : u > 0.77 ? '#174a38' : '#ffa71c');
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
