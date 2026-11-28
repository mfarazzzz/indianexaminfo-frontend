import { NextResponse } from "next/server";
import { getNavigationTrees } from "@/services/navigationService";

export const runtime = "edge";
export const revalidate = 1800;

export async function GET() {
  try {
    const trees = await getNavigationTrees();
    return NextResponse.json(trees, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=300" },
    });
  } catch (error) {
    console.error("[navigation] GET /api/navigation failed:", error);
    return NextResponse.json({ error: "Navigation could not be loaded." }, { status: 503 });
  }
}
