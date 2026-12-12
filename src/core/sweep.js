// Many-seed experiments. Used by the claim script, and by the worker in the page.
import { run, returns, equity, PARAMS } from './market.js';
import { makeRng } from './rng.js';
import { DEFAULTS, PRESETS } from './settings.js';
import { ALL_TYPES } from './traders.js';
import * as S from './stats.js';

// Parameters were tuned looking only at the tuning seeds. The claim rules were
// adjusted after a first look, then frozen before the claim seeds were run.
export const SEEDS = { tuning: [1, 100], firstLook: [1001, 1100], claims: [2001, 2100] };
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

// freshBubble: one that grows out of a calm market after the settling-in days.
// popped: the price fell back near value at any time after the first bubble.
export function freshBubble(ratio, from = PARAMS.burnIn) {
  let calm = false, first = -1, freshAt = -1;
  ratio.forEach((r, t) => {
    if (r < CALM_RATIO) calm = true;
    if (r > S.BUBBLE_RATIO) {
      if (first < 0) first = t;
      if (calm && t >= from && freshAt < 0) freshAt = t;
      calm = false;
    }
  });
  const fellAfter = at => at >= 0 && ratio.some((r, t) => t > at && r < CALM_RATIO);
  return { fresh: freshAt >= 0, freshPopped: fellAfter(freshAt), popped: fellAfter(first) };
}

// What is left once yesterday's move has explained what it can.
export function ar1Residuals(r) {
  const mean = S.mean(r), phi = S.autocorr(r, 1);
  return r.slice(1).map((x, i) => x - mean - phi * (r[i] - mean));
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

  const herders = m.traders.filter(t => t.type === 'herd');
  const startMoney = m.traders.reduce((sum, t) => sum + t.start, 0);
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
    // The same head count with everyone's shares marked at fundamental value.
    ruinAtValueShare: m.traders.filter(t => t.ruinedAt !== null
      || equity(t, m.history.fund.at(-1)) < m.params.ruin * t.start).length / m.traders.length,
    flipsPerHerder: herders.length ? S.mean(herders.map(t => t.flips)) : 0,
    debtShare: m.tally.debtDays / m.tally.traderDays,
    bigDebtShare: m.tally.bigDebtDays / m.tally.traderDays,
    cutShare: m.tally.buys ? m.tally.cutBuys / m.tally.buys : 0, // buys the borrowing limit trimmed
    marginSales: m.tally.marginSales,
    kellyAtCap: m.tally.kellyActs ? m.tally.kellyAtCap / m.tally.kellyActs : 0,
    kellyAtZero: m.tally.kellyActs ? m.tally.kellyAtZero / m.tally.kellyActs : 0,
    // Market maker's gain at the final price, against all the traders' starting money.
    makerPnl: (m.maker.cash + (m.maker.shares / 1e6) * m.history.price.at(-1) * 100) / startMoney,
    writeOff: m.maker.writeOff / startMoney,
    residualAcf: S.absAutocorr(ar1Residuals(r)),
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

// Each claim: the sentence the site prints, a rule, and the numbers behind it.
// A `gate` claim stops the build if its rule fails. The others are measurements:
// the rule is recorded as met or not, and the sentence just states the numbers.
// Several rules were reworded after a first look at seeds 1001-1100. All of them
// were then frozen before seeds 2001-2100 were run.
export function buildClaims(rows) {
  const n = rows.length;
  const need = Math.ceil((PASS_WINS / 100) * n);
  const col = (world, key) => rows.map(r => r[world][key]);
  const med = (world, key) => S.median(col(world, key));
  const avg = (world, key) => S.mean(col(world, key));
  const spread = (world, key) => ({
    p10: S.quantile(col(world, key), 0.1),
    median: med(world, key),
    p90: S.quantile(col(world, key), 0.9),
    mean: avg(world, key),
  });
  const pct = x => (x === 0 ? 'none' : `${(100 * x).toFixed(1)}%`);
  const two = x => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2); // no "-0.00"
  const of = w => `${w === 0 ? 'none' : w} of ${n} worlds`;
  const none = w => (w === 0 ? 'none' : w);
  const count = xs => xs.filter(Boolean).length;
  const held = met => (met ? 'held' : 'did not hold');
  const claims = [];
  const add = (id, gate, rule, pass, text, stats) => claims.push({ id, gate, rule, pass, text, stats });

  const gaps = col('control', 'gap');
  add('sane', true, 'mean |log price - log value| below 0.05 in every world', Math.max(...gaps) < 0.05,
    `With only fundamentalists trading, price sat about ${pct(med('control', 'gap'))} away from value in the typical world. The worst of ${n} worlds averaged ${pct(Math.max(...gaps))}.`,
    { gap: spread('control', 'gap'), worst: Math.max(...gaps), lean: spread('control', 'lean'), crowdLean: spread('crowd', 'lean') });

  const beatsControl = key => col('crowd', key).filter((x, i) => x > 0 && x > rows[i].control[key]).length;
  const tails = beatsControl('kurtosis');
  add('fatTails', true, `above zero and above its paired control in at least ${need} of ${n}`, tails >= need,
    `The usual crowd had fatter tails than a room of fundamentalists hearing the same news in ${of(tails)} (median excess kurtosis ${two(med('crowd', 'kurtosis'))} against ${two(med('control', 'kurtosis'))}).`,
    { wins: tails, p: signTestP(tails, n), crowd: spread('crowd', 'kurtosis'), control: spread('control', 'kurtosis') });

  const clusters = beatsControl('absAcf');
  const residual = beatsControl('residualAcf');
  const shuffled = med('crowd', 'shuffledAcf');
  add('clustering', true, `raw and AR(1)-residual clustering above zero and above the paired control in at least ${need} of ${n}, and gone when shuffled (below 0.03)`,
    clusters >= need && residual >= need && Math.abs(shuffled) < 0.03,
    `Wild days bunched together more than in the fundamentalist room in ${of(clusters)}. Autocorrelation of the size of daily moves: ${two(med('crowd', 'absAcf'))} for the crowd, ${two(med('control', 'absAcf'))} for the fundamentalists, ${two(shuffled)} with the crowd's days shuffled. After removing what yesterday's move predicts, the crowd still has ${two(med('crowd', 'residualAcf'))} (fundamentalists ${two(med('control', 'residualAcf'))}), higher in ${of(residual)}.`,
    { wins: clusters, residualWins: residual, p: signTestP(clusters, n), crowd: spread('crowd', 'absAcf'), control: spread('control', 'absAcf'), shuffled: spread('crowd', 'shuffledAcf'), residual: spread('crowd', 'residualAcf'), residualControl: spread('control', 'residualAcf'), zeroShare: spread('crowd', 'zeroShare') });

  const herding = (id, key, sentence) => {
    const w = winCount(col('crowd', key), col('crowdNoHerding', key));
    add(id, true, `higher with herding than without in at least ${need} of ${n}`, w >= need,
      sentence(of(w), two(med('crowd', key)), two(med('crowdNoHerding', key))),
      { wins: w, p: signTestP(w, n), herding: spread('crowd', key), none: spread('crowdNoHerding', key) });
  };
  herding('herdTails', 'kurtosis', (w, on, off) =>
    `I stopped the traders listening to each other and changed nothing else. Excess kurtosis was higher with herding in ${w} (median ${on} with, ${off} without).`);
  herding('herdClustering', 'absAcf', (w, on, off) =>
    `Herding also made wild days bunch up more, in ${w} (${on} with it, ${off} without).`);

  // Worlds where only one side of the pair bubbled, tested as coin flips.
  const paired = (on, off) => {
    const onlyOn = on.filter((x, i) => x && !off[i]).length;
    const onlyOff = off.filter((x, i) => x && !on[i]).length;
    return signTestP(onlyOn, onlyOn + onlyOff);
  };

  const fresh = col('crowd', 'fresh'), freshNone = col('crowdNoHerding', 'fresh');
  const came = count(col('crowd', 'freshPopped'));
  const freshP = paired(fresh, freshNone);
  add('bubbles', false, 'more worlds with a fresh bubble when herding (sign test on differing pairs below 0.001), and most of those bubbles pop',
    freshP < 0.001 && came > count(fresh) / 2,
    `In the usual crowd, ${of(count(fresh))} grew a bubble out of a calm market, and ${none(came)} of those later came back down. Without herding: ${none(count(freshNone))}.`,
    { withHerding: count(fresh), popped: came, without: count(freshNone), p: freshP });

  const high = world => rows.map(r => r[world].peak > S.BUBBLE_RATIO);
  const on = high('mania'), off = high('maniaNoHerding');
  const bubbled = rows.filter(r => r.mania.peak > S.BUBBLE_RATIO);
  const start = bubbled.length ? S.median(bubbled.map(r => r.mania.firstBubble)) : 0;
  const stuck = bubbled.filter(r => !r.mania.popped).length;
  const sunk = count(col('mania', 'trough').map(x => x < 1 / S.BUBBLE_RATIO));
  const maniaP = paired(on, off);
  add('mania', true, 'more worlds with a bubble when herding (sign test below 0.001), the typical one formed by day 10',
    maniaP < 0.001 && start <= 10,
    `With herding turned right up, the crowd picks a side early. Price went 30% over value in ${of(count(on))}, typically by day ${start}, and in ${none(stuck)} of those it never fell back near value. Without herding: ${none(count(off))}. Price 30% under value: ${none(sunk)}.`,
    { withHerding: count(on), stuck, sunk, without: count(off), medianStartDay: start, p: maniaP });

  const lev = winCount(col('crowd', 'kurtosis'), col('crowdNoLeverage', 'kurtosis'));
  const levLost = winCount(col('crowdNoLeverage', 'kurtosis'), col('crowd', 'kurtosis'));
  const ties = n - lev - levLost;
  const levMet = lev < need && levLost < need;
  add('leverage', false, 'neither side wins 80% of pairs', levMet,
    `At 2x, traders carried some debt on ${pct(med('crowd', 'debtShare'))} of trader-days and the limit trimmed ${pct(med('crowd', 'cutShare'))} of buy orders, but forced sales were rare (${avg('crowd', 'marginSales').toFixed(1)} per world on average). Tails were fatter with 2x than with no borrowing in ${of(lev)} (tied pairs: ${none(ties)}).${levMet ? ' I found no sign that borrowing fattens them here.' : ''}`,
    { wins: lev, losses: levLost, ties, debtShare: spread('crowd', 'debtShare'), debtShareNoBorrowing: spread('crowdNoLeverage', 'debtShare'), bigDebtShare: spread('crowd', 'bigDebtShare'), cutShare: spread('crowd', 'cutShare'), marginSales: spread('crowd', 'marginSales'), with: spread('crowd', 'kurtosis'), without: spread('crowdNoLeverage', 'kurtosis') });

  const poor = winCount(col('maniaNoHerding', 'ruinShare'), col('mania', 'ruinShare'));
  const poorAtValue = winCount(col('maniaNoHerding', 'ruinAtValueShare'), col('mania', 'ruinAtValueShare'));
  add('gossipRuin', true, `more ruin without herding, at market price and at fundamental value, each in at least ${need} of ${n}`,
    poor >= need && poorAtValue >= need,
    `Without herding, the mania crowd went broke more often, in ${of(poor)}: ${pct(avg('maniaNoHerding', 'ruinShare'))} of traders on average against ${pct(avg('mania', 'ruinShare'))}. With everyone's shares counted at fundamental value instead of the market price, it is ${pct(avg('maniaNoHerding', 'ruinAtValueShare'))} against ${pct(avg('mania', 'ruinAtValueShare'))}. A herder changed sides ${avg('maniaNoHerding', 'flipsPerHerder').toFixed(1)} times a run without herding and ${avg('mania', 'flipsPerHerder').toFixed(1)} with it.`,
    { wins: poor, winsAtValue: poorAtValue, without: spread('maniaNoHerding', 'ruinShare'), with: spread('mania', 'ruinShare'), withoutAtValue: spread('maniaNoHerding', 'ruinAtValueShare'), withAtValue: spread('mania', 'ruinAtValueShare'), flipsWithout: spread('maniaNoHerding', 'flipsPerHerder'), flipsWith: spread('mania', 'flipsPerHerder') });

  const blow = rows.map(r => r.blowup);
  const total = (g, key) => blow.reduce((s, r) => s + r[g][key], 0);
  const rate = g => total(g, 'ruined') / Math.max(1, total(g, 'count'));
  const broke = g => `${none(total(g, 'ruined'))} of ${total(g, 'count')}`;
  const wealth = g => blow.map(r => r[g].medianWealth);
  const typical = g => `${two(S.median(wealth(g)))}x`;

  const vsValue = winCount(wealth('kelly'), wealth('overValue'));
  add('kellyLike', false, `Kelly finishes richer than overconfident fundamentalists in at least ${need} of ${n}`, vsValue >= need,
    `The fairest match is against overconfident fundamentalists, who read the same kind of signal. Kelly traders gone broke: ${broke('kelly')}. Overconfident fundamentalists gone broke: ${broke('overValue')}. The typical Kelly trader ended richer in ${of(vsValue)} (${typical('kelly')} its starting money against ${typical('overValue')}).`,
    { wins: vsValue, p: signTestP(vsValue, n), kellyRuin: rate('kelly'), ruin: rate('overValue'), kellyWealth: S.median(wealth('kelly')), wealth: S.median(wealth('overValue')) });

  const richer = winCount(wealth('kelly'), wealth('over'));
  add('kelly', true, `lower ruin rate than all overconfident traders, and higher median wealth in at least ${need} of ${n}`,
    rate('kelly') < rate('over') && richer >= need,
    `Against overconfident traders of every style: ${broke('over')} went broke (${pct(rate('over'))}), and Kelly ended richer in ${of(richer)} (${typical('kelly')} against ${typical('over')}).`,
    { wins: richer, p: signTestP(richer, n), kellyRuin: rate('kelly'), overRuin: rate('over'), kellyWealth: S.median(wealth('kelly')), overWealth: S.median(wealth('over')) });

  const pnl = med('blowup', 'makerPnl');
  add('kellyMachine', false, 'measurement only', true,
    `The formula aims at half the textbook amount, but in ${pct(avg('blowup', 'kellyAtZero'))} of Kelly decisions it said to hold nothing (nobody can short), and in ${pct(avg('blowup', 'kellyAtCap'))} it hit the borrowing limit. The market maker, on the other side of every trade, finished the typical duel ${pnl < 0 ? 'down' : 'up'} by ${pct(Math.abs(pnl))} of all the traders' starting money.`,
    { atZero: spread('blowup', 'kellyAtZero'), atCap: spread('blowup', 'kellyAtCap'), makerPnl: spread('blowup', 'makerPnl'), writeOff: spread('blowup', 'writeOff') });

  const usual = med('crowd', 'returnAcf'), duel = med('blowup', 'returnAcf');
  add('predictable', true, 'returns are clearly correlated day to day (above 0.1 in the usual crowd, below -0.1 in the duel)',
    usual > 0.1 && duel < -0.1,
    `One day's move and the next are correlated: ${two(usual)} in the usual crowd and ${two(duel)} in the Kelly duel. Real markets sit near zero, so tomorrow's direction is much easier to guess here.`,
    { crowd: spread('crowd', 'returnAcf'), blowup: spread('blowup', 'returnAcf'), mania: spread('mania', 'returnAcf') });

  // The rules as first written, still run and still reported.
  const gapRule = count(on) - count(off) >= n / 5 && maniaP < 0.001;
  const catchRule = vsValue < need && rate('overValue') < 0.01;
  const stuckRule = stuck >= 0.9 * count(on);
  add('firstRules', false, 'outcomes of the rules as first written', gapRule && catchRule && stuckRule,
    `Rules I first wrote and later changed, run on these seeds anyway. "At least ${n / 5} more mania worlds bubble with herding than without": the gap was ${count(on) - count(off)}, so it ${held(gapRule)}. "Kelly beats overconfident fundamentalists in fewer than ${need} worlds": it was ${vsValue}, so it ${held(catchRule)}. "At least 90% of mania bubbles never pop": ${stuck} of ${count(on)} did not, so it ${held(stuckRule)}.`,
    { gap: count(on) - count(off), kellyWins: vsValue, stuck, bubbled: count(on), gapRule, catchRule, stuckRule });

  return claims;
}
