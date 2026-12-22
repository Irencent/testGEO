import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { safeJsonParse } from "@/lib/utils";
import type { ArenaEngineResult, ArenaJudgeAnalysis, ArenaSession } from "@/types/geo";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const limitRaw = Number.parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(50, limitRaw)) : 20;

    if (!brand) {
      return NextResponse.json({ sessions: [] });
    }

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, brand_id, query_text, engines_json, results_json, judge_analysis_json, created_at
         FROM arena_sessions
         WHERE user_id = ? AND brand_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(user.id, brand.id, limit) as Array<{
      id: string;
      user_id: string;
      brand_id: string;
      query_text: string;
      engines_json: string;
      results_json: string;
      judge_analysis_json: string | null;
      created_at: string;
    }>;

    const sessions: ArenaSession[] = rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      brand_id: r.brand_id,
      query_text: r.query_text,
      engines: safeJsonParse<string[]>(r.engines_json, []),
      results: safeJsonParse<ArenaEngineResult[]>(r.results_json, []),
      judge_analysis: r.judge_analysis_json
        ? safeJsonParse<ArenaJudgeAnalysis | null>(r.judge_analysis_json, null)
        : null,
      created_at: r.created_at,
    }));

    return NextResponse.json({ sessions });
  } catch (err) {
    return jsonError(err);
  }
}
