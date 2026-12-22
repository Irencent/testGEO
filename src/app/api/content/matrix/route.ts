import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { generateContentMatrix } from "@/lib/geo/v2-content";

const matrixSchema = z.object({
  brand_id: z.string().trim().optional(),
  target_prompt: z.string().trim().min(2, "请输入核心目标提问或议题").max(300),
  channels: z.array(z.string().trim().min(1)).max(6).optional().default([
    "知乎",
    "36Kr",
    "小红书",
    "CSDN",
    "微信公众号",
    "官网专栏",
  ]),
  key_facts: z.array(z.string().trim().min(1)).optional().default([]),
  save: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = matrixSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "矩阵生成参数无效",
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
    let keyFacts = parsed.data.key_facts;
    if (keyFacts.length === 0) {
      const dbFacts = db
        .prepare(
          `SELECT title, content FROM knowledge_facts WHERE user_id = ? AND brand_id = ? ORDER BY verified DESC LIMIT 4`
        )
        .all(user.id, brand.id) as Array<{ title: string; content: string }>;
      keyFacts = dbFacts.map((f) => `${f.title}：${f.content.slice(0, 80)}`);
    }

    const { items, mode } = await generateContentMatrix({
      userId: user.id,
      brand,
      targetPrompt: parsed.data.target_prompt,
      channels: parsed.data.channels,
      keyFacts,
    });

    let savedCount = 0;
    if (parsed.data.save) {
      const now = new Date().toISOString();
      const stmt = db.prepare(
        `INSERT INTO geo_contents
          (id, user_id, brand_id, title, content_type, target_channel, target_prompt,
           body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`
      );
      for (const item of items) {
        const id = `cnt_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
        stmt.run(
          id,
          user.id,
          brand.id,
          item.title,
          item.content_type,
          item.channel,
          parsed.data.target_prompt,
          item.body_markdown,
          item.geo_score,
          JSON.stringify(item.score_breakdown),
          item.schema_json ? JSON.stringify(item.schema_json) : null,
          now,
          now
        );
        item.content_id = id;
        savedCount++;
      }
    }

    return NextResponse.json({
      items,
      saved_count: savedCount,
      mode,
    });
  } catch (err) {
    return jsonError(err);
  }
}
