"use client";

import { Transaction } from "@/lib/types";

interface Point {
  date: string;
  equity: number;
}

export default function EquityChart({
  points,
  transactions = [],
}: {
  points: Point[];
  transactions?: Transaction[];
}) {
  if (points.length < 2) {
    return <div className="text-sm text-muted-foreground">Not enough data to chart.</div>;
  }

  const width = 800;
  const height = 240;
  const padding = 24;
  // With a lot of trades, printing every date above the chart overlaps into noise —
  // fall back to dashed lines + dots + hover tooltips (all dates are in the trade log).
  const showLabels = transactions.length <= 8;
  const topPadding = showLabels ? 36 : 12;

  const values = points.map((p) => p.equity);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const dateToX = new Map(
    points.map((p, i) => [p.date, padding + (i / (points.length - 1)) * (width - padding * 2)])
  );
  const yFor = (equity: number) =>
    height - padding - ((equity - min) / (range || 1)) * (height - padding - topPadding);

  const coords = points.map((p, i) => {
    const x = padding + (i / (points.length - 1)) * (width - padding * 2);
    return `${x.toFixed(1)},${yFor(p.equity).toFixed(1)}`;
  });

  const startedUp = points[points.length - 1].equity >= points[0].equity;

  const markers = transactions
    .map((t) => {
      const x = dateToX.get(t.date);
      const point = points.find((p) => p.date === t.date);
      if (x === undefined || !point) return null;
      return { ...t, x, y: yFor(point.equity) };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-60">
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={startedUp ? "#16a34a" : "#dc2626"}
        strokeWidth={2}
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

      {markers.map((m, i) => (
        <g key={i}>
          <title>
            {m.action === "buy" ? "Bought" : "Sold"} on {m.date} at ${m.price.toFixed(4)}
          </title>
          <line
            x1={m.x}
            y1={topPadding}
            x2={m.x}
            y2={height - padding}
            stroke={m.action === "buy" ? "#16a34a" : "#dc2626"}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.5}
          />
          <circle
            cx={m.x}
            cy={m.y}
            r={4}
            fill={m.action === "buy" ? "#16a34a" : "#dc2626"}
            stroke="var(--color-background, #000)"
            strokeWidth={1.5}
          />
          {showLabels && (
            <>
              <text
                x={m.x}
                y={topPadding - 10}
                textAnchor="middle"
                fontSize={10}
                fontWeight={600}
                fill={m.action === "buy" ? "#16a34a" : "#dc2626"}
              >
                {m.action === "buy" ? "BUY" : "SELL"}
              </text>
              <text
                x={m.x}
                y={topPadding - 22}
                textAnchor="middle"
                fontSize={9}
                className="fill-muted-foreground"
              >
                {m.date}
              </text>
            </>
          )}
        </g>
      ))}
    </svg>
  );
}
