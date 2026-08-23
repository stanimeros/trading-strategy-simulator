"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Info } from "lucide-react";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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

function HeaderHint({ label, hint }: { label: string; hint: string }) {
  return (
    <Tooltip>
      <TooltipTrigger className="inline-flex items-center gap-1 whitespace-nowrap">
        {label}
        <Info className="size-3 text-muted-foreground" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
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

  // Sorting (or ranking) by raw Sharpe alone lets a thin, non-significant fluke (e.g. 4
  // trades, DSR 0.00) outrank a row with genuine evidence behind it. This single 0-100
  // score is a UI convenience for scanning the table at a glance — it is NOT GOAL.md's
  // formal definition of "works" (that stays DSR >= 0.95 AND PBO <= 0.5, checked exactly
  // by the `best` gate below); this score exists so 60 rows sort/read sensibly, not to
  // replace that binary check.
  //
  // Structured as gate-score × magnitude-score, not a flat average of five numbers,
  // specifically so a big Sharpe can't buy back a failing DSR/PBO/sample-size the way a
  // simple weighted sum would — same "gate first, magnitude second" reasoning as the
  // `best` gate. Each gate component reaches full credit (1.0) exactly at the same bar
  // used elsewhere in this codebase (30 trades = not "thin", DSR 0.95 = the significance
  // bar, PBO 0.5 = the overfit-more-likely-than-not bar); the gate score is the WEAKEST of
  // the three, not their average, so one failing gate caps the whole score. Magnitude
  // (Sharpe, return) only scales the remaining points once the gates are actually cleared.
  // The 2.0 Sharpe and 50% return bars for full magnitude credit are this UI's own
  // convention (2.0 matches the "great" Sharpe copy used elsewhere on this page; 50% has
  // no literature backing, it's just a round, generous bar), not a literature-derived
  // significance threshold like the other three.
  function trustScore(r: FlatRow): number {
    const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
    const tradesComp = clamp01(r.test.numTrades / 30);
    const dsrComp = clamp01(r.deflatedSharpe / 0.95);
    const pboComp = r.pbo == null ? 0 : clamp01(1 - r.pbo / 0.5);
    const sharpeComp = clamp01(r.test.sharpeRatio / 2);
    const returnComp = clamp01(r.test.totalReturnPct / 50);

    const gateScore = Math.min(tradesComp, dsrComp, pboComp);
    const magnitudeScore = (sharpeComp + returnComp) / 2;
    return Math.round(100 * gateScore * magnitudeScore);
  }
  const sortedRows = [...rows].sort((a, b) => {
    const scoreDiff = trustScore(b) - trustScore(a);
    return scoreDiff !== 0 ? scoreDiff : b.test.sharpeRatio - a.test.sharpeRatio;
  });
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
                      <Tooltip>
                        <TooltipTrigger>
                          <Badge variant="outline" className="border-muted-foreground/40 text-muted-foreground">
                            orphaned
                          </Badge>
                        </TooltipTrigger>
                        <TooltipContent>{s.orphanedReason}</TooltipContent>
                      </Tooltip>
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

        {rows.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{sortedRows.length} coin/strategy results</CardTitle>
              <CardDescription>
                Sorted by score — a 0-100 rough summary of trades/DSR/PBO/Sharpe/return, not a
                formal statistic (see the Score column hint). 100 would mean a fully-confirmed,
                strong result; nothing here clears that yet. Click a row to see the full
                breakdown and best parameters.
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
                    <TableHead>
                      <HeaderHint
                        label="Score"
                        hint="0-100 rough summary, not a formal statistic: the weakest of trades/DSR/PBO (as a fraction of their own pass bar) caps the score, then Sharpe/return scale what's left. 100 = 30+ trades, DSR >= 0.95, PBO = 0, Sharpe >= 2, return >= 50% all at once. GOAL.md's actual definition of 'works' is DSR >= 0.95 AND PBO <= 0.5 — this score is for scanning the table, not a replacement for that check."
                      />
                    </TableHead>
                    <TableHead>Coin</TableHead>
                    <TableHead>Strategy</TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Trades"
                        hint="Number of completed trades on the held-out test split. Below 30, Sharpe/DSR/PBO are all measuring luck more than edge."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="PBO"
                        hint="Probability of Backtest Overfitting (CSCV) — how often the validation winner would've ranked below-median under a different, equally-valid slicing of the same data. > 0.5 = more likely overfit than not. Empty when there wasn't enough validation data/finalists to run the check."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="DSR"
                        hint="Deflated Sharpe Ratio — probability this Sharpe reflects real skill rather than the luckiest of the search's own trials, correcting for how many configs were searched. >= 0.95 = distinguishable from noise."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Sharpe"
                        hint="Return adjusted for how bumpy the ride was. Above 1 is good, above 2 is great, negative means it lost money once risk is accounted for."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint label="Full return" hint="Total return over the full held-out test period." />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Avg week"
                        hint="Mean return across independent weekly slices of the test period, and how often it was positive."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Avg month"
                        hint="Mean return across independent monthly slices of the test period, and how often it was positive."
                      />
                    </TableHead>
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
                    const score = trustScore(r);
                    return (
                      <Fragment key={key}>
                        <TableRow
                          onClick={() => toggleExpanded(key)}
                          aria-selected={isExpanded}
                          className={`cursor-pointer ${r === best ? "bg-muted" : ""}`}
                        >
                          <TableCell className="whitespace-nowrap font-medium">
                            <Tooltip>
                              <TooltipTrigger
                                className={score >= 70 ? "text-green-500" : score >= 40 ? "text-yellow-500" : "text-muted-foreground"}
                              >
                                {score}
                              </TooltipTrigger>
                              <TooltipContent>
                                0-100 rough summary (not a formal statistic): the weakest of
                                trades/DSR/PBO caps the score, then Sharpe/return scale what&apos;s
                                left. 100 = 30+ trades, DSR &gt;= 0.95, PBO = 0, Sharpe &gt;= 2,
                                return &gt;= 50% all at once.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-medium">
                            {r.assetSymbol}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              {r.strategyName}
                              {strategyMeta?.status === "orphaned" && (
                                <Tooltip>
                                  <TooltipTrigger>
                                    <Badge variant="outline" className="border-muted-foreground/40 text-muted-foreground">
                                      orphaned
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>{strategyMeta.orphanedReason}</TooltipContent>
                                </Tooltip>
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
                                <Tooltip>
                                  <TooltipTrigger>
                                    <Badge variant="outline" className="border-yellow-500/40 text-yellow-500">
                                      overfit
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>Great on train, loses on test</TooltipContent>
                                </Tooltip>
                              )}
                              {r.stability.isSpike && (
                                <Tooltip>
                                  <TooltipTrigger>
                                    <Badge variant="outline" className="border-red-500/40 text-red-500">
                                      unstable
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>Isolated parameter spike, not a stable basin</TooltipContent>
                                </Tooltip>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger className={lowSample ? "text-orange-500" : undefined}>
                                {r.test.numTrades}
                              </TooltipTrigger>
                              <TooltipContent>Fewer than 30 test trades is thin</TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger
                                className={highOverfitRisk ? "text-red-500" : r.pbo == null ? "text-muted-foreground" : "text-green-500"}
                              >
                                {r.pbo == null ? "—" : r.pbo.toFixed(2)}
                              </TooltipTrigger>
                              <TooltipContent>
                                Probability of Backtest Overfitting (CSCV) — how often the validation winner
                                would&apos;ve been the wrong pick under a different equally-valid slicing of the
                                same data. &gt; 0.5 = more likely overfit than not.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger className={notSignificant ? "text-red-500" : "text-green-500"}>
                                {r.deflatedSharpe.toFixed(2)}
                              </TooltipTrigger>
                              <TooltipContent>
                                Deflated Sharpe Ratio — accounts for how many configs were searched. &gt;= 0.95 =
                                distinguishable from noise.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger className={r.test.sharpeRatio >= 0 ? "text-green-500" : "text-red-500"}>
                                {r.test.sharpeRatio.toFixed(2)}
                              </TooltipTrigger>
                              <TooltipContent>
                                Return adjusted for how bumpy the ride was. Above 1 is good, above 2
                                is great, negative means it lost money once risk is accounted for.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger>
                                <Signed value={r.test.totalReturnPct} />
                              </TooltipTrigger>
                              <TooltipContent>Total return over the full held-out test period.</TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger>
                                <CompactStat stats={r.weeklyStats} digits={2} />
                              </TooltipTrigger>
                              <TooltipContent>
                                Mean return across independent weekly slices of the test period, and
                                how often it was positive.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger>
                                <CompactStat stats={r.monthlyStats} digits={2} />
                              </TooltipTrigger>
                              <TooltipContent>
                                Mean return across independent monthly slices of the test period, and
                                how often it was positive.
                              </TooltipContent>
                            </Tooltip>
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
                            <TableCell colSpan={11}>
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
