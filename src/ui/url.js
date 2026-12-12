// Seed and settings live in the part of the address after "#", so the same link
// replays the same world.
import { DEFAULTS } from '../core/settings.js';

export const RANGES = {
  seed: [0, 4294967295],
  value: [0, 100], trend: [0, 100], herd: [0, 100], noise: [0, 100], kelly: [0, 100],
  risk: [0, 100], herding: [0, 100], overconfidence: [0, 100], lossAversion: [0, 100], patience: [0, 100],
  leverage: [1, 3],
};

export const encodeSettings = settings =>
  '#' + Object.keys(RANGES).map(k => `${k}=${settings[k]}`).join('&');

export function decodeSettings(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return Object.fromEntries(Object.entries(RANGES).map(([key, [low, high]]) => {
    const raw = params.get(key);
    const value = raw === null || raw === '' || !Number.isFinite(Number(raw)) ? DEFAULTS[key] : Math.round(Number(raw));
    return [key, Math.min(high, Math.max(low, value))];
  }));
}
