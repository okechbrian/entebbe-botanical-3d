import { describe, expect, it } from 'vitest';
import {
  computeRangerExpression,
  EXPRESSION_META,
  WARDROBE_PALETTES,
} from '@/lib/character/rangerExpressions';

describe('V5 Expressive Ranger Character State Machine & Wardrobe', () => {
  it('resolves all 4 reactive facial expressions cleanly', () => {
    expect(
      computeRangerExpression({
        mode: 'tour',
        runnerState: 'ready',
        jumpHeight: 0,
        surgeRemaining: 0,
        selectedPoiId: null,
        nearWildlife: false,
      })
    ).toBe('curious_smile');

    expect(
      computeRangerExpression({
        mode: 'runner',
        runnerState: 'playing',
        jumpHeight: 0,
        surgeRemaining: 0,
        selectedPoiId: null,
        nearWildlife: false,
      })
    ).toBe('sprint_focus');

    expect(
      computeRangerExpression({
        mode: 'runner',
        runnerState: 'playing',
        jumpHeight: 0.9,
        surgeRemaining: 0,
        selectedPoiId: null,
        nearWildlife: false,
      })
    ).toBe('jump_thrill');

    expect(
      computeRangerExpression({
        mode: 'tour',
        runnerState: 'ready',
        jumpHeight: 0,
        surgeRemaining: 0,
        selectedPoiId: 'poi-colobus-troop',
        nearWildlife: true,
      })
    ).toBe('wildlife_awe');
  });

  it('provides all 3 wardrobe presets and 4 Nano Banana portrait quadrants', () => {
    expect(Object.keys(WARDROBE_PALETTES)).toEqual([
      'park_ranger',
      'field_botanist',
      'eco_explorer',
    ]);
    expect(Object.keys(EXPRESSION_META)).toHaveLength(4);
  });
});
