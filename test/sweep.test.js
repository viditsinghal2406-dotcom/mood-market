import { describe, it, expect } from 'vitest';
import { measure, winCount, signTestP, worldsForSeed, buildClaims, freshBubble, ar1Residuals, SEEDS, PASS_WINS } from '../src/core/sweep.js';
import { makeRng } from '../src/core/rng.js';
import { autocorr } from '../src/core/stats.js';
import { DEFAULTS, PRESETS } from '../src/core/settings.js';

describe('sweep', () => {
  it('keeps claim seeds apart from tuning seeds, with at least 100 of each', () => {
    const [a, b] = [SEEDS.tuning, SEEDS.claims];
    expect(a[1] - a[0] + 1).toBeGreaterThanOrEqual(100);
    expect(b[1] - b[0] + 1).toBeGreaterThanOrEqual(100);
    expect(b[0]).toBeGreaterThan(a[1]);
    // Shipped numbers come from seeds nobody had looked at while writing rules.
    expect(b[0]).toBeGreaterThan(SEEDS.firstLook[1]);
    expect(PASS_WINS).toBe(80);
  });
  it('counts strict paired wins only', () => {
    expect(winCount([3, 2, 1, 5], [1, 2, 3, 4])).toBe(2);
  });
  it('gives a one-sided sign test', () => {
    expect(signTestP(10, 10)).toBeCloseTo(1 / 1024);
    expect(signTestP(5, 10)).toBeGreaterThan(0.5);
    expect(signTestP(80, 100)).toBeLessThan(1e-8);
  });
  it('measures one world reproducibly, and shuffling removes the clustering', () => {
    const a = measure(DEFAULTS, 4), b = measure(DEFAULTS, 4);
    expect(a).toEqual(b);
    expect(Math.abs(a.shuffledAcf)).toBeLessThan(0.08);
    expect(a.shuffledKurtosis).toBeCloseTo(a.kurtosis, 6);
  });
  it('splits survivors into Kelly and overconfident', () => {
    const m = measure({ ...DEFAULTS, ...PRESETS.blowup.settings }, 4);
    expect(m.kelly.count).toBeGreaterThan(0);
    expect(m.over.count).toBeGreaterThan(0);
  });
});

describe('claims', () => {
  const rows = [1, 2, 3].map(seed => worldsForSeed(seed));
  it('fails a claim when its rule fails instead of bending the data', () => {
    const same = rows.map(r => ({ ...r, crowd: r.control }));
    const claim = buildClaims(same).find(c => c.id === 'fatTails');
    expect(claim.pass).toBe(false);
  });
  it('gives every claim a sentence, a rule and numbers', () => {
    for (const c of buildClaims(rows)) {
      expect(c.text.length).toBeGreaterThan(20);
      expect(c.rule.length).toBeGreaterThan(5);
      expect(c.text).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});

describe('freshBubble', () => {
  const read = ratio => freshBubble(ratio, 0);
  it('counts a bubble as fresh only if the market was calm before it', () => {
    expect(read([1, 1.2, 1.4, 1.35])).toMatchObject({ fresh: true, freshPopped: false, popped: false });
    expect(read([1.4, 1.2, 1.4]).fresh).toBe(false);
    expect(freshBubble([1, 1.4, 1.4, 1.4], 3).fresh).toBe(false);
  });
  it('notices a pop even when the bubble was never fresh', () => {
    expect(read([1.4, 1.4, 1.1])).toMatchObject({ fresh: false, popped: true });
  });
  it('asks whether the fresh bubble itself came back down', () => {
    expect(read([1.4, 1.1, 1.4])).toMatchObject({ fresh: true, freshPopped: false, popped: true });
    expect(read([1, 1.4, 1.1]).freshPopped).toBe(true);
  });
});

describe('ar1Residuals', () => {
  it('removes day-to-day carry-over', () => {
    const rng = makeRng(3, 'ar');
    const r = [0];
    for (let i = 1; i < 5000; i++) r.push(0.6 * r[i - 1] + rng.normal());
    expect(Math.abs(autocorr(ar1Residuals(r), 1))).toBeLessThan(0.05);
  });
});
