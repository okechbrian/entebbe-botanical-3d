import * as T from 'three';

// Fast procedural sky & tree-line environment map (used as immediate fallback & in Node tests).
export function diffuseSky() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [
    [0, '#446b94'],
    [0.33, '#8fb2ce'],
    [0.485, '#e7ece2'],
    [0.52, '#867861'],
    [1, '#2b2520'],
  ] as const)
    gradient.addColorStop(at, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 110; i++) {
    const x = i * 9.5,
      h = 38 + 26 * Math.sin(i * 9) + 17 * Math.sin(i * 0.4);
    ctx.fillStyle = '#141e28';
    ctx.fillRect(x, 256 - h, 3, 55 + h);
    ctx.beginPath();
    ctx.ellipse(x, 256 - h, 13, 19, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const env = new T.CanvasTexture(c);
  env.colorSpace = T.SRGBColorSpace;
  env.mapping = T.EquirectangularReflectionMapping;
  return { env };
}

/**
 * Procedural equatorial storm/overcast equirectangular sky texture for PMREM reflections
 * so wet cars and puddles reflect brooding storm clouds instead of bright sunny blue sky.
 */
function stormEquirect() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [at, color] of [
    [0, '#2a3544'],
    [0.24, '#3e4c5c'],
    [0.44, '#5e6d7a'],
    [0.5, '#72808c'],
    [0.54, '#343c3a'],
    [1, '#181c1a'],
  ] as const)
    grad.addColorStop(at, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft layered cumulonimbus cloud mottling in upper hemisphere
  for (let i = 0; i < 42; i++) {
    const x = ((i * 73.7) % 512);
    const y = 18 + ((i * 31.3) % 95);
    const rx = 38 + (i % 5) * 18;
    const ry = 10 + (i % 3) * 7;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(130, 146, 160, 0.24)' : 'rgba(28, 36, 48, 0.28)');
    g.addColorStop(1, 'rgba(60, 72, 84, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.mapping = T.EquirectangularReflectionMapping;
  return tex;
}

/**
 * Prefilter real Poly Haven CC0 photographic equirectangular sky textures through PMREMGenerator
 * so car clearcoat, glass, chrome, and wet road surfaces reflect genuine photographic sky IBL,
 * plus an overcast storm PMREM map for heavy rain conditions.
 */
export function photographicIBL(
  renderer: T.WebGLRenderer,
  noonTex: T.Texture,
  eveningTex: T.Texture,
) {
  noonTex.mapping = T.EquirectangularReflectionMapping;
  noonTex.colorSpace = T.SRGBColorSpace;
  eveningTex.mapping = T.EquirectangularReflectionMapping;
  eveningTex.colorSpace = T.SRGBColorSpace;

  const stormTex = stormEquirect();
  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const noonRT = pmrem.fromEquirectangular(noonTex);
  const eveningRT = pmrem.fromEquirectangular(eveningTex);
  const stormRT = pmrem.fromEquirectangular(stormTex);
  stormTex.dispose();
  pmrem.dispose();

  return {
    noonEnv: noonRT.texture,
    eveningEnv: eveningRT.texture,
    stormEnv: stormRT.texture,
    dispose: () => {
      noonRT.dispose();
      eveningRT.dispose();
      stormRT.dispose();
    },
  };
}

export function softDisc() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'white');
  g.addColorStop(0.52, '#ffffffc0');
  g.addColorStop(1, '#ffffff00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
