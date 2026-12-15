// Unit tests for the pieces that do not need the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJsonArray, validateThemeItems, parseCsv, dailyResetBasket } from '../lib/themes.mjs';
import { callClaude, modelChain, DEFAULT_MODEL_CHAIN } from '../lib/bedrock.mjs';
import { valuationCheck, trafficLight } from '../lib/checks.mjs';
import { positionMeter, positionBand, sma, idxOnOrBefore } from '../lib/series.mjs';
import { calibrateSplits } from '../lib/prices.mjs';
import { flagFlows } from '../lib/flows.mjs';
import { splitFactorAfter } from '../lib/yahoo.mjs';

test('series helpers', () => {
  assert.deepEqual(sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  assert.equal(idxOnOrBefore(['2024-01-01', '2024-01-03'], '2024-01-02'), 0);
  assert.equal(idxOnOrBefore(['2024-01-01', '2024-01-03'], '2023-12-31'), -1);
  const close = [10, 20, 30, 40, 50];
  assert.equal(positionMeter(close, 0, 2).position, 0);
  assert.equal(positionMeter(close, 4, 2).position, 100);
  assert.equal(positionMeter(close, 3, 2).partial, true);
  assert.equal(positionBand(33.4), 'Near bottom');
  assert.equal(positionBand(66), 'Middle');
  assert.equal(positionBand(67), 'Near top');
});

test('split factor counts only splits after the trade', () => {
  const splits = [{ date: '2023-03-02', ratio: 2 }, { date: '2024-09-13', ratio: 5 }];
  assert.equal(splitFactorAfter(splits, '2022-01-01'), 10);
  assert.equal(splitFactorAfter(splits, '2023-03-02'), 5);
  assert.equal(splitFactorAfter(splits, '2025-01-01'), 1);
});

test('split calibration folds a missing clean factor into the split', () => {
  const stock = { first: '2022-01-01', dates: ['2022-01-03', '2023-04-03'], close: [100, 100], splits: [{ date: '2023-03-02', ratio: 2, text: '2:1' }] };
  const ds = [{ trade_date: '2022-01-03', avg_price: 400 }, { trade_date: '2023-04-03', avg_price: 101 }];
  const notes = calibrateSplits('TEST', ds, stock);
  assert.equal(stock.splits[0].ratio, 4);
  assert.equal(notes.length, 1);
});

test('valuation check: too new, short history, losses, above/below', () => {
  const weekly = [];
  for (let d = Date.parse('2018-01-05'); d <= Date.parse('2024-06-28'); d += 7 * 86400000) weekly.push([new Date(d).toISOString().slice(0, 10), 20]);
  weekly[weekly.length - 1][1] = 30;
  // full period: no short-history mark
  const r = valuationCheck(weekly, '2024-06-28', 3);
  assert.equal(r.value, true);
  assert.ok(r.avg > 20 && r.avg < 21);
  assert.equal(r.short_months, undefined);
  // under 52 weeks of history: still skipped, with the plain note
  assert.equal(valuationCheck(weekly, '2018-12-01', 3).reason, 'Company too new: less than 1 year of history');
  // 52 weeks or more but under 3 years: compared with what exists, marked as short history
  const s = valuationCheck(weekly, '2020-06-01', 3);
  assert.equal(s.value, false);
  assert.equal(s.avg, 20);
  assert.equal(s.short_months, 29);
  // the 5-year check uses up to 5 years, and is short when there are fewer
  assert.equal(valuationCheck(weekly, '2022-06-01', 5).short_months, 53);
  assert.equal(valuationCheck(weekly, '2024-06-28', 5).short_months, undefined);
  // the 52-week line: 364 days after the first reading is enough, 363 is not
  assert.notEqual(valuationCheck(weekly, '2019-01-04', 3).value, null);
  assert.equal(valuationCheck(weekly, '2019-01-03', 3).value, null);
  // losses rule unchanged
  assert.match(valuationCheck(weekly, '2024-09-30', 3).reason, /losses/);
  assert.equal(valuationCheck([], '2024-01-01', 3).value, null);
});

test('traffic light: buy and sell signs, not enough data', () => {
  const c = {
    prelisting: false,
    above_100d: { value: false },
    above_200d: { value: false },
    pe_vs_3y: { value: false },
    pe_vs_5y: { value: null },
    pb_vs_3y: { value: null },
    pb_vs_5y: { value: true },
    vix_above_15: { value: true },
    markets: { smallcap250: { up_3m: true } },
  };
  const buy = trafficLight({ side: 'Buy' }, c, 'smallcap250');
  assert.equal(buy.answerable, 6);
  assert.equal(buy.met.length, 4); // below 100d, below 200d, P/E low, VIX high
  assert.equal(buy.label, 'green');
  assert.equal(buy.text, 'Well-timed buy');
  const sell = trafficLight({ side: 'Sell' }, c, 'smallcap250');
  assert.equal(sell.label, 'red');
  assert.equal(sell.text, 'Poorly timed sell');
  const thin = trafficLight({ side: 'Buy' }, { ...c, above_200d: { value: null }, pe_vs_3y: { value: null }, pb_vs_5y: { value: null }, vix_above_15: { value: null } }, 'smallcap250');
  assert.equal(thin.label, 'not_enough_data');
  assert.equal(trafficLight({ side: 'Buy' }, { ...c, prelisting: true }, 'smallcap250').text, 'Bought before listing (IPO)');
});

test('traffic light cut-offs: ≥0.66 green, ≤0.34 red, otherwise Mixed', () => {
  // five answerable signs (P/B unanswerable): vary how many are good for a buy
  const mk = (good) => {
    const flags = [true, true, true, true, true].map((_, i) => i < good);
    return {
      prelisting: false,
      above_100d: { value: !flags[0] },
      above_200d: { value: !flags[1] },
      pe_vs_3y: { value: !flags[2] },
      pe_vs_5y: { value: null },
      pb_vs_3y: { value: null },
      pb_vs_5y: { value: null },
      vix_above_15: { value: flags[3] },
      markets: { smallcap250: { up_3m: !flags[4] } },
    };
  };
  const lab = (good) => trafficLight({ side: 'Buy' }, mk(good), 'smallcap250').label;
  assert.equal(lab(4), 'green'); // 0.8
  assert.equal(lab(3), 'amber'); // 0.6 → Mixed now
  assert.equal(lab(2), 'amber'); // 0.4 → Mixed now
  assert.equal(lab(1), 'red'); // 0.2
  // 2 of 3 = 0.667 → green, 1 of 3 = 0.333 → red
  const three = { ...mk(2), above_200d: { value: null }, pe_vs_3y: { value: null } };
  assert.equal(trafficLight({ side: 'Buy' }, three, 'smallcap250').answerable, 3);
});

test('daily-reset basket: average daily move, joins on listing, ignores ±25% jumps', () => {
  const b = dailyResetBasket(
    [
      { sym: 'A', s: { dates: ['2021-01-04', '2021-01-05', '2021-01-06'], close: [100, 110, 121] } },
      { sym: 'B', s: { dates: ['2021-01-05', '2021-01-06'], close: [50, 100] } },
      { sym: 'C', s: { dates: ['2021-01-04', '2021-01-05', '2021-01-06'], close: [10, 10, 11] } },
    ],
    '2021-01-01'
  );
  assert.deepEqual(b.dates, ['2021-01-04', '2021-01-05', '2021-01-06']);
  assert.equal(b.close[0], 100);
  assert.ok(Math.abs(b.close[1] - 105) < 1e-9); // (+10% + 0%) / 2
  assert.ok(Math.abs(b.close[2] - 115.5) < 1e-9); // B's +100% ignored → (+10% + 10%) / 2
  assert.equal(b.ignored.length, 1);
});

test('money flows: new-money buys need ≥5 companies and ≥$200K in the 7 days before', () => {
  const ds = ['A', 'B', 'C', 'D', 'E'].map((c) => ({ company: c, side: 'Buy', trade_date: '2024-04-05' }));
  ds.push({ company: 'F', side: 'Buy', trade_date: '2024-05-01' });
  flagFlows(ds, [{ date: '2024-04-01', direction: 'in', usd: 250000 }]);
  assert.equal(ds.filter((d) => d.new_money).length, 5);
  assert.equal(ds[5].own_choice, true);
});

test('Claude answer parsing is defensive', () => {
  const batch = [{ symbol: 'E2E' }, { symbol: 'POLYCAB' }];
  const text = '```json\n[{"symbol":"E2E.NS","sector":"Cloud Computing","theme":"Data centers & AI cloud","role":"main player","why":"Runs GPU cloud servers for Indian AI firms","official_index":"it","peers":["NETWEB","ANANTRAJ","SIFY","TECHNOE","E2E","RAILTEL"]},' +
    '{"symbol":"POLYCAB","sector":"Cables & Wires","theme":"Data centers & AI cloud","role":"Side player","why":"Supplies the wires that power data centers","official_index":"bogus","peers":["KEI","FINCABLES","HAVELLS","RRKABEL","APARINDS"]}]\n```';
  const arr = extractJsonArray(text);
  const v = validateThemeItems(arr, batch);
  assert.deepEqual(v.problems, []);
  assert.equal(v.items[0].symbol, 'E2E');
  assert.equal(v.items[0].role, 'Main player');
  assert.ok(!v.items[0].peers.includes('E2E'), 'self removed from peers');
  assert.equal(v.items[1].official_index, null, 'unknown index coerced to null');
  assert.ok(validateThemeItems([{ symbol: 'E2E' }], batch).problems.length > 0);
  assert.equal(extractJsonArray('no json here'), null);
});

test('CSV parser handles quotes and commas', () => {
  const rows = parseCsv('a,b,c\n"x, y","he said ""hi""",z\n');
  assert.deepEqual(rows[1], ['x, y', 'he said "hi"', 'z']);
});

test('Bedrock call: no sampling params, Bearer key, retry on 429, next model on 400, text only', async () => {
  const env = { BEDROCK_API_KEY: 'test-key-123', AWS_REGION: 'us-east-1', BEDROCK_MODEL_IDS: 'model-a,model-b' };
  assert.deepEqual(modelChain(env), ['model-a', 'model-b']);
  assert.deepEqual(modelChain({}), DEFAULT_MODEL_CHAIN);
  const calls = [];
  const realFetch = globalThis.fetch;
  const realWarn = console.warn;
  const realLog = console.log;
  console.warn = () => {};
  console.log = () => {};
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const body = JSON.parse(init.body);
    assert.equal(body.inferenceConfig.temperature, undefined);
    assert.equal(body.inferenceConfig.topP, undefined);
    assert.equal(init.headers.Authorization, 'Bearer test-key-123');
    if (url.includes('model-a')) return new Response('{"message":"bad model"}', { status: 400 });
    if (calls.filter((c) => c.url.includes('model-b')).length === 1) return new Response('busy', { status: 429 });
    return new Response(JSON.stringify({ output: { message: { content: [{ reasoningContent: { text: 'x' } }, { text: '[1,' }, { text: '2]' }] } }, stopReason: 'end_turn' }), { status: 200 });
  };
  try {
    const r = await callClaude({ system: 's', user: 'u' }, env);
    assert.equal(r.text, '[1,2]');
    assert.equal(r.model, 'model-b');
    assert.equal(calls.length, 3);
    assert.ok(calls[0].url.startsWith('https://bedrock-runtime.us-east-1.amazonaws.com/model/model-a/converse'));
  } finally {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    console.log = realLog;
  }
});
