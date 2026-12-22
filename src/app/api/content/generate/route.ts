import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkContentQuota,
  incrementContentUsage,
  jsonError,
  requireUser,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateGeoContent } from "@/lib/geo/content-engine";
import { getUserBrand, mapContentRow } from "@/lib/geo/mappers";

const generateSchema = z.object({
  brand_id: z.string().trim().optional(),
  content_type: z
    .enum(["qa", "comparison", "whitepaper", "review", "press"])
    .optional()
    .default("qa"),
  target_channel: z.string().trim().max(80).optional().default("知乎"),
  target_prompt: z.string().trim().max(300).optional().default(""),
  key_facts: z.array(z.string().trim().min(1)).optional().default([]),
  save: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "内容生成参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案后再生成 GEO 内容", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const quotaCheck = checkContentQuota(user.id, 1);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error: `当前套餐 GEO 内容生成配额已满（${quotaCheck.used}/${quotaCheck.limit}），请升级套餐后继续生成。`,
          code: "QUOTA_EXCEEDED",
          details: {
            resource: "contents",
            used: quotaCheck.used,
            limit: quotaCheck.limit,
            required: 1,
          },
        },
        { status: 402 }
      );
    }

    const generated = await generateGeoContent({
      userId: user.id,
      brand,
      content_type: parsed.data.content_type,
      target_channel: parsed.data.target_channel,
      target_prompt: parsed.data.target_prompt,
      key_facts: parsed.data.key_facts,
    });

    const now = new Date().toISOString();
    const id = `cnt_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;

    if (parsed.data.save) {
      const db = getDb();
      db.prepare(
        `INSERT INTO geo_contents
          (id, user_id, brand_id, title, content_type, target_channel, target_prompt,
           body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`
      ).run(
        id,
        user.id,
        brand.id,
        generated.title,
        parsed.data.content_type,
        parsed.data.target_channel,
        parsed.data.target_prompt,
        generated.body_markdown,
        generated.score.geo_score,
        JSON.stringify(generated.score.score_breakdown),
        JSON.stringify(generated.schema_json),
        now,
        now
      );

      incrementContentUsage(user.id, 1);

      const saved = db
        .prepare(
          `SELECT id, user_id, brand_id, title, content_type, target_channel, target_prompt,
                  body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at
           FROM geo_contents WHERE id = ?`
        )
        .get(id) as Parameters<typeof mapContentRow>[0];

      const updatedQuota = checkContentQuota(user.id, 0);
      return NextResponse.json(
        {
          content: mapContentRow(saved),
          dimensions: generated.score.dimensions,
          suggestions: generated.score.suggestions,
          mode: generated.mode,
          quota: {
            used: updatedQuota.used,
            limit: updatedQuota.limit,
            remaining: updatedQuota.remaining,
          },
        },
        { status: 201 }
      );
    }

    return NextResponse.json({
      content: {
        id,
        user_id: user.id,
        brand_id: brand.id,
        title: generated.title,
        content_type: parsed.data.content_type,
        target_channel: parsed.data.target_channel,
        target_prompt: parsed.data.target_prompt,
        body_markdown: generated.body_markdown,
        geo_score: generated.score.geo_score,
        score_breakdown: generated.score.score_breakdown,
        schema_json: generated.schema_json,
        status: "draft",
        created_at: now,
        updated_at: now,
      },
      dimensions: generated.score.dimensions,
      suggestions: generated.score.suggestions,
      mode: generated.mode,
      quota: {
        used: quotaCheck.used,
        limit: quotaCheck.limit,
        remaining: quotaCheck.remaining,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
