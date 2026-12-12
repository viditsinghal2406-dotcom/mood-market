import { measure } from './core/sweep.js';

self.onmessage = ({ data: { settings, count } }) => {
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push(measure(settings, (settings.seed + i) % 4294967296));
    self.postMessage({ done: i + 1 });
  }
  self.postMessage({ rows });
};
