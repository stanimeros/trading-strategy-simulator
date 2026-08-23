"use client";

import EquityChart from "@/app/components/EquityChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { Candle, Trade, Transaction } from "@/lib/types";
import { formatPrice, formatHoldDuration } from "@/lib/format";

interface BacktestSummaryProps {
  finalBalance: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRate: number;
  numTrades: number;
  transactions: Transaction[];
  trades: Trade[];
  candles: Candle[];
  // While a new period/run is loading, the rest of this summary (stats, trade log) keeps
  // showing the previous result instead of unmounting — only the chart gets a loading
  // overlay, so a period change doesn't flash the whole page to a blank spinner and back.
  loading?: boolean;
}

export default function BacktestSummary({
  finalBalance,
  totalReturnPct,
  maxDrawdownPct,
  sharpeRatio,
  winRate,
  numTrades,
  transactions,
  trades,
  candles,
  loading = false,
}: BacktestSummaryProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Balance" value={`$${finalBalance.toFixed(2)}`} />
        <StatCard
          label="Return"
          value={`${totalReturnPct.toFixed(2)}%`}
          positive={totalReturnPct >= 0}
        />
        <StatCard label="Max drawdown" value={`${maxDrawdownPct.toFixed(2)}%`} positive={false} />
        <StatCard label="Sharpe" value={sharpeRatio.toFixed(2)} />
        <StatCard label="Win rate" value={`${winRate.toFixed(1)}%`} />
        <StatCard label="Trades" value={String(numTrades)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Γράφημα τιμής</CardTitle>
          <CardDescription>
            Η τιμή του νομίσματος σε όλη την περίοδο. Πράσινο = αγορά, κόκκινο =
            πώληση. Πέρασε το ποντίκι πάνω από μια κουκκίδα για την ακριβή ημερομηνία.
          </CardDescription>
        </CardHeader>
        <CardContent className="relative">
          <EquityChart candles={candles} transactions={transactions} />
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/60 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Ενημέρωση γραφήματος…
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Trade log</CardTitle>
          <CardDescription>Κάθε buy/sell που έκανε η στρατηγική, με τη σειρά.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {trades.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Δεν έγιναν trades σε αυτή την περίοδο.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Buy date</TableHead>
                  <TableHead>Buy price</TableHead>
                  <TableHead>Sell date</TableHead>
                  <TableHead>Sell price</TableHead>
                  <TableHead>Holding</TableHead>
                  <TableHead>Fee</TableHead>
                  <TableHead>P&amp;L</TableHead>
                  <TableHead>P&amp;L %</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.map((t, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="border-green-500/40 text-green-500">
                          BUY
                        </Badge>
                        {t.entryDate}
                      </div>
                    </TableCell>
                    <TableCell>${formatPrice(t.entryPrice)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="border-red-500/40 text-red-500">
                          SELL
                        </Badge>
                        {t.exitDate}
                      </div>
                    </TableCell>
                    <TableCell>${formatPrice(t.exitPrice)}</TableCell>
                    <TableCell className={holdDurationColorClass(t.holdHours)}>
                      {formatHoldDuration(t.holdHours)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">${t.fee.toFixed(2)}</TableCell>
                    <TableCell className={t.pnl >= 0 ? "text-green-500" : "text-red-500"}>
                      ${t.pnl.toFixed(2)}
                    </TableCell>
                    <TableCell className={t.pnlPct >= 0 ? "text-green-500" : "text-red-500"}>
                      {t.pnlPct.toFixed(2)}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Under 3 days reads as a "fast" trade for this app's hourly-bar strategies, under a week
// is still normal for the slower ones (weekly-momentum, momentum-breakout's widened
// range), and anything past a week is the long tail worth calling out visually.
function holdDurationColorClass(hours: number): string {
  if (hours < 72) return "text-green-500";
  if (hours < 168) return "text-orange-500";
  return "text-red-500";
}

function StatCard({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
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
