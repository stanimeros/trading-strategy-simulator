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
