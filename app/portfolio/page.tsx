"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";

interface QualifyingPair {
  assetId: string;
  assetSymbol: string;
  strategyId: string;
  strategyName: string;
  sharpeRatio: number;
  deflatedSharpe: number;
  pbo: number;
}

interface ComponentResult {
  pair: QualifyingPair;
  totalReturnPct: number;
  sharpeRatio: number;
  numTrades: number;
}

interface Portfolio {
  qualifying: QualifyingPair[];
  windowStart: number;
  windowEnd: number;
  components: ComponentResult[];
  equityCurve: { date: string; equity: number }[];
  totalReturnPct: number;
  sharpeRatio: number;
  maxDrawdownPct: number;
  perPairCapital: number;
}

// "Probable" tier (DSR >= 0.80 AND PBO <= 0.6, see lib/backtest/significance.ts,
// literature/dsr-pbo-threshold-calibration.md) — literature-supported as real,
// borderline evidence, surfaced here for visibility but deliberately NOT funded the way
// "confirmed" pairs are, since it's a weaker bar than DSR >= 0.95 AND PBO <= 0.5.
function Watchlist({ pairs }: { pairs: QualifyingPair[] }) {
  if (pairs.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Watchlist — πιθανά ζευγάρια</CardTitle>
        <CardDescription>
          Περνάνε DSR ≥ 0.80 ΚΑΙ PBO ≤ 0.6 — πιθανή ένδειξη, όχι τόσο ισχυρή όσο η πλήρης
          σημαντικότητα. Δεν παίρνουν κεφάλαιο στο χαρτοφυλάκιο παραπάνω, μόνο εμφανίζονται εδώ.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Νόμισμα</TableHead>
              <TableHead>Στρατηγική</TableHead>
              <TableHead>DSR</TableHead>
              <TableHead>PBO</TableHead>
              <TableHead>Sharpe</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pairs.map((p) => (
              <TableRow key={`${p.assetId}-${p.strategyId}`}>
                <TableCell className="font-medium">{p.assetSymbol}</TableCell>
                <TableCell>{p.strategyName}</TableCell>
                <TableCell className="text-yellow-500">{p.deflatedSharpe.toFixed(2)}</TableCell>
                <TableCell className="text-yellow-500">{p.pbo.toFixed(2)}</TableCell>
                <TableCell>{p.sharpeRatio.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// Minimal single-line equity chart — the portfolio curve isn't tied to one asset's
// candles/buy-sell markers like EquityChart (app/components/EquityChart.tsx), so this
// stays deliberately simpler: just the shape of combined equity over time.
function PortfolioEquityChart({ points }: { points: { date: string; equity: number }[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // Measures the actual rendered width via ResizeObserver rather than once via a callback
  // ref — measuring once can permanently stick at 0 (e.g. if the container hasn't been
  // laid out yet on first commit), leaving the chart blank forever even with valid data.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (points.length < 2) {
    return <div className="text-sm text-muted-foreground">Δεν υπάρχουν αρκετά δεδομένα για γράφημα.</div>;
  }
  const height = 160;
  const padding = 24;
  const equities = points.map((p) => p.equity);
  const min = Math.min(...equities);
  const max = Math.max(...equities);
  const range = max - min || 1;
  const xFor = (i: number) => padding + (i / (points.length - 1)) * (width - padding * 2);
  const yFor = (equity: number) => height - padding - ((equity - min) / range) * (height - padding * 2);
  const coords = equities.map((e, i) => `${xFor(i).toFixed(1)},${yFor(e).toFixed(1)}`);

  return (
    <div ref={containerRef} className="w-full">
      {width > 0 && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
          <polyline
            points={coords.join(" ")}
            fill="none"
            stroke="currentColor"
            className="text-foreground"
            strokeWidth={1.5}
          />
          <line
            x1={padding}
            y1={height - padding}
            x2={width - padding}
            y2={height - padding}
            stroke="currentColor"
            strokeWidth={1}
            className="text-border"
          />
        </svg>
      )}
    </div>
  );
}

function StatCard({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  const color =
    positive === undefined ? "text-foreground" : positive ? "text-green-500" : "text-red-500";
  return (
    <Card size="sm">
      <CardContent>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-lg font-semibold ${color}`}>{value}</div>
      </CardContent>
    </Card>
  );
}

export default function PortfolioPage() {
  const [loading, setLoading] = useState(true);
  const [cached, setCached] = useState(false);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [watchlist, setWatchlist] = useState<QualifyingPair[]>([]);

  useEffect(() => {
    fetch("/api/portfolio")
      .then((r) => r.json())
      .then((data) => {
        setCached(Boolean(data.cached));
        setPortfolio(data.portfolio ?? null);
        setWatchlist(data.watchlist ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-[1200px] mx-auto space-y-6">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Βήμα 4 — Χαρτοφυλάκιο</h1>
            <Badge variant="secondary">4 από 4</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Συνδυάζει μόνο τα ζευγάρια νομίσματος/στρατηγικής που περνάνε και τα δύο τεστ
            σημαντικότητας (DSR ≥ 0.95 και PBO ≤ 0.5) σε ένα χαρτοφυλάκιο ίσου βάρους —
            όχι όλες τις στρατηγικές μαζί. Μεγαλώνει αυτόματα όσο βρίσκονται νέα ζευγάρια
            στο Βήμα 2, δεν χρειάζεται χειροκίνητη ενημέρωση εδώ.
          </p>
          <div className="flex gap-3 pt-1">
            <Link href="/optimize" className="text-xs text-primary underline underline-offset-2">
              ← Πίσω στις στρατηγικές
            </Link>
          </div>
        </header>

        {loading && <p className="text-sm text-muted-foreground">Φόρτωση…</p>}

        {!loading && !cached && (
          <Card>
            <CardContent className="text-sm text-muted-foreground py-8 text-center">
              Δεν υπάρχουν ακόμα αποτελέσματα — τρέξε πρώτα το Βήμα 2.
            </CardContent>
          </Card>
        )}

        {!loading && cached && !portfolio && (
          <Card>
            <CardContent className="text-sm text-muted-foreground py-8 text-center">
              Κανένα ζευγάρι δεν περνάει το confirmed τεστ σημαντικότητας αυτή τη στιγμή —
              αυτή είναι η ειλικρινής κατάσταση των στοιχείων, όχι σφάλμα.
            </CardContent>
          </Card>
        )}

        {!loading && !portfolio && <Watchlist pairs={watchlist} />}

        {!loading && portfolio && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard label="Ζευγάρια" value={String(portfolio.qualifying.length)} />
              <StatCard
                label="Return"
                value={`${portfolio.totalReturnPct.toFixed(2)}%`}
                positive={portfolio.totalReturnPct >= 0}
              />
              <StatCard label="Sharpe" value={portfolio.sharpeRatio.toFixed(2)} />
              <StatCard label="Max drawdown" value={`${portfolio.maxDrawdownPct.toFixed(2)}%`} positive={false} />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Καμπύλη χαρτοφυλακίου</CardTitle>
                <CardDescription>
                  Κοινό διάστημα: {formatDate(portfolio.windowStart)} → {formatDate(portfolio.windowEnd)}, ίσο
                  βάρος ${portfolio.perPairCapital.toFixed(0)} ανά ζευγάρι.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PortfolioEquityChart points={portfolio.equityCurve} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Ζευγάρια στο χαρτοφυλάκιο</CardTitle>
                <CardDescription>
                  Μόνο όσα περνάνε DSR ≥ 0.95 ΚΑΙ PBO ≤ 0.5 (Βήμα 2).
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Νόμισμα</TableHead>
                      <TableHead>Στρατηγική</TableHead>
                      <TableHead>DSR</TableHead>
                      <TableHead>PBO</TableHead>
                      <TableHead>Sharpe</TableHead>
                      <TableHead>Return</TableHead>
                      <TableHead>Trades</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {portfolio.components.map((c) => (
                      <TableRow key={`${c.pair.assetId}-${c.pair.strategyId}`}>
                        <TableCell className="font-medium">{c.pair.assetSymbol}</TableCell>
                        <TableCell>{c.pair.strategyName}</TableCell>
                        <TableCell className="text-green-500">{c.pair.deflatedSharpe.toFixed(2)}</TableCell>
                        <TableCell className="text-green-500">{c.pair.pbo.toFixed(2)}</TableCell>
                        <TableCell>{c.sharpeRatio.toFixed(2)}</TableCell>
                        <TableCell className={c.totalReturnPct >= 0 ? "text-green-500" : "text-red-500"}>
                          {c.totalReturnPct.toFixed(2)}%
                        </TableCell>
                        <TableCell className="text-muted-foreground">{c.numTrades}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Watchlist pairs={watchlist} />
          </>
        )}
      </div>
    </div>
  );
}
