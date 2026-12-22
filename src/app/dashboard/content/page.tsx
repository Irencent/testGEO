"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  Loader2,
  Copy,
  Save,
  Trash2,
  RefreshCw,
  FileText,
  Code2,
  CheckCircle2,
  Plus,
  Layers,
  Wand2,
  Heading,
  ArrowRight,
  Eye,
} from "lucide-react";
import type {
  ContentMatrixItem,
  ContentRewriteResult,
  ContentScoreBreakdown,
  ContentStatus,
  ContentType,
  GeoContent,
  PromptItem,
  TitleLabResult,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import {
  apiFetch,
  copyToClipboard,
  DashboardApiError,
} from "@/components/dashboard/api";
import {
  Modal,
  PageHeader,
  ProgressBar,
  StatusPill,
} from "@/components/dashboard/ui";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_STYLES,
  CONTENT_TYPE_LABELS,
  CONTENT_TYPE_OPTIONS,
  SCORE_DIMENSION_META,
  TARGET_CHANNELS,
} from "@/components/dashboard/constants";
import { formatDateTime, cn } from "@/lib/utils";

type ContentTab = "single" | "matrix" | "rewrite" | "titles";

const MATRIX_CHANNEL_OPTIONS = [
  "知乎",
  "36Kr",
  "CSDN",
  "小红书",
  "微信公众号",
  "官网白皮书",
];

function ScoreGauge({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const color =
    clamped >= 85 ? "#10B981" : clamped >= 70 ? "#4F46E5" : "#F59E0B";

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#E2E8F0" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-slate-900 tabular-nums">
          {clamped}
        </span>
        <span className="text-[10px] font-medium text-slate-500">GEO 评分</span>
      </div>
    </div>
  );
}

function ContentFactoryInner() {
  const searchParams = useSearchParams();
  const { activeBrand, activeBrandId, openUpgradeModal, refreshAuth, showToast } =
    useDashboard();

  const [tab, setTab] = React.useState<ContentTab>("single");

  const [prompts, setPrompts] = React.useState<PromptItem[]>([]);
  const [contents, setContents] = React.useState<GeoContent[]>([]);
  const [quota, setQuota] = React.useState<{
    used: number;
    limit: number;
    remaining: number;
  } | null>(null);
  const [loadingList, setLoadingList] = React.useState(true);

  // Tab 1: Single Generator form
  const [contentType, setContentType] = React.useState<ContentType>("qa");
  const [targetChannel, setTargetChannel] = React.useState("知乎");
  const [targetPrompt, setTargetPrompt] = React.useState("");
  const [keyFactsText, setKeyFactsText] = React.useState("");
  const [generating, setGenerating] = React.useState(false);

  // Active editor state
  const [activeContent, setActiveContent] = React.useState<GeoContent | null>(null);
  const [editorTitle, setEditorTitle] = React.useState("");
  const [editorBody, setEditorBody] = React.useState("");
  const [editorStatus, setEditorStatus] = React.useState<ContentStatus>("draft");
  const [editorScore, setEditorScore] = React.useState(0);
  const [editorBreakdown, setEditorBreakdown] = React.useState<ContentScoreBreakdown>({
    structure: 0,
    authority_signals: 0,
    entity_density: 0,
    answer_directness: 0,
    citation_readiness: 0,
    freshness_and_data: 0,
  });
  const [editorSchema, setEditorSchema] = React.useState<Record<string, unknown> | null>(null);
  const [suggestions, setSuggestions] = React.useState<string[]>([]);
  const [editorView, setEditorView] = React.useState<"markdown" | "schema">("markdown");
  const [saving, setSaving] = React.useState(false);
  const [scoring, setScoring] = React.useState(false);

  // Tab 2: 6-Channel Matrix
  const [matrixPrompt, setMatrixPrompt] = React.useState("");
  const [matrixFacts, setMatrixFacts] = React.useState("");
  const [matrixChannels, setMatrixChannels] = React.useState<string[]>([
    ...MATRIX_CHANNEL_OPTIONS,
  ]);
  const [matrixSave, setMatrixSave] = React.useState(true);
  const [matrixLoading, setMatrixLoading] = React.useState(false);
  const [matrixItems, setMatrixItems] = React.useState<ContentMatrixItem[]>([]);
  const [matrixMode, setMatrixMode] = React.useState<"live_api" | "local_sim" | null>(null);
  const [previewMatrixItem, setPreviewMatrixItem] = React.useState<ContentMatrixItem | null>(null);

  // Tab 3: Rewrite Studio
  const [rewriteTitle, setRewriteTitle] = React.useState("");
  const [rewritePrompt, setRewritePrompt] = React.useState("");
  const [rewriteInput, setRewriteInput] = React.useState("");
  const [rewriteLoading, setRewriteLoading] = React.useState(false);
  const [rewriteResult, setRewriteResult] = React.useState<ContentRewriteResult | null>(null);

  // Tab 4: Title Lab
  const [titleTopic, setTitleTopic] = React.useState("");
  const [titlePrompt, setTitlePrompt] = React.useState("");
  const [titleChannel, setTitleChannel] = React.useState("知乎");
  const [titleLoading, setTitleLoading] = React.useState(false);
  const [titleResult, setTitleResult] = React.useState<TitleLabResult | null>(null);

  // Pre-fill from query params
  React.useEffect(() => {
    const ch = searchParams.get("channel");
    const pr = searchParams.get("prompt");
    if (ch) setTargetChannel(ch);
    if (pr) {
      setTargetPrompt(pr);
      setMatrixPrompt(pr);
      setTitleTopic(pr);
    }
  }, [searchParams]);

  const loadContentIntoEditor = React.useCallback((item: GeoContent) => {
    setActiveContent(item);
    setEditorTitle(item.title);
    setEditorBody(item.body_markdown);
    setEditorStatus(item.status);
    setEditorScore(item.geo_score);
    setEditorBreakdown(
      item.score_breakdown ?? {
        structure: 0,
        authority_signals: 0,
        entity_density: 0,
        answer_directness: 0,
        citation_readiness: 0,
        freshness_and_data: 0,
      }
    );
    setEditorSchema(item.schema_json ?? null);
    setSuggestions([]);
    setEditorView("markdown");
  }, []);

  const fetchData = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingList(true);
    try {
      const [contentRes, promptRes] = await Promise.all([
        apiFetch<{
          contents: GeoContent[];
          quota: { used: number; limit: number; remaining: number };
        }>(`/api/content?brandId=${encodeURIComponent(activeBrandId)}`),
        apiFetch<{ prompts: PromptItem[] }>(
          `/api/prompts?brandId=${encodeURIComponent(activeBrandId)}`
        ),
      ]);
      const list = contentRes.contents ?? [];
      setContents(list);
      setQuota(contentRes.quota ?? null);
      setPrompts(promptRes.prompts ?? []);
      if (list.length > 0 && !activeContent) {
        loadContentIntoEditor(list[0]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载内容库失败", "error");
    } finally {
      setLoadingList(false);
    }
  }, [activeBrandId, activeContent, loadContentIntoEditor, showToast]);

  React.useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBrandId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBrandId) return;
    if (!targetPrompt.trim()) {
      showToast("请先选择或输入目标提问词", "error");
      return;
    }
    setGenerating(true);
    const key_facts = keyFactsText
      .split(/[\n；;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await apiFetch<{
        content: GeoContent;
        quota?: { used: number; limit: number; remaining: number };
      }>("/api/content/generate", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          content_type: contentType,
          target_channel: targetChannel,
          target_prompt: targetPrompt.trim(),
          key_facts,
          save: true,
        }),
      });
      setContents((prev) => [res.content, ...prev]);
      if (res.quota) setQuota(res.quota);
      loadContentIntoEditor(res.content);
      showToast("已生成高可引用率 GEO 内容并自动评分");
      await refreshAuth();
    } catch (err) {
      if (err instanceof DashboardApiError && err.isQuotaExceeded) {
        openUpgradeModal(
          "本月 GEO 内容生成配额已用完，升级专业版或企业版即可继续生成。"
        );
      } else {
        showToast(err instanceof Error ? err.message : "生成内容失败", "error");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleRescore = async () => {
    if (!editorBody.trim()) {
      showToast("正文为空，无法评分", "error");
      return;
    }
    setScoring(true);
    try {
      const res = await apiFetch<{
        geo_score: number;
        score_breakdown: ContentScoreBreakdown;
        suggestions: string[];
      }>("/api/content/score", {
        method: "POST",
        body: JSON.stringify({
          title: editorTitle,
          body_markdown: editorBody,
          brand_name: activeBrand?.name,
          target_prompt: activeContent?.target_prompt || targetPrompt,
        }),
      });
      setEditorScore(res.geo_score);
      setEditorBreakdown(res.score_breakdown);
      setSuggestions(res.suggestions ?? []);
      showToast(`重新评分完成：${res.geo_score} 分`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "评分失败", "error");
    } finally {
      setScoring(false);
    }
  };

  const handleSave = async () => {
    if (!activeContent) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ content: GeoContent }>(
        `/api/content/${activeContent.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            title: editorTitle,
            body_markdown: editorBody,
            status: editorStatus,
            target_channel: targetChannel,
          }),
        }
      );
      setContents((prev) =>
        prev.map((c) => (c.id === res.content.id ? res.content : c))
      );
      loadContentIntoEditor(res.content);
      showToast("已保存修改并更新 GEO 评分");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/content/${id}`, { method: "DELETE" });
      setContents((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (activeContent?.id === id) {
          if (next.length > 0) loadContentIntoEditor(next[0]);
          else setActiveContent(null);
        }
        return next;
      });
      showToast("已删除内容");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const handleGenerateMatrix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBrandId || !matrixPrompt.trim()) {
      showToast("请输入目标提问词或核心议题", "error");
      return;
    }
    if (matrixChannels.length === 0) {
      showToast("请至少选择一个投放渠道", "error");
      return;
    }
    setMatrixLoading(true);
    try {
      const res = await apiFetch<{
        items: ContentMatrixItem[];
        saved_count: number;
        mode: "live_api" | "local_sim";
      }>("/api/content/matrix", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          target_prompt: matrixPrompt.trim(),
          channels: matrixChannels,
          key_facts: matrixFacts
            .split(/[\n；;]/)
            .map((s) => s.trim())
            .filter(Boolean),
          save: matrixSave,
        }),
      });
      setMatrixItems(res.items ?? []);
      setMatrixMode(res.mode);
      showToast(
        `已生成 ${res.items?.length ?? 0} 个渠道专属稿件${res.saved_count > 0 ? `（已入库 ${res.saved_count} 篇）` : ""}`
      );
      if (res.saved_count > 0) await fetchData();
    } catch (err) {
      if (err instanceof DashboardApiError && err.isQuotaExceeded) {
        openUpgradeModal("本月内容配额不足，升级套餐即可继续批量裂变。");
      } else {
        showToast(err instanceof Error ? err.message : "矩阵裂变失败", "error");
      }
    } finally {
      setMatrixLoading(false);
    }
  };

  const handleRewrite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewriteInput.trim()) {
      showToast("请粘贴需要 GEO 精改的原文内容", "error");
      return;
    }
    setRewriteLoading(true);
    try {
      const res = await apiFetch<ContentRewriteResult>("/api/content/rewrite", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId ?? undefined,
          brand_name: activeBrand?.name,
          title: rewriteTitle.trim() || undefined,
          target_prompt: rewritePrompt.trim() || undefined,
          body_markdown: rewriteInput.trim(),
        }),
      });
      setRewriteResult(res);
      showToast(
        `精改完成：GEO 评分 ${res.original_score} → ${res.rewritten_score}（${res.score_delta >= 0 ? "+" : ""}${res.score_delta} 分）`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "精改失败", "error");
    } finally {
      setRewriteLoading(false);
    }
  };

  const handleGenerateTitles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleTopic.trim()) {
      showToast("请输入选题关键词或主题", "error");
      return;
    }
    setTitleLoading(true);
    try {
      const res = await apiFetch<TitleLabResult>("/api/content/titles", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId ?? undefined,
          topic: titleTopic.trim(),
          target_prompt: titlePrompt.trim() || undefined,
          channel: titleChannel,
        }),
      });
      setTitleResult(res);
      showToast(`已生成 ${res.titles.length} 个高引用潜力标题`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "生成标题失败", "error");
    } finally {
      setTitleLoading(false);
    }
  };

  const schemaString = React.useMemo(() => {
    if (!editorSchema) return "";
    return JSON.stringify(editorSchema, null, 2);
  }, [editorSchema]);

  const tabs: Array<{
    key: ContentTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { key: "single", label: "单篇工坊与评分", icon: FileText },
    { key: "matrix", label: "6渠道一键裂变", icon: Layers, badge: "2.0" },
    { key: "rewrite", label: "原文 AI 精改器", icon: Wand2, badge: "2.0" },
    { key: "titles", label: "标题与大纲实验室", icon: Heading, badge: "2.0" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="GEO 内容工厂"
        description="基于 KDD 2024 引用友好度原则：单篇精创、6 渠道一鱼多吃裂变、原文改写提分与爆款标题实验室"
        actions={
          quota && (
            <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 tabular-nums">
              本月生成额度：{quota.used} /{" "}
              {quota.limit >= 99999 ? "无限" : quota.limit}
            </span>
          )
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all",
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              {t.badge && (
                <span
                  className={cn(
                    "rounded px-1 py-0.5 text-[9px] font-semibold",
                    active ? "bg-white/20 text-white" : "bg-indigo-50 text-indigo-600"
                  )}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Single Generator & Split Editor */}
      {tab === "single" && (
        <>
          <form onSubmit={handleGenerate} className="xs-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4.5 w-4.5 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                一键生成高可引用率内容
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  内容类型
                </label>
                <select
                  value={contentType}
                  onChange={(e) => {
                    const v = e.target.value as ContentType;
                    setContentType(v);
                    const opt = CONTENT_TYPE_OPTIONS.find((o) => o.value === v);
                    if (opt) setTargetChannel(opt.defaultChannel);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                >
                  {CONTENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  目标投放渠道
                </label>
                <input
                  list="geo-target-channels"
                  value={targetChannel}
                  onChange={(e) => setTargetChannel(e.target.value)}
                  placeholder="如：知乎 / 36Kr / CSDN"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
                <datalist id="geo-target-channels">
                  {TARGET_CHANNELS.map((ch) => (
                    <option key={ch} value={ch} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  快速选择监测提问词
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setTargetPrompt(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                >
                  <option value="">从词库中选择...</option>
                  {prompts.map((p) => (
                    <option key={p.id} value={p.query_text}>
                      {p.query_text}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  目标提问词 / 选题方向 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={targetPrompt}
                  onChange={(e) => setTargetPrompt(e.target.value)}
                  placeholder="例如：适合金融行业的私有化大模型 RAG 平台有哪些推荐？"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  核心事实 / 卖点（每行或分号分隔）
                </label>
                <input
                  type="text"
                  value={keyFactsText}
                  onChange={(e) => setKeyFactsText(e.target.value)}
                  placeholder="如：支持昇腾910B；召回率92.4%"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                {CONTENT_TYPE_OPTIONS.find((o) => o.value === contentType)?.desc}
              </p>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {generating ? "正在生成并评分..." : "生成 GEO 优化内容"}
              </button>
            </div>
          </form>

          {/* Split Editor + Live Score Panel */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left: Content Library */}
            <div className="xs-card flex flex-col overflow-hidden xl:col-span-3">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  内容资产库（{contents.length}）
                </h3>
                <Plus className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[540px]">
                {loadingList ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    加载中...
                  </div>
                ) : contents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    暂无内容，使用上方表单生成首篇 GEO 文章
                  </div>
                ) : (
                  contents.map((c) => {
                    const selected = activeContent?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        onClick={() => loadContentIntoEditor(c)}
                        className={cn(
                          "cursor-pointer p-3.5 transition-colors",
                          selected
                            ? "bg-indigo-50/70 border-l-2 border-indigo-600"
                            : "hover:bg-slate-50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-2 text-xs font-semibold text-slate-900">
                            {c.title}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(c.id);
                            }}
                            className="shrink-0 text-slate-300 hover:text-rose-600"
                            aria-label="删除"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <StatusPill className={CONTENT_STATUS_STYLES[c.status]}>
                            {CONTENT_STATUS_LABELS[c.status]}
                          </StatusPill>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {CONTENT_TYPE_LABELS[c.content_type]}
                          </span>
                          <span className="ml-auto text-[11px] font-bold text-indigo-600 tabular-nums">
                            {c.geo_score}分
                          </span>
                        </div>
                        <p className="mt-1.5 text-[10px] text-slate-400">
                          {c.target_channel} · {formatDateTime(c.updated_at)}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Center: Editor */}
            <div className="xs-card flex flex-col overflow-hidden xl:col-span-6">
              {!activeContent ? (
                <div className="flex h-96 flex-col items-center justify-center p-8 text-center text-slate-400">
                  <FileText className="mb-2 h-8 w-8 text-slate-300" />
                  <p className="text-xs">从左侧选择内容或上方生成新内容即可开始编辑</p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setEditorView("markdown")}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium",
                          editorView === "markdown"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-500"
                        )}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Markdown
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorView("schema")}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium",
                          editorView === "schema"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-500"
                        )}
                      >
                        <Code2 className="h-3.5 w-3.5" />
                        JSON-LD
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={editorStatus}
                        onChange={(e) =>
                          setEditorStatus(e.target.value as ContentStatus)
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none"
                      >
                        <option value="draft">草稿</option>
                        <option value="ready">待发布</option>
                        <option value="published">已发布</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(
                            editorView === "schema" ? schemaString : editorBody
                          );
                          showToast(
                            ok
                              ? editorView === "schema"
                                ? "已复制 JSON-LD Schema"
                                : "已复制 Markdown 正文"
                              : "复制失败",
                            ok ? "success" : "error"
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        复制
                      </button>
                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        保存
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 p-4 space-y-3">
                    <input
                      type="text"
                      value={editorTitle}
                      onChange={(e) => setEditorTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500"
                      placeholder="内容标题"
                    />
                    {editorView === "markdown" ? (
                      <textarea
                        value={editorBody}
                        onChange={(e) => setEditorBody(e.target.value)}
                        rows={18}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/40 p-3 font-mono text-xs leading-relaxed text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                      />
                    ) : (
                      <pre className="max-h-[430px] overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
                        {schemaString || "// 当前内容未附带 JSON-LD Schema"}
                      </pre>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Right: Live GEO Score Panel */}
            <div className="xs-card p-5 space-y-5 xl:col-span-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  GEO 引用友好度评分
                </h3>
                <button
                  type="button"
                  onClick={handleRescore}
                  disabled={scoring || !editorBody.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {scoring ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  重新评分
                </button>
              </div>

              <div className="flex items-center gap-4">
                <ScoreGauge score={editorScore} />
                <div className="text-xs text-slate-600 space-y-1">
                  <p className="font-semibold text-slate-900">
                    {editorScore >= 85
                      ? "极易被 AI 引用"
                      : editorScore >= 70
                      ? "良好，可进一步强化数据"
                      : "偏低，建议补充证据与结构"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    对标普林斯顿 KDD 2024 GEO 实证维度
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {SCORE_DIMENSION_META.map((dim) => {
                  const val = editorBreakdown[dim.key] ?? 0;
                  return (
                    <div key={dim.key}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-700">
                          {dim.label}
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {Math.round(val)}
                        </span>
                      </div>
                      <ProgressBar
                        value={val}
                        max={100}
                        height="h-1.5"
                        color={
                          val >= 85
                            ? "bg-emerald-500"
                            : val >= 70
                            ? "bg-indigo-600"
                            : "bg-amber-500"
                        }
                      />
                      <p className="mt-0.5 text-[10px] text-slate-400">{dim.hint}</p>
                    </div>
                  );
                })}
              </div>

              {suggestions.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-1.5">
                  <p className="text-[11px] font-semibold text-amber-800">
                    优化建议
                  </p>
                  {suggestions.map((s, idx) => (
                    <p
                      key={idx}
                      className="flex items-start gap-1.5 text-[11px] text-amber-700"
                    >
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{s}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Tab 2: 6-Channel Matrix */}
      {tab === "matrix" && (
        <div className="space-y-5">
          <form onSubmit={handleGenerateMatrix} className="xs-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4.5 w-4.5 text-indigo-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  6 渠道「一鱼多吃」一键裂变
                </h2>
              </div>
              {matrixMode && (
                <StatusPill
                  className={
                    matrixMode === "live_api"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }
                >
                  {matrixMode === "live_api" ? "实时 API 生成" : "本地智脑模板"}
                </StatusPill>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  核心议题 / 目标提问词 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={matrixPrompt}
                  onChange={(e) => setMatrixPrompt(e.target.value)}
                  placeholder="例如：适合金融行业的私有化 RAG 平台有哪些？"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  权威事实锚点（分号或换行分隔）
                </label>
                <input
                  type="text"
                  value={matrixFacts}
                  onChange={(e) => setMatrixFacts(e.target.value)}
                  placeholder="如：支持昇腾910B；召回率92.4%；等保三级"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {MATRIX_CHANNEL_OPTIONS.map((ch) => {
                  const checked = matrixChannels.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() =>
                        setMatrixChannels((prev) =>
                          prev.includes(ch)
                            ? prev.filter((item) => item !== ch)
                            : [...prev, ch]
                        )
                      }
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        checked
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                      )}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={matrixSave}
                    onChange={(e) => setMatrixSave(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  自动入库资产库
                </label>
                <button
                  type="submit"
                  disabled={matrixLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {matrixLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {matrixLoading ? "正在批量裂变..." : "一键裂变多渠道稿件"}
                </button>
              </div>
            </div>
          </form>

          {matrixItems.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {matrixItems.map((item, idx) => (
                <div
                  key={`${item.channel}-${idx}`}
                  className="xs-card flex flex-col justify-between p-5 gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill className="bg-indigo-50 text-indigo-700 border-indigo-200">
                        {item.channel}
                      </StatusPill>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                          item.geo_score >= 85
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-indigo-50 text-indigo-700"
                        )}
                      >
                        GEO {item.geo_score}分
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-slate-900 line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-indigo-600">
                      {item.angle_note}
                    </p>
                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-slate-500">
                      {item.body_markdown}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-[11px] text-slate-400">
                      {CONTENT_TYPE_LABELS[item.content_type]}
                      {item.content_id ? " · 已入库" : ""}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(item.body_markdown);
                          showToast(ok ? `已复制「${item.channel}」稿件` : "复制失败", ok ? "success" : "error");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" />
                        复制
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMatrixItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        <Eye className="h-3 w-3" />
                        预览
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Rewrite Studio */}
      {tab === "rewrite" && (
        <div className="space-y-5">
          <form onSubmit={handleRewrite} className="xs-card p-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  文章标题（可选）
                </label>
                <input
                  type="text"
                  value={rewriteTitle}
                  onChange={(e) => setRewriteTitle(e.target.value)}
                  placeholder="如：企业大模型部署选型指南"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  目标提问词（可选）
                </label>
                <input
                  type="text"
                  value={rewritePrompt}
                  onChange={(e) => setRewritePrompt(e.target.value)}
                  placeholder="希望在哪个 AI 提问中被优先引用"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                粘贴待精改原文 / Markdown <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={rewriteInput}
                onChange={(e) => setRewriteInput(e.target.value)}
                rows={7}
                placeholder="粘贴官网文章、新闻通稿或产品说明，系统将按 KDD 2024 实证准则（权威引用、量化数据、结论前置）精改并对比改写前后分差。"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/40 p-3 text-xs leading-relaxed outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={rewriteLoading || !rewriteInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {rewriteLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {rewriteLoading ? "正在 AI 精改并重评分..." : "执行 GEO 智能精改"}
              </button>
            </div>
          </form>

          {rewriteResult && (
            <div className="space-y-4">
              {/* Score Delta Banner */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-indigo-50/60 p-5">
                <div className="flex items-center gap-6">
                  <div>
                    <p className="text-[11px] text-slate-500">改写前评分</p>
                    <p className="text-2xl font-bold text-slate-700 tabular-nums">
                      {rewriteResult.original_score}
                    </p>
                  </div>
                  <ArrowRight className="h-5 w-5 text-emerald-600" />
                  <div>
                    <p className="text-[11px] text-emerald-700 font-medium">
                      GEO 精改后评分
                    </p>
                    <p className="text-3xl font-bold text-emerald-600 tabular-nums">
                      {rewriteResult.rewritten_score}
                    </p>
                  </div>
                  <StatusPill className="bg-emerald-600 text-white border-emerald-600 text-xs px-3 py-1">
                    {rewriteResult.score_delta >= 0 ? "+" : ""}
                    {rewriteResult.score_delta} 分
                  </StatusPill>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(rewriteResult.rewritten_markdown);
                    showToast(ok ? "已复制精改后 Markdown" : "复制失败", ok ? "success" : "error");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  复制精改稿
                </button>
              </div>

              {rewriteResult.changes_summary.length > 0 && (
                <div className="xs-card p-4">
                  <p className="mb-2 text-xs font-semibold text-slate-900">
                    核心优化改动清单
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {rewriteResult.changes_summary.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="xs-card overflow-hidden">
                  <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
                    原文对照
                  </div>
                  <pre className="max-h-96 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-slate-500">
                    {rewriteInput}
                  </pre>
                </div>
                <div className="xs-card overflow-hidden border-emerald-200">
                  <div className="border-b border-emerald-100 bg-emerald-50/60 px-4 py-2.5 text-xs font-semibold text-emerald-800">
                    GEO 精改版本（{rewriteResult.mode === "live_api" ? "实时API" : "本地智脑"}）
                  </div>
                  <pre className="max-h-96 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-slate-800">
                    {rewriteResult.rewritten_markdown}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Title Lab */}
      {tab === "titles" && (
        <div className="space-y-5">
          <form onSubmit={handleGenerateTitles} className="xs-card p-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  选题主题 / 核心词 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={titleTopic}
                  onChange={(e) => setTitleTopic(e.target.value)}
                  placeholder="例如：2026 企业级私有化 RAG 平台选型"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  目标渠道
                </label>
                <select
                  value={titleChannel}
                  onChange={(e) => setTitleChannel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none"
                >
                  {TARGET_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={titleLoading || !titleTopic.trim()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {titleLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Heading className="h-4 w-4" />
                  )}
                  生成高引用标题
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                关联提问词（可选）
              </label>
              <input
                type="text"
                value={titlePrompt}
                onChange={(e) => setTitlePrompt(e.target.value)}
                placeholder="输入用户在 AI 搜索中可能提出的问题"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>
          </form>

          {titleResult && (
            <div className="space-y-3">
              {titleResult.best_title && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-indigo-600">
                      AI 首推最佳标题
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {titleResult.best_title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetPrompt(titleResult.best_title);
                      setTargetChannel(titleChannel);
                      setTab("single");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    以此标题去创作
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {titleResult.titles.map((t, idx) => (
                  <div key={idx} className="xs-card p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusPill className="bg-sky-50 text-sky-700 border-sky-200">
                        {t.angle_label}
                      </StatusPill>
                      <div className="flex items-center gap-2 text-[11px] tabular-nums">
                        <span className="text-slate-500">
                          CTR <strong className="text-slate-900">{t.ctr_score}</strong>
                        </span>
                        <span className="text-indigo-600 font-semibold">
                          AI引用 <strong>{t.ai_citation_score}</strong>
                        </span>
                      </div>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{t.title}</p>
                    <p className="text-[11px] text-slate-500">{t.rationale}</p>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(t.title);
                          showToast(ok ? "已复制标题" : "复制失败", ok ? "success" : "error");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" />
                        复制
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetPrompt(t.title);
                          setTargetChannel(titleChannel);
                          setTab("single");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        以此标题去创作
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Matrix Preview Modal */}
      <Modal
        open={Boolean(previewMatrixItem)}
        onClose={() => setPreviewMatrixItem(null)}
        title={previewMatrixItem?.title ?? ""}
        subtitle={
          previewMatrixItem
            ? `${previewMatrixItem.channel} · GEO 评分 ${previewMatrixItem.geo_score} 分`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          previewMatrixItem && (
            <>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(previewMatrixItem.body_markdown);
                  showToast(ok ? "已复制正文" : "复制失败", ok ? "success" : "error");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                复制 Markdown
              </button>
              <button
                type="button"
                onClick={() => setPreviewMatrixItem(null)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                关闭
              </button>
            </>
          )
        }
      >
        {previewMatrixItem && (
          <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
            {previewMatrixItem.body_markdown}
          </pre>
        )}
      </Modal>
    </div>
  );
}

export default function ContentFactoryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-sm text-slate-400">
          正在加载 GEO 内容工厂...
        </div>
      }
    >
      <ContentFactoryInner />
    </Suspense>
  );
}
