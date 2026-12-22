import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logApiCall } from "@/lib/geo/llm-client";
import { dispatchWebhookNotification } from "@/lib/geo/v2-strategy";
import { safeJsonParse } from "@/lib/utils";
import type { ScheduledJob, WebhookType } from "@/types/geo";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();

    const row = db
      .prepare(
        `SELECT id, user_id, brand_id, name, cron_label, engines_json, alert_threshold,
                webhook_url, webhook_type, is_active, created_at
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
          created_at: string;
        }
      | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "任务不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const started = Date.now();
    const latestRun = db
      .prepare(
        `SELECT visibility_score, mention_rate FROM probe_runs
         WHERE brand_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(row.brand_id) as { visibility_score: number; mention_rate: number } | undefined;

    const brandRow = db
      .prepare(`SELECT name FROM brands WHERE id = ?`)
      .get(row.brand_id) as { name: string } | undefined;

    const aviScore = latestRun?.visibility_score ?? 0;
    const isAlert = aviScore < Number(row.alert_threshold);
    const summaryText = `品牌：${brandRow?.name || "未命名品牌"}\n当前 AVI 能见度：${aviScore}（告警阈值 ${row.alert_threshold}）\n状态：${isAlert ? "触发告警，建议及时跟进" : "健康达标"}`;

    let webhookDispatched = false;
    let message = `巡检已执行（AVI=${aviScore}），未配置外部 Webhook URL。`;

    if (row.webhook_url && row.webhook_url.trim()) {
      const hookRes = await dispatchWebhookNotification({
        webhookUrl: row.webhook_url,
        webhookType: row.webhook_type,
        title: `星枢 GEO 巡检摘要 · ${row.name}`,
        text: summaryText,
      });
      webhookDispatched = hookRes.dispatched;
      message = hookRes.dispatched
        ? `巡检完成（AVI=${aviScore}），Webhook 推送成功（HTTP ${hookRes.statusCode}）。`
        : `巡检完成（AVI=${aviScore}），Webhook 推送失败：${hookRes.error}`;
    }

    const now = new Date().toISOString();
    const lastStatus = webhookDispatched
      ? `ok_webhook`
      : row.webhook_url.trim()
      ? "ok_webhook_failed"
      : "ok";

    db.prepare(
      `UPDATE scheduled_jobs SET last_run_at = ?, last_status = ? WHERE id = ? AND user_id = ?`
    ).run(now, lastStatus, row.id, user.id);

    logApiCall({
      userId: user.id,
      brandId: row.brand_id,
      featureKey: "scheduled_job_trigger",
      providerKey: row.webhook_type,
      modelName: "xingshu-scheduler",
      mode: row.webhook_url.trim() ? "live_api" : "local_sim",
      latencyMs: Date.now() - started,
      inputChars: summaryText.length,
      outputChars: message.length,
      status: "ok",
    });

    const job: ScheduledJob = {
      id: row.id,
      user_id: row.user_id,
      brand_id: row.brand_id,
      name: row.name,
      cron_label: row.cron_label,
      engines: safeJsonParse<string[]>(row.engines_json, []),
      alert_threshold: Number(row.alert_threshold),
      webhook_url: row.webhook_url,
      webhook_type: row.webhook_type,
      is_active: Boolean(row.is_active),
      last_run_at: now,
      last_status: lastStatus,
      created_at: row.created_at,
    };

    return NextResponse.json({
      job,
      webhook_dispatched: webhookDispatched,
      message,
      avi_score: aviScore,
    });
  } catch (err) {
    return jsonError(err);
  }
}
