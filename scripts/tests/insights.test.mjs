// Every insight must say exactly what its proof card shows, and point at a real tab and card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/util.mjs';
import { buildInsights } from '../../src/lib/insights.ts';
import { habitModel } from '../../src/lib/cardData.ts';

const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', f), 'utf8'));
const trades = load('trades.json');
const baseRates = load('base-rates.json');
const flows = load('flows.json').flows;
const src = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');

test('insights: plain, ordered, and each one matches the card that proves it', () => {
  const list = buildInsights({ trades, allTrades: trades, baseRates, flows, market: 'smallcap250', year: 'all', sectors: { exited: 3, soldBefore: 2 } });
  assert.ok(list.length >= 6, 'enough conclusions');
  // good first, then worth fixing, then facts
  const rank = { good: 0, bad: 1, same: 2 };
  list.forEach((x, i) => i && assert.ok(rank[list[i - 1].tone] <= rank[x.tone], 'ordered by tone'));
  // habit insights use the very numbers of the habit rows
  const rows = [...habitModel(trades, baseRates, 'smallcap250', () => 1, 'Buy'), ...habitModel(trades, baseRates, 'smallcap250', () => 1, 'Sell')];
  for (const x of list.filter((i) => i.proof.startsWith('habit-'))) {
    const r = rows.find((h) => `habit-${h.key}` === x.proof);
    assert.ok(r, `habit row for ${x.proof}`);
    assert.ok(x.text.includes(`${Math.round(r.did)}%`) && x.text.includes(`pure luck: ${Math.round(r.random)}%`), x.text);
    assert.equal(x.tone, r.verdict === 'better' ? 'good' : 'bad');
  }
  // every proof target exists on its page
  const where = { habits: ['components/charts/HabitBars.tsx', 'tabs/checklist/BuysVsSells.tsx', 'tabs/timing/BuyTheDip.tsx'], after: ['tabs/timing/WhatNext.tsx'], sectors: ['tabs/cycles/ThemeTimeline.tsx'], market: ['tabs/market/MarketMoney.tsx'] };
  for (const x of list) {
    const code = where[x.tab].map(src).join('\n');
    const ok = x.proof.startsWith('habit-') ? code.includes('proof-habit-${') : code.includes(`"proof-${x.proof}"`);
    assert.ok(ok, `proof target for ${x.key} on ${x.tab}`);
  }
  // the agreed headline survives
  assert.ok(list.some((x) => x.text === '67% of sells came when the stock was expensive (pure luck: 42%)'));
});
