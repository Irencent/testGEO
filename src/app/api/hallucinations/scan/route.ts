import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logApiCall } from "@/lib/geo/llm-client";
import { getUserBrand } from "@/lib/geo/mappers";
import { detectHallucinationCandidates } from "@/lib/geo/v2-arena";
import type { HallucinationTicket, KnowledgeFact } from "@/types/geo";

const scanSchema = z.object({
  brand_id: z.string().trim().optional(),
  limit: z.number().int().min(10).max(200).optional().default(80),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = scanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "扫描参数无效", code: "VALIDATION_ERROR" },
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

    const started = Date.now();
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

    const probeResults = db
      .prepare(
        `SELECT r.id, r.engine, r.response_text, r.brand_mentioned, r.sentiment, p.query_text
         FROM probe_results r
         LEFT JOIN prompts p ON p.id = r.prompt_id
         WHERE r.brand_id = ?
         ORDER BY r.created_at DESC
         LIMIT ?`
      )
      .all(brand.id, parsed.data.limit) as Array<{
      id: string;
      engine: string;
      response_text: string;
      brand_mentioned: number;
      sentiment: string;
      query_text?: string;
    }>;

    const existingRows = db
      .prepare(
        `SELECT probe_result_id FROM hallucination_tickets WHERE user_id = ? AND brand_id = ? AND probe_result_id IS NOT NULL`
      )
      .all(user.id, brand.id) as Array<{ probe_result_id: string }>;
    const existingSet = new Set(existingRows.map((x) => x.probe_result_id));

    const candidates = detectHallucinationCandidates({
      brand,
      facts,
      probeResults,
      existingProbeResultIds: existingSet,
    });

    const now = new Date().toISOString();
    const created: HallucinationTicket[] = [];
    const insertStmt = db.prepare(
      `INSERT INTO hallucination_tickets
        (id, user_id, brand_id, probe_result_id, engine, severity, claim_text, truth_text, correction_pack_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'open', ?, ?)`
    );

    for (const c of candidates) {
      const id = `hlc_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
      insertStmt.run(
        id,
        user.id,
        brand.id,
        c.probe_result_id,
        c.engine,
        c.severity,
        c.claim_text,
        c.truth_text,
        now,
        now
      );
      created.push({
        id,
        user_id: user.id,
        brand_id: brand.id,
        probe_result_id: c.probe_result_id,
        engine: c.engine,
        severity: c.severity,
        claim_text: c.claim_text,
        truth_text: c.truth_text,
        correction_pack: null,
        status: "open",
        created_at: now,
        updated_at: now,
      });
    }

    logApiCall({
      userId: user.id,
      brandId: brand.id,
      featureKey: "hallucination_scan",
      providerKey: "local_engine",
      modelName: "xingshu-fact-scanner",
      mode: "local_sim",
      latencyMs: Date.now() - started,
      inputChars: probeResults.length * 120,
      outputChars: created.length * 180,
      status: "ok",
    });

    return NextResponse.json(
      { created_count: created.length, tickets: created },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
