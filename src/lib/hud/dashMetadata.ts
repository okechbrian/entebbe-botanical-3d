export interface DashMetadata {
  runnerHighScore: number;
  rallyBestTimeSec: number | null;
  rallyBestLabel: string | null;
  adventureDiscoveries: number;
}

export function formatRallyClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const totalTenths = Math.round(seconds * 10);
  const tenths = totalTenths % 10;
  const whole = Math.floor(totalTenths / 10);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function readDashMetadata(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): DashMetadata {
  const empty: DashMetadata = {
    runnerHighScore: 0,
    rallyBestTimeSec: null,
    rallyBestLabel: null,
    adventureDiscoveries: 0,
  };
  if (!storage) return empty;

  let runnerHighScore = 0;
  let rallyBestTimeSec: number | null = null;
  let adventureDiscoveries = 0;

  try {
    const rawHigh = Number(storage.getItem('ebg_high_score') || '0');
    if (Number.isFinite(rawHigh) && rawHigh > 0) {
      runnerHighScore = Math.floor(rawHigh);
    }
  } catch {
    // ignore storage errors
  }

  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k) continue;
      if (k.startsWith('entebbe.rally.v7.') || k.startsWith('entebbe.rally.v8.')) {
        const parsed = JSON.parse(storage.getItem(k) || 'null') as { time?: unknown } | null;
        if (parsed && typeof parsed.time === 'number' && Number.isFinite(parsed.time) && parsed.time > 0) {
          if (rallyBestTimeSec === null || parsed.time < rallyBestTimeSec) {
            rallyBestTimeSec = parsed.time;
          }
        }
      }
    }
  } catch {
    // ignore malformed rally entries
  }

  try {
    const bookRaw = storage.getItem('entebbe.fieldbook.v1');
    if (bookRaw) {
      const parsed = JSON.parse(bookRaw) as unknown;
      if (Array.isArray(parsed)) {
        adventureDiscoveries = Math.max(adventureDiscoveries, parsed.length);
      } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { pages?: unknown }).pages)) {
        adventureDiscoveries = Math.max(
          adventureDiscoveries,
          ((parsed as { pages: unknown[] }).pages).length
        );
      }
    }
    const photoRaw = storage.getItem('entebbe.white-flash.3d.v1');
    if (photoRaw) {
      const parsed = JSON.parse(photoRaw) as Record<string, unknown> | null;
      if (parsed && typeof parsed === 'object') {
        adventureDiscoveries = Math.max(adventureDiscoveries, Object.keys(parsed).length);
      }
    }
  } catch {
    // ignore malformed adventure entries
  }

  return {
    runnerHighScore,
    rallyBestTimeSec,
    rallyBestLabel: rallyBestTimeSec !== null ? formatRallyClock(rallyBestTimeSec) : null,
    adventureDiscoveries,
  };
}
