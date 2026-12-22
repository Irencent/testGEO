import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { SsrfError } from "@/lib/geo/auditor";
import { getUserBrand } from "@/lib/geo/mappers";
import { extractFactsFromInput } from "@/lib/geo/v2-knowledge";
import type { KnowledgeFact } from "@/types/geo";

const extractSchema = z.object({
  brand_id: z.string().trim().optional(),
  raw_text: z.string().trim().optional(),
  source_url: z.string().trim().optional(),
  save: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = extractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "抽取参数无效", code: "VALIDATION_ERROR" },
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

    const extracted = await extractFactsFromInput({
      userId: user.id,
      brand,
      rawText: parsed.data.raw_text,
      sourceUrl: parsed.data.source_url,
    });

    const now = new Date().toISOString();
    const facts: KnowledgeFact[] = [];
    const db = getDb();
    const insertStmt = db.prepare(
      `INSERT INTO knowledge_facts
        (id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    );

    for (const f of extracted.facts) {
      const id = `kfc_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
      if (parsed.data.save) {
        insertStmt.run(
          id,
          user.id,
          brand.id,
          f.category,
          f.title,
          f.content,
          f.source_url,
          f.confidence,
          now,
          now
        );
      }
      facts.push({
        id,
        user_id: user.id,
        brand_id: brand.id,
        category: f.category,
        title: f.title,
        content: f.content,
        source_url: f.source_url,
        confidence: f.confidence,
        verified: false,
        created_at: now,
        updated_at: now,
      });
    }

    return NextResponse.json(
      {
        extracted_count: facts.length,
        facts,
        mode: extracted.mode,
      },
      { status: parsed.data.save ? 201 : 200 }
    );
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
