import { elevation, slope } from './relief';
import { flock } from './wildlife';
import { resolutionControl, type GraphicsProfile } from './quality';
import { vehicleReflections } from './reflections';
import { flashes } from './poloElectrics';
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
import { boardVisibility, garden, gardenFrame } from './garden';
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
    (session.garage ? [player] : r.drivers).map(
      (v) => carAssets[v.id] + (v.id === poloId ? '?v=9n3-6at' : ''),
    ),
  );
  const [pilotModel, fronts] = useLoader(GLTFLoader, [
    '/rally/driver.glb',
    ...(track.city ? ['/rally/entebbe-fronts.glb'] : []),
  ]);
  const loadedTextures = useLoader(T.TextureLoader, [
    '/rally/laterite.webp',
    '/rally/verge.webp',
    '/rally/bark.webp',
    '/rally/fig.webp',
    '/rally/gravel.webp',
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
    const interior = cockpit(player.id, pilotModel.scene, profile.mirrorScale);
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
      const shadow = new T.Mesh(
        new T.PlaneGeometry(3.45, 6),
        new T.MeshBasicMaterial({
          map: soft,
          color: '#180e19',
          transparent: true,
          opacity: 0.9,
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
        if (r.drivers[i].id === poloId) glow.position.set(0.56 * side, 0.69, -1.98);
        else glow.position.set(0.7 * side, 0.62, -2.24);
        glowMaterials.push(glow.material);
        m.body.add(glow);
      }
    });
    const air = atmosphere(profile.rain, { noon: noonSky, evening: eveningSky }),
      screen = windshield();
    interior.root.add(screen.glass);
    root.add(air.ambient, air.sky, air.streaks);
    air.beams.forEach((beam, i) => {
      if (player.id === poloId) beam.position.set(i ? 0.55 : -0.55, 0.667, -2.06);
      list[0].group.add(beam, beam.target);
    });
    const sun = new T.DirectionalLight('#ffbc78', 3.1);
    sun.castShadow = true;
    const shadowSize = profile.shadows;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.radius = 2;
    sun.shadow.bias = -0.00016;
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 110 });
    sun.shadow.normalBias = 0.027;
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
    return {
      root,
      flight,
      pavilion,
      reflections: vehicleReflections(list[0].body, profile.probe),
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
      chaseTarget: new T.Vector3(),
      lookingBack: false,
      carry: 0,
      cabinTime: 0,
      ui: 0,
    };
  }, [r, player, assets, pilotModel, session.garage, session.ghost.length, session.custom, profile, world, track, noonSky, eveningSky]);
  useEffect(() => {
    if (session.sound && (r.paused || player.finish)) session.sound.silence();
  }, [session, r.paused, player.finish]);
  useEffect(
    () => () => {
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
      const next = adapt(delta, viewport.dpr);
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
    if (running && !player.finish)
      session.sound?.update(player, inside, r.weather.sky.rain, r.weather.wet);
    else session.sound?.silence();
    const interior = scene.interior;
    scene.cabinTime += dt;
    interior.root.visible = inside;
    list[0].body.visible = !inside;
    list[0].wheels.forEach((w) => (w.visible = !inside));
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
    list.forEach(({ group, body, wheels, lights }, i) => {
      const v = r.drivers[i];
      group.visible = v ? !i || (!session.garage && !v.finish) : !!replay && !session.garage;
      if (!group.visible) return;
      const d = v ? v.d : replay[0],
        x = v ? v.x : replay[1],
        z = v ? v.z : replay[2],
        yaw = v ? v.yaw : replay[3];
      const inBay = session.garage && !track.city;
      const grade = inBay ? 0 : track.city ? Math.atan(slope(z)) :
        Math.atan2(track.at(d + 1).y - track.at(d - 1).y, 2);
      const relative = track.city ? -yaw : yaw + track.heading(d);
      const height = track.city ? elevation(z) : track.at(d).y;
      group.position.set(x, height + (inBay ? .52 : .008), z);
      group.rotation.set(grade * Math.cos(relative), Math.PI - yaw, grade * Math.sin(relative), 'YXZ');
      body.rotation.set(-(v?.pitch ?? 0), 0, v?.roll ?? 0);
      body.position.y = v?.drive.heave ?? 0;
      if (v) list[i].mud.value = v.mud;
      const radius = chassis(v?.id ?? player.id).radius;
      for (const [k, w] of wheels.entries()) {
        w.rotation.order = 'YXZ';
        w.position.y =
          radius +
          0.001 +
          (v?.drive.road[k] ?? 0);
        w.rotation.x = -(v ? v.travel : replay[4]) / radius;
        w.rotation.y = k % 2 === 0 ? -(v?.lock ?? 0) : 0;
        if (v && dt) scene.ground.wheel(i, k, group, w, dt);
      }
      list[i].signals.forEach(
        (lamp, j) => (lamp.emissiveIntensity = v && flashes(v, j ? 1 : -1) ? 4 : 0),
      );
      lights.forEach(
        (m) =>
          (m.emissiveIntensity = v?.braking ? 3 : v?.electric.key === 'off' ? 0 : 0.26 + power * 0.7),
      );
      if (v) list[i].dent(v.damage);
      list[i].headlamps.forEach((pair, side) => {
        const out = v && broken(v.damage, side);
        pair.forEach((m, j) => {
          if (out) m.color.setHex(0x231e19);
          m.emissiveIntensity =
            out || v?.electric.key === 'off'
              ? 0
              : j === 0
                ? 0.05 + power * 2
                : 0.035 + power * power * 2;
        });
      });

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
      scene.pavilion.align(p, player.yaw);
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
    const road = scene.road;
    scene.air.update(r.weather, r.time, worldScene, p, sun, road.material, {
      x: player.vx,
      z: player.vz,
    });
    scene.flight.update(r.time, player.d, r.weather.sky.daylight, r.weather.sky.rain);
    animateGarden(
      p,
      r.time,
      r.weather.sky.rain,
      r.weather.sky.daylight,
      worldScene.fog instanceof T.Fog ? worldScene.fog.far : 147,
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
    const angle = -player.yaw;
    const dir = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const right = new T.Vector3(-dir.z, 0, dir.x);
    const look = p.clone().addScaledVector(dir, menu ? 0 : hood ? 12 : 5);
    look.y += menu
      ? 0.8
      : hood
        ? 1.05 + ((track.city ? elevation(look.z) : track.at(player.d + 12).y) - p.y) * 0.65
        : player.id === poloId
          ? 0.14
          : 0.37;
    const portrait = camera instanceof T.PerspectiveCamera && camera.aspect < 1;
    const pos = p
      .clone()
      .addScaledVector(
        dir,
        menu
          ? portrait
            ? 7
            : 5
          : hood
            ? 0.64
            : (player.id === poloId ? -6.1 : -6.85) - Math.min(player.speed, 32) * 0.023,
      );
    if (menu) {
      pos.addScaledVector(right, portrait ? 5.3 : 4.3);
      if (!portrait) {
        pos.lerp(p, player.id === poloId ? 0.22 : 0.1);
        look.addScaledVector(right, player.id === poloId ? -0.47 : -0.37);
      }
      if (portrait) look.y -= 1.29;
      else look.addScaledVector(right, 2.1);
    }
    pos.y += menu
      ? player.id === poloId && !portrait
        ? 1.55
        : portrait
          ? 2.15
          : 1.65
      : hood
        ? 1.38 - player.pitch * 0.42
        : player.id === poloId
          ? 2.47
          : 2.78;
    if (r.paused) return;
    const lookingBack = player.reverse > 0.32 || player.forward < -0.65;
    // Lift the chase view above close barriers when the car is broadside.
    if (!menu && !hood && !inside) {
      pos.y += Math.min(2.5,Math.max(0, Math.abs(player.lane) - 4) * 0.52);
      if (lookingBack) {
        pos.copy(p).addScaledVector(dir, 6);
        pos.y += 3;
        look.copy(p).addScaledVector(dir, -4);
        look.y += 1;
      }
    }
    const chase = !inside && !hood && !menu;
    if (chase) {
      const speed=T.MathUtils.smoothstep(player.speed,1,32);
      const direction=lookingBack?-1:1;
      const grade=list[0].group.rotation.x*direction;
      // Lag the boom relative to the chassis, not the whole world. Otherwise
      // the apparent camera distance grows by several metres at high speed.
      pos.sub(p);
      look.sub(p);
      pos.y += .21 - grade*4.2;
      look.y += .49 + grade*5;
      const lead = T.MathUtils.clamp(player.spin*.92+player.side*.11,-1.35,1.35)*speed;
      look.addScaledVector(right,lead*direction);
      pos.addScaledVector(right,-lead*.56);
      if(scene.follow && scene.lookingBack===lookingBack && dt){
        scene.chaseArm.lerp(pos,1-Math.exp(-dt*7.2));
        scene.chaseTarget.lerp(look,1-Math.exp(-dt*10.5));
      }else{
        scene.chaseArm.copy(pos);
        scene.chaseTarget.copy(look);
      }
      pos.copy(p).add(scene.chaseArm);
      look.copy(p).add(scene.chaseTarget);
      if(track.city) pos.y=Math.max(pos.y,elevation(pos.z)+1.15);
    }
    if(camera instanceof T.PerspectiveCamera){
      const desired=chase ? 55+6*T.MathUtils.smoothstep(player.speed,6,36):56;
      const fov=chase && scene.follow ? T.MathUtils.damp(camera.fov,desired,4,dt):desired;
      if(Math.abs(camera.fov-fov)>.001){
        camera.fov=fov;
        camera.updateProjectionMatrix();
      }
    }
    camera.position.copy(pos);
    scene.lookingBack = lookingBack;
    showBoards(camera.position, p, !menu && !inside && !hood);
    scene.follow = !inside && !hood && !menu && running;
    if (inside) {
      camera.position.copy(p).addScaledVector(right, 0.36).addScaledVector(dir, 0.08);
      camera.position.y += 1.235 + list[0].body.position.y * 0.3;
      camera.rotation.set(
        list[0].group.rotation.x - 0.128 - player.pitch * 0.46,
        angle + Math.PI,
        list[0].group.rotation.z * .64 + player.roll * 0.42,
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
      if (!hood) scene.reflections?.update(gl, worldScene, list[0].group, r.time);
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
