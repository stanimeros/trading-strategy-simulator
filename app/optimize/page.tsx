"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageLoading from "@/app/components/PageLoading";
import type { OptimizeResult } from "@/lib/backtest/optimize";
import type { Stats } from "@/lib/backtest/stats";
import { StrategyParamSchema } from "@/lib/types";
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
  status: "active" | "orphaned";
  orphanedReason?: string;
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
  const [rows, setRows] = useState<FlatRow[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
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
  // A high Sharpe on a handful of trades is mostly luck, not a real "best" — exclude
  // low-sample and unstable rows (see badges below), and rows that don't clear BOTH
  // overfitting checks (GOAL.md's definition of "works"): the deflated-Sharpe
  // significance bar (literature/backtest-methodology.md) and the CSCV overfitting
  // probability (literature/optimization-techniques.md, lib/backtest/pbo.ts) — DSR alone
  // turned out to be optimistic (literature/README.md), so a null/high PBO disqualifies
  // just like a low DSR does, otherwise "best fit" can land on a pick that only one of the
  // two independent checks would trust.
  const best = sortedRows.find((r) => {
    const meta = strategies.find((s) => s.id === r.strategyId);
    return (
      meta?.status !== "orphaned" &&
      r.test.numTrades >= 30 &&
      !r.stability.isSpike &&
      r.deflatedSharpe >= 0.95 &&
      r.pbo != null &&
      r.pbo <= 0.5
    );
  });

  if (!gateChecked) return <PageLoading message="Checking downloaded data…" />;
  if (strategies.length === 0) return <PageLoading message="Loading strategies…" />;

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
              <Card key={s.id} className={s.status === "orphaned" ? "opacity-60" : undefined}>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    {s.name}
                    {s.status === "orphaned" && (
                      <Badge
                        variant="outline"
                        className="border-muted-foreground/40 text-muted-foreground"
                        title={s.orphanedReason}
                      >
                        orphaned
                      </Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{s.description}</p>
                  {s.status === "orphaned" && s.orphanedReason && (
                    <p className="text-xs text-muted-foreground mt-1.5 italic">{s.orphanedReason}</p>
                  )}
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

        {rows.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{sortedRows.length} coin/strategy results</CardTitle>
              <CardDescription>
                Sorted by test-period Sharpe ratio. Click a row to see the full breakdown and best
                parameters.
                {savedAt && (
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
                    // Below ~30 trades, Sharpe is mostly measuring luck, not edge — a couple
                    // of trades going well/badly swings it wildly (e.g. PEPE's 2.3 Sharpe on
                    // just 5 test trades collapsed to noise the moment more coins were added).
                    const lowSample = r.test.numTrades < 30;
                    const notSignificant = r.test.sharpeRatio > 0 && r.deflatedSharpe < 0.95;
                    // CSCV overfitting check (lib/backtest/pbo.ts) — a second, differently-
                    // constructed diagnostic alongside DSR above. > 0.5 conventionally reads
                    // as "more likely overfit than not."
                    const highOverfitRisk = r.pbo != null && r.pbo > 0.5;
                    const strategyMeta = strategies.find((s) => s.id === r.strategyId);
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
                              {strategyMeta?.status === "orphaned" && (
                                <Badge
                                  variant="outline"
                                  className="border-muted-foreground/40 text-muted-foreground"
                                  title={strategyMeta.orphanedReason}
                                >
                                  orphaned
                                </Badge>
                              )}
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
                                  title="Great on train, loses on test"
                                >
                                  overfit
                                </Badge>
                              )}
                              {lowSample && (
                                <Badge
                                  variant="outline"
                                  className="border-orange-500/40 text-orange-500"
                                  title="Fewer than 30 test trades"
                                >
                                  thin ({r.test.numTrades})
                                </Badge>
                              )}
                              {r.stability.isSpike && (
                                <Badge
                                  variant="outline"
                                  className="border-red-500/40 text-red-500"
                                  title="Isolated parameter spike, not a stable basin"
                                >
                                  unstable
                                </Badge>
                              )}
                              {notSignificant && (
                                <Badge
                                  variant="outline"
                                  className="border-red-500/40 text-red-500"
                                  title="Deflated Sharpe Ratio — accounts for how many configs were searched"
                                >
                                  DSR {r.deflatedSharpe.toFixed(2)}
                                </Badge>
                              )}
                              {highOverfitRisk && (
                                <Badge
                                  variant="outline"
                                  className="border-red-500/40 text-red-500"
                                  title="Probability of Backtest Overfitting (CSCV) — how often the validation winner would've been the wrong pick under a different equally-valid slicing of the same data"
                                >
                                  PBO {r.pbo?.toFixed(2)}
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
                                <div>
                                  <span className="text-xs font-medium">Param stability:</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    neighbor validation Sharpe {r.stability.neighborMinSharpe.toFixed(2)} to{" "}
                                    {r.stability.neighborMaxSharpe.toFixed(2)}
                                    {r.stability.isSpike
                                      ? " — isolated spike, not a stable basin"
                                      : " — stable"}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">Deflated Sharpe:</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {r.deflatedSharpe.toFixed(2)} probability this Sharpe beats the
                                    best of the search&apos;s own trials by chance
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">Backtest overfitting (PBO):</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {r.pbo == null
                                      ? "not enough validation data/finalists to run the check"
                                      : `${r.pbo.toFixed(2)} probability the validation winner would've been the wrong pick under a different slicing of the same data`}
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
