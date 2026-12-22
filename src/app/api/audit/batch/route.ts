import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { runSiteGeoAudit, SsrfError } from "@/lib/geo/auditor";
import type { AuditScores, BatchAuditItem, BatchAuditResult } from "@/types/geo";

const batchSchema = z.object({
  urls: z
    .array(z.string().trim().min(3))
    .min(1, "请至少提供 1 个 URL")
    .max(10, "单次批量体检最多支持 10 个 URL"),
});

const DIMENSION_LABELS: Array<{ key: keyof AuditScores; label: string }> = [
  { key: "crawlability", label: "AI 爬虫策略" },
  { key: "technical_geo", label: "llms.txt 与技术规范" },
  { key: "structured_data", label: "JSON-LD 结构化" },
  { key: "entity_clarity", label: "实体与 HTML 语义" },
  { key: "content_authority", label: "E-E-A-T 与引用" },
];

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "批量体检参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const uniqueUrls = Array.from(new Set(parsed.data.urls)).slice(0, 10);
    const items: BatchAuditItem[] = [];

    const chunkSize = 4;
    for (let i = 0; i < uniqueUrls.length; i += chunkSize) {
      const slice = uniqueUrls.slice(i, i + chunkSize);
      const chunkResults = await Promise.all(
        slice.map(async (rawUrl): Promise<BatchAuditItem> => {
          try {
            const res = await runSiteGeoAudit(rawUrl);
            const id = `aud_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
            const now = new Date().toISOString();
            db.prepare(
              `INSERT INTO site_audits
                (id, user_id, url, overall_score, scores_json, checks_json, recommendations_json, raw_signals_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              id,
              user.id,
              res.url,
              res.overall_score,
              JSON.stringify(res.scores),
              JSON.stringify(res.checks),
              JSON.stringify(res.recommendations),
              JSON.stringify(res.raw_signals),
              now
            );

            const jsonLdTypes = Array.isArray(res.raw_signals.json_ld_types)
              ? res.raw_signals.json_ld_types
              : [];

            return {
              url: res.url,
              audit_id: id,
              overall_score: res.overall_score,
              scores: res.scores,
              has_llms_txt: Boolean(res.raw_signals.has_llms_txt),
              has_robots_txt: Boolean(res.raw_signals.has_robots_txt),
              json_ld_count: jsonLdTypes.length,
              status: "ok",
            };
          } catch (err) {
            return {
              url: rawUrl,
              audit_id: null,
              overall_score: 0,
              scores: null,
              has_llms_txt: false,
              has_robots_txt: false,
              json_ld_count: 0,
              status: "error",
              error:
                err instanceof SsrfError
                  ? err.message
                  : err instanceof Error
                  ? err.message
                  : "体检失败",
            };
          }
        })
      );
      items.push(...chunkResults);
    }

    const okItems = items.filter((i) => i.status === "ok");
    const avgScore =
      okItems.length > 0
        ? Math.round(okItems.reduce((s, i) => s + i.overall_score, 0) / okItems.length)
        : 0;
    const sorted = [...okItems].sort((a, b) => b.overall_score - a.overall_score);

    const matrix = DIMENSION_LABELS.map((d) => {
      const scores_by_url: Record<string, number> = {};
      for (const item of okItems) {
        if (item.scores) scores_by_url[item.url] = item.scores[d.key];
      }
      return {
        dimension: d.key,
        label: d.label,
        scores_by_url,
      };
    });

    const payload: BatchAuditResult = {
      items,
      summary: {
        total: items.length,
        succeeded: okItems.length,
        failed: items.length - okItems.length,
        avg_score: avgScore,
        best_url: sorted[0]?.url ?? null,
        worst_url: sorted[sorted.length - 1]?.url ?? null,
      },
      matrix,
    };

    return NextResponse.json(payload);
  } catch (err) {
    return jsonError(err);
  }
}
