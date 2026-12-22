import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand, mapBrandRow } from "@/lib/geo/mappers";
import { safeJsonParse } from "@/lib/utils";
import type { CompetitorMention } from "@/types/geo";

const addCompetitorSchema = z.object({
  brand_id: z.string().trim().optional(),
  name: z.string().trim().min(1, "请输入竞品名称").max(80),
  domain: z.string().trim().max(200).optional().default(""),
  aliases: z.array(z.string().trim().min(1)).optional().default([]),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));

    if (!brand) {
      return NextResponse.json({ brand_id: null, competitors: [] });
    }

    const db = getDb();
    const results = db
      .prepare(
        `SELECT brand_mentioned, competitor_mentions_json
         FROM probe_results
         WHERE brand_id = ?`
      )
      .all(brand.id) as Array<{
      brand_mentioned: number;
      competitor_mentions_json: string;
    }>;

    const totalResults = results.length;
    const stats = new Map<
      string,
      { mentionCount: number; rankSum: number; rankCount: number }
    >();
    let selfMentions = 0;

    for (const c of brand.competitors) {
      stats.set(c.name, { mentionCount: 0, rankSum: 0, rankCount: 0 });
    }

    for (const r of results) {
      if (r.brand_mentioned) selfMentions++;
      const list = safeJsonParse<CompetitorMention[]>(
        r.competitor_mentions_json,
        []
      );
      for (const cm of list) {
        if (!cm.mentioned) continue;
        const curr = stats.get(cm.name) ?? {
          mentionCount: 0,
          rankSum: 0,
          rankCount: 0,
        };
        curr.mentionCount++;
        if (cm.rank && cm.rank > 0) {
          curr.rankSum += cm.rank;
          curr.rankCount++;
        }
        stats.set(cm.name, curr);
      }
    }

    let totalAllMentions = selfMentions;
    for (const s of stats.values()) totalAllMentions += s.mentionCount;

    const competitors = brand.competitors.map((c) => {
      const s = stats.get(c.name) ?? {
        mentionCount: 0,
        rankSum: 0,
        rankCount: 0,
      };
      return {
        name: c.name,
        domain: c.domain || "",
        aliases: c.aliases || [],
        mention_count: s.mentionCount,
        mention_rate:
          totalResults > 0
            ? Number(((s.mentionCount / totalResults) * 100).toFixed(1))
            : 0,
        sov_share:
          totalAllMentions > 0
            ? Number(((s.mentionCount / totalAllMentions) * 100).toFixed(1))
            : 0,
        avg_rank:
          s.rankCount > 0 ? Number((s.rankSum / s.rankCount).toFixed(1)) : null,
      };
    });

    return NextResponse.json({ brand_id: brand.id, competitors });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = addCompetitorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "竞品参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "未找到对应品牌", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const nextCompetitors = [...brand.competitors];
    const existingIdx = nextCompetitors.findIndex(
      (c) => c.name.toLowerCase() === parsed.data.name.toLowerCase()
    );
    const newItem = {
      name: parsed.data.name,
      domain: parsed.data.domain || undefined,
      aliases: parsed.data.aliases,
    };
    if (existingIdx >= 0) nextCompetitors[existingIdx] = newItem;
    else nextCompetitors.push(newItem);

    const db = getDb();
    db.prepare(
      `UPDATE brands SET competitors_json = ? WHERE id = ? AND user_id = ?`
    ).run(JSON.stringify(nextCompetitors), brand.id, user.id);

    const updated = db
      .prepare(
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands WHERE id = ?`
      )
      .get(brand.id) as Parameters<typeof mapBrandRow>[0];

    return NextResponse.json({ brand: mapBrandRow(updated) }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
