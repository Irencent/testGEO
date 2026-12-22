import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  ALL_PROVIDER_KEYS,
  ensureAllProvidersForUser,
  logApiCall,
  probeProviderConnectivity,
} from "@/lib/geo/llm-client";
import { isMaskedPlaceholder } from "@/lib/geo/mappers";

const testSchema = z.object({
  provider_key: z.enum(ALL_PROVIDER_KEYS as [string, ...string[]]),
  base_url: z.string().trim().max(300).optional(),
  api_key: z.string().trim().max(500).optional(),
  model_name: z.string().trim().max(120).optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    ensureAllProvidersForUser(user.id);
    const body = await req.json().catch(() => null);
    const parsed = testSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "测试参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT id, label, base_url, api_key, model_name
         FROM provider_configs
         WHERE user_id = ? AND provider_key = ?`
      )
      .get(user.id, parsed.data.provider_key) as
      | {
          id: string;
          label: string;
          base_url: string;
          api_key: string;
          model_name: string;
        }
      | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "未找到对应的模型配置", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const base_url = parsed.data.base_url || existing.base_url;
    const model_name = parsed.data.model_name || existing.model_name;
    const api_key =
      parsed.data.api_key && !isMaskedPlaceholder(parsed.data.api_key)
        ? parsed.data.api_key.trim()
        : existing.api_key;

    const testedAt = new Date().toISOString();
    const result = await probeProviderConnectivity(
      { base_url, api_key, model_name },
      10000
    );

    const statusText = result.ok
      ? "ok"
      : !api_key.trim()
      ? "missing_key"
      : `error: ${(result.error || "failed").slice(0, 120)}`;

    db.prepare(
      `UPDATE provider_configs
       SET last_tested_at = ?, last_status = ?
       WHERE id = ? AND user_id = ?`
    ).run(testedAt, statusText, existing.id, user.id);

    logApiCall({
      userId: user.id,
      featureKey: "provider_test",
      providerKey: parsed.data.provider_key,
      modelName: result.model || model_name,
      mode: api_key.trim() ? "live_api" : "local_sim",
      latencyMs: result.latencyMs,
      inputChars: 12,
      outputChars: result.content.length,
      status: result.ok ? "ok" : "error",
      errorMessage: result.error ?? null,
    });

    return NextResponse.json({
      ok: result.ok,
      latency_ms: result.latencyMs,
      status: result.ok ? "ok" : !api_key.trim() ? "missing_key" : "error",
      message: result.ok
        ? `连通成功（${result.model || model_name}，耗时 ${result.latencyMs}ms）`
        : result.error || "连接失败，请核查 Base URL、API Key 与模型名称",
      tested_at: testedAt,
    });
  } catch (err) {
    return jsonError(err);
  }
}
