import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { runSiteGeoAudit, SsrfError } from "@/lib/geo/auditor";
import { mapAuditRow } from "@/lib/geo/mappers";
import type { SiteAudit } from "@/types/geo";

const auditBodySchema = z.object({
  url: z.string().trim().min(3, "请输入需要体检的网站域名或 URL").max(500, "URL 过长"),
  sample_mode: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = auditBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "请输入有效的网站 URL",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const authCtx = await getCurrentUser(req);
    const result = await runSiteGeoAudit(parsed.data.url, {
      sampleMode: parsed.data.sample_mode,
    });

    const id = `aud_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const now = new Date().toISOString();
    const userId = authCtx?.user.id ?? null;

    const db = getDb();
    db.prepare(
      `INSERT INTO site_audits
        (id, user_id, url, overall_score, scores_json, checks_json, recommendations_json, raw_signals_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      result.url,
      result.overall_score,
      JSON.stringify(result.scores),
      JSON.stringify(result.checks),
      JSON.stringify(result.recommendations),
      JSON.stringify(result.raw_signals),
      now
    );

    const audit: SiteAudit & { llms_txt_snippet: string } = {
      id,
      user_id: userId,
      url: result.url,
      overall_score: result.overall_score,
      scores: result.scores,
      checks: result.checks,
      recommendations: result.recommendations,
      raw_signals: result.raw_signals,
      created_at: now,
      llms_txt_snippet: result.llms_txt_snippet,
    };

    return NextResponse.json({
      audit,
      llms_txt_snippet: result.llms_txt_snippet,
    });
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

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const limitRaw = Number.parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(100, limitRaw))
      : 20;

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, url, overall_score, scores_json, checks_json, recommendations_json, raw_signals_json, created_at
         FROM site_audits
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(user.id, limit) as Array<{
      id: string;
      user_id: string | null;
      url: string;
      overall_score: number;
      scores_json: string;
      checks_json: string;
      recommendations_json: string;
      raw_signals_json: string;
      created_at: string;
    }>;

    return NextResponse.json({
      audits: rows.map(mapAuditRow),
    });
  } catch (err) {
    return jsonError(err);
  }
}
