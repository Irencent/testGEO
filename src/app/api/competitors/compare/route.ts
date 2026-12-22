import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { getIntentLabel } from "@/lib/geo/prober";
import { ENGINE_LABEL_MAP } from "@/lib/plans";
import { safeJsonParse } from "@/lib/utils";
import type { CompetitorMention, EngineKey, IntentType } from "@/types/geo";

interface ResultRow {
  prompt_id: string;
  query_text: string;
  intent_type: IntentType;
  engine: EngineKey;
  brand_mentioned: number;
  mention_rank: number | null;
  sentiment: string;
  competitor_mentions_json: string;
  created_at: string;
}

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const daysRaw = Number.parseInt(searchParams.get("days") || "7", 10);
    const days = Number.isFinite(daysRaw)
      ? Math.max(1, Math.min(90, daysRaw))
      : 7;

    if (!brand) {
      return NextResponse.json({
        brand: null,
        summary: [],
        by_engine: [],
        by_intent: [],
        gaps: [],
      });
    }

    const since = new Date();
    since.setUTCDate(since.getUTCDate() - days);

    const db = getDb();
    let rows = db
      .prepare(
        `SELECT r.prompt_id, p.query_text, p.intent_type, r.engine,
                r.brand_mentioned, r.mention_rank, r.sentiment,
                r.competitor_mentions_json, r.created_at
         FROM probe_results r
         LEFT JOIN prompts p ON p.id = r.prompt_id
         WHERE r.brand_id = ? AND r.created_at >= ?
         ORDER BY r.created_at DESC`
      )
      .all(brand.id, since.toISOString()) as ResultRow[];

    // Fallback to all historical results if the time window is empty
    if (rows.length === 0) {
      rows = db
        .prepare(
          `SELECT r.prompt_id, p.query_text, p.intent_type, r.engine,
                  r.brand_mentioned, r.mention_rank, r.sentiment,
                  r.competitor_mentions_json, r.created_at
           FROM probe_results r
           LEFT JOIN prompts p ON p.id = r.prompt_id
           WHERE r.brand_id = ?
           ORDER BY r.created_at DESC
           LIMIT 500`
        )
        .all(brand.id) as ResultRow[];
    }

    const entities = [
      brand.name,
      ...brand.competitors.map((c) => c.name),
    ];

    type Agg = {
      mentions: number;
      top1: number;
      pos: number;
      rankSum: number;
      rankCnt: number;
    };
    const makeAgg = (): Agg => ({ mentions: 0, top1: 0, pos: 0, rankSum: 0, rankCnt: 0 });
    const summaryMap = new Map<string, Agg>();
    for (const e of entities) summaryMap.set(e, makeAgg());

    const engineMap = new Map<EngineKey, { total: number; counts: Record<string, number> }>();
    const intentMap = new Map<IntentType, { total: number; counts: Record<string, number> }>();
    const gaps: Array<{
      prompt_id: string;
      query_text: string;
      engine: EngineKey;
      our_rank: number | null;
      leader_competitor: string;
    }> = [];
    const seenGap = new Set<string>();

    for (const r of rows) {
      const compList = safeJsonParse<CompetitorMention[]>(
        r.competitor_mentions_json,
        []
      );

      // Summary self
      const selfAgg = summaryMap.get(brand.name)!;
      if (r.brand_mentioned) {
        selfAgg.mentions++;
        if (r.mention_rank === 1) selfAgg.top1++;
        if (r.sentiment === "positive") selfAgg.pos++;
        if (r.mention_rank) {
          selfAgg.rankSum += r.mention_rank;
          selfAgg.rankCnt++;
        }
      }

      // Engine bucket
      let engBucket = engineMap.get(r.engine);
      if (!engBucket) {
        engBucket = { total: 0, counts: {} };
        for (const e of entities) engBucket.counts[e] = 0;
        engineMap.set(r.engine, engBucket);
      }
      engBucket.total++;
      if (r.brand_mentioned) engBucket.counts[brand.name] = (engBucket.counts[brand.name] || 0) + 1;

      // Intent bucket
      const intentKey: IntentType = r.intent_type || "recommendation";
      let intBucket = intentMap.get(intentKey);
      if (!intBucket) {
        intBucket = { total: 0, counts: {} };
        for (const e of entities) intBucket.counts[e] = 0;
        intentMap.set(intentKey, intBucket);
      }
      intBucket.total++;
      if (r.brand_mentioned) intBucket.counts[brand.name] = (intBucket.counts[brand.name] || 0) + 1;

      let leaderComp: string | null = null;
      let bestCompRank = 99;

      for (const cm of compList) {
        const agg = summaryMap.get(cm.name) ?? makeAgg();
        if (cm.mentioned) {
          agg.mentions++;
          if (cm.rank === 1) agg.top1++;
          if (cm.sentiment === "positive") agg.pos++;
          if (cm.rank) {
            agg.rankSum += cm.rank;
            agg.rankCnt++;
            if (cm.rank < bestCompRank) {
              bestCompRank = cm.rank;
              leaderComp = cm.name;
            }
          } else if (!leaderComp) {
            leaderComp = cm.name;
          }
          engBucket.counts[cm.name] = (engBucket.counts[cm.name] || 0) + 1;
          intBucket.counts[cm.name] = (intBucket.counts[cm.name] || 0) + 1;
        }
        summaryMap.set(cm.name, agg);
      }

      // Track gaps where competitor leads and we are absent or ranked behind
      const gapKey = `${r.prompt_id}:${r.engine}`;
      if (
        leaderComp &&
        !seenGap.has(gapKey) &&
        (!r.brand_mentioned || (r.mention_rank !== null && r.mention_rank > bestCompRank))
      ) {
        seenGap.add(gapKey);
        gaps.push({
          prompt_id: r.prompt_id,
          query_text: r.query_text || "（已删除提示词）",
          engine: r.engine,
          our_rank: r.brand_mentioned ? r.mention_rank : null,
          leader_competitor: leaderComp,
        });
      }
    }

    const totalTasks = rows.length;
    let totalAllMentions = 0;
    for (const e of entities) {
      totalAllMentions += summaryMap.get(e)?.mentions ?? 0;
    }

    const summary = entities.map((name) => {
      const a = summaryMap.get(name) ?? makeAgg();
      return {
        name,
        is_self: name === brand.name,
        mention_count: a.mentions,
        mention_rate:
          totalTasks > 0 ? Number(((a.mentions / totalTasks) * 100).toFixed(1)) : 0,
        top1_rate:
          totalTasks > 0 ? Number(((a.top1 / totalTasks) * 100).toFixed(1)) : 0,
        sov_share:
          totalAllMentions > 0
            ? Number(((a.mentions / totalAllMentions) * 100).toFixed(1))
            : 0,
        avg_rank: a.rankCnt > 0 ? Number((a.rankSum / a.rankCnt).toFixed(1)) : null,
        sentiment_positive_rate:
          a.mentions > 0 ? Number(((a.pos / a.mentions) * 100).toFixed(1)) : 0,
      };
    });

    const by_engine = Array.from(engineMap.entries()).map(([engine, data]) => {
      const scores: Record<string, number> = {};
      for (const e of entities) {
        scores[e] =
          data.total > 0
            ? Number((((data.counts[e] || 0) / data.total) * 100).toFixed(1))
            : 0;
      }
      return {
        engine,
        label: ENGINE_LABEL_MAP[engine] || engine,
        scores,
      };
    });

    const by_intent = Array.from(intentMap.entries()).map(([intent_type, data]) => {
      const scores: Record<string, number> = {};
      for (const e of entities) {
        scores[e] =
          data.total > 0
            ? Number((((data.counts[e] || 0) / data.total) * 100).toFixed(1))
            : 0;
      }
      return {
        intent_type,
        label: getIntentLabel(intent_type),
        scores,
      };
    });

    return NextResponse.json({
      brand: { id: brand.id, name: brand.name },
      summary,
      by_engine,
      by_intent,
      gaps: gaps.slice(0, 15),
    });
  } catch (err) {
    return jsonError(err);
  }
}
