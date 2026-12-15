// For three cards, the Table view must show the same numbers as the Chart view.
// Loads the app's own card models (src/lib/cardData.ts) — Node 22 runs TypeScript files directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/util.mjs';
import { checkModel, checkChartRows, checkTableRows, lightsModel, lightsTableRows, moneyModel, moneyChartSeries, moneyTableRows } from '../../src/lib/cardData.ts';

const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', f), 'utf8'));
const trades = load('trades.json');
const baseRates = load('base-rates.json');
const flows = load('flows.json').flows;
const count = () => 1;
const amount = (t) => t.value_inr;
const sum = (xs) => xs.reduce((a, b) => a + (b ?? 0), 0);
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), `${msg}: ${a} vs ${b}`);

test('How often each check was true: table rows = chart bars', () => {
  for (const w of [count, amount]) {
    const model = checkModel(trades, baseRates, 'smallcap250', w);
    const chart = checkChartRows(model, 'pct');
    const chartAbs = checkChartRows(model, 'abs');
    const table = checkTableRows(model);
    assert.equal(table.length, chart.length);
    table.forEach((r, i) => {
      assert.equal(r.key, chart[i].key);
      assert.equal(r.buyPct, chart[i].buy, `buy % ${r.key}`);
      assert.equal(r.sellPct, chart[i].sell, `sell % ${r.key}`);
      assert.equal(r.normal, chart[i].buyNormal, `normal ${r.key}`);
      if (chartAbs[i].buy != null) close(r.buyYesW, chartAbs[i].buy, `buy amount ${r.key}`);
    });
    close(sum(table.map((r) => r.buyYesW)), sum(chartAbs.map((r) => r.buy)), 'total of buy bars');
    close(sum(table.map((r) => r.sellYesW)), sum(chartAbs.map((r) => r.sell)), 'total of sell bars');
  }
  // the agreed headline numbers, straight from the table rows
  const t = Object.fromEntries(checkTableRows(checkModel(trades, baseRates, 'smallcap250', count)).map((r) => [r.key, r]));
  assert.equal(t.above_100d.buyPct.toFixed(1), '39.9');
  assert.equal(t.above_100d.buyYes, 144);
  assert.equal(t.above_100d.buyN, 361);
  assert.equal(t.above_200d.sellPct.toFixed(1), '56.8');
  assert.equal(t.pe_vs_3y.sellPct.toFixed(1), '75.8');
  assert.equal(t.vix_above_15.buyPct.toFixed(1), '54.1');
  assert.equal(t.vix_above_15.normal.toFixed(1), '37.7');
  assert.equal(t.vix_above_15.sellPct.toFixed(1), '18.0');
});

test('Traffic lights: table rows = chart segments', () => {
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
  assert.deepEqual([t.well.buyCount, t.mixed.buyCount, t.poor.buyCount, t.na.buyCount, t.ipo.buyCount], [167, 59, 135, 7, 1]);
  assert.deepEqual([t.well.sellCount, t.mixed.sellCount, t.poor.sellCount], [40, 28, 21]);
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
