"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { gamePeriod } from "@/lib/game-period";
import { cn } from "@/lib/utils";
import type { Drive } from "@/types";

export function ExpandableDrives({ drives }: { drives: Drive[] }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  return (
    <ol className="divide-y divide-white/10">
      {drives
        .slice()
        .reverse()
        .map((drive) => {
          const open = expanded[drive.id] ?? !!drive.isCurrent;
          const result = drive.result === "Touchdown" ? "TD" : drive.result;
          return (
            <li key={drive.id}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setExpanded((previous) => ({ ...previous, [drive.id]: !open }))}
                className="flex min-h-11 w-full touch-manipulation items-center gap-2 py-3 text-left text-sm hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-white sm:gap-3"
              >
                {drive.teamLogo && (
                  <img
                    src={drive.teamLogo}
                    width={28}
                    height={28}
                    alt=""
                    loading="lazy"
                    className="size-7 shrink-0 object-contain"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 font-semibold">
                    {drive.teamAbbr}
                    <span
                      className={cn(
                        "break-words",
                        drive.isCurrent
                          ? "text-amber-300"
                          : drive.isScoring
                            ? "text-emerald-300"
                            : "text-zinc-300",
                      )}
                    >
                      {drive.isCurrent ? "Current drive" : result}
                    </span>
                  </div>
                  <div className="text-xs leading-5 tabular-nums text-zinc-400">
                    {drive.description || `${drive.plays.length} plays`}
                  </div>
                </div>
                <div className="shrink-0 text-xs tabular-nums text-zinc-400">
                  {gamePeriod(drive.startQuarter)} {drive.startClock}
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className={cn("size-4 shrink-0 text-zinc-400", open && "rotate-180")}
                />
              </button>
              {open &&
                (!drive.plays.length ? (
                  <p className="pb-3 text-sm text-zinc-400">
                    Play details unavailable for this drive.
                  </p>
                ) : (
                  <ol className="mb-3 space-y-4 border-l border-zinc-600 pl-3 sm:ml-3 sm:pl-5">
                    {drive.plays
                      .slice()
                      .reverse()
                      .map((play) => (
                        <li key={play.id} className="space-y-1 text-sm leading-5">
                          <div className="flex flex-wrap items-baseline gap-x-3 text-xs font-medium tabular-nums text-zinc-400">
                            {gamePeriod(play.quarter)} {play.clock}
                            {play.down && (
                              <span className="text-zinc-200">
                                {["", "1st", "2nd", "3rd", "4th"][play.down]}
                                {play.distance != null && ` & ${play.distance}`}
                              </span>
                            )}
                            {play.scoreAfter && (
                              <span className="ml-auto text-emerald-300">
                                Score {play.scoreAfter.away} – {play.scoreAfter.home}
                              </span>
                            )}
                          </div>
                          <p className="break-words text-zinc-200">{play.text}</p>
                        </li>
                      ))}
                  </ol>
                ))}
            </li>
          );
        })}
    </ol>
  );
}
