import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getRawProviderConfigs,
  logApiCall,
  probeProviderConnectivity,
} from "@/lib/geo/llm-client";

const bodySchema = z.object({
  provider_keys: z.array(z.string().trim()).optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = bodySchema.safeParse(body);
    const filterKeys = parsed.success && parsed.data.provider_keys?.length
      ? new Set(parsed.data.provider_keys)
      : null;

    const allRows = getRawProviderConfigs(user.id);
    const targetRows = filterKeys
      ? allRows.filter((r) => filterKeys.has(r.provider_key))
      : allRows;

    const db = getDb();
    const results = await Promise.all(
      targetRows.map(async (row) => {
        const hasKey = Boolean(row.api_key && row.api_key.trim().length > 0);
        const testedAt = new Date().toISOString();

        if (!hasKey) {
          return {
            provider_key: row.provider_key,
            label: row.label,
            has_api_key: false,
            is_enabled: Boolean(row.is_enabled),
            ok: false,
            mode: "local_sim" as const,
            latency_ms: 0,
            status: "missing_key",
            message: "未配置 API Key，当前自动使用本地仿真模式",
            tested_at: testedAt,
          };
        }

        const res = await probeProviderConnectivity(
          {
            base_url: row.base_url,
            api_key: row.api_key,
            model_name: row.model_name,
          },
          10000
        );

        const statusText = res.ok
          ? "ok"
          : `error: ${(res.error || "failed").slice(0, 120)}`;

        db.prepare(
          `UPDATE provider_configs SET last_tested_at = ?, last_status = ? WHERE id = ? AND user_id = ?`
        ).run(testedAt, statusText, row.id, user.id);

        logApiCall({
          userId: user.id,
          featureKey: "provider_test_all",
          providerKey: row.provider_key,
          modelName: res.model || row.model_name,
          mode: "live_api",
          latencyMs: res.latencyMs,
          inputChars: 12,
          outputChars: res.content.length,
          status: res.ok ? "ok" : "error",
          errorMessage: res.error ?? null,
        });

        return {
          provider_key: row.provider_key,
          label: row.label,
          has_api_key: true,
          is_enabled: Boolean(row.is_enabled),
          ok: res.ok,
          mode: "live_api" as const,
          latency_ms: res.latencyMs,
          status: res.ok ? "ok" : "error",
          message: res.ok
            ? `连通成功（${res.model || row.model_name}）`
            : res.error || "连接失败",
          tested_at: testedAt,
        };
      })
    );

    const configured = results.filter((r) => r.has_api_key);
    const passed = configured.filter((r) => r.ok);
    const failed = configured.filter((r) => !r.ok);
    const avgLatency =
      passed.length > 0
        ? Math.round(passed.reduce((s, r) => s + r.latency_ms, 0) / passed.length)
        : 0;

    return NextResponse.json({
      results,
      summary: {
        total: results.length,
        configured: configured.length,
        passed: passed.length,
        failed: failed.length,
        avg_latency_ms: avgLatency,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
