// The habit cards must show the agreed values, and for three cards the Table view must match the Chart view.
// Loads the app's own card models (src/lib/cardData.ts) — Node 22 runs TypeScript files directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/util.mjs';
import { habitModel, habitBars, habitSkips, lightsModel, lightsTableRows, moneyModel, moneyChartSeries, moneyTableRows } from '../../src/lib/cardData.ts';

const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', f), 'utf8'));
const trades = load('trades.json');
const baseRates = load('base-rates.json');
const flows = load('flows.json').flows;
const count = () => 1;
const amount = (t) => t.value_inr;
const sum = (xs) => xs.reduce((a, b) => a + (b ?? 0), 0);
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), `${msg}: ${a} vs ${b}`);

// The agreed values (all trades, Smallcap 250): [we did it %, random day %, verdict]
const EXPECTED = {
  Buy: [
    ['Bought when the market was nervous (VIX above 15)', '54.1', '37.7', 'better'],
    ['Bought after the market had fallen in the last 3 months', '50.3', '38.1', 'better'],
    ['Bought when the price was below its 100-day average', '60.1', '48.4', 'better'],
    ['Bought when the price was below its 200-day average', '52.9', '46.1', 'better'],
    ['Bought when the stock was cheap vs its last 3 years (P/E)', '56.3', '58.5', 'same'],
    ['Bought when the stock was cheap vs its last 3 years (P/B)', '57.5', '55.3', 'same'],
    ['Bought when the stock was cheap vs its last 5 years (P/E)', '56.3', '57.2', 'same'],
    ['Bought when the stock was cheap vs its last 5 years (P/B)', '58.7', '55.2', 'same'],
  ],
  Sell: [
    ['Sold when the market was calm (VIX below 15)', '82.0', '62.3', 'better'],
    ['Sold after the market had gone up in the last 3 months', '52.8', '61.9', 'worse'],
    ['Sold when the price was above its 100-day average', '47.2', '51.6', 'same'],
    ['Sold when the price was above its 200-day average', '56.8', '53.9', 'same'],
    ['Sold when the stock was expensive vs its last 3 years (P/E)', '67.1', '41.5', 'better'],
    ['Sold when the stock was expensive vs its last 3 years (P/B)', '56.8', '44.7', 'better'],
    ['Sold when the stock was expensive vs its last 5 years (P/E)', '67.1', '42.8', 'better'],
    ['Sold when the stock was expensive vs its last 5 years (P/B)', '53.4', '44.8', 'better'],
  ],
};

test('Buying and selling habits: the agreed values, and table rows = chart bars', () => {
  for (const side of ['Buy', 'Sell']) {
    const model = habitModel(trades, baseRates, 'smallcap250', count, side);
    const got = model.map((r) => [r.label, r.did.toFixed(1), r.random.toFixed(1), r.verdict]);
    assert.deepEqual(got, EXPECTED[side], `${side} habits`);
    for (const w of [count, amount]) {
      const m2 = habitModel(trades, baseRates, 'smallcap250', w, side);
      const bars = habitBars(m2);
      assert.equal(bars.length, m2.length);
      bars.forEach((b, i) => {
        assert.equal(b.value, m2[i].did, `bar = table row (${m2[i].key})`);
        assert.equal(b.marker, m2[i].random, `marker = random day (${m2[i].key})`);
        assert.equal(b.verdict, m2[i].verdict);
      });
    }
  }
  // "217 of 361": the flipped share is counted from the trades, not from 100 minus a rounded number
  const below = habitModel(trades, baseRates, 'smallcap250', count, 'Buy').find((r) => r.key === 'below_100d');
  assert.equal(below.share.yesCount, 217);
  assert.equal(below.share.totalCount, 361);
  // skipped-trade note
  // P/E and P/B: compared with whatever history exists once there are 52 weeks of it; under that, skipped
  assert.deepEqual(habitSkips(trades, 'smallcap250', 'Buy'), { tooNew: 27, losses: 25 });
  assert.deepEqual(habitSkips(trades, 'smallcap250', 'Sell'), { tooNew: 1, losses: 15 });
  assert.ok(trades.some((t) => t.checks.pe_vs_3y?.short_months != null), 'short-history checks are marked');
  for (const t of trades) for (const k of ['pe_vs_3y', 'pe_vs_5y', 'pb_vs_3y', 'pb_vs_5y']) {
    const c = t.checks[k];
    if (c?.value == null && c?.reason && /too new/i.test(c.reason)) assert.equal(c.reason, 'Company too new: less than 1 year of history');
  }
});

test('Timing score: table rows = chart segments', () => {
  for (const w of [count, amount]) {
    const model = lightsModel(trades, 'smallcap250', w);
    const table = lightsTableRows(model);
    close(sum(table.map((r) => r.buyValue)), sum(model.buy.map((s) => s.value)), 'buy total');
    close(sum(table.map((r) => r.sellValue)), sum(model.sell.map((s) => s.value)), 'sell total');
    assert.equal(sum(table.map((r) => r.buyCount)), trades.filter((t) => t.side === 'Buy').length);
    assert.equal(sum(table.map((r) => r.sellCount)), trades.filter((t) => t.side === 'Sell').length);
    close(sum(table.map((r) => r.buyPct)), 100, 'buy shares add to 100%');
  }
  const t = Object.fromEntries(lightsTableRows(lightsModel(trades, 'smallcap250', count)).map((r) => [r.kind, r]));
  assert.deepEqual([t.good.buyCount, t.mixed.buyCount, t.bad.buyCount, t.na.buyCount, t.ipo.buyCount], [175, 50, 136, 7, 1]);
  assert.deepEqual([t.good.sellCount, t.mixed.sellCount, t.bad.sellCount], [40, 28, 21]);
});

test('Money in & out: table rows = chart bars', () => {
  for (const ccy of ['inr', 'usd']) {
    const model = moneyModel(trades, trades, flows, ccy, count);
    const chart = moneyChartSeries(model);
    const table = moneyTableRows(model);
    close(sum(table.map((r) => r.inV)), sum(chart.moneyIn), `money in (${ccy})`);
    close(sum(table.map((r) => r.outV)), -sum(chart.moneyOut), `money out (${ccy})`);
    assert.equal(sum(table.map((r) => r.buyV)), sum(chart.buys));
    assert.equal(sum(table.map((r) => r.sellV)), -sum(chart.sells));
  }
  const usd = moneyTableRows(moneyModel(trades, trades, flows, 'usd', count));
  const summary = load('flows.json').summary;
  close(sum(usd.map((r) => r.inV)), summary.in_usd, 'money in matches flows summary');
  close(sum(usd.map((r) => r.outV)), summary.out_usd, 'money out matches flows summary');
  assert.equal(sum(usd.map((r) => r.newMoneyBuys)), 116);
  assert.equal(sum(usd.map((r) => r.buyN)) + sum(usd.map((r) => r.sellN)), 458);
});
