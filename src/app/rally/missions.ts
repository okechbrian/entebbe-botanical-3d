export type DispatchWaypoint = {
  x: number;
  z: number;
  label: string;
};

export type DispatchJob = {
  id: string;
  title: string;
  subtitle: string;
  pickup: DispatchWaypoint;
  dropoff: DispatchWaypoint;
  fareUgx: number;
};

export const DISPATCH_JOBS: DispatchJob[] = [
  {
    id: 'gardens-victoria',
    title: 'Botanical Gate → Victoria Mall',
    subtitle: 'Special-hire transfer up Berkeley Rd to Carrefour & Victoria Mall',
    pickup: { x: 1514.35, z: -880.68, label: 'Botanical Gardens Gate' },
    dropoff: { x: 1544, z: -1118, label: 'Victoria Mall · Berkeley Rd' },
    fareUgx: 15000,
  },
  {
    id: 'mall-craft',
    title: 'Victoria Mall → Craft Village',
    subtitle: 'Carry shoppers south along Circular & Kampala Rd',
    pickup: { x: 1544, z: -1118, label: 'Victoria Mall · Berkeley Rd' },
    dropoff: { x: 1255, z: -595, label: 'Entebbe Craft Village' },
    fareUgx: 18000,
  },
  {
    id: 'imperial-kitooro',
    title: 'Imperial Mall → Kitooro Taxi Park',
    subtitle: 'Descend Entebbe Hill into Kitooro Market & Taxi Park',
    pickup: { x: 1308, z: -395, label: 'Imperial Mall' },
    dropoff: { x: -20, z: -184, label: 'Kitooro Taxi Park' },
    fareUgx: 20000,
  },
  {
    id: 'kitooro-ferry',
    title: 'Kitooro Park → Nakiwogo Ferry',
    subtitle: 'Express Ssese Islands ferry run via Kiwafu & Nakiwogo Rd',
    pickup: { x: -20, z: -184, label: 'Kitooro Taxi Park' },
    dropoff: { x: -1410, z: -2804, label: 'Nakiwogo Ferry Terminal' },
    fareUgx: 35000,
  },
];

export type DispatchState = {
  activeJobIndex: number;
  stage: 'idle' | 'pickup' | 'dropoff';
  completedCount: number;
  totalEarningsUgx: number;
  banner: string | null;
  bannerTimer: number;
};

export function createDispatchState(): DispatchState {
  return {
    activeJobIndex: -1,
    stage: 'idle',
    completedCount: 0,
    totalEarningsUgx: 0,
    banner: null,
    bannerTimer: 0,
  };
}

export function startNextDispatch(
  state: DispatchState,
  playerX: number,
  playerZ: number,
): DispatchState {
  const nextIndex = (state.activeJobIndex + 1) % DISPATCH_JOBS.length;
  const job = DISPATCH_JOBS[nextIndex];
  const nearPickup = Math.hypot(playerX - job.pickup.x, playerZ - job.pickup.z) < 75;
  state.activeJobIndex = nextIndex;
  state.stage = nearPickup ? 'dropoff' : 'pickup';
  state.banner = nearPickup
    ? `Passenger aboard · Drop at ${job.dropoff.label} (UGX ${job.fareUgx.toLocaleString()})`
    : `Dispatch accepted · Pick up at ${job.pickup.label}`;
  state.bannerTimer = 4.2;
  return state;
}

export function cancelDispatch(state: DispatchState): DispatchState {
  state.stage = 'idle';
  state.banner = 'Dispatch cancelled · Free roam';
  state.bannerTimer = 2.4;
  return state;
}

export function activeDispatchTarget(state: DispatchState) {
  if (state.stage === 'idle' || state.activeJobIndex < 0) return null;
  const job = DISPATCH_JOBS[state.activeJobIndex];
  if (!job) return null;
  const wp = state.stage === 'pickup' ? job.pickup : job.dropoff;
  return {
    ...wp,
    stage: state.stage,
    fareUgx: job.fareUgx,
    jobTitle: job.title,
  };
}

export function stepDispatch(
  state: DispatchState,
  playerX: number,
  playerZ: number,
  playerSpeed: number,
  dt: number,
): boolean {
  let changed = false;
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer === 0 && state.banner) {
      state.banner = null;
      changed = true;
    }
  }
  const target = activeDispatchTarget(state);
  if (!target) return changed;

  const dist = Math.hypot(playerX - target.x, playerZ - target.z);
  const arrived = dist < 17 || (dist < 26 && playerSpeed < 11);
  if (!arrived) return changed;

  const job = DISPATCH_JOBS[state.activeJobIndex];
  if (state.stage === 'pickup') {
    state.stage = 'dropoff';
    state.banner = `Passenger aboard · Head to ${job.dropoff.label} (UGX ${job.fareUgx.toLocaleString()})`;
    state.bannerTimer = 4.5;
    return true;
  }

  state.stage = 'idle';
  state.completedCount += 1;
  state.totalEarningsUgx += job.fareUgx;
  state.banner = `Fare complete · +UGX ${job.fareUgx.toLocaleString()}!`;
  state.bannerTimer = 5.0;
  return true;
}
