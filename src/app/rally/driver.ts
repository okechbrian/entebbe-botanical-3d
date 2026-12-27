import * as T from 'three';

const smooth = T.MathUtils.smoothstep;
export function shiftPose(elapsed: number) {
  const reach = smooth(elapsed, 0, 0.11) * (1 - smooth(elapsed, 0.273, 0.46));
  const pull = smooth(elapsed, 0.135, 0.205) * (1 - smooth(elapsed, 0.205, 0.271));
  return { reach, pull };
}

// Follow the rim exactly until a wrist reaches the end of its comfortable arc.
// Stagger the two release windows so one hand always has purchase.
export function rimGrip(turn: number, side: number) {
  const cycle = 1.8;
  // Feed the rim through the palms at deep lock. A full keyboard sweep
  // should not trigger three rapid open/close cycles per hand.
  const excess = Math.max(0, Math.abs(turn) - 0.24);
  const travel =
    side * Math.sign(turn) * (Math.min(0.24, Math.abs(turn)) + 1.63 * Math.tanh(excess / 1.63)) + 0.26;
  const lap = Math.floor(travel / cycle);
  const phase = travel - lap * cycle;
  const reset = smooth(phase, 1.28, cycle);
  return { angle: phase + 0.16 - cycle * reset, open: 4 * reset * (1 - reset) };
}

// Clone only the two meshes once per cockpit. Both sides share their geometry,
// while each hand has independent Blender shape key weights.
function textile(model: T.Group, name: string, accent: string) {
  const source = model.getObjectByName(name) as T.Mesh;
  const geo = source.geometry.clone(),
    colors = geo.getAttribute('color');
  const tint = new T.Color(accent);
  for (let i = 0; i < colors.count; i++) {
    const red = colors.getX(i);
    if (red > 0.3 && colors.getY(i) < 0.001 && colors.getZ(i) > 0.3)
      colors.setXYZ(i, red * tint.r, red * tint.g, red * tint.b);
  }
  const leather = name === 'Gauntlet';
  const size = 128,
    bytes = new Uint8Array(size * size * 4);
  let seed = 2377;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      seed = (seed * 16807) % 2147483647;
      const speck = seed / 2147483647;
      const weave = Math.cos((x + y) * Math.PI * 0.5) * Math.sin(y * Math.PI * 0.5);
      const tone = leather ? 191 + 62 * speck : 206 + 31 * weave + 17 * speck;
      bytes.set([tone, tone, tone, 255], 4 * (x + y * size));
    }
  const map = new T.DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(leather ? 1.5 : 3, leather ? 1 : 4);
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const mat = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: leather ? 0.00042 : 0.00078,
    vertexColors: true,
    roughness: leather ? 0.58 : 0.87,
    emissive: '#08090c',
  });
  const mesh = new T.Mesh(geo, mat);
  if (source.morphTargetDictionary) mesh.morphTargetDictionary = { ...source.morphTargetDictionary };
  return mesh;
}

const digits = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'];
// The thumb clears first. The little and ring fingers wrap back around the grip first.
export function articulate(hand: T.Mesh, release: number, selector: number) {
  const weights = hand.morphTargetInfluences!,
    keys = hand.morphTargetDictionary!;
  for (let i = 0; i < digits.length; i++) {
    const lag = [0.055, 0.135, 0.21, 0.285, 0][i];
    weights[keys[digits[i]]] = smooth(release, lag, lag + 0.71) * (1 - selector);
  }
  weights[keys.Selector] = selector;
}

export function driver(root: T.Group, wheel: T.Group, stick: T.Group, accent: string, model: T.Group) {
  wheel.name = 'steering-wheel';
  stick.name = 'gear-lever';
  const up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3(1, 0, 0);
  const glove = textile(model, 'Gauntlet', accent),
    jacket = textile(model, 'Forearm', accent);
  const arms = [-1, 1].map((side) => {
    const hand = glove.clone(),
      sleeve = jacket.clone();
    hand.name = side < 0 ? 'left-glove' : 'right-glove';
    root.add(hand, sleeve);
    return { hand, sleeve, side };
  });
  const knob = new T.Vector3(),
    wrist = new T.Vector3(),
    elbow = new T.Vector3(),
    dir = new T.Vector3();
  let lastTime = -Infinity,
    steering = 0;
  function update(reach: number, time: number) {
    // Limit the visible wheel's angular speed during abrupt keyboard reversals.
    // Never feed this visual interpolation back to the tyre simulation.
    const dt = time - lastTime;
    lastTime = time;
    const target = wheel.rotation.z;
    steering =
      dt < 0 || dt > 0.25 ? target : steering + T.MathUtils.clamp(target - steering, -dt * 12, dt * 12);
    wheel.rotation.z = steering;
    stick.updateMatrix();
    knob.set(0, 0.17, 0).applyMatrix4(stick.matrix);
    for (const { hand, sleeve, side } of arms) {
      const grip = rimGrip(wheel.rotation.z, side);
      const blend = side < 0 ? reach : 0;
      const arc = Math.sin(blend * Math.PI);
      const lift = grip.open * (1 - smooth(reach, 0, 0.3));
      // Keep the supporting hand below the top of the wheel through a shift.
      const a =
        side > 0
          ? T.MathUtils.lerp(grip.angle, 0.42 + 0.48 * Math.tanh(steering), smooth(reach, 0, 1))
          : grip.angle;
      hand.position
        .set(side * 0.172 * Math.cos(a), 0.172 * Math.sin(a), 0)
        .multiply(wheel.scale)
        .applyAxisAngle(axis, wheel.rotation.x)
        .add(wheel.position)
        .lerp(knob, blend);
      hand.position.x += side * (0.024 * lift + 0.02 * arc);
      hand.position.y += 0.036 * arc;
      hand.position.z += 0.061 * arc + 0.038 * lift;
      hand.rotation.set(
        wheel.rotation.x - blend * 0.55,
        side * (-0.24 + 0.86 * blend),
        side * a * (1 - blend),
        'XYZ',
      );
      const selector = smooth(blend, 0.68, 1);
      articulate(hand, Math.max(arc, lift), selector);
      const scale = T.MathUtils.lerp(Math.min(1, wheel.scale.x ** 0.56), stick.scale.x * 1.02, blend);
      hand.scale.set(side * scale, scale, scale);
      wrist
        .set(side * 0.011, -0.044, 0.04)
        .multiplyScalar(scale)
        .applyQuaternion(hand.quaternion)
        .add(hand.position);
      elbow.set(side * 0.173 + wrist.x * 0.36, -0.395 + wrist.y * 0.19, -0.208 + wrist.z * 0.08);
      dir.subVectors(wrist, elbow);
      sleeve.position.lerpVectors(wrist, elbow, 0.5);
      sleeve.scale.set(side * scale, dir.length() / 0.36, scale);
      sleeve.quaternion.setFromUnitVectors(up, dir.normalize());
      sleeve.rotateY(side * (0.42 - 0.32 * blend) + 0.18 * steering);
    }
  }
  return { update };
}

// Preserve contact when consecutive shifts arrive during the return stroke.
// A camera change can skip an entire shift, so ignore expired events.
export function shiftMotion() {
  let start = -Infinity,
    last = 0,
    initial = 0,
    direction = 0,
    offset = 0;
  function sample(time: number) {
    const elapsed = time - start;
    const pose = shiftPose(elapsed);
    return {
      elapsed,
      reach: pose.reach + initial * (1 - smooth(elapsed, 0, 0.11)),
      pull: pose.pull * direction + offset * (1 - smooth(elapsed, 0, 0.11)),
    };
  }
  return (time: number, count: number, sign: number, remaining: number) => {
    if (count !== last) {
      const prev = sample(time);
      last = count;
      initial = prev.reach;
      offset = prev.pull;
      direction = sign;
      start = count && remaining > 0 ? time : -Infinity;
    }
    return sample(time);
  };
}
