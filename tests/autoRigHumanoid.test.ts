import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createGait, poseExplorer } from '@/lib/adventure/rangerPose';
import { spawn } from '@/lib/adventure/motor';
import {
  autoRigStaticHumanoidScene,
  computeHumanoidVertexSkinWeights,
  poseAutoRiggedHumanoid,
} from '@/lib/character/autoRigHumanoid';

function loadRangerGeometryFromGLB(): THREE.BufferGeometry {
  const glbPath = path.join(process.cwd(), 'public', 'models', 'ranger.glb');
  const buf = fs.readFileSync(glbPath);
  const chunk0Len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + chunk0Len));
  const binStart = 20 + chunk0Len + 8;

  const pr = json.meshes[0].primitives[0];
  const posAcc = json.accessors[pr.attributes.POSITION];
  const posBv = json.bufferViews[posAcc.bufferView];
  const posOff = binStart + (posBv.byteOffset || 0) + (posAcc.byteOffset || 0);

  const positions = new Float32Array(posAcc.count * 3);
  for (let i = 0; i < posAcc.count * 3; i++) {
    positions[i] = buf.readFloatLE(posOff + i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

describe('Automatic GPU Humanoid SkinnedMesh Rigger (ranger.glb)', () => {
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

  it('skins public/models/ranger.glb, lowers A-pose arms at idle, and swings limbs during sprint, jump, and slide', () => {
    const rawGeo = loadRangerGeometryFromGLB();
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
    player.facing=Math.PI/2;
    settle();
    expect(gait.incline).toBeGreaterThan(.15);
  });
});
