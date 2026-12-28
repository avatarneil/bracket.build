import { NextResponse } from "next/server";
import { fetchPlayoffPicture } from "@/lib/playoff-picture/picture";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await fetchPlayoffPicture(), {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" },
    });
  } catch (error) {
    console.error("Failed to build the playoff picture:", error);
    return NextResponse.json({ error: "Failed to build the playoff picture" }, { status: 502 });
  }
}
