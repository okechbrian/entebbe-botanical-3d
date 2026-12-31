'use client';

import { useSwimmer } from './SwimContext';
import { immerse, swimView } from '@/lib/character/immersion';
import { FootShadow } from './GardenLight';
import { crossingHeight, surgeLift as lakeLift, crossingSpeed, rimDistance } from '@/lib/character/crossing';
import type { Contact } from '@/lib/character/surfaceMotion';
import { crossesBench } from '@/lib/character/capturedTraversal';
import { jumpPhase } from '@/lib/character/fieldMotion';
import { chaseView, climbFactor, followTrail, footing, sampleFooting, trailGrade } from '@/lib/character/trailMotion';
import { driveRanger, launchFraction, strideRate } from '@/lib/character/groundMotion';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  distanceToLakeVictoria,
  gardensGIS,
  gardenZones,
  poiWorldPositions,
  trailGraph,
} from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import {
  expDampFactor,
  getLaneWorldXZ,
  LANE_WIDTH_METERS,
  samplePolylineAtProgress,
} from '@/lib/gis/splineMath';
import {
  checkBoostRampHit,
  checkObstacleCollision,
  checkVineRingHit,
  computeWildlifeLaneOffset,
  getEdgeFeatures,
} from '@/lib/runner/edgeFeatures';
import {
  freeRoamInput,
  liveTraversalSnapshot,
  RUNNER_PHYSICS,
} from '@/lib/runner/inputPhysics';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';
import { computeRangerExpression } from '@/lib/character/rangerExpressions';
import { roamSurface, safeRoamStart, walkGarden } from '@/lib/gis/freeRoam';
import { classifySurfaceAtPoint } from '@/lib/weather/hydrology';
import {
  findNearestInteractable,
  STATIC_WORLD_INTERACTABLES,
} from '@/lib/world/interactables';
import { RangerAvatarMesh } from './RangerAvatarMesh';
import {
  BUNDLED_RANGER_GLB_PATH,
  checkBundledRangerGLB,
  GLBRangerModel,
} from './GLBRangerModel';

function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function findNearestZoneId(x: number, z: number) {
  let best = gardenZones[0].id;
  let bestD = Infinity;
  for (const zone of gardenZones) {
    const d = Math.hypot(x - zone.center[0], z - zone.center[1]);
    if (d < bestD) {
      bestD = d;
      best = zone.id;
    }
  }
  return best;
}

interface ExplorerCharacterProps {
  collectedSeedIds: React.MutableRefObject<Set<string>>;
}

const benches = STATIC_WORLD_INTERACTABLES.filter(item => item.kind === 'bench');

function trailHeight(x: number, z: number) {
  return sampleElevation(x, z, gardensGIS.elevationGrid) + .12;
}

export function ExplorerCharacter({ collectedSeedIds }: ExplorerCharacterProps) {
  const swimmer=useSwimmer();
  const { camera, gl } = useThree();
  const pov = useGardenStore((s) => s.pov);
  const wardrobe = useGardenStore((s) => s.wardrobe);
  const expression = useGardenStore((s) => s.expression);
  const customGlbUrl = useGardenStore((s) => s.customGlbUrl);
  const runnerState = useGardenStore((s) => s.runnerState);
  const shieldActive = useGardenStore((s) => s.shieldRemaining > 0);
  const [hasBundledGlb, setHasBundledGlb] = useState(false);
  const [glbFailed, setGlbFailed] = useState(false);
  const handleGlbError = useCallback(() => setGlbFailed(true), []);

  useEffect(() => {
    void checkBundledRangerGLB().then(setHasBundledGlb);
  }, []);

  useEffect(() => {
    setGlbFailed(false);
  }, [customGlbUrl]);

  const activeGlbUrl =
    !glbFailed ? (customGlbUrl ?? (hasBundledGlb ? BUNDLED_RANGER_GLB_PATH : null)) : null;

  const characterRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const shieldAuraRef = useRef<THREE.Mesh>(null);
  const gliderWingRef = useRef<THREE.Group>(null);

  // Smooth physics state refs (avoid React re-renders at 60fps)
  const resetTraversal = useRef(false);
  const launchTime = useRef(.42);
  const lanePosRef = useRef(0);
  const jumpHeightRef = useRef(0);
  const jumpVelRef = useRef(0);
  const jumpBufferRef = useRef(0);
  const slideTimerRef = useRef(0);
  const canopyGlideTimerRef = useRef(0);
  const groundShadowRef = useRef<THREE.Mesh>(null);
  const lastJumpNonce = useRef(0);
  const lastSlideNonce = useRef(0);
  const stridePhaseRef = useRef(0);
  const lastStepHalfRef = useRef(0);
  const smoothHeadingRef = useRef(1.2);
  const camYawRef = useRef(1.2);
  const camLaneRef = useRef(0);
  const camYRef = useRef(5.5);
  const camLookYRef = useRef(3.8);
  const camPosRef = useRef(new THREE.Vector3(-226, 6, -28));
  const camLookRef = useRef(new THREE.Vector3(-215, 3, -25));
  const hudSyncTimerRef = useRef(0);
  const lookYawOffsetRef = useRef(0);
  const lookPitchOffsetRef = useRef(0);
  const camDistanceOffsetRef = useRef(0);
  const cornerLookLeadRef = useRef(0);
  const smoothPanTargetRef = useRef(0);
  const motion = useRef({ vx: 0, vz: 0, facing: 1.2 });
  const pullback = useRef(0);
  const freePosRef = useRef({ x: -220, z: -25, revision: -1, hydro: null as ReturnType<typeof useGardenStore.getState>["hydrology"] | null });
  const waterWarningTimerRef = useRef(0);
  const isDraggingLookRef = useRef(false);
  const freeLookHoldRef = useRef(0);
  const graceTimerRef = useRef(0);
  const localEdgeIdRef = useRef('');
  const localForwardRef = useRef(true);
  const localProgressRef = useRef(0.08);
  const lastStoreProgressRef = useRef(0.08);
  const gameplayTimeRef = useRef(0);
  const view = useRef(chaseView());
  const glbLocomotionRef = useRef({
    terrain: footing(),
    rim: -Infinity,
    contact: undefined as Contact | undefined,
    speed: 0,
    isJumping: false,
    isSliding: false,
    isSeated: false,
    isWading: false,
    lateralVelocity: 0,
    stridePhase: 0,
    jumpPhase: 0,
    vault: false,
    stumble: false,
    resetTraversal: false,
  });

  // Mouse / touch 360° orbit drag & scroll zoom in Tour mode
  useEffect(() => {
    const dom = gl.domElement;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || useGardenStore.getState().mode !== 'tour') return;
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
      freeLookHoldRef.current = 3.5;
      // Unclamped 360-degree GTA corner/orbit pan!
      lookYawOffsetRef.current = wrapAngleRad(lookYawOffsetRef.current - dx * 0.0046);
      lookPitchOffsetRef.current = Math.max(
        -0.42,
        Math.min(0.62, lookPitchOffsetRef.current - dy * 0.0032)
      );
    };
    const onUp = () => {
      if (isDraggingLookRef.current) {
        isDraggingLookRef.current = false;
        freeLookHoldRef.current = 3.5;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (useGardenStore.getState().mode !== 'tour') return;
      camDistanceOffsetRef.current = Math.max(
        -2.2,
        Math.min(3.8, camDistanceOffsetRef.current + e.deltaY * 0.0024)
      );
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [gl.domElement]);

  // Reset collected seeds & grant spawn grace period when starting a fresh run
  useEffect(() => {
    if (runnerState === 'playing') {
      const dist = useGardenStore.getState().distanceMeters;
      if (dist < 1) {
        collectedSeedIds.current.clear();
        jumpHeightRef.current = 0;
        jumpVelRef.current = 0;
        slideTimerRef.current = 0;
        canopyGlideTimerRef.current = 0;
        lanePosRef.current = 0;
        resetTraversal.current = true;
        launchTime.current = 0;
        stridePhaseRef.current = lastStepHalfRef.current = 0;
        glbLocomotionRef.current.terrain.active = false;
        graceTimerRef.current = 1.25;
      }
    }
  }, [runnerState, collectedSeedIds]);

  // Publish this frame's displacement and camera before the rig and
  // obstacle visibility consume them, including on low-refresh displays.
  useFrame((_, rawDelta) => {
    swimmer.dt=0;
    const delta = Math.min(0.05, rawDelta);
    const state = useGardenStore.getState();
    const isLiveGPS = state.mode === 'tour' && state.gpsMode === 'live';
    if (state.isPaused && (state.mode === 'runner' || (!isLiveGPS && state.tourControlMode === 'free_roam'))) return;
    if (state.mode !== 'runner' || state.runnerState === 'playing') {
      gameplayTimeRef.current += delta;
    }

    const pose = glbLocomotionRef.current;
    pose.vault = pose.stumble = false;
    pose.contact = undefined;
    pose.resetTraversal = resetTraversal.current || isLiveGPS;
    resetTraversal.current = false;

    // Tick active power-up timers
    if (state.mode === 'runner' && state.runnerState === 'playing') {
      state.tickPowerUps(delta);
    }

    // Consume smooth 45-degree corner pan sweeps from Q/E keys or HUD buttons
    if (Math.abs(freeRoamInput.pendingPanRad) > 1e-4) {
      smoothPanTargetRef.current += freeRoamInput.pendingPanRad;
      freeRoamInput.pendingPanRad = 0;
      freeLookHoldRef.current = 4.5;
    }
    if (Math.abs(smoothPanTargetRef.current) > 1e-4) {
      const panStep = smoothPanTargetRef.current * expDampFactor(10.5, delta);
      lookYawOffsetRef.current = wrapAngleRad(lookYawOffsetRef.current + panStep);
      smoothPanTargetRef.current -= panStep;
    }

    const isFreeRoam = state.mode === 'tour' && !isLiveGPS && state.tourControlMode === 'free_roam';

    // Respect free-look hold in Auto-Tour; keep user-chosen 360° orbit angle steady in Free-Roam!
    if (state.mode === 'runner') {
      freeLookHoldRef.current = 0;
      const recenter = expDampFactor(4.5, delta);
      lookYawOffsetRef.current *= 1 - recenter;
      lookPitchOffsetRef.current *= 1 - recenter;
    } else if (!isDraggingLookRef.current && !isFreeRoam) {
      if (freeLookHoldRef.current > 0) {
        freeLookHoldRef.current = Math.max(0, freeLookHoldRef.current - delta);
      } else if (state.tourSpeed > 0.5 && Math.abs(smoothPanTargetRef.current) < 0.01) {
        const recenter = expDampFactor(1.4, delta);
        lookYawOffsetRef.current *= 1 - recenter;
        lookPitchOffsetRef.current *= 1 - recenter;
      }
    }

    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    if (!edge) return;

    const pts = trailGraph.getDirectedPoints(edge.id, state.forward);
    const edgeLength = Math.max(4, edge.length);

    // Handle Jump (with 160ms Temple Run input buffer) & Instant Mid-Air Fast-Fall Slide
    if (state.jumpNonce !== lastJumpNonce.current) {
      lastJumpNonce.current = state.jumpNonce;
      jumpBufferRef.current = RUNNER_PHYSICS.JUMP_BUFFER_SEC;
    }
    if (jumpBufferRef.current > 0) {
      jumpBufferRef.current = Math.max(0, jumpBufferRef.current - delta);
      if (jumpHeightRef.current <= 0.04) {
        jumpVelRef.current = RUNNER_PHYSICS.JUMP_VELOCITY;
        jumpBufferRef.current = 0;
        slideTimerRef.current = 0;
        soundscape.playJump();
      }
    }
    if (state.slideNonce !== lastSlideNonce.current) {
      lastSlideNonce.current = state.slideNonce;
      slideTimerRef.current = RUNNER_PHYSICS.SLIDE_DURATION_SEC;
      canopyGlideTimerRef.current = 0;
      if (jumpHeightRef.current > 0.15) {
        jumpVelRef.current = Math.min(jumpVelRef.current, RUNNER_PHYSICS.FAST_FALL_VELOCITY);
      }
    }

    if (canopyGlideTimerRef.current > 0) {
      canopyGlideTimerRef.current = Math.max(0, canopyGlideTimerRef.current - delta);
    }

    if (jumpHeightRef.current > 0 || jumpVelRef.current > 0) {
      jumpHeightRef.current += jumpVelRef.current * delta;
      // Snappy asymmetric Temple Run gravity, switching to floaty canopy leaf-kite glide after ramp launches!
      const isGliding = canopyGlideTimerRef.current > 0 && jumpVelRef.current <= 0;
      const activeGravity = isGliding
        ? 7.5
        : jumpVelRef.current > 0
          ? RUNNER_PHYSICS.GRAVITY
          : RUNNER_PHYSICS.FALL_GRAVITY;
      jumpVelRef.current -= activeGravity * delta;
      if (isGliding && jumpVelRef.current < -2.25) {
        jumpVelRef.current = -2.25;
      }
      if (jumpHeightRef.current <= 0) {
        jumpHeightRef.current = 0;
        jumpVelRef.current = 0;
        canopyGlideTimerRef.current = 0;
      }
    }
    if (slideTimerRef.current > 0) {
      slideTimerRef.current = Math.max(0, slideTimerRef.current - delta);
    }

    // Ultra-snappy frame-rate independent lateral lane switch
    const targetLane = state.mode === 'runner' ? state.lane : 0;
    const prevLanePos = lanePosRef.current;
    lanePosRef.current +=
      (targetLane - lanePosRef.current) * expDampFactor(RUNNER_PHYSICS.LANE_DAMP_LAMBDA, delta);
    const lateralVelocity = delta > 1e-5 ? (lanePosRef.current - prevLanePos) / delta : 0;

    // Compute active speed & world position (GTA Free-Roam on grass/trails OR Auto-Trail / Runner)
    let speed = 0;
    let baseRunnerSpeed = state.runnerSpeed;
    let activeEdge = edge;
    let activeForward = state.forward;
    let activePts = pts;
    let storedProgress = state.progress;
    let dirProgress = state.forward ? localProgressRef.current : 1 - localProgressRef.current;
    let stepMeters = 0;
    let wx = state.worldX;
    let wz = state.worldZ;
    let targetHeading = smoothHeadingRef.current;
    let activeZoneId = state.currentZoneId;
    let isWading = false;
    let benchSeatLift = 0;
    let sample = samplePolylineAtProgress(activePts, Math.max(0, Math.min(1, dirProgress)));

    if (waterWarningTimerRef.current > 0) {
      waterWarningTimerRef.current = Math.max(0, waterWarningTimerRef.current - delta);
    }

    if (isFreeRoam) {
      const pos = freePosRef.current;
      const motor = motion.current;
      if (pos.revision !== state.roamRevision || pos.hydro !== state.hydrology || state.isSeated) {
        motor.vx = motor.vz = 0;
        motor.facing = smoothHeadingRef.current;
      }
      if (pos.revision !== state.roamRevision) {
        pos.x = state.worldX;
        pos.z = state.worldZ;
        pos.revision = state.roamRevision;
        pos.hydro = null;
        waterWarningTimerRef.current = 0;
      }
      if (pos.hydro !== state.hydrology) {
        Object.assign(pos, safeRoamStart(pos.x, pos.z, state.hydrology));
        pos.hydro = state.hydrology;
      }

      if (state.isSeated && state.seatedBenchId) {
        const bench = STATIC_WORLD_INTERACTABLES.find((i) => i.id === state.seatedBenchId);
        if (bench) {
          const sitDamp = expDampFactor(9, delta);
          freePosRef.current.x += (bench.x - freePosRef.current.x) * sitDamp;
          freePosRef.current.z += (bench.z - freePosRef.current.z) * sitDamp;
          targetHeading = bench.seatHeading ?? smoothHeadingRef.current;
          benchSeatLift = 0.08;
        }
        speed = 0;
      } else {
        const inFwd = Math.max(-1, Math.min(1, freeRoamInput.keyForward + freeRoamInput.joyForward));
        const inRight = Math.max(-1, Math.min(1, freeRoamInput.keyRight + freeRoamInput.joyRight));
        const inputMag = Math.min(1, Math.hypot(inFwd, inRight));

        const yaw = camYawRef.current + lookYawOffsetRef.current;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const cap = crossingSpeed(rimDistance(pos.x,pos.z),freeRoamInput.sprint ? 7.8 : 4.9);
        const scale = inputMag > .04 ? cap / Math.max(1, Math.hypot(inFwd, inRight)) : 0;
        driveRanger(motor, (fx * inFwd - fz * inRight) * scale,
          (fz * inFwd + fx * inRight) * scale, Math.min(.05, delta), freeRoamInput.sprint);
        targetHeading = motor.facing;
        if (motor.vx || motor.vz) {
          const effort = climbFactor(trailGrade(trailHeight, pos.x, pos.z, motor.vx, motor.vz));
          const next = walkGarden(pos.x, pos.z, motor.vx, motor.vz, effort, delta, state.hydrology);
          if (next.speed < .35 && Math.hypot(motor.vx, motor.vz) > 3.5 && !jumpHeightRef.current) {
            pose.stumble = true;
          }
          if (pos.x === next.x) motor.vx = 0;
          if (pos.z === next.z) motor.vz = 0;
          pos.x = next.x;
          pos.z = next.z;
          speed = next.speed;
          isWading = next.wading;
          if (next.water) waterWarningTimerRef.current = 2.4;
        } else {
          const curSurface = classifySurfaceAtPoint(
            freePosRef.current.x,
            freePosRef.current.z,
            state.hydrology
          );
          isWading = curSurface.surface === 'shallow_water';
          speed = 0;
        }
      }

      wx = freePosRef.current.x;
      wz = freePosRef.current.z;
      activeZoneId = findNearestZoneId(wx, wz);
      cornerLookLeadRef.current *= 1 - expDampFactor(6, delta);
    } else {
      freePosRef.current.revision = -1;

      if (!state.isPaused && !isLiveGPS) {
        if (state.mode === 'runner') {
          baseRunnerSpeed =
            state.runnerState === 'playing'
              ? Math.min(
                  RUNNER_PHYSICS.MAX_SPEED,
                  state.runnerSpeed + delta * RUNNER_PHYSICS.ACCEL_PER_SEC
                )
              : 0;
          const launch = launchFraction(launchTime.current, delta);
          launchTime.current += delta;
          speed = launch * baseRunnerSpeed * (state.surgeRemaining > 0 ? 1.34 : 1);
        } else {
          const edgeHydro = state.hydrology.edgeStatus[edge.id];
          const wetFactor =
            edgeHydro === 'unnavigable'
              ? 0.58
              : edgeHydro === 'slippery_caution'
                ? 0.84
                : 1.0;
          isWading = edgeHydro === 'unnavigable';
          speed = state.tourSpeed * wetFactor;
        }
      }

      // Sync local 60fps progress ref when external teleport / route jump / startRunner mutates store
      if (
        isLiveGPS ||
        state.currentEdgeId !== localEdgeIdRef.current ||
        state.forward !== localForwardRef.current ||
        Math.abs(state.progress - lastStoreProgressRef.current) > 0.001
      ) {
        localEdgeIdRef.current = state.currentEdgeId;
        localForwardRef.current = state.forward;
        localProgressRef.current = state.progress;
        lastStoreProgressRef.current = state.progress;
      }

      // Advance along directed edge (directedProgress goes 0 -> 1)
      dirProgress = state.forward ? localProgressRef.current : 1 - localProgressRef.current;
      if (state.mode === 'runner' && speed > 0 && jumpHeightRef.current <= .02) {
        const grade = trailGrade(trailHeight, sample.x, sample.z,
          Math.sin(sample.heading), Math.cos(sample.heading));
        // Keep the base acceleration curve independent of local gradients.
        speed *= climbFactor(grade);
      }
      if (!isLiveGPS) speed = crossingSpeed(rimDistance(sample.x,sample.z),speed);
      stepMeters = speed * delta;
      dirProgress += stepMeters / edgeLength;

      // Handle node arrival / intersection branching
      if (dirProgress >= 1 && !isLiveGPS) {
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

        // 3. Choose straightest non-uturn DRY branch in Tour mode (avoid barricaded flooded paths!)
        if (!chosen && turns.length > 0) {
          const nonUturn = turns.filter((t) => t.slot !== 'uturn');
          const closedSet = new Set(state.hydrology.closedEdgeIds);
          const dryNonUturn =
            state.mode === 'tour'
              ? nonUturn.filter((t) => !closedSet.has(t.edgeId))
              : nonUturn;
          const pool = dryNonUturn.length > 0 ? dryNonUturn : nonUturn;
          if (pool.length > 0) {
            pool.sort(
              (a, b) => Math.abs(a.relativeAngleDeg) - Math.abs(b.relativeAngleDeg)
            );
            chosen = { edgeId: pool[0].edgeId, forward: pool[0].forward };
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

      storedProgress = activeForward ? dirProgress : 1 - dirProgress;
      localEdgeIdRef.current = activeEdge.id;
      localForwardRef.current = activeForward;
      localProgressRef.current = storedProgress;
      sample = samplePolylineAtProgress(activePts, dirProgress);
      [wx, wz] = isLiveGPS
        ? [state.worldX, state.worldZ]
        : getLaneWorldXZ(sample, lanePosRef.current);
      targetHeading = isLiveGPS ? state.heading : sample.heading;
      activeZoneId = activeEdge.zone;

      // Automatic smooth corner-anticipation camera pan (±18°) by sampling 10m ahead around bends
      const lookAheadProg = Math.min(1, dirProgress + Math.min(0.32, 10 / Math.max(4, activeEdge.length)));
      const aheadSample = samplePolylineAtProgress(activePts, lookAheadProg);
      let cornerLeadTarget = Math.max(
        -0.31,
        Math.min(0.31, wrapAngleRad(aheadSample.heading - sample.heading) * 0.65)
      );
      if (state.plannedRoute.length > 0 && dirProgress > 0.72) {
        const nextLeg = state.plannedRoute[0];
        const nextPts = trailGraph.getDirectedPoints(nextLeg.edge.id, nextLeg.forward);
        const nextStart = samplePolylineAtProgress(nextPts, 0.05);
        cornerLeadTarget = Math.max(
          -0.32,
          Math.min(0.32, wrapAngleRad(nextStart.heading - sample.heading) * 0.55)
        );
      }
      cornerLookLeadRef.current +=
        (cornerLeadTarget - cornerLookLeadRef.current) * expDampFactor(4.5, delta);
    }

    const rim = isLiveGPS ? -Infinity : rimDistance(wx,wz);
    pose.rim = rim;
    const wet = rim > -.65;
    if (wet) {
      pose.resetTraversal = true;
      jumpHeightRef.current = jumpVelRef.current = jumpBufferRef.current = slideTimerRef.current = canopyGlideTimerRef.current = 0;
    }
    const groundY = crossingHeight(rim,trailHeight(wx, wz)) + benchSeatLift + lakeLift(rim,state.hydrology.waterLevelY);
    const surgeLift = !wet && state.mode === 'runner' && state.surgeRemaining > 0 ? 1.55 : 0;
    const depth=immerse(swimmer,wx,wz,targetHeading,speed,delta,!isLiveGPS,state.hydrology.waterLevelY);
    const wy = groundY + jumpHeightRef.current + surgeLift-depth;

    // Update 0ms live traversal snapshot for instant keyboard/touch fork-vs-lane disambiguation
    const activeEdgeLen = Math.max(4, activeEdge.length);
    const liveArrivalId = activeForward ? activeEdge.to : activeEdge.from;
    const liveNeighbors = trailGraph.adjacency.get(liveArrivalId) ?? [];
    liveTraversalSnapshot.remainingMeters = isFreeRoam
      ? 999
      : Math.max(0, (1 - dirProgress) * activeEdgeLen);
    liveTraversalSnapshot.hasMultiFork =
      !isFreeRoam && liveNeighbors.length >= 3 && state.plannedRoute.length === 0;
    liveTraversalSnapshot.worldX = wx;
    liveTraversalSnapshot.worldY = groundY;
    liveTraversalSnapshot.worldZ = wz;

    // Frame-rate independent smooth heading wrap
    const dh = wrapAngleRad(targetHeading - smoothHeadingRef.current);
    if (isFreeRoam && !state.isSeated) smoothHeadingRef.current = targetHeading;
    else smoothHeadingRef.current += dh * expDampFactor(state.mode === 'runner' ? 14 : 10.5, delta);
    liveTraversalSnapshot.heading = smoothHeadingRef.current;

    // Animate 3rd-person / Selfie Explorer Rig
    if (characterRef.current) {
      characterRef.current.visible = state.pov !== 'first';
      characterRef.current.position.set(wx, wy, wz);
      characterRef.current.rotation.set(0, smoothHeadingRef.current, 0);

      const isSliding = slideTimerRef.current > 0;
      if (!wet && speed > 0.2 && !isSliding && jumpHeightRef.current <= 0.02) {
        stridePhaseRef.current += delta * speed * strideRate(speed);
        const stepHalf = Math.floor(stridePhaseRef.current / Math.PI);
        if (stepHalf !== lastStepHalfRef.current) {
          lastStepHalfRef.current = stepHalf;
          soundscape.playFootstep(activeEdge.zone);
        }
      }

      const swing = speed > 0.2 ? Math.sin(stridePhaseRef.current) * 0.72 : 0;
      sampleFooting(glbLocomotionRef.current.terrain, trailHeight, wx, wz, smoothHeadingRef.current,
        delta, !wet && !isSliding && !state.isSeated && jumpHeightRef.current < .02 && surgeLift < .02);
      glbLocomotionRef.current.speed = speed;
      glbLocomotionRef.current.jumpPhase = jumpPhase(jumpVelRef.current,
        RUNNER_PHYSICS.JUMP_VELOCITY, RUNNER_PHYSICS.FALL_GRAVITY / RUNNER_PHYSICS.GRAVITY);
      pose.isJumping = jumpHeightRef.current > 0;
      if (pose.isJumping && !isLiveGPS && state.mode === 'tour' && jumpVelRef.current > 0) {
        pose.vault = benches.some(bench => crossesBench(wx, wz, smoothHeadingRef.current, speed, bench));
      }
      if (pose.isJumping && !isLiveGPS && state.mode === 'tour') {
        for (const bench of benches) {
          const dx=bench.x-wx, dz=bench.z-wz;
          if (dx*dx+dz*dz>5) continue;
          const normal=bench.id==='bench-heritage-lawn'?1.25:Math.PI/2;
          const dot=Math.cos(smoothHeadingRef.current-normal);
          if (Math.abs(dot)>.3) pose.contact={
            distance:(dx*Math.sin(normal)+dz*Math.cos(normal)-.25)/dot,
            height:trailHeight(bench.x,bench.z)+.95-wy,
          };
        }
      }
      if (surgeLift > 0) pose.resetTraversal = true;
      glbLocomotionRef.current.isSliding = isSliding;
      glbLocomotionRef.current.isSeated = state.isSeated;
      glbLocomotionRef.current.isWading = isWading || (rim>0 && rim<2.55);
      glbLocomotionRef.current.stridePhase = stridePhaseRef.current;
      glbLocomotionRef.current.lateralVelocity = isFreeRoam
        ? THREE.MathUtils.clamp(dh / Math.max(.001, delta), -6, 6) * Math.min(.6, speed / 7)
        // Lane +1 is right, but the rig's local +X points left.
        : THREE.MathUtils.clamp(dh * 2.4 - lateralVelocity * LANE_WIDTH_METERS, -6, 6);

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
        leftLegRef.current.rotation.x = isSliding ? 0.95 : swing;
        rightLegRef.current.rotation.x = isSliding ? 0.55 : -swing;
      }
      if (leftKneeRef.current && rightKneeRef.current) {
        leftKneeRef.current.rotation.x = isSliding
          ? -0.35
          : Math.max(0, -swing) * 0.85;
        rightKneeRef.current.rotation.x = isSliding
          ? -0.25
          : Math.max(0, swing) * 0.85;
      }
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -swing * 0.85;
        rightArmRef.current.rotation.x = swing * 0.85;
      }
      if (shieldAuraRef.current) {
        shieldAuraRef.current.visible = state.shieldRemaining > 0;
        if (state.shieldRemaining > 0) {
          shieldAuraRef.current.rotation.y += delta * 1.8;
        }
      }
      if (gliderWingRef.current) {
        const showGlider =
          state.pov !== 'first' &&
          state.mode === 'runner' &&
          canopyGlideTimerRef.current > 0 &&
          jumpHeightRef.current > 0.32;
        gliderWingRef.current.visible = showGlider;
        if (showGlider) {
          const bank = THREE.MathUtils.clamp(-(targetLane - lanePosRef.current) * 0.45, -0.45, 0.45);
          const pitch = THREE.MathUtils.clamp(-jumpVelRef.current * 0.022, -0.24, 0.24);
          gliderWingRef.current.rotation.set(
            pitch,
            0,
            bank + Math.sin(gameplayTimeRef.current * 8.5) * 0.045
          );
        }
      }
      if (groundShadowRef.current) {
        groundShadowRef.current.visible = !wet && state.pov !== 'first';
        groundShadowRef.current.position.set(wx, groundY + 0.03, wz);
        const s = Math.max(0.45, 1 - (jumpHeightRef.current + surgeLift) * 0.22);
        groundShadowRef.current.scale.set(s, s, 1);
      }
    }

    // Runner Mode Collision & Seed Pickup Detection
    if (graceTimerRef.current > 0) {
      graceTimerRef.current = Math.max(0, graceTimerRef.current - delta);
    }

    if (state.mode === 'runner' && state.runnerState === 'playing') {
      const { obstacles, seeds, powerUps, specimens = [], wildlife, boostRamps = [] } = getEdgeFeatures(activeEdge);
      const isSliding = slideTimerRef.current > 0;
      const hasSurge = state.surgeRemaining > 0;

      // Mossy Fallen-Log Boost Ramp Launch & Woven-Vine Canopy Glide Portal Rings
      for (const ramp of boostRamps) {
        const launchKey = `${ramp.id}-launch`;
        if (
          !collectedSeedIds.current.has(launchKey) &&
          checkBoostRampHit({
            ramp,
            edgeLength: activeEdge.length,
            progress: storedProgress,
            lanePos: lanePosRef.current,
            playerJumpHeight: jumpHeightRef.current,
          })
        ) {
          collectedSeedIds.current.add(launchKey);
          jumpVelRef.current = 16.6;
          slideTimerRef.current = 0;
          canopyGlideTimerRef.current = 1.95;
          graceTimerRef.current = Math.max(graceTimerRef.current, 0.55);
          soundscape.playPowerUp();
          state.recordStunt(75, '🚀 LOG RAMP LAUNCH!');
        }

        const ringKey = `${ramp.id}-ring`;
        if (
          !collectedSeedIds.current.has(ringKey) &&
          checkVineRingHit({
            ramp,
            worldX: wx,
            worldY: wy,
            worldZ: wz,
          })
        ) {
          collectedSeedIds.current.add(ringKey);
          canopyGlideTimerRef.current = Math.max(canopyGlideTimerRef.current, 0.65);
          soundscape.playPowerUp();
          state.recordStunt(150, '🌿 CANOPY VINE RING!');
        }
      }

      for (const obs of obstacles) {
        const signedDistance = (obs.progress - storedProgress) * activeEdge.length * (activeForward ? 1 : -1);
        const distAlong = Math.abs(signedDistance);
        if (pose.isJumping && obs.kind === 'root_log' && obs.lanes.includes(state.lane)) {
          if (signedDistance >= 0 && signedDistance < speed * .53) pose.vault = true;
          if (distAlong < 2) pose.contact = {distance:signedDistance,height:obs.y+.7-wy};
        }

        if (
          graceTimerRef.current <= 0 &&
          checkObstacleCollision({
            obstacle: obs,
            edgeLength: activeEdge.length,
            progress: storedProgress,
            lane: state.lane,
            playerJumpHeight: jumpHeightRef.current,
            isSliding,
            hasLianaSurge: hasSurge,
          })
        ) {
          if (state.shieldRemaining > 0) {
            state.consumeShieldHit();
            graceTimerRef.current = 0.9;
            soundscape.playPowerUp();
          } else if (obs.kind === 'root_log' && jumpHeightRef.current >= 0.36) {
            // Clipped the top of a buttress root mid-jump -> Temple Run Stumble & Monkey Chase!
            graceTimerRef.current = 0.85;
            soundscape.playCrash();
            pose.stumble = true;
            state.triggerStumble('Clipped a buttress root — Vervet troop closing in!');
          } else {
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
          }
          break;
        }

        // Reward skillful clears (Perfect Vault, Limbo Slide, and Razor Close-Call Lane Dodges!)
        const stuntKey = `${obs.id}-stunt`;
        if (distAlong < 0.88 && !hasSurge && !collectedSeedIds.current.has(stuntKey)) {
          if (obs.kind === 'root_log' && jumpHeightRef.current >= 0.65) {
            collectedSeedIds.current.add(stuntKey);
            state.recordStunt(50, '🔥 PERFECT VAULT!');
          } else if (obs.kind === 'low_branch' && isSliding) {
            collectedSeedIds.current.add(stuntKey);
            state.recordStunt(50, '🌿 LIMBO SLIDE!');
          } else if (
            obs.kind === 'termite_mound' &&
            !obs.lanes.includes(state.lane) &&
            Math.abs(lateralVelocity) > 1.6
          ) {
            collectedSeedIds.current.add(stuntKey);
            state.recordStunt(75, '⚡ CLOSE CALL!');
          }
        }
      }

      // Dynamic Vervet Monkey Crossing Encounters (1st hit = Stumble + Chaser Troop; 2nd while chased = Caught!)
      const elapsed = gameplayTimeRef.current;
      for (const w of wildlife) {
        const distAlong = Math.abs(storedProgress - w.progress) * activeEdge.length;
        if (distAlong < 1.1) {
          const monkeyLane = computeWildlifeLaneOffset(w, elapsed);
          const sameLane = Math.abs(monkeyLane - lanePosRef.current) < 0.52;
          if (sameLane && jumpHeightRef.current < 0.7 && !hasSurge && graceTimerRef.current <= 0) {
            if (state.shieldRemaining > 0) {
              state.consumeShieldHit();
              graceTimerRef.current = 0.9;
              soundscape.playPowerUp();
            } else {
              graceTimerRef.current = 0.9;
              soundscape.playCrash();
              pose.stumble = true;
              state.triggerStumble('Startled a Vervet Monkey — Troop chasing you!');
            }
          } else if (!collectedSeedIds.current.has(w.id)) {
            collectedSeedIds.current.add(w.id);
            soundscape.playSeedPickup();
            state.addBonus(50, '+50 Wildlife Dodge!', true);
            state.reportMissionProgress('monkeys', 1);
          }
        }
      }

      // Rare Botanical Specimen Relic Pickups (+200 pts & Field Mission Discovery!)
      for (const sp of specimens) {
        if (collectedSeedIds.current.has(sp.id)) continue;
        const d = Math.hypot(sp.x - wx, sp.z - wz);
        if (d < 1.65) {
          collectedSeedIds.current.add(sp.id);
          soundscape.playPowerUp();
          state.collectRareSpecimen(sp.specimenId, sp.specimenName);
        }
      }

      // Power-Up Totem Pickups
      for (const pu of powerUps) {
        if (collectedSeedIds.current.has(pu.id)) continue;
        const d = Math.hypot(pu.x - wx, pu.z - wz);
        if (d < 1.55) {
          collectedSeedIds.current.add(pu.id);
          soundscape.playPowerUp();
          state.activatePowerUp(pu.kind);
        }
      }

      // Seed Pickups (Pollen Magnet pulls across all 3 lanes!)
      const pickupRadius = state.magnetRemaining > 0 ? 4.8 : 1.35;
      for (const seed of seeds) {
        if (collectedSeedIds.current.has(seed.id)) continue;
        const d = Math.hypot(seed.x - wx, seed.z - wz);
        const dy = Math.abs(seed.y + lakeLift(rimDistance(seed.x,seed.z),state.hydrology.waterLevelY) - (wy + 0.9));
        if (d < pickupRadius && (state.magnetRemaining > 0 || dy < 1.55)) {
          collectedSeedIds.current.add(seed.id);
          soundscape.playSeedPickup();
          state.addSeedPickup();
        }
      }

      if (stepMeters > 0) {
        const stumbleDrag = state.cameraShake > 0.25 ? 0.82 : 1;
        state.addRunnerDistance(stepMeters * stumbleDrag, baseRunnerSpeed);
      }
    }

    // Polar-Orbit Chase & GTA Free-Roam Camera:
    // In Auto-Tour & Runner: follows heading smoothly with ±18° corner-anticipation look-ahead.
    // In Free-Roam: stays at user's chosen 360° orbit angle (GTA-style) so mouse drag / Q-E corner pans never snap back!
    if (!isFreeRoam) {
      const dCamYaw = wrapAngleRad(targetHeading - camYawRef.current);
      camYawRef.current += dCamYaw * expDampFactor(state.mode === 'runner' ? 11.5 : 7.5, delta);
    }

    const totalYaw =
      (state.pov === 'first' ? smoothHeadingRef.current : camYawRef.current) +
      lookYawOffsetRef.current +
      (state.pov === 'third' && !isFreeRoam ? cornerLookLeadRef.current : 0);
    const fx = Math.sin(totalYaw);
    const fz = Math.cos(totalYaw);

    if (state.pov === 'first') {
      const camPosAlpha = expDampFactor(14, delta);
      const eyeY = groundY + jumpHeightRef.current + (slideTimerRef.current > 0 ? 0.85 : 1.62);
      const targetCam = new THREE.Vector3(wx, eyeY, wz);
      const targetLook = new THREE.Vector3(
        wx + fx * 14,
        eyeY + lookPitchOffsetRef.current * 8,
        wz + fz * 14
      );
      camPosRef.current.lerp(targetCam, camPosAlpha);
      camLookRef.current.lerp(targetLook, camPosAlpha);
    } else if (state.pov === 'selfie') {
      // Cinematic 3/4 Front Selfie / Character Inspection Camera
      const orbitYaw = smoothHeadingRef.current + 0.34 + lookYawOffsetRef.current;
      const sx = Math.sin(orbitYaw);
      const sz = Math.cos(orbitYaw);
      const targetCam = new THREE.Vector3(
        wx + sx * 2.45,
        wy + 1.5 + lookPitchOffsetRef.current * 1.1,
        wz + sz * 2.45
      );
      const targetLook = new THREE.Vector3(wx, wy + 1.24, wz);
      camPosRef.current.lerp(targetCam, expDampFactor(12, delta));
      camLookRef.current.lerp(targetLook, expDampFactor(14, delta));
    } else {
      const isRunner = state.mode === 'runner';
      pullback.current = THREE.MathUtils.damp(pullback.current, isFreeRoam ? Math.min(1, speed / 7.8) : 0, 5, delta);
      const chaseBack = isRunner ? 4.65 : Math.max(3.2, (isFreeRoam ? 4.05 + pullback.current * 1.1 : 5.6) + camDistanceOffsetRef.current);
      const chaseUp = isRunner ? 2.58 : Math.max(2.1, (isFreeRoam ? 2.45 + pullback.current * .24 : 3.1) + camDistanceOffsetRef.current * 0.25);
      const slideDip = slideTimerRef.current > 0 ? -0.34 : 0;

      // Softly track 65% of lateral lane shift so lane dodges visibly snap across screen!
      camLaneRef.current +=
        (lanePosRef.current * 0.65 - camLaneRef.current) * expDampFactor(14, delta);
      const [anchorX, anchorZ] =
        isLiveGPS || isFreeRoam
          ? [wx, wz]
          : getLaneWorldXZ(sample, camLaneRef.current);

      const framing = followTrail(view.current, trailHeight, wx, groundY, wz, fx, fz, delta);
      const targetCamY =
        framing.height + chaseUp + jumpHeightRef.current * 0.2 + surgeLift * 0.55 + slideDip;
      const targetLookY =
        framing.height + framing.lead * .85 +
        (isRunner ? 1.44 : 1.36) +
        jumpHeightRef.current * 0.48 +
        surgeLift * 0.75 +
        slideDip * 0.45 +
        lookPitchOffsetRef.current * 6;

      camYRef.current += (targetCamY - camYRef.current) * expDampFactor(12, delta);
      camLookYRef.current += (targetLookY - camLookYRef.current) * expDampFactor(14, delta);

      // Polar position directly behind anchor along smoothly damped camYaw — constant distance around corners!
      camPosRef.current.set(
        anchorX - fx * chaseBack,
        Math.max(camYRef.current, (rim>0?groundY:trailHeight(anchorX - fx * chaseBack, anchorZ - fz * chaseBack)) + .38),
        anchorZ - fz * chaseBack
      );
      camLookRef.current.set(
        anchorX + fx * (isRunner ? 6.8 : 8.2),
        camLookYRef.current,
        anchorZ + fz * (isRunner ? 6.8 : 8.2)
      );
    }

    camera.position.copy(camPosRef.current);
    if (state.mode === 'runner' && state.cameraShake > 0.01) {
      const shakeMag = state.cameraShake * 0.24;
      const st = gameplayTimeRef.current * 44;
      camera.position.x += Math.sin(st) * shakeMag;
      camera.position.y += Math.cos(st * 1.3) * shakeMag * 0.7;
    }
    camera.lookAt(camLookRef.current);
    swimView(swimmer,camera,state.pov==='first');

    if (camera instanceof THREE.PerspectiveCamera) {
      const surgeFov = state.mode === 'runner' && state.surgeRemaining > 0 ? 5.5 : 0;
      const glideFov = state.mode === 'runner' && canopyGlideTimerRef.current > 0 ? 4.2 : 0;
      const slideFov = state.mode === 'runner' && slideTimerRef.current > 0 ? 2.5 : 0;
      const targetFov =
        state.mode === 'runner'
          ? Math.min(78, 63 + Math.max(0, speed - 13.5) * 0.85 + surgeFov + glideFov + slideFov)
          : 56 + (isFreeRoam && state.pov === 'third' ? pullback.current * 4 : 0);
      camera.fov += (targetFov - camera.fov) * expDampFactor(7.5, delta);
      camera.updateProjectionMatrix();
    }

    // Throttle React HUD & spatial audio updates (~5 Hz) while 3D refs stay native 60fps
    hudSyncTimerRef.current += delta;
    if (hudSyncTimerRef.current >= 0.2) {
      hudSyncTimerRef.current = 0;
      lastStoreProgressRef.current = storedProgress;
      const colobus = poiWorldPositions['poi-colobus-troop'] ?? [55, -110];
      const kingfisher = poiWorldPositions['poi-pied-kingfisher'] ?? [265, 100];
      const nearWildlife =
        Math.hypot(wx - colobus[0], wz - colobus[1]) < 32 ||
        Math.hypot(wx - kingfisher[0], wz - kingfisher[1]) < 32;
      const nextExpr = computeRangerExpression({
        mode: state.mode,
        runnerState: state.runnerState,
        jumpHeight: jumpHeightRef.current,
        surgeRemaining: state.surgeRemaining,
        selectedPoiId: state.selectedPoiId,
        nearWildlife,
      });
      if (nextExpr !== state.expression) {
        state.setExpression(nextExpr);
      }

      const arrivalNodeId = activeForward ? activeEdge.to : activeEdge.from;
      const turns = isFreeRoam
        ? []
        : trailGraph.getTurnOptions(arrivalNodeId, activeEdge.id, sample.heading);
      if (!isLiveGPS) {
        state.setTraversalState({
          currentEdgeId: activeEdge.id,
          forward: activeForward,
          progress: storedProgress,
          worldX: wx,
          worldY: wy,
          worldZ: wz,
          heading: smoothHeadingRef.current,
          currentZoneId: activeZoneId,
          availableTurns: turns,
        });
      }
      if (state.mode === 'tour') {
        const nearestItem = findNearestInteractable(wx, wz, state.hydrology);
        state.setNearbyInteractable(nearestItem);
        const surf = (isFreeRoam ? roamSurface : classifySurfaceAtPoint)(wx, wz, state.hydrology);
        const warn =
          waterWarningTimerRef.current > 0
            ? 'Deep Lake Victoria water ahead — stay on shore or use the timber pier'
            : surf.surface === 'shallow_water'
              ? `Ankle-deep shoreline surge (${Math.round(surf.waterDepth * 100)} cm) — wading slowly`
              : null;
        state.setSurfaceTelemetry(surf.surface, warn);
      } else if (state.nearbyInteractable) {
        state.setNearbyInteractable(null);
      }
      if (state.mode === 'runner' && state.runnerState === 'playing') {
        state.reportMissionProgress('distance', Math.floor(state.distanceMeters), true);
      }
      soundscape.updateSpatialContext(
        activeZoneId,
        distanceToLakeVictoria(wx, wz)
      );
    }
  }, -0.5);

  return (
    <>
      {/* Zero-cost grounded shadow disc beneath explorer */}
      <mesh
        ref={groundShadowRef}
        position={[-220, 2.53, -25]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={pov !== 'first'}
      >
        <circleGeometry args={[0.78, 16]} />
        <FootShadow />
      </mesh>
      <group ref={characterRef} position={[-220, 2.5, -25]}>
        {activeGlbUrl ? (
          <>
            <GLBRangerModel
              modelUrl={activeGlbUrl}
              visible={pov !== 'first'}
              locomotionRef={glbLocomotionRef}
              showFieldPack={activeGlbUrl === BUNDLED_RANGER_GLB_PATH}
              onError={handleGlbError}
            />
            {shieldActive && pov !== 'first' && (
              <mesh ref={shieldAuraRef} position={[0, 1.05, 0]}>
                <sphereGeometry args={[0.88, 16, 12]} />
                <meshStandardMaterial
                  color="#34d399"
                  emissive="#10b981"
                  emissiveIntensity={0.6}
                  transparent
                  opacity={0.24}
                  wireframe
                />
              </mesh>
            )}
          </>
        ) : (
          <RangerAvatarMesh
            visible={pov !== 'first'}
            wardrobe={wardrobe}
            expression={expression}
            shieldActive={shieldActive}
            torsoRef={torsoRef}
            leftLegRef={leftLegRef}
            rightLegRef={rightLegRef}
            leftKneeRef={leftKneeRef}
            rightKneeRef={rightKneeRef}
            leftArmRef={leftArmRef}
            rightArmRef={rightArmRef}
            shieldAuraRef={shieldAuraRef}
          />
        )}

        {/* Canopy Leaf-Kite Glider Wing + Twin Vine Tow-Lines (activates on Mossy Log Ramp launches!) */}
        <group ref={gliderWingRef} position={[0, 2.38, 0.06]} visible={false}>
          {/* Swept Equatorial Marigold-Orange Delta Canopy Wing (left & right swept sails) */}
          <mesh position={[-0.78, 0.08, -0.18]} rotation={[0.08, 0.34, -0.16]} castShadow>
            <boxGeometry args={[1.65, 0.045, 0.92]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#c2410c"
              emissiveIntensity={0.45}
              roughness={0.38}
            />
          </mesh>
          <mesh position={[0.78, 0.08, -0.18]} rotation={[0.08, -0.34, 0.16]} castShadow>
            <boxGeometry args={[1.65, 0.045, 0.92]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#c2410c"
              emissiveIntensity={0.45}
              roughness={0.38}
            />
          </mesh>
          {/* Golden-Yellow Sunlit Leading Center Nose & Tail Spine */}
          <mesh position={[0, 0.16, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.42, 0.92, 4]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#d97706"
              emissiveIntensity={0.4}
              roughness={0.34}
            />
          </mesh>
          {/* Botanical Leaf-Green Accent Wingtip Ribs */}
          {[-1.42, 1.42].map((wxOff, wi) => (
            <mesh
              key={wi}
              position={[wxOff, -0.02, -0.42]}
              rotation={[0.08, wi === 0 ? 0.34 : -0.34, wi === 0 ? -0.18 : 0.18]}
            >
              <boxGeometry args={[0.42, 0.052, 0.72]} />
              <meshStandardMaterial
                color="#22c55e"
                emissive="#15803d"
                emissiveIntensity={0.35}
                roughness={0.45}
              />
            </mesh>
          ))}
          {/* Bamboo Cross-Spreader Bar */}
          <mesh position={[0, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.028, 0.028, 2.35, 6]} />
            <meshStandardMaterial color="#d4a359" roughness={0.68} />
          </mesh>
          {/* Twin Taut Woven-Vine Tow Lines down to Ranger Harness */}
          <mesh position={[-0.42, -0.46, 0.04]} rotation={[0, 0, -0.34]}>
            <cylinderGeometry args={[0.014, 0.014, 1.02, 5]} />
            <meshStandardMaterial color="#ecfccb" roughness={0.8} />
          </mesh>
          <mesh position={[0.42, -0.46, 0.04]} rotation={[0, 0, 0.34]}>
            <cylinderGeometry args={[0.014, 0.014, 1.02, 5]} />
            <meshStandardMaterial color="#ecfccb" roughness={0.8} />
          </mesh>
        </group>
      </group>
    </>
  );
}
