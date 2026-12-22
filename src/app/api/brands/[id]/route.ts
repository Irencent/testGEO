import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapBrandRow } from "@/lib/geo/mappers";
import { extractDomain } from "@/lib/utils";

const competitorSchema = z.object({
  name: z.string().trim().min(1).max(80),
  domain: z.string().trim().max(200).optional(),
  aliases: z.array(z.string().trim().min(1)).optional(),
});

const updateBrandSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  aliases: z.array(z.string().trim().min(1)).optional(),
  domain: z.string().trim().max(200).optional(),
  industry: z.string().trim().max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  competitors: z.array(competitorSchema).optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as Parameters<typeof mapBrandRow>[0] | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "品牌不存在或无权访问", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ brand: mapBrandRow(row) });
  } catch (err) {
    return jsonError(err);
  }
}

async function handleUpdate(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = updateBrandSchema.safeParse(body);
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
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as Parameters<typeof mapBrandRow>[0] | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "品牌不存在或无权修改", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const current = mapBrandRow(existing);
    const nextName = parsed.data.name ?? current.name;
    const nextAliases = parsed.data.aliases ?? current.aliases;
    const nextDomain =
      parsed.data.domain !== undefined
        ? parsed.data.domain
          ? extractDomain(parsed.data.domain)
          : ""
        : current.domain;
    const nextIndustry = parsed.data.industry ?? current.industry;
    const nextDescription = parsed.data.description ?? current.description;
    const nextCompetitors = parsed.data.competitors ?? current.competitors;

    db.prepare(
      `UPDATE brands
       SET name = ?, aliases_json = ?, domain = ?, industry = ?, description = ?, competitors_json = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextName,
      JSON.stringify(nextAliases),
      nextDomain,
      nextIndustry,
      nextDescription,
      JSON.stringify(nextCompetitors),
      id,
      user.id
    );

    const updated = db
      .prepare(
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands WHERE id = ?`
      )
      .get(id) as Parameters<typeof mapBrandRow>[0];

    return NextResponse.json({ brand: mapBrandRow(updated) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  return handleUpdate(req, context);
}

export async function PUT(req: Request, context: RouteContext) {
  return handleUpdate(req, context);
}

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();

    const result = db
      .prepare(`DELETE FROM brands WHERE id = ? AND user_id = ?`)
      .run(id, user.id);

    if (result.changes === 0) {
      return NextResponse.json(
        { error: "品牌不存在或无权删除", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
