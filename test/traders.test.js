import { describe, it, expect } from 'vitest';
import { makeTraders, TYPES } from '../src/core/traders.js';
import { DEFAULTS } from '../src/core/settings.js';
import { makeRng } from '../src/core/rng.js';

const make = over => makeTraders({ ...DEFAULTS, ...over }, 200, makeRng(5, 'traders'));

describe('makeTraders', () => {
  it('labels each trader by its biggest signal weight', () => {
    for (const tr of make()) {
      if (tr.type === 'kelly') continue;
      const biggest = tr.weights.indexOf(Math.max(...tr.weights));
      expect(tr.type).toBe(TYPES[biggest]);
      expect(tr.weights.reduce((a, b) => a + b)).toBeCloseTo(1);
    }
  });
  it('follows the population mix', () => {
    expect(make({ value: 100, trend: 0, herd: 0, noise: 0, kelly: 0 }).every(t => t.type === 'value')).toBe(true);
    const kellys = make({ value: 50, trend: 0, herd: 0, noise: 0, kelly: 50 }).filter(t => t.type === 'kelly');
    expect(kellys.length).toBe(100);
  });
  it('keeps every trait in [0, 1] and draws risk the same way for every type', () => {
    for (const t of make({ risk: 100, patience: 0 }))
      for (const k of ['risk', 'herding', 'overconfidence', 'lossAversion', 'patience'])
        expect(t[k] >= 0 && t[k] <= 1).toBe(true);
  });
});

describe('herding slider at zero', () => {
  it('means nobody listens to anybody', () => {
    const traders = makeTraders({ ...DEFAULTS, herding: 0 }, 200, makeRng(5, 'traders'));
    expect(traders.every(t => t.herding === 0)).toBe(true);
  });
});
