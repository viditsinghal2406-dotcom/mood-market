// Match the backing store to the screen so lines stay crisp.
export function fit(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

export const PAPER = '#f1e9d6';
export const INK = '#1b1813';
export const FAINT = '#5f5848';
export const RULE = '#b9ad92';
export const FEAR = '#9e2a1f';
export const GREED = '#1f4a38';
export const MONO = "11px 'IBM Plex Mono', monospace";
