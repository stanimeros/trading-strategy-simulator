"use client";

import { useEffect, useMemo, useState } from "react";
import EquityChart from "@/app/components/EquityChart";
import { BacktestResult, StrategyParamSchema } from "@/lib/types";

interface AssetOption {
  id: string;
  symbol: string;
  name: string;
}

interface StrategyOption {
  id: string;
  name: string;
  description: string;
  paramSchema: StrategyParamSchema[];
}

export default function DashboardPage() {
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);

  const [assetId, setAssetId] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [days, setDays] = useState(30);
  const [initialCapital, setInitialCapital] = useState(1000);
  const [feePct, setFeePct] = useState(0.1);
  const [params, setParams] = useState<Record<string, number>>({});

  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => {
        setAssets(data.assets);
        setStrategies(data.strategies);
        if (data.assets[0]) setAssetId(data.assets[0].id);
        if (data.strategies[0]) {
          setStrategyId(data.strategies[0].id);
          const defaults: Record<string, number> = {};
          for (const s of data.strategies[0].paramSchema) defaults[s.key] = s.default;
          setParams(defaults);
        }
      });
  }, []);

  const selectedStrategy = useMemo(
    () => strategies.find((s) => s.id === strategyId),
    [strategies, strategyId]
  );

  function handleStrategyChange(id: string) {
    setStrategyId(id);
    const strat = strategies.find((s) => s.id === id);
    const defaults: Record<string, number> = {};
    for (const s of strat?.paramSchema ?? []) defaults[s.key] = s.default;
    setParams(defaults);
  }

  async function runBacktest() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId, strategyId, params, days, initialCapital, feePct }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Backtest failed");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Paper Trading Strategy Simulator</h1>
          <p className="text-sm text-gray-500">
            Backtest simple strategies against real historical prices. No real money is involved.
          </p>
        </header>

        <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="flex flex-col gap-1 text-sm">
              Asset
              <select
                className="border rounded px-2 py-1.5"
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.symbol} — {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Strategy
              <select
                className="border rounded px-2 py-1.5"
                value={strategyId}
                onChange={(e) => handleStrategyChange(e.target.value)}
              >
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Backtest period (days)
              <input
                type="number"
                min={7}
                max={90}
                className="border rounded px-2 py-1.5"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Initial capital ($)
              <input
                type="number"
                min={1}
                className="border rounded px-2 py-1.5"
                value={initialCapital}
                onChange={(e) => setInitialCapital(Number(e.target.value))}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm">
              Fee per trade (%)
              <input
                type="number"
                min={0}
                step={0.05}
                className="border rounded px-2 py-1.5"
                value={feePct}
                onChange={(e) => setFeePct(Number(e.target.value))}
              />
            </label>

            {selectedStrategy?.paramSchema.map((schema) => (
              <label key={schema.key} className="flex flex-col gap-1 text-sm">
                {schema.label}
                <input
                  type="number"
                  min={schema.min}
                  max={schema.max}
                  step={schema.step}
                  className="border rounded px-2 py-1.5"
                  value={params[schema.key] ?? schema.default}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, [schema.key]: Number(e.target.value) }))
                  }
                />
              </label>
            ))}
          </div>

          {selectedStrategy && (
            <p className="text-xs text-gray-500">{selectedStrategy.description}</p>
          )}

          <button
            onClick={runBacktest}
            disabled={loading || !assetId || !strategyId}
            className="bg-gray-900 text-white rounded px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Running…" : "Run backtest"}
          </button>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </section>

        {result && (
          <section className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Final balance" value={`$${result.finalBalance.toFixed(2)}`} />
              <StatCard
                label="Total return"
                value={`${result.totalReturnPct.toFixed(2)}%`}
                positive={result.totalReturnPct >= 0}
              />
              <StatCard
                label="Max drawdown"
                value={`${result.maxDrawdownPct.toFixed(2)}%`}
                positive={false}
              />
              <StatCard label="Sharpe ratio" value={result.sharpeRatio.toFixed(2)} />
              <StatCard label="Win rate" value={`${result.winRate.toFixed(1)}%`} />
              <StatCard label="# Trades" value={String(result.numTrades)} />
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
              <h2 className="text-sm font-medium mb-3">Equity curve</h2>
              <EquityChart points={result.equityCurve} />
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 overflow-x-auto">
              <h2 className="text-sm font-medium mb-3">Trade log</h2>
              {result.trades.length === 0 ? (
                <p className="text-sm text-gray-500">No trades were triggered in this period.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b">
                      <th className="py-1.5 pr-4">Entry date</th>
                      <th className="py-1.5 pr-4">Entry price</th>
                      <th className="py-1.5 pr-4">Exit date</th>
                      <th className="py-1.5 pr-4">Exit price</th>
                      <th className="py-1.5 pr-4">P&amp;L</th>
                      <th className="py-1.5 pr-4">P&amp;L %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trades.map((t, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-1.5 pr-4">{t.entryDate}</td>
                        <td className="py-1.5 pr-4">${t.entryPrice.toFixed(4)}</td>
                        <td className="py-1.5 pr-4">{t.exitDate}</td>
                        <td className="py-1.5 pr-4">${t.exitPrice.toFixed(4)}</td>
                        <td className={`py-1.5 pr-4 ${t.pnl >= 0 ? "text-green-600" : "text-red-600"}`}>
                          ${t.pnl.toFixed(2)}
                        </td>
                        <td className={`py-1.5 pr-4 ${t.pnlPct >= 0 ? "text-green-600" : "text-red-600"}`}>
                          {t.pnlPct.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
  const color =
    positive === undefined ? "text-gray-900" : positive ? "text-green-600" : "text-red-600";
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-lg font-semibold ${color}`}>{value}</div>
    </div>
  );
}
