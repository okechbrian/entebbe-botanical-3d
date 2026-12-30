import { createSurfaceMotion, poseSurface, type SurfaceInput } from './surfaceMotion';
import { createTraversal, updateTraversal } from './capturedTraversal';
import { createTransitions, updateTransitions } from './capturedTransitions';
import { plantFeet, type footing } from './trailMotion';
import { strideRate } from './groundMotion';
import { prepareRangerEyes } from './rangerEyes';
import { mapRangerSkin, shadeRangerSkin } from './rangerSkin';
import { animatePerformance, createPerformance } from './rangerPerformance';
import type { RangerExpression } from './rangerExpressions';
import { sampleGait, sampleJump } from './fieldMotion';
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
  leftFoot: THREE.Bone;
  rightFoot: THREE.Bone;
  performance: ReturnType<typeof createPerformance>;
  surfaceMotion: ReturnType<typeof createSurfaceMotion>;
  traversal: ReturnType<typeof createTraversal>;
  transitions: ReturnType<typeof createTransitions>;
  capture: Float32Array;
  jumpCapture: Float32Array;
  sprintBlend: number;
  previousSpeed: number;
  impulse: number;
  brace: number;
  leadFoot: number;
  turnWeight: number;
  armDrag: number;
  landing: number;
  airborne: boolean;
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

export interface AutoRigPoseInput extends SurfaceInput {
  terrain?: ReturnType<typeof footing>;
  stridePhase?: number;
  jumpPhase?: number;
  vault?: boolean;
  stumble?: boolean;
  resetTraversal?: boolean;
  expression?: RangerExpression;
  balance?: number;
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
  L_FOOT: 11,
  R_FOOT: 12,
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
  z: number,
  height = 1.78
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const s = height / 1.78;
  const nx = x / s;
  const ny = y / s;
  const absX = Math.abs(nx);
  const isLeft = nx >= 0;

  // Head and hat details are rigid. Skip influence sorting for these vertices.
  if (ny >= 1.35) return { indices: [BONE_INDICES.HEAD,0,0,0], weights: [1,0,0,0] };
  const raw = new Float32Array(13);

  // 1. Head & wide-brim safari hat region (ny >= 1.27 -> blends smoothly into Head by 1.35)
  const headFactor = smoothstep(1.26, 1.35, ny);

  // 2. Arm detection: in A-pose, torso half-width is ~0.205m, arms extend from |x|=0.19..0.63 below ny=1.32,
  //    with a clean air gap separating hands (|x|>=0.46) from thighs (|x|<=0.26) around ny=0.70..0.96.
  let armFactor = 0;
  if (ny < 1.33 && ny > 0.66) {
    // Near shoulders (ny 1.02..1.30), blend out from armpit |x| = 0.185..0.245
    // Lower down (ny 0.66..1.02), thighs occupy |x| <= 0.25 while forearms/hands sit at |x| >= 0.36
    const armpit = smoothstep(.924, 1.048, ny);
    const innerEdge = .265 - .083*armpit;
    const outerEdge = .335 - .090*armpit;
    armFactor = smoothstep(innerEdge, outerEdge, absX) * (1 - headFactor);
  }

  // Within the arm, split UpperArm vs ForeArm across the elbow at |x| ≈ 0.39, ny ≈ 1.02
  // Measure projection along A-pose arm vector from shoulder (0.195, 1.19) toward hand (0.60, 0.78)
  const armAlong = (absX - 0.195) * 0.707 + (1.19 - ny) * 0.707;
  // Centre the transition on the actual (0.40, 1.01) A-pose pivot.
  // Let the outside of the sleeve deform over a longer arc.
  const elbow = (.4-.195 + 1.19-1.01)*.707;
  const band = .048 + .023*smoothstep(-.04,.04,z/s);
  const foreArmBlend = smoothstep(elbow-band, elbow+band, armAlong);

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
      // Feather at the boot cuff so the shin can rotate over the planted sole.
      const foot = 1 - smoothstep(.04, .10, ny);
      raw[BONE_INDICES.L_FOOT] += lWeight * foot;
      raw[BONE_INDICES.R_FOOT] += rWeight * foot;
      raw[BONE_INDICES.L_LEG] += lWeight * (lowerLegBlend - foot);
      raw[BONE_INDICES.R_UP_LEG] += rWeight * (1 - lowerLegBlend);
      raw[BONE_INDICES.R_LEG] += rWeight * (lowerLegBlend - foot);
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
  const indices: [number, number, number, number] = [0,0,0,0];
  const weights: [number, number, number, number] = [0,0,0,0];
  for (let i=0; i<raw.length; i++) {
    if (raw[i] <= 1e-5 || raw[i] <= weights[3]) continue;
    let j = 3;
    while (j > 0 && weights[j-1] < raw[i]) {
      indices[j] = indices[j-1];
      weights[j] = weights[j-1];
      j--;
    }
    indices[j] = i;
    weights[j] = raw[i];
  }
  const sum = weights[0] + weights[1] + weights[2] + weights[3] || 1;
  for (let i=0; i<4; i++) weights[i] /= sum;
  return { indices, weights };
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

  // Build 13-bone humanoid hierarchy in character root space (feet at y = 0, facing +Z, +X = Left)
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

  const ankle = (parent: THREE.Bone, name: string) => {
    const foot = new THREE.Bone();
    foot.name = name;
    foot.position.set(0, -.33 * s, -.048 * s);
    parent.add(foot);
    return foot;
  };
  const leftFoot = ankle(leftLeg, 'AutoRig_LeftFoot');
  const rightFoot = ankle(rightLeg, 'AutoRig_RightFoot');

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
    leftFoot,
    rightFoot,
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

  const licensed = staticMeshes.some(m => m.name === 'SafariHat') && staticMeshes.some(m => m.name === 'Lashes');
  for (const mesh of staticMeshes) {
    const geom = mesh.geometry.clone();
    // Bake mesh's transform (including normalizedRoot's scale & grounding offset) into geometry so SkinnedMesh lives cleanly at identity!
    const toCharacterSpace = new THREE.Matrix4().copy(mesh.matrixWorld);
    // If normalizedRoot had a parent, remove parent above normalizedRoot, keeping normalizedRoot's own local matrix
    if (normalizedRoot.parent) {
      const parentInv = new THREE.Matrix4().copy(normalizedRoot.parent.matrixWorld).invert();
      toCharacterSpace.premultiply(parentInv);
    }
    if (mesh.name === 'Eyes' && mesh.morphTargetDictionary?.GlanceLeft !== undefined &&
        mesh.material instanceof THREE.MeshStandardMaterial) {
      prepareRangerEyes(geom, toCharacterSpace, mesh.material);
    }
    const skin = licensed ? mesh.name === 'Expression' || mesh.name === 'Digits'
      : mesh.name === 'Ranger' && mesh.morphTargetDictionary?.PanelL0 !== undefined;
    if (skin) mapRangerSkin(geom, licensed && mesh.name === 'Digits');
    if (licensed && (mesh.name === 'SafariHat' || mesh.name === 'Collar') &&
        mesh.material instanceof THREE.MeshStandardMaterial) {
      // The neutral woven texture multiplies the dyed vertex colours.
      // Using it for emission too would wash out the olive band and seams.
      mesh.material.emissiveIntensity = 0;
    }
    if (licensed && ['Strands','Brows','Lashes'].includes(mesh.name) &&
        mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.map) {
      const mat = mesh.material;
      mat.transparent = false;
      mat.depthWrite = true;
      mat.alphaTest = mesh.name === 'Strands' ? .39 : .24;
      mat.alphaToCoverage = true;
      mat.side = THREE.DoubleSide;
      mat.emissiveIntensity = mesh.name === 'Strands' ? .045 : 0;
      if (mesh.name === 'Lashes') mat.color.setRGB(.085,.045,.03);
      mat.roughness = .68;
      mat.needsUpdate = true;
    }
    geom.applyMatrix4(toCharacterSpace);
    // Relative glTF shape keys are displacements, so they need the
    // normalization scale and rotation but never the root translation.
    const linear = new THREE.Matrix3().setFromMatrix4(toCharacterSpace);
    for (const attribute of geom.morphAttributes.position ?? []) {
      for (let i=0; i<attribute.count; i++) {
        vTmp.fromBufferAttribute(attribute, i);
        if (geom.morphTargetsRelative) vTmp.applyMatrix3(linear);
        else vTmp.applyMatrix4(toCharacterSpace);
        attribute.setXYZ(i, vTmp.x, vTmp.y, vTmp.z);
      }
    }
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

    if (skin &&
        mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.map) {
      shadeRangerSkin(mesh.material);
    }
    const skinned = new THREE.SkinnedMesh(geom, mesh.material);
    if (mesh.morphTargetDictionary) skinned.morphTargetDictionary = { ...mesh.morphTargetDictionary };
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
    leftFoot,
    rightFoot,
    performance: createPerformance(skinnedMeshes),
    surfaceMotion: createSurfaceMotion(),
    traversal: createTraversal(),
    transitions: createTransitions(),
    capture: new Float32Array(11),
    jumpCapture: new Float32Array(11),
    sprintBlend: 0,
    previousSpeed: 0,
    impulse: 0,
    brace: 0,
    leadFoot: 1,
    turnWeight: 0,
    armDrag: 0,
    landing: 0,
    airborne: false,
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
  const targetMove = isSeated ? 0 : smoothstep(.08, 1.15, speed);
  const targetRun = !isSeated ? smoothstep(2.6, 6.2, speed) : 0;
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
    rig.stridePhase += dt * speed * strideRate(speed);
  }

  const p = rig.stridePhase;
  const sinP = Math.sin(p);
  const cosP = Math.cos(p);
  const sit = rig.curSitBlend;
  const wade = rig.curWadeBlend;
  const groundBlend = Math.max(0, 1 - Math.max(rig.curJumpBlend, rig.curSlideBlend, sit));
  const move = rig.curMoveBlend * groundBlend;
  const run = rig.curRunBlend;
  const motion = rig.capture;
  const sprint = isSeated || isWading ? 0 : smoothstep(6.2, 8.4, speed);
  rig.sprintBlend += (sprint - rig.sprintBlend) * damp;
  sampleGait(p, run, motion, rig.sprintBlend);
  // Keep the last airborne sample while landing. Gliding and climbing
  // retain their authored poses when there is no ballistic jump phase.
  const air = rig.jumpCapture;
  if (input.jumpPhase !== undefined && isJumping) sampleJump(input.jumpPhase, air);
  const captured = input.jumpPhase === undefined ? 0 : rig.curJumpBlend;
  const jumpAngle = (neutral: number, channel: number, blend: number) =>
    neutral * rig.curJumpBlend + (air[channel] - neutral) * captured * blend;
  // Shoulder yaw/roll, pelvic elevation, then thigh, knee, arm and elbow per side.
  // The overlay retains extra clearance for wading and fast arcade strides.
  const mix = (.77 + .13 * run) * (1 - .84 * wade);
  const gait = (base: number, recorded: number) => base + mix * (recorded - base);

  // Short weight transfer on starts and stops, and compression after a jump.
  // Integrate the change in speed before clamping. This also catches a
  // one-frame stop against a tree, independent of the render frequency.
  const deltaSpeed = speed - rig.previousSpeed;
  const traversal = rig.traversal;
  updateTraversal(traversal, input);
  const action = traversal.action;
  const flight = action === 'jump' || action === 'vault';
  const transition = rig.transitions;
  updateTransitions(transition, speed, rig.previousSpeed, p, input.terrain?.yaw ?? NaN,
    lateralVelocity, dt, !action && !isJumping && !isSliding && !isSeated && !isWading &&
    (input.balance ?? 0) < .05 && (input.terrain?.active ?? true));
  const take = action ? traversal.pose : transition.pose;
  const influence = action ? traversal.weight : transition.weight * groundBlend;
  rig.previousSpeed = speed;
  const grounded = !isJumping && !isSeated && !isSliding && (input.balance ?? 0) < .05;
  const load = grounded ? groundBlend * (1 - .65 * wade) : 0;
  const decay = Math.exp(-9 * dt);
  rig.impulse = grounded
    ? THREE.MathUtils.clamp(rig.impulse * decay + deltaSpeed * (1 - decay) / (34 * Math.max(.001, dt)), -1, 1)
    : 0;
  const braking = Math.max(0, -rig.impulse) * load;
  if (braking > .12 && rig.brace < .08) rig.leadFoot = sinP + .4 * cosP >= 0 ? 1 : -1;
  rig.brace += (braking - rig.brace) * expDampFactor(braking > rig.brace ? 26 : 12, dt);
  const brace = rig.brace * load;
  const push = Math.max(0, rig.impulse) * load;
  const steer = THREE.MathUtils.clamp(lateralVelocity / 4, -1, 1) * load;
  rig.turnWeight += (steer - rig.turnWeight) * expDampFactor(13, dt);
  const turn = rig.turnWeight * load;
  // The hands trail a push-off and swing forward as the boots brake.
  rig.armDrag += (push - brace - rig.armDrag) * expDampFactor(10, dt);
  const drag = rig.armDrag * .27 * load;
  if (rig.airborne && !isJumping && !isSliding && !isSeated) rig.landing = .21;
  rig.airborne = isJumping;
  rig.landing = Math.max(0, rig.landing - dt);
  const compress = Math.sin(Math.PI * rig.landing / .21) * groundBlend;

  // 1. Vertical Hips Bounce, Jump Tuck, Parkour Slide Drop, or Bench Sit Lowering
  const strideBounce = gait((cosP * cosP - .78) * (.046 + run * .045 + wade * .02), motion[2] - .012) * move;
  const breathY = Math.sin(elapsedTime * 2.4) * 0.008 * (1 - move);
  const targetHipsOffset =
    strideBounce +
    breathY -
    rig.curSlideBlend * 0.44 +
    rig.curJumpBlend * 0.05 -
    sit * 0.29;
  rig.curHipsOffsetY += (targetHipsOffset - rig.curHipsOffsetY) * damp;
  rig.hips.position.y = rig.restHipsY + rig.curHipsOffsetY - .079 * compress
    - .068 * brace - .027 * push - .026 * Math.abs(turn);

  rig.hips.position.x = .036 * turn + .018 * brace * rig.leadFoot - cosP * (.026 - .012 * run) * move;

  // 2. Hips & Spine Pitch, Counter-Twist, and Lateral Banking Roll
  const baseLean =
    .17 * compress + .2 * push - .21 * brace +
    move * (0.09 + run * 0.17 + wade * 0.06) +
    rig.curJumpBlend * 0.14 -
    rig.curSlideBlend * 0.72 -
    sit * 0.06;
  const targetLean = THREE.MathUtils.lerp(baseLean, THREE.MathUtils.clamp(take[11], -.16, .53), influence * .62);
  const targetTwist = gait(-sinP * (.07 + run * .11), motion[0] * .76) * move + rig.curSlideBlend * 0.28;
  const targetRoll =
    -.23 * turn +
    gait(cosP * (.03 + wade * .035), motion[1]) * move;

  rig.curTorsoLean += (targetLean - rig.curTorsoLean) * damp;
  rig.curTorsoTwist += (targetTwist - rig.curTorsoTwist) * expDampFactor(15 + 12 * run, dt);
  rig.curTorsoRoll += (targetRoll - rig.curTorsoRoll) * damp;

  rig.hips.rotation.set(
    rig.curSlideBlend * -0.35,
    -rig.curTorsoTwist * 0.28,
    rig.curTorsoRoll * 0.6
  );
  rig.spine.rotation.set(
    rig.curTorsoLean - rig.curSlideBlend * -0.35,
    rig.curTorsoTwist * 1.28 + .14 * turn,
    rig.curTorsoRoll * 0.4
  );

  // Keep head level and looking ahead (or admiring Lake Victoria while seated!)
  const idleLook =
    Math.sin(elapsedTime * (sit > 0.5 ? 0.72 : 1.1)) *
    (sit > 0.5 ? 0.16 : 0.06) *
    (1 - rig.curMoveBlend);
  rig.head.rotation.set(
    -rig.curTorsoLean * 0.65 + rig.curJumpBlend * -0.08 + sit * 0.05,
    -rig.curTorsoTwist * .55 + idleLook + .16 * steer - .39 * rig.curTorsoRoll,
    -rig.curTorsoRoll * 0.5
  );

  // Overlay the captured upper body even when the motor has come to rest.
  // Keep the head level while the shoulders counter-rotate.
  const twist = (take[0] - rig.curTorsoTwist) * influence * .64;
  const bank = THREE.MathUtils.clamp(take[1], -.23, .23) * influence * .6;
  rig.spine.rotation.y += twist;
  rig.spine.rotation.z += bank;
  rig.head.rotation.y -= twist * .65;
  rig.head.rotation.z -= bank * .6;
  rig.hips.position.y += THREE.MathUtils.clamp(take[2], -.075, .04) * influence * (action ? .35 : .55);

  // 3. Arms: Fold DOWN from 42° A-pose (Z = ∓0.56 rad) FIRST (order 'XZY'), then pump forward/back around X!
  const armAmplitude = 0.42 + run * 0.58 + wade * 0.18;
  const lArmWalkSwing = gait(sinP * armAmplitude, motion[5] - .12) * move;
  const rArmWalkSwing = gait(-sinP * armAmplitude, motion[9] - .12) * move;

  const slideLArmPitch = 0.45 * rig.curSlideBlend;
  const slideRArmPitch = -0.65 * rig.curSlideBlend;
  const sitArmPitch = -0.36 * sit;

  const armFoldDown =
    0.56 - .12 * brace - .08 * Math.abs(turn) -
    rig.curJumpBlend * 0.24 -
    rig.curSlideBlend * 0.2 -
    wade * 0.16 +
    sit * 0.05;
  rig.leftUpperArm.rotation.set(
    lArmWalkSwing + drag + .13 * turn + jumpAngle(-.85, 5, .84) + slideLArmPitch + sitArmPitch,
    0,
    -armFoldDown
  );
  rig.rightUpperArm.rotation.set(
    rArmWalkSwing + drag - .13 * turn + jumpAngle(-.85, 9, .84) + slideRArmPitch + sitArmPitch,
    0,
    armFoldDown
  );

  rig.leftUpperArm.rotation.x = THREE.MathUtils.lerp(rig.leftUpperArm.rotation.x, take[5] - .12, influence * .67);
  rig.rightUpperArm.rotation.x = THREE.MathUtils.lerp(rig.rightUpperArm.rotation.x, take[9] - .12, influence * .67);

  if (action) {
    rig.leftUpperArm.rotation.z = THREE.MathUtils.lerp(rig.leftUpperArm.rotation.z, take[12] - .56, influence * .78);
    rig.rightUpperArm.rotation.z = THREE.MathUtils.lerp(rig.rightUpperArm.rotation.z, .56 - take[13], influence * .78);
  }

  // Elbows: athletic bend while running, relaxed at idle, resting on thighs when seated
  const baseElbow =
    .15 * brace + 0.26 * (1 - move) * (1 - sit) +
    move * (0.48 + run * 0.78) +
    rig.curJumpBlend * 0.75 +
    rig.curSlideBlend * 0.65 +
    sit * 0.78;
  const lElbowExtra = Math.max(0, -lArmWalkSwing) * 0.32;
  const rElbowExtra = Math.max(0, -rArmWalkSwing) * 0.32;

  rig.leftForeArm.quaternion.setFromAxisAngle(
    LEFT_ELBOW_AXIS,
    Math.min(1.55, THREE.MathUtils.lerp(baseElbow + (air[6] - .75) * captured + lElbowExtra + mix * move * (motion[6] * .8 - .48 - run * .78), take[6] * .8, influence * .67))
  );
  rig.rightForeArm.quaternion.setFromAxisAngle(
    RIGHT_ELBOW_AXIS,
    Math.min(1.55, THREE.MathUtils.lerp(baseElbow + (air[10] - .75) * captured + rElbowExtra + mix * move * (motion[10] * .8 - .48 - run * .78), take[10] * .8, influence * .67))
  );

  // 4. Legs & Knees (Walk/Run, Jump, Slide, Wading High-Knees, and Seated 90° Bench Pose)
  // Positive cosine is the left foot's recovery. Fold the knee early
  // and extend before touchdown, leaving the supporting leg long.
  const legAmplitude = .45 + run * .32 + wade * .13;
  const recovery = cosP - .23 * sinP;
  const lift = .54 + run * .81 + wade * .32;
  const lKneeWalk = gait(.09 + Math.max(0, recovery) * lift, motion[4] * .86) * move;
  const rKneeWalk = gait(.09 + Math.max(0, -recovery) * lift, motion[8] * .86) * move;
  const lHipWalk = -.44 * compress + gait(-sinP * legAmplitude - .38 * (.09 + Math.max(0, recovery) * lift), motion[3]) * move;
  const rHipWalk = -.44 * compress + gait(sinP * legAmplitude - .38 * (.09 + Math.max(0, -recovery) * lift), motion[7]) * move;

  const lHipJump = jumpAngle(-.92, 3, .65);
  const rHipJump = jumpAngle(-.38, 7, .65);
  const lKneeJump = jumpAngle(1.18, 4, .72);
  const rKneeJump = jumpAngle(1.28, 8, .72);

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

  rig.leftLeg.rotation.set(.88 * compress + lKneeWalk + lKneeJump + lKneeSlide + lKneeSit, 0, 0);
  rig.rightLeg.rotation.set(.88 * compress + rKneeWalk + rKneeJump + rKneeSlide + rKneeSit, 0, 0);

  // Preserve the planted boot. The recovery leg follows the recorded
  // transition more closely, then the usual terrain IK gets final say.
  const left = influence * (flight ? .88 : .25 + .32 * Math.max(0, cosP));
  const right = influence * (flight ? .88 : .25 + .32 * Math.max(0, -cosP));
  rig.leftUpLeg.rotation.x = THREE.MathUtils.lerp(rig.leftUpLeg.rotation.x, take[3], left);
  rig.rightUpLeg.rotation.x = THREE.MathUtils.lerp(rig.rightUpLeg.rotation.x, take[7], right);
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, take[4] * .86, left);
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, take[8] * .86, right);

  // Roll from a raised toe at heel strike to toe-off, then clear the floor
  // during recovery. Counter-rotate the shin while the sole bears weight.
  const roll = (thigh: THREE.Bone, shin: THREE.Bone, phase: number, swing: number) => {
    const plant = smoothstep(-.48, .42, -swing);
    const level = -(thigh.rotation.x + shin.rotation.x);
    const toe = -.19 * phase + .32 * Math.max(0, swing);
    return groundBlend * THREE.MathUtils.lerp(toe * move, level, plant)
      + .26 * rig.curJumpBlend - .12 * rig.curSlideBlend;
  };
  rig.leftFoot.rotation.x = roll(rig.leftUpLeg, rig.leftLeg, sinP, cosP);
  rig.rightFoot.rotation.x = roll(rig.rightUpLeg, rig.rightLeg, -sinP, -cosP);
  rig.leftFoot.rotation.z = rig.rightFoot.rotation.z = 0;
  if (input.terrain) plantFeet(rig, input.terrain, speed, groundBlend * (1 - compress * .75), brace);
  poseSurface(rig, input);
  animatePerformance(rig, input);
}
