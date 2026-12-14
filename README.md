# Trading Psychology · Beas Capital

One question: **when we bought and sold, were we smart or emotional?**
A dashboard for the Dovetail Global Fund PCC – Beas Capital trade book (Indian small and mid caps, reported in USD).

## How it works

```
data/raw/*.xlsx  ─┐
Yahoo prices     ─┼─►  npm run data  ─►  public/data/*.json  ─►  React app (npm run build → dist/)
Screener P/E, P/B ┤
Claude (Bedrock) ─┘   (sector themes → data/themes.csv)
```

| Path | What it is |
| --- | --- |
| `data/raw/` | The client Excel. The newest `.xlsx` here is used. |
| `data/stock-master.json` | ISIN → ticker, short name, Yahoo and Screener ids. Generated once; edit by hand freely. |
| `data/themes.csv` | Sector / theme / main-or-side player per company. Claude fills empty rows; set `checked_by_human` to `yes` to lock a row. |
| `data/cache/` | Raw downloads (not committed). |
| `scripts/build-data.mjs` | The pipeline entry point. Library code in `scripts/lib/`, tests in `scripts/tests/`. |
| `scripts/lib/config.mjs` | Hand-checked reference data: same-company ISIN pairs, indices, money-flow rules, and `TRADE_TAGS` (e.g. special deals). |
| `public/data/` | Generated JSON the app reads (`meta`, `trades`, `flows`, `market`, `base-rates`, `themes`, `stocks/*`). |
| `src/` | The app (React 18 + TypeScript + Vite + Tailwind + ECharts). |
| `.github/workflows/build-data.yml` | Rebuilds the data weekly and whenever the inputs change. |

## Commands

```bash
npm ci            # install
npm run data      # rebuild public/data from the Excel + market data
npm test          # exact-number fixture test + unit tests
npm run dev       # local app
npm run build     # production build into dist/
```

`npm run data -- --force-themes` (or the workflow's **force_themes** box) re-tags every theme row not checked by a human.

## Settings the pipeline reads

| Name | Where | Purpose |
| --- | --- | --- |
| `BEDROCK_API_KEY` | GitHub Actions **secret** | Claude on Amazon Bedrock for sector themes. Missing → themes show “Being prepared”. |
| `AWS_REGION` | GitHub Actions **variable** | Bedrock region, e.g. `us-east-1`. |
| `BEDROCK_MODEL_IDS` | GitHub Actions variable (optional) | Comma list that overrides the model chain. |

## What's in the app

| Tab | Sub-tabs |
| --- | --- |
| The Checklist | **Buys vs Sells** (landing view) · **By Month** |
| Timing | **Stock by Stock** · **Buy-the-Dip Meter** · **What Happened Next** |
| Market Mood | **Market Trend** · **Fear Meter** · **Money In & Out** |
| Sector Cycles | **Theme Timeline** · **Main or Side Player** |
| Trade Book | every decision, with search, filters, row detail and **Download Excel** |

Every view follows the global controls (Year, All trades / Own choices, Count / Amount, ₹ / $, Market).
Screenshots: `docs/screenshots/phase3/`.

## Owner guide (plain English)

**Add a new client Excel**
1. Put the new `.xlsx` in `data/raw/` (the newest file there is used).
2. Run `npm run data`. While GitHub Actions is blocked by billing, ask a Claude Code session to do this and commit the result.
3. The run stops with a clear message if the file does not add up. Check `/#/health` afterwards.

**Review the sector themes**
1. Open `data/themes.csv` (or the **Review themes** button on Sector Cycles → Main or Side Player).
2. Fix any theme, role (`Main player` / `Side player`), why or peers. Peers are NSE symbols separated by `;`.
3. Set `checked_by_human` to `yes` on each row you have checked. Those rows are never changed again by the pipeline.
4. Run `npm run data` and commit.

**Weekly refresh**: the `Build data` workflow refreshes prices every Sunday, but only once the GitHub billing problem is fixed.

**Keep the site private**: keep Cloudflare Access switched on for the Worker, with the approved-emails policy.

The internal data-health page is at `/#/health` (not linked in the menu).

Deploy note: Cloudflare Workers serves page links through `wrangler.jsonc` (`not_found_handling`). Do not add a `public/_redirects` file.
