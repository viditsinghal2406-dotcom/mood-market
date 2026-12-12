import { describe, it, expect } from 'vitest';
import { createMarket, step, run, totals, PARAMS } from '../src/core/market.js';
import { DEFAULTS, PRESETS } from '../src/core/settings.js';
import { mean } from '../src/core/stats.js';

// Fixed before any sweep was run.
export const TRACKING_TOLERANCE = 0.05;

const gap = (m, from = PARAMS.burnIn) => mean(m.history.price.slice(from).map((p, i) =>
  Math.abs(Math.log(p / m.history.fund[i + from]))));

describe('market', () => {
  it('is identical for the same seed and settings, different for another seed', () => {
    const a = run(DEFAULTS, 300), b = run(DEFAULTS, 300), c = run({ ...DEFAULTS, seed: DEFAULTS.seed + 1 }, 300);
    expect(a.history.price).toEqual(b.history.price);
    expect(a.history.price).not.toEqual(c.history.price);
  });

  it('keeps the same fundamental path whatever the crowd does', () => {
    const a = run({ ...DEFAULTS, ...PRESETS.sane.settings }, 200), b = run(DEFAULTS, 200);
    expect(a.history.fund).toEqual(b.history.fund);
  });

  it('conserves cash, shares and debt exactly, every step', () => {
    for (const seed of [1, 2, 3]) {
      const m = createMarket({ ...DEFAULTS, ...PRESETS.blowup.settings, seed });
      const start = totals(m);
      for (let t = 0; t < 1500; t++) {
        step(m);
        const now = totals(m);
        expect(now.cash).toBe(start.cash);
        expect(now.shares).toBe(start.shares);
        expect(now.lender).toBe(start.lender);
        expect(now.debt).toBe(m.lender.loans);
      }
      for (const tr of m.traders) {
        expect(Number.isSafeInteger(tr.cash) && Number.isSafeInteger(tr.shares)).toBe(true);
        expect(tr.cash).toBeGreaterThanOrEqual(0);
        expect(tr.shares).toBeGreaterThanOrEqual(0);
        expect(tr.debt).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('fundamentalists alone keep price near fundamental value', () => {
    for (let seed = 1; seed <= 20; seed++)
      expect(gap(run({ ...DEFAULTS, ...PRESETS.sane.settings, seed }))).toBeLessThan(TRACKING_TOLERANCE);
  });

  it('loses that stability when price impact times reaction is past 2', () => {
    const wild = run({ ...DEFAULTS, ...PRESETS.sane.settings }, 60, { lambda: PARAMS.lambda * 6 });
    expect(gap(wild, 20)).toBeGreaterThan(TRACKING_TOLERANCE);
  });

  it('takes ruined traders off the floor for good', () => {
    const m = createMarket({ ...DEFAULTS, ...PRESETS.blowup.settings, seed: 3 });
    for (let t = 0; t < 1500; t++) step(m);
    for (const tr of m.traders.filter(t => t.ruinedAt !== null)) {
      expect(tr.shares).toBe(0);
      expect(tr.debt).toBe(0);
    }
  });
});
