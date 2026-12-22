import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { buildEntityGraphData } from "@/lib/geo/v2-knowledge";
import type { Citation, KnowledgeFact } from "@/types/geo";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));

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
         FROM knowledge_facts WHERE user_id = ? AND brand_id = ?`
      )
      .all(user.id, brand.id) as Array<Omit<KnowledgeFact, "verified"> & { verified: number }>;

    const facts: KnowledgeFact[] = rawFacts.map((f) => ({
      ...f,
      verified: Boolean(f.verified),
    }));

    const citations = db
      .prepare(
        `SELECT id, brand_id, domain, platform_name, authority_tier,
                cite_count, brand_cited_count, competitor_cited_count, sample_url, last_seen_at
         FROM citations WHERE brand_id = ? ORDER BY cite_count DESC`
      )
      .all(brand.id) as Citation[];

    const graph = buildEntityGraphData({ brand, facts, citations });
    return NextResponse.json(graph);
  } catch (err) {
    return jsonError(err);
  }
}
