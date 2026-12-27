import { describe, expect, it } from 'vitest';
import { formatRallyClock, readDashMetadata } from '@/lib/hud/dashMetadata';

function mockStorage(entries: Record<string, string>) {
  const keys = Object.keys(entries);
  return {
    get length() {
      return keys.length;
    },
    key: (index: number) => keys[index] ?? null,
    getItem: (key: string) => (key in entries ? entries[key] : null),
  };
}

describe('dashMetadata', () => {
  it('formats rally clock cleanly and handles invalid values', () => {
    expect(formatRallyClock(0)).toBe('0:00.0');
    expect(formatRallyClock(65.44)).toBe('1:05.4');
    expect(formatRallyClock(125.96)).toBe('2:06.0');
    expect(formatRallyClock(-5)).toBe('--:--.-');
    expect(formatRallyClock(Number.NaN)).toBe('--:--.-');
  });

  it('returns empty metadata when storage is null or empty', () => {
    expect(readDashMetadata(null)).toEqual({
      runnerHighScore: 0,
      rallyBestTimeSec: null,
      rallyBestLabel: null,
      adventureDiscoveries: 0,
    });
    expect(readDashMetadata(mockStorage({}))).toEqual({
      runnerHighScore: 0,
      rallyBestTimeSec: null,
      rallyBestLabel: null,
      adventureDiscoveries: 0,
    });
  });

  it('extracts runner high score, fastest rally time across v7/v8, and adventure discoveries', () => {
    const store = mockStorage({
      ebg_high_score: '4820',
      'entebbe.rally.v7.0.Circuit.0': JSON.stringify({ time: 118.4, trace: [] }),
      'entebbe.rally.v8.0.Stage.3': JSON.stringify({ time: 94.2, trace: [] }),
      'entebbe.fieldbook.v1': JSON.stringify({ pages: ['heritage_gate', 'rainforest', 'lakeshore'] }),
    });
    expect(readDashMetadata(store)).toEqual({
      runnerHighScore: 4820,
      rallyBestTimeSec: 94.2,
      rallyBestLabel: '1:34.2',
      adventureDiscoveries: 3,
    });
  });

  it('survives malformed JSON without throwing', () => {
    const store = mockStorage({
      ebg_high_score: 'not-a-number',
      'entebbe.rally.v8.0.Circuit.3': '{bad json',
      'entebbe.fieldbook.v1': '{bad json',
    });
    expect(readDashMetadata(store)).toEqual({
      runnerHighScore: 0,
      rallyBestTimeSec: null,
      rallyBestLabel: null,
      adventureDiscoveries: 0,
    });
  });
});
