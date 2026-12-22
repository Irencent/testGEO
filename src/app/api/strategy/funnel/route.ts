import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { computeFunnelAnalysis } from "@/lib/geo/v2-strategy";
import type { IntentType } from "@/types/geo";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const daysRaw = Number.parseInt(searchParams.get("days") || "7", 10);
    const days = Number.isFinite(daysRaw) ? Math.max(1, Math.min(90, daysRaw)) : 7;

    if (!brand) {
      return NextResponse.json({
        brand_id: "",
        brand_name: "",
        overall_health_score: 0,
        stages: [],
        top_leak_stage: null,
        summary: "请先创建品牌档案后查看意图漏斗。",
        action_plan: [],
      });
    }

    const since = new Date();
    since.setUTCDate(since.getUTCDate() - days);

    const db = getDb();
    const prompts = db
      .prepare(`SELECT id, intent_type, query_text FROM prompts WHERE brand_id = ?`)
      .all(brand.id) as Array<{ id: string; intent_type: IntentType; query_text: string }>;

    let results = db
      .prepare(
        `SELECT prompt_id, brand_mentioned, mention_rank, sentiment
         FROM probe_results
         WHERE brand_id = ? AND created_at >= ?`
      )
      .all(brand.id, since.toISOString()) as Array<{
      prompt_id: string;
      brand_mentioned: number;
      mention_rank: number | null;
      sentiment: string;
    }>;

    if (results.length === 0) {
      results = db
        .prepare(
          `SELECT prompt_id, brand_mentioned, mention_rank, sentiment
           FROM probe_results WHERE brand_id = ? ORDER BY created_at DESC LIMIT 300`
        )
        .all(brand.id) as typeof results;
    }

    const funnel = computeFunnelAnalysis({ brand, prompts, results });
    return NextResponse.json(funnel);
  } catch (err) {
    return jsonError(err);
  }
}
