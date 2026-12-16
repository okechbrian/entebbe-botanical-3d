'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  distanceToLakeVictoria,
  gardensGIS,
  trailGraph,
} from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import {
  getLaneWorldXZ,
  LANE_WIDTH_METERS,
  samplePolylineAtProgress,
} from '@/lib/gis/splineMath';
import {
  checkObstacleCollision,
  getEdgeFeatures,
} from '@/lib/runner/edgeFeatures';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';

interface ExplorerCharacterProps {
  collectedSeedIds: React.MutableRefObject<Set<string>>;
}

export function ExplorerCharacter({ collectedSeedIds }: ExplorerCharacterProps) {
  const { camera, gl } = useThree();

  const characterRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const torsoRef = useRef<THREE.Group>(null);

  // Smooth physics state refs (avoid React re-renders at 60fps)
  const lanePosRef = useRef(0);
  const jumpHeightRef = useRef(0);
  const jumpVelRef = useRef(0);
  const slideTimerRef = useRef(0);
  const lastJumpNonce = useRef(0);
  const lastSlideNonce = useRef(0);
  const stridePhaseRef = useRef(0);
  const lastStepHalfRef = useRef(0);
  const smoothHeadingRef = useRef(1.2);
  const camPosRef = useRef(new THREE.Vector3(-226, 6, -28));
  const camLookRef = useRef(new THREE.Vector3(-215, 3, -25));
  const hudSyncTimerRef = useRef(0);
  const lookYawOffsetRef = useRef(0);
  const lookPitchOffsetRef = useRef(0);
  const isDraggingLookRef = useRef(false);
  const graceTimerRef = useRef(0);

  // Mouse / touch free-look drag in Tour mode
  useEffect(() => {
    const dom = gl.domElement;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDraggingLookRef.current = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDraggingLookRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      lookYawOffsetRef.current = Math.max(
        -1.5,
        Math.min(1.5, lookYawOffsetRef.current - dx * 0.004)
      );
      lookPitchOffsetRef.current = Math.max(
        -0.45,
        Math.min(0.55, lookPitchOffsetRef.current - dy * 0.003)
      );
    };
    const onUp = () => {
      isDraggingLookRef.current = false;
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [gl.domElement]);

  // Reset collected seeds & grant spawn grace period when starting a fresh run
  const runnerState = useGardenStore((s) => s.runnerState);
  useEffect(() => {
    if (runnerState === 'playing') {
      const dist = useGardenStore.getState().distanceMeters;
      if (dist < 1) {
        collectedSeedIds.current.clear();
        jumpHeightRef.current = 0;
        jumpVelRef.current = 0;
        slideTimerRef.current = 0;
        lanePosRef.current = 0;
        graceTimerRef.current = 1.25;
      }
    }
  }, [runnerState, collectedSeedIds]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(0.05, rawDelta);
    const state = useGardenStore.getState();

    // Gently decay free-look offset when moving in runner mode or released
    if (state.mode === 'runner' || (!isDraggingLookRef.current && state.tourSpeed > 0.5)) {
      lookYawOffsetRef.current *= Math.pow(0.25, delta);
      lookPitchOffsetRef.current *= Math.pow(0.25, delta);
    }

    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    if (!edge) return;

    const pts = trailGraph.getDirectedPoints(edge.id, state.forward);
    const edgeLength = Math.max(4, edge.length);

    // Handle Jump & Slide inputs
    if (state.jumpNonce !== lastJumpNonce.current) {
      lastJumpNonce.current = state.jumpNonce;
      if (jumpHeightRef.current <= 0.02) {
        jumpVelRef.current = 8.8;
        slideTimerRef.current = 0;
        soundscape.playJump();
      }
    }
    if (state.slideNonce !== lastSlideNonce.current) {
      lastSlideNonce.current = state.slideNonce;
      slideTimerRef.current = 0.65;
      if (jumpHeightRef.current > 0.2) {
        jumpVelRef.current = Math.min(jumpVelRef.current, -10);
      }
    }

    if (jumpHeightRef.current > 0 || jumpVelRef.current > 0) {
      jumpHeightRef.current += jumpVelRef.current * delta;
      jumpVelRef.current -= 23.5 * delta;
      if (jumpHeightRef.current <= 0) {
        jumpHeightRef.current = 0;
        jumpVelRef.current = 0;
      }
    }
    if (slideTimerRef.current > 0) {
      slideTimerRef.current = Math.max(0, slideTimerRef.current - delta);
    }

    // Smooth lateral lane interpolation
    const targetLane = state.mode === 'runner' ? state.lane : 0;
    lanePosRef.current += (targetLane - lanePosRef.current) * Math.min(1, delta * 14);

    // Compute active speed
    let speed = 0;
    if (!state.isPaused) {
      if (state.mode === 'runner') {
        speed =
          state.runnerState === 'playing'
            ? Math.min(20, state.runnerSpeed + delta * 0.14)
            : 0;
      } else {
        speed = state.tourSpeed;
      }
    }

    // Advance along directed edge (directedProgress goes 0 -> 1)
    let dirProgress = state.forward ? state.progress : 1 - state.progress;
    const stepMeters = speed * delta;
    dirProgress += stepMeters / edgeLength;

    let activeEdge = edge;
    let activeForward = state.forward;
    let activePts = pts;

    // Handle node arrival / intersection branching
    if (dirProgress >= 1) {
      const overshootMeters = (dirProgress - 1) * edgeLength;
      const arrivalNodeId = activeForward ? activeEdge.to : activeEdge.from;
      const arrivalSample = samplePolylineAtProgress(activePts, 1);
      const turns = trailGraph.getTurnOptions(
        arrivalNodeId,
        activeEdge.id,
        arrivalSample.heading
      );

      let chosen: { edgeId: string; forward: boolean } | null = null;
      let nextPlannedRoute = state.plannedRoute;

      // 1. Follow A* planned route if active
      if (state.plannedRoute.length > 0) {
        const nextStep = state.plannedRoute[0];
        if (nextStep.fromNodeId === arrivalNodeId) {
          chosen = { edgeId: nextStep.edge.id, forward: nextStep.forward };
          nextPlannedRoute = state.plannedRoute.slice(1);
        }
      }

      // 2. Follow user's queued turn (left/straight/right) if available
      if (!chosen && state.queuedTurn && turns.length > 0) {
        const match = turns.find((t) => t.slot === state.queuedTurn);
        if (match) {
          chosen = { edgeId: match.edgeId, forward: match.forward };
        }
      }

      // 3. Otherwise choose straightest non-uturn branch (or uturn at dead-end)
      if (!chosen && turns.length > 0) {
        const nonUturn = turns.filter((t) => t.slot !== 'uturn');
        if (nonUturn.length > 0) {
          nonUturn.sort(
            (a, b) => Math.abs(a.relativeAngleDeg) - Math.abs(b.relativeAngleDeg)
          );
          chosen = { edgeId: nonUturn[0].edgeId, forward: nonUturn[0].forward };
        } else {
          chosen = { edgeId: turns[0].edgeId, forward: turns[0].forward };
        }
      }

      if (chosen) {
        const nextEdge = trailGraph.edgesById.get(chosen.edgeId) ?? activeEdge;
        activeEdge = nextEdge;
        activeForward = chosen.forward;
        activePts = trailGraph.getDirectedPoints(activeEdge.id, activeForward);
        dirProgress = Math.min(0.9, overshootMeters / Math.max(4, activeEdge.length));
        if (state.queuedTurn || state.mode === 'runner') {
          soundscape.playTurn();
        }
        useGardenStore.setState({
          currentEdgeId: activeEdge.id,
          forward: activeForward,
          progress: activeForward ? dirProgress : 1 - dirProgress,
          currentZoneId: activeEdge.zone,
          queuedTurn: null,
          plannedRoute: nextPlannedRoute,
          routeLabel:
            state.plannedRoute.length > 0 && nextPlannedRoute.length === 0
              ? null
              : state.routeLabel,
        });
      } else {
        dirProgress = 1;
      }
    }

    const storedProgress = activeForward ? dirProgress : 1 - dirProgress;
    const sample = samplePolylineAtProgress(activePts, dirProgress);
    const [wx, wz] = getLaneWorldXZ(sample, lanePosRef.current);
    const groundY = sampleElevation(wx, wz, gardensGIS.elevationGrid) + 0.12;
    const wy = groundY + jumpHeightRef.current;

    // Smooth heading wrap
    let dh = sample.heading - smoothHeadingRef.current;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    smoothHeadingRef.current += dh * Math.min(1, delta * 9);

    // Animate 3rd-person Explorer Rig
    if (characterRef.current) {
      characterRef.current.visible = state.pov === 'third';
      characterRef.current.position.set(wx, wy, wz);
      characterRef.current.rotation.set(0, smoothHeadingRef.current, 0);

      if (speed > 0.2 && jumpHeightRef.current <= 0.02) {
        stridePhaseRef.current += delta * speed * 1.45;
        const stepHalf = Math.floor(stridePhaseRef.current / Math.PI);
        if (stepHalf !== lastStepHalfRef.current) {
          lastStepHalfRef.current = stepHalf;
          soundscape.playFootstep(activeEdge.zone);
        }
      }

      const swing = speed > 0.2 ? Math.sin(stridePhaseRef.current) * 0.72 : 0;
      const isSliding = slideTimerRef.current > 0;

      if (torsoRef.current) {
        torsoRef.current.position.y = isSliding ? 0.58 : 1.05;
        torsoRef.current.rotation.x = isSliding
          ? -0.85
          : jumpHeightRef.current > 0.1
            ? 0.22
            : speed > 0.5
              ? 0.14
              : 0;
        torsoRef.current.rotation.z = -(targetLane - lanePosRef.current) * 0.28;
      }
      if (leftLegRef.current && rightLegRef.current) {
        leftLegRef.current.rotation.x = isSliding ? 0.85 : swing;
        rightLegRef.current.rotation.x = isSliding ? 0.55 : -swing;
      }
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -swing * 0.85;
        rightArmRef.current.rotation.x = swing * 0.85;
      }
    }

    // Runner Mode Collision & Seed Pickup Detection
    if (graceTimerRef.current > 0) {
      graceTimerRef.current = Math.max(0, graceTimerRef.current - delta);
    }

    if (state.mode === 'runner' && state.runnerState === 'playing') {
      const { obstacles, seeds } = getEdgeFeatures(activeEdge);
      const isSliding = slideTimerRef.current > 0;

      if (graceTimerRef.current <= 0) {
        for (const obs of obstacles) {
          if (
            checkObstacleCollision({
              obstacle: obs,
              edgeLength: activeEdge.length,
              progress: storedProgress,
              lane: state.lane,
              playerJumpHeight: jumpHeightRef.current,
              isSliding,
            })
          ) {
            soundscape.playCrash();
            const reasonMap = {
              root_log:
                'Tripped over a rainforest buttress root! Jump (W / Space / Swipe Up) next time.',
              low_branch:
                'Clipped a hanging liana branch! Slide (S / Swipe Down) underneath.',
              termite_mound:
                'Collided with a red-earth termite mound! Switch lanes (A / D).',
            };
            state.crashRunner(reasonMap[obs.kind]);
            break;
          }
        }
      }

      for (const seed of seeds) {
        if (collectedSeedIds.current.has(seed.id)) continue;
        const d = Math.hypot(seed.x - wx, seed.z - wz);
        const dy = Math.abs(seed.y - (wy + 0.9));
        if (d < 1.35 && dy < 1.55) {
          collectedSeedIds.current.add(seed.id);
          soundscape.playSeedPickup();
          state.addSeedPickup();
        }
      }

      if (stepMeters > 0) {
        state.addRunnerDistance(stepMeters, speed);
      }
    }

    // Update Camera (3rd-person Temple Run Chase Cam vs 1st-person Sightseeing POV)
    const totalYaw = smoothHeadingRef.current + lookYawOffsetRef.current;
    const fx = Math.sin(totalYaw);
    const fz = Math.cos(totalYaw);

    if (state.pov === 'first') {
      const eyeY = groundY + jumpHeightRef.current + (slideTimerRef.current > 0 ? 0.85 : 1.62);
      const targetCam = new THREE.Vector3(wx, eyeY, wz);
      const targetLook = new THREE.Vector3(
        wx + fx * 14,
        eyeY + lookPitchOffsetRef.current * 8,
        wz + fz * 14
      );
      camPosRef.current.lerp(targetCam, Math.min(1, delta * 14));
      camLookRef.current.lerp(targetLook, Math.min(1, delta * 14));
    } else {
      const chaseBack = state.mode === 'runner' ? 5.1 : 5.8;
      const chaseUp = state.mode === 'runner' ? 2.9 : 3.2;
      const bob = speed > 0.5 && jumpHeightRef.current < 0.05 ? Math.abs(Math.sin(stridePhaseRef.current)) * 0.08 : 0;
      const targetCam = new THREE.Vector3(
        wx - fx * chaseBack,
        groundY + chaseUp + jumpHeightRef.current * 0.45 + bob,
        wz - fz * chaseBack
      );
      const targetLook = new THREE.Vector3(
        wx + fx * 8.5,
        groundY + 1.35 + lookPitchOffsetRef.current * 6,
        wz + fz * 8.5
      );
      camPosRef.current.lerp(targetCam, Math.min(1, delta * 9));
      camLookRef.current.lerp(targetLook, Math.min(1, delta * 11));
    }

    camera.position.copy(camPosRef.current);
    camera.lookAt(camLookRef.current);

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = state.mode === 'runner' ? 62 + Math.max(0, speed - 9.5) * 1.1 : 56;
      camera.fov += (targetFov - camera.fov) * Math.min(1, delta * 6);
      camera.updateProjectionMatrix();
    }

    // Throttle store & spatial audio updates (~12 Hz)
    hudSyncTimerRef.current += delta;
    if (hudSyncTimerRef.current >= 0.08) {
      hudSyncTimerRef.current = 0;
      const arrivalNodeId = activeForward ? activeEdge.to : activeEdge.from;
      const turns = trailGraph.getTurnOptions(
        arrivalNodeId,
        activeEdge.id,
        sample.heading
      );
      state.setTraversalState({
        currentEdgeId: activeEdge.id,
        forward: activeForward,
        progress: storedProgress,
        worldX: wx,
        worldY: wy,
        worldZ: wz,
        heading: smoothHeadingRef.current,
        currentZoneId: activeEdge.zone,
        availableTurns: turns,
      });
      soundscape.updateSpatialContext(
        activeEdge.zone,
        distanceToLakeVictoria(wx, wz)
      );
    } else {
      // Keep store progress tight on frame transitions
      useGardenStore.setState({
        progress: storedProgress,
        worldX: wx,
        worldZ: wz,
        heading: smoothHeadingRef.current,
      });
    }
  });

  return (
    <group ref={characterRef} position={[-220, 2.5, -25]}>
      <group ref={torsoRef} position={[0, 1.05, 0]}>
        {/* Explorer Safari Torso */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <boxGeometry args={[0.46, 0.56, 0.28]} />
          <meshStandardMaterial color="#bfa06a" roughness={0.85} />
        </mesh>
        {/* Field Backpack */}
        <mesh position={[0, 0.27, -0.2]} castShadow>
          <boxGeometry args={[0.36, 0.44, 0.16]} />
          <meshStandardMaterial color="#2f5233" roughness={0.9} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 0.72, 0]} castShadow>
          <sphereGeometry args={[0.19, 12, 12]} />
          <meshStandardMaterial color="#5c3a24" roughness={0.75} />
        </mesh>
        {/* Explorer Brim Hat */}
        <mesh position={[0, 0.87, 0]} castShadow>
          <cylinderGeometry args={[0.34, 0.36, 0.05, 14]} />
          <meshStandardMaterial color="#8f7249" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.94, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.2, 0.14, 12]} />
          <meshStandardMaterial color="#8f7249" roughness={0.9} />
        </mesh>
        {/* Arms */}
        <mesh ref={leftArmRef} position={[-0.31, 0.26, 0]} castShadow>
          <boxGeometry args={[0.14, 0.52, 0.14]} />
          <meshStandardMaterial color="#5c3a24" roughness={0.8} />
        </mesh>
        <mesh ref={rightArmRef} position={[0.31, 0.26, 0]} castShadow>
          <boxGeometry args={[0.14, 0.52, 0.14]} />
          <meshStandardMaterial color="#5c3a24" roughness={0.8} />
        </mesh>
      </group>
      {/* Legs */}
      <mesh ref={leftLegRef} position={[-0.13, 0.48, 0]} castShadow>
        <boxGeometry args={[0.16, 0.66, 0.17]} />
        <meshStandardMaterial color="#3c4f35" roughness={0.88} />
      </mesh>
      <mesh ref={rightLegRef} position={[0.13, 0.48, 0]} castShadow>
        <boxGeometry args={[0.16, 0.66, 0.17]} />
        <meshStandardMaterial color="#3c4f35" roughness={0.88} />
      </mesh>
    </group>
  );
}
