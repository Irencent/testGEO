import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { scoreGeoContent } from "@/lib/geo/content-engine";
import { getUserBrand, mapContentRow } from "@/lib/geo/mappers";

const patchContentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content_type: z
    .enum(["qa", "comparison", "whitepaper", "review", "press"])
    .optional(),
  target_channel: z.string().trim().max(80).optional(),
  target_prompt: z.string().trim().max(300).optional(),
  body_markdown: z.string().min(1).optional(),
  status: z.enum(["draft", "ready", "published"]).optional(),
  schema_json: z.record(z.string(), z.unknown()).nullable().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, user_id, brand_id, title, content_type, target_channel, target_prompt,
                body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at
         FROM geo_contents
         WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as Parameters<typeof mapContentRow>[0] | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "内容不存在或无权访问", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ content: mapContentRow(row) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchContentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "更新参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT id, user_id, brand_id, title, content_type, target_channel, target_prompt,
                body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at
         FROM geo_contents
         WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as Parameters<typeof mapContentRow>[0] | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "内容不存在或无权修改", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const nextTitle = parsed.data.title ?? existing.title;
    const nextType = parsed.data.content_type ?? existing.content_type;
    const nextChannel = parsed.data.target_channel ?? existing.target_channel;
    const nextPrompt = parsed.data.target_prompt ?? existing.target_prompt;
    const nextBody = parsed.data.body_markdown ?? existing.body_markdown;
    const nextStatus = parsed.data.status ?? existing.status;
    const nextSchemaJson =
      parsed.data.schema_json !== undefined
        ? parsed.data.schema_json
          ? JSON.stringify(parsed.data.schema_json)
          : null
        : existing.schema_json;

    const brand = getUserBrand(user.id, existing.brand_id);
    const score = scoreGeoContent({
      title: nextTitle,
      body_markdown: nextBody,
      brand_name: brand?.name,
      target_prompt: nextPrompt,
    });

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE geo_contents
       SET title = ?, content_type = ?, target_channel = ?, target_prompt = ?,
           body_markdown = ?, geo_score = ?, score_breakdown_json = ?,
           schema_json = ?, status = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextTitle,
      nextType,
      nextChannel,
      nextPrompt,
      nextBody,
      score.geo_score,
      JSON.stringify(score.score_breakdown),
      nextSchemaJson,
      nextStatus,
      now,
      id,
      user.id
    );

    const updated = db
      .prepare(
        `SELECT id, user_id, brand_id, title, content_type, target_channel, target_prompt,
                body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at
         FROM geo_contents WHERE id = ?`
      )
      .get(id) as Parameters<typeof mapContentRow>[0];

    return NextResponse.json({
      content: mapContentRow(updated),
      dimensions: score.dimensions,
      suggestions: score.suggestions,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();

    const result = db
      .prepare(`DELETE FROM geo_contents WHERE id = ? AND user_id = ?`)
      .run(id, user.id);

    if (result.changes === 0) {
      return NextResponse.json(
        { error: "内容不存在或无权删除", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
