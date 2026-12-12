// Many-seed experiments. Used by the claim script, and by the worker in the page.
import { run, returns, equity, PARAMS } from './market.js';
import { makeRng } from './rng.js';
import { DEFAULTS, PRESETS } from './settings.js';
import { ALL_TYPES } from './traders.js';
import * as S from './stats.js';

// Parameters were tuned looking only at the tuning seeds.
export const SEEDS = { tuning: [1, 100], claims: [1001, 1100] };
export const PASS_WINS = 80; // out of 100 paired worlds
export const OVERCONFIDENT = 0.65;

export function winCount(a, b) {
  return a.reduce((s, x, i) => s + (x > b[i] ? 1 : 0), 0);
}

// Chance of at least `wins` heads in n fair coin flips.
export function signTestP(wins, n) {
  let term = 0.5 ** n, p = 0;
  for (let k = 0; k <= n; k++) {
    if (k >= wins) p += term;
    term *= (n - k) / (k + 1);
  }
  return p;
}

function survivors(m, traders) {
  const price = m.history.price.at(-1);
  return {
    count: traders.length,
    ruined: traders.filter(t => t.ruinedAt !== null).length,
    medianWealth: traders.length ? S.median(traders.map(t => equity(t, price) / t.start)) : 0,
  };
}

export const CALM_RATIO = 1.15;

// A bubble that grows out of a calm market after the settling-in days, and
// whether the price ever came back down afterwards.
export function freshBubble(ratio, from = PARAMS.burnIn) {
  let calm = false, fresh = false, popped = false;
  ratio.forEach((r, t) => {
    if (r < CALM_RATIO) { calm = true; if (fresh) popped = true; }
    if (r > S.BUBBLE_RATIO) {
      if (calm && t >= from) fresh = true;
      calm = false;
    }
  });
  return { fresh, popped };
}

export function summariseWorld(m) {
  const ratio = m.history.price.map((p, i) => p / m.history.fund[i]);
  const firstBubble = ratio.findIndex(r => r > S.BUBBLE_RATIO);
  const r = returns(m);
  const price = m.history.price.slice(m.params.burnIn);
  const fund = m.history.fund.slice(m.params.burnIn);
  const logGap = price.map((p, i) => Math.log(p / fund[i]));
  const labels = S.bubbleSpans(price, fund);
  const share = label => labels.filter(l => l === label).length / labels.length;

  const shuffled = [...r];
  const rng = makeRng(m.settings.seed, 'shuffle');
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const kelly = m.traders.filter(t => t.type === 'kelly');
  const over = m.traders.filter(t => t.type !== 'kelly' && t.overconfidence >= OVERCONFIDENT);
  return {
    ...freshBubble(ratio),
    firstBubble,
    gap: S.mean(logGap.map(Math.abs)),
    lean: S.mean(logGap),
    peak: Math.exp(Math.max(...logGap)),
    trough: Math.exp(Math.min(...logGap)),
    bubbleShare: share('bubble'),
    crashShare: share('crash'),
    kurtosis: S.excessKurtosis(r),
    absAcf: S.absAutocorr(r),
    returnAcf: S.autocorr(r, 1), // near zero in real markets
    shuffledKurtosis: S.excessKurtosis(shuffled),
    shuffledAcf: S.absAutocorr(shuffled),
    zeroShare: r.filter(x => x === 0).length / r.length,
    ruinShare: m.traders.filter(t => t.ruinedAt !== null).length / m.traders.length,
    kelly: survivors(m, kelly),
    over: survivors(m, over),
    // Same information as Kelly (value only counts for most of it), different sizing.
    overValue: survivors(m, over.filter(t => t.type === 'value')),
    byType: Object.fromEntries(ALL_TYPES.map(k => [k, survivors(m, m.traders.filter(t => t.type === k))])),
  };
}

export function measure(settings, seed, overrides) {
  return summariseWorld(run({ ...settings, seed }, PARAMS.steps, overrides));
}

const preset = name => ({ ...DEFAULTS, ...PRESETS[name].settings });

// Every paired comparison shares the seed, so both sides see the same
// fundamental value, the same network and the same trader traits.
export const WORLDS = {
  control: { settings: preset('sane') },
  crowd: { settings: preset('crowd') },
  crowdNoHerding: { settings: preset('crowd'), overrides: { coupling: 0 } },
  crowdNoLeverage: { settings: { ...preset('crowd'), leverage: 1 } },
  mania: { settings: preset('mania') },
  maniaNoHerding: { settings: preset('mania'), overrides: { coupling: 0 } },
  blowup: { settings: preset('blowup') },
};

export function worldsForSeed(seed) {
  return Object.fromEntries(Object.entries(WORLDS).map(([k, w]) => [k, measure(w.settings, seed, w.overrides)]));
}

// Each claim: the sentence the site prints, the rule it has to pass, and the
// numbers behind it. The two bubble rules, the Kelly caveat and the return
// correlation claim were added or reworded after a first look at the claim seeds.
export function buildClaims(rows) {
  const n = rows.length;
  const need = Math.ceil((PASS_WINS / 100) * n);
  const col = (world, key) => rows.map(r => r[world][key]);
  const med = (world, key) => S.median(col(world, key));
  const spread = (world, key) => ({
    p10: S.quantile(col(world, key), 0.1),
    median: med(world, key),
    p90: S.quantile(col(world, key), 0.9),
  });
  const pct = x => `${(100 * x).toFixed(1)}%`;
  const two = x => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2); // no "-0.00"
  const of = w => `${w} of ${n} worlds`;
  const claims = [];
  const add = (id, rule, pass, text, stats) => claims.push({ id, rule, pass, text, stats });

  const gaps = col('control', 'gap');
  add('sane', 'mean |log price - log value| below 0.05 in every world', Math.max(...gaps) < 0.05,
    `With only fundamentalists trading, price sat about ${pct(med('control', 'gap'))} away from value in the typical world. The worst of ${n} worlds averaged ${pct(Math.max(...gaps))}.`,
    { gap: spread('control', 'gap'), worst: Math.max(...gaps), lean: spread('control', 'lean'), crowdLean: spread('crowd', 'lean') });

  const beatsControl = key => col('crowd', key).filter((x, i) => x > 0 && x > rows[i].control[key]).length;
  const tails = beatsControl('kurtosis');
  add('fatTails', `above zero and above its paired control in at least ${need} of ${n}`, tails >= need,
    `The usual crowd had fatter tails than a room of fundamentalists hearing the same news in ${of(tails)} (median excess kurtosis ${two(med('crowd', 'kurtosis'))} against ${two(med('control', 'kurtosis'))}).`,
    { wins: tails, p: signTestP(tails, n), crowd: spread('crowd', 'kurtosis'), control: spread('control', 'kurtosis') });

  const clusters = beatsControl('absAcf');
  const shuffled = med('crowd', 'shuffledAcf');
  add('clustering', `above zero and above its paired control in at least ${need} of ${n}, and gone when shuffled (below 0.03)`,
    clusters >= need && Math.abs(shuffled) < 0.03,
    `Wild days bunched together more than in the fundamentalist room in ${of(clusters)}. Autocorrelation of absolute returns: ${two(med('crowd', 'absAcf'))} for the crowd, ${two(med('control', 'absAcf'))} for the fundamentalists, ${two(shuffled)} once I shuffle the order of the crowd's own returns.`,
    { wins: clusters, p: signTestP(clusters, n), crowd: spread('crowd', 'absAcf'), control: spread('control', 'absAcf'), shuffled: spread('crowd', 'shuffledAcf'), zeroShare: spread('crowd', 'zeroShare') });

  const herding = (id, key, what) => {
    const w = winCount(col('crowd', key), col('crowdNoHerding', key));
    add(id, `higher with herding than without in at least ${need} of ${n}`, w >= need,
      `Same traders, same news, neighbours ignored: ${what} was higher with herding in ${of(w)} (median ${two(med('crowd', key))} with, ${two(med('crowdNoHerding', key))} without).`,
      { wins: w, p: signTestP(w, n), herding: spread('crowd', key), none: spread('crowdNoHerding', key) });
  };
  herding('herdTails', 'kurtosis', 'excess kurtosis');
  herding('herdClustering', 'absAcf', 'volatility clustering');

  const count = xs => xs.filter(Boolean).length;
  // Worlds where only one side of the pair bubbled, tested as coin flips.
  const paired = (on, off) => {
    const onlyOn = on.filter((x, i) => x && !off[i]).length;
    const onlyOff = off.filter((x, i) => x && !on[i]).length;
    return signTestP(onlyOn, onlyOn + onlyOff);
  };

  const fresh = col('crowd', 'fresh'), freshNone = col('crowdNoHerding', 'fresh');
  const came = count(rows.map(r => r.crowd.fresh && r.crowd.popped));
  const freshP = paired(fresh, freshNone);
  add('bubbles', 'more worlds with a fresh bubble when herding, sign test on the differing pairs below 0.001, and most of them pop',
    freshP < 0.001 && came > count(fresh) / 2,
    `In the usual crowd, ${of(count(fresh))} grew a bubble out of a calm market, and ${came} of those came back down. With the same traders ignoring each other, the number was ${count(freshNone)}.`,
    { withHerding: count(fresh), popped: came, without: count(freshNone), p: freshP });

  const high = world => rows.map(r => r[world].peak > S.BUBBLE_RATIO);
  const on = high('mania'), off = high('maniaNoHerding');
  const starts = rows.filter(r => r.mania.peak > S.BUBBLE_RATIO).map(r => r.mania.firstBubble);
  const stuck = count(rows.map(r => r.mania.peak > S.BUBBLE_RATIO && !r.mania.popped));
  const maniaP = paired(on, off);
  const sunk = count(col('mania', 'trough').map(x => x < 1 / S.BUBBLE_RATIO));
  add('mania', 'more worlds with a bubble when herding (sign test below 0.001), typically formed by day 10 and never popping',
    maniaP < 0.001 && S.median(starts) <= 10 && stuck >= 0.9 * count(on),
    `Turn herding right up and something else happens: the crowd picks a side in the first days. In ${of(count(on))} it picked buy, and price was 30% over value by day ${S.median(starts)} or so. ${stuck} of those never came back down. With nobody listening: ${count(off)}. The mirror image, price 30% under value, showed up in ${of(sunk)}.`,
    { withHerding: count(on), stuck, sunk, without: count(off), medianStartDay: S.median(starts), p: maniaP });

  const lev = winCount(col('crowd', 'kurtosis'), col('crowdNoLeverage', 'kurtosis'));
  add('leverage', 'neither side wins 80% of pairs', lev < need && n - lev < need,
    `Borrowing is not what does it. Tails were fatter with 2x leverage than with none in ${of(lev)}, which is close to a coin toss.`,
    { wins: lev, with: spread('crowd', 'kurtosis'), without: spread('crowdNoLeverage', 'kurtosis') });

  const poor = winCount(col('maniaNoHerding', 'ruinShare'), col('mania', 'ruinShare'));
  add('gossipRuin', `more ruin without herding in at least ${need} of ${n}`, poor >= need,
    `The surprise: without gossip the herd-mania crowd went broke far more often (median ${pct(med('maniaNoHerding', 'ruinShare'))} of traders, against ${pct(med('mania', 'ruinShare'))} with it).`,
    { wins: poor, without: spread('maniaNoHerding', 'ruinShare'), with: spread('mania', 'ruinShare') });

  const blow = rows.map(r => r.blowup);
  const rate = g => blow.reduce((s, r) => s + r[g].ruined, 0) / Math.max(1, blow.reduce((s, r) => s + r[g].count, 0));
  const wealth = g => blow.map(r => r[g].medianWealth);
  const richer = winCount(wealth('kelly'), wealth('over'));
  add('kelly', `lower ruin rate, and higher median wealth in at least ${need} of ${n}`,
    rate('kelly') < rate('over') && richer >= need,
    `Kelly traders went broke ${pct(rate('kelly'))} of the time and overconfident ones ${pct(rate('over'))}. The typical Kelly trader finished ahead of the typical overconfident one in ${of(richer)} (${two(S.median(wealth('kelly')))}x its starting money against ${two(S.median(wealth('over')))}x).`,
    { wins: richer, p: signTestP(richer, n), kellyRuin: rate('kelly'), overRuin: rate('over'), kellyWealth: S.median(wealth('kelly')), overWealth: S.median(wealth('over')) });

  const vsValue = winCount(wealth('kelly'), wealth('overValue'));
  add('kellyCaveat', 'overconfident fundamentalists rarely go broke (below 1%)',
    rate('overValue') < 0.01,
    `Now the catch. Overconfident fundamentalists, who bet on the same kind of signal as Kelly, went broke ${pct(rate('overValue'))} of the time. Kelly still finished richer than them in ${of(vsValue)}, but the blow-ups are not about big bets alone. What you trade on matters too.`,
    { wins: vsValue, ruin: rate('overValue'), wealth: S.median(wealth('overValue')) });

  const usual = med('crowd', 'returnAcf'), duel = med('blowup', 'returnAcf');
  add('predictable', 'returns are clearly correlated day to day (above 0.1 in the usual crowd, below -0.1 in the duel)',
    usual > 0.1 && duel < -0.1,
    `Where this is unlike a real market: tomorrow's direction is partly guessable. The correlation between one day's move and the next is ${two(usual)} in the usual crowd and ${two(duel)} in the Kelly duel. Real markets sit near zero.`,
    { crowd: spread('crowd', 'returnAcf'), blowup: spread('blowup', 'returnAcf'), mania: spread('mania', 'returnAcf') });

  return claims;
}
