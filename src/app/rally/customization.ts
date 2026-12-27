export type PaintFinish = 'gloss' | 'metallic' | 'matte';
export type RimTone = 'silver' | 'black' | 'gold' | 'white';

export interface CarCustomization {
  paint: string;
  finish: PaintFinish;
  rim: RimTone;
  plate: string;
}

export interface PaintSwatch {
  name: string;
  hex: string;
}

export const POLO_SWATCHES: PaintSwatch[] = [
  { name: 'Black Magic', hex: '#1c2129' },
  { name: 'Reflex Silver', hex: '#c2c9d1' },
  { name: 'Flash Red', hex: '#c81f25' },
  { name: 'Shadow Blue', hex: '#1c3e6e' },
  { name: 'Candy White', hex: '#eaece6' },
  { name: 'Sunflower', hex: '#e2b228' },
];

export const RALLY_SWATCHES: PaintSwatch[] = [
  { name: 'Entebbe Blue', hex: '#124bdb' },
  { name: 'Ember Red', hex: '#d82b1d' },
  { name: 'Ivory Cream', hex: '#f4edd3' },
  { name: 'Forest Green', hex: '#145338' },
  { name: 'Graphite', hex: '#282d35' },
  { name: 'Laterite Gold', hex: '#d88b26' },
];

export const RIM_HEX: Record<RimTone, string> = {
  silver: '#c6ccd4',
  black: '#1c1f24',
  gold: '#e3ac42',
  white: '#edeff2',
};

export function finishMaterialParams(finish: PaintFinish) {
  if (finish === 'matte') {
    return {
      metalness: 0.08,
      roughness: 0.62,
      clearcoat: 0.08,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.75,
    };
  }
  if (finish === 'metallic') {
    return {
      metalness: 0.62,
      roughness: 0.21,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 2.35,
    };
  }
  // gloss
  return {
    metalness: 0.26,
    roughness: 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.085,
    envMapIntensity: 1.85,
  };
}

export function defaultCustomization(carId: number, defaultPaint: string): CarCustomization {
  return {
    paint: carId === 3 ? '#c2c9d1' : defaultPaint,
    finish: carId === 3 ? 'metallic' : 'gloss',
    rim: carId === 0 ? 'gold' : 'silver',
    plate: carId === 3 ? 'EBB 106' : `EBB 0${carId + 1}`,
  };
}

export function sanitizePlate(raw: string, fallback: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 9);
  return clean || fallback;
}

const STORAGE_PREFIX = 'entebbe.rally.custom.v2.';

export function loadCustomization(
  carId: number,
  defaultPaint: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
): CarCustomization {
  const fallback = defaultCustomization(carId, defaultPaint);
  if (!storage) return fallback;
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_PREFIX + carId) || 'null') as Partial<CarCustomization> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const paint =
      typeof parsed.paint === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.paint)
        ? parsed.paint
        : fallback.paint;
    const finish: PaintFinish =
      parsed.finish === 'gloss' || parsed.finish === 'metallic' || parsed.finish === 'matte'
        ? parsed.finish
        : fallback.finish;
    const rim: RimTone =
      parsed.rim === 'silver' || parsed.rim === 'black' || parsed.rim === 'gold' || parsed.rim === 'white'
        ? parsed.rim
        : fallback.rim;
    const plate =
      typeof parsed.plate === 'string' ? sanitizePlate(parsed.plate, fallback.plate) : fallback.plate;
    return { paint, finish, rim, plate };
  } catch {
    return fallback;
  }
}

export function saveCustomization(
  carId: number,
  custom: CarCustomization,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_PREFIX + carId, JSON.stringify(custom));
  } catch {
    // ignore storage quota errors
  }
}
