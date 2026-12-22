import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { ApiCallLog, ApiLogStats } from "@/types/geo";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const featureKey = searchParams.get("feature_key");
    const status = searchParams.get("status");
    const limitRaw = Number.parseInt(searchParams.get("limit") || "50", 10);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 50;

    const db = getDb();
    const allLogs = db
      .prepare(
        `SELECT id, user_id, brand_id, feature_key, provider_key, model_name, mode,
                latency_ms, input_chars, output_chars, status, error_message, created_at
         FROM api_call_logs
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 500`
      )
      .all(user.id) as ApiCallLog[];

    const totalCalls = allLogs.length;
    const liveCalls = allLogs.filter((l) => l.mode === "live_api").length;
    const errCalls = allLogs.filter((l) => l.status === "error").length;
    const avgLatency =
      totalCalls > 0
        ? Math.round(allLogs.reduce((s, l) => s + Number(l.latency_ms), 0) / totalCalls)
        : 0;

    const featureMap = new Map<string, { calls: number; latencySum: number; errs: number }>();
    const providerMap = new Map<string, { calls: number; live: number; latencySum: number }>();

    for (const l of allLogs) {
      const f = featureMap.get(l.feature_key) ?? { calls: 0, latencySum: 0, errs: 0 };
      f.calls++;
      f.latencySum += Number(l.latency_ms);
      if (l.status === "error") f.errs++;
      featureMap.set(l.feature_key, f);

      const p = providerMap.get(l.provider_key) ?? { calls: 0, live: 0, latencySum: 0 };
      p.calls++;
      if (l.mode === "live_api") p.live++;
      p.latencySum += Number(l.latency_ms);
      providerMap.set(l.provider_key, p);
    }

    const stats: ApiLogStats = {
      total_calls: totalCalls,
      live_api_calls: liveCalls,
      local_sim_calls: totalCalls - liveCalls,
      error_calls: errCalls,
      success_rate:
        totalCalls > 0
          ? Number((((totalCalls - errCalls) / totalCalls) * 100).toFixed(1))
          : 100,
      avg_latency_ms: avgLatency,
      total_input_chars: allLogs.reduce((s, l) => s + Number(l.input_chars), 0),
      total_output_chars: allLogs.reduce((s, l) => s + Number(l.output_chars), 0),
      by_feature: Array.from(featureMap.entries()).map(([feature_key, v]) => ({
        feature_key,
        calls: v.calls,
        avg_latency_ms: Math.round(v.latencySum / Math.max(1, v.calls)),
        error_calls: v.errs,
      })),
      by_provider: Array.from(providerMap.entries()).map(([provider_key, v]) => ({
        provider_key,
        calls: v.calls,
        live_calls: v.live,
        avg_latency_ms: Math.round(v.latencySum / Math.max(1, v.calls)),
      })),
    };

    const filtered = allLogs
      .filter((l) => {
        if (featureKey && featureKey !== "all" && l.feature_key !== featureKey) return false;
        if (status && status !== "all" && l.status !== status) return false;
        return true;
      })
      .slice(0, limit);

    return NextResponse.json({ logs: filtered, stats });
  } catch (err) {
    return jsonError(err);
  }
}
