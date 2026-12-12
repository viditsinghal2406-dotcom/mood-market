export const TYPES = ['value', 'trend', 'herd', 'noise']; // order of `weights`
export const ALL_TYPES = [...TYPES, 'kelly'];
export const TYPE_NAMES = { value: 'fundamentalist', trend: 'momentum', herd: 'herder', noise: 'noise trader', kelly: 'Kelly' };

const clamp = x => Math.min(1, Math.max(0, x));

function shuffle(xs, rng) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

// Fill n seats in proportion to the mix (largest remainder), then shuffle.
function seats(mix, n, rng) {
  const total = ALL_TYPES.reduce((s, k) => s + mix[k], 0) || 1;
  const exact = ALL_TYPES.map(k => (mix[k] / total) * n);
  const count = exact.map(Math.floor);
  const byRemainder = exact.map((x, i) => [x - count[i], i]).sort((a, b) => b[0] - a[0]);
  for (let left = n - count.reduce((a, b) => a + b), i = 0; left > 0; left--, i++) count[byRemainder[i][1]]++;
  return shuffle(ALL_TYPES.flatMap((k, i) => Array(count[i]).fill(k)), rng);
}

export function makeTraders(settings, n, rng) {
  return seats(settings, n, rng).map(seat => {
    const trait = name => {
      const spread = (rng.next() - 0.5) * 0.6;
      // At zero the herding slider means it: nobody listens at all.
      return name === 'herding' && settings.herding === 0 ? 0 : clamp(settings[name] / 100 + spread);
    };
    const t = {
      risk: trait('risk'),
      herding: trait('herding'),
      overconfidence: trait('overconfidence'),
      lossAversion: trait('lossAversion'),
      patience: trait('patience'),
    };
    // Four leanings; the seat you drew gets a head start. The label is read off
    // the result, not assigned. Nobody picks up a habit that nobody in the room
    // has, so a room of one kind is purely that kind.
    const lean = TYPES.map(k => rng.next() * 0.3 * (settings[k] > 0) + (k === seat ? 0.9 : 0));
    const total = lean.reduce((a, b) => a + b) || 1; // Kelly seats have no leaning
    t.weights = lean.map(x => x / total);
    t.type = seat === 'kelly' ? 'kelly' : TYPES[t.weights.indexOf(Math.max(...t.weights))];
    t.wealth = 10000 * Math.exp(0.6 * rng.normal() - 0.18);
    return t;
  });
}
