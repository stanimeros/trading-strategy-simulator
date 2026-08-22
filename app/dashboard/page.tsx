"use client";

import { useEffect, useMemo, useState } from "react";
import EquityChart from "@/app/components/EquityChart";
import { BacktestResult, Granularity, StrategyParamSchema } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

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
  const [granularity, setGranularity] = useState<Granularity>("daily");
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

  function handleStrategyChange(id: string | null) {
    if (!id) return;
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
        body: JSON.stringify({
          assetId,
          strategyId,
          params,
          days,
          granularity,
          initialCapital,
          feePct,
        }),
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
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Trading Strategy Simulator</h1>
            <Badge variant="secondary">paper trading — no real money</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Backtest simple strategies against real historical prices.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
            <CardDescription>Pick an asset and strategy, tune the parameters, then run.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Asset</Label>
                <Select value={assetId} onValueChange={(v) => v && setAssetId(v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select asset">
                      {(value: string) => {
                        const a = assets.find((x) => x.id === value);
                        return a ? `${a.symbol} — ${a.name}` : value;
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {assets.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.symbol} — {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Strategy</Label>
                <Select value={strategyId} onValueChange={handleStrategyChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select strategy">
                      {(value: string) => strategies.find((s) => s.id === value)?.name ?? value}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {strategies.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Candle size</Label>
                <Select
                  value={granularity}
                  onValueChange={(v) => {
                    if (!v) return;
                    const g = v as Granularity;
                    setGranularity(g);
                    if (g === "hourly") setDays((d) => Math.min(90, Math.max(2, d)));
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(value: string) => (value === "hourly" ? "Hourly" : "Daily")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="hourly">Hourly (max 90 days)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Backtest period (days)</Label>
                <Input
                  type="number"
                  min={granularity === "hourly" ? 2 : 7}
                  max={90}
                  value={days}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDays(granularity === "hourly" ? Math.min(90, Math.max(2, v)) : v);
                  }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Initial capital ($)</Label>
                <Input
                  type="number"
                  min={1}
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(Number(e.target.value))}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Fee per trade (%)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.05}
                  value={feePct}
                  onChange={(e) => setFeePct(Number(e.target.value))}
                />
              </div>

              {selectedStrategy?.paramSchema.map((schema) => (
                <div key={schema.key} className="flex flex-col gap-1.5">
                  <Label>{schema.label}</Label>
                  <Input
                    type="number"
                    min={schema.min}
                    max={schema.max}
                    step={schema.step}
                    value={params[schema.key] ?? schema.default}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, [schema.key]: Number(e.target.value) }))
                    }
                  />
                </div>
              ))}
            </div>

            {selectedStrategy && (
              <p className="text-xs text-muted-foreground">{selectedStrategy.description}</p>
            )}

            <Button onClick={runBacktest} disabled={loading || !assetId || !strategyId}>
              {loading ? "Running…" : "Run backtest"}
            </Button>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>

        {result && (
          <div className="space-y-6">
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

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Equity curve</CardTitle>
                <CardDescription>
                  Green markers = bought, red markers = sold. Hover a marker for the exact date.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <EquityChart points={result.equityCurve} transactions={result.transactions} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Trade log</CardTitle>
                <CardDescription>Every buy/sell pair the strategy made, in order.</CardDescription>
              </CardHeader>
              <CardContent>
                {result.trades.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No trades were triggered in this period.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Bought on</TableHead>
                        <TableHead>Buy price</TableHead>
                        <TableHead>Sold on</TableHead>
                        <TableHead>Sell price</TableHead>
                        <TableHead>P&amp;L</TableHead>
                        <TableHead>P&amp;L %</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.trades.map((t, i) => (
                        <TableRow key={i}>
                          <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className="border-green-500/40 text-green-500"
                              >
                                BUY
                              </Badge>
                              {t.entryDate}
                            </div>
                          </TableCell>
                          <TableCell>${t.entryPrice.toFixed(4)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="border-red-500/40 text-red-500">
                                SELL
                              </Badge>
                              {t.exitDate}
                            </div>
                          </TableCell>
                          <TableCell>${t.exitPrice.toFixed(4)}</TableCell>
                          <TableCell className={t.pnl >= 0 ? "text-green-500" : "text-red-500"}>
                            ${t.pnl.toFixed(2)}
                          </TableCell>
                          <TableCell className={t.pnlPct >= 0 ? "text-green-500" : "text-red-500"}>
                            {t.pnlPct.toFixed(2)}%
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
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
    positive === undefined
      ? "text-foreground"
      : positive
        ? "text-green-500"
        : "text-red-500";
  return (
    <Card size="sm">
      <CardContent>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-lg font-semibold ${color}`}>{value}</div>
      </CardContent>
    </Card>
  );
}
