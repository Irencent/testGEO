import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { runArenaBattle } from "@/lib/geo/v2-arena";
import type { ArenaSession, KnowledgeFact } from "@/types/geo";

const arenaRunSchema = z.object({
  brand_id: z.string().trim().optional(),
  query_text: z.string().trim().min(2, "请输入需要 PK 的商业提问").max(300),
  engines: z.array(z.string().trim()).min(1).max(7).optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = arenaRunSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "竞技场参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案后再启动 PK 竞技场", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const db = getDb();
    const rawFacts = db
      .prepare(
        `SELECT id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at, updated_at
         FROM knowledge_facts WHERE user_id = ? AND brand_id = ?`
      )
      .all(user.id, brand.id) as Array<Omit<KnowledgeFact, "verified"> & { verified: number }>;

    const facts: KnowledgeFact[] = rawFacts.map((f) => ({
      ...f,
      verified: Boolean(f.verified),
    }));

    const engines = parsed.data.engines ?? [
      "deepseek",
      "doubao",
      "yuanbao",
      "kimi",
      "qwen",
    ];

    const battle = await runArenaBattle({
      userId: user.id,
      brand,
      queryText: parsed.data.query_text,
      engines,
      facts,
    });

    const id = `arn_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO arena_sessions
        (id, user_id, brand_id, query_text, engines_json, results_json, judge_analysis_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      brand.id,
      parsed.data.query_text,
      JSON.stringify(battle.engines),
      JSON.stringify(battle.results),
      JSON.stringify(battle.judge_analysis),
      now
    );

    const session: ArenaSession = {
      id,
      user_id: user.id,
      brand_id: brand.id,
      query_text: parsed.data.query_text,
      engines: battle.engines,
      results: battle.results,
      judge_analysis: battle.judge_analysis,
      created_at: now,
    };

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
