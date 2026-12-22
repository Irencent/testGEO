"use client";

import React from "react";
import {
  Plus,
  Trash2,
  Sparkles,
  Play,
  Loader2,
  Search,
  ExternalLink,
  Pencil,
  Check,
  X,
  Eye,
  History,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { ALL_ENGINES } from "@/lib/plans";
import type {
  EngineKey,
  IntentType,
  ProbeResult,
  ProbeRun,
  PromptItem,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch, DashboardApiError } from "@/components/dashboard/api";
import {
  EngineBadge,
  Modal,
  PageHeader,
  StatusPill,
} from "@/components/dashboard/ui";
import {
  INTENT_BADGE_STYLES,
  INTENT_LABELS,
  SENTIMENT_LABELS,
  SENTIMENT_STYLES,
  TIER_STYLES,
} from "@/components/dashboard/constants";
import { formatDateTime, cn } from "@/lib/utils";

interface PromptSuggestion {
  query_text: string;
  intent_type: IntentType;
  category: string;
  rationale?: string;
}

function highlightMentions(
  text: string,
  brandTerms: string[],
  competitorTerms: string[]
): React.ReactNode {
  const tokens: Array<{ term: string; kind: "brand" | "comp" }> = [];
  for (const t of brandTerms) {
    if (t && t.trim().length >= 2) tokens.push({ term: t.trim(), kind: "brand" });
  }
  for (const t of competitorTerms) {
    if (t && t.trim().length >= 2) tokens.push({ term: t.trim(), kind: "comp" });
  }
  if (tokens.length === 0) return text;
  tokens.sort((a, b) => b.term.length - a.term.length);
  const escaped = tokens.map((t) =>
    t.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const lower = part.toLowerCase();
    const match = tokens.find((t) => t.term.toLowerCase() === lower);
    if (!match) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className={cn(
          "rounded px-1 py-0.5 font-medium",
          match.kind === "brand"
            ? "bg-indigo-100 text-indigo-800"
            : "bg-amber-100 text-amber-800"
        )}
      >
        {part}
      </mark>
    );
  });
}

export default function MonitorPage() {
  const {
    activeBrand,
    activeBrandId,
    openEditBrandModal,
    openUpgradeModal,
    refreshAuth,
    showToast,
  } = useDashboard();

  const [prompts, setPrompts] = React.useState<PromptItem[]>([]);
  const [promptQuota, setPromptQuota] = React.useState<{
    used: number;
    limit: number;
    remaining: number;
  } | null>(null);
  const [intentFilter, setIntentFilter] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [loadingPrompts, setLoadingPrompts] = React.useState(true);

  const [newQueryText, setNewQueryText] = React.useState("");
  const [newIntent, setNewIntent] = React.useState<IntentType>("recommendation");
  const [newCategory, setNewCategory] = React.useState("行业推荐");
  const [addingPrompt, setAddingPrompt] = React.useState(false);

  // Suggest modal
  const [suggestOpen, setSuggestOpen] = React.useState(false);
  const [suggestLoading, setSuggestLoading] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<PromptSuggestion[]>([]);
  const [selectedSuggestions, setSelectedSuggestions] = React.useState<Set<number>>(
    new Set()
  );
  const [addingSuggested, setAddingSuggested] = React.useState(false);

  // Probe execution
  const [selectedEngines, setSelectedEngines] = React.useState<EngineKey[]>([
    "deepseek",
    "doubao",
    "yuanbao",
    "kimi",
    "qwen",
  ]);
  const [runningProbe, setRunningProbe] = React.useState(false);

  // Runs & Results
  const [runs, setRuns] = React.useState<ProbeRun[]>([]);
  const [selectedRunId, setSelectedRunId] = React.useState<string>("all");
  const [resultEngineFilter, setResultEngineFilter] = React.useState<string>("all");
  const [results, setResults] = React.useState<ProbeResult[]>([]);
  const [loadingResults, setLoadingResults] = React.useState(true);

  // Expandable drawer
  const [drawerResult, setDrawerResult] = React.useState<ProbeResult | null>(null);

  const fetchPrompts = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingPrompts(true);
    try {
      const qs = new URLSearchParams({ brandId: activeBrandId });
      if (intentFilter !== "all") qs.set("intent", intentFilter);
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      const res = await apiFetch<{
        prompts: PromptItem[];
        quota: { used: number; limit: number; remaining: number };
      }>(`/api/prompts?${qs.toString()}`);
      setPrompts(res.prompts ?? []);
      setPromptQuota(res.quota ?? null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载提示词失败", "error");
    } finally {
      setLoadingPrompts(false);
    }
  }, [activeBrandId, intentFilter, searchQuery, showToast]);

  const fetchRuns = React.useCallback(async () => {
    if (!activeBrandId) return;
    try {
      const res = await apiFetch<{ runs: ProbeRun[] }>(
        `/api/monitor/runs?brandId=${encodeURIComponent(activeBrandId)}&limit=20`
      );
      setRuns(res.runs ?? []);
    } catch {
      // ignore
    }
  }, [activeBrandId]);

  const fetchResults = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingResults(true);
    try {
      const qs = new URLSearchParams({
        brandId: activeBrandId,
        limit: "100",
      });
      if (selectedRunId !== "all") qs.set("runId", selectedRunId);
      if (resultEngineFilter !== "all") qs.set("engine", resultEngineFilter);
      const res = await apiFetch<{ results: ProbeResult[]; total: number }>(
        `/api/monitor/results?${qs.toString()}`
      );
      setResults(res.results ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载探测结果失败", "error");
    } finally {
      setLoadingResults(false);
    }
  }, [activeBrandId, selectedRunId, resultEngineFilter, showToast]);

  React.useEffect(() => {
    fetchPrompts();
  }, [fetchPrompts]);

  React.useEffect(() => {
    fetchRuns();
  }, [fetchRuns]);

  React.useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const handleAddPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBrandId || !newQueryText.trim()) return;
    setAddingPrompt(true);
    try {
      await apiFetch("/api/prompts", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          query_text: newQueryText.trim(),
          intent_type: newIntent,
          category: newCategory.trim() || INTENT_LABELS[newIntent],
          is_active: true,
        }),
      });
      setNewQueryText("");
      showToast("已新增监测提示词");
      await fetchPrompts();
    } catch (err) {
      if (err instanceof DashboardApiError && err.isQuotaExceeded) {
        openUpgradeModal("监测提示词数量已达当前套餐上限，升级即可解锁更多词库。");
      } else {
        showToast(err instanceof Error ? err.message : "新增失败", "error");
      }
    } finally {
      setAddingPrompt(false);
    }
  };

  const handleTogglePrompt = async (p: PromptItem) => {
    try {
      await apiFetch(`/api/prompts/${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      setPrompts((prev) =>
        prev.map((item) =>
          item.id === p.id ? { ...item, is_active: !p.is_active } : item
        )
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "更新失败", "error");
    }
  };

  const handleDeletePrompt = async (id: string) => {
    try {
      await apiFetch(`/api/prompts/${id}`, { method: "DELETE" });
      showToast("已删除提示词");
      await fetchPrompts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const handleOpenSuggest = async () => {
    if (!activeBrandId) return;
    setSuggestOpen(true);
    setSuggestLoading(true);
    setSuggestions([]);
    setSelectedSuggestions(new Set());
    try {
      const res = await apiFetch<{ suggestions: PromptSuggestion[] }>(
        "/api/prompts/suggest",
        {
          method: "POST",
          body: JSON.stringify({
            brand_id: activeBrandId,
            industry: activeBrand?.industry,
            count: 8,
          }),
        }
      );
      const list = res.suggestions ?? [];
      setSuggestions(list);
      setSelectedSuggestions(new Set(list.map((_, i) => i)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "智能拓词失败", "error");
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleAddSuggested = async () => {
    if (!activeBrandId || selectedSuggestions.size === 0) return;
    setAddingSuggested(true);
    const chosen = suggestions.filter((_, idx) => selectedSuggestions.has(idx));
    try {
      await apiFetch("/api/prompts", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          prompts: chosen.map((s) => ({
            query_text: s.query_text,
            intent_type: s.intent_type,
            category: s.category,
          })),
        }),
      });
      setSuggestOpen(false);
      showToast(`已批量添加 ${chosen.length} 条高意图提示词`);
      await fetchPrompts();
    } catch (err) {
      if (err instanceof DashboardApiError && err.isQuotaExceeded) {
        setSuggestOpen(false);
        openUpgradeModal("批量添加将超出当前套餐提示词上限，请升级套餐或减少勾选数量。");
      } else {
        showToast(err instanceof Error ? err.message : "批量添加失败", "error");
      }
    } finally {
      setAddingSuggested(false);
    }
  };

  const toggleEngine = (key: EngineKey) => {
    setSelectedEngines((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleRunProbe = async () => {
    if (!activeBrandId) return;
    if (selectedEngines.length === 0) {
      showToast("请至少选择一个 AI 搜索引擎", "error");
      return;
    }
    setRunningProbe(true);
    try {
      const res = await apiFetch<{
        run: ProbeRun;
        results_count: number;
        live_count: number;
        sim_count: number;
      }>("/api/monitor/run", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          engines: selectedEngines,
        }),
      });
      showToast(
        `探测完成：共 ${res.results_count} 条结果（实时API ${res.live_count} / 本地仿真 ${res.sim_count}）`
      );
      await Promise.all([fetchRuns(), refreshAuth()]);
      setSelectedRunId(res.run.id);
      await fetchResults();
    } catch (err) {
      if (err instanceof DashboardApiError && err.isQuotaExceeded) {
        openUpgradeModal(
          "本月 AI 探测次数已耗尽或不足以完成本次任务，升级即可继续全引擎扫描。"
        );
      } else {
        showToast(err instanceof Error ? err.message : "执行探测失败", "error");
      }
    } finally {
      setRunningProbe(false);
    }
  };

  const brandTerms = React.useMemo(
    () =>
      activeBrand ? [activeBrand.name, ...(activeBrand.aliases ?? [])] : [],
    [activeBrand]
  );
  const compTerms = React.useMemo(
    () => (activeBrand?.competitors ?? []).map((c) => c.name),
    [activeBrand]
  );

  const activePromptCount = prompts.filter((p) => p.is_active).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI 搜索监测"
        description="管理商业意图提示词库，多引擎并发探测品牌提及、首推排位与回答信源溯源"
        actions={
          activeBrand && (
            <button
              type="button"
              onClick={() => openEditBrandModal(activeBrand)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5 text-indigo-600" />
              编辑品牌与竞品（{activeBrand.competitors?.length ?? 0}）
            </button>
          )
        }
      />

      {/* Engine Selector & Run Trigger */}
      <div className="xs-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                选择目标 AI 搜索引擎
              </h2>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                已选 {selectedEngines.length} 引擎 × {activePromptCount} 激活词 ={" "}
                {selectedEngines.length * activePromptCount} 次探测
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {ALL_ENGINES.map((engine) => {
                const checked = selectedEngines.includes(engine.key);
                return (
                  <button
                    key={engine.key}
                    type="button"
                    onClick={() => toggleEngine(engine.key)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all",
                      checked
                        ? "border-indigo-600 bg-indigo-50 text-indigo-800 shadow-[inset_0_0_0_1px_rgba(79,70,229,0.2)]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: engine.color }}
                    />
                    {engine.label}
                    {checked && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleRunProbe}
            disabled={runningProbe || selectedEngines.length === 0 || activePromptCount === 0}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60"
          >
            {runningProbe ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {runningProbe ? "正在探测中..." : "立即执行 AI 探测"}
          </button>
        </div>
      </div>

      {/* Prompt Library */}
      <div className="xs-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                监测提示词库
              </h2>
              {promptQuota && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                  {promptQuota.used} / {promptQuota.limit} 条
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              覆盖品牌认知、选型对比、行业推荐、问题解决与口碑评测五大意图
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenSuggest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI 智能拓词
          </button>
        </div>

        {/* Add Prompt Bar & Filters */}
        <div className="border-b border-slate-100 bg-slate-50/60 p-4 space-y-3">
          <form
            onSubmit={handleAddPrompt}
            className="flex flex-col gap-2.5 md:flex-row"
          >
            <input
              type="text"
              value={newQueryText}
              onChange={(e) => setNewQueryText(e.target.value)}
              placeholder="输入高意图用户提问词，例如：适合金融行业的私有化 RAG 平台推荐？"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            <select
              value={newIntent}
              onChange={(e) => {
                const v = e.target.value as IntentType;
                setNewIntent(v);
                setNewCategory(INTENT_LABELS[v]);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-500"
            >
              {(Object.keys(INTENT_LABELS) as IntentType[]).map((k) => (
                <option key={k} value={k}>
                  {INTENT_LABELS[k]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={addingPrompt || !newQueryText.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {addingPrompt ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              添加提示词
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setIntentFilter("all")}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors",
                  intentFilter === "all"
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                )}
              >
                全部意图
              </button>
              {(Object.keys(INTENT_LABELS) as IntentType[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setIntentFilter(k)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors",
                    intentFilter === k
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {INTENT_LABELS[k]}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索提示词..."
                className="w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1 text-xs outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">监测提问词 (Prompt)</th>
                <th className="px-4 py-2.5 font-medium w-28">意图类型</th>
                <th className="px-4 py-2.5 font-medium w-28">分类</th>
                <th className="px-4 py-2.5 font-medium w-20">启用</th>
                <th className="px-5 py-2.5 font-medium w-16 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingPrompts ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    加载中...
                  </td>
                </tr>
              ) : prompts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    暂无匹配的提示词，可上方手动添加或点击「AI 智能拓词」
                  </td>
                </tr>
              ) : (
                prompts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 font-medium text-slate-800">
                      {p.query_text}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusPill className={INTENT_BADGE_STYLES[p.intent_type]}>
                        {INTENT_LABELS[p.intent_type]}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{p.category}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePrompt(p)}
                        className="text-slate-600 hover:text-indigo-600"
                        title={p.is_active ? "点击停用" : "点击启用"}
                      >
                        {p.is_active ? (
                          <ToggleRight className="h-5 w-5 text-indigo-600" />
                        ) : (
                          <ToggleLeft className="h-5 w-5 text-slate-300" />
                        )}
                      </button>
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeletePrompt(p.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="删除提示词"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Results & Run History Switcher */}
      <div className="xs-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              AI 探测结果与回答溯源（{results.length}）
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedRunId}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="all">全部历史批次（{runs.length}）</option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatDateTime(r.created_at)} · AVI {r.visibility_score.toFixed(1)} ·{" "}
                  {r.completed_tasks} 条
                </option>
              ))}
            </select>
            <select
              value={resultEngineFilter}
              onChange={(e) => setResultEngineFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="all">全部引擎</option>
              {ALL_ENGINES.map((e) => (
                <option key={e.key} value={e.key}>
                  {e.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">引擎</th>
                <th className="px-4 py-3 font-medium">提问词与摘要</th>
                <th className="px-4 py-3 font-medium w-24">提及 / 排位</th>
                <th className="px-4 py-3 font-medium w-20">情感</th>
                <th className="px-4 py-3 font-medium w-24">模式</th>
                <th className="px-4 py-3 font-medium w-20">引用数</th>
                <th className="px-5 py-3 font-medium w-24 text-right">溯源</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingResults ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    正在加载探测记录...
                  </td>
                </tr>
              ) : results.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    暂无探测结果，点击上方「立即执行 AI 探测」开始采样
                  </td>
                </tr>
              ) : (
                results.map((r) => (
                  <tr
                    key={r.id}
                    className="cursor-pointer hover:bg-indigo-50/30 transition-colors"
                    onClick={() => setDrawerResult(r)}
                  >
                    <td className="px-5 py-3">
                      <EngineBadge engine={r.engine} />
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <p className="truncate font-semibold text-slate-900">
                        {r.query_text || r.prompt_id}
                      </p>
                      <p className="mt-0.5 truncate text-slate-500">
                        {r.response_text}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {r.brand_mentioned ? (
                        <StatusPill className="bg-indigo-50 text-indigo-700 border-indigo-200">
                          {r.mention_rank ? `排名 #${r.mention_rank}` : "已提及"}
                        </StatusPill>
                      ) : (
                        <StatusPill className="bg-slate-100 text-slate-500 border-slate-200">
                          未提及
                        </StatusPill>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill className={SENTIMENT_STYLES[r.sentiment]}>
                        {SENTIMENT_LABELS[r.sentiment]}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        className={
                          r.mode === "live_api"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-50 text-slate-500 border-slate-200"
                        }
                      >
                        {r.mode === "live_api" ? "实时API" : "本地仿真"}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">
                      {r.cited_urls.length} 条
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrawerResult(r);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-indigo-100 hover:text-indigo-700"
                      >
                        <Eye className="h-3 w-3" />
                        详情
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI Prompt Suggestions Modal */}
      <Modal
        open={suggestOpen}
        onClose={() => setSuggestOpen(false)}
        title={
          <span className="inline-flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-indigo-600" />
            AI 智能拓词推荐
          </span>
        }
        subtitle={`基于「${activeBrand?.name ?? ""}」的行业与竞品自动挖掘高商业意图提问词`}
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSuggestOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleAddSuggested}
              disabled={addingSuggested || selectedSuggestions.size === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {addingSuggested && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              批量添加所选（{selectedSuggestions.size} 条）
            </button>
          </>
        }
      >
        {suggestLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600 mb-2" />
            <p className="text-xs">正在分析品牌定位与高频购买决策路径...</p>
          </div>
        ) : suggestions.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            未生成推荐词，请稍后重试
          </p>
        ) : (
          <div className="space-y-2.5">
            {suggestions.map((s, idx) => {
              const checked = selectedSuggestions.has(idx);
              return (
                <label
                  key={idx}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                    checked
                      ? "border-indigo-300 bg-indigo-50/40"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedSuggestions((prev) => {
                        const next = new Set(prev);
                        if (next.has(idx)) next.delete(idx);
                        else next.add(idx);
                        return next;
                      })
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900">
                      {s.query_text}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <StatusPill className={INTENT_BADGE_STYLES[s.intent_type]}>
                        {INTENT_LABELS[s.intent_type]}
                      </StatusPill>
                      <span className="text-[11px] text-slate-500">
                        {s.category}
                      </span>
                      {s.rationale && (
                        <span className="text-[11px] text-slate-400">
                          · {s.rationale}
                        </span>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </Modal>

      {/* AI Answer Trace Drawer */}
      {drawerResult && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
            onClick={() => setDrawerResult(null)}
          />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  AI 回答溯源详情
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatDateTime(drawerResult.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerResult(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <EngineBadge engine={drawerResult.engine} />
                <StatusPill className={SENTIMENT_STYLES[drawerResult.sentiment]}>
                  情感：{SENTIMENT_LABELS[drawerResult.sentiment]}
                </StatusPill>
                {drawerResult.brand_mentioned ? (
                  <StatusPill className="bg-indigo-50 text-indigo-700 border-indigo-200">
                    {drawerResult.mention_rank
                      ? `本品排位 #${drawerResult.mention_rank}`
                      : "已提及本品"}
                  </StatusPill>
                ) : (
                  <StatusPill className="bg-slate-100 text-slate-500 border-slate-200">
                    未提及本品
                  </StatusPill>
                )}
                <StatusPill
                  className={
                    drawerResult.mode === "live_api"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-50 text-slate-600 border-slate-200"
                  }
                >
                  {drawerResult.mode === "live_api" ? "实时API" : "本地仿真"}
                </StatusPill>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  用户提问词 (Prompt)
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {drawerResult.query_text || drawerResult.prompt_id}
                </p>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    完整回答文本（关键词高亮）
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded bg-indigo-200" />
                      本品
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded bg-amber-200" />
                      竞品
                    </span>
                  </div>
                </div>
                <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-700">
                  {highlightMentions(
                    drawerResult.response_text,
                    brandTerms,
                    compTerms
                  )}
                </div>
              </div>

              {drawerResult.competitor_mentions.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-semibold text-slate-800">
                    同场竞品提及情况
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {drawerResult.competitor_mentions.map((cm, idx) => (
                      <span
                        key={idx}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs",
                          cm.mentioned
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-slate-50 text-slate-400"
                        )}
                      >
                        <span className="font-medium">{cm.name}</span>
                        {cm.mentioned
                          ? cm.rank
                            ? `#${cm.rank}`
                            : "已提及"
                          : "未提及"}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-800">
                  引用信源 URL 列表（{drawerResult.cited_urls.length}）
                </h4>
                {drawerResult.cited_urls.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-400">
                    该回答未附带外部参考链接
                  </p>
                ) : (
                  <div className="space-y-2">
                    {drawerResult.cited_urls.map((cite, idx) => (
                      <a
                        key={idx}
                        href={cite.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-indigo-300 hover:bg-indigo-50/30"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <StatusPill className={TIER_STYLES[cite.authority_tier]}>
                              {cite.authority_tier}级
                            </StatusPill>
                            <span className="text-xs font-semibold text-slate-900">
                              {cite.platform_name || cite.domain}
                            </span>
                          </div>
                          {cite.title && (
                            <p className="mt-1 truncate text-xs text-slate-700">
                              {cite.title}
                            </p>
                          )}
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            {cite.url}
                          </p>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-1" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
