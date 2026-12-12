import { describe, it, expect } from 'vitest';
import { measure, winCount, signTestP, worldsForSeed, buildClaims, freshBubble, SEEDS, PASS_WINS } from '../src/core/sweep.js';
import { DEFAULTS, PRESETS } from '../src/core/settings.js';

describe('sweep', () => {
  it('keeps claim seeds apart from tuning seeds, with at least 100 of each', () => {
    const [a, b] = [SEEDS.tuning, SEEDS.claims];
    expect(a[1] - a[0] + 1).toBeGreaterThanOrEqual(100);
    expect(b[1] - b[0] + 1).toBeGreaterThanOrEqual(100);
    expect(b[0]).toBeGreaterThan(a[1]);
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
  it('needs calm before it, and notices the pop', () => {
    expect(freshBubble([1, 1.2, 1.4, 1.35], 0)).toEqual({ fresh: true, popped: false });
    expect(freshBubble([1, 1.4, 1.1], 0)).toEqual({ fresh: true, popped: true });
    expect(freshBubble([1.4, 1.2, 1.4], 0)).toEqual({ fresh: false, popped: false });
    expect(freshBubble([1, 1.4, 1.4, 1.4], 3)).toEqual({ fresh: false, popped: false });
  });
});
