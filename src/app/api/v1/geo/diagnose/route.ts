import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { runSiteGeoAudit, SsrfError } from "@/lib/geo/auditor";
import { scoreGeoContent } from "@/lib/geo/content-engine";
import { logApiCall } from "@/lib/geo/llm-client";
import { getUserBrand } from "@/lib/geo/mappers";

const diagnoseSchema = z.object({
  url: z.string().trim().optional(),
  query: z.string().trim().optional(),
  text: z.string().trim().optional(),
  brand_name: z.string().trim().optional(),
});

export async function POST(req: Request) {
  const started = Date.now();
  try {
    const authHeader = req.headers.get("authorization") || "";
    const match = authHeader.match(/^Bearer\s+(xs_live_[a-zA-Z0-9_]+)$/i);
    if (!match?.[1]) {
      return NextResponse.json(
        { error: "缺少或无效的 Bearer API Key（格式：Authorization: Bearer xs_live_...）", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const plainKey = match[1];
    const keyHash = crypto.createHash("sha256").update(plainKey).digest("hex");
    const db = getDb();

    const keyRow = db
      .prepare(
        `SELECT id, user_id, is_active FROM workspace_api_keys WHERE key_hash = ?`
      )
      .get(keyHash) as { id: string; user_id: string; is_active: number } | undefined;

    if (!keyRow || !keyRow.is_active) {
      return NextResponse.json(
        { error: "API Key 无效或已被吊销", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = diagnoseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "诊断参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    db.prepare(`UPDATE workspace_api_keys SET last_used_at = ? WHERE id = ?`).run(
      now,
      keyRow.id
    );

    const brand = getUserBrand(keyRow.user_id, null);
    const brandName = parsed.data.brand_name || brand?.name || "未指定品牌";

    let auditSummary: { url: string; overall_score: number; scores: Record<string, number> } | null = null;
    const recommendations: string[] = [];

    if (parsed.data.url) {
      const audit = await runSiteGeoAudit(parsed.data.url);
      auditSummary = {
        url: audit.url,
        overall_score: audit.overall_score,
        scores: { ...audit.scores },
      };
      for (const r of audit.recommendations.slice(0, 3)) {
        recommendations.push(r.title);
      }
    }

    let textScore: { geo_score: number; suggestions: string[] } | null = null;
    if (parsed.data.text) {
      const sc = scoreGeoContent({
        body_markdown: parsed.data.text,
        brand_name: brandName,
        target_prompt: parsed.data.query,
      });
      textScore = {
        geo_score: sc.geo_score,
        suggestions: sc.suggestions.slice(0, 3),
      };
      recommendations.push(...sc.suggestions.slice(0, 2));
    }

    const latestRun = brand
      ? (db
          .prepare(
            `SELECT visibility_score, mention_rate FROM probe_runs WHERE brand_id = ? ORDER BY created_at DESC LIMIT 1`
          )
          .get(brand.id) as { visibility_score: number; mention_rate: number } | undefined)
      : undefined;

    const openHallucinations = brand
      ? (
          db
            .prepare(
              `SELECT COUNT(*) AS cnt FROM hallucination_tickets WHERE user_id = ? AND brand_id = ? AND status != 'resolved'`
            )
            .get(keyRow.user_id, brand.id) as { cnt: number }
        ).cnt
      : 0;

    if (openHallucinations > 0) {
      recommendations.push(`当前存在 ${openHallucinations} 条未关闭 AI 幻觉工单，建议尽快生成 4 合 1 纠偏包。`);
    }

    if (recommendations.length === 0) {
      recommendations.push("建议部署 /llms.txt 与 /llms-full.txt 并补充 FAQPage JSON-LD Schema。");
    }

    const requestId = `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const payload = {
      request_id: requestId,
      brand_name: brandName,
      audit: auditSummary,
      text_diagnosis: textScore,
      ai_visibility_snapshot: {
        estimated_visibility: latestRun?.visibility_score ?? 0,
        mention_rate: latestRun?.mention_rate ?? 0,
        open_hallucinations: openHallucinations,
      },
      recommendations,
    };

    logApiCall({
      userId: keyRow.user_id,
      brandId: brand?.id ?? null,
      featureKey: "open_api_diagnose",
      providerKey: "xingshu_open_api",
      modelName: "v1-geo-diagnose",
      mode: "local_sim",
      latencyMs: Date.now() - started,
      inputChars: JSON.stringify(parsed.data).length,
      outputChars: JSON.stringify(payload).length,
      status: "ok",
    });

    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof SsrfError) {
      return NextResponse.json(
        { error: err.message, code: "INVALID_OR_UNSAFE_URL" },
        { status: 400 }
      );
    }
    return jsonError(err);
  }
}
