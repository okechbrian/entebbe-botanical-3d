import { afterEach, expect, it } from 'vitest';
import { useGardenStore as store } from '@/lib/store/useGardenStore';

afterEach(() => store.setState(store.getInitialState(), true));

it('ages notifications independently, even after the last boost expires', () => {
  store.setState({ mode:'runner', runnerState:'playing', isPaused:false, magnetRemaining:.1 });
  const { pushCallout, tickPowerUps } = store.getState();
  pushCallout('Launch');
  tickPowerUps(2);
  pushCallout('Ring');
  tickPowerUps(.6);
  expect(store.getState().calloutFeed.map(item => item.text)).toEqual(['Ring']);
  store.setState({isPaused:true});
  tickPowerUps(10);
  expect(store.getState().calloutFeed[0].remaining).toBeCloseTo(1.9);
  store.setState({isPaused:false});
  tickPowerUps(2);
  expect(store.getState().calloutFeed).toEqual([]);
});
