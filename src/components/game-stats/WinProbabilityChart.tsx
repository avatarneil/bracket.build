"use client";

import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WinProbabilityPoint } from "@/types";

import { gamePeriod } from "@/lib/game-period";
import { getContrastSafeColor } from "@/lib/utils";

interface WinProbabilityChartProps {
  data: WinProbabilityPoint[];
  homeColor: string;
  homeTeamName: string;
  awayTeamName: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: WinProbabilityPoint;
  }>;
  homeTeamName: string;
  awayTeamName: string;
}

function CustomTooltip({ active, payload, homeTeamName, awayTeamName }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;

  const data = payload[0].payload;
  const homeWin = data.homeWinPercentage;
  const awayWin = 100 - homeWin;

  return (
    <div className="w-52 rounded-md border border-white/20 bg-zinc-900 p-3 shadow-lg">
      <div className="mb-2 text-xs text-gray-400">
        {gamePeriod(data.quarter)} {data.clock}
      </div>
      {data.playText && (
        <p className="mb-2 line-clamp-3 text-xs leading-relaxed text-zinc-300">{data.playText}</p>
      )}
      <div className="space-y-1 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-400">{awayTeamName}</span>
          <span className="font-bold text-white">{awayWin.toFixed(1)}%</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-400">{homeTeamName}</span>
          <span className="font-bold text-white">{homeWin.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}

export function WinProbabilityChart({
  data,
  homeColor,
  homeTeamName,
  awayTeamName,
}: WinProbabilityChartProps) {
  if (!data.length)
    return <p className="text-sm text-zinc-400">No win probability data available</p>;
  const overtime = data.some((point) => point.quarter > 4);
  const ticks = overtime ? [0, 900, 1800, 2700, 3600] : [0, 900, 1800, 2700];
  const color = getContrastSafeColor(homeColor);
  return (
    <figure>
      <figcaption className="mb-3 text-xs text-zinc-400">Chance to win · {homeTeamName}</figcaption>
      <div className="h-40 min-w-0 sm:h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            accessibilityLayer
            title={`${homeTeamName} win probability by game clock`}
            margin={{ left: 0, right: 12, top: 8, bottom: 0 }}
          >
            <XAxis
              type="number"
              dataKey="secondsElapsed"
              domain={[0, overtime ? "dataMax" : 3600]}
              ticks={ticks}
              tickFormatter={(seconds) => gamePeriod(seconds / 900 + 1)}
              tick={{ fontSize: 11, fill: "#a1a1aa" }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => `${v}%`}
              width={42}
              tick={{ fontSize: 11, fill: "#a1a1aa" }}
              tickLine={false}
              axisLine={false}
            />
            <ReferenceLine y={50} stroke="#a1a1aa" strokeDasharray="4 4" />
            {ticks.slice(1).map((x) => (
              <ReferenceLine key={x} x={x} stroke="#3f3f46" />
            ))}
            <Tooltip
              isAnimationActive={false}
              content={<CustomTooltip homeTeamName={homeTeamName} awayTeamName={awayTeamName} />}
            />
            <Area
              type="linear"
              dataKey="homeWinPercentage"
              stroke={color}
              fill={color}
              fillOpacity={0.14}
              strokeWidth={2.5}
              dot={data.length === 1}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
