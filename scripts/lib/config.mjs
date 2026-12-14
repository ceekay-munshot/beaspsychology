// Fixed reference data for the pipeline. Edit with care: every value here was checked by hand.

/** Old ISIN + new ISIN of the same company (face-value change, rename, merger) → one company. */
export const SAME_COMPANY = [
  { isins: ['INE967H01017', 'INE967H01025'], symbol: 'KIMS' },
  { isins: ['INE255Z01019', 'INE255Z01027'], symbol: 'E2E' },
  { isins: ['INE111Q01013', 'INE111Q01021'], symbol: 'PDSL' },
  { isins: ['INE466L01020', 'INE466L01038'], symbol: '360ONE' },
];

/** ISINs that Yahoo search cannot resolve (old ISINs) → NSE symbol. */
export const MANUAL_SYMBOLS = {
  INE111Q01013: 'PDSL', // old ISIN of PDS Ltd
  INE466L01020: '360ONE', // IIFL Wealth, renamed 360 ONE WAM
};

/** ISIN → company key used for grouping (before the stock master exists). */
export function companyKeyForIsin(isin) {
  for (const g of SAME_COMPANY) if (g.isins.includes(isin)) return g.isins[g.isins.length - 1];
  return isin;
}

export const PRICE_START = '2016-01-01';
export const OUTPUT_START = '2021-01-01';

export const MARKETS = {
  smallcap250: { key: 'smallcap250', name: 'Nifty Smallcap 250', yahoo: 'NIFTYSMLCAP250.NS', color: '#8B5CF6' },
  nifty50: { key: 'nifty50', name: 'Nifty 50', yahoo: '^NSEI', color: '#6366F1' },
  midcap150: { key: 'midcap150', name: 'Nifty Midcap 150', yahoo: 'NIFTYMIDCAP150.NS', color: '#0EA5E9' },
};
export const VIX_SYMBOL = '^INDIAVIX';

/** Official NSE sector indices that Yahoo carries. */
export const SECTOR_INDICES = {
  bank: { name: 'Nifty Bank', yahoo: '^NSEBANK' },
  it: { name: 'Nifty IT', yahoo: '^CNXIT' },
  pharma: { name: 'Nifty Pharma', yahoo: '^CNXPHARMA' },
  auto: { name: 'Nifty Auto', yahoo: '^CNXAUTO' },
  fmcg: { name: 'Nifty FMCG', yahoo: '^CNXFMCG' },
  realty: { name: 'Nifty Realty', yahoo: '^CNXREALTY' },
  metal: { name: 'Nifty Metal', yahoo: '^CNXMETAL' },
  energy: { name: 'Nifty Energy', yahoo: '^CNXENERGY' },
  infra: { name: 'Nifty Infra', yahoo: '^CNXINFRA' },
  psubank: { name: 'Nifty PSU Bank', yahoo: '^CNXPSUBANK' },
  consumption: { name: 'Nifty India Consumption', yahoo: '^CNXCONSUM' },
  finserv: { name: 'Nifty Financial Services', yahoo: 'NIFTY_FIN_SERVICE.NS' },
};

export const THEME_COLORS = [
  '#6366F1', '#EC4899', '#14B8A6', '#F59E0B', '#8B5CF6', '#06B6D4',
  '#84CC16', '#F43F5E', '#0EA5E9', '#A855F7', '#10B981', '#FB923C',
];

/** Horizons for "what happened next", in trading days. */
export const HORIZONS = { '3m': 63, '6m': 126, '12m': 252 };

/** Money-flow rules (§11). */
export const FLOW_RULES = {
  newMoney: { minCompanies: 5, minUsd: 200000, daysBefore: 7 },
  withdrawal: { minCompanies: 3, minUsd: 50000, daysAround: 10 },
};

export const VIX_LINE = 15;

/**
 * Hand-confirmed tags for individual decisions (id = date-SYMBOL-B/S). A tag never changes the checks
 * or the "Own choices" filter; it explains the trade in tooltips and the Trade Book.
 */
export const TRADE_TAGS = {
  '2024-09-19-E2E-B': { kind: 'special_deal', text: 'Special deal (preferential allotment)' },
};
