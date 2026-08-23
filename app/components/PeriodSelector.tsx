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
  { id: "1w", label: "Τελευταία εβδομάδα", days: 7 },
  { id: "2w", label: "Τελευταίες 2 εβδομάδες", days: 14 },
  { id: "1m", label: "Τελευταίος μήνας", days: 30 },
  { id: "2m", label: "Τελευταίοι 2 μήνες", days: 60 },
  { id: "3m", label: "Τελευταίοι 3 μήνες", days: 90 },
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
      <Label className="text-xs text-muted-foreground">Περίοδος</Label>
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
          Όλη η περίοδος
        </Button>

        <div className="flex items-center gap-1.5 pl-2 border-l">
          <Select value={String(randomWeeks)} onValueChange={(v) => v && onRandomWeeksChange(Number(v))}>
            <SelectTrigger className="w-28" size="sm">
              <SelectValue>{(value: string) => `${value} εβδ.`}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1 εβδομάδα</SelectItem>
              <SelectItem value="2">2 εβδομάδες</SelectItem>
              <SelectItem value="3">3 εβδομάδες</SelectItem>
              <SelectItem value="4">4 εβδομάδες</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onRandomize(randomWeeks)}
            disabled={disabled}
          >
            Τυχαία
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {loading ? "Τρέχει…" : `${formatDate(activeStart)} → ${formatDate(activeEnd)}`}
      </p>
    </div>
  );
}
