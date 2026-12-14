// Exact-number fixture test for the client file Report_Purchases_and_Sales_Till_29102026.xlsx.
// If the parser or decision logic drifts, these numbers will catch it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { parseReport } from '../lib/excel.mjs';
import { buildDecisions } from '../lib/decisions.mjs';
import { companyKeyForIsin } from '../lib/config.mjs';
import { ROOT } from '../lib/util.mjs';

const FILE = path.join(ROOT, 'data', 'raw', 'Report_Purchases_and_Sales_Till_29102026.xlsx');

test('client report parses to the exact verified numbers', { skip: !fs.existsSync(FILE) && 'fixture file missing' }, async () => {
  const rep = await parseReport(FILE);

  assert.equal(rep.sheetRows, 2169, 'sheet rows');
  assert.equal(rep.transactions.length, 539, 'transactions');
  assert.equal(rep.counts.Buy, 375, 'buys');
  assert.equal(rep.counts.Sell, 96, 'sells');
  assert.equal(rep.counts.SpotFX, 68, 'SpotFX');
  assert.equal(rep.counts.other, 0, 'unknown types');

  assert.equal(Math.round(rep.sumBook * 100), 335704940, 'Book Amount total');
  assert.equal(Math.round(rep.total * 100), 335704940, 'sheet Total:');
  for (const v of rep.validation) assert.ok(v.ok, `validation ${v.key}: ${v.detail}`);

  const dates = rep.transactions.map((t) => t.trade_date).sort();
  assert.equal(dates[0], '2022-01-06', 'first trade');
  assert.equal(dates.at(-1), '2026-09-30', 'last trade');

  const fills = rep.transactions.filter((t) => t.type === 'Buy' || t.type === 'Sell');
  assert.equal(fills.length, 471, 'buy/sell fills');
  assert.equal(new Set(fills.map((t) => t.investment_id)).size, 40, 'distinct ISINs');
  assert.equal(new Set(fills.map((t) => companyKeyForIsin(t.investment_id))).size, 36, 'distinct companies');

  const decisions = buildDecisions(fills);
  assert.equal(decisions.length, 458, 'decisions');
  assert.equal(decisions.filter((d) => d.side === 'Buy').length, 369, 'buy decisions');
  assert.equal(decisions.filter((d) => d.side === 'Sell').length, 89, 'sell decisions');
  assert.equal(new Set(decisions.map((d) => d.id)).size, 458, 'unique decision ids');
});
