import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Pure GPU CanvasTexture signboard for 3D Entry Gates (zero per-frame DOM layout overhead).
 */
export function getGateSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const key = `gate:${title}:${subtitle}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 368;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#103e32';
  ctx.fillRect(0, 0, 1024, 368);
  const main = title === 'MAIN ENTRY GATE';
  ctx.strokeStyle = main ? '#faf7dc' : '#d4b879';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 992, 336);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6e4b7';
  ctx.font = 'bold 41px Georgia, serif';
  ctx.fillText(main ? 'UWA    /    WELCOME TO' : 'ENTEBBE BOTANICAL GARDENS', 512, 89);
  ctx.fillRect(325, 122, 374, 3);
  ctx.font = 'bold 82px Arial, sans-serif';
  ctx.fillStyle = '#fff6dc';
  ctx.fillText(main ? 'ENTEBBE BOTANICAL GARDENS' : title, 512, 224, 940);
  ctx.fillStyle = '#e7d8ad';
  ctx.font = '40px Arial, sans-serif';
  ctx.fillText(main ? 'UWEC CONSERVATION AREA' : subtitle, 512, 303);
  if (main) {
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(title + '  /  ' + subtitle, 512, 340);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Pure GPU CanvasTexture pill label for 3D Botanical / Wildlife POI Beacons.
 */
export function getPoiLabelTexture(title: string, dotColor: string): THREE.CanvasTexture {
  const key = `poi:${title}:${dotColor}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 96);
  roundRect(ctx, 12, 14, 488, 68, 34);
  ctx.fillStyle = 'rgba(4, 47, 36, 0.88)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.stroke();

  // Category dot
  ctx.fillStyle = dotColor;
  ctx.beginPath();
  ctx.arc(48, 48, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  const clipped = title.length > 30 ? `${title.slice(0, 29)}…` : title;
  ctx.fillText(clipped, 72, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Dynamic GPU CanvasTexture for a remote player's nametag + optional live chat/emote bubble.
 */
export function createPlayerBubbleTexture(
  name: string,
  modeTag: string,
  chatText?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = chatText ? 176 : 96;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (chatText) {
    // Floating speech / emote bubble above nametag
    roundRect(ctx, 16, 8, 480, 74, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px Inter, system-ui, sans-serif';
    const clippedChat = chatText.length > 34 ? `${chatText.slice(0, 33)}…` : chatText;
    ctx.fillText(clippedChat, 256, 46);
  }

  const tagY = chatText ? 98 : 16;
  roundRect(ctx, 76, tagY, 360, 62, 30);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fb7185';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Inter, system-ui, sans-serif';
  const label = `${name.slice(0, 16)} · ${modeTag}`;
  ctx.fillText(label, 256, tagY + 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure GPU CanvasTexture signboard for 3D Flood/Mud Trailhead Barricades.
 */
export function getHazardSignTexture(headline: string, subline: string): THREE.CanvasTexture {
  const key = `hazard:${headline}:${subline}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 144);
  roundRect(ctx, 10, 10, 492, 124, 22);
  ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#fbbf24';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 30px Inter, system-ui, sans-serif';
  ctx.fillText(`⚠ ${headline}`, 256, 52);

  ctx.fillStyle = '#fecdd3';
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.fillText(subline.slice(0, 38), 256, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Pure GPU CanvasTexture badge for Waze-style Live Community Wildlife & Hazard Pins.
 */
export function getCommunityPinTexture(
  label: string,
  subtitle: string,
  accentColor: string
): THREE.CanvasTexture {
  const key = `cpin:${label}:${subtitle}:${accentColor}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);
  roundRect(ctx, 12, 10, 488, 108, 28);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Inter, system-ui, sans-serif';
  ctx.fillText(label.slice(0, 28), 256, 46);

  ctx.fillStyle = accentColor;
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle.slice(0, 36), 256, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}
