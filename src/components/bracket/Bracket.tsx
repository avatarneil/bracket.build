"use client";

import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBracket } from "@/contexts/BracketContext";
import { cn } from "@/lib/utils";
import { ConferenceBracket } from "./ConferenceBracket";
import { SuperBowl } from "./SuperBowl";

interface BracketProps {
  showUserName?: boolean;
}

function ConferenceRounds({ conference }: { conference: "AFC" | "NFC" }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    return () => observer.disconnect();
  }, [updateScrollState]);

  return (
    <section data-conference={conference} className="min-w-0">
      <div
        className={cn(
          "flex min-h-11 items-center justify-between",
          conference === "NFC" && "2xl:flex-row-reverse",
        )}
      >
        <h3
          className={cn(
            "border-l-4 pl-2 text-lg font-bold",
            conference === "AFC" ? "border-red-500" : "border-blue-500",
          )}
        >
          {conference}
        </h3>
        {(canScrollLeft || canScrollRight) && (
          <div className="flex">
            {(["left", "right"] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                aria-label={`Scroll ${conference} rounds ${direction}`}
                disabled={direction === "left" ? !canScrollLeft : !canScrollRight}
                onClick={() => {
                  const el = scrollRef.current;
                  if (el)
                    el.scrollBy({ left: el.clientWidth * (direction === "left" ? -0.7 : 0.7) });
                }}
                className="flex size-11 touch-manipulation items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30"
              >
                {direction === "left" ? (
                  <ChevronLeft aria-hidden="true" />
                ) : (
                  <ChevronRight aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        className="scrollbar-hide overflow-x-auto touch-manipulation overscroll-x-contain p-2 motion-safe:scroll-smooth [&_*]:touch-manipulation"
      >
        <ConferenceBracket conference={conference} />
      </div>
    </section>
  );
}

export function Bracket({ showUserName = true }: BracketProps) {
  const { bracket } = useBracket();

  return (
    <div
      data-testid="bracket"
      className="mx-auto flex w-full max-w-[49rem] flex-col items-center gap-3 bg-black pt-4 2xl:max-w-[100rem]"
    >
      {/* Header */}
      {showUserName && bracket.userName && (
        <div className="max-w-full break-words text-center">
          <h2 className="text-base font-semibold text-white sm:text-lg md:text-xl">
            {bracket.userName}&apos;s Bracket
          </h2>
          {bracket.name && (
            <h3 className="text-xs text-gray-500 sm:text-sm md:text-base">{bracket.name}</h3>
          )}
          {bracket.subtitle && (
            <p className="mt-1 text-xs italic text-gray-500 sm:text-sm">{bracket.subtitle}</p>
          )}
        </div>
      )}

      {/* Main Bracket Layout
            Mobile (< md): Vertical stack (AFC, NFC, Super Bowl) - each bracket scrolls horizontally left-to-right
            Tablet/Medium Desktop (md to 2xl): Vertical stack with more spacing and larger elements
            Wide Desktop (2xl+): Horizontal (AFC | Super Bowl | NFC) - traditional bracket layout meeting in middle
        */}
      <div className="flex w-full flex-col gap-4 sm:gap-6 md:gap-8 2xl:grid 2xl:grid-cols-[1fr_auto_1fr] 2xl:items-start 2xl:gap-3">
        {/* AFC Bracket */}
        <ConferenceRounds conference="AFC" />

        {/* Super Bowl - Between conferences on desktop, after both on mobile */}
        <div className="order-last flex justify-center 2xl:order-none 2xl:self-center">
          <SuperBowl />
        </div>

        {/* NFC Bracket */}
        <ConferenceRounds conference="NFC" />
      </div>

      {/* Completion status - hidden on mobile since MobileActionBar shows it prominently */}
      {bracket.isComplete && (
        <div className="mt-2 hidden items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 py-2 text-center text-sm font-bold uppercase tracking-wider text-white 2xl:flex">
          <Trophy className="h-4 w-4" />
          Bracket Complete
        </div>
      )}
    </div>
  );
}
