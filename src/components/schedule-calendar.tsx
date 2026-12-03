import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { SchedPay, ScheduleStatus } from "@/lib/schedules";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function ScheduleCalendar({
  pays,
  statuses,
  selectedDay,
  onSelectDay,
}: {
  pays: SchedPay[];
  statuses: Record<string, ScheduleStatus> | undefined;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const first = pays[0] ? new Date(pays[0].at) : new Date();
    return new Date(first.getFullYear(), first.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const byDay = new Map<string, SchedPay[]>();
  for (const p of pays) {
    const k = dayKey(new Date(p.at));
    const arr = byDay.get(k) ?? [];
    arr.push(p);
    byDay.set(k, arr);
  }

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="mt-4 rounded-xl border border-border p-3">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setCursor(new Date(year, month - 1, 1))}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <ChevronLeft size={16} />
        </button>
        <p className="text-sm font-medium">{monthLabel}</p>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setCursor(new Date(year, month + 1, 1))}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
        {cells.map((day, idx) => {
          if (!day) return <span key={`e-${idx}`} />;
          const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const items = byDay.get(key) ?? [];
          const isSelected = selectedDay === key;
          const hasPending = items.some((p) => (statuses?.[p.scheduleId] ?? "pending") === "pending");
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDay(isSelected ? null : key)}
              className={`relative flex h-9 flex-col items-center justify-center rounded-lg text-xs tnum transition-colors ${
                isSelected
                  ? "bg-primary text-primary-foreground"
                  : items.length > 0
                    ? "bg-primary/15 text-foreground hover:bg-primary/25"
                    : "text-muted-foreground hover:bg-secondary"
              }`}
            >
              <span>{day}</span>
              {items.length > 0 && (
                <span
                  className={`mt-0.5 h-1 w-1 rounded-full ${
                    isSelected ? "bg-primary-foreground" : hasPending ? "bg-signal" : "bg-success"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
      {selectedDay && (
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>Showing {selectedDay}</span>
          <button type="button" onClick={() => onSelectDay(null)} className="text-signal">
            Show all
          </button>
        </div>
      )}
    </div>
  );
}