"use client";

interface Point {
  date: string;
  equity: number;
}

export default function EquityChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return <div className="text-sm text-gray-500">Not enough data to chart.</div>;
  }

  const width = 800;
  const height = 220;
  const padding = 24;

  const values = points.map((p) => p.equity);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const coords = points.map((p, i) => {
    const x = padding + (i / (points.length - 1)) * (width - padding * 2);
    const y = height - padding - ((p.equity - min) / range) * (height - padding * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const startedUp = points[points.length - 1].equity >= points[0].equity;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56">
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
        stroke="#e5e7eb"
        strokeWidth={1}
      />
    </svg>
  );
}
