import { ALL_TYPES, TYPE_NAMES } from '../core/traders.js';
import { equity } from '../core/market.js';
import { median } from '../core/stats.js';

export function drawLeaders(table, market) {
  const price = Math.exp(market.logP);
  const rows = ALL_TYPES.map(type => {
    const group = market.traders.filter(t => t.type === type);
    return {
      type,
      count: group.length,
      broke: group.filter(t => t.ruinedAt !== null).length,
      money: group.length ? median(group.map(t => equity(t, price) / t.start)) : 0,
    };
  }).filter(r => r.count).sort((a, b) => b.money - a.money);
  table.innerHTML = '<thead><tr><th>type</th><th>people</th><th>broke</th><th>typical money</th></tr></thead><tbody>'
    + rows.map(r => `<tr><td>${TYPE_NAMES[r.type]}</td><td>${r.count}</td><td>${r.broke}</td><td>${r.money.toFixed(2)}x</td></tr>`).join('')
    + '</tbody>';
}
