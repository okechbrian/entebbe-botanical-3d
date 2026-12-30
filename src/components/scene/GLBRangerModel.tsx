'use client';

import { compactDisplay } from '@/lib/character/compactDisplay';
import { useSwimmer } from './SwimContext';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  autoRigStaticHumanoidScene,
  poseAutoRiggedHumanoid,
  type AutoRiggedHumanoid,
  type AutoRigPoseInput,
} from '@/lib/character/autoRigHumanoid';
import {
  matchAnimationClips,
  selectLocomotionState,
  type CharacterLocomotionState,
} from '@/lib/character/glbAnimationMatcher';

// Shared in-memory GLTF cache so both local player and multiplayer remote avatars reuse one download
const gltfCache = new Map<string, Promise<GLTF>>();
let bundledModelCheckPromise: Promise<boolean> | null = null;

export const BUNDLED_RANGER_GLB_PATH = '/models/ranger-field.glb';

export interface LiveLocomotionSample extends Pick<AutoRigPoseInput, 'rim' | 'exiting' | 'contact'> {
  terrain?: AutoRigPoseInput['terrain'];
  speed: number;
  isJumping: boolean;
  isSliding: boolean;
  isSeated?: boolean;
  isWading?: boolean;
  stridePhase?: number;
  jumpPhase?: number;
  vault?: boolean;
  stumble?: boolean;
  resetTraversal?: boolean;
  lateralVelocity?: number;
}

/**
 * Checks once via our 200-OK API route whether public/models/ranger-field.glb has been dropped
 * into the project — preventing any browser 404 console noise when using the built-in avatar.
 */
export function checkBundledRangerGLB(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (!bundledModelCheckPromise) {
    bundledModelCheckPromise = fetch('/api/models/ranger')
      .then((res) => (res.ok ? res.json() : { exists: false }))
      .then((data: { exists?: boolean }) => Boolean(data?.exists))
      .catch(() => false);
  }
  return bundledModelCheckPromise;
}

function loadGLTFOnce(url: string): Promise<GLTF> {
  if (url.startsWith('blob:')) {
    for (const key of gltfCache.keys()) {
      if (key.startsWith('blob:') && key !== url) {
        gltfCache.delete(key);
      }
    }
  }

  let cached = gltfCache.get(url);
  if (!cached) {
    cached = new Promise<GLTF>((resolve, reject) => {
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(draco);
      loader.load(
        url,
        (gltf) => {
          draco.dispose();
          resolve(gltf);
        },
        undefined,
        (err) => {
          draco.dispose();
          gltfCache.delete(url);
          reject(err);
        }
      );
    });
    gltfCache.set(url, cached);
  }
  return cached;
}

export interface GLBRangerModelProps {
  modelUrl: string;
  visible: boolean;
  speed?: number;
  isJumping?: boolean;
  isSliding?: boolean;
  locomotionRef?: React.MutableRefObject<LiveLocomotionSample>;
  targetHeightMeters?: number;
  facingYawOffset?: number;
  showFieldPack?: boolean;
  driveRig?: (rig: AutoRiggedHumanoid, delta: number) => void;
  onError?: () => void;
}

/**
 * Production .glb ranger renderer with Draco support, auto-height normalization (1.78m),
 * automatic 13-bone GPU SkinnedMesh rigging for static A-pose exports (like TRELLIS),
 * and native clip crossfading for pre-rigged Mixamo/Tripo exports.
 */
export function GLBRangerModel({
  modelUrl,
  visible,
  speed = 0,
  isJumping = false,
  isSliding = false,
  locomotionRef,
  targetHeightMeters = 1.78,
  facingYawOffset = 0,
  showFieldPack = false,
  driveRig,
  onError,
}: GLBRangerModelProps) {
  const [loadedGltf, setLoadedGltf] = useState<GLTF | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const activeClipRef = useRef<string | null>(null);
  const autoRigRef = useRef<AutoRiggedHumanoid | null>(null);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let cancelled = false;
    setLoadedGltf(null);
    // Select once per mount so rotating a phone never rebuilds a moving rig.
    const mobile = modelUrl === BUNDLED_RANGER_GLB_PATH && compactDisplay();
    const request = mobile
      ? loadGLTFOnce('/models/ranger-field-mobile.glb').catch(() => loadGLTFOnce(modelUrl))
      : loadGLTFOnce(modelUrl);
    request
      .then((gltf) => {
        if (!cancelled) setLoadedGltf(gltf);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedGltf(null);
          onErrorRef.current?.();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelUrl]);

  const water=useSwimmer();
  const prepared = useMemo(() => {
    if (!loadedGltf) return null;
    const cloned = cloneSkinnedScene(loadedGltf.scene);

    // Never tint cached materials shared by previews or other players.
    const cloth:THREE.MeshStandardMaterial[]=[];
    if(modelUrl===BUNDLED_RANGER_GLB_PATH)cloned.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh))return;
      const isolate=(mat:THREE.Material)=>{
        if(!(mat instanceof THREE.MeshStandardMaterial) ||
          !/^(FieldCanvas|Material_0|WaxedOlive|Linen|Leather|Embroidery)/.test(mat.name))return mat;
        const own=mat.clone();
        cloth.push(own);
        return own;
      };
      obj.material=Array.isArray(obj.material)?obj.material.map(isolate):isolate(obj.material);
    });
    // The Blender kit is authored in metres relative to the spine. Exclude
    // it from the body bounds and skinning pass so it stays rigid.
    const kit = modelUrl === BUNDLED_RANGER_GLB_PATH ? cloned.getObjectByName('FieldKit') : null;
    kit?.removeFromParent();

    // Measure bounding box and auto-scale cleanly to targetHeightMeters with feet at y = 0
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scale = size.y > 0.001 ? targetHeightMeters / size.y : 1;
    cloned.scale.setScalar(scale);
    cloned.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    if (facingYawOffset !== 0) {
      cloned.rotation.y += facingYawOffset;
    }
    cloned.updateMatrixWorld(true);

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        if (obj.geometry && !obj.geometry.attributes.normal) {
          obj.geometry.computeVertexNormals();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial) {
            if (!mat.metalnessMap && mat.metalness > 0.45) {
              mat.metalness = 0.04;
            }
            if (!mat.roughnessMap) mat.roughness = Math.min(mat.roughness, .76);
            mat.flatShading = false;
            if (mat.map && !mat.emissiveMap) {
              mat.emissiveMap = mat.map;
              mat.emissive = new THREE.Color('#ffffff');
              mat.emissiveIntensity = mat.normalMap ? .23 : .38;
              mat.map.anisotropy = 4;
            }
            mat.needsUpdate = true;
          }
        }
      }
    });

    // If the GLB has no baked skeletal clips (e.g. TRELLIS A-pose mesh), auto-skin it onto our 13-bone GPU skeleton!
    let autoRig: AutoRiggedHumanoid | null = null;
    if (loadedGltf.animations.length === 0) {
      autoRig = autoRigStaticHumanoidScene(cloned, targetHeightMeters);
      if (autoRig && showFieldPack && kit) {
        kit.scale.setScalar(targetHeightMeters / 1.78);
        autoRig.spine.add(kit);
      }
    }

    const clipNames = loadedGltf.animations.map((c) => c.name);
    if(showFieldPack)cloned.traverse(obj=>{
      if(obj instanceof THREE.Mesh){obj.castShadow=true;obj.receiveShadow=true;}
    });
    const matched = matchAnimationClips(clipNames);
    return { cloth:cloth.map(mat=>({mat,color:mat.color.clone(),rough:mat.roughness,glow:mat.emissiveIntensity})), scene: cloned, animations: loadedGltf.animations, matched, autoRig };
  }, [loadedGltf, modelUrl, targetHeightMeters, facingYawOffset, showFieldPack]);

  useEffect(() => {
    autoRigRef.current = prepared?.autoRig ?? null;
    if (!prepared || prepared.animations.length === 0) return;

    const mixer = new THREE.AnimationMixer(prepared.scene);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of prepared.animations) {
      actions.set(clip.name, mixer.clipAction(clip));
    }
    mixerRef.current = mixer;
    actionsRef.current = actions;
    activeClipRef.current = null;

    const firstClip = prepared.matched.idle;
    if (firstClip && actions.has(firstClip)) {
      const act = actions.get(firstClip)!;
      act.reset().play();
      activeClipRef.current = firstClip;
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(prepared.scene);
      mixerRef.current = null;
      actionsRef.current.clear();
    };
  }, [prepared]);

  useEffect(()=>()=>{prepared?.cloth.forEach(({mat})=>mat.dispose());},[prepared]);
  useFrame(({ clock }, rawDelta) => {
    if (!visible || !prepared) return;
    const dt = Math.min(0.05, rawDelta);

    const wet=water?.wet??0;
    for(const {mat,color,rough,glow} of prepared.cloth){
      mat.color.copy(color).multiplyScalar(1-.42*wet);
      mat.roughness=THREE.MathUtils.lerp(rough,.29,wet);
      mat.emissiveIntensity=glow*(1-.65*wet)+(mat.emissiveMap ? .48*water.depth : 0);
    }
    const live = locomotionRef?.current;
    const curSpeed = live ? live.speed : speed;
    const curJump = live ? live.isJumping : isJumping;
    const curSlide = live ? live.isSliding : isSliding;
    const curSeated = live?.isSeated ?? false;
    const curWading = live?.isWading ?? false;
    const lateralVel = live?.lateralVelocity ?? 0;

    if (autoRigRef.current) {
      if (driveRig) {
        driveRig(autoRigRef.current, dt);
        return;
      }
      const state = useGardenStore.getState();
      if (state.isPaused && (state.mode === 'runner' || state.tourControlMode === 'free_roam')) return;
      poseAutoRiggedHumanoid(autoRigRef.current, {
        expression: state.expression,
        swimTilt:water?.tilt, rim: live?.rim,
        exiting: live?.exiting,
        contact: live?.contact,
        terrain: live?.terrain,
        speed: curSpeed,
        stridePhase: live?.stridePhase,
        jumpPhase: live?.jumpPhase,
        vault: live?.vault,
        stumble: live?.stumble,
        resetTraversal: live?.resetTraversal,
        isJumping: curJump,
        isSliding: curSlide,
        isSeated: curSeated,
        isWading: curWading,
        dt,
        elapsedTime: clock.elapsedTime,
        lateralVelocity: lateralVel,
      });
      return;
    }

    const locState: CharacterLocomotionState = selectLocomotionState({
      speed: curSpeed,
      isJumping: curJump,
      isSliding: curSlide,
    });

    const targetClip = prepared.matched[locState];
    const actions = actionsRef.current;

    if (mixerRef.current && targetClip && actions.has(targetClip)) {
      if (activeClipRef.current !== targetClip) {
        const nextAction = actions.get(targetClip)!;
        const prevAction = activeClipRef.current ? actions.get(activeClipRef.current) : null;
        nextAction.reset();
        nextAction.setEffectiveWeight(1);
        nextAction.play();
        if (prevAction && prevAction !== nextAction) {
          prevAction.crossFadeTo(nextAction, 0.18, true);
        }
        activeClipRef.current = targetClip;
      }
      const act = actions.get(targetClip)!;
      act.timeScale =
        locState === 'run'
          ? Math.max(0.95, Math.min(1.65, curSpeed / 14.5))
          : locState === 'walk'
            ? Math.max(0.75, Math.min(1.4, curSpeed / 4.5))
            : 1.0;
      mixerRef.current.update(dt);
    }
  });

  if (!prepared) return null;

  return (
    <group ref={groupRef} visible={visible}>
      <primitive object={prepared.scene} />
    </group>
  );
}
