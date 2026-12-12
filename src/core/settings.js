// Everything a visitor can change. All of it goes in the URL.
export const DEFAULTS = {
  seed: 1929,
  value: 30, trend: 20, herd: 30, noise: 20, kelly: 0, // population mix, relative shares
  risk: 50, herding: 50, overconfidence: 50, lossAversion: 50, patience: 50, // 0..100
  leverage: 2,
};

export const PRESETS = {
  crowd: { name: 'The usual crowd', settings: {} },
  sane: { name: 'Only fundamentalists', settings: { value: 100, trend: 0, herd: 0, noise: 0, kelly: 0 } },
  mania: { name: 'Herd mania', settings: { value: 15, trend: 20, herd: 55, noise: 10, kelly: 0, herding: 90 } },
  alone: { name: 'Same crowd, no gossip', settings: { value: 15, trend: 20, herd: 55, noise: 10, kelly: 0, herding: 0 } },
  blowup: { name: 'Kelly vs the overconfident', settings: { value: 20, trend: 20, herd: 20, noise: 15, kelly: 25, risk: 80, overconfidence: 70, leverage: 3 } },
};
