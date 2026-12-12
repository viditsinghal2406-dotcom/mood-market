import { fit, INK, PAPER, FEAR, GREED } from './canvas.js';
import { equity } from '../core/market.js';
import { TYPE_NAMES } from '../core/traders.js';

// Seats snake row by row, so ring neighbours sit next to each other and the
// long-range friendships stand out as long lines.
function seats(count, width, height) {
  const cols = width > 560 ? 20 : 10;
  const rows = Math.ceil(count / cols);
  const cellW = width / cols, cellH = height / rows;
  return {
    cell: Math.min(cellW, cellH),
    at: Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / cols);
      const col = row % 2 ? cols - 1 - (i % cols) : i % cols;
      return [(col + 0.5) * cellW, (row + 0.55) * cellH];
    }),
  };
}

// Share of a trader's own money that is in the market (1 = all of it).
export function exposure(tr, price) {
  const eq = equity(tr, price);
  return eq > 0 ? ((tr.shares / 1e6) * price) / (eq / 100) : 0;
}

// -1 all cash, 0 half in (where everyone starts), +1 borrowed to buy more.
function mood(tr, price) {
  const e = exposure(tr, price) - 0.5;
  return Math.max(-1, Math.min(1, e < 0 ? e * 2 : e));
}

function tone(value) {
  const from = [107, 99, 83];
  const to = value > 0 ? [31, 74, 56] : [158, 42, 31];
  const t = Math.min(1, Math.abs(value) * 1.6);
  return `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * t)).join(',')})`;
}

function figure(ctx, x, y, size, value) {
  ctx.beginPath();
  ctx.arc(x, y - size * 0.55, size * 0.34, 0, Math.PI * 2);
  ctx.moveTo(x - size * 0.6, y + size * 0.75);
  ctx.quadraticCurveTo(x - size * 0.45, y - size * 0.2, x, y - size * 0.2);
  ctx.quadraticCurveTo(x + size * 0.45, y - size * 0.2, x + size * 0.6, y + size * 0.75);
  ctx.closePath();
  // Fear is hollow as well as red, so it reads without colour.
  if (value < -0.15) {
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.strokeStyle = tone(value);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    ctx.fillStyle = tone(value);
    ctx.fill();
  }
}

export function drawCrowd(canvas, market, chosen) {
  const { ctx, width, height } = fit(canvas);
  const { traders, neighbours } = market;
  const price = Math.exp(market.logP);
  const { at, cell } = seats(traders.length, width, height);

  neighbours.forEach((list, i) => {
    for (const j of list) {
      if (j <= i) continue;
      const together = traders[i].opinion !== 0 && traders[i].opinion === traders[j].opinion;
      const picked = i === chosen || j === chosen;
      ctx.strokeStyle = picked || !together ? INK : traders[i].opinion > 0 ? GREED : FEAR;
      ctx.globalAlpha = picked ? 0.9 : together ? 0.3 : 0.07;
      ctx.lineWidth = picked ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(...at[i]);
      ctx.lineTo(...at[j]);
      ctx.stroke();
    }
  });
  ctx.globalAlpha = 1;

  traders.forEach((tr, i) => {
    const [x, y] = at[i];
    if (tr.ruinedAt !== null) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      const s = cell * 0.18;
      ctx.beginPath();
      ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
      ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
      ctx.stroke();
    } else {
      const rich = Math.sqrt(Math.max(0, equity(tr, price)) / 1e6);
      figure(ctx, x, y, cell * 0.36 * Math.max(0.55, Math.min(1.5, rich)), mood(tr, price));
    }
    if (i === chosen) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - cell / 2, y - cell / 2, cell, cell);
    }
  });
}

export function traderAt(canvas, count, clientX, clientY) {
  const box = canvas.getBoundingClientRect();
  const x = clientX - box.left, y = clientY - box.top;
  const { at } = seats(count, canvas.clientWidth, canvas.clientHeight);
  let best = 0;
  at.forEach(([px, py], i) => {
    if (Math.hypot(px - x, py - y) < Math.hypot(at[best][0] - x, at[best][1] - y)) best = i;
  });
  return best;
}

export function describe(market, i) {
  const tr = market.traders[i];
  const price = Math.exp(market.logP);
  const name = `No. ${i + 1}, ${TYPE_NAMES[tr.type]}`;
  if (tr.ruinedAt !== null) return `${name}. Went broke on day ${tr.ruinedAt}.`;
  const worth = Math.round(equity(tr, price) / 100).toLocaleString('en-US');
  const scale = x => Math.round(x * 10);
  return `${name}. Worth ${worth}, ${Math.round(exposure(tr, price) * 100)}% of it in the market. `
    + `Risk ${scale(tr.risk)}/10, herding ${scale(tr.herding)}, confidence ${scale(tr.overconfidence)}, `
    + `loss aversion ${scale(tr.lossAversion)}, patience ${scale(tr.patience)}.`;
}
