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
import { Candle, Trade, Transaction } from "@/lib/types";
import { formatPrice } from "@/lib/format";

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
}: BacktestSummaryProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Final balance" value={`$${finalBalance.toFixed(2)}`} />
        <StatCard
          label="Total return"
          value={`${totalReturnPct.toFixed(2)}%`}
          positive={totalReturnPct >= 0}
        />
        <StatCard label="Max drawdown" value={`${maxDrawdownPct.toFixed(2)}%`} positive={false} />
        <StatCard label="Sharpe ratio" value={sharpeRatio.toFixed(2)} />
        <StatCard label="Win rate" value={`${winRate.toFixed(1)}%`} />
        <StatCard label="# Trades" value={String(numTrades)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Price chart</CardTitle>
          <CardDescription>
            The asset&apos;s price across the whole period. Green markers = bought, red markers =
            sold. Hover a marker for the exact date.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EquityChart candles={candles} transactions={transactions} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Trade log</CardTitle>
          <CardDescription>Every buy/sell pair the strategy made, in order.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {trades.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No trades were triggered in this period.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Bought on</TableHead>
                  <TableHead>Buy price</TableHead>
                  <TableHead>Sold on</TableHead>
                  <TableHead>Sell price</TableHead>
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
