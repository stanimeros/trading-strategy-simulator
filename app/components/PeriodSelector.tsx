"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DAY_MS } from "@/lib/time";
import { formatDate } from "@/lib/format";

const PRESETS = [
  { id: "1w", label: "Last week", days: 7 },
  { id: "2w", label: "Last 2 weeks", days: 14 },
  { id: "1m", label: "Last month", days: 30 },
  { id: "2m", label: "Last 2 months", days: 60 },
  { id: "3m", label: "Last 3 months", days: 90 },
];

export default function PeriodSelector({
  testPeriod,
  activeStart,
  activeEnd,
  randomWeeks,
  onRandomWeeksChange,
  onApply,
  onRandomize,
  disabled,
  loading,
}: {
  testPeriod: { startTime: number; endTime: number };
  activeStart: number;
  activeEnd: number;
  randomWeeks: number;
  onRandomWeeksChange: (weeks: number) => void;
  onApply: (start: number, end: number) => void;
  onRandomize: (weeks: number) => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  function applyRecent(days: number) {
    const end = testPeriod.endTime;
    const start = Math.max(testPeriod.startTime, end - days * DAY_MS);
    onApply(start, end);
  }

  const isActivePreset = (days: number) =>
    activeEnd === testPeriod.endTime &&
    activeStart === Math.max(testPeriod.startTime, testPeriod.endTime - days * DAY_MS);
  const isFullActive = activeStart === testPeriod.startTime && activeEnd === testPeriod.endTime;

  return (
    <div className="flex flex-col gap-2">
      <Label className="text-xs text-muted-foreground">Period</Label>
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <Button
            key={p.id}
            type="button"
            size="sm"
            variant={isActivePreset(p.days) ? "default" : "outline"}
            onClick={() => applyRecent(p.days)}
            disabled={disabled}
          >
            {p.label}
          </Button>
        ))}
        <Button
          key="full"
          type="button"
          size="sm"
          variant={isFullActive ? "default" : "outline"}
          onClick={() => onApply(testPeriod.startTime, testPeriod.endTime)}
          disabled={disabled}
        >
          Full
        </Button>

        <div className="flex items-center gap-1.5 pl-2 border-l">
          <Select value={String(randomWeeks)} onValueChange={(v) => v && onRandomWeeksChange(Number(v))}>
            <SelectTrigger className="w-28" size="sm">
              <SelectValue>{(value: string) => `${value} week${value === "1" ? "" : "s"}`}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1 week</SelectItem>
              <SelectItem value="2">2 weeks</SelectItem>
              <SelectItem value="3">3 weeks</SelectItem>
              <SelectItem value="4">4 weeks</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onRandomize(randomWeeks)}
            disabled={disabled}
          >
            Random
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {loading ? "Running…" : `${formatDate(activeStart)} → ${formatDate(activeEnd)}`}
      </p>
    </div>
  );
}
