import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { generateAxpPage } from "@/lib/geo/v2-strategy";
import type { KnowledgeFact } from "@/types/geo";

const axpSchema = z.object({
  brand_id: z.string().trim().optional(),
  target_url: z.string().trim().optional().default(""),
  page_title: z.string().trim().optional().default(""),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = axpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "AXP 生成参数无效", code: "VALIDATION_ERROR" },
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
    const rawFacts = db
      .prepare(
        `SELECT id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at, updated_at
         FROM knowledge_facts WHERE user_id = ? AND brand_id = ? ORDER BY verified DESC`
      )
      .all(user.id, brand.id) as Array<Omit<KnowledgeFact, "verified"> & { verified: number }>;

    const facts: KnowledgeFact[] = rawFacts.map((f) => ({
      ...f,
      verified: Boolean(f.verified),
    }));

    const output = generateAxpPage({
      brand,
      targetUrl: parsed.data.target_url || brand.domain,
      pageTitle: parsed.data.page_title,
      facts,
    });

    return NextResponse.json(output);
  } catch (err) {
    return jsonError(err);
  }
}
