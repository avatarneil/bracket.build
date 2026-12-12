"use client";

import { KeyMomentsTimeline } from "./KeyMomentsTimeline";
import { MomentumIndicator } from "./MomentumIndicator";
import { WinProbabilityChart } from "./WinProbabilityChart";
import type { MomentumData } from "@/types";

interface MomentumTabProps {
  momentum: MomentumData | null;
  homeColor: string;
  awayColor: string;
  homeTeamName: string;
  awayTeamName: string;
}

export function MomentumTab({
  momentum,
  homeColor,
  awayColor,
  homeTeamName,
  awayTeamName,
}: MomentumTabProps) {
  if (!momentum) {
    return (
      <div className="py-8 text-center">
        <p className="text-gray-400">Win probability data not available for this game</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Current Win Probability Bar */}
      <div>
        <MomentumIndicator
          homeWinPct={momentum.currentHomeWinPct}
          awayColor={awayColor}
          homeColor={homeColor}
          awayTeamName={awayTeamName}
          homeTeamName={homeTeamName}
        />
      </div>

      {/* Win Probability Chart */}
      <div>
        <h3 className="mb-1 text-sm font-semibold">Win Probability Over Time</h3>
        <WinProbabilityChart
          data={momentum.winProbability}
          homeColor={homeColor}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
        />
      </div>

      {/* Key Moments Timeline */}
      <KeyMomentsTimeline
        moments={momentum.keyMoments}
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
      />
    </div>
  );
}
