// Values exactly as the data files store them. Code matches against these, but they are NEVER shown:
// every one has a plain display name in words.ts. (This is the one file the jargon test skips.)
export const ROLE = { direct: 'Main player', indirect: 'Side player' } as const;
export const BAND = { low: 'Near bottom', mid: 'Middle', high: 'Near top' } as const;
export const DATA_FILE = { sectors: 'themes.json' } as const;
export const IPO_TEXT = 'Bought before listing (IPO)';
