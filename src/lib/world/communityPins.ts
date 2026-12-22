export type CommunityPinKind =
  | 'wildlife'
  | 'bird'
  | 'mud_hazard'
  | 'flood_alert'
  | 'shelter';

export interface CommunityFieldPin {
  id: string;
  kind: CommunityPinKind;
  label: string;
  note: string;
  author: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
  createdAt: number;
  expiresAt: number;
}

export const PIN_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours fresh field-report window

export const PIN_KIND_META: Record<
  CommunityPinKind,
  { title: string; icon: string; color: string; defaultNote: string }
> = {
  wildlife: {
    title: 'Wildlife Sighting',
    icon: '🐒',
    color: '#fbbf24',
    defaultNote: 'Colobus or Vervet troop spotted nearby in canopy!',
  },
  bird: {
    title: 'Rare Bird Perched',
    icon: '🦅',
    color: '#38bdf8',
    defaultNote: 'Great Blue Turaco, Hornbill, or Pied Kingfisher spotted here.',
  },
  mud_hazard: {
    title: 'Deep Mud / Fallen Branch',
    icon: '💧',
    color: '#fb923c',
    defaultNote: 'Slippery laterite clay or standing puddle — watch footing.',
  },
  flood_alert: {
    title: 'Shoreline Flooding',
    icon: '🌊',
    color: '#f43f5e',
    defaultNote: 'High Lake Victoria water over footpath — take high-ground detour.',
  },
  shelter: {
    title: 'Dry Shelter / Open Banda',
    icon: '⛱️',
    color: '#34d399',
    defaultNote: 'Dry roofed shelter available here during passing showers.',
  },
};

export function createCommunityPin(input: {
  kind: CommunityPinKind;
  author: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
  note?: string;
  now?: number;
}): CommunityFieldPin {
  const now = input.now ?? Date.now();
  const meta = PIN_KIND_META[input.kind];
  const cleanNote = (input.note ?? '').trim().slice(0, 90) || meta.defaultNote;
  return {
    id: `pin-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    kind: input.kind,
    label: `${meta.icon} ${meta.title}`,
    note: cleanNote,
    author: input.author.trim().slice(0, 20) || 'Explorer',
    x: Number(input.x.toFixed(2)),
    z: Number(input.z.toFixed(2)),
    lat: Number(input.lat.toFixed(6)),
    lon: Number(input.lon.toFixed(6)),
    createdAt: now,
    expiresAt: now + PIN_TTL_MS,
  };
}

export function pruneAndMergePins(
  existing: CommunityFieldPin[],
  incoming: CommunityFieldPin[],
  now = Date.now()
): CommunityFieldPin[] {
  const byId = new Map<string, CommunityFieldPin>();
  for (const pin of [...existing, ...incoming]) {
    if (!pin || typeof pin.id !== 'string' || pin.expiresAt <= now) continue;
    byId.set(pin.id, pin);
  }
  return Array.from(byId.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30);
}

export function formatRelativeAge(createdAt: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - createdAt) / 1000));
  if (diffSec < 45) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

const STORAGE_KEY = 'ebg_community_pins_v1';

export function loadCachedCommunityPins(now = Date.now()): CommunityFieldPin[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CommunityFieldPin[];
    return Array.isArray(parsed) ? pruneAndMergePins([], parsed, now) : [];
  } catch {
    return [];
  }
}

export function saveCachedCommunityPins(pins: CommunityFieldPin[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pins.slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}
