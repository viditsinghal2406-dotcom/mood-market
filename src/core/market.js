import { makeRng } from './rng.js';
import { makeTraders } from './traders.js';
import { smallWorld } from './network.js';
import { gini } from './stats.js';

export const PARAMS = {
  traders: 200,
  burnIn: 200,
  steps: 1700, // run length for sweeps, burn-in included
  sigmaF: 0.008, // step size of the fundamental value's random walk
  lambda: 2, // price impact
  breaker: 0.15, // biggest move allowed in one step (log)
  degree: 6, // neighbours each trader listens to
  rewire: 0.1,
  value: 0.7, // strength of each signal
  trend: 0.4,
  herd: 0.4, // share of wealth a full-blown herder moves when its mind flips
  coupling: 3, // how hard neighbours push on an opinion, against private doubt
  chase: 0.03, // steady buying or selling while an opinion is held
  sway: 0.3, // how much the recent price trend pushes on opinions
  doubt: 1.5, // field needed to change one's mind
  noise: 0.02,
  estimateNoise: 0.02,
  maintenance: 0.25, // equity / position value below which the lender sells you out
  ruin: 0.1, // out for good below this share of starting wealth
  kellyFraction: 0.5,
  kellyHorizon: 20, // steps a mispricing is expected to take to close
};

const SHARE = 1e6; // shares are counted in millionths, cash in cents
const START_PRICE = 100;
const UNIT = 10000; // demand is measured in multiples of the average starting wealth

const valueCents = (shares, price) => Math.round((shares / SHARE) * price * 100);
export const equity = (tr, price) => tr.cash + valueCents(tr.shares, price) - tr.debt;

export function createMarket(settings, overrides = {}) {
  const params = { ...PARAMS, ...overrides };
  const n = params.traders;
  const rng = {
    fund: makeRng(settings.seed, 'fundamental'),
    traders: makeRng(settings.seed, 'traders'),
    act: makeRng(settings.seed, 'act'),
  };
  const neighbours = smallWorld(n, params.degree, params.rewire, makeRng(settings.seed, 'network'));
  const traders = makeTraders(settings, n, rng.traders).map(t => {
    const cash = Math.round(t.wealth * 50);
    const shares = Math.round((t.wealth / 2 / START_PRICE) * SHARE);
    return {
      type: t.type, weights: t.weights, wealth: t.wealth, risk: t.risk, herding: t.herding,
      overconfidence: t.overconfidence, lossAversion: t.lossAversion, patience: t.patience,
      cash, shares, debt: 0, start: cash + valueCents(shares, START_PRICE),
      peak: 0, opinion: 0, tilt: 0, bias: 0, ruinedAt: null, flips: 0,
    };
  });
  return {
    settings, params, rng, neighbours, traders,
    maker: { cash: 0, shares: 0, writeOff: 0, rounding: 0 },
    lender: { cash: 1e12, loans: 0 },
    // Counters for the sweeps. They watch the run and never steer it.
    tally: { traderDays: 0, debtDays: 0, kellyActs: 0, kellyAtCap: 0, kellyAtZero: 0, buys: 0, cutBuys: 0, marginSales: 0, bigDebtDays: 0 },
    t: 0,
    logF: Math.log(START_PRICE),
    logP: Math.log(START_PRICE),
    variance: params.sigmaF ** 2,
    history: { price: [START_PRICE], fund: [START_PRICE], gini: [gini(traders.map(t => t.start))] },
  };
}

// How many shares (in millionths) one trader wants to buy (+) or sell (-).
function decide(m, i, price) {
  const tr = m.traders[i];
  const { params: p, rng } = m;
  const { overconfidence, lossAversion, patience, risk, weights } = tr;

  // Private estimate of fundamental value. The error persists, and the
  // overconfident take it at face value instead of shrinking it toward price.
  tr.bias = 0.9 * tr.bias + p.estimateNoise * Math.sqrt(0.19) * rng.act.normal();
  const trust = 0.4 + 0.6 * overconfidence;
  const gap = trust * (m.logF + tr.bias - m.logP);
  const noise = rng.act.normal();
  const mood = rng.act.normal();
  const acts = rng.act.next() < 1 - 0.7 * patience;
  if (!acts) return 0;

  const eq = equity(tr, price);
  let order; // in cents
  if (tr.type === 'kelly') {
    const fraction = p.kellyFraction * (gap / p.kellyHorizon) / m.variance;
    const target = Math.min(m.settings.leverage, Math.max(0, fraction)) * eq;
    m.tally.kellyActs++;
    if (fraction >= m.settings.leverage) m.tally.kellyAtCap++;
    if (fraction <= 0) m.tally.kellyAtZero++;
    order = 0.2 * (target - valueCents(tr.shares, price));
  } else {
    const past = m.history.price;
    const lookback = Math.min(past.length - 1, 2 + Math.round(20 * patience));
    const trend = lookback ? Math.log(price / past[past.length - 1 - lookback]) / Math.sqrt(lookback) : 0;
    // Trend-following saturates: nobody gets infinitely excited.
    const momentum = Math.max(-3 * p.sigmaF, Math.min(3 * p.sigmaF, trend));
    const [wv, wt, wh, wn] = weights;
    const size = (0.5 + risk) * (1 + overconfidence);

    // Opinion: what the neighbours think, against private doubt. It sticks
    // until something pushes it hard enough the other way.
    let crowd = 0;
    for (const j of m.neighbours[i]) crowd += m.traders[j].opinion;
    crowd /= m.neighbours[i].length || 1;
    const field = p.coupling * tr.herding * crowd + mood + p.sway * momentum / p.sigmaF;
    if (Math.abs(field) > p.doubt) {
      if (tr.opinion === -Math.sign(field)) tr.flips++;
      tr.opinion = Math.sign(field);
    }

    // Value, momentum and noise are a steady flow of orders. The crowd's
    // opinion is a position: changing it means trading all at once.
    const tilt = wh * p.herd * size * tr.opinion;
    let signal = (wv * p.value * gap + wt * p.trend * momentum + wn * p.noise * noise) * size
      + (tilt - tr.tilt) + wh * p.chase * size * tr.opinion;
    tr.tilt = tilt;
    // Loss aversion: the further below your best, the more reluctant to buy.
    tr.peak = Math.max(eq, tr.peak * 0.995);
    if (signal > 0) signal /= 1 + 4 * lossAversion * (1 - eq / tr.peak);
    order = signal * eq;
  }

  const room = m.settings.leverage * eq - valueCents(tr.shares, price);
  if (order > 0) {
    m.tally.buys++;
    if (order > room) m.tally.cutBuys++;
    order = Math.min(order, Math.max(0, room));
  }
  return Math.max(-tr.shares, Math.trunc((order / 100 / price) * SHARE));
}

function settle(m, tr, qty, price) {
  const { maker, lender } = m;
  const exact = (Math.abs(qty) / SHARE) * price * 100;
  // Rounding always favours the market maker, and is logged.
  const cents = qty > 0 ? Math.ceil(exact) : Math.floor(exact);
  maker.rounding += Math.abs(cents - exact);
  if (qty > 0 && tr.cash < cents) {
    const loan = cents - tr.cash;
    tr.cash += loan; tr.debt += loan;
    lender.cash -= loan; lender.loans += loan;
  }
  const paid = qty > 0 ? cents : -cents;
  tr.cash -= paid; maker.cash += paid;
  tr.shares += qty; maker.shares -= qty;
  repay(m, tr, Math.min(tr.cash, tr.debt));
}

function repay(m, tr, amount) {
  tr.cash -= amount; tr.debt -= amount;
  m.lender.cash += amount; m.lender.loans -= amount;
}

export function step(m) {
  const p = m.params;
  const price = Math.exp(m.logP);
  m.logF += p.sigmaF * m.rng.fund.normal();

  const soldOut = new Set();
  const orders = m.traders.map((tr, i) => {
    if (tr.ruinedAt !== null) return 0;
    const eq = equity(tr, price);
    const broke = eq < p.ruin * tr.start;
    if (broke || (tr.debt > 0 && eq < p.maintenance * valueCents(tr.shares, price))) {
      soldOut.add(tr);
      if (broke) tr.ruinedAt = m.t;
      else m.tally.marginSales++;
      tr.opinion = -1;
      return -tr.shares;
    }
    return decide(m, i, price);
  });

  // Price impact: net shares demanded, over the INITIAL head count so ruin does not
  // quietly raise everyone else's impact.
  let demand = 0;
  for (const qty of orders) demand += (qty / SHARE) * START_PRICE / UNIT;
  // The exchange's circuit breaker: no single step moves more than this.
  const ret = Math.max(-p.breaker, Math.min(p.breaker, p.lambda * demand / p.traders));
  m.logP += ret;
  const next = Math.exp(m.logP);
  // Everyone in this step trades at the middle of the move they caused.
  const fill = Math.sqrt(price * next);

  m.traders.forEach((tr, i) => {
    if (orders[i] !== 0) settle(m, tr, orders[i], fill);
    // Sold out and still owing: the market maker eats the gap.
    if (soldOut.has(tr) && tr.shares === 0 && tr.debt > 0) {
      const short = tr.debt - tr.cash;
      m.maker.cash -= short; m.maker.writeOff += short; tr.cash += short;
      repay(m, tr, tr.debt);
    }
    if (tr.ruinedAt !== null) tr.opinion = 0;
    else {
      m.tally.traderDays++;
      if (tr.debt > 0) {
        m.tally.debtDays++;
        if (tr.debt > 0.1 * equity(tr, next)) m.tally.bigDebtDays++;
      }
    }
  });

  m.variance = 0.97 * m.variance + 0.03 * ret * ret;
  m.t++;
  m.history.price.push(next);
  m.history.fund.push(Math.exp(m.logF));
  if (m.t % 5 === 0) m.history.gini.push(gini(m.traders.map(tr => equity(tr, next))));
  return m;
}

export function run(settings, steps = PARAMS.steps, overrides) {
  const m = createMarket(settings, overrides);
  for (let t = 0; t < steps; t++) step(m);
  return m;
}

export function totals(m) {
  const sum = key => m.traders.reduce((s, tr) => s + tr[key], 0);
  return {
    cash: sum('cash') + m.maker.cash + m.lender.cash,
    shares: sum('shares') + m.maker.shares,
    debt: sum('debt'),
    lender: m.lender.cash + m.lender.loans,
  };
}

export function returns(m, from = m.params.burnIn) {
  const px = m.history.price;
  return px.slice(from + 1).map((x, i) => Math.log(x / px[from + i]));
}
