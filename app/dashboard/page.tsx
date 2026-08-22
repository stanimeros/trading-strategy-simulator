"use client";

import { useEffect, useMemo, useState } from "react";
import BacktestSummary from "@/app/components/BacktestSummary";
import { MonteCarloResult, StrategyParamSchema } from "@/lib/types";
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

function formatTs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

export default function DashboardPage() {
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);

  const [assetId, setAssetId] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [params, setParams] = useState<Record<string, number>>({});

  const [batchAmount, setBatchAmount] = useState(7);
  const [batchUnit, setBatchUnit] = useState<"hours" | "days">("days");
  const [batchRuns, setBatchRuns] = useState(20);

  const [initialCapital, setInitialCapital] = useState(1000);
  const [feePresetId, setFeePresetId] = useState("binance");
  const [customFeePct, setCustomFeePct] = useState(0.1);

  const [batchResult, setBatchResult] = useState<MonteCarloResult | null>(null);
  const [selectedRunIndex, setSelectedRunIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [preloadStatus, setPreloadStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle"
  );
  const [preloadCount, setPreloadCount] = useState(0);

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

  const sortedRuns = useMemo(
    () => (batchResult ? [...batchResult.runs].sort((a, b) => b.totalReturnPct - a.totalReturnPct) : []),
    [batchResult]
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

  function handleAssetChange(id: string) {
    setAssetId(id);
    setPreloadStatus("idle");
  }

  async function preloadHistory() {
    setPreloadStatus("loading");
    try {
      const res = await fetch("/api/history/preload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Preload failed");
      setPreloadCount(data.candleCount);
      setPreloadStatus("done");
    } catch {
      setPreloadStatus("error");
    }
  }

  async function runBacktest() {
    setLoading(true);
    setError(null);
    setBatchResult(null);
    try {
      const durationMs = Math.min(
        MAX_RANGE_MS,
        Math.max(HOUR_MS, batchAmount * (batchUnit === "hours" ? HOUR_MS : DAY_MS))
      );
      const res = await fetch("/api/backtest/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId,
          strategyId,
          params,
          durationMs,
          runs: batchRuns,
          initialCapital,
          feePct,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Batch backtest failed");
      setBatchResult(data);
      setSelectedRunIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const selectedRun = sortedRuns[selectedRunIndex];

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
                <Select value={assetId} onValueChange={(v) => v && handleAssetChange(v)}>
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
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!assetId || preloadStatus === "loading"}
                    onClick={preloadHistory}
                  >
                    {preloadStatus === "loading" ? "Downloading…" : "Download 90-day history"}
                  </Button>
                  {preloadStatus === "done" && (
                    <span className="text-xs text-green-500 whitespace-nowrap">
                      ✓ {preloadCount} candles cached
                    </span>
                  )}
                  {preloadStatus === "error" && (
                    <span className="text-xs text-destructive">Download failed</span>
                  )}
                </div>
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
              <Label>Backtest period (hourly candles, max 90 days wide per window)</Label>
              <p className="text-xs text-muted-foreground">
                Runs the strategy over many random windows sliced from the trailing 90 days of
                candles and summarizes the results — a quick way to see if a strategy holds up or
                just got lucky on one period. That 90-day dataset is fetched once and cached
                (~30 min), so every run reuses it instead of re-hitting Binance.
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs text-muted-foreground">Window duration</Label>
                  <Input
                    type="number"
                    min={1}
                    className="w-24"
                    value={batchAmount}
                    onChange={(e) => setBatchAmount(Number(e.target.value))}
                  />
                </div>
                <Select value={batchUnit} onValueChange={(v) => v && setBatchUnit(v as "hours" | "days")}>
                  <SelectTrigger className="w-28">
                    <SelectValue>{(value: string) => (value === "hours" ? "Hours" : "Days")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hours">Hours</SelectItem>
                    <SelectItem value="days">Days</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs text-muted-foreground"># of random windows (max 50)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    className="w-24"
                    value={batchRuns}
                    onChange={(e) =>
                      setBatchRuns(Math.min(50, Math.max(1, Number(e.target.value) || 1)))
                    }
                  />
                </div>
              </div>
            </div>

            {selectedStrategy && (
              <p className="text-xs text-muted-foreground">{selectedStrategy.description}</p>
            )}

            <Button onClick={runBacktest} disabled={loading || !assetId || !strategyId}>
              {loading ? "Running…" : `Run ${batchRuns} random backtests`}
            </Button>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>

        {batchResult && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  {batchResult.runs.length} random-window summary
                </CardTitle>
                <CardDescription>
                  {batchResult.strategyName} on {batchResult.asset.symbol}, each run over an
                  independent random window.
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Metric</TableHead>
                      <TableHead>Avg</TableHead>
                      <TableHead>Median</TableHead>
                      <TableHead>Min</TableHead>
                      <TableHead>Max</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell>Total return %</TableCell>
                      {(["avg", "median", "min", "max"] as const).map((k) => (
                        <TableCell
                          key={k}
                          className={
                            batchResult.summary.totalReturnPct[k] >= 0
                              ? "text-green-500"
                              : "text-red-500"
                          }
                        >
                          {batchResult.summary.totalReturnPct[k].toFixed(2)}%
                        </TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell>Max drawdown %</TableCell>
                      {(["avg", "median", "min", "max"] as const).map((k) => (
                        <TableCell key={k} className="text-red-500">
                          {batchResult.summary.maxDrawdownPct[k].toFixed(2)}%
                        </TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell>Sharpe ratio</TableCell>
                      {(["avg", "median", "min", "max"] as const).map((k) => (
                        <TableCell key={k}>{batchResult.summary.sharpeRatio[k].toFixed(2)}</TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell>Win rate %</TableCell>
                      {(["avg", "median", "min", "max"] as const).map((k) => (
                        <TableCell key={k}>{batchResult.summary.winRate[k].toFixed(1)}%</TableCell>
                      ))}
                    </TableRow>
                    <TableRow>
                      <TableCell>Final balance</TableCell>
                      {(["avg", "median", "min", "max"] as const).map((k) => (
                        <TableCell key={k}>
                          ${batchResult.summary.finalBalance[k].toFixed(2)}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Individual runs</CardTitle>
                <CardDescription>
                  Sorted by total return, best to worst. Click a row to preview it below.
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Window</TableHead>
                      <TableHead>Return %</TableHead>
                      <TableHead>Max drawdown</TableHead>
                      <TableHead>Sharpe</TableHead>
                      <TableHead>Trades</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedRuns.map((r, i) => (
                      <TableRow
                        key={i}
                        onClick={() => setSelectedRunIndex(i)}
                        aria-selected={i === selectedRunIndex}
                        className={`cursor-pointer ${i === selectedRunIndex ? "bg-muted" : ""}`}
                      >
                        <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatTs(r.startTime)} {"→"} {formatTs(r.endTime)}
                        </TableCell>
                        <TableCell className={r.totalReturnPct >= 0 ? "text-green-500" : "text-red-500"}>
                          {r.totalReturnPct.toFixed(2)}%
                        </TableCell>
                        <TableCell className="text-red-500">
                          {r.maxDrawdownPct.toFixed(2)}%
                        </TableCell>
                        <TableCell>{r.sharpeRatio.toFixed(2)}</TableCell>
                        <TableCell>{r.numTrades}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {selectedRun && (
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="text-sm font-medium">
                      Run preview — {formatTs(selectedRun.startTime)} → {formatTs(selectedRun.endTime)}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Run {selectedRunIndex + 1} of {sortedRuns.length}, ranked by return.
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={selectedRunIndex === 0}
                      onClick={() => setSelectedRunIndex((i) => Math.max(0, i - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={selectedRunIndex === sortedRuns.length - 1}
                      onClick={() =>
                        setSelectedRunIndex((i) => Math.min(sortedRuns.length - 1, i + 1))
                      }
                    >
                      Next
                    </Button>
                  </div>
                </div>

                <BacktestSummary
                  finalBalance={selectedRun.finalBalance}
                  totalReturnPct={selectedRun.totalReturnPct}
                  maxDrawdownPct={selectedRun.maxDrawdownPct}
                  sharpeRatio={selectedRun.sharpeRatio}
                  winRate={selectedRun.winRate}
                  numTrades={selectedRun.numTrades}
                  equityCurve={selectedRun.equityCurve}
                  transactions={selectedRun.transactions}
                  trades={selectedRun.trades}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
