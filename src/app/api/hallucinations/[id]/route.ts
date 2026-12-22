import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";
import type { CorrectionPack, HallucinationTicket } from "@/types/geo";

const patchSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved"]).optional(),
  severity: z.enum(["P0", "P1", "P2"]).optional(),
  truth_text: z.string().trim().max(2000).optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "更新参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT id, user_id, brand_id, probe_result_id, engine, severity, claim_text, truth_text,
                correction_pack_json, status, created_at, updated_at
         FROM hallucination_tickets WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as
      | (Omit<HallucinationTicket, "correction_pack"> & {
          correction_pack_json: string | null;
        })
      | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "幻觉工单不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const nextStatus = parsed.data.status ?? existing.status;
    const nextSeverity = parsed.data.severity ?? existing.severity;
    const nextTruth = parsed.data.truth_text ?? existing.truth_text;

    db.prepare(
      `UPDATE hallucination_tickets
       SET status = ?, severity = ?, truth_text = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(nextStatus, nextSeverity, nextTruth, now, id, user.id);

    const ticket: HallucinationTicket = {
      id: existing.id,
      user_id: existing.user_id,
      brand_id: existing.brand_id,
      probe_result_id: existing.probe_result_id,
      engine: existing.engine,
      severity: nextSeverity,
      claim_text: existing.claim_text,
      truth_text: nextTruth,
      correction_pack: existing.correction_pack_json
        ? safeJsonParse<CorrectionPack | null>(existing.correction_pack_json, null)
        : null,
      status: nextStatus,
      created_at: existing.created_at,
      updated_at: now,
    };

    return NextResponse.json({ ticket });
  } catch (err) {
    return jsonError(err);
  }
}
