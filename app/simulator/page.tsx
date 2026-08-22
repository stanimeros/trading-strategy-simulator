"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import BacktestSummary from "@/app/components/BacktestSummary";
import { BacktestResult, StrategyParamSchema } from "@/lib/types";
import { VALIDATION_TEST_BOUNDARY_MS, HOUR_MS, DAY_MS } from "@/lib/time";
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

function toDatetimeLocal(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fullTestPeriod() {
  return { startTime: VALIDATION_TEST_BOUNDARY_MS, endTime: Date.now() };
}

function SimulatorInner() {
  const searchParams = useSearchParams();
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);

  const [assetId, setAssetId] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [params, setParams] = useState<Record<string, number>>({});

  const [initialCapital, setInitialCapital] = useState(1000);
  const [feePresetId, setFeePresetId] = useState("binance");

  const testPeriod = useMemo(() => fullTestPeriod(), []);
  const [startInput, setStartInput] = useState(() => toDatetimeLocal(testPeriod.startTime));
  const [endInput, setEndInput] = useState(() => toDatetimeLocal(testPeriod.endTime));
  const [randomAmount, setRandomAmount] = useState(30);
  const [randomUnit, setRandomUnit] = useState<"hours" | "days">("days");

  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRunPending, setAutoRunPending] = useState(false);

  const [preloadStatus, setPreloadStatus] = useState<"idle" | "checking" | "done" | "missing">(
    "idle"
  );

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => {
        setAssets(data.assets);
        setStrategies(data.strategies);

        // Arriving from the optimizer's "View on test period →" link pre-fills
        // asset/strategy/params and auto-runs once the history is confirmed ready.
        const urlAssetId = searchParams.get("assetId");
        const urlStrategyId = searchParams.get("strategyId");
        const urlParamsRaw = searchParams.get("params");

        const initialAsset =
          data.assets.find((a: AssetOption) => a.id === urlAssetId) ?? data.assets[0];
        if (initialAsset) setAssetId(initialAsset.id);

        const initialStrategy =
          data.strategies.find((s: StrategyOption) => s.id === urlStrategyId) ??
          data.strategies[0];
        if (initialStrategy) {
          setStrategyId(initialStrategy.id);
          const defaults: Record<string, number> = {};
          for (const s of initialStrategy.paramSchema) defaults[s.key] = s.default;
          if (urlParamsRaw) {
            try {
              Object.assign(defaults, JSON.parse(urlParamsRaw));
            } catch {
              // ignore a malformed params query param, fall back to defaults
            }
          }
          setParams(defaults);
        }

        if (urlAssetId) setAutoRunPending(true);
      });
  }, [searchParams]);

  // Checks (rather than assumes) whether this asset's history was downloaded on the
  // Data step — never triggers a download itself.
  useEffect(() => {
    if (!assetId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setPreloadStatus("checking");
    });
    fetch(`/api/history/preload?assetId=${assetId}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setPreloadStatus(data.cached ? "done" : "missing");
      })
      .catch(() => {
        if (!cancelled) setPreloadStatus("missing");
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

  function randomizeWindow() {
    const durationMs = Math.max(HOUR_MS, randomAmount * (randomUnit === "hours" ? HOUR_MS : DAY_MS));
    const { startTime: testStart, endTime: testEnd } = testPeriod;
    const latestStart = Math.max(testStart, testEnd - durationMs);
    const start = testStart + Math.random() * Math.max(0, latestStart - testStart);
    setStartInput(toDatetimeLocal(start));
    setEndInput(toDatetimeLocal(Math.min(testEnd, start + durationMs)));
  }

  function useFullTestPeriod() {
    setStartInput(toDatetimeLocal(testPeriod.startTime));
    setEndInput(toDatetimeLocal(testPeriod.endTime));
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
          initialCapital,
          feePct,
          startTime,
          endTime,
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

  // Auto-run once we arrived with pre-filled params from the optimizer and this
  // asset's history is confirmed ready.
  useEffect(() => {
    if (!autoRunPending || preloadStatus !== "done" || !assetId || !strategyId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setAutoRunPending(false);
      runBacktest();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunPending, preloadStatus, assetId, strategyId]);

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-[1600px] mx-auto space-y-6">
        <header className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold">Simulator</h1>
              <Badge variant="secondary">3 of 3</Badge>
            </div>
            <p className="text-sm text-muted-foreground max-w-3xl">
              Apply a strategy and try it on random windows within the 2025+ test period — data
              never used while picking parameters — to see the actual equity curve and trade log.
            </p>
            <Link href="/optimize" className="text-xs text-primary underline underline-offset-2">
              ← Back to optimizer
            </Link>
          </div>

          <div className="flex flex-col items-end gap-1">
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
            {preloadStatus === "checking" && (
              <span className="text-xs text-muted-foreground">Checking data…</span>
            )}
            {preloadStatus === "done" && (
              <span className="text-xs text-green-500">✓ Data ready</span>
            )}
            {preloadStatus === "missing" && (
              <Link href="/data" className="text-xs text-destructive underline underline-offset-2">
                Not downloaded — go to Data step
              </Link>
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

            <div className="space-y-2 border-t border-border pt-4">
              <Label>Test window (bounded to 2025 onward — held out during optimization)</Label>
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
                    <SelectValue>{(value: string) => (value === "hours" ? "Hours" : "Days")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hours">Hours</SelectItem>
                    <SelectItem value="days">Days</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="button" variant="outline" onClick={randomizeWindow}>
                  Randomize
                </Button>
                <Button type="button" variant="ghost" onClick={useFullTestPeriod}>
                  Use full test period
                </Button>
              </div>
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

            <Button
              onClick={runBacktest}
              disabled={loading || !assetId || !strategyId || preloadStatus !== "done"}
            >
              {loading ? "Running…" : "Run backtest"}
            </Button>
            {preloadStatus === "missing" && (
              <p className="text-xs text-muted-foreground">
                This asset&apos;s data hasn&apos;t been downloaded yet —{" "}
                <Link href="/data" className="text-primary underline underline-offset-2">
                  go to the Data step
                </Link>
                .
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

export default function SimulatorPage() {
  return (
    <Suspense fallback={null}>
      <SimulatorInner />
    </Suspense>
  );
}
