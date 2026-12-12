import { fit, INK, FAINT, RULE, FEAR, GREED, MONO } from './canvas.js';
import { bubbleSpans, CRASH_WINDOW } from '../core/stats.js';

const WINDOW = 600;
const MARGIN = 40; // room for the axis labels on the right

function hatch(ctx, x, width, height, colour, lean) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, width, height);
  ctx.clip();
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let s = x - height; s < x + width + height; s += 6) {
    ctx.moveTo(s, lean > 0 ? height : 0);
    ctx.lineTo(s + height, lean > 0 ? 0 : height);
  }
  ctx.stroke();
  ctx.restore();
}

function line(ctx, values, x, y) {
  ctx.beginPath();
  values.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
  ctx.stroke();
}

export function drawPrice(canvas, history) {
  const { ctx, width, height } = fit(canvas);
  const from = Math.max(0, history.price.length - WINDOW);
  const price = history.price.slice(from), fund = history.fund.slice(from);
  const lead = Math.max(0, from - CRASH_WINDOW);
  const labels = bubbleSpans(history.price.slice(lead), history.fund.slice(lead)).slice(from - lead);

  const plot = width - MARGIN;
  let low = Math.min(...price, ...fund), high = Math.max(...price, ...fund);
  const pad = Math.max((high - low) * 0.1, high * 0.03);
  low -= pad; high += pad;
  const x = i => (i / Math.max(1, price.length - 1)) * plot;
  const y = v => height - ((v - low) / (high - low)) * height;

  for (let i = 1, start = 0; i <= labels.length; i++) {
    if (i < labels.length && labels[i] === labels[start]) continue;
    const bubble = labels[start] === 'bubble';
    if (labels[start]) hatch(ctx, x(start), x(i) - x(start), height, bubble ? GREED : FEAR, bubble ? 1 : -1);
    start = i;
  }

  const raw = (high - low) / 4;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const gridStep = unit * [1, 2, 5, 10].find(m => m * unit >= raw);
  ctx.font = MONO;
  ctx.fillStyle = FAINT;
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 0.6;
  for (let v = Math.ceil(low / gridStep) * gridStep; v < high; v += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y(v));
    ctx.lineTo(plot, y(v));
    ctx.stroke();
    ctx.fillText(String(Math.round(v)), plot + 5, y(v) + 4);
  }

  ctx.strokeStyle = FAINT;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 4]);
  line(ctx, fund, x, y);
  ctx.setLineDash([]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  line(ctx, price, x, y);
}

export function drawMoves(canvas, history) {
  const { ctx, width, height } = fit(canvas);
  const from = Math.max(1, history.price.length - WINDOW);
  const moves = history.price.slice(from).map((p, i) => Math.abs(Math.log(p / history.price[from + i - 1])));
  const top = Math.max(0.03, ...moves);
  const step = (width - MARGIN) / Math.max(1, moves.length);
  ctx.fillStyle = INK;
  moves.forEach((m, i) => {
    const h = (m / top) * (height - 4);
    ctx.fillRect(i * step, height - h, Math.max(1, step * 0.8), h);
  });
  ctx.fillStyle = FAINT;
  ctx.font = MONO;
  ctx.fillText(`${(top * 100).toFixed(0)}%`, width - MARGIN + 5, 12);
}
