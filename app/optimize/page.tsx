"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { OptimizeResult } from "@/lib/backtest/optimize";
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

interface AssetMatrixRow {
  assetId: string;
  assetSymbol: string;
  assetName: string;
  results: OptimizeResult[];
}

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

const STORAGE_KEY = "optimize:lastResult";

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

// Restores the last completed run from this browser so a page refresh doesn't force
// re-running the whole optimization (results are cheap to recompute server-side, but
// there's no reason to make you wait again just because you reloaded the tab).
function loadStoredResult(): { matrix: AssetMatrixRow[]; savedAt: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as { matrix: AssetMatrixRow[]; savedAt: number }) : null;
  } catch {
    return null;
  }
}

export default function OptimizePage() {
  const [strategies, setStrategies] = useState<StrategyOption[]>([]);
  const [matrix, setMatrix] = useState<AssetMatrixRow[] | null>(() => loadStoredResult()?.matrix ?? null);
  const [savedAt, setSavedAt] = useState<number | null>(() => loadStoredResult()?.savedAt ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/assets")
      .then((r) => r.json())
      .then((data) => setStrategies(data.strategies ?? []));
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [log]);

  async function runOptimization() {
    setLoading(true);
    setError(null);
    setMatrix(null);
    setLog(["Starting optimization…"]);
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
          if (event.type === "log") {
            setLog((l) => [...l, event.message]);
          } else if (event.type === "done") {
            setMatrix(event.matrix);
            const now = Date.now();
            setSavedAt(now);
            try {
              localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({ matrix: event.matrix, savedAt: now })
              );
            } catch {
              // storage full or unavailable — results still show for this session
            }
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

  const flatRows: FlatRow[] = (matrix ?? []).flatMap((asset) =>
    asset.results.map((r) => ({
      ...r,
      assetId: asset.assetId,
      assetSymbol: asset.assetSymbol,
      assetName: asset.assetName,
    }))
  );
  const sortedRows = [...flatRows].sort((a, b) => b.test.sharpeRatio - a.test.sharpeRatio);
  const best = sortedRows[0];

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Step 2 — Optimize</h1>
            <Badge variant="secondary">2 of 3</Badge>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            For every coin and every strategy: grid-searches parameters on 2020-2023 (train) for
            broad coverage, then refines the best candidates with Variable Neighborhood Search —
            annealed local search that widens how many parameters it perturbs at once whenever
            it gets stuck, to escape local optima a single technique would settle for. Every
            candidate this produces is then re-evaluated on 2024 (validation) and whichever one
            generalizes best there wins — not just whatever won on train, that&apos;s how
            overfitting sneaks in — then reports performance on 2025 onward (test), data the
            search never touched. A strategy that looks great on train but falls apart on test is
            overfit; the test column is the only number that matters.
          </p>
          <div className="flex gap-3 pt-1">
            <Link href="/data" className="text-xs text-primary underline underline-offset-2">
              ← Back to data
            </Link>
          </div>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Strategies</CardTitle>
            <CardDescription>What each one is actually doing.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {strategies.map((s) => (
              <p key={s.id} className="text-xs">
                <span className="font-medium">{s.name}:</span>{" "}
                <span className="text-muted-foreground">{s.description}</span>
              </p>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button onClick={runOptimization} disabled={loading}>
              {loading ? "Optimizing…" : "Run optimization across all coins & strategies"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Auto-downloads any coin that isn&apos;t cached yet (~20-30s per coin); cached on
              disk after that, so later runs are near-instant.
            </p>
          </CardContent>
          {error && (
            <CardContent className="pt-0">
              <p className="text-sm text-destructive">{error}</p>
            </CardContent>
          )}
        </Card>

        {(loading || (log.length > 0 && !matrix)) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Optimizing…</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-64 overflow-y-auto rounded-md bg-muted/30 p-3 font-mono text-xs space-y-0.5">
                {log.map((line, i) => (
                  <div key={i} className="text-muted-foreground">
                    {line}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </CardContent>
          </Card>
        )}

        {matrix && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                {sortedRows.length} coin/strategy results
              </CardTitle>
              <CardDescription>
                Every coin and strategy in one table, sorted by test-period Sharpe ratio — the
                unbiased, out-of-sample score. Train = before 2024, Validation = 2024, Test = 2025
                onward.
                {savedAt && (
                  <span className="block pt-1 text-muted-foreground">
                    Results from {formatRelativeTime(savedAt)} — saved in this browser, survives a
                    refresh.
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
                    <TableHead>Train return</TableHead>
                    <TableHead>Val return</TableHead>
                    <TableHead>Test return (full)</TableHead>
                    <TableHead>Avg/week</TableHead>
                    <TableHead>Avg/2wk</TableHead>
                    <TableHead>Avg/month</TableHead>
                    <TableHead>Test Sharpe</TableHead>
                    <TableHead>Test trades</TableHead>
                    <TableHead>Best params</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedRows.map((r) => {
                    const overfit = r.train.totalReturnPct > 20 && r.test.totalReturnPct < 0;
                    return (
                      <TableRow
                        key={`${r.assetId}-${r.strategyId}`}
                        className={r === best ? "bg-muted" : ""}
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
                        <TableCell
                          className={
                            r.train.totalReturnPct >= 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {r.train.totalReturnPct.toFixed(1)}%
                        </TableCell>
                        <TableCell
                          className={
                            r.validation.totalReturnPct >= 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {r.validation.totalReturnPct.toFixed(1)}%
                        </TableCell>
                        <TableCell
                          className={
                            r.test.totalReturnPct >= 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {r.test.totalReturnPct.toFixed(1)}%
                        </TableCell>
                        <TableCell
                          className={
                            r.testWeekly.avgReturnPct >= 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {r.testWeekly.avgReturnPct.toFixed(2)}%
                          <span className="text-muted-foreground"> ({r.testWeekly.periods})</span>
                        </TableCell>
                        <TableCell
                          className={
                            r.testBiweekly.avgReturnPct >= 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {r.testBiweekly.avgReturnPct.toFixed(2)}%
                          <span className="text-muted-foreground"> ({r.testBiweekly.periods})</span>
                        </TableCell>
                        <TableCell
                          className={
                            r.testMonthly.avgReturnPct >= 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {r.testMonthly.avgReturnPct.toFixed(2)}%
                          <span className="text-muted-foreground"> ({r.testMonthly.periods})</span>
                        </TableCell>
                        <TableCell>{r.test.sharpeRatio.toFixed(2)}</TableCell>
                        <TableCell>{r.test.numTrades}</TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {formatParams(r.bestParams)}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={applyToSimulatorHref(r.assetId, r)}
                            className="text-xs text-primary underline underline-offset-2 whitespace-nowrap"
                          >
                            Apply in Simulator →
                          </Link>
                        </TableCell>
                      </TableRow>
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
