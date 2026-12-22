import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import type { KnowledgeFact } from "@/types/geo";

const createFactSchema = z.object({
  brand_id: z.string().trim().optional(),
  category: z.string().trim().min(1).max(60).optional().default("品牌定位"),
  title: z.string().trim().min(1, "请输入事实标题").max(160),
  content: z.string().trim().min(2, "请输入事实详细描述").max(2000),
  source_url: z.string().trim().max(400).optional().default(""),
  confidence: z.number().min(0).max(1).optional().default(0.9),
  verified: z.boolean().optional().default(false),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const category = searchParams.get("category");
    const verified = searchParams.get("verified");

    if (!brand) {
      return NextResponse.json({ facts: [], categories: [] });
    }

    const db = getDb();
    const allRows = db
      .prepare(
        `SELECT id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at, updated_at
         FROM knowledge_facts
         WHERE user_id = ? AND brand_id = ?
         ORDER BY verified DESC, updated_at DESC`
      )
      .all(user.id, brand.id) as Array<Omit<KnowledgeFact, "verified"> & { verified: number }>;

    const categories = Array.from(new Set(allRows.map((r) => r.category)));
    const filtered = allRows
      .filter((r) => {
        if (category && category !== "all" && r.category !== category) return false;
        if (verified === "true" && !r.verified) return false;
        if (verified === "false" && r.verified) return false;
        return true;
      })
      .map((r) => ({ ...r, verified: Boolean(r.verified) }));

    return NextResponse.json({ facts: filtered, categories });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = createFactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "事实条目参数无效",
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

    const id = `kfc_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();
    const db = getDb();

    db.prepare(
      `INSERT INTO knowledge_facts
        (id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      brand.id,
      parsed.data.category,
      parsed.data.title,
      parsed.data.content,
      parsed.data.source_url,
      parsed.data.confidence,
      parsed.data.verified ? 1 : 0,
      now,
      now
    );

    const fact: KnowledgeFact = {
      id,
      user_id: user.id,
      brand_id: brand.id,
      category: parsed.data.category,
      title: parsed.data.title,
      content: parsed.data.content,
      source_url: parsed.data.source_url,
      confidence: parsed.data.confidence,
      verified: parsed.data.verified,
      created_at: now,
      updated_at: now,
    };

    return NextResponse.json({ fact }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
