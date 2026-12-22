import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { safeJsonParse } from "@/lib/utils";
import type { ScheduledJob, WebhookType } from "@/types/geo";

interface JobRow {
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

function mapJob(r: JobRow): ScheduledJob {
  return {
    id: r.id,
    user_id: r.user_id,
    brand_id: r.brand_id,
    name: r.name,
    cron_label: r.cron_label,
    engines: safeJsonParse<string[]>(r.engines_json, []),
    alert_threshold: Number(r.alert_threshold),
    webhook_url: r.webhook_url,
    webhook_type: r.webhook_type,
    is_active: Boolean(r.is_active),
    last_run_at: r.last_run_at,
    last_status: r.last_status,
    created_at: r.created_at,
  };
}

const createJobSchema = z.object({
  brand_id: z.string().trim().optional(),
  name: z.string().trim().min(1, "请输入任务名称").max(100),
  cron_label: z.string().trim().min(1).max(60).optional().default("每天 09:00"),
  engines: z.array(z.string().trim()).min(1).optional().default(["deepseek", "doubao", "qwen"]),
  alert_threshold: z.number().min(0).max(100).optional().default(60),
  webhook_url: z.string().trim().max(400).optional().default(""),
  webhook_type: z.enum(["feishu", "dingtalk", "wecom", "custom"]).optional().default("feishu"),
  is_active: z.boolean().optional().default(true),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));

    const db = getDb();
    const rows = brand
      ? (db
          .prepare(
            `SELECT id, user_id, brand_id, name, cron_label, engines_json, alert_threshold,
                    webhook_url, webhook_type, is_active, last_run_at, last_status, created_at
             FROM scheduled_jobs WHERE user_id = ? AND brand_id = ? ORDER BY created_at DESC`
          )
          .all(user.id, brand.id) as JobRow[])
      : (db
          .prepare(
            `SELECT id, user_id, brand_id, name, cron_label, engines_json, alert_threshold,
                    webhook_url, webhook_type, is_active, last_run_at, last_status, created_at
             FROM scheduled_jobs WHERE user_id = ? ORDER BY created_at DESC`
          )
          .all(user.id) as JobRow[]);

    return NextResponse.json({ jobs: rows.map(mapJob) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = createJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "任务参数无效",
          code: "VALIDATION_ERROR",
        },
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

    const id = `job_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();
    const db = getDb();

    db.prepare(
      `INSERT INTO scheduled_jobs
        (id, user_id, brand_id, name, cron_label, engines_json, alert_threshold, webhook_url, webhook_type, is_active, last_run_at, last_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`
    ).run(
      id,
      user.id,
      brand.id,
      parsed.data.name,
      parsed.data.cron_label,
      JSON.stringify(parsed.data.engines),
      parsed.data.alert_threshold,
      parsed.data.webhook_url,
      parsed.data.webhook_type,
      parsed.data.is_active ? 1 : 0,
      now
    );

    const job: ScheduledJob = {
      id,
      user_id: user.id,
      brand_id: brand.id,
      name: parsed.data.name,
      cron_label: parsed.data.cron_label,
      engines: parsed.data.engines,
      alert_threshold: parsed.data.alert_threshold,
      webhook_url: parsed.data.webhook_url,
      webhook_type: parsed.data.webhook_type,
      is_active: parsed.data.is_active,
      last_run_at: null,
      last_status: null,
      created_at: now,
    };

    return NextResponse.json({ job }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
