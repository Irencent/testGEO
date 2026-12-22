import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapBrandRow } from "@/lib/geo/mappers";
import { extractDomain } from "@/lib/utils";

const competitorSchema = z.object({
  name: z.string().trim().min(1, "竞品名称不能为空").max(80),
  domain: z.string().trim().max(200).optional().default(""),
  aliases: z.array(z.string().trim().min(1)).optional().default([]),
});

const createBrandSchema = z.object({
  name: z.string().trim().min(1, "请输入品牌名称").max(100),
  aliases: z.array(z.string().trim().min(1)).optional().default([]),
  domain: z.string().trim().max(200).optional().default(""),
  industry: z.string().trim().max(100).optional().default(""),
  description: z.string().trim().max(1000).optional().default(""),
  competitors: z.array(competitorSchema).optional().default([]),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands
         WHERE user_id = ?
         ORDER BY created_at ASC`
      )
      .all(user.id) as Parameters<typeof mapBrandRow>[0][];

    return NextResponse.json({
      brands: rows.map(mapBrandRow),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = createBrandSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "品牌参数校验失败",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const id = `brd_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const now = new Date().toISOString();
    const cleanDomain = parsed.data.domain ? extractDomain(parsed.data.domain) : "";

    const db = getDb();
    db.prepare(
      `INSERT INTO brands
        (id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      parsed.data.name,
      JSON.stringify(parsed.data.aliases),
      cleanDomain,
      parsed.data.industry,
      parsed.data.description,
      JSON.stringify(parsed.data.competitors),
      now
    );

    const row = db
      .prepare(
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands WHERE id = ?`
      )
      .get(id) as Parameters<typeof mapBrandRow>[0];

    return NextResponse.json({ brand: mapBrandRow(row) }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
