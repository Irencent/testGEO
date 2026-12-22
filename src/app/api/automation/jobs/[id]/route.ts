import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";
import type { ScheduledJob, WebhookType } from "@/types/geo";

const patchJobSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  cron_label: z.string().trim().min(1).max(60).optional(),
  engines: z.array(z.string().trim()).min(1).optional(),
  alert_threshold: z.number().min(0).max(100).optional(),
  webhook_url: z.string().trim().max(400).optional(),
  webhook_type: z.enum(["feishu", "dingtalk", "wecom", "custom"]).optional(),
  is_active: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "任务更新参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT id, user_id, brand_id, name, cron_label, engines_json, alert_threshold,
                webhook_url, webhook_type, is_active, last_run_at, last_status, created_at
         FROM scheduled_jobs WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as
      | {
          id: string;
          user_id: string;
          brand_id: string;
          name: string;
          cron_label: string;
          engines_json: string;
          alert_threshold: number;
          webhook_url: string;
          webhook_type: WebhookType;
          is_active: number;
          last_run_at: string | null;
          last_status: string | null;
          created_at: string;
        }
      | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "任务不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const nextName = parsed.data.name ?? existing.name;
    const nextCron = parsed.data.cron_label ?? existing.cron_label;
    const nextEngines =
      parsed.data.engines ?? safeJsonParse<string[]>(existing.engines_json, []);
    const nextThreshold = parsed.data.alert_threshold ?? existing.alert_threshold;
    const nextWebhookUrl = parsed.data.webhook_url ?? existing.webhook_url;
    const nextWebhookType = parsed.data.webhook_type ?? existing.webhook_type;
    const nextActive =
      parsed.data.is_active !== undefined
        ? parsed.data.is_active
        : Boolean(existing.is_active);

    db.prepare(
      `UPDATE scheduled_jobs
       SET name = ?, cron_label = ?, engines_json = ?, alert_threshold = ?,
           webhook_url = ?, webhook_type = ?, is_active = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextName,
      nextCron,
      JSON.stringify(nextEngines),
      nextThreshold,
      nextWebhookUrl,
      nextWebhookType,
      nextActive ? 1 : 0,
      id,
      user.id
    );

    const job: ScheduledJob = {
      id: existing.id,
      user_id: existing.user_id,
      brand_id: existing.brand_id,
      name: nextName,
      cron_label: nextCron,
      engines: nextEngines,
      alert_threshold: Number(nextThreshold),
      webhook_url: nextWebhookUrl,
      webhook_type: nextWebhookType,
      is_active: nextActive,
      last_run_at: existing.last_run_at,
      last_status: existing.last_status,
      created_at: existing.created_at,
    };

    return NextResponse.json({ job });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();
    const res = db
      .prepare(`DELETE FROM scheduled_jobs WHERE id = ? AND user_id = ?`)
      .run(id, user.id);

    if (res.changes === 0) {
      return NextResponse.json(
        { error: "任务不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
