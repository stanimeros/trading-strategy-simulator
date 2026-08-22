"use client";

import { useState } from "react";
import Link from "next/link";
import type { OptimizeResult } from "@/lib/backtest/optimize";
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

function formatParams(params: Record<string, number>): string {
  const entries = Object.entries(params);
  if (entries.length === 0) return "—";
  return entries.map(([k, v]) => `${k}=${v}`).join(", ");
}

export default function OptimizePage() {
  const [matrix, setMatrix] = useState<AssetMatrixRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runOptimization() {
    setLoading(true);
    setError(null);
    setMatrix(null);
    try {
      const res = await fetch("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Optimization failed");
      setMatrix(data.matrix);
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
            <h1 className="text-2xl font-semibold">Strategy Optimizer</h1>
            <Badge variant="secondary">train / validation / test</Badge>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            For every coin and every strategy: grid-searches parameters on the oldest third of
            history since 2020 (train), picks whichever candidate generalizes best on the middle
            third (validation) — not just whatever won on train, that&apos;s how overfitting sneaks in
            — then reports performance on the most recent third (test), data the search never
            touched. A strategy that looks great on train but falls apart on test is overfit; the
            test column is the only number that matters.
          </p>
          <Link href="/dashboard" className="text-xs text-primary underline underline-offset-2">
            ← Back to single-strategy backtester
          </Link>
        </header>

        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button onClick={runOptimization} disabled={loading}>
              {loading ? "Running…" : "Run optimization across all coins & strategies"}
            </Button>
            <p className="text-xs text-muted-foreground">
              First run per coin downloads its full hourly history since 2020 (~20-30s per coin);
              cached on disk after that, so later runs are near-instant.
            </p>
          </CardContent>
          {error && (
            <CardContent className="pt-0">
              <p className="text-sm text-destructive">{error}</p>
            </CardContent>
          )}
        </Card>

        {matrix &&
          matrix.map((asset) => {
            const sorted = [...asset.results].sort(
              (a, b) => b.test.sharpeRatio - a.test.sharpeRatio
            );
            const best = sorted[0];
            return (
              <Card key={asset.assetId}>
                <CardHeader>
                  <CardTitle className="text-sm">
                    {asset.assetSymbol} — {asset.assetName}
                  </CardTitle>
                  <CardDescription>
                    Ranked by test-period Sharpe ratio — the unbiased, out-of-sample score.
                  </CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Strategy</TableHead>
                        <TableHead>Train return</TableHead>
                        <TableHead>Val return</TableHead>
                        <TableHead>Test return</TableHead>
                        <TableHead>Test Sharpe</TableHead>
                        <TableHead>Test trades</TableHead>
                        <TableHead>Best params</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sorted.map((r) => {
                        const overfit = r.train.totalReturnPct > 20 && r.test.totalReturnPct < 0;
                        return (
                          <TableRow key={r.strategyId} className={r === best ? "bg-muted" : ""}>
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
                                r.validation.totalReturnPct >= 0
                                  ? "text-green-500"
                                  : "text-red-500"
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
                            <TableCell>{r.test.sharpeRatio.toFixed(2)}</TableCell>
                            <TableCell>{r.test.numTrades}</TableCell>
                            <TableCell className="font-mono text-xs whitespace-nowrap">
                              {formatParams(r.bestParams)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            );
          })}
      </div>
    </div>
  );
}
