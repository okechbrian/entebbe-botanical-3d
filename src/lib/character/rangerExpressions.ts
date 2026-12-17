export type RangerExpression =
  | 'curious_smile'
  | 'sprint_focus'
  | 'jump_thrill'
  | 'wildlife_awe';

export type WardrobePreset = 'park_ranger' | 'field_botanist' | 'eco_explorer';

export interface WardrobePalette {
  id: WardrobePreset;
  name: string;
  hat: string;
  hatBand: string;
  vest: string;
  shirt: string;
  trousers: string;
  pack: string;
  poncho: string;
  boots: string;
}

export const WARDROBE_PALETTES: Record<WardrobePreset, WardrobePalette> = {
  park_ranger: {
    id: 'park_ranger',
    name: 'Park Ranger',
    hat: '#cbb07f',
    hatBand: '#2f4e32',
    vest: '#9e8f65',
    shirt: '#e6dcc5',
    trousers: '#415239',
    pack: '#4b5e3c',
    poncho: '#2f7a53',
    boots: '#694024',
  },
  field_botanist: {
    id: 'field_botanist',
    name: 'Field Botanist',
    hat: '#d9ccb0',
    hatBand: '#9c4e32',
    vest: '#64825f',
    shirt: '#f2eee4',
    trousers: '#786a50',
    pack: '#6e492d',
    poncho: '#3d9970',
    boots: '#54351e',
  },
  eco_explorer: {
    id: 'eco_explorer',
    name: 'Lake Eco-Explorer',
    hat: '#bfa375',
    hatBand: '#0e7490',
    vest: '#b87643',
    shirt: '#e0f2fe',
    trousers: '#334155',
    pack: '#35505a',
    poncho: '#d97706',
    boots: '#4a2e19',
  },
};

export const EXPRESSION_META: Record<
  RangerExpression,
  { label: string; bgPosition: string }
> = {
  curious_smile: { label: 'Exploring', bgPosition: '0% 0%' },
  sprint_focus: { label: 'Trail Sprint', bgPosition: '100% 0%' },
  jump_thrill: { label: 'Vaulting!', bgPosition: '0% 100%' },
  wildlife_awe: { label: 'Discovery!', bgPosition: '100% 100%' },
};

/**
 * Determine the ranger's reactive facial expression from live gameplay & sightseeing context.
 */
export function computeRangerExpression(params: {
  mode: 'tour' | 'runner';
  runnerState: 'ready' | 'playing' | 'crashed';
  jumpHeight: number;
  surgeRemaining: number;
  selectedPoiId: string | null;
  nearWildlife: boolean;
}): RangerExpression {
  const { mode, runnerState, jumpHeight, surgeRemaining, selectedPoiId, nearWildlife } = params;
  if (jumpHeight > 0.25 || surgeRemaining > 0) {
    return 'jump_thrill';
  }
  if (selectedPoiId || nearWildlife) {
    return 'wildlife_awe';
  }
  if (mode === 'runner' && runnerState === 'playing') {
    return 'sprint_focus';
  }
  return 'curious_smile';
}
