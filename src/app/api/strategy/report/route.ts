import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { computeFunnelAnalysis, generateExecutiveReport } from "@/lib/geo/v2-strategy";
import type { IntentType, StrategyReport } from "@/types/geo";

const reportSchema = z.object({
  brand_id: z.string().trim().optional(),
  report_type: z.enum(["executive", "funnel"]).optional().default("executive"),
  days: z.number().int().min(1).max(90).optional().default(7),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "报告参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const db = getDb();
    const latestRun = db
      .prepare(
        `SELECT visibility_score, mention_rate, top1_rate, sentiment_positive_rate
         FROM probe_runs WHERE user_id = ? AND brand_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(user.id, brand.id) as
      | {
          visibility_score: number;
          mention_rate: number;
          top1_rate: number;
          sentiment_positive_rate: number;
        }
      | undefined;

    const prompts = db
      .prepare(`SELECT id, intent_type, query_text FROM prompts WHERE brand_id = ?`)
      .all(brand.id) as Array<{ id: string; intent_type: IntentType; query_text: string }>;

    const results = db
      .prepare(
        `SELECT prompt_id, brand_mentioned, mention_rank, sentiment
         FROM probe_results WHERE brand_id = ? ORDER BY created_at DESC LIMIT 300`
      )
      .all(brand.id) as Array<{
      prompt_id: string;
      brand_mentioned: number;
      mention_rank: number | null;
      sentiment: string;
    }>;

    const funnel = computeFunnelAnalysis({ brand, prompts, results });

    const openTickets = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM hallucination_tickets WHERE user_id = ? AND brand_id = ? AND status != 'resolved'`
        )
        .get(user.id, brand.id) as { cnt: number }
    ).cnt;

    const factsCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM knowledge_facts WHERE user_id = ? AND brand_id = ?`
        )
        .get(user.id, brand.id) as { cnt: number }
    ).cnt;

    const citationsCount = (
      db
        .prepare(
          `SELECT COALESCE(SUM(cite_count), 0) AS total FROM citations WHERE brand_id = ?`
        )
        .get(brand.id) as { total: number }
    ).total;

    const generated = await generateExecutiveReport({
      userId: user.id,
      brand,
      reportType: parsed.data.report_type,
      visibilityScore: latestRun?.visibility_score ?? 0,
      mentionRate: latestRun?.mention_rate ?? 0,
      top1Rate: latestRun?.top1_rate ?? 0,
      sentimentPosRate: latestRun?.sentiment_positive_rate ?? 0,
      funnel,
      openTickets,
      factsCount,
      citationsCount,
    });

    const id = `rpt_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO strategy_reports
        (id, user_id, brand_id, report_type, target_name, title, summary_markdown, structured_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      brand.id,
      parsed.data.report_type,
      brand.name,
      generated.title,
      generated.summary_markdown,
      JSON.stringify(generated.structured),
      now
    );

    const report: StrategyReport = {
      id,
      user_id: user.id,
      brand_id: brand.id,
      report_type: parsed.data.report_type,
      target_name: brand.name,
      title: generated.title,
      summary_markdown: generated.summary_markdown,
      structured: generated.structured,
      created_at: now,
    };

    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
