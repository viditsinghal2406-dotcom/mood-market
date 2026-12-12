// Watts-Strogatz small world: a ring where each node knows its k nearest,
// then each link is rewired to a random node with probability p.
export function smallWorld(n, k, p, rng) {
  const links = Array.from({ length: n }, () => new Set());
  const link = (i, j) => { links[i].add(j); links[j].add(i); };
  const half = Math.min(k >> 1, (n - 1) >> 1);
  for (let d = 1; d <= half; d++)
    for (let i = 0; i < n; i++) link(i, (i + d) % n);
  for (let d = 1; d <= half; d++) {
    for (let i = 0; i < n; i++) {
      const j = (i + d) % n;
      if (rng.next() >= p || !links[i].has(j) || links[i].size >= n - 1) continue;
      let t;
      do t = Math.floor(rng.next() * n); while (t === i || links[i].has(t));
      links[i].delete(j);
      links[j].delete(i);
      link(i, t);
    }
  }
  return links.map(s => [...s]);
}
