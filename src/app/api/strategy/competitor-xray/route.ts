import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { generateCompetitorXray } from "@/lib/geo/v2-strategy";
import type { Citation, StrategyReport } from "@/types/geo";

const xraySchema = z.object({
  brand_id: z.string().trim().optional(),
  competitor_name: z.string().trim().min(1, "请选择或输入竞品名称").max(100),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = xraySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "竞品拆解参数无效",
          code: "VALIDATION_ERROR",
        },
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
    const results = db
      .prepare(
        `SELECT r.engine, r.brand_mentioned, r.mention_rank, r.competitor_mentions_json, p.query_text
         FROM probe_results r
         LEFT JOIN prompts p ON p.id = r.prompt_id
         WHERE r.brand_id = ?
         ORDER BY r.created_at DESC
         LIMIT 200`
      )
      .all(brand.id) as Array<{
      engine: string;
      brand_mentioned: number;
      mention_rank: number | null;
      competitor_mentions_json: string;
      query_text?: string;
    }>;

    const citations = db
      .prepare(
        `SELECT id, brand_id, domain, platform_name, authority_tier,
                cite_count, brand_cited_count, competitor_cited_count, sample_url, last_seen_at
         FROM citations WHERE brand_id = ?`
      )
      .all(brand.id) as Citation[];

    const generated = await generateCompetitorXray({
      userId: user.id,
      brand,
      competitorName: parsed.data.competitor_name,
      results,
      citations,
    });

    const id = `rpt_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO strategy_reports
        (id, user_id, brand_id, report_type, target_name, title, summary_markdown, structured_json, created_at)
       VALUES (?, ?, ?, 'competitor_xray', ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      brand.id,
      parsed.data.competitor_name,
      generated.title,
      generated.summary_markdown,
      JSON.stringify(generated.structured),
      now
    );

    const report: StrategyReport = {
      id,
      user_id: user.id,
      brand_id: brand.id,
      report_type: "competitor_xray",
      target_name: parsed.data.competitor_name,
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
