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
import { scoreGeoContent } from "@/lib/geo/content-engine";
import { getUserBrand, mapContentRow } from "@/lib/geo/mappers";

const createContentSchema = z.object({
  brand_id: z.string().trim().optional(),
  title: z.string().trim().min(1, "请输入内容标题").max(200),
  content_type: z
    .enum(["qa", "comparison", "whitepaper", "review", "press"])
    .optional()
    .default("qa"),
  target_channel: z.string().trim().max(80).optional().default("知乎"),
  target_prompt: z.string().trim().max(300).optional().default(""),
  body_markdown: z.string().min(1, "请输入正文内容"),
  status: z.enum(["draft", "ready", "published"]).optional().default("draft"),
  schema_json: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const type = searchParams.get("type");
    const status = searchParams.get("status");

    const quota = checkContentQuota(user.id, 0);
    if (!brand) {
      return NextResponse.json({
        contents: [],
        quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
      });
    }

    const clauses = ["user_id = ?", "brand_id = ?"];
    const args: string[] = [user.id, brand.id];
    if (type && type !== "all") {
      clauses.push("content_type = ?");
      args.push(type);
    }
    if (status && status !== "all") {
      clauses.push("status = ?");
      args.push(status);
    }

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, brand_id, title, content_type, target_channel, target_prompt,
                body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at
         FROM geo_contents
         WHERE ${clauses.join(" AND ")}
         ORDER BY updated_at DESC`
      )
      .all(...args) as Parameters<typeof mapContentRow>[0][];

    return NextResponse.json({
      contents: rows.map(mapContentRow),
      quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = createContentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "内容参数校验失败",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案后再保存内容", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const quotaCheck = checkContentQuota(user.id, 1);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error: `当前套餐 GEO 内容配额已满（${quotaCheck.used}/${quotaCheck.limit}），请升级套餐后继续创作。`,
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

    const score = scoreGeoContent({
      title: parsed.data.title,
      body_markdown: parsed.data.body_markdown,
      brand_name: brand.name,
      target_prompt: parsed.data.target_prompt,
    });

    const id = `cnt_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();
    const db = getDb();
    db.prepare(
      `INSERT INTO geo_contents
        (id, user_id, brand_id, title, content_type, target_channel, target_prompt,
         body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      brand.id,
      parsed.data.title,
      parsed.data.content_type,
      parsed.data.target_channel,
      parsed.data.target_prompt,
      parsed.data.body_markdown,
      score.geo_score,
      JSON.stringify(score.score_breakdown),
      parsed.data.schema_json ? JSON.stringify(parsed.data.schema_json) : null,
      parsed.data.status,
      now,
      now
    );

    incrementContentUsage(user.id, 1);

    const row = db
      .prepare(
        `SELECT id, user_id, brand_id, title, content_type, target_channel, target_prompt,
                body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at
         FROM geo_contents WHERE id = ?`
      )
      .get(id) as Parameters<typeof mapContentRow>[0];

    const updatedQuota = checkContentQuota(user.id, 0);
    return NextResponse.json(
      {
        content: mapContentRow(row),
        quota: {
          used: updatedQuota.used,
          limit: updatedQuota.limit,
          remaining: updatedQuota.remaining,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
