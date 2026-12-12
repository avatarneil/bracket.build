"use client";

import { useBracket } from "@/contexts/BracketContext";
import { cn } from "@/lib/utils";
import type { Conference } from "@/types";
import { Matchup } from "./Matchup";

interface ConferenceBracketProps {
  conference: Conference;
}

export function ConferenceBracket({ conference }: ConferenceBracketProps) {
  const { bracket, selectWinner, clearWinner } = useBracket();
  const confState = conference === "AFC" ? bracket.afc : bracket.nfc;
  const isAFC = conference === "AFC";

  return (
    <div className="w-max">
      {/* Bracket Rounds
          Mobile/Tablet/Medium Desktop: Always left-to-right (flex-row) - Wild Card -> Divisional -> Championship
          Wide Desktop (2xl+): Outside-in layout where Wild Card is on the outer edges, Championship near Super Bowl
          - AFC (left side): Wild Card on far left, Championship on right (near Super Bowl)
          - NFC (right side): Championship on left (near Super Bowl), Wild Card on far right
      */}
      <div
        className={cn(
          "flex items-center gap-3 sm:gap-4 md:gap-5 2xl:gap-3",
          // Mobile/Tablet/Medium Desktop: always left to right (Wild Card -> Championship)
          "flex-row",
          // Wide Desktop (2xl+): AFC stays left-to-right (WC outer, Champ center), NFC reverses (Champ center, WC outer)
          isAFC ? "2xl:flex-row" : "2xl:flex-row-reverse",
        )}
      >
        {/* Wild Card Round - fixed width columns prevent layout shift */}
        <div className="flex w-52 flex-shrink-0 flex-col gap-3 sm:w-56 sm:gap-4 md:w-60 md:gap-5 2xl:w-48 min-[103rem]:w-52">
          <div className="text-center text-xs font-semibold uppercase text-gray-400 md:text-sm">
            Wild Card
          </div>
          {confState.wildCard.map((matchup) => (
            <Matchup
              key={matchup.id}
              matchup={matchup}
              onSelectWinner={selectWinner}
              onClearWinner={clearWinner}
              mobileSize="md"
              desktopSize="md"
            />
          ))}
        </div>

        {/* Divisional Round - fixed width columns prevent layout shift */}
        <div className="flex w-52 flex-shrink-0 flex-col gap-6 sm:w-56 sm:gap-8 md:w-60 md:gap-12 2xl:w-48 min-[103rem]:w-52 2xl:gap-16">
          <div className="text-center text-xs font-semibold uppercase text-gray-400 md:text-sm">
            Divisional
          </div>
          {confState.divisional.map((matchup) => (
            <Matchup
              key={matchup.id}
              matchup={matchup}
              onSelectWinner={selectWinner}
              onClearWinner={clearWinner}
              mobileSize="md"
              desktopSize="md"
            />
          ))}
        </div>

        {/* Conference Championship - fixed width columns prevent layout shift */}
        <div className="flex w-52 flex-shrink-0 flex-col sm:w-56 md:w-60 2xl:w-48 min-[103rem]:w-52">
          <div className="text-center text-xs font-semibold uppercase text-gray-400 md:text-sm">
            {conference} Champ
          </div>
          {confState.championship && (
            <Matchup
              matchup={confState.championship}
              onSelectWinner={selectWinner}
              onClearWinner={clearWinner}
              mobileSize="md"
              desktopSize="md"
            />
          )}
        </div>
      </div>
    </div>
  );
}
