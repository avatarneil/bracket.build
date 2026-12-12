import { ArrowRight } from "lucide-react";
import type { FieldPosition, SeededTeam } from "@/types";
import { cn } from "@/lib/utils";

interface LiveFieldPositionProps {
  fieldPosition: FieldPosition | null;
  homeTeam: SeededTeam;
  awayTeam: SeededTeam;
  lastPlay: string | null;
  layout?: "panel" | "mobile";
  status?: "ready" | "loading" | "unavailable";
}

function teamLabel(team: SeededTeam) {
  return team.abbreviation || (team.id.startsWith("cfb-") ? team.city : team.id);
}

export function LiveFieldPosition({
  fieldPosition,
  homeTeam,
  awayTeam,
  lastPlay,
  layout = "panel",
  status = "ready",
}: LiveFieldPositionProps) {
  const offense = [awayTeam, homeTeam].find((team) => team.id === fieldPosition?.possessionTeamId);
  const defense = offense === awayTeam ? homeTeam : awayTeam;
  const remaining = fieldPosition?.yardsToEndzone ?? 0;
  const ball = 100 - remaining;
  const goal = fieldPosition && fieldPosition.distance >= remaining;
  const target = Math.min(100, ball + (fieldPosition?.distance ?? 0));
  const spot =
    ball === 50
      ? "Midfield"
      : `${offense ? teamLabel(ball < 50 ? offense : defense) : ball < 50 ? "Own" : "Opp"} ${Math.min(ball, remaining)}`;
  const down =
    fieldPosition &&
    `${["", "1st", "2nd", "3rd", "4th"][fieldPosition.down]} & ${goal ? "Goal" : fieldPosition.distance}`;
  const empty =
    status === "loading"
      ? "Loading field position…"
      : status === "unavailable"
        ? "Field position unavailable"
        : "Between drives";

  return (
    <section
      data-testid="live-field-position"
      aria-label="Field position"
      className={cn(
        "flex shrink-0 flex-col gap-2 px-3 pb-3 sm:px-5",
        layout === "mobile" && "h-[27dvh] min-h-40 max-h-60",
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-2 text-sm font-semibold tabular-nums">
        {fieldPosition ? (
          <>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-zinc-300">{offense?.name ?? "Possession"}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-zinc-400" />
              <span className="shrink-0">{down}</span>
            </div>
            <span className="shrink-0 text-xs text-zinc-300">
              {remaining <= 20 && <span className="mr-2 text-red-300">Red zone</span>}
              {spot}
            </span>
          </>
        ) : (
          <span className="text-zinc-300">{empty}</span>
        )}
      </div>

      <div
        role="img"
        aria-label={
          fieldPosition
            ? `${offense?.name ?? "Offense"} moving right, ${down} at ${spot}, ${remaining} yards from the end zone. White marks the line of scrimmage. Yellow marks the ${goal ? "goal line" : "first down"}.`
            : empty
        }
        className={cn(
          "relative overflow-hidden rounded-md border border-white/25 bg-[#113b2e]",
          layout === "mobile" ? "min-h-0 flex-1" : "h-36",
        )}
      >
        {/* Ten yards for each end zone, with all markers relative to the playable 100. */}
        <div className="absolute inset-y-0 inset-x-[8.3333%] border-x-2 border-white/80 bg-[#18513d]">
          {Array.from({ length: 19 }, (_, i) => (i + 1) * 5).map((yard) => (
            <div
              key={yard}
              style={{ left: `${yard}%` }}
              className={cn(
                "absolute inset-y-0 border-l",
                yard % 10 ? "border-white/15" : "border-white/40",
              )}
            >
              {yard % 10 === 0 && (
                <div className="absolute inset-y-1 flex -translate-x-1/2 flex-col justify-between text-[10px] font-semibold tabular-nums text-white/85 sm:text-xs">
                  <span className="rotate-180 bg-[#18513d]">{Math.min(yard, 100 - yard)}</span>
                  <span className="bg-[#18513d]">{Math.min(yard, 100 - yard)}</span>
                </div>
              )}
            </div>
          ))}
          {[40, 60].map((top) => (
            <div
              key={top}
              className="absolute inset-x-0 h-1 -translate-y-1/2"
              style={{
                top: `${top}%`,
                backgroundImage:
                  "repeating-linear-gradient(to right, #ffffff6b 0 1px, transparent 1px 1%)",
              }}
            />
          ))}
          {fieldPosition && (
            <>
              <div
                className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-amber-300"
                style={{ left: `${target}%` }}
              />
              <div
                className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white"
                style={{ left: `${ball}%` }}
              >
                <svg
                  viewBox="0 0 28 18"
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 w-6 -translate-x-1/2 -translate-y-1/2 -rotate-[25deg] drop-shadow-md"
                >
                  <path
                    d="M1 9Q14 -7 27 9Q14 25 1 9Z"
                    fill="#813d21"
                    stroke="white"
                    strokeWidth="1.8"
                  />
                  <path d="M8 9h12m-9-2v4m3-4v4m3-4v4" stroke="white" strokeWidth="1.4" />
                </svg>
              </div>
            </>
          )}
        </div>
        {offense &&
          [offense, defense].map((team, i) => (
            <span
              key={team.id}
              className={cn(
                "absolute inset-y-0 flex w-1/12 items-center justify-center text-xs font-bold tracking-widest text-white/85",
                i ? "right-0" : "left-0 rotate-180",
              )}
            >
              <span className="truncate [writing-mode:vertical-rl]">{teamLabel(team)}</span>
            </span>
          ))}
        {!fieldPosition && (
          <div className="absolute inset-0 grid place-items-center bg-black/50 px-6 text-center text-xs font-medium text-white">
            {status === "ready" ? "Field position will update on the next drive" : null}
          </div>
        )}
      </div>
      {lastPlay && (
        <p
          className={cn(
            "text-xs leading-4 text-zinc-300",
            layout === "mobile" ? "line-clamp-2 shrink-0" : "text-sm leading-5",
          )}
        >
          <span className="font-semibold text-white">Last play </span>
          {lastPlay}
        </p>
      )}
    </section>
  );
}
