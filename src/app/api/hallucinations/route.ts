import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { safeJsonParse } from "@/lib/utils";
import type {
  CorrectionPack,
  HallucinationSeverity,
  HallucinationStatus,
  HallucinationTicket,
} from "@/types/geo";

interface TicketRow {
  id: string;
  user_id: string;
  brand_id: string;
  probe_result_id: string | null;
  engine: string;
  severity: HallucinationSeverity;
  claim_text: string;
  truth_text: string;
  correction_pack_json: string | null;
  status: HallucinationStatus;
  created_at: string;
  updated_at: string;
}

function mapTicket(r: TicketRow): HallucinationTicket {
  return {
    id: r.id,
    user_id: r.user_id,
    brand_id: r.brand_id,
    probe_result_id: r.probe_result_id,
    engine: r.engine,
    severity: r.severity,
    claim_text: r.claim_text,
    truth_text: r.truth_text,
    correction_pack: r.correction_pack_json
      ? safeJsonParse<CorrectionPack | null>(r.correction_pack_json, null)
      : null,
    status: r.status,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const severity = searchParams.get("severity");
    const status = searchParams.get("status");

    if (!brand) {
      return NextResponse.json({
        tickets: [],
        summary: { total: 0, open: 0, in_progress: 0, resolved: 0, p0: 0, p1: 0, p2: 0 },
      });
    }

    const db = getDb();
    const allRows = db
      .prepare(
        `SELECT id, user_id, brand_id, probe_result_id, engine, severity, claim_text, truth_text,
                correction_pack_json, status, created_at, updated_at
         FROM hallucination_tickets
         WHERE user_id = ? AND brand_id = ?
         ORDER BY CASE severity WHEN 'P0' THEN 1 WHEN 'P1' THEN 2 ELSE 3 END, created_at DESC`
      )
      .all(user.id, brand.id) as TicketRow[];

    const summary = {
      total: allRows.length,
      open: allRows.filter((r) => r.status === "open").length,
      in_progress: allRows.filter((r) => r.status === "in_progress").length,
      resolved: allRows.filter((r) => r.status === "resolved").length,
      p0: allRows.filter((r) => r.severity === "P0").length,
      p1: allRows.filter((r) => r.severity === "P1").length,
      p2: allRows.filter((r) => r.severity === "P2").length,
    };

    const filtered = allRows.filter((r) => {
      if (severity && severity !== "all" && r.severity !== severity) return false;
      if (status && status !== "all" && r.status !== status) return false;
      return true;
    });

    return NextResponse.json({
      tickets: filtered.map(mapTicket),
      summary,
    });
  } catch (err) {
    return jsonError(err);
  }
}
