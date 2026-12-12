"use client";

import { cn, getContrastSafeColor } from "@/lib/utils";

interface StatBarProps {
  label: string;
  awayValue: number | string;
  homeValue: number | string;
  awayColor: string;
  homeColor: string;
  /** If true, lower value is better (e.g., turnovers) */
  reversed?: boolean;
  /** Format for display (e.g., "yards", "time") */
  format?: "number" | "time" | "efficiency";
}

export function StatBar({
  label,
  awayValue,
  homeValue,
  awayColor,
  homeColor,
  reversed = false,
  format = "number",
}: StatBarProps) {
  // Parse values for comparison
  const parseValue = (val: number | string): number => {
    if (typeof val === "number") return val;
    // Handle time format "MM:SS"
    if (format === "time" && val.includes(":")) {
      const [mins, secs] = val.split(":").map(Number);
      return mins * 60 + secs;
    }
    // Handle efficiency format "X-Y" -> percentage
    if (format === "efficiency" && val.includes("-")) {
      const [made, total] = val.split("-").map(Number);
      return total > 0 ? (made / total) * 100 : 0;
    }
    return Number.parseInt(String(val), 10) || 0;
  };

  const awayNum = parseValue(awayValue);
  const homeNum = parseValue(homeValue);
  const scale = format === "efficiency" ? 100 : Math.max(awayNum, homeNum, 1);
  const leading = (a: number, b: number) => (reversed ? a < b : a > b);
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 text-sm tabular-nums text-zinc-300">
        <div className={cn(leading(awayNum, homeNum) && "font-bold text-white")}>{awayValue}</div>
        <span className="text-center text-xs font-medium sm:text-sm">{label}</span>
        <div className={cn("text-right", leading(homeNum, awayNum) && "font-bold text-white")}>
          {homeValue}
        </div>
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-1">
        {[awayNum, homeNum].map((value, i) => (
          <div key={i} className="h-1.5 overflow-hidden rounded-sm bg-white/10">
            <div
              className={cn("h-full", !i && "ml-auto")}
              style={{
                width: `${(Math.max(0, value) / scale) * 100}%`,
                backgroundColor: getContrastSafeColor(i ? homeColor : awayColor),
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
