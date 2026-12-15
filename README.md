# trading-strategy-simulator

A paper-trading sandbox that asks one honest question: does any trading strategy actually hold up on real prices, once
you check it properly for overfitting? No real money, no exchange account, no API keys.

## Findings so far

**20 assets × 13 strategies, 205 valid pairs: zero confirmed, one probable.**

- A pair is **confirmed** only if it passes two independent overfitting checks on held-out test data: Deflated Sharpe
  Ratio ≥ 0.95 and Probability of Backtest Overfitting ≤ 0.5. **Probable** is DSR ≥ 0.80 and PBO ≤ 0.6.
- The one probable pair is gold (XAU) with Ichimoku Cloud: Sharpe 1.49, DSR 0.86, PBO 0.36 over 38 test trades, with
  near-identical configs from 5 independently seeded searches.
- Earlier "wins" vanished once the checks got stricter (30-trade minimum, the true search width in DSR, seeded search).
  Sources and reasoning are in [`literature/`](literature/).

## How it works

1. **`/data`** downloads each coin's full hourly history from Binance's public API (gold via PAXG) and caches it.
2. **`/optimize`** splits each coin's history 60/20/20 into train, validation and test, searches every strategy's
   parameters on train (grid search, then Variable Neighborhood Search), picks the winner on validation, and scores it
   once on test with DSR and PBO.
3. **`/simulator`** replays any winning config on the test period: equity curve, buy/sell markers and trade log.

Fees and per-asset slippage are included. Full details, the code layout and how to add a strategy or coin are in
[`docs/how-it-works.md`](docs/how-it-works.md).

## Run it

```bash
npm install
npm run dev    # http://localhost:3000
```

Set `SITE_PASSWORD` to put the app behind a login page. The UI is in Greek, with trading terms kept in English.

## License

MIT. Paper trading only: this is a research tool, not financial advice.
