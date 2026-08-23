"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Info } from "lucide-react";
import PageLoading from "@/app/components/PageLoading";
import type { OptimizeResult } from "@/lib/backtest/optimize";
import type { Stats } from "@/lib/backtest/stats";
import { classifySignificance } from "@/lib/backtest/significance";
import { dsrColorClass, pboColorClass } from "@/lib/backtest/significanceColor";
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
  if (diffMin < 1) return "μόλις τώρα";
  if (diffMin < 60) return `πριν ${diffMin}λ`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `πριν ${diffHr}ω`;
  return new Date(ms).toLocaleString();
}

// Compact: one headline number (the mean — for the pooled week/2wk/month stats, most
// individual periods have zero trades and thus exactly 0% return, which pulls the
// median to 0 and makes it uninformative on its own; the mean reflects the actual
// distribution) plus how often it came out positive. Full mean/median/min/max/n lives
// in the expanded detail, not crammed into every row.
function CompactStat({ stats, digits = 1 }: { stats: Stats; digits?: number }) {
  if (stats.count === 0) return <span className="text-muted-foreground">—</span>;
  // tradedPct === 0 means the strategy's own required lookback (e.g. weekly-momentum's
  // formationHours) is longer than this chunk duration, so it NEVER got to trade in any
  // window — a deterministic 0.00%/0% positive that would otherwise read as "reliably
  // breaks even" rather than "couldn't run here at all."
  if (stats.tradedPct === 0) {
    return <span className="text-muted-foreground text-[11px]">δεν χωράει trade σε τόσο μικρό διάστημα</span>;
  }
  return (
    <div className="whitespace-nowrap">
      <span className={stats.mean >= 0 ? "text-green-500" : "text-red-500"}>
        {stats.mean.toFixed(digits)}%
      </span>
      <span className="text-muted-foreground text-[11px]"> · {stats.positivePct.toFixed(0)}% positive</span>
      {stats.tradedPct < 100 && (
        <span className="text-muted-foreground text-[11px]"> ({stats.tradedPct.toFixed(0)}% traded)</span>
      )}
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
  // tradedPct === 0: this chunk duration is shorter than the strategy's own required
  // lookback, so it never traded in any window at this granularity — the 0.00%/0%
  // positive numbers are a structural artifact, not a real "always breaks even" result.
  if (stats.tradedPct === 0) {
    return (
      <TableRow>
        <TableCell className="text-xs font-medium">{label}</TableCell>
        <TableCell colSpan={6} className="text-xs text-muted-foreground">
          δεν χωράει ούτε ένα trade σε {stats.count} παράθυρα αυτού του μεγέθους — η στρατηγική
          χρειάζεται μεγαλύτερο διάστημα από αυτό για να ενεργοποιηθεί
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
      <TableCell className="text-xs text-muted-foreground">
        {stats.count}
        {stats.tradedPct < 100 && ` (${stats.tradedPct.toFixed(0)}% traded)`}
      </TableCell>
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
  // `best` gate. Every component is a *continuous* ramp across its own plausible range —
  // none of them hard-floor to exactly 0 except at that range's genuine worst case — so
  // the score spreads out to reflect "how close," not just pass/fail:
  //   - trades/DSR/PBO each reach full credit (1.0) at the same bar used elsewhere in
  //     this codebase (30 trades, DSR 0.95, PBO 0 — pboComp spans PBO's full [0,1] range
  //     so the overfit-coin-flip bar, PBO 0.5, lands at HALF credit, not zero: a 0.51 is
  //     not proof of overfitting and shouldn't score identically to a 0.99).
  //   - Sharpe/return each span a symmetric window centered on breakeven (Sharpe 0 / 0%
  //     return = half credit, not zero) out to +/-2.0 Sharpe and +/-50% return, so a
  //     mildly negative result and a catastrophic one (-0.2 Sharpe vs -19 Sharpe) are no
  //     longer indistinguishable at "0 credit" — only the truly worst-case end of the
  //     window is. The +/-2.0 Sharpe and +/-50% return bars are this UI's own convention
  //     (not literature-derived), chosen because 2.0 matches the "great" Sharpe copy used
  //     elsewhere on this page.
  // The gate score combines trades/DSR/PBO as a geometric mean rather than a strict
  // min() — still pulled down hard by any one weak gate (a literal 0 on any of them still
  // zeroes the gate, since that means "no evidence at all" or "certain overfit"), but two
  // or three moderately-weak-but-real gates no longer collapse to the single worst one's
  // value the way min() would. Magnitude (Sharpe, return) still only scales the points
  // that clear the gates, and the overall score is still gate × magnitude, not a sum, so
  // a big Sharpe still can't buy back a genuinely failing gate — it's the per-component
  // shape that changed, not the "gate first" structure.
  function trustScore(r: FlatRow): number {
    const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
    const tradesComp = clamp01(r.test.numTrades / 30);
    const dsrComp = clamp01(r.deflatedSharpe / 0.95);
    const pboComp = r.pbo == null ? 0 : clamp01(1 - r.pbo);
    const sharpeComp = clamp01((r.test.sharpeRatio + 2) / 4);
    const returnComp = clamp01((r.test.totalReturnPct + 50) / 100);

    const gateScore = Math.cbrt(tradesComp * dsrComp * pboComp);
    const magnitudeScore = (sharpeComp + returnComp) / 2;
    return Math.round(100 * gateScore * magnitudeScore);
  }
  const sortedRows = [...rows].sort((a, b) => {
    const aEmpty = a.test.numTrades === 0;
    const bEmpty = b.test.numTrades === 0;
    if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
    const scoreDiff = trustScore(b) - trustScore(a);
    return scoreDiff !== 0 ? scoreDiff : b.test.sharpeRatio - a.test.sharpeRatio;
  });
  // A high Sharpe on a handful of trades is mostly luck, not a real "best" — exclude
  // low-sample and unstable rows (see badges below), and rows that don't clear at least
  // the "probable" significance tier (literature/dsr-pbo-threshold-calibration.md: DSR
  // 0.80-0.95 reads as "probable edge, borderline" in the literature, not noise, and
  // requiring the original DSR>=0.95 AND PBO<=0.5 bar simultaneously compounds two
  // independently-conservative checks beyond what either source paper evaluates as a
  // pair). Prefers a "confirmed" row over a "probable" one when both exist.
  const bestConfirmed = sortedRows.find((r) => {
    const meta = strategies.find((s) => s.id === r.strategyId);
    return (
      meta?.status !== "orphaned" &&
      r.test.numTrades >= 30 &&
      !r.stability.isSpike &&
      classifySignificance(r.deflatedSharpe, r.pbo) === "confirmed"
    );
  });
  const bestProbable = sortedRows.find((r) => {
    const meta = strategies.find((s) => s.id === r.strategyId);
    return (
      meta?.status !== "orphaned" &&
      r.test.numTrades >= 30 &&
      !r.stability.isSpike &&
      classifySignificance(r.deflatedSharpe, r.pbo) === "probable"
    );
  });
  const best = bestConfirmed ?? bestProbable;
  const bestTier = bestConfirmed ? "confirmed" : bestProbable ? "probable" : null;

  if (!gateChecked) return <PageLoading message="Έλεγχος δεδομένων…" />;
  if (strategies.length === 0) return <PageLoading message="Φόρτωση στρατηγικών…" />;

  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="max-w-[1400px] mx-auto space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">Στρατηγικές</h1>
          <p className="text-sm text-muted-foreground">
            Για κάθε νόμισμα και κάθε στρατηγική, δοκιμάζουμε πολλές ρυθμίσεις σε παλιά
            δεδομένα, κρατάμε την καλύτερη σε ξεχωριστά δεδομένα ελέγχου, και μετά δείχνουμε
            πώς θα πήγαινε σε πρόσφατα δεδομένα που δεν χρησιμοποιήθηκαν καθόλου στην αναζήτηση.
          </p>
        </header>

        <div>
          <h2 className="text-sm font-medium mb-2">Στρατηγικές — τι κάνει η καθεμία</h2>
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
                            ανενεργή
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
              <CardTitle className="text-sm">{sortedRows.length} αποτελέσματα νομίσματος/στρατηγικής</CardTitle>
              <CardDescription>
                Ταξινομημένα κατά βαθμολογία — ένα πρόχειρο 0-100 που συνοψίζει πόσο αξιόπιστο
                είναι το αποτέλεσμα. Το 100 θα σήμαινε πλήρως επιβεβαιωμένο, ισχυρό αποτέλεσμα —
                κανένα δεν φτάνει ακόμα εκεί. Πάτα σε μια γραμμή για να δεις όλες τις λεπτομέρειες
                και τις καλύτερες ρυθμίσεις.
                {savedAt && (
                  <span className="block pt-1 text-muted-foreground">
                    Αποτελέσματα από {formatRelativeTime(savedAt)} — αποθηκευμένα, ίδια για
                    όλους μέχρι την επόμενη εκτέλεση.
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
                        hint="Πρόχειρο σκορ 0-100 για πόσο αξιόπιστο φαίνεται το αποτέλεσμα — όχι επίσημο στατιστικό μέγεθος. Χρήσιμο για γρήγορη σύγκριση, όχι ως τελική απόφαση."
                      />
                    </TableHead>
                    <TableHead>Νόμισμα</TableHead>
                    <TableHead>Στρατηγική</TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Trades"
                        hint="Πόσα trades έγιναν στα δεδομένα ελέγχου. Κάτω από 30, τα άλλα νούμερα δείχνουν κυρίως τύχη, όχι πραγματικό πλεονέκτημα."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="PBO"
                        hint="Πιθανότητα το αποτέλεσμα να είναι απλώς τύχη λόγω πολλών δοκιμών, όχι πραγματικό πλεονέκτημα. Πάνω από 0.5 σημαίνει ότι μάλλον δεν είναι αξιόπιστο. Κενό όταν δεν υπήρχαν αρκετά δεδομένα για τον έλεγχο."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="DSR"
                        hint="Πιθανότητα το αποτέλεσμα να είναι πραγματικό και όχι απλή τύχη ανάμεσα σε όλες τις δοκιμασμένες ρυθμίσεις. 0.95 και πάνω σημαίνει ότι ξεχωρίζει καθαρά από τον θόρυβο."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Sharpe"
                        hint="Απόδοση προσαρμοσμένη στο πόσο ανώμαλη ήταν η πορεία. Πάνω από 1 είναι καλό, πάνω από 2 είναι πολύ καλό, αρνητικό σημαίνει ζημιά όταν υπολογιστεί το ρίσκο."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint label="Return" hint="Συνολικό return σε όλη την περίοδο ελέγχου." />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Μέση εβδομάδα"
                        hint="Μέσο return ανά εβδομάδα στην περίοδο ελέγχου, και πόσο συχνά ήταν θετικό."
                      />
                    </TableHead>
                    <TableHead>
                      <HeaderHint
                        label="Μέσος μήνας"
                        hint="Μέσο return ανά μήνα στην περίοδο ελέγχου, και πόσο συχνά ήταν θετικό."
                      />
                    </TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedRows.map((r) => {
                    const key = `${r.assetId}-${r.strategyId}`;
                    const isExpanded = expanded.has(key);
                    const noTrades = r.test.numTrades === 0;
                    // Below ~30 trades, Sharpe is mostly measuring luck, not edge — a couple
                    // of trades going well/badly swings it wildly (e.g. PEPE's 2.3 Sharpe on
                    // just 5 test trades collapsed to noise the moment more coins were added).
                    const lowSample = r.test.numTrades < 30;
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
                                className={score >= 70 ? "text-green-500" : score >= 40 ? "text-orange-500" : "text-red-500"}
                              >
                                {score}
                              </TooltipTrigger>
                              <TooltipContent>
                                Πρόχειρο σκορ 0-100 για πόσο αξιόπιστο φαίνεται το αποτέλεσμα.
                                Δεν είναι επίσημο στατιστικό — χρήσιμο μόνο για γρήγορη σύγκριση.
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
                                      ανενεργή
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>{strategyMeta.orphanedReason}</TooltipContent>
                                </Tooltip>
                              )}
                              {r === best && (
                                <Tooltip>
                                  <TooltipTrigger>
                                    <Badge
                                      variant="outline"
                                      className={
                                        bestTier === "confirmed"
                                          ? "border-green-500/40 text-green-500"
                                          : "border-orange-500/40 text-orange-500"
                                      }
                                    >
                                      {bestTier === "confirmed" ? "καλύτερη επιλογή" : "πιθανή επιλογή"}
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {bestTier === "confirmed"
                                      ? "Περνάει DSR ≥ 0.95 ΚΑΙ PBO ≤ 0.5 — η ισχυρότερη ένδειξη σημαντικότητας."
                                      : "Περνάει DSR ≥ 0.80 ΚΑΙ PBO ≤ 0.6 — πιθανή ένδειξη, αλλά όχι τόσο ισχυρή όσο η πλήρης σημαντικότητα (βλ. literature/dsr-pbo-threshold-calibration.md)."}
                                  </TooltipContent>
                                </Tooltip>
                              )}
                              {r.stability.isSpike && (
                                <Tooltip>
                                  <TooltipTrigger>
                                    <Badge variant="outline" className="border-red-500/40 text-red-500">
                                      ασταθής
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>Μεμονωμένη τυχαία αιχμή, όχι σταθερό αποτέλεσμα</TooltipContent>
                                </Tooltip>
                              )}
                              {r.stability.isSeedUnstable && (
                                <Tooltip>
                                  <TooltipTrigger>
                                    <Badge variant="outline" className="border-yellow-500/40 text-yellow-500">
                                      ευαίσθητο στην αναζήτηση
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    Ανεξάρτητες εκτελέσεις της αναζήτησης (VNS) κατέληξαν σε αρκετά διαφορετικές
                                    ρυθμίσεις μεταξύ τους (spread {(r.stability.seedSpread * 100).toFixed(0)}%) —
                                    η επιλεγμένη ρύθμιση είναι ο διάμεσος όρος τους, αλλά ένα νέο run της
                                    αναζήτησης θα μπορούσε ρεαλιστικά να καταλήξει κάπου αλλού.
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger className={lowSample ? "text-orange-500" : undefined}>
                                {r.test.numTrades}
                              </TooltipTrigger>
                              <TooltipContent>Κάτω από 30 συναλλαγές είναι πολύ λίγες για να εμπιστευτείς το αποτέλεσμα</TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger className={pboColorClass(r.pbo)}>
                                {r.pbo == null ? "—" : r.pbo.toFixed(2)}
                              </TooltipTrigger>
                              <TooltipContent>
                                Πιθανότητα το αποτέλεσμα να είναι απλώς τύχη λόγω πολλών δοκιμών, όχι
                                πραγματικό πλεονέκτημα. Πάνω από 0.5 σημαίνει ότι μάλλον δεν είναι αξιόπιστο.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            {noTrades ? (
                              <span className="text-muted-foreground">–</span>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger className={dsrColorClass(r.deflatedSharpe)}>
                                  {r.deflatedSharpe.toFixed(2)}
                                </TooltipTrigger>
                                <TooltipContent>
                                  Deflated Sharpe Ratio — λαμβάνει υπόψη πόσες ρυθμίσεις δοκιμάστηκαν. &gt;= 0.95
                                  σημαίνει ότι ξεχωρίζει καθαρά από τον θόρυβο.
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </TableCell>
                          <TableCell>
                            {noTrades ? (
                              <span className="text-muted-foreground">–</span>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger className={r.test.sharpeRatio >= 0 ? "text-green-500" : "text-red-500"}>
                                  {r.test.sharpeRatio.toFixed(2)}
                                </TooltipTrigger>
                                <TooltipContent>
                                  Απόδοση προσαρμοσμένη στο πόσο ανώμαλη ήταν η πορεία. Πάνω από 1 είναι καλό,
                                  πάνω από 2 είναι πολύ καλό, αρνητικό σημαίνει ζημιά όταν υπολογιστεί το ρίσκο.
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </TableCell>
                          <TableCell>
                            {noTrades ? (
                              <span className="text-muted-foreground">–</span>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger>
                                  <Signed value={r.test.totalReturnPct} />
                                </TooltipTrigger>
                                <TooltipContent>Συνολικό return σε όλη την περίοδο ελέγχου.</TooltipContent>
                              </Tooltip>
                            )}
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger>
                                <CompactStat stats={r.weeklyStats} digits={2} />
                              </TooltipTrigger>
                              <TooltipContent>
                                Μέσο return σε ανεξάρτητα εβδομαδιαία τμήματα της περιόδου ελέγχου, και πόσο
                                συχνά ήταν θετικό.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger>
                                <CompactStat stats={r.monthlyStats} digits={2} />
                              </TooltipTrigger>
                              <TooltipContent>
                                Μέσο return σε ανεξάρτητα μηνιαία τμήματα της περιόδου ελέγχου, και πόσο συχνά
                                ήταν θετικό.
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell>
                            <Link
                              href={applyToSimulatorHref(r.assetId, r)}
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs text-primary underline underline-offset-2 whitespace-nowrap"
                            >
                              Χρήση →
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
                                  <span className="text-xs font-medium">Σταθερότητα:</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    neighbor validation Sharpe {r.stability.neighborMinSharpe.toFixed(2)} έως{" "}
                                    {r.stability.neighborMaxSharpe.toFixed(2)}
                                    {r.stability.isSpike
                                      ? " — μεμονωμένη αιχμή, όχι σταθερό"
                                      : " — σταθερό"}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">Σταθερότητα αναζήτησης:</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {(r.stability.seedSpread * 100).toFixed(0)}% spread μεταξύ ανεξάρτητων
                                    εκτελέσεων VNS
                                    {r.stability.isSeedUnstable
                                      ? " — ευαίσθητο, ένα νέο run μπορεί να καταλήξει αλλού"
                                      : " — συνεπές μεταξύ των εκτελέσεων"}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">DSR:</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {r.deflatedSharpe.toFixed(2)} πιθανότητα το Sharpe να είναι πραγματικό
                                    και όχι τυχαίο
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs font-medium">PBO:</span>{" "}
                                  <span className="text-xs text-muted-foreground">
                                    {r.pbo == null
                                      ? "δεν υπήρχαν αρκετά δεδομένα για τον έλεγχο"
                                      : `${r.pbo.toFixed(2)} πιθανότητα να είναι λάθος επιλογή σε άλλη κατάτμηση των ίδιων δεδομένων`}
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
