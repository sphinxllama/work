// Shared by the page (client) and the capture service (server), so nothing in
// here may touch Node APIs.

export const MARKET_CHARTS = [
  { key: "es", symbol: "ES1!", name: "S&P 500 E-mini Futures" },
  { key: "nq", symbol: "NQ1!", name: "Nasdaq 100 E-mini Futures" },
  { key: "rty", symbol: "RTY1!", name: "Russell 2000 E-mini Futures" },
] as const;

export type MarketChartKey = (typeof MARKET_CHARTS)[number]["key"];

export function isMarketChartKey(value: string): value is MarketChartKey {
  return MARKET_CHARTS.some((chart) => chart.key === value);
}

const captureTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Always Berlin time, so the server and every browser render the same text. */
export function formatCaptureTime(iso: string): string {
  return `${captureTimeFormat.format(new Date(iso))} (Berlin)`;
}
