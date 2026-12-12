import { getContrastSafeColor } from "@/lib/utils";
import type { PlayerLeaders, PlayerStatLine } from "@/types";

interface PlayerLeadersCardProps {
  awayLeaders: PlayerLeaders;
  homeLeaders: PlayerLeaders;
  awayTeamName: string;
  homeTeamName: string;
  awayColor: string;
  homeColor: string;
}

function Leader({ player }: { player: PlayerStatLine | null }) {
  if (!player) return <p className="text-xs text-zinc-400">No stats yet</p>;
  return (
    <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
      {player.headshot && (
        <img
          src={player.headshot}
          alt=""
          loading="lazy"
          width={52}
          height={38}
          className="mx-auto h-10 object-contain"
        />
      )}
      <p className="text-sm font-semibold">{player.name}</p>
      <p className="text-xs leading-5 tabular-nums text-zinc-300 sm:text-sm">{player.stats}</p>
    </div>
  );
}

const categories = [
  ["passer", "Passing"],
  ["rusher", "Rushing"],
  ["receiver", "Receiving"],
] as const;

export function PlayerLeadersCard({
  awayLeaders,
  homeLeaders,
  awayTeamName,
  homeTeamName,
  awayColor,
  homeColor,
}: PlayerLeadersCardProps) {
  return (
    <div className="text-center">
      <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
        {[awayTeamName, homeTeamName].map((name, i) => (
          <div
            key={i}
            className="truncate border-b-2 pb-2"
            style={{ borderColor: getContrastSafeColor(i ? homeColor : awayColor) }}
          >
            {name}
          </div>
        ))}
      </div>
      <div className="divide-y divide-white/10">
        {categories.map(([key, label]) => (
          <section key={key} className="py-3">
            <h3 className="mb-2 text-xs font-medium text-zinc-400">{label}</h3>
            <div className="grid grid-cols-2 gap-3">
              <Leader player={awayLeaders[key]} />
              <Leader player={homeLeaders[key]} />
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
