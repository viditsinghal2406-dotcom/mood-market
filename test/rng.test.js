import { describe, it, expect } from 'vitest';
import { makeRng } from '../src/core/rng.js';

describe('rng', () => {
  it('repeats for the same seed and stream', () => {
    const a = makeRng(7, 'price'), b = makeRng(7, 'price');
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('gives independent streams per name and seed', () => {
    const first = (s, n) => makeRng(s, n).next();
    expect(first(7, 'price')).not.toBe(first(7, 'traders'));
    expect(first(7, 'price')).not.toBe(first(8, 'price'));
  });
  it('is uniform on [0,1) and normal() has unit variance', () => {
    const r = makeRng(1, 'u');
    let sum = 0, sq = 0;
    for (let i = 0; i < 20000; i++) {
      const u = r.next();
      expect(u >= 0 && u < 1).toBe(true);
      const z = r.normal();
      sum += z; sq += z * z;
    }
    expect(Math.abs(sum / 20000)).toBeLessThan(0.03);
    expect(Math.abs(sq / 20000 - 1)).toBeLessThan(0.05);
  });
});
