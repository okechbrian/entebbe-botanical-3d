import * as THREE from 'three';
import { expDampFactor } from '../gis/splineMath';

export interface AutoRiggedHumanoid {
  hips: THREE.Bone;
  spine: THREE.Bone;
  head: THREE.Bone;
  leftUpperArm: THREE.Bone;
  leftForeArm: THREE.Bone;
  rightUpperArm: THREE.Bone;
  rightForeArm: THREE.Bone;
  leftUpLeg: THREE.Bone;
  leftLeg: THREE.Bone;
  rightUpLeg: THREE.Bone;
  rightLeg: THREE.Bone;
  skinnedMeshes: THREE.SkinnedMesh[];
  skeleton: THREE.Skeleton;
  restHipsY: number;
  stridePhase: number;
  curTorsoLean: number;
  curTorsoRoll: number;
  curTorsoTwist: number;
  curHipsOffsetY: number;
  curSlideBlend: number;
  curJumpBlend: number;
  curRunBlend: number;
  curMoveBlend: number;
  curSitBlend: number;
  curWadeBlend: number;
}

export interface AutoRigPoseInput {
  stridePhase?: number;
  speed: number;
  isJumping: boolean;
  isSliding: boolean;
  isSeated?: boolean;
  isWading?: boolean;
  dt: number;
  elapsedTime: number;
  lateralVelocity?: number;
}

const BONE_INDICES = {
  HIPS: 0,
  SPINE: 1,
  HEAD: 2,
  L_UPPER_ARM: 3,
  L_FORE_ARM: 4,
  R_UPPER_ARM: 5,
  R_FORE_ARM: 6,
  L_UP_LEG: 7,
  L_LEG: 8,
  R_UP_LEG: 9,
  R_LEG: 10,
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * Compute normalized 4-bone skinIndex and skinWeight for a single vertex (x, y, z)
 * in normalized character root space (feet at y = 0, top of head/hat at y = height, facing +Z, +X = Left).
 * Tuned directly against our symmetrical A-pose ranger mesh anatomy.
 */
export function computeHumanoidVertexSkinWeights(
  x: number,
  y: number,
  _z: number,
  height = 1.78
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const s = height / 1.78;
  const nx = x / s;
  const ny = y / s;
  const absX = Math.abs(nx);
  const isLeft = nx >= 0;

  const raw = new Float32Array(11);

  // 1. Head & wide-brim safari hat region (ny >= 1.27 -> blends smoothly into Head by 1.35)
  const headFactor = smoothstep(1.26, 1.35, ny);

  // 2. Arm detection: in A-pose, torso half-width is ~0.205m, arms extend from |x|=0.19..0.63 below ny=1.32,
  //    with a clean air gap separating hands (|x|>=0.46) from thighs (|x|<=0.26) around ny=0.70..0.96.
  let armFactor = 0;
  if (ny < 1.33 && ny > 0.66) {
    // Near shoulders (ny 1.02..1.30), blend out from armpit |x| = 0.185..0.245
    // Lower down (ny 0.66..1.02), thighs occupy |x| <= 0.25 while forearms/hands sit at |x| >= 0.36
    const innerEdge = ny < 0.98 ? 0.265 : 0.182;
    const outerEdge = ny < 0.98 ? 0.335 : 0.245;
    armFactor = smoothstep(innerEdge, outerEdge, absX) * (1 - headFactor);
  }

  // Within the arm, split UpperArm vs ForeArm across the elbow at |x| ≈ 0.39, ny ≈ 1.02
  // Measure projection along A-pose arm vector from shoulder (0.195, 1.19) toward hand (0.60, 0.78)
  const armAlong = (absX - 0.195) * 0.707 + (1.19 - ny) * 0.707;
  const foreArmBlend = smoothstep(0.19, 0.28, armAlong);

  if (armFactor > 0.0001) {
    const upperIdx = isLeft ? BONE_INDICES.L_UPPER_ARM : BONE_INDICES.R_UPPER_ARM;
    const foreIdx = isLeft ? BONE_INDICES.L_FORE_ARM : BONE_INDICES.R_FORE_ARM;
    raw[upperIdx] += armFactor * (1 - foreArmBlend);
    raw[foreIdx] += armFactor * foreArmBlend;
  }

  const bodyRemain = Math.max(0, 1 - armFactor);

  if (bodyRemain > 0.0001) {
    // 3. Lower body / Legs below hip line (ny < 0.82)
    const legRegion = 1 - smoothstep(0.71, 0.83, ny);
    // Smooth left/right leg blend across central pelvis seam (x in [-0.045, +0.045])
    const leftLegShare = smoothstep(-0.045, 0.045, nx);
    // Knee bend across ny = 0.37 .. 0.47
    const lowerLegBlend = 1 - smoothstep(0.37, 0.47, ny);

    const legWeight = bodyRemain * legRegion;
    if (legWeight > 0.0001) {
      const lWeight = legWeight * leftLegShare;
      const rWeight = legWeight * (1 - leftLegShare);
      raw[BONE_INDICES.L_UP_LEG] += lWeight * (1 - lowerLegBlend);
      raw[BONE_INDICES.L_LEG] += lWeight * lowerLegBlend;
      raw[BONE_INDICES.R_UP_LEG] += rWeight * (1 - lowerLegBlend);
      raw[BONE_INDICES.R_LEG] += rWeight * lowerLegBlend;
    }

    // 4. Torso / Hips / Spine / Head
    const torsoWeight = bodyRemain * (1 - legRegion);
    if (torsoWeight > 0.0001) {
      const spineBlend = smoothstep(0.84, 0.98, ny);
      raw[BONE_INDICES.HEAD] += torsoWeight * headFactor;
      const belowHead = torsoWeight * (1 - headFactor);
      raw[BONE_INDICES.SPINE] += belowHead * spineBlend;
      raw[BONE_INDICES.HIPS] += belowHead * (1 - spineBlend);
    }
  }

  // Pick top 4 bone influences and normalize cleanly to 1.0
  const pairs: { idx: number; w: number }[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] > 1e-5) pairs.push({ idx: i, w: raw[i] });
  }
  pairs.sort((a, b) => b.w - a.w);
  while (pairs.length < 4) pairs.push({ idx: 0, w: 0 });

  const top4 = pairs.slice(0, 4);
  const sum = top4[0].w + top4[1].w + top4[2].w + top4[3].w || 1;

  return {
    indices: [top4[0].idx, top4[1].idx, top4[2].idx, top4[3].idx],
    weights: [top4[0].w / sum, top4[1].w / sum, top4[2].w / sum, top4[3].w / sum],
  };
}

/**
 * Automatically rig a normalized static humanoid scene (already scaled/grounded so feet sit at y = 0
 * and top of head/hat sits at targetHeightMeters) into a GPU-accelerated THREE.SkinnedMesh hierarchy.
 */
export function autoRigStaticHumanoidScene(
  normalizedRoot: THREE.Object3D,
  targetHeightMeters = 1.78
): AutoRiggedHumanoid | null {
  const staticMeshes: THREE.Mesh[] = [];
  normalizedRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !(obj instanceof THREE.SkinnedMesh)) {
      staticMeshes.push(obj);
    }
  });
  if (staticMeshes.length === 0) return null;

  const s = targetHeightMeters / 1.78;

  // Build 11-bone humanoid hierarchy in character root space (feet at y = 0, facing +Z, +X = Left)
  const hips = new THREE.Bone();
  hips.name = 'AutoRig_Hips';
  hips.position.set(0, 0.78 * s, 0);

  const spine = new THREE.Bone();
  spine.name = 'AutoRig_Spine';
  spine.position.set(0, (0.98 - 0.78) * s, 0);
  hips.add(spine);

  const head = new THREE.Bone();
  head.name = 'AutoRig_Head';
  head.position.set(0, (1.32 - 0.98) * s, 0);
  spine.add(head);

  const leftUpperArm = new THREE.Bone();
  leftUpperArm.name = 'AutoRig_LeftUpperArm';
  leftUpperArm.position.set(0.195 * s, (1.19 - 0.98) * s, -0.025 * s);
  leftUpperArm.rotation.order = 'XZY';
  spine.add(leftUpperArm);

  const leftForeArm = new THREE.Bone();
  leftForeArm.name = 'AutoRig_LeftForeArm';
  leftForeArm.position.set((0.4 - 0.195) * s, (1.01 - 1.19) * s, (-0.015 - -0.025) * s);
  leftUpperArm.add(leftForeArm);

  const rightUpperArm = new THREE.Bone();
  rightUpperArm.name = 'AutoRig_RightUpperArm';
  rightUpperArm.position.set(-0.195 * s, (1.19 - 0.98) * s, -0.025 * s);
  rightUpperArm.rotation.order = 'XZY';
  spine.add(rightUpperArm);

  const rightForeArm = new THREE.Bone();
  rightForeArm.name = 'AutoRig_RightForeArm';
  rightForeArm.position.set((-0.4 - -0.195) * s, (1.01 - 1.19) * s, (-0.015 - -0.025) * s);
  rightUpperArm.add(rightForeArm);

  const leftUpLeg = new THREE.Bone();
  leftUpLeg.name = 'AutoRig_LeftUpLeg';
  leftUpLeg.position.set(0.115 * s, (0.76 - 0.78) * s, 0);
  hips.add(leftUpLeg);

  const leftLeg = new THREE.Bone();
  leftLeg.name = 'AutoRig_LeftLeg';
  leftLeg.position.set((0.14 - 0.115) * s, (0.42 - 0.76) * s, 0);
  leftUpLeg.add(leftLeg);

  const rightUpLeg = new THREE.Bone();
  rightUpLeg.name = 'AutoRig_RightUpLeg';
  rightUpLeg.position.set(-0.115 * s, (0.76 - 0.78) * s, 0);
  hips.add(rightUpLeg);

  const rightLeg = new THREE.Bone();
  rightLeg.name = 'AutoRig_RightLeg';
  rightLeg.position.set((-0.14 - -0.115) * s, (0.42 - 0.76) * s, 0);
  rightUpLeg.add(rightLeg);

  const bones: THREE.Bone[] = [
    hips,
    spine,
    head,
    leftUpperArm,
    leftForeArm,
    rightUpperArm,
    rightForeArm,
    leftUpLeg,
    leftLeg,
    rightUpLeg,
    rightLeg,
  ];

  // Container group sits in normalized character space (0..1.78m)
  const rigContainer = new THREE.Group();
  rigContainer.name = 'AutoRiggedCharacterRoot';
  rigContainer.add(hips);
  rigContainer.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  normalizedRoot.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(normalizedRoot.matrixWorld).invert();

  // WAIT: normalizedRoot itself has scale & position applied by GLBRangerModel!
  // We want vertices baked into normalized character space [0..targetHeightMeters] so bones & vertices share 1:1 meter coordinates.
  // Because normalizedRoot's parent isn't attached yet, normalizedRoot.matrixWorld IS the normalization matrix!
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  const vTmp = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  for (const mesh of staticMeshes) {
    const geom = mesh.geometry.clone();
    // Bake mesh's transform (including normalizedRoot's scale & grounding offset) into geometry so SkinnedMesh lives cleanly at identity!
    const toCharacterSpace = new THREE.Matrix4().copy(mesh.matrixWorld);
    // If normalizedRoot had a parent, remove parent above normalizedRoot, keeping normalizedRoot's own local matrix
    if (normalizedRoot.parent) {
      const parentInv = new THREE.Matrix4().copy(normalizedRoot.parent.matrixWorld).invert();
      toCharacterSpace.premultiply(parentInv);
    }
    geom.applyMatrix4(toCharacterSpace);
    if (!geom.attributes.normal) {
      geom.computeVertexNormals();
    } else {
      nMat.getNormalMatrix(toCharacterSpace);
      geom.normalizeNormals();
    }

    const pos = geom.attributes.position;
    const skinIndices = new Uint16Array(pos.count * 4);
    const skinWeights = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      vTmp.fromBufferAttribute(pos, i);
      const { indices, weights } = computeHumanoidVertexSkinWeights(
        vTmp.x,
        vTmp.y,
        vTmp.z,
        targetHeightMeters
      );
      skinIndices[i * 4] = indices[0];
      skinIndices[i * 4 + 1] = indices[1];
      skinIndices[i * 4 + 2] = indices[2];
      skinIndices[i * 4 + 3] = indices[3];

      skinWeights[i * 4] = weights[0];
      skinWeights[i * 4 + 1] = weights[1];
      skinWeights[i * 4 + 2] = weights[2];
      skinWeights[i * 4 + 3] = weights[3];
    }

    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const skinned = new THREE.SkinnedMesh(geom, mesh.material);
    skinned.name = mesh.name || 'AutoRiggedRangerMesh';
    skinned.frustumCulled = false;
    skinned.castShadow = mesh.castShadow;
    skinned.receiveShadow = mesh.receiveShadow;

    rigContainer.add(skinned);
    rigContainer.updateMatrixWorld(true);
    skinned.bind(skeleton);
    skinnedMeshes.push(skinned);
  }

  // Replace normalizedRoot's children & reset normalizedRoot transform to identity (since scale/offset is now baked into CharacterSpace)
  void rootInverse;
  while (normalizedRoot.children.length > 0) {
    normalizedRoot.remove(normalizedRoot.children[0]);
  }
  normalizedRoot.position.set(0, 0, 0);
  normalizedRoot.rotation.set(0, 0, 0);
  normalizedRoot.scale.set(1, 1, 1);
  normalizedRoot.add(rigContainer);
  normalizedRoot.updateMatrixWorld(true);

  const rig: AutoRiggedHumanoid = {
    hips,
    spine,
    head,
    leftUpperArm,
    leftForeArm,
    rightUpperArm,
    rightForeArm,
    leftUpLeg,
    leftLeg,
    rightUpLeg,
    rightLeg,
    skinnedMeshes,
    skeleton,
    restHipsY: 0.78 * s,
    stridePhase: 0,
    curTorsoLean: 0,
    curTorsoRoll: 0,
    curTorsoTwist: 0,
    curHipsOffsetY: 0,
    curSlideBlend: 0,
    curJumpBlend: 0,
    curRunBlend: 0,
    curMoveBlend: 0,
    curSitBlend: 0,
    curWadeBlend: 0,
  };

  // Initialize into natural arms-down relaxed pose immediately on frame 0
  poseAutoRiggedHumanoid(rig, {
    speed: 0,
    isJumping: false,
    isSliding: false,
    dt: 0.1,
    elapsedTime: 0,
  });

  return rig;
}

// Precomputed elbow hinge axes in UpperArm local space:
// Left forearm A-pose vector d_L = normalize(+0.205, -0.18, +0.01), forward F = (0, 0, +1) -> d_L x F rotates forearm cleanly forward (+Z)
const LEFT_ELBOW_AXIS = new THREE.Vector3(0.205, -0.18, 0.01)
  .normalize()
  .cross(new THREE.Vector3(0, 0, 1))
  .normalize();
const RIGHT_ELBOW_AXIS = new THREE.Vector3(-0.205, -0.18, 0.01)
  .normalize()
  .cross(new THREE.Vector3(0, 0, 1))
  .normalize();

/**
 * Drive 60 FPS biomechanical running, walking, jumping, sliding, and idle breathing on the 11-bone skeleton.
 */
export function poseAutoRiggedHumanoid(rig: AutoRiggedHumanoid, input: AutoRigPoseInput): void {
  const {
    speed,
    isJumping,
    isSliding,
    isSeated = false,
    isWading = false,
    dt,
    elapsedTime,
    lateralVelocity = 0,
  } = input;
  const damp = expDampFactor(15, dt);

  const isMoving = !isSeated && speed > 0.35;
  const targetMove = isMoving ? 1 : 0;
  const targetRun = !isSeated ? Math.max(0, Math.min(1, (speed - 5.2) / 5.5)) : 0;
  const targetJump = !isSeated && isJumping && !isSliding ? 1 : 0;
  const targetSlide = !isSeated && isSliding ? 1 : 0;
  const targetSit = isSeated ? 1 : 0;
  const targetWade = !isSeated && isWading ? 1 : 0;

  rig.curMoveBlend += (targetMove - rig.curMoveBlend) * damp;
  rig.curRunBlend += (targetRun - rig.curRunBlend) * damp;
  rig.curJumpBlend += (targetJump - rig.curJumpBlend) * expDampFactor(18, dt);
  rig.curSlideBlend += (targetSlide - rig.curSlideBlend) * expDampFactor(20, dt);
  rig.curSitBlend += (targetSit - rig.curSitBlend) * expDampFactor(12, dt);
  rig.curWadeBlend += (targetWade - rig.curWadeBlend) * expDampFactor(10, dt);

  // Advance stride cycle smoothly proportional to speed
  if (input.stridePhase !== undefined) {
    rig.stridePhase = input.stridePhase;
  } else if (isMoving && !isJumping && !isSliding) {
    const cadence = 1.35 + rig.curRunBlend * 0.22 - rig.curWadeBlend * 0.25;
    rig.stridePhase += dt * Math.min(24, speed) * cadence;
  }

  const p = rig.stridePhase;
  const sinP = Math.sin(p);
  const cosP = Math.cos(p);
  const sit = rig.curSitBlend;
  const wade = rig.curWadeBlend;
  const groundBlend = Math.max(0, 1 - Math.max(rig.curJumpBlend, rig.curSlideBlend, sit));
  const move = rig.curMoveBlend * groundBlend;
  const run = rig.curRunBlend;

  // 1. Vertical Hips Bounce, Jump Tuck, Parkour Slide Drop, or Bench Sit Lowering
  const strideBounce = Math.abs(sinP) * (0.045 + run * 0.065 + wade * 0.025) * move;
  const breathY = Math.sin(elapsedTime * 2.4) * 0.008 * (1 - move);
  const targetHipsOffset =
    strideBounce +
    breathY -
    rig.curSlideBlend * 0.44 +
    rig.curJumpBlend * 0.05 -
    sit * 0.29;
  rig.curHipsOffsetY += (targetHipsOffset - rig.curHipsOffsetY) * damp;
  rig.hips.position.y = rig.restHipsY + rig.curHipsOffsetY;

  // 2. Hips & Spine Pitch, Counter-Twist, and Lateral Banking Roll
  const targetLean =
    move * (0.09 + run * 0.17 + wade * 0.06) +
    rig.curJumpBlend * 0.14 -
    rig.curSlideBlend * 0.72 -
    sit * 0.06;
  const targetTwist = -sinP * (0.07 + run * 0.11) * move + rig.curSlideBlend * 0.28;
  const targetRoll =
    Math.max(-0.24, Math.min(0.24, -lateralVelocity * 0.055)) +
    cosP * (0.03 + wade * 0.035) * move;

  rig.curTorsoLean += (targetLean - rig.curTorsoLean) * damp;
  rig.curTorsoTwist += (targetTwist - rig.curTorsoTwist) * damp;
  rig.curTorsoRoll += (targetRoll - rig.curTorsoRoll) * damp;

  rig.hips.rotation.set(
    rig.curSlideBlend * -0.35,
    rig.curTorsoTwist * 0.35,
    rig.curTorsoRoll * 0.6
  );
  rig.spine.rotation.set(
    rig.curTorsoLean - rig.curSlideBlend * -0.35,
    rig.curTorsoTwist * 0.65,
    rig.curTorsoRoll * 0.4
  );

  // Keep head level and looking ahead (or admiring Lake Victoria while seated!)
  const idleLook =
    Math.sin(elapsedTime * (sit > 0.5 ? 0.72 : 1.1)) *
    (sit > 0.5 ? 0.16 : 0.06) *
    (1 - rig.curMoveBlend);
  rig.head.rotation.set(
    -rig.curTorsoLean * 0.65 + rig.curJumpBlend * -0.08 + sit * 0.05,
    -rig.curTorsoTwist * 0.55 + idleLook,
    -rig.curTorsoRoll * 0.5
  );

  // 3. Arms: Fold DOWN from 42° A-pose (Z = ∓0.56 rad) FIRST (order 'XZY'), then pump forward/back around X!
  const armAmplitude = 0.42 + run * 0.58 + wade * 0.18;
  const lArmWalkSwing = sinP * armAmplitude * move;
  const rArmWalkSwing = -sinP * armAmplitude * move;

  const jumpArmPitch = -0.85 * rig.curJumpBlend;
  const slideLArmPitch = 0.45 * rig.curSlideBlend;
  const slideRArmPitch = -0.65 * rig.curSlideBlend;
  const sitArmPitch = -0.36 * sit;

  const armFoldDown =
    0.56 -
    rig.curJumpBlend * 0.24 -
    rig.curSlideBlend * 0.2 -
    wade * 0.16 +
    sit * 0.05;
  rig.leftUpperArm.rotation.set(
    lArmWalkSwing + jumpArmPitch + slideLArmPitch + sitArmPitch,
    0,
    -armFoldDown
  );
  rig.rightUpperArm.rotation.set(
    rArmWalkSwing + jumpArmPitch + slideRArmPitch + sitArmPitch,
    0,
    armFoldDown
  );

  // Elbows: athletic bend while running, relaxed at idle, resting on thighs when seated
  const baseElbow =
    0.26 * (1 - move) * (1 - sit) +
    move * (0.48 + run * 0.78) +
    rig.curJumpBlend * 0.75 +
    rig.curSlideBlend * 0.65 +
    sit * 0.78;
  const lElbowExtra = Math.max(0, -lArmWalkSwing) * 0.32;
  const rElbowExtra = Math.max(0, -rArmWalkSwing) * 0.32;

  rig.leftForeArm.quaternion.setFromAxisAngle(
    LEFT_ELBOW_AXIS,
    Math.min(1.55, baseElbow + lElbowExtra)
  );
  rig.rightForeArm.quaternion.setFromAxisAngle(
    RIGHT_ELBOW_AXIS,
    Math.min(1.55, baseElbow + rElbowExtra)
  );

  // 4. Legs & Knees (Walk/Run, Jump, Slide, Wading High-Knees, and Seated 90° Bench Pose)
  const legAmplitude = 0.48 + run * 0.52 + wade * 0.16;
  const lHipWalk = -sinP * legAmplitude * move;
  const rHipWalk = sinP * legAmplitude * move;

  const kneeRunPeak = 0.55 + run * 0.82 + wade * 0.34;
  const lKneeWalk = Math.max(0.05, (-cosP * 0.5 + 0.5) * kneeRunPeak) * move;
  const rKneeWalk = Math.max(0.05, (cosP * 0.5 + 0.5) * kneeRunPeak) * move;

  const lHipJump = -0.92 * rig.curJumpBlend;
  const rHipJump = -0.38 * rig.curJumpBlend;
  const lKneeJump = 1.18 * rig.curJumpBlend;
  const rKneeJump = 1.28 * rig.curJumpBlend;

  const lHipSlide = -0.88 * rig.curSlideBlend;
  const rHipSlide = -0.25 * rig.curSlideBlend;
  const lKneeSlide = 0.14 * rig.curSlideBlend;
  const rKneeSlide = 1.32 * rig.curSlideBlend;

  const lHipSit = -1.46 * sit;
  const rHipSit = -1.46 * sit;
  const lKneeSit = 1.44 * sit;
  const rKneeSit = 1.44 * sit;

  rig.leftUpLeg.rotation.set(lHipWalk + lHipJump + lHipSlide + lHipSit, 0, -0.03 - sit * 0.05);
  rig.rightUpLeg.rotation.set(rHipWalk + rHipJump + rHipSlide + rHipSit, 0, 0.03 + sit * 0.05);

  rig.leftLeg.rotation.set(lKneeWalk + lKneeJump + lKneeSlide + lKneeSit, 0, 0);
  rig.rightLeg.rotation.set(rKneeWalk + rKneeJump + rKneeSlide + rKneeSit, 0, 0);
}
