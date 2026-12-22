import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { generateCorrectionPack } from "@/lib/geo/v2-arena";
import type { HallucinationSeverity, HallucinationStatus, HallucinationTicket } from "@/types/geo";

const fixSchema = z.object({
  truth_override: z.string().trim().max(2000).optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = fixSchema.safeParse(body);

    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, user_id, brand_id, probe_result_id, engine, severity, claim_text, truth_text, status, created_at
         FROM hallucination_tickets WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as
      | {
          id: string;
          user_id: string;
          brand_id: string;
          probe_result_id: string | null;
          engine: string;
          severity: HallucinationSeverity;
          claim_text: string;
          truth_text: string;
          status: HallucinationStatus;
          created_at: string;
        }
      | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "幻觉工单不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const brand = getUserBrand(user.id, row.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "关联品牌不存在", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const truthText =
      (parsed.success && parsed.data.truth_override) ||
      row.truth_text ||
      brand.description ||
      `${brand.name} 官方核验事实为准。`;

    const pack = await generateCorrectionPack({
      userId: user.id,
      brand,
      engine: row.engine,
      severity: row.severity,
      claimText: row.claim_text,
      truthText,
    });

    const now = new Date().toISOString();
    const nextStatus: HallucinationStatus =
      row.status === "open" ? "in_progress" : row.status;

    db.prepare(
      `UPDATE hallucination_tickets
       SET truth_text = ?, correction_pack_json = ?, status = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(truthText, JSON.stringify(pack), nextStatus, now, row.id, user.id);

    const ticket: HallucinationTicket = {
      id: row.id,
      user_id: row.user_id,
      brand_id: row.brand_id,
      probe_result_id: row.probe_result_id,
      engine: row.engine,
      severity: row.severity,
      claim_text: row.claim_text,
      truth_text: truthText,
      correction_pack: pack,
      status: nextStatus,
      created_at: row.created_at,
      updated_at: now,
    };

    return NextResponse.json({ ticket, correction_pack: pack });
  } catch (err) {
    return jsonError(err);
  }
}
