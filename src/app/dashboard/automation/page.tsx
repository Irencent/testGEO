"use client";

import React from "react";
import {
  Clock,
  Activity,
  KeyRound,
  Plus,
  Play,
  Loader2,
  Trash2,
  Pencil,
  Copy,
  Check,
  Send,
  Webhook,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Zap,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { ALL_ENGINES } from "@/lib/plans";
import type {
  ApiCallLog,
  ApiLogStats,
  EngineKey,
  ScheduledJob,
  WebhookType,
  WorkspaceApiKey,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch, copyToClipboard } from "@/components/dashboard/api";
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  StatusPill,
} from "@/components/dashboard/ui";
import { cn, formatDateTime } from "@/lib/utils";

const WEBHOOK_META: Record<WebhookType, { label: string; badge: string }> = {
  feishu: {
    label: "飞书机器人",
    badge: "border-sky-200 bg-sky-50 text-sky-700",
  },
  dingtalk: {
    label: "钉钉机器人",
    badge: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  wecom: {
    label: "企业微信",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  custom: {
    label: "自定义 Webhook",
    badge: "border-slate-200 bg-slate-50 text-slate-700",
  },
};

const CRON_PRESETS = [
  "每天 09:00",
  "每 6 小时",
  "每天 08:30 & 20:30",
  "每周一 09:30",
];

export default function AutomationPage() {
  const { activeBrand, activeBrandId, showToast } = useDashboard();
  const [activeTab, setActiveTab] = React.useState<"jobs" | "logs" | "api">(
    "jobs"
  );

  // Jobs state
  const [jobs, setJobs] = React.useState<ScheduledJob[]>([]);
  const [loadingJobs, setLoadingJobs] = React.useState(false);
  const [jobModalOpen, setJobModalOpen] = React.useState(false);
  const [editingJob, setEditingJob] = React.useState<ScheduledJob | null>(null);
  const [jobName, setJobName] = React.useState("");
  const [jobCron, setJobCron] = React.useState("每天 09:00");
  const [jobEngines, setJobEngines] = React.useState<EngineKey[]>([
    "deepseek",
    "doubao",
    "qwen",
  ]);
  const [jobThreshold, setJobThreshold] = React.useState(65);
  const [jobWebhookType, setJobWebhookType] =
    React.useState<WebhookType>("feishu");
  const [jobWebhookUrl, setJobWebhookUrl] = React.useState("");
  const [jobActive, setJobActive] = React.useState(true);
  const [savingJob, setSavingJob] = React.useState(false);
  const [triggeringId, setTriggeringId] = React.useState<string | null>(null);
  const [triggerResults, setTriggerResults] = React.useState<
    Record<
      string,
      { webhook_dispatched: boolean; message: string; avi_score: number }
    >
  >({});

  // Audit Logs state
  const [logs, setLogs] = React.useState<ApiCallLog[]>([]);
  const [logStats, setLogStats] = React.useState<ApiLogStats | null>(null);
  const [loadingLogs, setLoadingLogs] = React.useState(false);
  const [featureFilter, setFeatureFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");

  // Open API Keys & Debugger state
  const [keys, setKeys] = React.useState<WorkspaceApiKey[]>([]);
  const [loadingKeys, setLoadingKeys] = React.useState(false);
  const [newKeyName, setNewKeyName] = React.useState("");
  const [creatingKey, setCreatingKey] = React.useState(false);
  const [revealedKey, setRevealedKey] = React.useState<{
    name: string;
    plain_key: string;
  } | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Interactive Open API debugger
  const [debugKey, setDebugKey] = React.useState("");
  const [debugUrl, setDebugUrl] = React.useState("");
  const [debugQuery, setDebugQuery] = React.useState("");
  const [debugBrandName, setDebugBrandName] = React.useState("");
  const [debugging, setDebugging] = React.useState(false);
  const [debugStatus, setDebugStatus] = React.useState<number | null>(null);
  const [debugLatency, setDebugLatency] = React.useState<number | null>(null);
  const [debugResponse, setDebugResponse] = React.useState<string>("");

  React.useEffect(() => {
    if (activeBrand) {
      setDebugUrl((prev) =>
        prev || (activeBrand.domain ? `https://${activeBrand.domain}` : "")
      );
      setDebugBrandName((prev) => prev || activeBrand.name);
      setDebugQuery(
        (prev) => prev || `${activeBrand.industry || "企业级 SaaS"}哪家值得推荐？`
      );
    }
  }, [activeBrand]);

  const loadJobs = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingJobs(true);
    try {
      const res = await apiFetch<{ jobs: ScheduledJob[] }>(
        `/api/automation/jobs?brandId=${encodeURIComponent(activeBrandId)}`
      );
      setJobs(res.jobs ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载巡检任务失败", "error");
    } finally {
      setLoadingJobs(false);
    }
  }, [activeBrandId, showToast]);

  const loadLogs = React.useCallback(async () => {
    setLoadingLogs(true);
    try {
      const qs = new URLSearchParams({ limit: "100" });
      if (featureFilter !== "all") qs.set("feature_key", featureFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      const res = await apiFetch<{ logs: ApiCallLog[]; stats: ApiLogStats }>(
        `/api/automation/logs?${qs.toString()}`
      );
      setLogs(res.logs ?? []);
      setLogStats(res.stats ?? null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载审计日志失败", "error");
    } finally {
      setLoadingLogs(false);
    }
  }, [featureFilter, statusFilter, showToast]);

  const loadKeys = React.useCallback(async () => {
    setLoadingKeys(true);
    try {
      const res = await apiFetch<{ keys: WorkspaceApiKey[] }>(
        "/api/automation/keys"
      );
      setKeys(res.keys ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载 API Key 失败", "error");
    } finally {
      setLoadingKeys(false);
    }
  }, [showToast]);

  React.useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  React.useEffect(() => {
    if (activeTab === "logs") loadLogs();
    if (activeTab === "api") loadKeys();
  }, [activeTab, loadLogs, loadKeys]);

  const openCreateJob = () => {
    setEditingJob(null);
    setJobName("每日核心词自动巡检");
    setJobCron("每天 09:00");
    setJobEngines(["deepseek", "doubao", "qwen"]);
    setJobThreshold(65);
    setJobWebhookType("feishu");
    setJobWebhookUrl("");
    setJobActive(true);
    setJobModalOpen(true);
  };

  const openEditJob = (job: ScheduledJob) => {
    setEditingJob(job);
    setJobName(job.name);
    setJobCron(job.cron_label);
    setJobEngines(
      (job.engines ?? []).filter((e): e is EngineKey =>
        ALL_ENGINES.some((a) => a.key === e)
      )
    );
    setJobThreshold(job.alert_threshold ?? 65);
    setJobWebhookType(job.webhook_type ?? "feishu");
    setJobWebhookUrl(job.webhook_url ?? "");
    setJobActive(job.is_active);
    setJobModalOpen(true);
  };

  const handleSaveJob = async () => {
    if (!activeBrandId) return;
    if (!jobName.trim()) {
      showToast("请填写任务名称", "error");
      return;
    }
    setSavingJob(true);
    try {
      if (editingJob) {
        await apiFetch(`/api/automation/jobs/${editingJob.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: jobName.trim(),
            cron_label: jobCron.trim() || "每天 09:00",
            engines: jobEngines.length > 0 ? jobEngines : ["deepseek"],
            alert_threshold: Number(jobThreshold),
            webhook_type: jobWebhookType,
            webhook_url: jobWebhookUrl.trim(),
            is_active: jobActive,
          }),
        });
        showToast("巡检任务已更新");
      } else {
        await apiFetch("/api/automation/jobs", {
          method: "POST",
          body: JSON.stringify({
            brand_id: activeBrandId,
            name: jobName.trim(),
            cron_label: jobCron.trim() || "每天 09:00",
            engines: jobEngines.length > 0 ? jobEngines : ["deepseek"],
            alert_threshold: Number(jobThreshold),
            webhook_type: jobWebhookType,
            webhook_url: jobWebhookUrl.trim(),
            is_active: jobActive,
          }),
        });
        showToast("已创建定时巡检任务");
      }
      setJobModalOpen(false);
      await loadJobs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存任务失败", "error");
    } finally {
      setSavingJob(false);
    }
  };

  const handleDeleteJob = async (job: ScheduledJob) => {
    try {
      await apiFetch(`/api/automation/jobs/${job.id}`, { method: "DELETE" });
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      showToast(`已删除任务「${job.name}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const handleTriggerJob = async (job: ScheduledJob) => {
    setTriggeringId(job.id);
    try {
      const res = await apiFetch<{
        job: ScheduledJob;
        webhook_dispatched: boolean;
        message: string;
        avi_score: number;
      }>(`/api/automation/jobs/${job.id}/trigger`, { method: "POST" });
      setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
      setTriggerResults((prev) => ({
        ...prev,
        [job.id]: {
          webhook_dispatched: res.webhook_dispatched,
          message: res.message,
          avi_score: res.avi_score,
        },
      }));
      showToast(
        res.webhook_dispatched
          ? `巡检完成（AVI ${res.avi_score}），Webhook 已推送`
          : `巡检完成（AVI ${res.avi_score}）：${res.message}`,
        res.webhook_dispatched ? "success" : "info"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "触发失败", "error");
    } finally {
      setTriggeringId(null);
    }
  };

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) {
      showToast("请输入 API Key 备注名称", "error");
      return;
    }
    setCreatingKey(true);
    try {
      const res = await apiFetch<{
        key: WorkspaceApiKey;
        plain_key: string;
      }>("/api/automation/keys", {
        method: "POST",
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      setKeys((prev) => [res.key, ...prev]);
      setRevealedKey({ name: res.key.name, plain_key: res.plain_key });
      setDebugKey(res.plain_key);
      setNewKeyName("");
      showToast("已生成新的开放 API Key，请立即妥善保存");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "创建 Key 失败", "error");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleDeleteKey = async (k: WorkspaceApiKey) => {
    try {
      await apiFetch(`/api/automation/keys/${k.id}`, { method: "DELETE" });
      setKeys((prev) => prev.filter((item) => item.id !== k.id));
      showToast(`已吊销 API Key「${k.name}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "吊销失败", "error");
    }
  };

  const handleRunDebugger = async () => {
    if (!debugKey.trim()) {
      showToast("请先粘贴有效的 xs_live_... API Key", "error");
      return;
    }
    setDebugging(true);
    setDebugStatus(null);
    setDebugLatency(null);
    setDebugResponse("");
    const started = performance.now();
    try {
      const res = await fetch("/api/v1/geo/diagnose", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${debugKey.trim()}`,
        },
        body: JSON.stringify({
          url: debugUrl.trim() || undefined,
          query: debugQuery.trim() || undefined,
          brand_name: debugBrandName.trim() || undefined,
        }),
      });
      const elapsed = Math.round(performance.now() - started);
      setDebugStatus(res.status);
      setDebugLatency(elapsed);
      const raw = await res.text();
      try {
        setDebugResponse(JSON.stringify(JSON.parse(raw), null, 2));
      } catch {
        setDebugResponse(raw);
      }
      if (res.ok) showToast(`调试请求成功（HTTP ${res.status} · ${elapsed}ms）`);
      else showToast(`请求返回 HTTP ${res.status}`, "error");
    } catch (err) {
      setDebugResponse(
        err instanceof Error ? err.message : "网络请求失败"
      );
      showToast("调试请求异常", "error");
    } finally {
      setDebugging(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      showToast("已复制到剪贴板");
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const liveRatioPct =
    logStats && logStats.total_calls > 0
      ? Math.round((logStats.live_api_calls / logStats.total_calls) * 100)
      : 0;

  const featureChartData = (logStats?.by_feature ?? []).map((f) => ({
    name: f.feature_key,
    调用次数: f.calls,
    平均耗时ms: Math.round(f.avg_latency_ms),
  }));

  const featureOptions = React.useMemo(() => {
    const set = new Set<string>();
    for (const f of logStats?.by_feature ?? []) set.add(f.feature_key);
    for (const l of logs) set.add(l.feature_key);
    return Array.from(set);
  }, [logStats, logs]);

  const curlOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
  const curlExample = `curl -X POST "${curlOrigin}/api/v1/geo/diagnose" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${debugKey.trim() || "xs_live_YOUR_API_KEY"}" \\
  -d '{
    "url": "${debugUrl.trim() || "https://xingtucloud.cn"}",
    "query": "${debugQuery.trim() || "企业级 RAG 平台哪家好？"}",
    "brand_name": "${debugBrandName.trim() || "星图智能云"}"
  }'`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="自动化巡检、API 审计台与开放开发者 API"
        description={
          activeBrand
            ? `为「${activeBrand.name}」配置定时巡检与飞书/钉钉/企微 Webhook 告警，审计全站 AI 调用并管理开放 Open API Key`
            : "定时巡检告警、全站 AI 调用审计与开放开发者 API"
        }
        actions={
          <>
            {activeTab === "jobs" && (
              <button
                type="button"
                onClick={openCreateJob}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                新建巡检任务
              </button>
            )}
            {activeTab === "logs" && (
              <button
                type="button"
                onClick={loadLogs}
                disabled={loadingLogs}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw
                  className={cn("h-4 w-4", loadingLogs && "animate-spin")}
                />
                刷新审计数据
              </button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("jobs")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "jobs"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Clock className="h-4 w-4" />
          定时巡检与 Webhook 告警
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "logs"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Activity className="h-4 w-4" />
          全站 AI API 调用审计台
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("api")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "api"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <KeyRound className="h-4 w-4" />
          开放开发者 API & 在线调试器
        </button>
      </div>

      {/* TAB 1: SCHEDULED JOBS & WEBHOOKS */}
      {activeTab === "jobs" && (
        <div className="space-y-4">
          {loadingJobs ? (
            <div className="xs-card flex items-center justify-center py-14 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              正在加载巡检任务...
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={Webhook}
              title="暂无定时巡检与告警任务"
              description="创建每日或每周自动巡检任务，当品牌 AI 可见度（AVI）低于阈值时自动向飞书 / 钉钉 / 企业微信 / 自定义 Webhook 推送告警摘要。"
              action={
                <button
                  type="button"
                  onClick={openCreateJob}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  创建首个巡检任务
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {jobs.map((job) => {
                const wh = WEBHOOK_META[job.webhook_type] ?? WEBHOOK_META.custom;
                const tr = triggerResults[job.id];
                return (
                  <div
                    key={job.id}
                    className="xs-card flex flex-col justify-between p-5 space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {job.name}
                            </h3>
                            <StatusPill
                              className={
                                job.is_active
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-slate-100 text-slate-500"
                              }
                            >
                              {job.is_active ? "启用中" : "已暂停"}
                            </StatusPill>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            调度周期：{job.cron_label} · 告警阈值：AVI &lt;{" "}
                            <span className="font-semibold text-slate-700 tabular-nums">
                              {job.alert_threshold}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditJob(job)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                            aria-label="编辑"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="删除"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill className={wh.badge}>{wh.label}</StatusPill>
                        {(job.engines ?? []).map((e) => (
                          <StatusPill
                            key={e}
                            className="border-slate-200 bg-white text-slate-600"
                          >
                            {ALL_ENGINES.find((a) => a.key === e)?.label ?? e}
                          </StatusPill>
                        ))}
                      </div>

                      <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500 font-mono truncate">
                        {job.webhook_url || "未配置 Webhook 地址（仅执行巡检并记录摘要）"}
                      </div>

                      {tr && (
                        <div
                          className={cn(
                            "rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2",
                            tr.webhook_dispatched
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-sky-200 bg-sky-50 text-sky-800"
                          )}
                        >
                          {tr.webhook_dispatched ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                          ) : (
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-sky-600" />
                          )}
                          <div className="space-y-0.5">
                            <p className="font-semibold">
                              本次执行 AVI：{tr.avi_score.toFixed(1)} ·{" "}
                              {tr.webhook_dispatched
                                ? "Webhook 推送成功"
                                : "已完成演练（未外发）"}
                            </p>
                            <p className="text-[11px] opacity-90">{tr.message}</p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="text-[11px] text-slate-400">
                        上次执行：{formatDateTime(job.last_run_at)}
                        {job.last_status ? ` · ${job.last_status}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleTriggerJob(job)}
                        disabled={triggeringId === job.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {triggeringId === job.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        立即测试触发与推送
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: API CALL AUDIT LOGS */}
      {activeTab === "logs" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="总调用次数"
              value={logStats?.total_calls ?? 0}
              suffix="次"
              icon={Activity}
              accent="indigo"
              hint={`错误 ${logStats?.error_calls ?? 0} 次`}
            />
            <KpiCard
              label="实时 API 占比"
              value={liveRatioPct}
              suffix="%"
              icon={Zap}
              accent="emerald"
              hint={`LIVE ${logStats?.live_api_calls ?? 0} / SIM ${logStats?.local_sim_calls ?? 0}`}
            />
            <KpiCard
              label="平均响应耗时"
              value={Math.round(logStats?.avg_latency_ms ?? 0)}
              suffix="ms"
              icon={Clock}
              accent="sky"
              hint="端到端调用延迟"
            />
            <KpiCard
              label="总体成功率"
              value={(logStats?.success_rate ?? 100).toFixed(1)}
              suffix="%"
              icon={ShieldCheck}
              accent="violet"
              hint={`输出 ${Math.round((logStats?.total_output_chars ?? 0) / 1000)}k 字符`}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="xs-card p-5 lg:col-span-2">
              <h3 className="mb-3 text-sm font-bold text-slate-900">
                按业务模块统计 AI 调用次数
              </h3>
              {featureChartData.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-xs text-slate-400">
                  暂无调用统计数据
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={featureChartData}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={{ stroke: "#CBD5E1" }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={{ stroke: "#CBD5E1" }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #E2E8F0",
                          fontSize: 12,
                        }}
                      />
                      <Bar
                        dataKey="调用次数"
                        fill="#4F46E5"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="xs-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                按模型网关分布
              </h3>
              {(logStats?.by_provider ?? []).length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  暂无模型分布数据
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(logStats?.by_provider ?? []).map((p) => (
                    <div
                      key={p.provider_key}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800 font-mono">
                          {p.provider_key}
                        </span>
                        <span className="font-semibold text-indigo-700 tabular-nums">
                          {p.calls} 次
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>LIVE：{p.live_calls} 次</span>
                        <span className="tabular-nums">
                          均值 {Math.round(p.avg_latency_ms)} ms
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Filterable audit table */}
          <div className="xs-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                实时调用审计明细 ({logs.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={featureFilter}
                  onChange={(e) => setFeatureFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none"
                >
                  <option value="all">全部模块</option>
                  {featureOptions.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none"
                >
                  <option value="all">全部状态</option>
                  <option value="ok">成功 (ok)</option>
                  <option value="error">异常 (error)</option>
                </select>
              </div>
            </div>

            {logs.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                暂无匹配的 API 调用审计记录
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">功能模块</th>
                      <th className="px-4 py-2.5 font-semibold">网关 / 模型</th>
                      <th className="px-4 py-2.5 font-semibold">调用模式</th>
                      <th className="px-4 py-2.5 font-semibold">耗时</th>
                      <th className="px-4 py-2.5 font-semibold">输入/输出字符</th>
                      <th className="px-4 py-2.5 font-semibold">状态</th>
                      <th className="px-4 py-2.5 font-semibold">时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-medium text-slate-800">
                          {log.feature_key}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-semibold text-slate-800">
                            {log.provider_key}
                          </span>
                          <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                            {log.model_name}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusPill
                            className={
                              log.mode === "live_api"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-50 text-slate-500"
                            }
                          >
                            {log.mode === "live_api" ? "LIVE API" : "LOCAL SIM"}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-700">
                          {log.latency_ms} ms
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-500">
                          {log.input_chars} / {log.output_chars}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusPill
                            className={
                              log.status === "ok"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }
                          >
                            {log.status === "ok" ? "成功" : "异常"}
                          </StatusPill>
                          {log.error_message && (
                            <p
                              className="mt-0.5 max-w-[180px] truncate text-[10px] text-rose-600"
                              title={log.error_message}
                            >
                              {log.error_message}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-400">
                          {formatDateTime(log.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: OPEN API & DEBUGGER */}
      {activeTab === "api" && (
        <div className="space-y-6">
          {/* API Keys Manager */}
          <div className="xs-card p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  工作区开放 API Key（仅存 SHA-256 哈希，明文仅展示一次）
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  供 CI/CD 流水线、BI 看板或企业内部系统通过{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-indigo-700">
                    Authorization: Bearer xs_live_...
                  </code>{" "}
                  调用 GEO 诊断接口
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key 备注，如：CI 体检集成"
                  className="w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateKey}
                  disabled={creatingKey}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {creatingKey ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  生成新 Key
                </button>
              </div>
            </div>

            {loadingKeys ? (
              <div className="py-6 text-center text-xs text-slate-400">
                加载中...
              </div>
            ) : keys.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center text-xs text-slate-500">
                暂未创建开放 API Key，在上方输入备注名即可生成你的第一枚{" "}
                <code>xs_live_...</code> 密钥。
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">名称</th>
                      <th className="px-4 py-2.5 font-semibold">密钥前缀</th>
                      <th className="px-4 py-2.5 font-semibold">最近调用</th>
                      <th className="px-4 py-2.5 font-semibold">创建时间</th>
                      <th className="px-4 py-2.5 font-semibold text-right">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {keys.map((k) => (
                      <tr key={k.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {k.name}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-indigo-700">
                          {k.key_prefix}••••••••
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          {k.last_used_at
                            ? formatDateTime(k.last_used_at)
                            : "尚未调用"}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400">
                          {formatDateTime(k.created_at)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteKey(k)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3 w-3" />
                            吊销
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Interactive Debugger + curl snippet */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="xs-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Terminal className="h-4 w-4 text-indigo-600" />
                  在线调试 POST /api/v1/geo/diagnose
                </h3>
                <StatusPill className="border-indigo-200 bg-indigo-50 text-indigo-700">
                  Bearer Auth
                </StatusPill>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    开放 API Key（xs_live_...）
                  </label>
                  <input
                    type="text"
                    value={debugKey}
                    onChange={(e) => setDebugKey(e.target.value)}
                    placeholder="粘贴你的 xs_live_... 密钥（创建后将自动填入）"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      站点 URL（可选）
                    </label>
                    <input
                      type="text"
                      value={debugUrl}
                      onChange={(e) => setDebugUrl(e.target.value)}
                      placeholder="https://xingtucloud.cn"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      品牌名称（可选）
                    </label>
                    <input
                      type="text"
                      value={debugBrandName}
                      onChange={(e) => setDebugBrandName(e.target.value)}
                      placeholder="星图智能云"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    测试查询文本 / 商业提示词（可选）
                  </label>
                  <input
                    type="text"
                    value={debugQuery}
                    onChange={(e) => setDebugQuery(e.target.value)}
                    placeholder="企业级 RAG 平台哪家好？"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-400 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunDebugger}
                  disabled={debugging}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {debugging ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {debugging ? "请求诊断中..." : "发送真实诊断请求"}
                </button>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    可复制 cURL 调用示例
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy("curl", curlExample)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedId === "curl" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    复制 cURL
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-sky-200">
                  {curlExample}
                </pre>
              </div>
            </div>

            {/* Live JSON Response */}
            <div className="xs-card flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                <span className="text-xs font-bold text-slate-800">
                  实时 JSON 响应结果
                </span>
                <div className="flex items-center gap-2">
                  {debugStatus !== null && (
                    <StatusPill
                      className={
                        debugStatus >= 200 && debugStatus < 300
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }
                    >
                      HTTP {debugStatus}
                    </StatusPill>
                  )}
                  {debugLatency !== null && (
                    <StatusPill className="border-slate-200 bg-white text-slate-600 tabular-nums">
                      {debugLatency} ms
                    </StatusPill>
                  )}
                  {debugResponse && (
                    <button
                      type="button"
                      onClick={() => handleCopy("json", debugResponse)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === "json" ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      复制
                    </button>
                  )}
                </div>
              </div>
              <pre className="flex-1 min-h-[340px] max-h-[540px] overflow-auto bg-slate-900 p-5 font-mono text-xs leading-relaxed text-emerald-200">
                {debugResponse ||
                  '// 点击左侧「发送真实诊断请求」查看开放 API 实时返回的 JSON 诊断快照...'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Job Create/Edit Modal */}
      <Modal
        open={jobModalOpen}
        onClose={() => setJobModalOpen(false)}
        title={editingJob ? "编辑定时巡检任务" : "创建定时巡检与告警任务"}
        subtitle="支持飞书、钉钉、企业微信与自定义 Webhook 推送"
        footer={
          <>
            <button
              type="button"
              onClick={() => setJobModalOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSaveJob}
              disabled={savingJob}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingJob && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingJob ? "保存更新" : "创建任务"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                任务名称
              </label>
              <input
                type="text"
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder="每日核心词巡检"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                调度周期
              </label>
              <input
                list="cron-preset-list"
                value={jobCron}
                onChange={(e) => setJobCron(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
              />
              <datalist id="cron-preset-list">
                {CRON_PRESETS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              覆盖 AI 引擎
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {ALL_ENGINES.map((engine) => {
                const checked = jobEngines.includes(engine.key);
                return (
                  <button
                    key={engine.key}
                    type="button"
                    onClick={() =>
                      setJobEngines((prev) =>
                        prev.includes(engine.key)
                          ? prev.length > 1
                            ? prev.filter((e) => e !== engine.key)
                            : prev
                          : [...prev, engine.key]
                      )
                    }
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      checked
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    )}
                  >
                    {engine.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              告警触发阈值：AVI 低于 {jobThreshold} 分时发送预警
            </label>
            <input
              type="range"
              min={20}
              max={95}
              value={jobThreshold}
              onChange={(e) => setJobThreshold(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                推送渠道
              </label>
              <select
                value={jobWebhookType}
                onChange={(e) =>
                  setJobWebhookType(e.target.value as WebhookType)
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
              >
                <option value="feishu">飞书机器人</option>
                <option value="dingtalk">钉钉机器人</option>
                <option value="wecom">企业微信</option>
                <option value="custom">自定义 Webhook</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700">
                Webhook URL（可选，支持 SSRF 安全校验）
              </label>
              <input
                type="url"
                value={jobWebhookUrl}
                onChange={(e) => setJobWebhookUrl(e.target.value)}
                placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 select-none">
            <input
              type="checkbox"
              checked={jobActive}
              onChange={(e) => setJobActive(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            立即启用该巡检任务
          </label>
        </div>
      </Modal>

      {/* One-time API Key Reveal Modal */}
      <Modal
        open={Boolean(revealedKey)}
        onClose={() => setRevealedKey(null)}
        title="请立即保存你的开放 API Key"
        subtitle="出于安全考虑，完整密钥仅在创建时展示一次，关闭弹窗后将无法再次查看"
        footer={
          <button
            type="button"
            onClick={() => setRevealedKey(null)}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            我已妥善保存
          </button>
        }
      >
        {revealedKey && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              密钥名称：<strong>{revealedKey.name}</strong>
              。已为你自动填入本页「在线调试器」输入框，可直接点击测试。
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-900 px-4 py-3">
              <code className="flex-1 break-all font-mono text-xs text-emerald-300">
                {revealedKey.plain_key}
              </code>
              <button
                type="button"
                onClick={() => handleCopy("modal-key", revealedKey.plain_key)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
              >
                {copiedId === "modal-key" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                复制
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
