import {
  advanceMissions,
  loadMissionProgress,
  saveMissionProgress,
} from '../../runner/missions';
import { newCallout, type GardenSliceCreator, type RunnerSlice } from './types';

const INITIAL_MISSIONS = loadMissionProgress();

export const createRunnerSlice: GardenSliceCreator<RunnerSlice> = (set, get) => ({
  mode: 'tour',
  runnerState: 'ready',
  runnerSpeed: 14.5,
  distanceMeters: 0,
  seedsCollected: 0,
  comboStreak: 0,
  comboMultiplier: 1,
  bonusPoints: 0,
  wildlifeDodges: 0,
  stuntsCount: 0,
  specimensCollected: 0,
  chaserRemaining: 0,
  cameraShake: 0,
  calloutFeed: [],
  rankLevel: INITIAL_MISSIONS.rankLevel,
  rankTitle: INITIAL_MISSIONS.rankTitle,
  missions: INITIAL_MISSIONS.missions,
  discoveredSpecimens: INITIAL_MISSIONS.discoveredSpecimens,
  score: 0,
  highScore:
    typeof window !== 'undefined'
      ? Number(window.localStorage.getItem('ebg_high_score') || '0')
      : 0,
  crashReason: null,
  magnetRemaining: 0,
  shieldRemaining: 0,
  surgeRemaining: 0,
  bonusToast: null,

  setMode: (mode) =>
    set((s) => ({
      mode,
      tourControlMode: mode === 'runner' ? 'auto_trail' : s.tourControlMode,
      isSeated: mode === 'runner' ? false : s.isSeated,
      seatedBenchId: mode === 'runner' ? null : s.seatedBenchId,
      activeInteraction: mode === 'runner' ? null : s.activeInteraction,
      gpsMode: mode === 'runner' ? 'off' : s.gpsMode,
      isPaused: false,
      lane: 0,
      queuedTurn: null,
      runnerState: mode === 'runner' ? 'playing' : s.runnerState,
      runnerSpeed: mode === 'runner' ? 14.5 : s.runnerSpeed,
      distanceMeters: mode === 'runner' ? 0 : s.distanceMeters,
      seedsCollected: mode === 'runner' ? 0 : s.seedsCollected,
      comboStreak: mode === 'runner' ? 0 : s.comboStreak,
      comboMultiplier: mode === 'runner' ? 1 : s.comboMultiplier,
      bonusPoints: mode === 'runner' ? 0 : s.bonusPoints,
      wildlifeDodges: mode === 'runner' ? 0 : s.wildlifeDodges,
      stuntsCount: mode === 'runner' ? 0 : s.stuntsCount,
      specimensCollected: mode === 'runner' ? 0 : s.specimensCollected,
      chaserRemaining: mode === 'runner' ? 4.5 : 0,
      cameraShake: 0,
      calloutFeed:
        mode === 'runner'
          ? [{ ...newCallout(), text: '🐒 VERVET TROOP ON YOUR HEELS — SPRINT!', tone: 'gold' }]
          : [],
      score: mode === 'runner' ? 0 : s.score,
      magnetRemaining: 0,
      shieldRemaining: 0,
      surgeRemaining: 0,
      bonusToast: null,
      crashReason: null,
    })),

  startRunner: () =>
    set((s) => ({
      mode: 'runner',
      gpsMode: 'off',
      gpsStatus: 'idle',
      gpsMessage: null,
      gpsArrived: false,
      runnerState: 'playing',
      runnerSpeed: 14.5,
      distanceMeters: 0,
      seedsCollected: 0,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusPoints: 0,
      wildlifeDodges: 0,
      stuntsCount: 0,
      specimensCollected: 0,
      chaserRemaining: 4.5,
      cameraShake: 0,
      calloutFeed: [{ ...newCallout(), text: '🐒 VERVET TROOP CHASE — GO!', tone: 'gold' }],
      score: 0,
      crashReason: null,
      lane: 0,
      queuedTurn: null,
      magnetRemaining: 0,
      shieldRemaining: 0,
      surgeRemaining: 0,
      bonusToast: null,
      isPaused: false,
      progress: s.forward ? 0.04 : 0.96,
    })),

  pushCallout: (text, tone = 'gold') =>
    set((s) => ({
      calloutFeed: [...s.calloutFeed.slice(-3), { ...newCallout(), text, tone }],
    })),

  reportMissionProgress: (metric, amount, isAbsoluteMax = false) =>
    set((s) => {
      const { next, justCompleted, rankedUp } = advanceMissions(
        {
          completedCount: (s.rankLevel - 1) * 3,
          rankLevel: s.rankLevel,
          rankTitle: s.rankTitle,
          missions: s.missions,
          discoveredSpecimens: s.discoveredSpecimens,
        },
        metric,
        amount,
        isAbsoluteMax
      );
      if (justCompleted.length === 0) {
        return { missions: next.missions };
      }
      const rewardSum = justCompleted.reduce((acc, m) => acc + m.rewardPoints, 0);
      const bonusPoints = s.bonusPoints + rewardSum;
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      const label = rankedUp
        ? `🏆 RANK UP: ${next.rankTitle}! +${rewardSum}`
        : `🏆 MISSION COMPLETE! +${rewardSum}`;
      return {
        rankLevel: next.rankLevel,
        rankTitle: next.rankTitle,
        missions: next.missions,
        bonusPoints,
        score,
        highScore,
        bonusToast: label,
        calloutFeed: [...s.calloutFeed.slice(-3), { ...newCallout(), text: label, tone: 'emerald' }],
      };
    }),

  recordStunt: (points, label) => {
    set((s) => {
      const comboStreak = s.comboStreak + 1;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const rankBonus = 1 + (s.rankLevel - 1) * 0.15;
      const gained = Math.round(points * comboMultiplier * rankBonus);
      const bonusPoints = s.bonusPoints + gained;
      const stuntsCount = s.stuntsCount + 1;
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return {
        comboStreak,
        comboMultiplier,
        bonusPoints,
        stuntsCount,
        score,
        highScore,
        calloutFeed: [
          ...s.calloutFeed.slice(-3),
          { ...newCallout(), text: `${label} +${gained}`, tone: 'sky' },
        ],
      };
    });
    get().reportMissionProgress('stunts', 1);
    get().reportMissionProgress('streak', get().comboMultiplier, true);
  },

  collectRareSpecimen: (specimenId, specimenName) => {
    set((s) => {
      const comboStreak = s.comboStreak + 3;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const gained = 200 * comboMultiplier;
      const bonusPoints = s.bonusPoints + gained;
      const specimensCollected = s.specimensCollected + 1;
      const discovered = s.discoveredSpecimens.includes(specimenId)
        ? s.discoveredSpecimens
        : [...s.discoveredSpecimens, specimenId];
      saveMissionProgress({
        completedCount: (s.rankLevel - 1) * 3,
        rankLevel: s.rankLevel,
        rankTitle: s.rankTitle,
        missions: s.missions,
        discoveredSpecimens: discovered,
      });
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      const text = `💎 ${specimenName} +${gained}!`;
      return {
        comboStreak,
        comboMultiplier,
        bonusPoints,
        specimensCollected,
        discoveredSpecimens: discovered,
        score,
        highScore,
        bonusToast: text,
        calloutFeed: [...s.calloutFeed.slice(-3), { ...newCallout(), text, tone: 'emerald' }],
      };
    });
    get().reportMissionProgress('specimens', 1);
    get().reportMissionProgress('streak', get().comboMultiplier, true);
  },

  triggerStumble: (warningText) => {
    const s = get();
    if (s.chaserRemaining > 0.4) {
      get().crashRunner(
        'Stumbled twice while the cheeky Vervet Monkey troop was right on your heels!'
      );
      return 'caught';
    }
    set({
      chaserRemaining: 6.5,
      cameraShake: 0.65,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusToast: warningText,
      calloutFeed: [
        ...s.calloutFeed.slice(-3),
        { ...newCallout(), text: '⚠️ STUMBLED! VERVET TROOP CLOSING IN!', tone: 'rose' },
      ],
    });
    return 'stumbled';
  },

  addSeedPickup: () => {
    set((s) => {
      const seedsCollected = s.seedsCollected + 1;
      const comboStreak = s.comboStreak + 1;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const surgeMult = s.surgeRemaining > 0 ? 1.5 : 1;
      const rankMult = 1 + (s.rankLevel - 1) * 0.1;
      const seedValue = Math.round(25 * comboMultiplier * surgeMult * rankMult);
      const extraBonus = seedValue - 25;
      const bonusPoints = s.bonusPoints + extraBonus;
      const score = Math.floor(s.distanceMeters) + seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      const isMilestone = comboStreak > 0 && comboStreak % 6 === 0 && comboMultiplier <= 5;
      const milestoneToast = isMilestone ? `${comboMultiplier}x Combo Streak!` : s.bonusToast;
      const nextFeed = isMilestone
        ? [
            ...s.calloutFeed.slice(-3),
            {
              ...newCallout(),
              text: `🔥 ${comboMultiplier}x COMBO STREAK!`,
              tone: 'gold' as const,
            },
          ]
        : s.calloutFeed;
      return {
        seedsCollected,
        comboStreak,
        comboMultiplier,
        bonusPoints,
        score,
        highScore,
        bonusToast: milestoneToast,
        calloutFeed: nextFeed,
      };
    });
    get().reportMissionProgress('seeds', 1);
    get().reportMissionProgress('streak', get().comboMultiplier, true);
  },

  addBonus: (points, toast, isWildlifeDodge = false) =>
    set((s) => {
      const comboStreak = s.comboStreak + 2;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const scaledPoints = Math.round(points * comboMultiplier);
      const bonusPoints = s.bonusPoints + scaledPoints;
      const wildlifeDodges = s.wildlifeDodges + (isWildlifeDodge ? 1 : 0);
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return {
        comboStreak,
        comboMultiplier,
        bonusPoints,
        wildlifeDodges,
        score,
        highScore,
        bonusToast: comboMultiplier > 1 ? `${toast} (${comboMultiplier}x)` : toast,
      };
    }),

  activatePowerUp: (kind) =>
    set(() => {
      if (kind === 'magnet') {
        return { magnetRemaining: 8, bonusToast: 'Pollen Magnet Active (8s)!' };
      }
      if (kind === 'shield') {
        return { shieldRemaining: 10, bonusToast: 'Canopy Shield Active (10s)!' };
      }
      return { surgeRemaining: 4.5, bonusToast: 'Tarzan Liana Surge (1.5x Score)!' };
    }),

  consumeShieldHit: () =>
    set({
      shieldRemaining: 0,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusToast: 'Canopy Shield Absorbed Impact!',
    }),

  tickPowerUps: (dt) =>
    set((s) => {
      if (s.isPaused) return s;
      if (
        s.calloutFeed.length === 0 &&
        s.magnetRemaining <= 0 &&
        s.shieldRemaining <= 0 &&
        s.surgeRemaining <= 0 &&
        s.chaserRemaining <= 0 &&
        s.cameraShake <= 0
      ) {
        return s;
      }
      // Expire even while a junction owns the message area. Pause freezes this clock.
      const calloutFeed = s.calloutFeed.length
        ? s.calloutFeed.filter(item => item.remaining > dt)
          .map(item => ({ ...item, remaining: item.remaining - dt }))
        : s.calloutFeed;
      const prevChaser = s.chaserRemaining;
      const nextChaser = Math.max(0, s.chaserRemaining - dt);
      const outran = prevChaser > 0 && nextChaser === 0 && s.distanceMeters > 55;
      return {
        calloutFeed,
        magnetRemaining: Math.max(0, s.magnetRemaining - dt),
        shieldRemaining: Math.max(0, s.shieldRemaining - dt),
        surgeRemaining: Math.max(0, s.surgeRemaining - dt),
        chaserRemaining: nextChaser,
        cameraShake: Math.max(0, s.cameraShake - dt * 1.8),
        ...(outran
          ? {
              bonusPoints: s.bonusPoints + 100,
              score: s.score + 100,
              calloutFeed: [
                ...calloutFeed.slice(-3),
                { ...newCallout(), text: '🐒 OUTRAN VERVET TROOP! +100', tone: 'emerald' as const },
              ],
            }
          : {}),
      };
    }),

  addRunnerDistance: (meters, speed) =>
    set((s) => {
      const distanceMeters = s.distanceMeters + meters;
      const score = Math.floor(distanceMeters) + s.seedsCollected * 25 + s.bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return { distanceMeters, runnerSpeed: speed, score, highScore };
    }),

  crashRunner: (crashReason) =>
    set((s) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('ebg_high_score', String(s.highScore));
      }
      return {
        runnerState: 'crashed',
        crashReason,
        comboStreak: 0,
        comboMultiplier: 1,
        chaserRemaining: 0,
        cameraShake: 0.75,
        magnetRemaining: 0,
        shieldRemaining: 0,
        surgeRemaining: 0,
      };
    }),
});
