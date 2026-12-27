export type RallyCourse = 'Circuit' | 'Stage';

export interface RallyTimeEntry {
  id: string;
  name: string;
  course: RallyCourse;
  car: string;
  conditions: string;
  timeSeconds: number;
  penaltySeconds: number;
  createdAt: string;
}

export type RallyTimeSubmission = Pick<
  RallyTimeEntry,
  'name' | 'course' | 'car' | 'conditions' | 'timeSeconds' | 'penaltySeconds'
>;

export function parseRallySubmission(body: unknown): RallyTimeSubmission {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Invalid rally submission');
  }
  const v = body as Record<string, unknown>;
  const course = v.course;
  if (course !== 'Circuit' && course !== 'Stage') {
    throw new Error('Invalid rally course');
  }
  if (
    typeof v.timeSeconds !== 'number' ||
    !Number.isFinite(v.timeSeconds) ||
    v.timeSeconds <= 0 ||
    v.timeSeconds >= 36000
  ) {
    throw new Error('Invalid rally time');
  }
  const penalty =
    v.penaltySeconds === undefined
      ? 0
      : typeof v.penaltySeconds === 'number' &&
          Number.isSafeInteger(v.penaltySeconds) &&
          v.penaltySeconds >= 0
        ? v.penaltySeconds
        : -1;
  if (penalty < 0) throw new Error('Invalid penalty');
  if (
    (v.name !== undefined && typeof v.name !== 'string') ||
    (v.car !== undefined && typeof v.car !== 'string') ||
    (v.conditions !== undefined && typeof v.conditions !== 'string')
  ) {
    throw new Error('Invalid string fields');
  }
  return {
    name: String(v.name ?? 'Rally Driver').trim().slice(0, 24) || 'Driver',
    course,
    car: String(v.car ?? 'Rally Car').trim().slice(0, 32) || 'Rally Car',
    conditions: String(v.conditions ?? 'Clear').trim().slice(0, 32) || 'Clear',
    timeSeconds: Number(v.timeSeconds.toFixed(3)),
    penaltySeconds: penalty,
  };
}

export function rankRallyTimes(entries: RallyTimeEntry[], limit = 15): RallyTimeEntry[] {
  return [...entries]
    .sort(
      (a, b) =>
        a.timeSeconds - b.timeSeconds ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id)
    )
    .slice(0, limit);
}
