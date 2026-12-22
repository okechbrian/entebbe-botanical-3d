export type MissionMetric =
  | 'seeds'
  | 'stunts'
  | 'distance'
  | 'specimens'
  | 'streak'
  | 'monkeys';

export interface FieldMission {
  id: string;
  title: string;
  metric: MissionMetric;
  target: number;
  progress: number;
  rewardPoints: number;
  completed: boolean;
}

export interface MissionProgressState {
  completedCount: number;
  rankLevel: number;
  rankTitle: string;
  missions: FieldMission[];
  discoveredSpecimens: string[];
}

export const RARE_SPECIMENS = [
  {
    id: 'hevea_pod',
    name: '1898 Hevea Rubber Seed Pod',
    zone: 'Arboretum Trial Plot',
  },
  {
    id: 'robusta_cherry',
    name: 'Wild Lake Victoria Robusta Cherry',
    zone: 'Indigenous Coffee Germplasm',
  },
  {
    id: 'prunus_bark',
    name: 'Prunus Africana Medicinal Bark',
    zone: 'Living Pharmacy Plot',
  },
  {
    id: 'tarzan_orchid',
    name: 'Epiphytic Tarzan Canopy Orchid',
    zone: '1940s Rainforest Grove',
  },
  {
    id: 'cannonball_bloom',
    name: 'Couroupita Cannonball Blossom',
    zone: 'Palm & Arboretum Walk',
  },
] as const;

const RANK_TITLES = [
  'Field Trainee',
  'Trail Botanist',
  'Canopy Warden',
  'Lakeshore Naturalist',
  '1898 Chief Curator',
];

const MISSION_TEMPLATES: Omit<FieldMission, 'id' | 'progress' | 'completed'>[] = [
  {
    title: 'Collect 18 Golden Fig Seeds',
    metric: 'seeds',
    target: 18,
    rewardPoints: 150,
  },
  {
    title: 'Land 3 Vaults, Slides, or Close Calls',
    metric: 'stunts',
    target: 3,
    rewardPoints: 180,
  },
  {
    title: 'Recover 1 Rare Botanical Specimen',
    metric: 'specimens',
    target: 1,
    rewardPoints: 220,
  },
  {
    title: 'Reach a 3x Combo Streak',
    metric: 'streak',
    target: 3,
    rewardPoints: 160,
  },
  {
    title: 'Sprint 160m Across the Gardens',
    metric: 'distance',
    target: 160,
    rewardPoints: 175,
  },
  {
    title: 'Dodge or Outrun 2 Vervet Troops',
    metric: 'monkeys',
    target: 2,
    rewardPoints: 200,
  },
];

export function getRankTitle(level: number): string {
  return RANK_TITLES[Math.min(RANK_TITLES.length - 1, Math.max(0, level - 1))];
}

export function buildMissionTrio(tierOffset: number): FieldMission[] {
  const scale = 1 + Math.floor(tierOffset / 3) * 0.25;
  return [0, 1, 2].map((slot) => {
    const tpl = MISSION_TEMPLATES[(tierOffset + slot) % MISSION_TEMPLATES.length];
    const scaledTarget =
      tpl.metric === 'streak'
        ? Math.min(5, tpl.target + Math.floor(tierOffset / 6))
        : tpl.metric === 'specimens'
          ? Math.min(3, tpl.target + Math.floor(tierOffset / 6))
          : Math.round(tpl.target * scale);
    const title = tpl.title.replace(/\d+/, String(scaledTarget));
    return {
      id: `m-${tierOffset}-${slot}-${tpl.metric}`,
      title,
      metric: tpl.metric,
      target: scaledTarget,
      progress: 0,
      rewardPoints: tpl.rewardPoints,
      completed: false,
    };
  });
}

const STORAGE_KEY = 'ebg_ranger_missions_v1';

export function loadMissionProgress(): MissionProgressState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MissionProgressState;
        if (Array.isArray(parsed.missions) && parsed.missions.length === 3) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupt storage
    }
  }
  return {
    completedCount: 0,
    rankLevel: 1,
    rankTitle: getRankTitle(1),
    missions: buildMissionTrio(0),
    discoveredSpecimens: [],
  };
}

export function saveMissionProgress(state: MissionProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function advanceMissions(
  prev: MissionProgressState,
  metric: MissionMetric,
  amount: number,
  isAbsoluteMax = false
): {
  next: MissionProgressState;
  justCompleted: FieldMission[];
  rankedUp: boolean;
} {
  let changed = false;
  const justCompleted: FieldMission[] = [];

  const updated = prev.missions.map((m) => {
    if (m.completed || m.metric !== metric) return m;
    const nextProg = isAbsoluteMax
      ? Math.min(m.target, Math.max(m.progress, amount))
      : Math.min(m.target, m.progress + amount);
    if (nextProg === m.progress) return m;
    changed = true;
    const completed = nextProg >= m.target;
    const nextMission = { ...m, progress: nextProg, completed };
    if (completed) justCompleted.push(nextMission);
    return nextMission;
  });

  if (!changed) {
    return { next: prev, justCompleted: [], rankedUp: false };
  }

  const completedCount = prev.completedCount + justCompleted.length;
  const rankLevel = Math.min(5, 1 + Math.floor(completedCount / 3));
  const rankedUp = rankLevel > prev.rankLevel;

  // When all 3 missions in the trio finish, deal a fresh trio immediately!
  const allDone = updated.every((m) => m.completed);
  const finalMissions = allDone ? buildMissionTrio(completedCount) : updated;

  const next: MissionProgressState = {
    ...prev,
    completedCount,
    rankLevel,
    rankTitle: getRankTitle(rankLevel),
    missions: finalMissions,
  };
  saveMissionProgress(next);
  return { next, justCompleted, rankedUp };
}
