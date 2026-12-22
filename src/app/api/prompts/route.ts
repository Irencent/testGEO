import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkPromptQuota, jsonError, requireUser } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { getUserBrand, mapPromptRow } from "@/lib/geo/mappers";

const intentEnum = z.enum([
  "brand",
  "comparison",
  "recommendation",
  "problem",
  "review",
]);

const singlePromptSchema = z.object({
  brand_id: z.string().trim().optional(),
  query_text: z.string().trim().min(2, "提示词内容至少需要 2 个字").max(260),
  intent_type: intentEnum.optional().default("recommendation"),
  category: z.string().trim().max(50).optional().default("通用场景"),
  is_active: z.boolean().optional().default(true),
});

const batchPromptSchema = z.object({
  brand_id: z.string().trim().optional(),
  prompts: z
    .array(
      z.object({
        query_text: z.string().trim().min(2).max(260),
        intent_type: intentEnum.optional().default("recommendation"),
        category: z.string().trim().max(50).optional().default("通用场景"),
        is_active: z.boolean().optional().default(true),
      })
    )
    .min(1, "至少需要提供 1 条提示词")
    .max(50, "单次批量添加最多 50 条"),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brandIdParam = searchParams.get("brandId");
    const intent = searchParams.get("intent");
    const q = (searchParams.get("q") || "").trim();

    const brand = getUserBrand(user.id, brandIdParam);
    const quota = checkPromptQuota(user.id, 0);
    if (!brand) {
      return NextResponse.json({
        prompts: [],
        quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
      });
    }

    const clauses = ["brand_id = ?"];
    const args: Array<string | number> = [brand.id];

    if (intent && intent !== "all") {
      clauses.push("intent_type = ?");
      args.push(intent);
    }
    if (q) {
      clauses.push("(query_text LIKE ? OR category LIKE ?)");
      args.push(`%${q}%`, `%${q}%`);
    }

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, brand_id, query_text, intent_type, category, is_active, created_at
         FROM prompts
         WHERE ${clauses.join(" AND ")}
         ORDER BY created_at DESC`
      )
      .all(...args) as Parameters<typeof mapPromptRow>[0][];

    return NextResponse.json({
      prompts: rows.map(mapPromptRow),
      quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "请求体不能为空", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const isBatch = Array.isArray((body as { prompts?: unknown }).prompts);

    if (isBatch) {
      const parsed = batchPromptSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: parsed.error.issues[0]?.message || "批量提示词参数无效",
            code: "VALIDATION_ERROR",
          },
          { status: 400 }
        );
      }

      const brand = getUserBrand(user.id, parsed.data.brand_id);
      if (!brand) {
        return NextResponse.json(
          { error: "请先创建品牌档案后再添加提示词", code: "BRAND_NOT_FOUND" },
          { status: 404 }
        );
      }

      const quotaCheck = checkPromptQuota(user.id, parsed.data.prompts.length);
      if (!quotaCheck.allowed) {
        return NextResponse.json(
          {
            error: `当前套餐监测词配额不足（已用 ${quotaCheck.used}/${quotaCheck.limit}，本次需新增 ${parsed.data.prompts.length} 条），请升级套餐后继续添加。`,
            code: "QUOTA_EXCEEDED",
            details: {
              resource: "prompts",
              used: quotaCheck.used,
              limit: quotaCheck.limit,
              required: parsed.data.prompts.length,
            },
          },
          { status: 402 }
        );
      }

      const now = new Date().toISOString();
      const createdIds: string[] = [];

      withTransaction((tx) => {
        const stmt = tx.prepare(
          `INSERT INTO prompts (id, brand_id, query_text, intent_type, category, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const p of parsed.data.prompts) {
          const id = `prm_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
          stmt.run(
            id,
            brand.id,
            p.query_text,
            p.intent_type,
            p.category,
            p.is_active ? 1 : 0,
            now
          );
          createdIds.push(id);
        }
      });

      const db = getDb();
      const placeholders = createdIds.map(() => "?").join(",");
      const rows = db
        .prepare(
          `SELECT id, brand_id, query_text, intent_type, category, is_active, created_at
           FROM prompts WHERE id IN (${placeholders})`
        )
        .all(...createdIds) as Parameters<typeof mapPromptRow>[0][];

      const updatedQuota = checkPromptQuota(user.id, 0);
      return NextResponse.json(
        {
          prompts: rows.map(mapPromptRow),
          quota: {
            used: updatedQuota.used,
            limit: updatedQuota.limit,
            remaining: updatedQuota.remaining,
          },
        },
        { status: 201 }
      );
    }

    // Single create
    const parsed = singlePromptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "提示词参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案后再添加提示词", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const quotaCheck = checkPromptQuota(user.id, 1);
    if (!quotaCheck.allowed) {
      return NextResponse.json(
        {
          error: `当前套餐监测词配额已满（${quotaCheck.used}/${quotaCheck.limit}），请升级套餐以解锁更多高意图提示词。`,
          code: "QUOTA_EXCEEDED",
          details: {
            resource: "prompts",
            used: quotaCheck.used,
            limit: quotaCheck.limit,
            required: 1,
          },
        },
        { status: 402 }
      );
    }

    const id = `prm_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();
    const db = getDb();
    db.prepare(
      `INSERT INTO prompts (id, brand_id, query_text, intent_type, category, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      brand.id,
      parsed.data.query_text,
      parsed.data.intent_type,
      parsed.data.category,
      parsed.data.is_active ? 1 : 0,
      now
    );

    const row = db
      .prepare(
        `SELECT id, brand_id, query_text, intent_type, category, is_active, created_at
         FROM prompts WHERE id = ?`
      )
      .get(id) as Parameters<typeof mapPromptRow>[0];

    const updatedQuota = checkPromptQuota(user.id, 0);
    return NextResponse.json(
      {
        prompt: mapPromptRow(row),
        quota: {
          used: updatedQuota.used,
          limit: updatedQuota.limit,
          remaining: updatedQuota.remaining,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
