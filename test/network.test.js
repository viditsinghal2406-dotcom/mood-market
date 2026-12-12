import { describe, it, expect } from 'vitest';
import { smallWorld } from '../src/core/network.js';
import { makeRng } from '../src/core/rng.js';

describe('smallWorld', () => {
  const net = smallWorld(100, 6, 0.1, makeRng(3, 'net'));
  it('is undirected, without self links or duplicates', () => {
    net.forEach((nbrs, i) => {
      expect(new Set(nbrs).size).toBe(nbrs.length);
      expect(nbrs).not.toContain(i);
      nbrs.forEach(j => expect(net[j]).toContain(i));
    });
  });
  it('keeps the edge count of the ring it started from', () => {
    expect(net.reduce((s, n) => s + n.length, 0)).toBe(100 * 6);
  });
  it('is a plain ring with no rewiring', () => {
    const ring = smallWorld(10, 4, 0, makeRng(3, 'net'));
    expect([...ring[0]].sort((a, b) => a - b)).toEqual([1, 2, 8, 9]);
  });
});
