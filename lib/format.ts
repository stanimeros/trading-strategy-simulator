// Fixed decimal places break down for sub-cent assets (PEPE/SHIB trade around $0.000004 —
// toFixed(4) rounds that to "0.0000"). Scale the decimal count to the price's own
// magnitude instead, so both BTC and meme coins show meaningful digits.
export function formatPrice(price: number): string {
  if (price === 0) return "0.00";
  const abs = Math.abs(price);
  if (abs >= 1) return price.toFixed(2);
  if (abs >= 0.01) return price.toFixed(4);
  const decimals = Math.min(10, Math.max(4, -Math.floor(Math.log10(abs)) + 3));
  return price.toFixed(decimals);
}

export function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// Trade holding periods here range from a few hours (intraday strategies) to multiple
// weeks (weekly-momentum) — a single unit would either be unreadable at one end or the
// other, so switch units by magnitude: hours under a day, days under a week, weeks above.
export function formatHoldDuration(hours: number): string {
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  if (days < 7) return `${days.toFixed(1)}d`;
  return `${(days / 7).toFixed(1)}w`;
}
