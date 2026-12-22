import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand, mapProbeRunRow } from "@/lib/geo/mappers";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const limitRaw = Number.parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(100, limitRaw))
      : 20;

    if (!brand) {
      return NextResponse.json({ runs: [] });
    }

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, brand_id, engines_json, status, total_tasks, completed_tasks,
                visibility_score, mention_rate, top1_rate, sentiment_positive_rate, created_at, completed_at
         FROM probe_runs
         WHERE brand_id = ? AND user_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(brand.id, user.id, limit) as Parameters<typeof mapProbeRunRow>[0][];

    return NextResponse.json({ runs: rows.map(mapProbeRunRow) });
  } catch (err) {
    return jsonError(err);
  }
}
