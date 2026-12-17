import * as THREE from 'three';

export interface RangerTextureSet {
  strawMap: THREE.CanvasTexture;
  strawBump: THREE.CanvasTexture;
  vestMap: THREE.CanvasTexture;
}

let cached: RangerTextureSet | null = null;

export function getRangerTextures(): RangerTextureSet {
  if (cached) return cached;

  // 1. Woven Raffia / Straw Safari Hat Weave Texture
  const strawCanvas = document.createElement('canvas');
  strawCanvas.width = 256;
  strawCanvas.height = 256;
  const sCtx = strawCanvas.getContext('2d')!;
  sCtx.fillStyle = '#c8ac79';
  sCtx.fillRect(0, 0, 256, 256);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 12) {
      const alt = ((x / 12 + y / 8) | 0) % 2 === 0;
      sCtx.fillStyle = alt ? 'rgba(176, 142, 86, 0.5)' : 'rgba(232, 211, 168, 0.45)';
      sCtx.fillRect(x, y, 10, 6);
      bCtx.fillStyle = alt ? '#b8b8b8' : '#585858';
      bCtx.fillRect(x, y, 10, 6);
    }
  }

  const strawMap = new THREE.CanvasTexture(strawCanvas);
  strawMap.wrapS = strawMap.wrapT = THREE.RepeatWrapping;
  strawMap.repeat.set(3, 3);
  strawMap.colorSpace = THREE.SRGBColorSpace;

  const strawBump = new THREE.CanvasTexture(bumpCanvas);
  strawBump.wrapS = strawBump.wrapT = THREE.RepeatWrapping;
  strawBump.repeat.set(3, 3);

  // 2. Stitched Khaki Utility Vest with Circular Entebbe Botanical Leaf Patch
  const vestCanvas = document.createElement('canvas');
  vestCanvas.width = 256;
  vestCanvas.height = 256;
  const vCtx = vestCanvas.getContext('2d')!;
  vCtx.fillStyle = '#d4cbb2';
  vCtx.fillRect(0, 0, 256, 256);

  // Subtle twill cloth grain
  for (let i = 0; i < 256; i += 4) {
    vCtx.fillStyle = 'rgba(0,0,0,0.035)';
    vCtx.fillRect(0, i, 256, 2);
  }
  // Center zip/seam & stitched utility pockets
  vCtx.strokeStyle = 'rgba(55, 48, 32, 0.45)';
  vCtx.lineWidth = 3;
  vCtx.strokeRect(126, 0, 4, 256);
  vCtx.strokeRect(36, 136, 64, 72);
  vCtx.strokeRect(156, 136, 64, 72);

  // Circular emerald EBG 1898 botanical chest badge
  vCtx.fillStyle = '#14532d';
  vCtx.beginPath();
  vCtx.arc(184, 78, 22, 0, Math.PI * 2);
  vCtx.fill();
  vCtx.strokeStyle = '#fde68a';
  vCtx.lineWidth = 3;
  vCtx.stroke();
  vCtx.fillStyle = '#4ade80';
  vCtx.beginPath();
  vCtx.ellipse(184, 78, 8, 13, 0.35, 0, Math.PI * 2);
  vCtx.fill();

  const vestMap = new THREE.CanvasTexture(vestCanvas);
  vestMap.colorSpace = THREE.SRGBColorSpace;

  cached = { strawMap, strawBump, vestMap };
  return cached;
}
