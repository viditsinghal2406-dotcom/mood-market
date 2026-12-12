export const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length;

export function median(xs) {
  return quantile(xs, 0.5);
}

export function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  const at = (s.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at);
  return s[lo] + (s[hi] - s[lo]) * (at - lo);
}

export function excessKurtosis(xs) {
  const m = mean(xs);
  let m2 = 0, m4 = 0;
  for (const x of xs) {
    const d2 = (x - m) ** 2;
    m2 += d2; m4 += d2 * d2;
  }
  return m2 === 0 ? 0 : (m4 / xs.length) / (m2 / xs.length) ** 2 - 3;
}

export function autocorr(xs, lag) {
  const m = mean(xs);
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) {
    den += (xs[i] - m) ** 2;
    if (i >= lag) num += (xs[i] - m) * (xs[i - lag] - m);
  }
  return den === 0 ? 0 : num / den;
}

// Mean autocorrelation of |returns| over lags 1..maxLag: the usual sign of
// volatility clustering.
export function absAutocorr(returns, maxLag = 5) {
  const abs = returns.map(Math.abs);
  let s = 0;
  for (let lag = 1; lag <= maxLag; lag++) s += autocorr(abs, lag);
  return s / maxLag;
}

export function gini(values) {
  const s = values.map(v => Math.max(0, v)).sort((a, b) => a - b);
  let total = 0, weighted = 0;
  for (let i = 0; i < s.length; i++) {
    total += s[i];
    weighted += (i + 1) * s[i];
  }
  return total === 0 ? 0 : (2 * weighted) / (s.length * total) - (s.length + 1) / s.length;
}

export const BUBBLE_RATIO = 1.3;
export const CRASH_DROP = 0.2;
export const CRASH_WINDOW = 100;

// One label per step: 'bubble', 'crash' or ''.
export function bubbleSpans(price, fund) {
  return price.map((p, t) => {
    let peak = p;
    for (let i = Math.max(0, t - CRASH_WINDOW); i < t; i++) peak = Math.max(peak, price[i]);
    if (p < peak * (1 - CRASH_DROP)) return 'crash';
    return p > fund[t] * BUBBLE_RATIO ? 'bubble' : '';
  });
}
