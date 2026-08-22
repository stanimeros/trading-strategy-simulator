"use client";

import { useEffect, useMemo, useState } from "react";
import EquityChart from "@/app/components/EquityChart";
import { BacktestResult, StrategyParamSchema } from "@/lib/types";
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

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_RANGE_MS = 90 * DAY_MS;

const FEE_PRESETS = [
  { id: "binance", label: "Binance — 0.1% taker", value: 0.1 },
  { id: "kucoin", label: "KuCoin — 0.1% taker", value: 0.1 },
  { id: "custom", label: "Custom", value: null as number | null },
];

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

function toDatetimeLocal(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function DashboardPage() {
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);

  const [assetId, setAssetId] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [params, setParams] = useState<Record<string, number>>({});

  const [periodMode, setPeriodMode] = useState<"range" | "random">("range");
  const [startInput, setStartInput] = useState(() => toDatetimeLocal(Date.now() - 30 * DAY_MS));
  const [endInput, setEndInput] = useState(() => toDatetimeLocal(Date.now()));
  const [randomAmount, setRandomAmount] = useState(7);
  const [randomUnit, setRandomUnit] = useState<"hours" | "days">("days");

  const [initialCapital, setInitialCapital] = useState(1000);
  const [feePresetId, setFeePresetId] = useState("binance");
  const [customFeePct, setCustomFeePct] = useState(0.1);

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

  const feePct =
    feePresetId === "custom"
      ? customFeePct
      : (FEE_PRESETS.find((f) => f.id === feePresetId)?.value ?? 0.1);

  function handleStrategyChange(id: string | null) {
    if (!id) return;
    setStrategyId(id);
    const strat = strategies.find((s) => s.id === id);
    const defaults: Record<string, number> = {};
    for (const s of strat?.paramSchema ?? []) defaults[s.key] = s.default;
    setParams(defaults);
  }

  function randomizePeriod() {
    const durationMs = Math.min(
      MAX_RANGE_MS,
      Math.max(HOUR_MS, randomAmount * (randomUnit === "hours" ? HOUR_MS : DAY_MS))
    );
    const now = Date.now();
    const earliestStart = now - 365 * DAY_MS;
    const latestStart = now - durationMs;
    const start = earliestStart + Math.random() * Math.max(0, latestStart - earliestStart);
    setStartInput(toDatetimeLocal(start));
    setEndInput(toDatetimeLocal(start + durationMs));
  }

  async function runBacktest() {
    const startTime = new Date(startInput).getTime();
    const endTime = new Date(endInput).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime >= endTime) {
      setError("Start must be before end.");
      return;
    }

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
          startTime,
          endTime,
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
            Backtest simple strategies against real hourly historical prices from Binance.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
            <CardDescription>Pick an asset and strategy, tune the parameters, then run.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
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
                <Label>Initial capital ($)</Label>
                <Input
                  type="number"
                  min={1}
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(Number(e.target.value))}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Trading fee</Label>
                <Select value={feePresetId} onValueChange={(v) => v && setFeePresetId(v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(value: string) => FEE_PRESETS.find((f) => f.id === value)?.label ?? value}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {FEE_PRESETS.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {feePresetId === "custom" && (
                <div className="flex flex-col gap-1.5">
                  <Label>Custom fee (%)</Label>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={customFeePct}
                    onChange={(e) => setCustomFeePct(Number(e.target.value))}
                  />
                </div>
              )}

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

            <div className="space-y-2 border-t border-border pt-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <Label>Backtest period (hourly candles, max 90 days wide)</Label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={periodMode === "range" ? "secondary" : "ghost"}
                    onClick={() => setPeriodMode("range")}
                  >
                    Fixed range
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={periodMode === "random" ? "secondary" : "ghost"}
                    onClick={() => setPeriodMode("random")}
                  >
                    Random window
                  </Button>
                </div>
              </div>

              {periodMode === "random" && (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs text-muted-foreground">Duration</Label>
                    <Input
                      type="number"
                      min={1}
                      className="w-24"
                      value={randomAmount}
                      onChange={(e) => setRandomAmount(Number(e.target.value))}
                    />
                  </div>
                  <Select value={randomUnit} onValueChange={(v) => v && setRandomUnit(v as "hours" | "days")}>
                    <SelectTrigger className="w-28">
                      <SelectValue>
                        {(value: string) => (value === "hours" ? "Hours" : "Days")}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hours">Hours</SelectItem>
                      <SelectItem value="days">Days</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" onClick={randomizePeriod}>
                    Randomize
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs text-muted-foreground">Start</Label>
                  <Input
                    type="datetime-local"
                    value={startInput}
                    onChange={(e) => setStartInput(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs text-muted-foreground">End</Label>
                  <Input
                    type="datetime-local"
                    value={endInput}
                    onChange={(e) => setEndInput(e.target.value)}
                  />
                </div>
              </div>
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
