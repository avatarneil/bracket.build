import { getContrastSafeColor } from "@/lib/utils";

interface MomentumIndicatorProps {
  homeWinPct: number;
  awayColor: string;
  homeColor: string;
  awayTeamName: string;
  homeTeamName: string;
}

export function MomentumIndicator({
  homeWinPct,
  awayColor,
  homeColor,
  awayTeamName,
  homeTeamName,
}: MomentumIndicatorProps) {
  const home = Math.round(homeWinPct);
  const away = 100 - home;
  return (
    <div
      role="img"
      aria-label={`Win probability: ${awayTeamName} ${away}%, ${homeTeamName} ${home}%`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm tabular-nums">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate">{awayTeamName}</span>{" "}
          <strong className="text-lg">{away}%</strong>
        </div>
        <div className="flex min-w-0 items-baseline gap-2">
          <strong className="text-lg">{home}%</strong>{" "}
          <span className="truncate">{homeTeamName}</span>
        </div>
      </div>
      <div className="flex h-2 overflow-hidden rounded-sm">
        <div style={{ width: `${away}%`, backgroundColor: getContrastSafeColor(awayColor) }} />
        <div
          style={{ width: `${home}%`, backgroundColor: getContrastSafeColor(homeColor) }}
          className={home && away ? "border-l-2 border-zinc-900" : undefined}
        />
      </div>
    </div>
  );
}
