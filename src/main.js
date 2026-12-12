import '@fontsource/bodoni-moda/latin-700.css';
import '@fontsource/bodoni-moda/latin-900.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './style.css';
import report from './claims.json';
import { createMarket, step, PARAMS } from './core/market.js';
import { DEFAULTS, PRESETS } from './core/settings.js';
import { ALL_TYPES, TYPE_NAMES } from './core/traders.js';
import { BUBBLE_RATIO, bubbleSpans, median } from './core/stats.js';
import { decodeSettings, encodeSettings, RANGES } from './ui/url.js';
import { drawPrice, drawMoves } from './ui/chart.js';
import { drawCrowd, traderAt, describe } from './ui/crowd.js';
import { drawWealth, drawGini } from './ui/wealth.js';
import { drawLeaders } from './ui/leaderboard.js';
import { buildSliders } from './ui/controls.js';

const $ = id => document.getElementById(id);
const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

let settings = decodeSettings(location.hash);
let market;
let playing = false;
let chosen = null;
let dirty = true;
let worker = null;

const syncSliders = buildSliders($('mix'), $('traits'), settings, (key, value) => change({ [key]: value }));

function restart() {
  market = createMarket(settings);
  // Skip the settling-in days, as the sweeps do.
  for (let i = 0; i < PARAMS.burnIn; i++) step(market);
  dirty = true;
}

function change(patch) {
  settings = { ...settings, ...patch };
  history.replaceState(null, '', encodeSettings(settings));
  show();
  restart();
}

function show() {
  syncSliders(settings);
  $('seed').value = settings.seed;
  $('dateline-seed').textContent = `Seed ${settings.seed}`;
  $('shared').textContent = '';
  for (const button of $('presets').children) {
    const wanted = { ...DEFAULTS, ...PRESETS[button.dataset.key].settings, seed: settings.seed };
    button.setAttribute('aria-pressed', Object.keys(RANGES).every(k => settings[k] === wanted[k]));
  }
}

function loadPreset(key, seed = settings.seed) {
  change({ ...DEFAULTS, ...PRESETS[key].settings, seed });
}

function setPlaying(value) {
  playing = value;
  $('play').textContent = playing ? 'Pause' : 'Play';
  // Announcing the readout on every tick would be noise for screen readers.
  $('readout').setAttribute('aria-live', playing ? 'off' : 'polite');
}

function render() {
  const price = market.history.price.at(-1), value = market.history.fund.at(-1);
  const gap = price / value - 1;
  $('t-price').textContent = price.toFixed(2);
  $('t-value').textContent = value.toFixed(2);
  $('t-gap').textContent = `${gap >= 0 ? '+' : ''}${(gap * 100).toFixed(1)}%`;
  $('t-gap').className = gap >= 0 ? 'up' : 'down';
  $('t-day').textContent = market.t;
  const now = bubbleSpans(market.history.price.slice(-101), market.history.fund.slice(-101)).at(-1);
  $('t-weather').textContent = now || (price / value > (1 + BUBBLE_RATIO) / 2 ? 'frothy' : 'fair');
  $('t-weather').className = now === 'crash' ? 'down' : now ? 'up' : '';
  $('t-broke').textContent = market.traders.filter(t => t.ruinedAt !== null).length;
  drawPrice($('price-chart'), market.history);
  drawMoves($('vol-chart'), market.history);
  drawCrowd($('crowd'), market, chosen);
  if (chosen !== null) $('readout').textContent = describe(market, chosen);
  drawWealth($('wealth'), market);
  drawGini($('gini'), market.history);
  drawLeaders($('leaders'), market);
}

let last = performance.now();
let owed = 0;
function frame(now) {
  if (playing) {
    owed += (Math.min(100, Math.max(0, now - last)) / 1000) * Number($('speed').value);
    for (; owed >= 1; owed--) { step(market); dirty = true; }
  }
  last = now;
  if (dirty) {
    render();
    dirty = false;
  }
  requestAnimationFrame(frame);
}

for (const [key, preset] of Object.entries(PRESETS)) {
  const button = document.createElement('button');
  button.textContent = preset.name;
  button.dataset.key = key;
  button.addEventListener('click', () => loadPreset(key));
  $('presets').append(button);
}

$('play').addEventListener('click', () => setPlaying(!playing));
function oneDay() {
  setPlaying(false);
  step(market);
  dirty = true;
}
$('step').addEventListener('click', oneDay);
$('one-day').addEventListener('click', () => { oneDay(); $('ticker').scrollIntoView(); });
$('reset').addEventListener('click', restart);
$('seed').addEventListener('change', () => change({ seed: decodeSettings(`#seed=${$('seed').value}`).seed }));
$('new-seed').addEventListener('click', () => change({ seed: Math.floor(Math.random() * 100000) }));
$('share').addEventListener('click', async () => {
  history.replaceState(null, '', encodeSettings(settings));
  try {
    await navigator.clipboard.writeText(location.href);
    $('shared').textContent = 'Link copied.';
  } catch {
    $('shared').textContent = 'Copy the address bar; it holds this world.';
  }
});

for (const button of document.querySelectorAll('[data-preset]')) {
  button.addEventListener('click', () => {
    loadPreset(button.dataset.preset, button.dataset.seed ? Number(button.dataset.seed) : settings.seed);
    setPlaying(!stillness.matches);
    $('ticker').scrollIntoView();
  });
}

function choose(i) {
  chosen = i;
  $('readout').textContent = describe(market, i);
  dirty = true;
}
$('crowd').addEventListener('click', e => choose(traderAt($('crowd'), market.traders.length, e.clientX, e.clientY)));
$('crowd').addEventListener('keydown', e => {
  const cols = $('crowd').clientWidth > 560 ? 20 : 10;
  const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
  if (!move) return;
  e.preventDefault();
  const n = market.traders.length;
  choose(chosen === null ? 0 : (chosen + move + n) % n);
});

function sweepReport(rows) {
  const mid = key => median(rows.map(r => r[key]));
  const high = rows.filter(r => r.peak > BUBBLE_RATIO).length;
  const fresh = rows.filter(r => r.fresh).length;
  const lines = [
    ['Worlds that grew a new bubble from calm after day 200', `${fresh} of ${rows.length}`],
    ['Worlds with price 30% over value at any time after day 200', `${high} of ${rows.length}`],
    ['Typical gap between price and value', `${(mid('gap') * 100).toFixed(1)}%`],
    ['Excess kurtosis (a bell curve is 0)', mid('kurtosis').toFixed(2)],
    ['Volatility clustering (0 is none)', mid('absAcf').toFixed(2)],
    ['Traders gone broke', `${(mid('ruinShare') * 100).toFixed(1)}%`],
  ];
  const types = ALL_TYPES.map(type => {
    const groups = rows.map(r => r.byType[type]).filter(g => g.count);
    if (!groups.length) return '';
    const people = groups.reduce((s, g) => s + g.count, 0);
    const broke = groups.reduce((s, g) => s + g.ruined, 0);
    return `<tr><td>${TYPE_NAMES[type]}</td><td>${((broke / people) * 100).toFixed(1)}%</td><td>${median(groups.map(g => g.medianWealth)).toFixed(2)}x</td></tr>`;
  }).join('');
  return `<table><tbody>${lines.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>`
    + `<table><thead><tr><th>type</th><th>went broke</th><th>typical money</th></tr></thead><tbody>${types}</tbody></table>`;
}

function stopSweep() {
  worker.terminate();
  worker = null;
  $('sweep').textContent = 'Run 100 worlds';
  $('sweep-progress').hidden = true;
}

$('sweep').addEventListener('click', () => {
  if (worker) return stopSweep();
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const asked = { ...settings };
  const bar = $('sweep-progress');
  $('sweep').textContent = 'Stop';
  bar.hidden = false;
  bar.value = 0;
  $('sweep-result').textContent = '';
  worker.onmessage = ({ data }) => {
    if (data.done) bar.value = data.done;
    if (data.rows) {
      stopSweep();
      $('sweep-result').innerHTML = `<p class="note">${data.rows.length} seeds starting at ${asked.seed}, with the settings as they were when you pressed.</p>` + sweepReport(data.rows);
    }
  };
  worker.onerror = () => { stopSweep(); $('sweep-result').textContent = 'The background run failed.'; };
  worker.postMessage({ settings: asked, count: 100 });
});

for (const p of document.querySelectorAll('[data-claim]')) {
  p.textContent = report.claims.find(c => c.id === p.dataset.claim).text;
}
const [firstSeed, lastSeed] = report.claimSeeds;
$('provenance').textContent = `Claim numbers: seeds ${firstSeed} to ${lastSeed}, ${report.params.steps} days each; measures of tails and gaps skip the first ${report.params.burnIn}. Some rules were reworded after a first look at seeds ${report.firstLookSeeds.join(' to ')}. They were then frozen, and these numbers were run afterwards. The build fails if they no longer match the code.`;

window.addEventListener('hashchange', () => { settings = decodeSettings(location.hash); show(); restart(); });
window.addEventListener('resize', () => { dirty = true; });
document.fonts.ready.then(() => { dirty = true; });

show();
restart();
setPlaying(!stillness.matches);
requestAnimationFrame(frame);
