"use client";

import { useEffect, useRef, useState } from "react";
import { Candle, Transaction } from "@/lib/types";
import { formatPrice } from "@/lib/format";

export default function EquityChart({
  candles,
  transactions = [],
}: {
  candles: Candle[];
  transactions?: Transaction[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // Measures the actual rendered width so the viewBox can match it exactly — a fixed
  // viewBox width scaled via preserveAspectRatio would letterbox (or distort text) on
  // any card wider/narrower than that fixed size, instead of filling it edge to edge.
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

  if (candles.length < 2) {
    return <div className="text-sm text-muted-foreground">Δεν υπάρχουν αρκετά δεδομένα για γράφημα.</div>;
  }

  const height = 240;
  const padding = 24;
  // With a lot of trades, printing every date above the chart overlaps into noise —
  // fall back to dashed lines + dots + hover tooltips (all dates are in the trade log).
  const showLabels = transactions.length <= 8;
  const topPadding = showLabels ? 36 : 12;

  const prices = candles.map((c) => c.close);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const xFor = (i: number) => padding + (i / (candles.length - 1)) * (width - padding * 2);
  const yFor = (price: number) =>
    height - padding - ((price - min) / range) * (height - padding - topPadding);

  const coords = prices.map((price, i) => `${xFor(i).toFixed(1)},${yFor(price).toFixed(1)}`);

  const dateToIndex = new Map(candles.map((c, i) => [c.date, i]));

  const markers = transactions
    .map((t) => {
      const i = dateToIndex.get(t.date);
      if (i === undefined) return null;
      return { ...t, x: xFor(i), y: yFor(t.price) };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  // A buy immediately followed by a sell (short hold) puts two labels almost on top of
  // each other — text becomes unreadable overlap. Drop inline labels for any marker whose
  // neighbor is too close on screen; the dot + dashed line + hover tooltip still work.
  const labelWidthPx = 46;
  const crowded = markers.map((m, i) => {
    const prev = markers[i - 1];
    const next = markers[i + 1];
    const tooCloseToPrev = prev !== undefined && m.x - prev.x < labelWidthPx;
    const tooCloseToNext = next !== undefined && next.x - m.x < labelWidthPx;
    return tooCloseToPrev || tooCloseToNext;
  });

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

          {markers.map((m, i) => (
            <g key={i}>
              <title>
                {m.action === "buy" ? "Buy" : "Sell"} στις {m.date} — ${formatPrice(m.price)}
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
              {showLabels && !crowded[i] && (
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
      )}
    </div>
  );
}
