import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkProbeQuota, jsonError, requireUser } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { getUserBrand, mapProbeRunRow, mapPromptRow } from "@/lib/geo/mappers";
import {
  classifyDomainMetadata,
  computeRunMetrics,
  executeProbeTask,
  sanitizeEngines,
  type ProbedTaskResult,
} from "@/lib/geo/prober";
import type { EngineKey, PromptItem } from "@/types/geo";

const runSchema = z.object({
  brand_id: z.string().trim().optional(),
  engines: z.array(z.string().trim()).optional(),
  prompt_ids: z.array(z.string().trim()).optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = runSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "探测任务参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案后再发起监测", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const engines: EngineKey[] = sanitizeEngines(parsed.data.engines);
    if (engines.length === 0) {
      return NextResponse.json(
        { error: "请至少选择一个有效的 AI 引擎", code: "NO_ENGINES" },
        { status: 400 }
      );
    }

    const db = getDb();
    let promptRows: Parameters<typeof mapPromptRow>[0][];
    if (parsed.data.prompt_ids && parsed.data.prompt_ids.length > 0) {
      const placeholders = parsed.data.prompt_ids.map(() => "?").join(",");
      promptRows = db
        .prepare(
          `SELECT id, brand_id, query_text, intent_type, category, is_active, created_at
           FROM prompts
           WHERE brand_id = ? AND id IN (${placeholders})`
        )
        .all(brand.id, ...parsed.data.prompt_ids) as Parameters<typeof mapPromptRow>[0][];
    } else {
      promptRows = db
        .prepare(
          `SELECT id, brand_id, query_text, intent_type, category, is_active, created_at
           FROM prompts
           WHERE brand_id = ? AND is_active = 1
           ORDER BY created_at ASC`
        )
        .all(brand.id) as Parameters<typeof mapPromptRow>[0][];
    }

    const prompts: PromptItem[] = promptRows.map(mapPromptRow);
    if (prompts.length === 0) {
      return NextResponse.json(
        { error: "当前品牌暂无可执行的激活提示词，请先添加提示词", code: "NO_PROMPTS" },
        { status: 400 }
      );
    }

    const tasksCount = prompts.length * engines.length;
    const quotaCheck = checkProbeQuota(user.id, tasksCount);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error: `当前套餐 AI 探测配额不足（已用 ${quotaCheck.used}/${quotaCheck.limit}，本次需消耗 ${tasksCount} 次），请升级套餐后继续监测。`,
          code: "QUOTA_EXCEEDED",
          details: {
            resource: "probes",
            used: quotaCheck.used,
            limit: quotaCheck.limit,
            required: tasksCount,
          },
        },
        { status: 402 }
      );
    }

    const runId = `run_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const startedAt = new Date().toISOString();

    // Execute probes with bounded concurrency (max 6 parallel HTTP requests)
    const tasks: Array<{ prompt: PromptItem; engine: EngineKey }> = [];
    for (const p of prompts) {
      for (const e of engines) {
        tasks.push({ prompt: p, engine: e });
      }
    }

    const results: ProbedTaskResult[] = [];
    const batchSize = 6;
    for (let i = 0; i < tasks.length; i += batchSize) {
      const slice = tasks.slice(i, i + batchSize);
      const batchRes = await Promise.all(
        slice.map((t) => executeProbeTask(user.id, brand, t.prompt, t.engine, runId))
      );
      results.push(...batchRes);
    }

    const metrics = computeRunMetrics(results);
    const completedAt = new Date().toISOString();
    const liveCount = results.filter((r) => r.mode === "live_api").length;
    const simCount = results.length - liveCount;
    const liveErrors = results
      .filter((r) => r.live_error)
      .map((r) => r.live_error as string)
      .slice(0, 5);

    // Atomically persist probe_run, probe_results, citations aggregation, and increment probes_used
    withTransaction((tx) => {
      tx.prepare(
        `INSERT INTO probe_runs
          (id, user_id, brand_id, engines_json, status, total_tasks, completed_tasks, visibility_score, mention_rate, top1_rate, sentiment_positive_rate, created_at, completed_at)
         VALUES (?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        runId,
        user.id,
        brand.id,
        JSON.stringify(engines),
        tasksCount,
        results.length,
        metrics.visibility_score,
        metrics.mention_rate,
        metrics.top1_rate,
        metrics.sentiment_positive_rate,
        startedAt,
        completedAt
      );

      const insertResult = tx.prepare(
        `INSERT INTO probe_results
          (id, run_id, brand_id, prompt_id, engine, response_text, brand_mentioned, mention_rank, sentiment, cited_urls_json, competitor_mentions_json, mode, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      const upsertCitation = tx.prepare(
        `INSERT INTO citations
          (id, brand_id, domain, platform_name, authority_tier, cite_count, brand_cited_count, competitor_cited_count, sample_url, last_seen_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
         ON CONFLICT(brand_id, domain) DO UPDATE SET
           cite_count = cite_count + 1,
           brand_cited_count = brand_cited_count + excluded.brand_cited_count,
           competitor_cited_count = competitor_cited_count + excluded.competitor_cited_count,
           sample_url = excluded.sample_url,
           last_seen_at = excluded.last_seen_at`
      );

      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        insertResult.run(
          `res_${runId}_${i}`,
          runId,
          brand.id,
          r.prompt_id,
          r.engine,
          r.response_text,
          r.brand_mentioned ? 1 : 0,
          r.mention_rank,
          r.sentiment,
          JSON.stringify(r.cited_urls),
          JSON.stringify(r.competitor_mentions),
          r.mode,
          completedAt
        );

        const anyCompetitorMentioned = r.competitor_mentions.some((c) => c.mentioned);
        for (const c of r.cited_urls) {
          const meta = classifyDomainMetadata(c.domain, brand.domain);
          const citId = `cit_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
          upsertCitation.run(
            citId,
            brand.id,
            c.domain,
            c.platform_name || meta.platform_name,
            c.authority_tier || meta.authority_tier,
            r.brand_mentioned ? 1 : 0,
            anyCompetitorMentioned ? 1 : 0,
            c.url,
            completedAt
          );
        }
      }

      tx.prepare(
        `UPDATE subscriptions
         SET probes_used = probes_used + ?, updated_at = ?
         WHERE user_id = ?`
      ).run(tasksCount, completedAt, user.id);
    });

    const runRow = db
      .prepare(
        `SELECT id, user_id, brand_id, engines_json, status, total_tasks, completed_tasks,
                visibility_score, mention_rate, top1_rate, sentiment_positive_rate, created_at, completed_at
         FROM probe_runs WHERE id = ?`
      )
      .get(runId) as Parameters<typeof mapProbeRunRow>[0];

    const updatedQuota = checkProbeQuota(user.id, 0);

    return NextResponse.json(
      {
        run: mapProbeRunRow(runRow),
        results_count: results.length,
        tasks_count: tasksCount,
        live_count: liveCount,
        sim_count: simCount,
        live_errors: liveErrors,
        quota: {
          used: updatedQuota.used,
          limit: updatedQuota.limit,
          remaining: updatedQuota.remaining,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
