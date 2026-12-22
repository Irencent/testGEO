import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { KnowledgeFact } from "@/types/geo";

const patchFactSchema = z.object({
  category: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  content: z.string().trim().min(1).max(2000).optional(),
  source_url: z.string().trim().max(400).optional(),
  confidence: z.number().min(0).max(1).optional(),
  verified: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchFactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "事实更新参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at
         FROM knowledge_facts WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as
      | (Omit<KnowledgeFact, "verified" | "updated_at"> & { verified: number })
      | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "事实条目不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const nextCategory = parsed.data.category ?? existing.category;
    const nextTitle = parsed.data.title ?? existing.title;
    const nextContent = parsed.data.content ?? existing.content;
    const nextSourceUrl = parsed.data.source_url ?? existing.source_url;
    const nextConfidence = parsed.data.confidence ?? existing.confidence;
    const nextVerified =
      parsed.data.verified !== undefined
        ? parsed.data.verified
        : Boolean(existing.verified);

    db.prepare(
      `UPDATE knowledge_facts
       SET category = ?, title = ?, content = ?, source_url = ?, confidence = ?, verified = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextCategory,
      nextTitle,
      nextContent,
      nextSourceUrl,
      nextConfidence,
      nextVerified ? 1 : 0,
      now,
      id,
      user.id
    );

    const fact: KnowledgeFact = {
      id: existing.id,
      user_id: existing.user_id,
      brand_id: existing.brand_id,
      category: nextCategory,
      title: nextTitle,
      content: nextContent,
      source_url: nextSourceUrl,
      confidence: nextConfidence,
      verified: nextVerified,
      created_at: existing.created_at,
      updated_at: now,
    };

    return NextResponse.json({ fact });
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
      .prepare(`DELETE FROM knowledge_facts WHERE id = ? AND user_id = ?`)
      .run(id, user.id);

    if (result.changes === 0) {
      return NextResponse.json(
        { error: "事实条目不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
