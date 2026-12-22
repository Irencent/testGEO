import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand, mapProbeResultRow } from "@/lib/geo/mappers";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));

    if (!brand) {
      return NextResponse.json({ results: [], total: 0 });
    }

    const runId = searchParams.get("runId");
    const engine = searchParams.get("engine");
    const sentiment = searchParams.get("sentiment");
    const mentioned = searchParams.get("mentioned");
    const limitRaw = Number.parseInt(searchParams.get("limit") || "100", 10);
    const offsetRaw = Number.parseInt(searchParams.get("offset") || "0", 10);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(300, limitRaw)) : 100;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const clauses = ["r.brand_id = ?"];
    const args: Array<string | number> = [brand.id];

    if (runId && runId !== "all") {
      clauses.push("r.run_id = ?");
      args.push(runId);
    }
    if (engine && engine !== "all") {
      clauses.push("r.engine = ?");
      args.push(engine);
    }
    if (sentiment && sentiment !== "all") {
      clauses.push("r.sentiment = ?");
      args.push(sentiment);
    }
    if (mentioned === "true" || mentioned === "1") {
      clauses.push("r.brand_mentioned = 1");
    } else if (mentioned === "false" || mentioned === "0") {
      clauses.push("r.brand_mentioned = 0");
    }

    const where = clauses.join(" AND ");
    const db = getDb();

    const countRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM probe_results r WHERE ${where}`)
      .get(...args) as { cnt: number };

    const rows = db
      .prepare(
        `SELECT r.id, r.run_id, r.brand_id, r.prompt_id, p.query_text, p.intent_type,
                r.engine, r.response_text, r.brand_mentioned, r.mention_rank, r.sentiment,
                r.cited_urls_json, r.competitor_mentions_json, r.mode, r.created_at
         FROM probe_results r
         LEFT JOIN prompts p ON p.id = r.prompt_id
         WHERE ${where}
         ORDER BY r.created_at DESC, r.id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...args, limit, offset) as Parameters<typeof mapProbeResultRow>[0][];

    return NextResponse.json({
      results: rows.map(mapProbeResultRow),
      total: countRow?.cnt ?? 0,
    });
  } catch (err) {
    return jsonError(err);
  }
}
