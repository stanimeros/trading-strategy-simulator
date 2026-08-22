"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import BacktestSummary from "@/app/components/BacktestSummary";
import PageLoading from "@/app/components/PageLoading";
import { BacktestResult, StrategyParamSchema } from "@/lib/types";
import { VALIDATION_TEST_BOUNDARY_MS, DAY_MS } from "@/lib/time";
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

const SAVED_CONFIG_KEY = "simulator:savedConfig";

interface SavedConfig {
  assetId: string;
  strategyId: string;
  params: Record<string, number>;
  initialCapital: number;
  feePresetId: string;
}

function loadSavedConfig(): SavedConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SAVED_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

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

function toDateLabel(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// Placeholder shown until the asset's actual test-set boundaries (the last 20% of its
// history, per lib/backtest/split.ts) come back from the preload check below.
function fallbackTestPeriod() {
  return { startTime: VALIDATION_TEST_BOUNDARY_MS, endTime: Date.now() };
}

function SimulatorInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);
  const [gateChecked, setGateChecked] = useState(false);

  // The simulator only makes sense once optimization has actually run — otherwise
  // there's nothing to "confirm" here. Bounce back to step 2 instead of rendering.
  useEffect(() => {
    fetch("/api/optimize")
      .then((r) => r.json())
      .then((data) => {
        if (!data.cached || !(data.matrix ?? []).length) {
          router.replace("/optimize");
        } else {
          setGateChecked(true);
        }
      })
      .catch(() => router.replace("/optimize"));
  }, [router]);

  const [assetId, setAssetId] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [params, setParams] = useState<Record<string, number>>({});

  const [initialCapital, setInitialCapital] = useState(1000);
  const [feePresetId, setFeePresetId] = useState("binance");

  const [testPeriod, setTestPeriod] = useState(() => fallbackTestPeriod());
  const [startInput, setStartInput] = useState(() => toDatetimeLocal(testPeriod.startTime));
  const [endInput, setEndInput] = useState(() => toDatetimeLocal(testPeriod.endTime));
  const [randomWeeks, setRandomWeeks] = useState(1);

  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRunPending, setAutoRunPending] = useState(false);

  const [preloadStatus, setPreloadStatus] = useState<"idle" | "checking" | "done" | "missing">(
    "idle"
  );
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => {
        setAssets(data.assets);
        setStrategies(data.strategies);

        // Arriving from the optimizer's "View on test period →" link pre-fills
        // asset/strategy/params and auto-runs once the history is confirmed ready.
        // Falling back to a saved config (from the "Save configuration" button)
        // only when the URL didn't ask for anything specific.
        const urlAssetId = searchParams.get("assetId");
        const urlStrategyId = searchParams.get("strategyId");
        const urlParamsRaw = searchParams.get("params");
        const saved = !urlAssetId && !urlStrategyId ? loadSavedConfig() : null;

        const initialAsset =
          data.assets.find((a: AssetOption) => a.id === (urlAssetId ?? saved?.assetId)) ??
          data.assets[0];
        if (initialAsset) setAssetId(initialAsset.id);

        const initialStrategy =
          data.strategies.find((s: StrategyOption) => s.id === (urlStrategyId ?? saved?.strategyId)) ??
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
          } else if (saved && saved.strategyId === initialStrategy.id) {
            Object.assign(defaults, saved.params);
          }
          setParams(defaults);
        }
        if (saved && !urlAssetId) {
          setInitialCapital(saved.initialCapital);
          setFeePresetId(saved.feePresetId);
        }

        if (urlAssetId) setAutoRunPending(true);
      });
  }, [searchParams]);

  function saveConfig() {
    const config: SavedConfig = { assetId, strategyId, params, initialCapital, feePresetId };
    window.localStorage.setItem(SAVED_CONFIG_KEY, JSON.stringify(config));
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1500);
  }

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
        if (cancelled) return;
        setPreloadStatus(data.cached ? "done" : "missing");
        const nextTestPeriod = data.testRange ?? fallbackTestPeriod();
        setTestPeriod(nextTestPeriod);
        setStartInput(toDatetimeLocal(nextTestPeriod.startTime));
        setEndInput(toDatetimeLocal(nextTestPeriod.endTime));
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

  // Rolls a random window inside the test period, applies it to the Start/End
  // inputs, and runs immediately — no separate "Run" click needed.
  function randomizeWindow() {
    const durationMs = randomWeeks * 7 * DAY_MS;
    const { startTime: testStart, endTime: testEnd } = testPeriod;
    const latestStart = Math.max(testStart, testEnd - durationMs);
    const start = testStart + Math.random() * Math.max(0, latestStart - testStart);
    const end = Math.min(testEnd, start + durationMs);
    setStartInput(toDatetimeLocal(start));
    setEndInput(toDatetimeLocal(end));
    runBacktestRange(start, end);
  }

  function useFullTestPeriod() {
    setStartInput(toDatetimeLocal(testPeriod.startTime));
    setEndInput(toDatetimeLocal(testPeriod.endTime));
    runBacktestRange(testPeriod.startTime, testPeriod.endTime);
  }

  function runBacktest() {
    const startTime = new Date(startInput).getTime();
    const endTime = new Date(endInput).getTime();
    return runBacktestRange(startTime, endTime);
  }

  async function runBacktestRange(startTime: number, endTime: number) {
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

  if (!gateChecked) return <PageLoading message="Checking optimization results…" />;
  if (assets.length === 0 || strategies.length === 0) {
    return <PageLoading message="Loading assets and strategies…" />;
  }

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
              Run a strategy on unseen data and see how it would have performed, with a
              full equity curve and trade log.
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
                No data yet — go to Data step
              </Link>
            )}
          </div>
        </header>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Configuration</CardTitle>
              <CardDescription>
                Pick a strategy, tune the parameters, then pick a window below to run.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={saveConfig} className="shrink-0">
              {justSaved ? "Saved" : "Save configuration"}
            </Button>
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

            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-baseline justify-between gap-4 flex-wrap">
                <Label>
                  Test window ({toDateLabel(testPeriod.startTime)} to{" "}
                  {toDateLabel(testPeriod.endTime)})
                </Label>
                {preloadStatus === "missing" && (
                  <Link href="/data" className="text-xs text-destructive underline underline-offset-2">
                    This coin&apos;s data isn&apos;t downloaded — go to the Data step
                  </Link>
                )}
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs text-muted-foreground">Duration</Label>
                  <Select
                    value={String(randomWeeks)}
                    onValueChange={(v) => v && setRandomWeeks(Number(v))}
                  >
                    <SelectTrigger className="w-32">
                      <SelectValue>{(value: string) => `${value} week${value === "1" ? "" : "s"}`}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 week</SelectItem>
                      <SelectItem value="2">2 weeks</SelectItem>
                      <SelectItem value="3">3 weeks</SelectItem>
                      <SelectItem value="4">4 weeks</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  onClick={randomizeWindow}
                  disabled={loading || !assetId || !strategyId || preloadStatus !== "done"}
                >
                  {loading ? "Running…" : "Random window"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={useFullTestPeriod}
                  disabled={loading || !assetId || !strategyId || preloadStatus !== "done"}
                >
                  {loading ? "Running…" : "Full test period"}
                </Button>
              </div>

              <div className="flex flex-wrap items-end gap-4">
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
                <Button
                  type="button"
                  variant="outline"
                  onClick={runBacktest}
                  disabled={loading || !assetId || !strategyId || preloadStatus !== "done"}
                >
                  {loading ? "Running…" : "Apply range"}
                </Button>
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" />
              Running backtest…
            </CardContent>
          </Card>
        )}

        {!loading && autoRunPending && preloadStatus !== "done" && (
          <Card>
            <CardContent className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading configuration from optimizer…
            </CardContent>
          </Card>
        )}

        {!loading && result && (
          <BacktestSummary
            finalBalance={result.finalBalance}
            totalReturnPct={result.totalReturnPct}
            maxDrawdownPct={result.maxDrawdownPct}
            sharpeRatio={result.sharpeRatio}
            winRate={result.winRate}
            numTrades={result.numTrades}
            transactions={result.transactions}
            trades={result.trades}
            candles={result.candles}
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
