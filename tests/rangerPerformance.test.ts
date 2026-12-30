import { MeshStandardMaterial, ShaderLib } from 'three';
import { shadeRangerSkin, skinDetailTexture } from '../src/lib/character/rangerSkin';
import { createVest, simulateVest } from '../src/lib/character/rangerVest';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { autoRigStaticHumanoidScene, computeHumanoidVertexSkinWeights, poseAutoRiggedHumanoid } from '../src/lib/character/autoRigHumanoid';

it('exports neutral shapes and animates the real skinned ranger through movement changes', async () => {
  // Leave the binary geometry and sparse morph accessors intact. Node has no image decoder.
  const source = readFileSync('public/models/ranger-field.glb');
  const length = source.readUInt32LE(12);
  const json = JSON.parse(source.subarray(20, 20 + length).toString());
  expect(json.images.map((item:{name:string})=>item.name)).toEqual(expect.arrayContaining([
    'RangerExposedSkin','bob01_diffuse','eyebrow007','eyelashes01'
  ]));
  delete json.images;
  delete json.textures;
  delete json.materials;
  for (const mesh of json.meshes) {
    expect((mesh.weights ?? []).every((w: number) => w === 0)).toBe(true);
    for (const primitive of mesh.primitives) delete primitive.material;
  }
  const raw = JSON.stringify(json);
  const meta = Buffer.from(raw + ' '.repeat((4 - Buffer.byteLength(raw) % 4) % 4));
  const copy = Buffer.concat([source.subarray(0,20), meta, source.subarray(20 + length)]);
  copy.writeUInt32LE(copy.length, 8);
  copy.writeUInt32LE(meta.length, 12);
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(copy).buffer, '');
  scene.getObjectByName('FieldKit')?.removeFromParent();
  scene.scale.setScalar(1.8);
  scene.position.y = .9;
  const rig = autoRigStaticHumanoidScene(scene)!;
  expect(rig.performance).toBeTruthy();
  expect(rig.skinnedMeshes.find(m => m.name === 'Ranger')?.morphTargetDictionary?.PanelL0).toBeDefined();
  const weight = (key: string) => {
    const m = rig.skinnedMeshes.find(mesh => mesh.morphTargetDictionary?.[key] !== undefined)!;
    return m.morphTargetInfluences![m.morphTargetDictionary![key]];
  };
  for (const m of rig.skinnedMeshes) {
    for (const attr of m.geometry.morphAttributes.position ?? []) {
      expect(attr.array.some(x => Math.abs(x) > .0001)).toBe(true);
    }
  }
  const body = rig.skinnedMeshes.find(m => m.name === 'Expression')!;
  const coords = body.geometry.attributes.skinDetailUV;
  expect(coords.count).toBeGreaterThan(15000);
  let skin = 0;
  for (let i=0;i<coords.count;i++) {
    if (coords.getZ(i) > .9) skin++;
  }
  expect(skin).toBeGreaterThan(1000);
  expect(skin).toBeLessThan(coords.count);
  expect(rig.skinnedMeshes.find(m=>m.name==='Ranger')!.geometry.attributes.skinDetailUV).toBeUndefined();
  const eyes = rig.skinnedMeshes.find(m => m.name === 'Eyes')!;
  const face = rig.skinnedMeshes.find(m => m.name === 'Expression')!;
  expect(rig.skinnedMeshes.some(m => m.name === 'SafariHat')).toBe(true);
  // The eyebrows, lips and eyelids now follow the licensed base and its
  // matching expression targets. Check the deformations after skinning.
  expect(face.geometry.attributes.uv.count).toBe(coords.count);
  for (const key of ['Blink','Smile','BrowLift','Focus','Breath','BrowKnit','CheekLift','NoseFlare']) {
    const delta = face.geometry.morphAttributes.position[face.morphTargetDictionary![key]];
    expect(delta.count).toBe(coords.count);
    expect(delta.array.every(Number.isFinite)).toBe(true);
  }
  expect(face.morphTargetDictionary).toHaveProperty('Blink');
  expect(eyes.morphTargetDictionary).not.toHaveProperty('Blink');
  // The eye centres stay fixed when looking around. Rotation must preserve
  // the globe radii on both sides after scale and axis conversion.
  const pos = eyes.geometry.attributes.position;
  const { eyeCentre, irisAxis } = eyes.geometry.attributes;
  expect(eyeCentre.count).toBe(pos.count);
  expect(irisAxis.count).toBe(pos.count);
  let worstAlignment = 0;
  for (let i=0; i<pos.count; i++) {
    worstAlignment = Math.max(worstAlignment, Math.hypot(
      (pos.getX(i)-eyeCentre.getX(i))/.01872-irisAxis.getX(i),
      (pos.getY(i)-eyeCentre.getY(i))/.01872-irisAxis.getY(i),
      (pos.getZ(i)-eyeCentre.getZ(i))/.01872-irisAxis.getZ(i)
    ));
  }
  expect(worstAlignment).toBeLessThan(.00002);
  const cornea = eyes.material as MeshStandardMaterial;
  const program = {vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader};
  cornea.onBeforeCompile(program as Parameters<typeof cornea.onBeforeCompile>[0], {} as Parameters<typeof cornea.onBeforeCompile>[1]);
  const gaze = program.vertexShader.indexOf('#include <morphtarget_vertex>');
  const radial = program.vertexShader.indexOf('normalize(transformed - eyeCentre)');
  expect(gaze).toBeGreaterThan(0);
  expect(radial).toBeGreaterThan(gaze);
  expect(radial).toBeLessThan(program.vertexShader.indexOf('#include <skinnormal_vertex>'));
  expect(program.fragmentShader).toContain('hemisphereLights[0].skyColor');
  for (const delta of eyes.geometry.morphAttributes.position) {
    let error = 0;
    for (let i=0; i<pos.count; i++) {
      const x = pos.getX(i) - Math.sign(pos.getX(i))*.021*1.8;
      const y = pos.getY(i) - .365*1.8 - .9;
      const z = pos.getZ(i) - .065*1.8;
      error = Math.max(error, Math.abs(
        Math.hypot(x+delta.getX(i),y+delta.getY(i),z+delta.getZ(i)) - .0104*1.8
      ));
    }
    expect(error).toBeLessThan(.00001);
  }
  const lashes = rig.skinnedMeshes.find(m=>m.name==='Lashes')!;
  const blinkDelta = lashes.geometry.morphAttributes.position[lashes.morphTargetDictionary!.Blink];
  let closing = 0;
  for (let i=0;i<blinkDelta.count;i++) if (blinkDelta.getY(i)<-.003) closing++;
  expect(closing).toBeGreaterThan(30);
  const strands = rig.skinnedMeshes.find(m => m.name === 'Strands')!;
  expect(strands.geometry.attributes.uv.count).toBeGreaterThan(4000);
  const hands = rig.skinnedMeshes.find(m=>m.name==='Digits')!;
  expect(hands.geometry.attributes.skinDetailUV.count).toBeGreaterThan(10000);
  for (const key of ['LeftGrip','RightGrip']) {
    const delta = hands.geometry.morphAttributes.position[hands.morphTargetDictionary![key]];
    const pos = hands.geometry.attributes.position;
    let moved = 0;
    for (let i=0;i<pos.count;i++) if (Math.abs(delta.getY(i))>.001) {
      if ((pos.getX(i)>0)!==key.startsWith('Left')) throw Error('Grip moved the opposite hand');
      moved++;
    }
    expect(moved).toBeGreaterThan(100);
  }
  let elapsedTime = 0;
  function step(speed = 0, isJumping = false) {
    elapsedTime += 1 / 60;
    poseAutoRiggedHumanoid(rig, {
      elapsedTime, dt: 1/60, speed, stridePhase: 0, lateralVelocity: speed ? 4 : 0,
      isJumping, isSliding: false,
    });
  }
  let blink = 0;
  for (let i=0; i<180; i++) {
    step();
    blink = Math.max(blink, weight('Blink'));
  }
  expect(blink).toBeGreaterThan(.85);
  expect(weight('Smile')).toBeGreaterThan(.1);
  expect(weight('CheekLift')).toBeGreaterThan(.15);
  let maxFlare = 0;
  for (let i=0; i<60; i++) {
    step(12);
    maxFlare = Math.max(maxFlare, weight('NoseFlare'));
  }
  expect(maxFlare).toBeGreaterThan(.45);
  expect(weight('BrowKnit')).toBeGreaterThan(.55);
  for (const key of ['Focus','HairRight','HemRight','Billow','LeftGrip','RightGrip']) {
    expect(weight(key), key).toBeGreaterThan(.1);
  }
  expect(weight('GlanceLeft')).toBeGreaterThan(.7);
  expect(weight('GlanceRight')).toBe(0);
  for (let i=0; i<24; i++) step(10, true);
  expect(weight('PanelR0')).toBeGreaterThan(weight('PanelL0'));
  expect(weight('Spread')).toBeGreaterThan(.5);
  expect(weight('BrowLift')).toBeGreaterThan(.4);
  expect(weight('LeftGrip')).toBe(0);
  for (let i=0; i<120; i++) step();
  expect(weight('HairLift')).toBeLessThan(.05);
  expect(weight('HemRight')).toBeLessThan(.01);
  expect(weight('Spread')).toBeLessThan(.01);
  for (let i=0; i<60; i++) {
    elapsedTime += 1/60;
    poseAutoRiggedHumanoid(rig, {
      elapsedTime, dt: 1/60, speed: 0, isJumping: false, isSliding: false,
      lateralVelocity: -3, expression: 'wildlife_awe',
    });
  }
  expect(weight('BrowLift')).toBeGreaterThan(.9);
  expect(weight('GlanceRight')).toBeLessThan(.01);
  expect(weight('Focus')).toBeLessThan(.01);
  expect(weight('BrowKnit')).toBeLessThan(.01);
  expect(weight('CheekLift')).toBeLessThan(.03);
}, 60000);

it('constrains the vest against the shirt and keeps fixed-step results consistent', () => {
  function run(dt: number) {
    const vest = createVest();
    for (let i=0; i<Math.round(1/dt); i++) {
      simulateVest(vest,dt,1,.8,1,.65,0,()=>{});
    }
    for (const {points} of vest.panels) {
      for (const p of points) {
        expect(p.z).toBeGreaterThanOrEqual(0);
        expect(p.z).toBeLessThanOrEqual(.036);
        if (!p.massInv) expect([p.x,p.y,p.z]).toEqual([p.x0,p.y0,0]);
      }
    }
    return vest.panels;
  }
  expect(run(1/30)).toEqual(run(1/120));
  expect(run(1/15)).toEqual(run(1/60));
});

it('adds warm wrap lighting to the current Three.js shader without replacing specular shading', () => {
  const mat = new MeshStandardMaterial();
  shadeRangerSkin(mat);
  const shader = {uniforms: {},vertexShader: ShaderLib.standard.vertexShader,fragmentShader: ShaderLib.standard.fragmentShader};
  mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as Parameters<typeof mat.onBeforeCompile>[1]);
  expect(shader.fragmentShader).toContain('softDiffuse*directLight.color');
  expect(shader.fragmentShader).toContain('BRDF_GGX');
  expect(shader.fragmentShader).toContain('texture2D(rangerDetail');
  expect(shader.vertexShader).toContain('vDetailUV = skinDetailUV');
  expect(skinDetailTexture().generateMipmaps).toBe(true);
  expect(skinDetailTexture()).toBe(skinDetailTexture());
});

it('shares the bend evenly at both elbows and keeps arm weights continuous', () => {
  for (const sign of [1,-1]) {
    const joint = computeHumanoidVertexSkinWeights(sign*.4,1.01,-.015);
    expect(joint.weights[0]).toBeCloseTo(.5,5);
    expect(joint.weights[1]).toBeCloseTo(.5,5);
    const arm = (y: number) => {
      const {indices,weights} = computeHumanoidVertexSkinWeights(sign*.26,y,0);
      return weights.reduce((sum,w,i)=>sum+(indices[i]>=3 && indices[i]<=6 ? w : 0),0);
    };
    expect(Math.abs(arm(.9801)-arm(.9799))).toBeLessThan(.01);
  }
});
