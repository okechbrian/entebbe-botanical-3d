import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface PBRTextureSet {
  murramMap: THREE.CanvasTexture;
  murramBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
}

let cachedSet: PBRTextureSet | null = null;

export function getProceduralTextures(): PBRTextureSet {
  if (cachedSet) return cachedSet;

  const rand = createSeededRandom(1898);

  // 1. Ugandan Laterite Murram Trail Texture (warm red-ochre earth with pebbles)
  const murramCanvas = document.createElement('canvas');
  murramCanvas.width = 512;
  murramCanvas.height = 512;
  const mCtx = murramCanvas.getContext('2d')!;
  mCtx.fillStyle = '#7c4427';
  mCtx.fillRect(0, 0, 512, 512);

  const murramBumpCanvas = document.createElement('canvas');
  murramBumpCanvas.width = 512;
  murramBumpCanvas.height = 512;
  const mbCtx = murramBumpCanvas.getContext('2d')!;
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.8 + rand() * 3.4;
    const shade = rand();
    mCtx.fillStyle =
      shade > 0.65
        ? 'rgba(155, 92, 52, 0.45)'
        : shade > 0.3
          ? 'rgba(92, 48, 26, 0.45)'
          : 'rgba(184, 126, 78, 0.35)';
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();

    const g = Math.floor(90 + shade * 110);
    mbCtx.fillStyle = `rgb(${g},${g},${g})`;
    mbCtx.beginPath();
    mbCtx.arc(x, y, r, 0, Math.PI * 2);
    mbCtx.fill();
  }

  // Subtle worn wheel/foot tracks along center
  const trackGrad = mCtx.createLinearGradient(0, 0, 512, 0);
  trackGrad.addColorStop(0, 'rgba(42, 68, 32, 0.35)');
  trackGrad.addColorStop(0.12, 'rgba(110, 60, 32, 0.0)');
  trackGrad.addColorStop(0.5, 'rgba(145, 86, 48, 0.16)');
  trackGrad.addColorStop(0.88, 'rgba(110, 60, 32, 0.0)');
  trackGrad.addColorStop(1, 'rgba(42, 68, 32, 0.35)');
  mCtx.fillStyle = trackGrad;
  mCtx.fillRect(0, 0, 512, 512);

  const murramMap = new THREE.CanvasTexture(murramCanvas);
  murramMap.wrapS = murramMap.wrapT = THREE.RepeatWrapping;
  murramMap.colorSpace = THREE.SRGBColorSpace;
  murramMap.repeat.set(1, 14);

  const murramBump = new THREE.CanvasTexture(murramBumpCanvas);
  murramBump.wrapS = murramBump.wrapT = THREE.RepeatWrapping;
  murramBump.repeat.set(1, 14);

  // 2. Tropical Bark Texture
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 256;
  barkCanvas.height = 512;
  const bCtx = barkCanvas.getContext('2d')!;
  bCtx.fillStyle = '#473628';
  bCtx.fillRect(0, 0, 256, 512);

  const barkBumpCanvas = document.createElement('canvas');
  barkBumpCanvas.width = 256;
  barkBumpCanvas.height = 512;
  const bbCtx = barkBumpCanvas.getContext('2d')!;
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const w = 1.5 + rand() * 5;
    const h = 16 + rand() * 68;
    const moss = rand() < 0.18;
    bCtx.fillStyle = moss
      ? 'rgba(56, 94, 46, 0.5)'
      : rand() > 0.5
        ? 'rgba(32, 22, 16, 0.55)'
        : 'rgba(98, 78, 60, 0.4)';
    bCtx.fillRect(x, y, w, h);

    const v = moss ? 145 : rand() > 0.5 ? 55 : 195;
    bbCtx.fillStyle = `rgba(${v},${v},${v},0.6)`;
    bbCtx.fillRect(x, y, w, h);
  }

  const barkMap = new THREE.CanvasTexture(barkCanvas);
  barkMap.wrapS = barkMap.wrapT = THREE.RepeatWrapping;
  barkMap.colorSpace = THREE.SRGBColorSpace;

  const barkBump = new THREE.CanvasTexture(barkBumpCanvas);
  barkBump.wrapS = barkBump.wrapT = THREE.RepeatWrapping;

  // 3. Lake Victoria Rippled Water Normal Map
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256;
  waterCanvas.height = 256;
  const wCtx = waterCanvas.getContext('2d')!;
  const img = wCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const dx =
        Math.cos(u * 4 + Math.sin(v * 3)) * 0.45 +
        Math.cos(u * 9 - v * 5) * 0.25 +
        Math.sin(u * 14 + v * 11) * 0.12;
      const dy =
        Math.sin(v * 5 + Math.cos(u * 3)) * 0.45 +
        Math.sin(v * 8 + u * 6) * 0.25 +
        Math.cos(v * 13 - u * 9) * 0.12;
      const idx = (y * 256 + x) * 4;
      img.data[idx] = Math.floor((dx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.floor((dy * 0.5 + 0.5) * 255);
      img.data[idx + 2] = 235;
      img.data[idx + 3] = 255;
    }
  }
  wCtx.putImageData(img, 0, 0);
  const waterNormal = new THREE.CanvasTexture(waterCanvas);
  waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping;
  waterNormal.repeat.set(28, 28);

  // 4. Equatorial Turf / Forest Floor Texture
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.fillStyle = '#335d2d';
  gCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 3.8;
    const t = rand();
    gCtx.fillStyle =
      t > 0.72
        ? 'rgba(84, 138, 60, 0.38)'
        : t > 0.35
          ? 'rgba(40, 82, 34, 0.42)'
          : 'rgba(82, 62, 36, 0.25)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  const grassMap = new THREE.CanvasTexture(grassCanvas);
  grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.repeat.set(42, 42);

  cachedSet = { murramMap, murramBump, barkMap, barkBump, waterNormal, grassMap };
  return cachedSet;
}
