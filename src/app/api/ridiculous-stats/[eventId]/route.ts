import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { json } from "@/lib/bracket-api";
import { getAccountSettings } from "@/lib/db/account-settings";
import { fetchGameBoxscore } from "@/lib/espn-boxscore";
import { loadHistoricalComparison } from "@/lib/db/historical-stats";
import { generateFacts } from "@/lib/ridiculous-stats/engine";
import type { RidiculousResponse } from "@/lib/ridiculous-stats/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const rawIndex = new URL(request.url).searchParams.get("index") ?? "0";
  if (!/^\d{1,12}$/.test(eventId) || !/^\d{1,5}$/.test(rawIndex))
    return json({ error: "Invalid game or stat index." }, 400);
  try {
    const { userId } = await auth();
    if (!userId) return json({ error: "Sign in to use ridiculous stats." }, 401);
    if (!(await getAccountSettings(userId)).ridiculousStatsEnabled)
      return json({ error: "Enable ridiculous stats in Settings to use this feature." }, 403);
    const stats = await fetchGameBoxscore(eventId);
    const context = stats.historicalContext;
    const empty = (message: string) =>
      NextResponse.json(
        {
          eventId,
          fact: null,
          count: 0,
          index: 0,
          live: stats.isInProgress,
          asOf: stats.fetchedAt,
          message,
        } satisfies RidiculousResponse,
        { headers: { "Cache-Control": "private, no-store" } },
      );
    if (!context)
      return empty(
        "Ridiculous stats cover NFL regular-season and playoff games from 1999 onward. Try another game.",
      );
    if (context.status === "pre")
      return empty("Game-specific comparisons start after kickoff. Check back once play begins.");
    const { history, imports, target } = await loadHistoricalComparison(
      eventId,
      context.teams.map((t) => t.team),
      context.teams[0].date,
    );
    if (!imports.length) return empty("The historical archive is being prepared. Try again later.");
    // Use a single source for both teams so the winning margin stays consistent.
    let source: "ESPN" | "nflverse" = "ESPN";
    if (context.status === "final") {
      const [home, away] = context.teams.map((team) =>
        target.find(
          (t) =>
            t.team === team.team &&
            t.opponent === team.opponent &&
            t.date === team.date &&
            t.phase === team.phase &&
            t.season === team.season,
        ),
      );
      if (home?.metrics.points != null && away?.metrics.points != null) {
        context.teams[0].metrics = home.metrics;
        context.teams[1].metrics = away.metrics;
        source = "nflverse";
      }
    }
    const facts = generateFacts(
      context,
      history,
      imports.map((i) => i.season),
    );
    if (!facts.length)
      return empty(
        "No unusual comparison yet. Try another game or check back as more stats come in.",
      );
    const index = Number(rawIndex) % facts.length;
    return NextResponse.json(
      {
        eventId,
        fact: facts[index],
        count: facts.length,
        index,
        live: context.status === "live",
        asOf: context.fetchedAt,
        source,
      } satisfies RidiculousResponse,
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Ridiculous stats are temporarily unavailable. Try again." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
