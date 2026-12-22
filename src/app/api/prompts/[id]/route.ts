import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapPromptRow } from "@/lib/geo/mappers";

const patchPromptSchema = z.object({
  query_text: z.string().trim().min(2).max(260).optional(),
  intent_type: z
    .enum(["brand", "comparison", "recommendation", "problem", "review"])
    .optional(),
  category: z.string().trim().max(50).optional(),
  is_active: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchPromptSchema.safeParse(body);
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
        `SELECT p.id, p.brand_id, p.query_text, p.intent_type, p.category, p.is_active, p.created_at
         FROM prompts p
         JOIN brands b ON b.id = p.brand_id
         WHERE p.id = ? AND b.user_id = ?`
      )
      .get(id, user.id) as Parameters<typeof mapPromptRow>[0] | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "提示词不存在或无权修改", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const nextText = parsed.data.query_text ?? existing.query_text;
    const nextIntent = parsed.data.intent_type ?? existing.intent_type;
    const nextCategory = parsed.data.category ?? existing.category;
    const nextActive =
      parsed.data.is_active !== undefined
        ? parsed.data.is_active
          ? 1
          : 0
        : existing.is_active;

    db.prepare(
      `UPDATE prompts
       SET query_text = ?, intent_type = ?, category = ?, is_active = ?
       WHERE id = ?`
    ).run(nextText, nextIntent, nextCategory, nextActive, id);

    const updated = db
      .prepare(
        `SELECT id, brand_id, query_text, intent_type, category, is_active, created_at
         FROM prompts WHERE id = ?`
      )
      .get(id) as Parameters<typeof mapPromptRow>[0];

    return NextResponse.json({ prompt: mapPromptRow(updated) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();

    const row = db
      .prepare(
        `SELECT p.id FROM prompts p
         JOIN brands b ON b.id = p.brand_id
         WHERE p.id = ? AND b.user_id = ?`
      )
      .get(id, user.id) as { id: string } | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "提示词不存在或无权删除", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    db.prepare(`DELETE FROM prompts WHERE id = ?`).run(id);
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
