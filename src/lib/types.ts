// Shapes of the generated JSON in public/data/. Kept in step with scripts/build-data.mjs.
import type { MarketKey } from './palette';

export type Side = 'Buy' | 'Sell';
export type HorizonKey = '3m' | '6m' | '12m';
export type LabelKey = 'green' | 'amber' | 'red' | 'not_enough_data';

export interface Check {
  value: boolean | null;
  reason?: string;
  close?: number;
  avg?: number;
  now?: number;
  history_from?: string;
  /** set when the P/E or P/B average used less than the full 3 or 5 years: months of history used */
  short_months?: number;
}

export interface MarketCheck {
  up_3m: boolean | null;
  change_3m: number | null;
  above_200d: boolean | null;
  reason?: string;
}

export interface AfterMarket {
  change: number | null;
  beat_market: number | null;
}
export interface After {
  end_date: string;
  stock: number;
  markets: Record<MarketKey, AfterMarket>;
  verdict?: 'It fell (good sell)' | 'It kept rising (sold early)';
}

export interface Checks {
  prelisting: boolean;
  reason?: string;
  listed_on?: string;
  price_date?: string;
  close?: number;
  above_100d: Check;
  above_200d: Check;
  pe_vs_3y: Check;
  pe_vs_5y: Check;
  pb_vs_3y: Check;
  pb_vs_5y: Check;
  vix: number | null;
  vix_above_15: Check;
  markets: Record<MarketKey, MarketCheck>;
  position: number | null;
  position_band: 'Near bottom' | 'Middle' | 'Near top' | null;
  position_partial: boolean | null;
  after: Record<HorizonKey, After | null>;
  after_reason?: string;
}

export interface Label {
  label: LabelKey;
  text: string;
  score: number | null;
  met: string[];
  missed: string[];
  answerable: number;
}

export interface Fill {
  tran_id: string;
  isin: string;
  qty: number;
  price: number;
  settle_date: string | null;
  value_inr: number;
  value_usd: number;
  split_factor: number;
  price_adj: number;
  qty_adj: number;
}

export interface TradeTag {
  kind: 'ipo' | 'special_deal';
  text: string;
}

export interface Trade {
  id: string;
  company: string;
  name: string;
  side: Side;
  trade_date: string;
  year: number;
  month: number;
  qty: number;
  qty_adj: number;
  value_inr: number;
  value_usd: number;
  avg_price: number;
  avg_price_adj: number | null;
  price_vs_close: number | null;
  off_market: boolean;
  /** explains unusual trades (IPO, special deal); never changes checks or Own choices */
  tags: TradeTag[];
  isins: string[];
  new_money: boolean;
  withdrawal: boolean;
  own_choice: boolean;
  flow_link: { date: string; usd: number; direction: 'in' | 'out' } | null;
  companies_same_day: number;
  checks: Checks;
  label: Record<MarketKey, Label>;
  fills: Fill[];
}

export interface Flow {
  date: string;
  settle_date: string | null;
  direction: 'in' | 'out';
  usd: number;
  inr: number;
  fx_rate: number | null;
  tran_id: string;
}
export interface FlowsFile {
  flows: Flow[];
  summary: FlowSummary;
  rules: { new_money: string; withdrawal: string };
}
export interface FlowSummary {
  in_count: number;
  out_count: number;
  in_usd: number;
  out_usd: number;
  new_money_buys: number;
  withdrawal_sells: number;
  own_choice_decisions: number;
}

export interface MarketFile {
  dates: string[];
  vix: { name: string; symbol: string; close: (number | null)[] };
  markets: Record<MarketKey, { name: string; symbol: string; color: string; close: (number | null)[]; avg200: (number | null)[] }>;
}

export interface Share {
  pct: number | null;
  days?: number;
  companies?: number;
}
export type StockCheckKey = 'above_100d' | 'above_200d' | 'pe_vs_3y' | 'pe_vs_5y' | 'pb_vs_3y' | 'pb_vs_5y';
export interface BaseRates {
  period: { from: string; to: string };
  vix_above_15: Share;
  markets: Record<MarketKey, { up_3m: Share; above_200d: Share }>;
  stock: Record<StockCheckKey, Share>;
  per_company: Record<string, Record<StockCheckKey, Share> | null>;
}

export interface Validation {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}
export interface Coverage {
  symbol: string;
  name: string;
  isins: string[];
  exchange: string;
  price_from: string | null;
  nse_from: string | null;
  bse_days_added: number;
  splits: string[];
  pe_points: number;
  pb_points: number;
  pe_from: string | null;
  valuation_basis: string | null;
  decisions: number;
  buys: number;
  sells: number;
  first_trade: string | null;
  checks_answered_pct: number | null;
  prelisting_trades: number;
  median_price_gap_pct: number | null;
  screener_url: string | null;
}
export interface PriceFactor {
  symbol: string;
  name: string;
  date: string;
  factor: number;
  yahoo_factor: number | null;
  kind: 'yahoo' | 'corrected' | 'bse_rescale';
  reason: string;
  trades_adjusted: number;
}

export interface Meta {
  generated_at: string;
  source_file: string;
  fund: string;
  report_updated_through: string;
  period: { from: string; to: string; raw: string } | null;
  trades_till: string;
  first_trade: string;
  prices_as_of: string;
  counts: {
    sheet_rows: number;
    transactions: number;
    buy_fills: number;
    sell_fills: number;
    spotfx: number;
    isins: number;
    companies: number;
    decisions: number;
    buy_decisions: number;
    sell_decisions: number;
    book_amount_total: number;
  };
  validation: Validation[];
  excel_exceptions: string | null;
  markets: Record<MarketKey, { name: string; color: string; from: string }>;
  horizons: Record<HorizonKey, number>;
  coverage: Coverage[];
  price_factors: PriceFactor[];
  tagged_trades: { id: string; name: string; side: Side; date: string; tags: TradeTag[]; own_choice: boolean; price_vs_close: number | null }[];
  flows: FlowSummary;
  trial: Record<string, number | null>;
  themes: {
    status: 'ready' | 'partial' | 'pending';
    model: string | null;
    tagging: { status: string; tagged: number; waiting: number } | null;
    rows_total: number;
    rows_checked_by_human: number;
    theme_count: number;
  };
  bedrock_model: string | null;
  warnings: string[];
  build_seconds: number;
}

export interface AppData {
  meta: Meta;
  trades: Trade[];
  market: MarketFile;
  flows: FlowsFile;
  baseRates: BaseRates;
}

/** public/data/stocks/{SYMBOL}.json */
export interface StockFile {
  symbol: string;
  name: string;
  isins: string[];
  exchange: string;
  splits: { date: string; ratio: number; text?: string }[];
  daily: { dates: string[]; close: (number | null)[]; avg100: (number | null)[]; avg200: (number | null)[] };
  valuation: {
    basis: { pe: string; pb: string };
    columns: ['date', 'value', 'avg_3y', 'avg_5y'];
    pe: [string, number, number | null, number | null][];
    pb: [string, number, number | null, number | null][];
    history_from: { pe: string | null; pb: string | null };
  } | null;
  decision_ids: string[];
  normal_day: Record<string, Share> | null;
  theme: unknown;
}

/** public/data/themes.json */
export interface ThemeMember {
  symbol: string;
  company: string;
  role: 'Main player' | 'Side player';
  why: string;
  checked_by_human: boolean;
}
export interface ThemeCycle {
  first_buy: string;
  still_held: boolean;
  last_sell: string | null;
  peak: { date: string; value: number; window_complete: boolean } | null;
  /** positive = sold this many days BEFORE the peak; negative = after */
  days_sold_before_peak: number | null;
  pct_below_peak: number | null;
  position_at_first_buy: number | null;
  band_at_first_buy: 'Near bottom' | 'Middle' | 'Near top' | null;
}
export interface Theme {
  name: string;
  color: string;
  sectors: string[];
  members: ThemeMember[];
  peers: { symbol: string; in_basket: boolean }[];
  peers_rejected: { symbol: string; reason: string }[];
  basket_size: number;
  basket_base: string | null;
  basket: [string, number][];
  official: { key: string; name: string; points: [string, number][] } | null;
  cycle?: ThemeCycle;
}
export interface ThemeStock {
  theme: string;
  role: 'Main player' | 'Side player';
  sector: string;
  why: string;
  official_index: string | null;
  peers: string[];
  peers_rejected: string[];
  checked_by_human: boolean;
  holding: { from: string; to: string; still_holding: boolean } | null;
  peak: { date: string; value: number; window_complete: boolean } | null;
  sell_vs_peak_days: number | null;
  trades: { id: string; side?: Side; date?: string; position: number | null; band?: 'Near bottom' | 'Middle' | 'Near top'; partial?: boolean }[];
}
export interface ThemesFile {
  status: 'ready' | 'partial' | 'pending';
  model: string | null;
  rows_total: number;
  rows_checked_by_human: number;
  themes: Theme[];
  stocks: Record<string, ThemeStock>;
}
