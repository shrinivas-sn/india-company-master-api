export const CIN_PATTERN = '^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$';
export const LLPIN_PATTERN = '^[A-Z]{3}-[0-9]{4}$';

// Splits an identifier into the parts its format encodes. Returns null when it is neither.
export function decodeId(raw) {
  const id = String(raw || '').trim().toUpperCase();
  if (new RegExp(LLPIN_PATTERN).test(id)) return { type: 'LLPIN (Limited Liability Partnership)', parts: [['LLPIN', id]] };
  if (!new RegExp(CIN_PATTERN).test(id)) return null;
  return {
    type: 'CIN (Company)',
    parts: [
      ['Listing status', id[0] === 'L' ? 'L: listed' : 'U: unlisted'],
      ['Industry code (NIC)', id.slice(1, 6)],
      ['State code', id.slice(6, 8)],
      ['Year of incorporation', id.slice(8, 12)],
      ['Company type', id.slice(12, 15)],
      ['Registration number', id.slice(15)],
    ],
  };
}
