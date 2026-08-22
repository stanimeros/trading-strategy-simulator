"use client";

import { useEffect, useMemo, useState } from "react";
import BacktestSummary from "@/app/components/BacktestSummary";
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
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

const FEE_PRESETS = [
  { id: "binance", label: "Binance — 0.1% taker", value: 0.1 },
  { id: "kucoin", label: "KuCoin — 0.1% taker", value: 0.1 },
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

export default function DashboardPage() {
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);

  const [assetId, setAssetId] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [params, setParams] = useState<Record<string, number>>({});

  const [initialCapital, setInitialCapital] = useState(1000);
  const [feePresetId, setFeePresetId] = useState("binance");

  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [preloadStatus, setPreloadStatus] = useState<"idle" | "checking" | "loading" | "done" | "error">(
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

  // Re-checks (rather than assumes) the server-side cache whenever the asset changes —
  // this is what makes the "downloaded" state survive a page refresh.
  useEffect(() => {
    if (!assetId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setPreloadStatus("checking");
    });
    fetch(`/api/history/preload?assetId=${assetId}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.cached) {
          setPreloadCount(data.candleCount);
          setPreloadStatus("done");
        } else {
          setPreloadStatus("idle");
        }
      })
      .catch(() => {
        if (!cancelled) setPreloadStatus("idle");
      });
    return () => {
      cancelled = true;
    };
  }, [assetId]);

  const selectedStrategy = useMemo(
    () => strategies.find((s) => s.id === strategyId),
    [strategies, strategyId]
  );

  const feePct = FEE_PRESETS.find((f) => f.id === feePresetId)?.value ?? 0.1;

  function handleStrategyChange(id: string | null) {
    if (!id) return;
    setStrategyId(id);
    const strat = strategies.find((s) => s.id === id);
    const defaults: Record<string, number> = {};
    for (const s of strat?.paramSchema ?? []) defaults[s.key] = s.default;
    setParams(defaults);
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
    setResult(null);
    try {
      const res = await fetch("/api/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId, strategyId, params, initialCapital, feePct }),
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
        <header className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold">Trading Strategy Simulator</h1>
              <Badge variant="secondary">paper trading — no real money</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Runs a strategy candle-by-candle over its full hourly history since 2020, using only
              data available at that point in time — no lookahead.
            </p>
            <Link href="/optimize" className="text-xs text-primary underline underline-offset-2">
              Optimize parameters across coins & strategies →
            </Link>
          </div>

          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2">
              <Select value={assetId} onValueChange={(v) => v && setAssetId(v)}>
                <SelectTrigger className="w-44">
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
              <Button
                type="button"
                variant={preloadStatus === "done" ? "outline" : "default"}
                size="sm"
                disabled={!assetId || preloadStatus === "loading" || preloadStatus === "checking"}
                onClick={preloadHistory}
              >
                {preloadStatus === "loading" ? "Downloading…" : "Download full history"}
              </Button>
            </div>
            {preloadStatus === "checking" && (
              <span className="text-xs text-muted-foreground">Checking cache…</span>
            )}
            {preloadStatus === "done" && (
              <span className="text-xs text-green-500 whitespace-nowrap">
                ✓ {preloadCount} candles cached for{" "}
                {assets.find((a) => a.id === assetId)?.symbol ?? "this asset"}
              </span>
            )}
            {preloadStatus === "idle" && (
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                Required before running a backtest
              </span>
            )}
            {preloadStatus === "error" && (
              <span className="text-xs text-destructive">Download failed, try again</span>
            )}
          </div>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
            <CardDescription>Pick a strategy, tune the parameters, then run.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

            <Button
              onClick={runBacktest}
              disabled={loading || !assetId || !strategyId || preloadStatus !== "done"}
            >
              {loading ? "Running…" : "Run backtest (full history)"}
            </Button>
            {preloadStatus !== "done" && preloadStatus !== "checking" && (
              <p className="text-xs text-muted-foreground">
                Download this asset&apos;s history before running.
              </p>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>

        {result && (
          <BacktestSummary
            finalBalance={result.finalBalance}
            totalReturnPct={result.totalReturnPct}
            maxDrawdownPct={result.maxDrawdownPct}
            sharpeRatio={result.sharpeRatio}
            winRate={result.winRate}
            numTrades={result.numTrades}
            equityCurve={result.equityCurve}
            transactions={result.transactions}
            trades={result.trades}
          />
        )}
      </div>
    </div>
  );
}
