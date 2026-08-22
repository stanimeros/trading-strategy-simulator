"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { OptimizeResult } from "@/lib/backtest/optimize";
import type { Stats } from "@/lib/backtest/stats";
import { StrategyParamSchema } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

interface StrategyOption {
  id: string;
  name: string;
  description: string;
  paramSchema: StrategyParamSchema[];
}

interface FlatRow extends OptimizeResult {
  assetId: string;
  assetSymbol: string;
  assetName: string;
}

function formatParams(params: Record<string, number>): string {
  const entries = Object.entries(params);
  if (entries.length === 0) return "—";
  return entries.map(([k, v]) => `${k}=${v}`).join(", ");
}

function formatRelativeTime(ms: number): string {
  const diffMin = Math.round((Date.now() - ms) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleString();
}

// Compact: one headline number (the mean — for the pooled week/2wk/month stats, most
// individual periods have zero trades and thus exactly 0% return, which pulls the
// median to 0 and makes it uninformative on its own; the mean reflects the actual
// distribution) plus how often it came out positive. Full mean/median/min/max/n lives
// in the expanded detail, not crammed into every row.
function CompactStat({ stats, digits = 1 }: { stats: Stats; digits?: number }) {
  if (stats.count === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="whitespace-nowrap">
      <span className={stats.mean >= 0 ? "text-green-500" : "text-red-500"}>
        {stats.mean.toFixed(digits)}%
      </span>
      <span className="text-muted-foreground text-[11px]"> · {stats.positivePct.toFixed(0)}% positive</span>
    </div>
  );
}

function Signed({ value, digits = 1 }: { value: number; digits?: number }) {
  return <span className={value >= 0 ? "text-green-500" : "text-red-500"}>{value.toFixed(digits)}%</span>;
}

function StatsRow({ label, stats, digits = 1 }: { label: string; stats: Stats; digits?: number }) {
  if (stats.count === 0) {
    return (
      <TableRow>
        <TableCell className="text-xs font-medium">{label}</TableCell>
        <TableCell colSpan={6} className="text-xs text-muted-foreground">
          not enough data
        </TableCell>
      </TableRow>
    );
  }
  return (
    <TableRow>
      <TableCell className="text-xs font-medium whitespace-nowrap">{label}</TableCell>
      <TableCell className="text-xs">
        <Signed value={stats.mean} digits={digits} />
      </TableCell>
      <TableCell className="text-xs">
        <Signed value={stats.median} digits={digits} />
      </TableCell>
      <TableCell className="text-xs">
        <Signed value={stats.min} digits={digits} />
      </TableCell>
      <TableCell className="text-xs">
        <Signed value={stats.max} digits={digits} />
      </TableCell>
      <TableCell className={`text-xs ${stats.positivePct >= 50 ? "text-green-500" : "text-red-500"}`}>
        {stats.positivePct.toFixed(0)}%
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">{stats.count}</TableCell>
    </TableRow>
  );
}

interface OptimizeMatrixEntry {
  assetId: string;
  assetSymbol: string;
  assetName: string;
  results: OptimizeResult[];
}

function flattenMatrix(matrix: OptimizeMatrixEntry[]): FlatRow[] {
  return matrix.flatMap((entry) =>
    entry.results.map((result) => ({
      ...result,
      assetId: entry.assetId,
      assetSymbol: entry.assetSymbol,
      assetName: entry.assetName,
    }))
  );
}

export default function OptimizePage() {
  const router = useRouter();
  const [gateChecked, setGateChecked] = useState(false);
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);
  // Must start empty on both server and client — the very first client render happens
  // during hydration and has to match the server's HTML exactly. localStorage is only
  // readable client-side, so populating it here directly (even via a lazy initializer)
  // would make that first render diverge from the server and trigger a hydration error.
  const [rows, setRows] = useState<FlatRow[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => setStrategies(data.strategies ?? []));
  }, []);

  // Optimizing needs every coin's history downloaded first — bounce back to step 1
  // instead of rendering a step that has nothing to work with yet.
  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then(async (data) => {
        const assetIds: string[] = (data.assets ?? []).map((a: { id: string }) => a.id);
        if (assetIds.length === 0) {
          router.replace("/data");
          return;
        }
        const results = await Promise.all(
          assetIds.map((id) =>
            fetch(`/api/history/preload?assetId=${id}`)
              .then((r) => r.json())
              .then((d) => Boolean(d.cached))
              .catch(() => false)
          )
        );
        if (results.every(Boolean)) {
          setGateChecked(true);
        } else {
          router.replace("/data");
        }
      })
      .catch(() => router.replace("/data"));
  }, [router]);

  // The last completed run lives on the server (same data behind it as the candle cache),
  // not per-browser — so anyone hitting this app sees the same results without waiting.
  useEffect(() => {
    fetch("/api/optimize")
      .then((r) => r.json())
      .then((data) => {
        if (!data.cached) return;
        setRows(flattenMatrix(data.matrix ?? []));
        setSavedAt(data.savedAt ?? null);
      });
  }, []);

  async function runOptimization() {
    setLoading(true);
    setError(null);
    setRows([]);
    setExpanded(new Set());
    setStatus("Starting optimization…");
    try {
      const res = await fetch("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok || !res.body) throw new Error("Optimization failed to start");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line);
          if (event.type === "status") {
            setStatus(event.message);
          } else if (event.type === "result") {
            const row: FlatRow = {
              ...event.result,
              assetId: event.assetId,
              assetSymbol: event.assetSymbol,
              assetName: event.assetName,
            };
            setRows((r) => [...r, row]);
          } else if (event.type === "done") {
            setStatus(null);
            setSavedAt(Date.now());
          } else if (event.type === "error") {
            throw new Error(event.message);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  function applyToSimulatorHref(assetId: string, r: OptimizeResult): string {
    const search = new URLSearchParams({
      assetId,
      strategyId: r.strategyId,
      params: JSON.stringify(r.bestParams),
    });
    return `/simulator?${search.toString()}`;
  }

  function toggleExpanded(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const sortedRows = [...rows].sort((a, b) => b.test.sharpeRatio - a.test.sharpeRatio);
  const best = sortedRows[0];

  if (!gateChecked) return null;

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-[1400px] mx-auto space-y-6">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Step 2 — Optimize</h1>
            <Badge variant="secondary">2 of 3</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            For every coin and every strategy, this tries out many parameter settings on older
            data, picks the best one using a separate validation period it wasn&apos;t chosen on,
            then reports how that pick performs on the most recent data — never touched during
            the search.
          </p>
          <div className="flex gap-3 pt-1">
            <Link href="/data" className="text-xs text-primary underline underline-offset-2">
              ← Back to data
            </Link>
          </div>
        </header>

        <div>
          <h2 className="text-sm font-medium mb-2">Strategies — what each one is doing</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {strategies.map((s) => (
              <Card key={s.id}>
                <CardHeader>
                  <CardTitle className="text-sm">{s.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{s.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">What&apos;s a Sharpe ratio?</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Return adjusted for how bumpy the ride was — a strategy that makes 5% smoothly beats
              one that makes 5% with wild swings. Higher is better: above 1 is good, above 2 is
              great, negative means it lost money once you account for the risk taken. It&apos;s
              most useful when comparing two strategies with similar returns.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button onClick={runOptimization} disabled={loading}>
              {loading ? "Optimizing…" : "Run optimization across all coins & strategies"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Downloads any coin data that&apos;s missing (~20-30s each), then runs quickly —
              results are saved on the server, so nobody has to wait twice.
            </p>
          </CardContent>
          {error && (
            <CardContent className="pt-0">
              <p className="text-sm text-destructive">{error}</p>
            </CardContent>
          )}
        </Card>

        {(loading || rows.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                {loading
                  ? `Optimizing… (${sortedRows.length} done so far)`
                  : `${sortedRows.length} coin/strategy results`}
              </CardTitle>
              <CardDescription>
                {status && loading && <span className="block">{status}</span>}
                Sorted by test-period Sharpe ratio. Click a row to see the full breakdown and best
                parameters.
                {savedAt && !loading && (
                  <span className="block pt-1 text-muted-foreground">
                    Results from {formatRelativeTime(savedAt)} — saved on the server, same for
                    everyone until the next run.
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Coin</TableHead>
                    <TableHead>Strategy</TableHead>
                    <TableHead>Full return</TableHead>
                    <TableHead>Sharpe</TableHead>
                    <TableHead>Avg week</TableHead>
                    <TableHead>Avg month</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedRows.map((r) => {
                    const key = `${r.assetId}-${r.strategyId}`;
                    const isExpanded = expanded.has(key);
                    const overfit = r.train.totalReturnPct > 20 && r.test.totalReturnPct < 0;
                    return (
                      <Fragment key={key}>
                        <TableRow
                          onClick={() => toggleExpanded(key)}
                          aria-selected={isExpanded}
                          className={`cursor-pointer ${r === best ? "bg-muted" : ""}`}
                        >
                          <TableCell className="whitespace-nowrap font-medium">
                            {r.assetSymbol}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              {r.strategyName}
                              {r === best && (
                                <Badge
                                  variant="outline"
                                  className="border-green-500/40 text-green-500"
                                >
                                  best fit
                                </Badge>
                              )}
                              {overfit && (
                                <Badge
                                  variant="outline"
                                  className="border-yellow-500/40 text-yellow-500"
                                >
                                  overfit
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Signed value={r.test.totalReturnPct} />
                          </TableCell>
                          <TableCell>
                            <span className={r.test.sharpeRatio >= 0 ? "text-green-500" : "text-red-500"}>
                              {r.test.sharpeRatio.toFixed(2)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <CompactStat stats={r.weeklyStats} digits={2} />
                          </TableCell>
                          <TableCell>
                            <CompactStat stats={r.monthlyStats} digits={2} />
                          </TableCell>
                          <TableCell>
                            <Link
                              href={applyToSimulatorHref(r.assetId, r)}
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs text-primary underline underline-offset-2 whitespace-nowrap"
                            >
                              Apply →
                            </Link>
                          </TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow className="bg-muted/30">
                            <TableCell colSpan={7}>
                              <div className="py-2">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead className="text-xs">Metric</TableHead>
                                      <TableHead className="text-xs">Mean</TableHead>
                                      <TableHead className="text-xs">Median</TableHead>
                                      <TableHead className="text-xs">Min</TableHead>
                                      <TableHead className="text-xs">Max</TableHead>
                                      <TableHead className="text-xs">% positive</TableHead>
                                      <TableHead className="text-xs">n</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    <StatsRow label="Avg/week" stats={r.weeklyStats} digits={2} />
                                    <StatsRow label="Avg/2wk" stats={r.biweeklyStats} digits={2} />
                                    <StatsRow label="Avg/month" stats={r.monthlyStats} digits={2} />
                                  </TableBody>
                                </Table>
                              </div>
                              <div className="pt-1 pb-2 space-y-0.5">
                                <div>
                                  <span className="text-xs font-medium">Train:</span>{" "}
                                  <Signed value={r.train.totalReturnPct} /> ·{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {r.train.numTrades} trades
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">Validation:</span>{" "}
                                  <Signed value={r.validation.totalReturnPct} /> ·{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {r.validation.numTrades} trades
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">Best params:</span>{" "}
                                  <span className="text-xs font-mono text-muted-foreground">
                                    {formatParams(r.bestParams)}
                                  </span>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
