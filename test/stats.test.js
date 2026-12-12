import { describe, it, expect } from 'vitest';
import { excessKurtosis, autocorr, absAutocorr, gini, bubbleSpans, median } from '../src/core/stats.js';
import { makeRng } from '../src/core/rng.js';

describe('stats', () => {
  it('excess kurtosis is about 0 for normal samples and -2 for a coin', () => {
    const r = makeRng(1, 'k');
    expect(Math.abs(excessKurtosis(Array.from({ length: 50000 }, () => r.normal())))).toBeLessThan(0.15);
    expect(excessKurtosis([-1, 1, -1, 1])).toBeCloseTo(-2);
  });
  it('autocorrelation of an alternating series is negative', () => {
    expect(autocorr([1, -1, 1, -1, 1, -1, 1, -1], 1)).toBeLessThan(-0.8);
  });
  it('absAutocorr sees calm and wild stretches', () => {
    const r = makeRng(2, 'v');
    const xs = Array.from({ length: 4000 }, (_, i) => r.normal() * (Math.floor(i / 200) % 2 ? 5 : 1));
    expect(absAutocorr(xs, 5)).toBeGreaterThan(0.2);
  });
  it('gini is 0 for equal wealth and near 1 for one owner', () => {
    expect(gini([5, 5, 5, 5])).toBeCloseTo(0);
    expect(gini([0, 0, 0, 100])).toBeCloseTo(0.75);
  });
  it('median of even and odd lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  it('marks bubbles above 1.3 F and crashes 20% below a recent peak', () => {
    const price = [100, 140, 150, 110, 100];
    const fund = [100, 100, 100, 100, 100];
    expect(bubbleSpans(price, fund)).toEqual(['', 'bubble', 'bubble', 'crash', 'crash']);
  });
});
