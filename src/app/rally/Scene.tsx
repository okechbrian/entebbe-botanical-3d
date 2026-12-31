import { roadGrade, roadHeight } from './city';
import { chaseResponse, clearChase } from './chase';
import { districtLight } from './kitooroLight';
import { flock } from './wildlife';
import { resolutionControl, type GraphicsProfile } from './quality';
import { vehicleReflections } from './reflections';
import { orientWheel, updateVehicle } from './cars';
import { useEffect, useMemo, useRef } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as T from 'three';
import { diffuseSky, photographicIBL, softDisc } from './light';
import { atmosphere } from './atmosphere';
import { windshield } from './windshield';
import { trails } from './trails';
import { broken } from './damage';
import { beamLevel } from './weather';
import { cockpit } from './cockpit';
import type { engineAudio } from './engine';
import {districtMaps} from './streetMaterials';
import { town } from './town';
import { createEntebbeTraffic } from './traffic';
import { activeDispatchTarget, stepDispatch, type DispatchState } from './missions';
import { boardVisibility, garden, gardenFrame } from './garden';
import { cabins } from './fleetCabin';
import { model, carAssets } from './cars';
import { servicePavilion } from './paddock';
import type { CarCustomization } from './customization';
import { chassis, poloId, Race, step, tick, Input } from './race';

export type Session = {
  r: Race;
  garage: boolean;
  ghost: number[][];
  view: number;
  keys: Set<string>;
  custom?: CarCustomization;
  sound?: ReturnType<typeof engineAudio>;
  dispatch?: DispatchState;
};
export function read(keys: Set<string>): Input {
  const has = (a: string, b: string) => keys.has(a) || keys.has(b);
  return {
    gas: has('KeyW', 'ArrowUp'),
    brake: has('KeyS', 'ArrowDown'),
    steer: Number(has('KeyD', 'ArrowRight')) - Number(has('KeyA', 'ArrowLeft')),
    slide: keys.has('Space'),
    horn: keys.has('KeyH'),
    clutch: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}
export default function Scene({
  session,
  refresh,
  profile,
  setResolution,
  onFrame,
}: {
  session: Session;
  refresh: () => void;
  profile: GraphicsProfile;
  onFrame: () => void;
  setResolution: (dpr: number) => void;
}) {
  const announced = useRef<(() => void) | undefined>(undefined);
  const renderer = useThree((s) => s.gl);
  const adapt = useMemo(() => resolutionControl(profile), [profile]);
  const { r } = session,
    { track, player } = r;
  const assets = useLoader(
    GLTFLoader,
    (session.garage ? [player] : r.drivers).map((v) => carAssets[v.id] + (v.id===poloId ? '?v=bts2' : '?v=skin14')),
  );
  const [pilotModel, fronts, trHiace, trPrado, trPremio, trForester, trHarrier] = useLoader(GLTFLoader, [
    '/rally/driver.glb',
    ...(track.city
      ? [
          '/rally/entebbe-fronts.glb?v=kitooro3',
          carAssets[4] + '?v=skin14',
          carAssets[5] + '?v=skin14',
          carAssets[1] + '?v=skin14',
          carAssets[2] + '?v=skin14',
          carAssets[3] + '?v=skin14',
        ]
      : []),
  ]);
  const loadedTextures = useLoader(T.TextureLoader, [
    '/rally/laterite.webp?v=hp4',
    '/rally/verge.webp?v=hp4',
    '/rally/bark.webp?v=hp4',
    '/rally/fig.webp',
    '/rally/gravel.webp?v=hp4',
    '/rally/sky/noon.webp',
    '/rally/sky/evening.webp',
    '/textures/entebbe-satellite.jpg',
    ...(track.city ? districtMaps : []),
  ]);
  const surfaces = useMemo(() => [...loadedTextures.slice(0, 5), ...loadedTextures.slice(8)], [loadedTextures]);
  const noonSky = loadedTextures[5];
  const eveningSky = loadedTextures[6];
  const satelliteTex = loadedTextures[7];
  const world = useMemo(
    () =>
      track.city ? town(track, surfaces, fronts.scene) : garden(track, surfaces, profile.blades, satelliteTex),
    [track, surfaces, profile, satelliteTex, fronts],
  );
  const animateGarden = useMemo(() => gardenFrame(world), [world]);
  const showBoards = useMemo(() => boardVisibility(world), [world]);
  const light = useMemo(diffuseSky, []);
  const ibl = useMemo(
    () => photographicIBL(renderer, noonSky, eveningSky),
    [renderer, noonSky, eveningSky],
  );
  useEffect(
    () => () => {
      light.env.dispose();
      ibl.dispose();
    },
    [light, ibl],
  );
  const scene = useMemo(() => {
    const root = new T.Group();
    const flight = flock(track);
    root.add(flight.birds);
    const interior = cockpit(player.id, pilotModel.scene, profile.mirrorScale, assets[0].scene);
    root.add(interior.root);
    const glowMaterials: T.MeshBasicMaterial[] = [];
    const list = assets.map((asset, i) =>
      model(r.drivers[i].id, false, asset.scene, i === 0 ? session.custom : undefined),
    );
    if (!session.garage && session.ghost.length)
      list.push(model(player.id, true, assets[0].scene, session.custom));
    const pavilion = servicePavilion();
    pavilion.group.visible = session.garage;
    root.add(pavilion.group);
    const soft = softDisc();
    list.forEach((m, i) => {
      root.add(m.group);
      if (i === r.drivers.length) return;
      const cSpec = chassis(r.drivers[i].id);
      const shadow = new T.Mesh(
        new T.PlaneGeometry(cSpec.width * 2.95, (cSpec.front + cSpec.rear + 2.05) * 1.12),
        new T.MeshBasicMaterial({
          map: soft,
          color: '#0d0910',
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
        }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.019;
      m.group.add(shadow);
      {
        // Keep the contact patch on the road as each wheel spins.
        const patch = new T.PlaneGeometry(0.48, 0.77);
        for (const w of m.wheels) {
          const contact = new T.Mesh(patch, shadow.material);
          contact.rotation.x = -Math.PI / 2;
          contact.position.set(w.position.x, 0.023, w.position.z);
          m.group.add(contact);
        }
      }
      for (const side of [-1, 1]) {
        const glow = new T.Mesh(
          new T.PlaneGeometry(1.45, 0.77),
          new T.MeshBasicMaterial({
            map: soft,
            color: '#ffcc87',
            opacity: 0.24,
            blending: T.AdditiveBlending,
            transparent: true,
            depthWrite: false,
          }),
        );
        glow.rotation.y = Math.PI;
        const [bx, by, bz] = chassis(r.drivers[i].id).beam;
        glow.position.set(bx * side, by, bz);
        glowMaterials.push(glow.material);
        m.body.add(glow);
      }
    });
    const air = atmosphere(profile.rain, { noon: noonSky, evening: eveningSky }),
      screen = windshield();
    interior.root.add(screen.glass);
    root.add(air.ambient, air.sky, air.streaks);
    air.beams.forEach((beam, i) => {
      const [bx, by, bz] = chassis(player.id).beam;
      beam.position.set(i ? bx : -bx, by - 0.02, bz - 0.04);
      list[0].group.add(beam, beam.target);
    });
    const sun = new T.DirectionalLight('#ffbc78', 3.3);
    sun.castShadow = true;
    const shadowSize = profile.shadows;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.radius = 2;
    sun.shadow.bias = -0.00025;
    Object.assign(sun.shadow.camera, {
      left: -38,
      right: 38,
      top: 38,
      bottom: -38,
      near: 2,
      far: 140,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.024;
    root.add(sun, sun.target);
    const dust = new T.InstancedMesh(
      new T.PlaneGeometry(2.6, 2.6),
      new T.MeshBasicMaterial({
        map: soft,
        color: '#f5b188',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
      72,
    );
    dust.frustumCulled = false;
    root.add(dust);
    const particles = Array.from({ length: profile.compact ? 40 : 72 }, () => ({
      p: new T.Vector3(),
      life: 0,
      size: 1,
    }));
    const road = world.getObjectByName('rally-dirt') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const traffic =
      track.city && trHiace && trPrado && trPremio && trForester && trHarrier
        ? createEntebbeTraffic({
            hiace: trHiace.scene,
            prado: trPrado.scene,
            premio: trPremio.scene,
            forester: trForester.scene,
            harrier: trHarrier.scene,
          })
        : null;
    if (traffic) root.add(traffic.root);
    // Glowing 3D Ugandan Special-Hire Dispatch Beacon (visible when a Free Drive dispatch job is active)
    const beacon = new T.Group();
    beacon.visible = false;
    const beaconRingMat = new T.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.78,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const beaconBeamMat = new T.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.24,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const beaconRing = new T.Mesh(new T.RingGeometry(4.2, 5.4, 28), beaconRingMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.22;
    const beaconBeam = new T.Mesh(new T.CylinderGeometry(1.1, 3.8, 36, 16, 1, true), beaconBeamMat);
    beaconBeam.position.y = 18;
    beacon.add(beaconRing, beaconBeam);
    root.add(beacon);
    return {
      root,
      flight,
      traffic,
      beacon,
      beaconRingMat,
      beaconBeamMat,
      pavilion,
      reflections: vehicleReflections(list[0].body, profile.probe, session.garage && !track.city),
      ground: trails(r, root),
      interior,
      glowMaterials,
      air,
      screen,
      list,
      sun,
      dust,
      particles,
      road,
      billboard: new T.Object3D(),
      next: 0,
      follow: false,
      chaseArm: new T.Vector3(),
      clearance: 1,
      chaseTarget: new T.Vector3(),
      lookingBack: false,
      carry: 0,
      cabinTime: 0,
      frameSeconds: 1 / 60,
      ui: 0,
    };
  }, [r, player, assets, pilotModel, trHiace, trPrado, trPremio, trForester, trHarrier, session.garage, session.ghost.length, session.custom, profile, world, track, noonSky, eveningSky]);
  useEffect(() => {
    r.trafficOccupied = scene.traffic?.occupied;
    return () => { r.trafficOccupied = undefined; };
  }, [r, scene]);
  useEffect(() => {
    if (session.sound && (r.paused || player.finish)) session.sound.silence();
  }, [session, r.paused, player.finish]);
  useEffect(
    () => () => {
      world.userData.windowLevels?.forEach((pane: T.BufferGeometry, frame: T.BufferGeometry) => {
        pane.dispose();
        frame.dispose();
      });
      world.traverse((m) => {
        if (m instanceof T.Mesh || m instanceof T.LineSegments) {
          m.customDepthMaterial?.dispose();
          m.material.normalMap?.dispose();
          if (m.material instanceof T.MeshStandardMaterial && m.material.bumpMap !== m.material.map)
            m.material.bumpMap?.dispose();
          m.geometry.dispose();
          if (!m.material.map?.isRenderTargetTexture) m.material.map?.dispose();
          m.material.dispose();
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      });
    },
    [world],
  );
  useEffect(
    () => () => {
      scene.traffic?.dispose();
      scene.reflections?.dispose();
      scene.interior.views.dispose();
      scene.root.traverse((m) => {
        if (m instanceof T.Mesh || m instanceof T.LineSegments) {
          m.geometry.dispose();
          if (!m.material.map?.isRenderTargetTexture) m.material.map?.dispose();
          m.material.dispose();
          if (m instanceof T.InstancedMesh) m.dispose();
        }
        if (m instanceof T.DirectionalLight) m.dispose();
      });
    },
    [scene],
  );
  useFrame(({ camera, gl, scene: worldScene, viewport }, delta) => {
    // Fiber draws synchronously after frame subscribers. Announce readiness
    // after that draw, including in the demand-rendered garage.
    if (announced.current !== onFrame) {
      announced.current = onFrame;
      queueMicrotask(onFrame);
    }
    const { list, sun, particles, dust } = scene;
    const input = read(session.keys);
    const running = !session.garage && !r.paused && !player.finish;
    camera.layers.enable(1);
    if (running && r.time > 0) {
      scene.frameSeconds += (Math.min(delta, .15) - scene.frameSeconds) * .1;
      const next = adapt(delta, viewport.dpr, player.district);
      if (next !== viewport.dpr) setResolution(next);
    }
    const dt = running ? Math.min(0.15, delta) : 0;
    scene.carry += dt;
    while (scene.carry >= step) {
      tick(r, input);
      scene.carry -= step;
    }
    const inside =
      session.view === 1 && !session.garage && !(player.reverse > 0.32 || player.forward < -0.65);
    const bumper =
      session.view === 3 && !session.garage && !(player.reverse > 0.32 || player.forward < -0.65);
    if (running && !player.finish)
      session.sound?.update(player, inside, r.weather.sky.rain, r.weather.wet);
    else session.sound?.silence();
    const interior = scene.interior;
    scene.cabinTime += dt;
    interior.root.visible = inside;
    list[0].body.visible = !inside && !bumper;
    list[0].wheels.forEach((w) => (w.visible = !inside && !bumper));
    const power = beamLevel(r.weather);
    const dark = player.electric.key === 'off';
    scene.glowMaterials.forEach(
      (m, k) =>
        (m.opacity =
          r.drivers[Math.floor(k / 2)].electric.key === 'off' ||
          broken(r.drivers[Math.floor(k / 2)].damage, k % 2)
            ? 0
            : power * 0.45),
    );
    const replay = session.ghost[Math.floor(r.time * 10)];
    list.forEach(({ group, body, wheels }, i) => {
      const v = r.drivers[i];
      group.visible = v ? !i || (!session.garage && !v.finish) : !!replay && !session.garage;
      if (!group.visible) return;
      const d = v ? v.d : replay[0],
        x = v ? v.x : replay[1],
        z = v ? v.z : replay[2],
        yaw = v ? v.yaw : replay[3];
      const inBay = session.garage && !track.city;
      const grade = inBay || track.city ? 0 :
        Math.atan2(track.at(d + 1).y - track.at(d - 1).y, 2);
      const relative = track.city ? -yaw : yaw + track.heading(d);
      const height = track.city ? roadHeight(x, z) : track.at(d).y;
      group.position.set(x, height + (inBay ? .52 : .008), z);
      const pitch = track.city
        ? Math.atan(roadGrade(x, z, -Math.sin(yaw), Math.cos(yaw), 1.25))
        : grade * Math.cos(relative);
      const bank = track.city
        ? -Math.atan(roadGrade(x, z, Math.cos(yaw), Math.sin(yaw), 0.78))
        : grade * Math.sin(relative);
      group.rotation.set(pitch, Math.PI - yaw, bank, 'YXZ');
      // Visibly articulate body pitch (brake dive / throttle squat) and cornering body roll
      const district = v?.district ?? 0;
      body.rotation.set(-(v?.pitch ?? 0) * (1.65 - .5 * district), 0, (v?.roll ?? 0) * (1.78 - .6 * district));
      body.position.y = (v?.drive.heave ?? 0) * (1.25 - .25 * district);
      if (v) updateVehicle(list[i], v, power);
      const radius = chassis(v?.id ?? player.id).radius;
      for (const [k, w] of wheels.entries()) {
        w.position.y =
          radius +
          0.001 +
          (v?.drive.road[k] ?? 0);
        orientWheel(w, -(v ? v.travel : replay[4]) / radius, k % 2 === 0 ? -(v?.lock ?? 0) : 0);
        if (v && dt) scene.ground.wheel(i, k, group, w, dt);
      }

      if (v && dt && v.speed > 6 && (!v.street?.paved || v.slip > 0.55 || r.weather.wet > 0.3)) {
        const particle = particles[scene.next++ % particles.length];
        particle.p
          .set(scene.next % 2 ? 0.92 : -0.92, 0.18, 1.63)
          .applyQuaternion(group.quaternion)
          .add(group.position);
        particle.size = 0.42 + v.slip * 0.9 + v.speed * 0.009;
        particle.life = 1;
      }
    });
    if (dt) scene.ground.update(dt);
    const obj = scene.billboard;
    let live = 0;
    particles.forEach((particle, i) => {
      particle.life = Math.max(0, particle.life - dt * 1.45);
      if (!particle.life) return;
      particle.p.x += dt * (0.47 + r.weather.sky.rain * 0.74);
      obj.position.copy(particle.p);
      obj.position.y += 1 - particle.life;
      obj.quaternion.copy(camera.quaternion);
      obj.scale.setScalar(particle.size * particle.life * (2.15 - particle.life * 1.8));
      obj.rotateZ(i * 1.83 + particle.life * 0.5);
      obj.updateMatrix();
      dust.setMatrixAt(live++, obj.matrix);
    });
    dust.count = live;
    if (live) dust.instanceMatrix.needsUpdate = true;
    dust.material.color.set('#f5b188').lerp(new T.Color('#aabcca'), r.weather.wet);
    dust.material.opacity = 0.22 - r.weather.wet * 0.065;
    const p = list[0].group.position;
    if (session.garage && !track.city) {
      scene.pavilion.group.visible = true;
      scene.pavilion.align(p, player.yaw, camera instanceof T.PerspectiveCamera ? camera.aspect : 2);
    } else {
      scene.pavilion.group.visible = false;
    }
    const overcastLevel = Math.max(
      r.weather.sky.rain,
      r.weather.sky.clouds * (0.82 - 0.42 * r.weather.sky.twilight),
    );
    const targetEnv =
      overcastLevel > 0.58
        ? ibl.stormEnv
        : r.weather.sky.twilight > 0.35
          ? ibl.eveningEnv
          : ibl.noonEnv;
    if (worldScene.environment !== targetEnv) {
      worldScene.environment = targetEnv;
    }
    const angle = -player.yaw;
    const dir = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const right = new T.Vector3(-dir.z, 0, dir.x);
    const road = scene.road;
    if (track.city) world.userData.districtWet.value = r.weather.wet;
    scene.air.update(
      r.weather,
      r.time,
      worldScene,
      p,
      sun,
      road.material,
      {
        x: player.vx,
        z: player.vz,
      },
      {
        forward: dir,
        district: track.city ? districtLight(p.x, p.z) : 0,
        shelter: { active: session.garage && !track.city, yaw: player.yaw },
      },
    );
    scene.flight.update(r.time, player.d, r.weather.sky.daylight, r.weather.sky.rain);
    scene.traffic?.update(dt, player, power, r.time);
    if (track.city && session.dispatch) {
      if (running && stepDispatch(session.dispatch, player.x, player.z, player.speed, dt)) {
        refresh();
      }
      const target = activeDispatchTarget(session.dispatch);
      scene.beacon.visible = !!target && !session.garage;
      if (target) {
        const by = roadHeight(target.x, target.z);
        scene.beacon.position.set(target.x, by, target.z);
        const pulse = 0.92 + Math.sin(r.time * 4.2) * 0.12;
        scene.beacon.scale.set(pulse, 1, pulse);
        const isPickup = target.stage === 'pickup';
        scene.beaconRingMat.color.setHex(isPickup ? 0x38bdf8 : 0x22c55e);
        scene.beaconBeamMat.color.setHex(isPickup ? 0x38bdf8 : 0xfacc15);
      }
    }
    animateGarden(
      p,
      r.time,
      r.weather.sky.rain,
      r.weather.sky.daylight,
      worldScene.fog instanceof T.Fog ? worldScene.fog.far : 147,
      player.district,
    );
    scene.air.beams.forEach((beam, side) => {
      if (dark || broken(player.damage, side)) beam.intensity = 0;
    });
    if (track.city) {
      road.material.userData.wet.value = r.weather.wet;
      road.material.userData.drops.value.set(r.time, r.weather.sky.rain);
    } else {
      road.material.userData.soil.wet.value = r.weather.wet;
      road.material.userData.soil.clock.value = r.time;
    }
    const aspect = camera instanceof T.PerspectiveCamera ? camera.aspect : 1;
    if (inside && !r.paused && !session.garage)
      scene.screen.update(r.weather, aspect, dt, player.speed, player.water, player.damage);

    const menu = session.garage,
      hood = session.view === 2 && !menu;
    const camSpec = chassis(player.id);
    const lookDist = menu ? 0 : bumper ? 20 : hood ? 15 : 13.5;
    const look = p.clone().addScaledVector(dir, lookDist);
    const aheadElevation =
      !menu && (hood || bumper)
        ? ((track.city ? roadHeight(look.x, look.z) : track.at(player.d + lookDist).y) - p.y) * 0.68
        : 0;
    look.y += menu
      ? 0.8 + (camSpec.lookHeight - 0.88) * 0.65
      : bumper
        ? 0.74 + aheadElevation
        : hood
          ? camSpec.hoodY - 0.24 + aheadElevation
          : camSpec.lookHeight;
    const portrait = camera instanceof T.PerspectiveCamera && camera.aspect < 1;
    const pos = p
      .clone()
      .addScaledVector(
        dir,
        menu
          ? portrait
            ? 7.2
            : 5.2
          : bumper
            ? camSpec.bumperZ
            : hood
              ? camSpec.hoodZ
              : camSpec.chaseDist - Math.min(player.speed, 36) * 0.032,
      );
    if (menu) {
      pos.addScaledVector(right, portrait ? 5.4 : 4.4);
      if (!portrait) {
        // Leave space for long noses beside the garage controls on compact landscape screens.
        const aspect = camera instanceof T.PerspectiveCamera ? camera.aspect : 2;
        const extra = .46 * (1 - T.MathUtils.smoothstep(aspect, 1, 1.68));
        pos.lerp(p, camSpec.garageLerp - extra);
        look.addScaledVector(right, player.id === poloId ? -0.47 : -0.37);
      }
      if (portrait) look.y -= 1.29;
      else look.addScaledVector(right, 2.1);
    }
    pos.y += menu
      ? portrait
        ? 2.25
        : camSpec.garageY
      : bumper
        ? 0.54 - player.pitch * 0.35
        : hood
          ? camSpec.hoodY - player.pitch * 0.42
          : camSpec.chaseHeight;
    if (r.paused) return;
    const lookingBack = player.reverse > 0.32 || player.forward < -0.65;
    // Lift the chase view above close barriers when the car is broadside.
    if (!menu && !hood && !bumper && !inside) {
      pos.y += Math.min(2.1, Math.max(0, Math.abs(player.lane) - 4.4) * 0.45);
      if (lookingBack) {
        pos.copy(p).addScaledVector(dir, 5.6);
        pos.y += 2.3;
        look.copy(p).addScaledVector(dir, -6);
        look.y += 0.9;
      }
    }
    const chase = !inside && !hood && !bumper && !menu;
    if (chase) {
      const speed = T.MathUtils.smoothstep(player.speed, 1, 32);
      const direction = lookingBack ? -1 : 1;
      const grade = list[0].group.rotation.x * direction;
      // High Pass-style planted, spring-damped chase boom with cornering apex look-ahead
      pos.sub(p);
      look.sub(p);
      pos.y += 0.08 - grade * 3.8;
      look.y += 0.18 + grade * 4.6;
      const response = chaseResponse(player, dt);
      const { lead } = response;
      pos.y += player.district * (.14 + .22 * speed + player.drive.heave * .38 + player.pitch * .8);
      pos.addScaledVector(dir, -.35 * speed * player.district * direction);
      look.addScaledVector(right, lead * direction);
      pos.addScaledVector(right, -lead * 0.48);
      if (scene.follow && scene.lookingBack === lookingBack && dt) {
        scene.chaseArm.lerp(pos, response.arm);
        scene.chaseTarget.lerp(look, response.target);
      } else {
        scene.chaseArm.copy(pos);
        scene.chaseTarget.copy(look);
      }
      pos.copy(p).add(scene.chaseArm);
      look.copy(p).add(scene.chaseTarget);
      if (track.city) {
        const continuous = scene.follow && scene.lookingBack === lookingBack;
        scene.clearance = clearChase(track.city, p, pos, look, continuous ? scene.clearance : 1, dt);
      }
      const groundFloor = track.city ? roadHeight(pos.x, pos.z) : track.at(player.d - 5.5).y;
      pos.y = Math.max(pos.y, groundFloor + 0.95);
    }
    if (camera instanceof T.PerspectiveCamera) {
      const desired =
        chase || bumper ? 55 + 9.5 * T.MathUtils.smoothstep(player.speed, 5, 38) : 56;
      const fov = (chase || bumper) && (scene.follow || bumper) ? T.MathUtils.damp(camera.fov, desired, 4.5, dt) : desired;
      if (Math.abs(camera.fov - fov) > 0.001) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    camera.position.copy(pos);
    scene.lookingBack = lookingBack;
    showBoards(camera.position, p, !menu && !inside && !hood && !bumper);
    scene.follow = !inside && !hood && !bumper && !menu && running;
    if (inside) {
      camera.position.copy(p).addScaledVector(right, 0.36).addScaledVector(dir, player.id === 4 ? 1.02 : .08);
      camera.position.y += (cabins[player.id]?.eye ?? 1.235) + list[0].body.position.y * 0.3;
      camera.rotation.set(
        list[0].group.rotation.x - 0.128 - player.pitch * 0.46,
        angle + Math.PI,
        list[0].group.rotation.z * 0.64 + player.roll * 0.42,
        'YXZ',
      );
      interior.root.position.copy(camera.position);
      interior.root.quaternion.copy(camera.quaternion);
      interior.update(
        player,
        camera instanceof T.PerspectiveCamera ? camera.aspect : 1,
        scene.cabinTime,
        r.weather,
      );
      interior.views.render(gl, worldScene, list[0].group, r.time);
    } else {
      camera.lookAt(look);
      if (!hood && !bumper) scene.reflections?.update(gl, worldScene, list[0].group, r.time,
        player.district * Math.min(.32, scene.frameSeconds * 2.5),
        r.weather.sky.daylight, r.weather.sky.twilight, overcastLevel);
    }
    if (running) {
      scene.ui += dt;
      if (scene.ui > (profile.compact ? 0.083 : 0.055) || player.finish) {
        scene.ui = 0;
        refresh();
      }
    }
  });
  return (
    <>
      <primitive object={ibl.noonEnv ?? light.env} attach="environment" />
      <fog attach="fog" args={['#b6cfe4', 95, 1150]} />

      <primitive object={world} />
      <primitive object={scene.root} />
    </>
  );
}
