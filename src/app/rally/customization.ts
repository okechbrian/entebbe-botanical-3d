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
  { name: 'Reflex Silver', hex: '#c2c9d1' },
  { name: 'Black Magic', hex: '#1c2129' },
  { name: 'Flash Red', hex: '#c81f25' },
  { name: 'Shadow Blue', hex: '#1c3e6e' },
  { name: 'Candy White', hex: '#eaece6' },
  { name: 'Sunflower', hex: '#e2b228' },
];

export const UGANDA_SWATCHES: PaintSwatch[] = [
  { name: 'Pearl White', hex: '#f0f1ec' },
  { name: 'Silver Metallic', hex: '#c9cfd4' },
  { name: 'Champagne Gold', hex: '#c8beaa' },
  { name: 'Obsidian Black', hex: '#1a1e24' },
  { name: 'WR Blue Mica', hex: '#1646a8' },
  { name: 'Spruce Green', hex: '#184231' },
];

export const HIACE_SWATCHES: PaintSwatch[] = [
  { name: 'Kampala Taxi White', hex: '#f2f3ee' },
  { name: 'Silver Drone', hex: '#c5ccd3' },
  { name: 'Pearl Shuttle', hex: '#eae9e2' },
  { name: 'Obsidian Executive', hex: '#1b1f26' },
  { name: 'Safari Sand', hex: '#c6b595' },
  { name: 'Midnight Blue', hex: '#172e54' },
];

export function carSwatches(carId: number): PaintSwatch[] {
  if (carId === 0) return POLO_SWATCHES;
  if (carId === 4) return HIACE_SWATCHES;
  return UGANDA_SWATCHES;
}

export const RIM_HEX: Record<RimTone, string> = {
  silver: '#c6ccd4',
  black: '#1c1f24',
  gold: '#e3ac42',
  white: '#edeff2',
};

const CAR_DEFAULTS: Record<number, { finish: PaintFinish; rim: RimTone; plate: string; slug: string }> = {
  0: { finish: 'metallic', rim: 'silver', plate: 'A 906 BBV', slug: 'polo-9n3' },
  1: { finish: 'gloss', rim: 'silver', plate: 'UAT 418K', slug: 'premio-t260' },
  2: { finish: 'metallic', rim: 'gold', plate: 'UBA 555X', slug: 'forester-sg5' },
  3: { finish: 'gloss', rim: 'silver', plate: 'UAZ 240G', slug: 'harrier-xu30' },
  4: { finish: 'gloss', rim: 'silver', plate: 'UBH 814T', slug: 'hiace-h200' },
  5: { finish: 'metallic', rim: 'silver', plate: 'UAM 120P', slug: 'prado-j120' },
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
  const meta = CAR_DEFAULTS[carId] ?? {
    finish: 'gloss' as PaintFinish,
    rim: 'silver' as RimTone,
    plate: `UBA 0${carId + 1}K`,
    slug: `car-${carId}`,
  };
  return {
    paint: defaultPaint,
    finish: meta.finish,
    rim: meta.rim,
    plate: meta.plate,
  };
}

export function sanitizePlate(raw: string, fallback: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 9);
  return clean || fallback;
}

const STORAGE_PREFIX = 'entebbe.rally.custom.v4.';

function storageKey(carId: number): string {
  return STORAGE_PREFIX + (CAR_DEFAULTS[carId]?.slug ?? carId);
}

export function loadCustomization(
  carId: number,
  defaultPaint: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
): CarCustomization {
  const fallback = defaultCustomization(carId, defaultPaint);
  if (!storage) return fallback;
  try {
    const parsed = JSON.parse(storage.getItem(storageKey(carId)) || 'null') as Partial<CarCustomization> | null;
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
    storage.setItem(storageKey(carId), JSON.stringify(custom));
  } catch {
    // ignore storage quota errors
  }
}
