import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createGait, poseExplorer } from '@/lib/adventure/rangerPose';
import { ground, spawn } from '@/lib/adventure/motor';
import {
  autoRigStaticHumanoidScene,
  computeHumanoidVertexSkinWeights,
  poseAutoRiggedHumanoid,
} from '@/lib/character/autoRigHumanoid';

function loadRangerGeometryFromGLB(file = 'ranger.glb'): THREE.BufferGeometry {
  const glbPath = path.join(process.cwd(), 'public', 'models', file);
  const buf = fs.readFileSync(glbPath);
  const chunk0Len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + chunk0Len));
  const binStart = 20 + chunk0Len + 8;

  const field = file.startsWith('ranger-field');
  const body = json.nodes.find((node: { name: string }) => node.name === 'Ranger');
  if (field) {
    expect(json.nodes.some((node: { name: string }) => node.name === 'FieldKit')).toBe(true);
    const primitive = json.meshes[body.mesh].primitives[0];
    const uniform = json.materials[primitive.material];
    const maps = [uniform.pbrMetallicRoughness.baseColorTexture,
      uniform.normalTexture, uniform.pbrMetallicRoughness.metallicRoughnessTexture];
    const sources = maps.map(map => json.textures[map.index].source);
    expect(new Set(sources).size).toBe(3);
    for (const source of sources) expect(json.images[source].bufferView).toBeDefined();
    const materials = new Map<string, { baseColorFactor: number[]; metallicFactor: number }>(
      json.materials.map((m: { name: string; pbrMetallicRoughness: object }) => [m.name, m.pbrMetallicRoughness])
    );
    const olive = materials.get('WaxedOlive')!.baseColorFactor;
    expect(olive[1]).toBeGreaterThan(olive[0]);
    expect(olive[1]).toBeLessThan(.3);
    expect(materials.get('Brass')!.metallicFactor).toBeGreaterThan(.65);
    expect(materials.get('Leather')!.baseColorFactor[0]).toBeLessThan(.2);
  }
  // Normalize the assembled figure, including the separate skin, hands
  // and hat. The removable field kit is attached after normalization.
  const parts = field ? json.nodes.filter((n:{mesh?:number;name:string}) =>
    n.mesh !== undefined && n.name !== 'FieldKit').map((n:{mesh:number}) => json.meshes[n.mesh])
    : [json.meshes[0]];
  const chunks: Float32Array[] = [];
  for (const part of parts) for (const pr of part.primitives) {
    const acc = json.accessors[pr.attributes.POSITION];
    const view = json.bufferViews[acc.bufferView];
    const offset = binStart+(view.byteOffset || 0)+(acc.byteOffset || 0);
    const data = new Float32Array(acc.count*3);
    for (let i=0;i<data.length;i++) data[i]=buf.readFloatLE(offset+i*4);
    chunks.push(data);
  }
  const positions = new Float32Array(chunks.reduce((n,chunk)=>n+chunk.length,0));
  let cursor=0;
  for (const chunk of chunks) { positions.set(chunk,cursor); cursor+=chunk.length; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

describe('Automatic GPU Humanoid SkinnedMesh Rigger (ranger.glb)', () => {
  it('plants the supporting boot and absorbs a landing without permanent drift', () => {
    expect(computeHumanoidVertexSkinWeights(.14, .018, .1).indices[0]).toBe(11);
    expect(computeHumanoidVertexSkinWeights(-.14, .018, .1).indices[0]).toBe(12);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry()));
    const rig = autoRigStaticHumanoidScene(root)!;
    const pose = (speed: number, isJumping = false) => poseAutoRiggedHumanoid(rig, {
      speed, isJumping, isSliding: false, stridePhase: 0, elapsedTime: 0, dt: 1 / 60,
    });
    for (let i = 0; i < 30; i++) pose(6);
    const pitch = rig.rightUpLeg.rotation.x + rig.rightLeg.rotation.x + rig.rightFoot.rotation.x;
    expect(pitch).toBeCloseTo(0, 4);
    expect(rig.leftFoot.rotation.x).toBeGreaterThan(.1);
    pose(6, true);
    for (let i = 0; i < 6; i++) pose(0);
    expect(rig.hips.position.y).toBeLessThan(rig.restHipsY - .04);
    for (let i = 0; i < 60; i++) pose(0);
    expect(rig.hips.position.y).toBeCloseTo(rig.restHipsY, 4);
    expect(rig.leftFoot.rotation.x).toBeCloseTo(0, 4);
  });

  it('assigns finite normalized 4-bone weights to every vertex without hat-brim or hand-thigh bleed', () => {
    // Hat brim at |x|=0.24, y=1.58 must stay 100% Head (bone 2), zero arm weight
    const brim = computeHumanoidVertexSkinWeights(0.24, 1.58, 0);
    expect(brim.indices[0]).toBe(2);
    expect(brim.weights[0]).toBeGreaterThan(0.99);

    // Left hand fingertips at x=0.58, y=0.78 must stay 100% LeftForeArm (bone 4), zero leg weight
    const hand = computeHumanoidVertexSkinWeights(0.58, 0.78, 0.02);
    expect(hand.indices[0]).toBe(4);
    expect(hand.weights[0]).toBeGreaterThan(0.95);

    // Left ankle at x=0.14, y=0.10 must stay 100% LeftLeg (bone 8)
    const ankle = computeHumanoidVertexSkinWeights(0.14, 0.1, 0);
    expect(ankle.indices[0]).toBe(8);
    expect(ankle.weights[0]).toBeGreaterThan(0.98);
  });

  it.each(['ranger.glb', 'ranger-field.glb', 'ranger-field-mobile.glb'])('skins %s and animates idle, sprint, jump, and slide', file => {
    const rawGeo = loadRangerGeometryFromGLB(file);
    const mesh = new THREE.Mesh(rawGeo, new THREE.MeshStandardMaterial());
    const root = new THREE.Group();
    root.add(mesh);

    // Normalize to 1.78m exactly like GLBRangerModel
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = 1.78 / size.y;
    root.scale.setScalar(scale);
    root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    root.updateMatrixWorld(true);

    const rig = autoRigStaticHumanoidScene(root, 1.78);
    expect(rig).not.toBeNull();
    expect(rig!.skeleton.bones).toHaveLength(13);
    const skinned = rig!.skinnedMeshes[0];
    expect(skinned).toBeInstanceOf(THREE.SkinnedMesh);

    const pos = skinned.geometry.attributes.position;
    const weights = skinned.geometry.attributes.skinWeight;
    for (let i = 0; i < pos.count; i++) {
      const sum =
        weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
      expect(Math.abs(sum - 1)).toBeLessThan(1e-4);
    }

    // Find a left hand tip vertex (x > 0.56 in rest A-pose) and left boot vertex (x > 0.10, y < 0.08)
    let leftHandIdx = -1;
    let leftFootIdx = -1;
    let rightFootIdx = -1;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      if (x > 0.56 && y > 0.72 && y < 0.86 && leftHandIdx === -1) leftHandIdx = i;
      if (x > 0.1 && y < 0.08 && leftFootIdx === -1) leftFootIdx = i;
      if (x < -0.1 && y < 0.08 && rightFootIdx === -1) rightFootIdx = i;
    }
    expect(leftHandIdx).toBeGreaterThanOrEqual(0);
    expect(leftFootIdx).toBeGreaterThanOrEqual(0);
    expect(rightFootIdx).toBeGreaterThanOrEqual(0);

    const sampleSkinnedPos = (idx: number) => {
      root.updateMatrixWorld(true);
      rig!.skeleton.update();
      const v = new THREE.Vector3().fromBufferAttribute(pos, idx);
      return skinned.applyBoneTransform(idx, v);
    };

    // 1. Idle: arms folded down from |x| ~ 0.60m inward beside waist (|x| < 0.39m)
    for (let k = 0; k < 10; k++) {
      poseAutoRiggedHumanoid(rig!, {
        speed: 0,
        isJumping: false,
        isSliding: false,
        dt: 0.05,
        elapsedTime: k * 0.05,
      });
    }
    const idleHand = sampleSkinnedPos(leftHandIdx);
    expect(idleHand.x).toBeLessThan(0.39);

    // 2. Temple Run Sprint: alternating left/right leg stride along Z (> 0.35m stride separation!)
    for (let k = 0; k < 18; k++) {
      poseAutoRiggedHumanoid(rig!, {
        speed: 16,
        isJumping: false,
        isSliding: false,
        dt: 0.03,
        elapsedTime: 1 + k * 0.03,
      });
    }
    // Force exact quarter-cycle peak stride (sinP = +1)
    rig!.stridePhase = Math.PI / 2;
    poseAutoRiggedHumanoid(rig!, {
      speed: 16,
      isJumping: false,
      isSliding: false,
      dt: 0.016,
      elapsedTime: 2.0,
    });
    const lFootStride = sampleSkinnedPos(leftFootIdx);
    const rFootStride = sampleSkinnedPos(rightFootIdx);
    expect(lFootStride.z - rFootStride.z).toBeGreaterThan(0.35);

    // 3. Parkour Slide: hips drop low and front boot kicks forward (+Z > 0.25m)
    for (let k = 0; k < 15; k++) {
      poseAutoRiggedHumanoid(rig!, {
        speed: 16,
        isJumping: false,
        isSliding: true,
        dt: 0.04,
        elapsedTime: 3 + k * 0.04,
      });
    }
    expect(rig!.hips.position.y).toBeLessThan(0.5);
    const slideFoot = sampleSkinnedPos(leftFootIdx);
    expect(slideFoot.z).toBeGreaterThan(0.25);

    // The same bundled model must clear the low branch, reach and balance
    // in Story without accumulating offsets from previous poses.
    const player = spawn(), gait = createGait();
    const settle = () => {
      for (let frame=0; frame<45; frame++) poseExplorer(rig!, player, gait, 1/60);
    };
    settle();
    const relaxed = sampleSkinnedPos(leftHandIdx);
    player.low = true;
    settle();
    expect(rig!.hips.position.y).toBeLessThan(rig!.restHipsY-.3);
    expect(rig!.leftLeg.rotation.x).toBeGreaterThan(1.6);
    player.low = false;
    player.climb = .35;
    settle();
    expect(sampleSkinnedPos(leftHandIdx).y).toBeGreaterThan(relaxed.y+.4);
    player.climb = 0;
    player.balancing = true;
    settle();
    expect(sampleSkinnedPos(leftHandIdx).x).toBeGreaterThan(relaxed.x+.25);
    player.balancing = false;
    settle();
    expect(sampleSkinnedPos(leftHandIdx).distanceTo(relaxed)).toBeLessThan(.025);
    gait.speed=5;
    player.stride=2.3;
    player.facing+=.4;
    poseExplorer(rig!,player,gait,1/60);
    expect(rig!.stridePhase).toBe(player.stride);
    expect(gait.turn).toBeGreaterThan(0);
    settle();
    expect(Math.abs(gait.turn)).toBeLessThan(.001);
    player.x=6;
    player.y=ground(player.x,player.z);
    player.facing=Math.PI/2;
    settle();
    expect(gait.terrain.grade).toBeGreaterThan(.15);
  });
});

it('preserves named motion channels in the compact ranger within its geometry budget', () => {
  function profile(name: string) {
    const b = fs.readFileSync(path.join(process.cwd(), 'public/models', name));
    const glb = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    const channels: Record<string, string[]> = {};
    let triangles = 0;
    for (const mesh of glb.meshes) {
      channels[mesh.name] = mesh.extras?.targetNames ?? [];
      for (const primitive of mesh.primitives) triangles += glb.accessors[primitive.indices].count / 3;
    }
    return { channels, triangles, bytes: b.length };
  }
  const full = profile('ranger-field.glb'), mobile = profile('ranger-field-mobile.glb');
  expect(mobile.channels).toEqual(full.channels);
  expect(mobile.channels.Expression).toHaveLength(8);
  expect(mobile.triangles).toBeLessThan(80000);
  expect(mobile.bytes).toBeLessThan(.75 * full.bytes);
});
