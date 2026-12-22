"use client";

import React from "react";
import {
  KeyRound,
  Save,
  PlugZap,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Info,
  Trash2,
  Gauge,
} from "lucide-react";
import type { ProviderConfig, ProviderKey } from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch } from "@/components/dashboard/api";
import { PROVIDER_META } from "@/components/dashboard/constants";
import { PageHeader, StatusPill } from "@/components/dashboard/ui";
import { formatDateTime, cn } from "@/lib/utils";

interface DraftProviderState {
  base_url: string;
  api_key: string;
  model_name: string;
  is_enabled: boolean;
}

interface TestFeedback {
  ok: boolean;
  mode?: "live_api" | "local_sim";
  latency_ms?: number;
  message: string;
}

interface TestAllSummary {
  total: number;
  configured: number;
  passed: number;
  failed: number;
  avg_latency_ms: number;
}

export default function SettingsPage() {
  const { showToast } = useDashboard();
  const [providers, setProviders] = React.useState<ProviderConfig[]>([]);
  const [drafts, setDrafts] = React.useState<Record<string, DraftProviderState>>(
    {}
  );
  const [loading, setLoading] = React.useState(true);
  const [savingKey, setSavingKey] = React.useState<ProviderKey | null>(null);
  const [testingKey, setTestingKey] = React.useState<ProviderKey | null>(null);
  const [testingAll, setTestingAll] = React.useState(false);
  const [testAllSummary, setTestAllSummary] =
    React.useState<TestAllSummary | null>(null);
  const [testFeedback, setTestFeedback] = React.useState<
    Record<string, TestFeedback>
  >({});

  const initDrafts = (list: ProviderConfig[]) => {
    const map: Record<string, DraftProviderState> = {};
    for (const p of list) {
      map[p.provider_key] = {
        base_url: p.base_url,
        api_key: "",
        model_name: p.model_name,
        is_enabled: p.is_enabled,
      };
    }
    setDrafts(map);
  };

  const fetchProviders = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ providers: ProviderConfig[] }>(
        "/api/settings/providers"
      );
      const list = res.providers ?? [];
      setProviders(list);
      initDrafts(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载模型配置失败", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  React.useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  const updateDraft = (
    key: ProviderKey,
    patch: Partial<DraftProviderState>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const handleSave = async (provider: ProviderConfig, clearKey = false) => {
    const draft = drafts[provider.provider_key];
    if (!draft) return;
    setSavingKey(provider.provider_key);
    try {
      const payload: Record<string, unknown> = {
        provider_key: provider.provider_key,
        base_url: draft.base_url.trim(),
        model_name: draft.model_name.trim(),
        is_enabled: draft.is_enabled,
      };
      if (clearKey) {
        payload.clear_api_key = true;
      } else if (draft.api_key.trim()) {
        payload.api_key = draft.api_key.trim();
      }
      const res = await apiFetch<{ providers: ProviderConfig[] }>(
        "/api/settings/providers",
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
      setProviders(res.providers ?? []);
      updateDraft(provider.provider_key, { api_key: "" });
      showToast(
        clearKey
          ? `已清除 ${provider.label} API Key`
          : `已保存 ${provider.label} 接口配置`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSavingKey(null);
    }
  };

  const handleTest = async (provider: ProviderConfig) => {
    const draft = drafts[provider.provider_key];
    setTestingKey(provider.provider_key);
    try {
      const res = await apiFetch<{
        ok: boolean;
        latency_ms?: number;
        status: string;
        message: string;
      }>("/api/settings/providers/test", {
        method: "POST",
        body: JSON.stringify({
          provider_key: provider.provider_key,
          base_url: draft?.base_url.trim() || undefined,
          api_key: draft?.api_key.trim() || undefined,
          model_name: draft?.model_name.trim() || undefined,
        }),
      });
      setTestFeedback((prev) => ({
        ...prev,
        [provider.provider_key]: {
          ok: res.ok,
          mode: provider.has_api_key || Boolean(draft?.api_key.trim()) ? "live_api" : "local_sim",
          latency_ms: res.latency_ms,
          message: res.message,
        },
      }));
      showToast(res.message, res.ok ? "success" : "info");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "测试连接失败";
      setTestFeedback((prev) => ({
        ...prev,
        [provider.provider_key]: { ok: false, message: msg },
      }));
      showToast(msg, "error");
    } finally {
      setTestingKey(null);
    }
  };

  const handleTestAll = async () => {
    setTestingAll(true);
    try {
      const res = await apiFetch<{
        results: Array<{
          provider_key: ProviderKey;
          label: string;
          has_api_key: boolean;
          is_enabled: boolean;
          ok: boolean;
          mode: "live_api" | "local_sim";
          latency_ms: number;
          status: string;
          message: string;
          tested_at: string;
        }>;
        summary: TestAllSummary;
      }>("/api/settings/providers/test-all", {
        method: "POST",
        body: JSON.stringify({}),
      });

      const nextFeedback: Record<string, TestFeedback> = {};
      for (const item of res.results ?? []) {
        nextFeedback[item.provider_key] = {
          ok: item.ok,
          mode: item.mode,
          latency_ms: item.latency_ms,
          message: item.message,
        };
      }
      setTestFeedback((prev) => ({ ...prev, ...nextFeedback }));
      setTestAllSummary(res.summary);
      showToast(
        `批量测速完成：${res.summary.total} 个网关，${res.summary.passed} 通过 / ${res.summary.failed} 失败，均延迟 ${res.summary.avg_latency_ms}ms`,
        res.summary.failed > 0 ? "info" : "success"
      );
      await fetchProviders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "批量测速失败", "error");
    } finally {
      setTestingAll(false);
    }
  };

  const liveCount = providers.filter((p) => p.has_api_key && p.is_enabled).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="模型网关与系统设置"
        description="统一接入 10 大主流大模型及自定义 OpenAI 兼容网关（DeepSeek、豆包、元宝、Kimi、千问、ChatGPT、Perplexity、Gemini、Claude、自定义网关）"
        actions={
          <button
            type="button"
            onClick={handleTestAll}
            disabled={testingAll || loading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {testingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Gauge className="h-4 w-4" />
            )}
            {testingAll ? "正在并发测速..." : "一键全模型批量测速"}
          </button>
        }
      />

      {/* Hybrid Mode Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50/90 to-sky-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Info className="h-4 w-4" />
          </div>
          <div className="text-xs leading-relaxed text-slate-700">
            <p className="font-semibold text-slate-900">
              混合智脑网关（实时 API ↔ 本地高保真仿真）
            </p>
            <p className="mt-0.5">
              未配置 Key 时自动降级至本地高保真仿真引擎，保障全功能零阻断；启用真实 Key 后自动切换为<strong>实时 API 探测、竞技场与内容生成</strong>（密钥脱敏存储，绝不回传明文）。
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-xs">
          <StatusPill className="bg-emerald-50 text-emerald-700 border-emerald-200">
            实时API：{liveCount}
          </StatusPill>
          <StatusPill className="bg-white text-slate-600 border-slate-200">
            总网关：{providers.length}
          </StatusPill>
        </div>
      </div>

      {/* Batch Test Summary */}
      {testAllSummary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "检测网关总数", value: testAllSummary.total, cls: "text-slate-900" },
            { label: "已配 Key 数", value: testAllSummary.configured, cls: "text-indigo-600" },
            { label: "连通通过", value: testAllSummary.passed, cls: "text-emerald-600" },
            { label: "连接失败", value: testAllSummary.failed, cls: testAllSummary.failed > 0 ? "text-rose-600" : "text-slate-400" },
            { label: "平均延迟", value: `${testAllSummary.avg_latency_ms}ms`, cls: "text-sky-600" },
          ].map((stat) => (
            <div key={stat.label} className="xs-card px-4 py-3 text-center">
              <p className="text-[11px] text-slate-500">{stat.label}</p>
              <p className={cn("mt-1 text-lg font-bold tabular-nums", stat.cls)}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="xs-card flex h-64 items-center justify-center text-sm text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          正在加载 10 大模型网关配置...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {providers.map((p) => {
            const draft = drafts[p.provider_key];
            const fb = testFeedback[p.provider_key];
            const isSaving = savingKey === p.provider_key;
            const isTesting = testingKey === p.provider_key;
            const meta = PROVIDER_META[p.provider_key] ?? {
              badge: "AI",
              vendor: "OpenAI 兼容",
              region: "custom" as const,
              color: "#4F46E5",
            };

            return (
              <div key={p.provider_key} className="xs-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-sm"
                      style={{ backgroundColor: meta.color }}
                    >
                      {meta.badge}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                        <h3 className="text-sm font-bold text-slate-900">
                          {p.label}
                        </h3>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          {meta.vendor}
                        </span>
                        <StatusPill
                          className={
                            p.has_api_key && p.is_enabled
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }
                        >
                          {p.has_api_key && p.is_enabled
                            ? "实时API模式"
                            : "本地仿真回退"}
                        </StatusPill>
                      </div>
                      {p.last_tested_at && (
                        <p className="mt-1 text-[11px] text-slate-400">
                          最近测速：{formatDateTime(p.last_tested_at)}
                          {p.last_status ? ` · ${p.last_status}` : ""}
                        </p>
                      )}
                    </div>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <span>启用</span>
                    <input
                      type="checkbox"
                      checked={Boolean(draft?.is_enabled)}
                      onChange={(e) =>
                        updateDraft(p.provider_key, {
                          is_enabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Base URL（OpenAI 兼容端点）
                    </label>
                    <input
                      type="text"
                      value={draft?.base_url ?? ""}
                      onChange={(e) =>
                        updateDraft(p.provider_key, {
                          base_url: e.target.value,
                        })
                      }
                      placeholder={
                        p.provider_key === "custom_gateway"
                          ? "https://your-gateway.example.com/v1"
                          : "https://api.example.com/v1"
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      模型名称 (Model)
                    </label>
                    <input
                      type="text"
                      value={draft?.model_name ?? ""}
                      onChange={(e) =>
                        updateDraft(p.provider_key, {
                          model_name: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      API Key{" "}
                      {p.has_api_key && (
                        <span className="text-emerald-600 font-normal">
                          （已保存：{p.api_key_masked}）
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={draft?.api_key ?? ""}
                      onChange={(e) =>
                        updateDraft(p.provider_key, { api_key: e.target.value })
                      }
                      placeholder={
                        p.has_api_key ? "留空则保留原 Key" : "sk-..."
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {fb && (
                  <div
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs",
                      fb.ok
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    )}
                  >
                    {fb.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="flex-1 truncate">{fb.message}</span>
                    {fb.mode && (
                      <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold">
                        {fb.mode === "live_api" ? "LIVE" : "SIM"}
                      </span>
                    )}
                    {fb.latency_ms !== undefined && (
                      <span className="font-mono text-[11px] tabular-nums">
                        {fb.latency_ms}ms
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div>
                    {p.has_api_key && (
                      <button
                        type="button"
                        onClick={() => handleSave(p, true)}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        清除 Key
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTest(p)}
                      disabled={isTesting || testingAll}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {isTesting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlugZap className="h-3.5 w-3.5 text-sky-600" />
                      )}
                      测试连接
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSave(p, false)}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      保存
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
