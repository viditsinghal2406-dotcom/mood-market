import { fit, INK, FAINT, RULE, MONO } from './canvas.js';
import { equity } from '../core/market.js';

const BINS = 12;
const BIN_WIDTH = 2500; // in money; the last bin collects everyone richer

export function drawWealth(canvas, market) {
  const { ctx, width, height } = fit(canvas);
  const price = Math.exp(market.logP);
  const counts = Array(BINS).fill(0);
  for (const tr of market.traders) {
    const worth = equity(tr, price) / 100;
    counts[Math.max(0, Math.min(BINS - 1, Math.floor(worth / BIN_WIDTH)))]++;
  }
  const top = Math.max(...counts);
  const w = width / BINS;
  ctx.fillStyle = INK;
  counts.forEach((c, i) => {
    const h = (c / top) * (height - 30);
    ctx.fillRect(i * w + 1, height - 16 - h, w - 2, h);
  });
  ctx.font = MONO;
  ctx.fillStyle = FAINT;
  ctx.fillText('0', 0, height - 3);
  ctx.fillText('10k', w * 4 - 10, height - 3);
  ctx.fillText('20k', w * 8 - 10, height - 3);
  ctx.fillText('27k+', width - 30, height - 3);
  ctx.fillText(`tallest bar: ${top} people`, 0, 10);
}

export function drawGini(canvas, history) {
  const { ctx, width, height } = fit(canvas);
  const values = history.gini;
  const top = Math.max(0.5, ...values);
  const y = v => height - 4 - (v / top) * (height - 20);
  ctx.strokeStyle = RULE;
  ctx.beginPath();
  ctx.moveTo(0, height - 4);
  ctx.lineTo(width, height - 4);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  values.forEach((v, i) => ctx[i ? 'lineTo' : 'moveTo']((i / Math.max(1, values.length - 1)) * width, y(v)));
  ctx.stroke();
  ctx.font = MONO;
  ctx.fillStyle = FAINT;
  ctx.fillText(`Gini ${values.at(-1).toFixed(2)}, line runs from day 0`, 0, 10);
}
