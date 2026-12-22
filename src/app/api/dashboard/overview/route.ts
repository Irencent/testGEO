import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getUserBrand,
  mapProbeResultRow,
  mapProbeRunRow,
} from "@/lib/geo/mappers";
import { ENGINE_LABEL_MAP } from "@/lib/plans";
import { formatShortDate, safeJsonParse } from "@/lib/utils";
import type {
  Citation,
  CompetitorMention,
  DashboardOverview,
  EngineKey,
} from "@/types/geo";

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
      const empty: DashboardOverview = {
        brand: null,
        latest_run: null,
        kpis: {
          visibility_score: 0,
          visibility_delta: 0,
          mention_rate: 0,
          mention_rate_delta: 0,
          top1_rate: 0,
          top1_rate_delta: 0,
          sentiment_positive_rate: 0,
          sentiment_delta: 0,
          total_citations: 0,
          total_contents: 0,
        },
        trend: [],
        engine_breakdown: [],
        competitor_sov: [],
        top_citations: [],
        recent_results: [],
        alerts: [],
      };
      return NextResponse.json(empty);
    }

    const db = getDb();

    // Runs ordered newest first
    const allRunsRaw = db
      .prepare(
        `SELECT id, user_id, brand_id, engines_json, status, total_tasks, completed_tasks,
                visibility_score, mention_rate, top1_rate, sentiment_positive_rate, created_at, completed_at
         FROM probe_runs
         WHERE brand_id = ? AND user_id = ?
         ORDER BY created_at DESC
         LIMIT 30`
      )
      .all(brand.id, user.id) as Parameters<typeof mapProbeRunRow>[0][];

    const runs = allRunsRaw.map(mapProbeRunRow);
    const latestRun = runs[0] ?? null;
    const prevRun = runs[1] ?? null;

    const citationsCountRow = db
      .prepare(`SELECT COALESCE(SUM(cite_count), 0) AS total FROM citations WHERE brand_id = ?`)
      .get(brand.id) as { total: number };

    const contentsCountRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM geo_contents WHERE brand_id = ? AND user_id = ?`)
      .get(brand.id, user.id) as { cnt: number };

    const delta = (curr: number, prev: number | undefined) =>
      prev !== undefined ? Number((curr - prev).toFixed(1)) : 0;

    const kpis = {
      visibility_score: latestRun?.visibility_score ?? 0,
      visibility_delta: delta(latestRun?.visibility_score ?? 0, prevRun?.visibility_score),
      mention_rate: latestRun?.mention_rate ?? 0,
      mention_rate_delta: delta(latestRun?.mention_rate ?? 0, prevRun?.mention_rate),
      top1_rate: latestRun?.top1_rate ?? 0,
      top1_rate_delta: delta(latestRun?.top1_rate ?? 0, prevRun?.top1_rate),
      sentiment_positive_rate: latestRun?.sentiment_positive_rate ?? 0,
      sentiment_delta: delta(
        latestRun?.sentiment_positive_rate ?? 0,
        prevRun?.sentiment_positive_rate
      ),
      total_citations: citationsCountRow?.total ?? 0,
      total_contents: contentsCountRow?.cnt ?? 0,
    };

    // Trend series (oldest -> newest)
    const trendRuns = runs.slice(0, Math.max(7, days)).reverse();
    const trend = trendRuns.map((r) => ({
      date: formatShortDate(r.completed_at || r.created_at),
      visibility_score: r.visibility_score,
      mention_rate: r.mention_rate,
      top1_rate: r.top1_rate,
      sentiment_positive_rate: r.sentiment_positive_rate,
    }));

    // Use latest run results for engine breakdown & SoV (or recent results)
    const targetRunId = latestRun?.id;
    const latestResultsRaw = targetRunId
      ? (db
          .prepare(
            `SELECT r.id, r.run_id, r.brand_id, r.prompt_id, p.query_text, p.intent_type,
                    r.engine, r.response_text, r.brand_mentioned, r.mention_rank, r.sentiment,
                    r.cited_urls_json, r.competitor_mentions_json, r.mode, r.created_at
             FROM probe_results r
             LEFT JOIN prompts p ON p.id = r.prompt_id
             WHERE r.run_id = ?
             ORDER BY r.created_at DESC, r.id ASC`
          )
          .all(targetRunId) as Parameters<typeof mapProbeResultRow>[0][])
      : [];

    const latestResults = latestResultsRaw.map(mapProbeResultRow);

    // Engine breakdown
    const engAgg = new Map<
      EngineKey,
      {
        total: number;
        mentioned: number;
        top1: number;
        rankSum: number;
        rankCnt: number;
        pos: number;
        weighted: number;
      }
    >();
    const sovMap = new Map<
      string,
      { isSelf: boolean; mentions: number; rankSum: number; rankCnt: number }
    >();
    sovMap.set(brand.name, { isSelf: true, mentions: 0, rankSum: 0, rankCnt: 0 });
    for (const c of brand.competitors) {
      sovMap.set(c.name, { isSelf: false, mentions: 0, rankSum: 0, rankCnt: 0 });
    }

    for (const r of latestResults) {
      const bucket = engAgg.get(r.engine) ?? {
        total: 0,
        mentioned: 0,
        top1: 0,
        rankSum: 0,
        rankCnt: 0,
        pos: 0,
        weighted: 0,
      };
      bucket.total++;
      if (r.brand_mentioned) {
        bucket.mentioned++;
        const self = sovMap.get(brand.name)!;
        self.mentions++;
        if (r.mention_rank === 1) {
          bucket.top1++;
          bucket.weighted += 100;
        } else if (r.mention_rank === 2) {
          bucket.weighted += 75;
        } else if (r.mention_rank === 3) {
          bucket.weighted += 55;
        } else {
          bucket.weighted += 35;
        }
        if (r.mention_rank) {
          bucket.rankSum += r.mention_rank;
          bucket.rankCnt++;
          self.rankSum += r.mention_rank;
          self.rankCnt++;
        }
        if (r.sentiment === "positive") bucket.pos++;
      }
      engAgg.set(r.engine, bucket);

      const compList: CompetitorMention[] = r.competitor_mentions || [];
      for (const cm of compList) {
        if (!cm.mentioned) continue;
        const entry = sovMap.get(cm.name) ?? {
          isSelf: false,
          mentions: 0,
          rankSum: 0,
          rankCnt: 0,
        };
        entry.mentions++;
        if (cm.rank) {
          entry.rankSum += cm.rank;
          entry.rankCnt++;
        }
        sovMap.set(cm.name, entry);
      }
    }

    const engine_breakdown = Array.from(engAgg.entries()).map(([engine, b]) => {
      const mentionRate = b.total > 0 ? (b.mentioned / b.total) * 100 : 0;
      const top1Rate = b.total > 0 ? (b.top1 / b.total) * 100 : 0;
      const sentPos = b.mentioned > 0 ? (b.pos / b.mentioned) * 100 : 0;
      const visScore = b.total > 0 ? b.weighted / b.total : 0;
      return {
        engine,
        label: ENGINE_LABEL_MAP[engine] || engine,
        visibility_score: Number(visScore.toFixed(1)),
        mention_rate: Number(mentionRate.toFixed(1)),
        top1_rate: Number(top1Rate.toFixed(1)),
        avg_rank: b.rankCnt > 0 ? Number((b.rankSum / b.rankCnt).toFixed(1)) : null,
        sentiment_positive_rate: Number(sentPos.toFixed(1)),
        total_results: b.total,
      };
    });

    let totalMentionsAcrossAll = 0;
    for (const s of sovMap.values()) totalMentionsAcrossAll += s.mentions;

    const competitor_sov = Array.from(sovMap.entries())
      .map(([name, s]) => ({
        name,
        is_self: s.isSelf,
        mention_count: s.mentions,
        mention_rate:
          latestResults.length > 0
            ? Number(((s.mentions / latestResults.length) * 100).toFixed(1))
            : 0,
        sov_share:
          totalMentionsAcrossAll > 0
            ? Number(((s.mentions / totalMentionsAcrossAll) * 100).toFixed(1))
            : 0,
        avg_rank: s.rankCnt > 0 ? Number((s.rankSum / s.rankCnt).toFixed(1)) : null,
      }))
      .sort((a, b) => b.sov_share - a.sov_share);

    // Top citations
    const top_citations = db
      .prepare(
        `SELECT id, brand_id, domain, platform_name, authority_tier,
                cite_count, brand_cited_count, competitor_cited_count, sample_url, last_seen_at
         FROM citations
         WHERE brand_id = ?
         ORDER BY cite_count DESC
         LIMIT 6`
      )
      .all(brand.id) as Citation[];

    // Alerts: P0 (negative review), P1 (competitor leads / unmentioned on comparison), P2 (weak citation / missing llms.txt)
    const alerts: DashboardOverview["alerts"] = [];
    for (const r of latestResults) {
      if (r.sentiment === "negative") {
        alerts.push({
          id: `alt_neg_${r.id}`,
          severity: "high",
          title: `P0 负面口碑预警 · ${ENGINE_LABEL_MAP[r.engine] || r.engine}`,
          description: `提示词「${(r.query_text || "").slice(0, 32)}」出现偏负面评价，建议发布权威问答或事实澄清内容。`,
          engine: r.engine,
          created_at: r.created_at,
        });
      }
      if (alerts.length >= 3) break;
    }

    for (const r of latestResults) {
      if (
        !r.brand_mentioned &&
        (r.intent_type === "comparison" || r.intent_type === "recommendation")
      ) {
        const compLead = safeJsonParse<CompetitorMention[]>(
          JSON.stringify(r.competitor_mentions),
          []
        ).find((c) => c.mentioned);
        alerts.push({
          id: `alt_gap_${r.id}`,
          severity: "medium",
          title: `P1 推荐缺位 · ${ENGINE_LABEL_MAP[r.engine] || r.engine}`,
          description: `「${(r.query_text || "").slice(0, 28)}」未提及本品${compLead ? `，但提及了 ${compLead.name}` : ""}。`,
          engine: r.engine,
          created_at: r.created_at,
        });
      }
      if (alerts.length >= 5) break;
    }

    const latestAudit = db
      .prepare(
        `SELECT overall_score, raw_signals_json, created_at
         FROM site_audits WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(user.id) as
      | { overall_score: number; raw_signals_json: string; created_at: string }
      | undefined;

    if (latestAudit) {
      const signals = safeJsonParse<Record<string, unknown>>(
        latestAudit.raw_signals_json,
        {}
      );
      if (signals.has_llms_txt === false) {
        alerts.push({
          id: "alt_tech_llms",
          severity: "low",
          title: "P2 技术优化 · 缺少 /llms.txt",
          description: "官网尚未部署 llms.txt 索引文件，前往「技术 GEO 工具」可一键生成。",
          created_at: latestAudit.created_at,
        });
      }
    }

    const overview: DashboardOverview = {
      brand,
      latest_run: latestRun,
      kpis,
      trend,
      engine_breakdown,
      competitor_sov,
      top_citations,
      recent_results: latestResults.slice(0, 8),
      alerts: alerts.slice(0, 6),
    };

    return NextResponse.json(overview);
  } catch (err) {
    return jsonError(err);
  }
}
