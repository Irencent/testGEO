import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  ALL_PROVIDER_KEYS,
  ensureAllProvidersForUser,
  getRawProviderConfigs,
  maskProviderRow,
} from "@/lib/geo/llm-client";
import { isMaskedPlaceholder } from "@/lib/geo/mappers";

const providerKeyEnum = z.enum(ALL_PROVIDER_KEYS as [string, ...string[]]);

const providerItemSchema = z.object({
  provider_key: providerKeyEnum,
  base_url: z.string().trim().max(300).optional(),
  api_key: z.string().trim().max(500).optional(),
  clear_api_key: z.boolean().optional(),
  model_name: z.string().trim().max(120).optional(),
  is_enabled: z.boolean().optional(),
});

const batchSchema = z.object({
  providers: z.array(providerItemSchema).min(1),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const rows = getRawProviderConfigs(user.id);
    return NextResponse.json({
      providers: rows.map(maskProviderRow),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const { user } = await requireUser(req);
    ensureAllProvidersForUser(user.id);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "请求体无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const isBatch = Array.isArray((body as { providers?: unknown }).providers);
    const items = isBatch
      ? batchSchema.safeParse(body).data?.providers
      : providerItemSchema.safeParse(body).success
      ? [providerItemSchema.parse(body)]
      : null;

    if (!items || items.length === 0) {
      return NextResponse.json(
        { error: "模型配置参数校验失败", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const db = getDb();
    for (const item of items) {
      const existing = db
        .prepare(
          `SELECT id, base_url, api_key, model_name, is_enabled
           FROM provider_configs
           WHERE user_id = ? AND provider_key = ?`
        )
        .get(user.id, item.provider_key) as
        | {
            id: string;
            base_url: string;
            api_key: string;
            model_name: string;
            is_enabled: number;
          }
        | undefined;

      if (!existing) continue;

      const nextBaseUrl = item.base_url !== undefined ? item.base_url : existing.base_url;
      const nextModelName =
        item.model_name !== undefined ? item.model_name : existing.model_name;
      const nextEnabled =
        item.is_enabled !== undefined ? (item.is_enabled ? 1 : 0) : existing.is_enabled;

      let nextApiKey = existing.api_key;
      if (item.clear_api_key) {
        nextApiKey = "";
      } else if (
        item.api_key !== undefined &&
        !isMaskedPlaceholder(item.api_key)
      ) {
        nextApiKey = item.api_key.trim();
      }

      db.prepare(
        `UPDATE provider_configs
         SET base_url = ?, api_key = ?, model_name = ?, is_enabled = ?
         WHERE id = ? AND user_id = ?`
      ).run(nextBaseUrl, nextApiKey, nextModelName, nextEnabled, existing.id, user.id);
    }

    const updatedRows = getRawProviderConfigs(user.id);
    return NextResponse.json({
      providers: updatedRows.map(maskProviderRow),
    });
  } catch (err) {
    return jsonError(err);
  }
}
