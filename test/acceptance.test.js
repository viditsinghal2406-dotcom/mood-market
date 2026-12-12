import { describe, it, expect } from 'vitest';
import { measure, winCount, WORLDS, SEEDS, PASS_WINS } from '../src/core/sweep.js';

// Fat tails and clustered volatility, each against a paired room of
// fundamentalists that hears the same news.
describe('stylized facts', () => {
  const seeds = Array.from({ length: 100 }, (_, i) => SEEDS.claims[0] + i);
  const world = name => seeds.map(s => measure(WORLDS[name].settings, s));

  it('appear in the herding and momentum mix, not only in the news', () => {
    const crowd = world('crowd'), control = world('control');
    for (const key of ['kurtosis', 'absAcf']) {
      const mix = crowd.map(w => w[key]);
      expect(winCount(mix, mix.map(() => 0))).toBeGreaterThanOrEqual(PASS_WINS);
      expect(winCount(mix, control.map(w => w[key]))).toBeGreaterThanOrEqual(PASS_WINS);
    }
  }, 180000);
});
