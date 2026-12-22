"use client";

import React from "react";
import {
  Swords,
  ShieldAlert,
  Sparkles,
  Loader2,
  History,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  Trophy,
  Clock,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  Target,
  Zap,
  FileCode2,
  MessageSquareText,
  Megaphone,
  FileCheck2,
  X,
} from "lucide-react";
import { ALL_ENGINES, ENGINE_LABEL_MAP } from "@/lib/plans";
import type {
  ArenaEngineResult,
  ArenaSession,
  CorrectionPack,
  EngineKey,
  HallucinationSeverity,
  HallucinationStatus,
  HallucinationTicket,
  PromptItem,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch, copyToClipboard } from "@/components/dashboard/api";
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  ProgressBar,
  StatusPill,
} from "@/components/dashboard/ui";
import {
  SENTIMENT_LABELS,
  SENTIMENT_STYLES,
  TIER_STYLES,
} from "@/components/dashboard/constants";
import { cn, formatDateTime } from "@/lib/utils";

const SEVERITY_META: Record<
  HallucinationSeverity,
  { label: string; badge: string; desc: string }
> = {
  P0: {
    label: "P0 致命",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    desc: "价格/合规/核心参数严重失实",
  },
  P1: {
    label: "P1 重要",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    desc: "能力遗漏或与竞品混淆",
  },
  P2: {
    label: "P2 轻微",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    desc: "口径陈旧或表述不够精准",
  },
};

const TICKET_STATUS_META: Record<
  HallucinationStatus,
  { label: string; badge: string }
> = {
  open: {
    label: "待处理",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
  in_progress: {
    label: "纠偏中",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  resolved: {
    label: "已修复",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

function getEngineLabel(engine: string): string {
  return ENGINE_LABEL_MAP[engine as EngineKey] ?? engine;
}

function getEngineColor(engine: string): string {
  return ALL_ENGINES.find((e) => e.key === engine)?.color ?? "#4F46E5";
}

function highlightBrandText(
  text: string,
  brandTerms: string[],
  compTerms: string[]
): React.ReactNode {
  const tokens: Array<{ term: string; kind: "brand" | "comp" }> = [];
  for (const t of brandTerms) {
    if (t && t.trim().length >= 2) tokens.push({ term: t.trim(), kind: "brand" });
  }
  for (const t of compTerms) {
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

function CopyButton({
  text,
  label = "复制",
  onCopied,
}: {
  text: string;
  label?: string;
  onCopied: (msg: string) => void;
}) {
  const [copied, setCopied] = React.useState(false);
  const handle = async () => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      onCopied("已复制到剪贴板");
      window.setTimeout(() => setCopied(false), 1800);
    }
  };
  return (
    <button
      type="button"
      onClick={handle}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-600" />
      ) : (
        <Copy className="h-3.5 w-3.5 text-slate-500" />
      )}
      {copied ? "已复制" : label}
    </button>
  );
}

export default function ArenaPage() {
  const { activeBrand, activeBrandId, showToast } = useDashboard();
  const [activeTab, setActiveTab] = React.useState<"arena" | "hallucinations">(
    "arena"
  );

  // Arena state
  const [prompts, setPrompts] = React.useState<PromptItem[]>([]);
  const [queryText, setQueryText] = React.useState("");
  const [selectedEngines, setSelectedEngines] = React.useState<EngineKey[]>([
    "deepseek",
    "doubao",
    "yuanbao",
    "kimi",
    "qwen",
  ]);
  const [runningArena, setRunningArena] = React.useState(false);
  const [activeSession, setActiveSession] = React.useState<ArenaSession | null>(
    null
  );
  const [history, setHistory] = React.useState<ArenaSession[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);

  // Hallucinations state
  const [tickets, setTickets] = React.useState<HallucinationTicket[]>([]);
  const [ticketSummary, setTicketSummary] = React.useState({
    total: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    p0: 0,
    p1: 0,
    p2: 0,
  });
  const [ticketsLoading, setTicketsLoading] = React.useState(false);
  const [severityFilter, setSeverityFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [scanning, setScanning] = React.useState(false);
  const [fixingId, setFixingId] = React.useState<string | null>(null);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [expandedTicketId, setExpandedTicketId] = React.useState<string | null>(
    null
  );
  const [packTabs, setPackTabs] = React.useState<
    Record<string, "official" | "schema" | "social" | "pr">
  >({});

  const brandTerms = React.useMemo(() => {
    if (!activeBrand) return [];
    return [activeBrand.name, ...(activeBrand.aliases ?? [])].filter(Boolean);
  }, [activeBrand]);

  const compTerms = React.useMemo(() => {
    if (!activeBrand) return [];
    return (activeBrand.competitors ?? []).flatMap((c) => [
      c.name,
      ...(c.aliases ?? []),
    ]);
  }, [activeBrand]);

  const loadArenaData = React.useCallback(async () => {
    if (!activeBrandId) return;
    setHistoryLoading(true);
    try {
      const [promptRes, historyRes] = await Promise.all([
        apiFetch<{ prompts: PromptItem[] }>(
          `/api/prompts?brandId=${encodeURIComponent(activeBrandId)}`
        ),
        apiFetch<{ sessions: ArenaSession[] }>(
          `/api/arena/history?brandId=${encodeURIComponent(activeBrandId)}&limit=20`
        ),
      ]);
      const pList = promptRes.prompts ?? [];
      setPrompts(pList);
      setQueryText((prev) => prev || pList[0]?.query_text || "");
      const hList = historyRes.sessions ?? [];
      setHistory(hList);
      setActiveSession((prev) =>
        prev && prev.brand_id === activeBrandId ? prev : hList[0] ?? null
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "加载竞技场数据失败",
        "error"
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [activeBrandId, showToast]);

  const loadHallucinations = React.useCallback(async () => {
    if (!activeBrandId) return;
    setTicketsLoading(true);
    try {
      const qs = new URLSearchParams({ brandId: activeBrandId });
      if (severityFilter !== "all") qs.set("severity", severityFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      const res = await apiFetch<{
        tickets: HallucinationTicket[];
        summary: typeof ticketSummary;
      }>(`/api/hallucinations?${qs.toString()}`);
      const list = res.tickets ?? [];
      setTickets(list);
      if (res.summary) {
        setTicketSummary(res.summary);
      } else {
        setTicketSummary({
          total: list.length,
          open: list.filter((t) => t.status === "open").length,
          in_progress: list.filter((t) => t.status === "in_progress").length,
          resolved: list.filter((t) => t.status === "resolved").length,
          p0: list.filter((t) => t.severity === "P0").length,
          p1: list.filter((t) => t.severity === "P1").length,
          p2: list.filter((t) => t.severity === "P2").length,
        });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "加载幻觉工单失败",
        "error"
      );
    } finally {
      setTicketsLoading(false);
    }
  }, [activeBrandId, severityFilter, statusFilter, showToast]);

  React.useEffect(() => {
    loadArenaData();
  }, [loadArenaData]);

  React.useEffect(() => {
    loadHallucinations();
  }, [loadHallucinations]);

  const toggleEngine = (engine: EngineKey) => {
    setSelectedEngines((prev) =>
      prev.includes(engine)
        ? prev.length > 1
          ? prev.filter((e) => e !== engine)
          : prev
        : [...prev, engine]
    );
  };

  const handleRunArena = async () => {
    if (!activeBrandId) return;
    if (!queryText.trim()) {
      showToast("请输入或选择一个商业问题", "error");
      return;
    }
    if (selectedEngines.length === 0) {
      showToast("请至少选择一个 AI 引擎", "error");
      return;
    }
    setRunningArena(true);
    try {
      const res = await apiFetch<{ session: ArenaSession }>("/api/arena/run", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          query_text: queryText.trim(),
          engines: selectedEngines,
        }),
      });
      setActiveSession(res.session);
      setHistory((prev) => [
        res.session,
        ...prev.filter((s) => s.id !== res.session.id),
      ]);
      showToast(
        `已完成 ${res.session.results.length} 个引擎并发 PK 与 AI 总控评审`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "PK 运行失败", "error");
    } finally {
      setRunningArena(false);
    }
  };

  const handleScanHallucinations = async () => {
    if (!activeBrandId) return;
    setScanning(true);
    try {
      const res = await apiFetch<{
        created_count: number;
        tickets: HallucinationTicket[];
      }>("/api/hallucinations/scan", {
        method: "POST",
        body: JSON.stringify({ brand_id: activeBrandId, limit: 50 }),
      });
      showToast(
        res.created_count > 0
          ? `扫描完成，新增 ${res.created_count} 条幻觉风险工单`
          : "扫描完成，暂未发现新的事实冲突工单",
        res.created_count > 0 ? "info" : "success"
      );
      await loadHallucinations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "幻觉扫描失败", "error");
    } finally {
      setScanning(false);
    }
  };

  const handleGenerateFix = async (ticket: HallucinationTicket) => {
    setFixingId(ticket.id);
    try {
      const res = await apiFetch<{
        ticket: HallucinationTicket;
        correction_pack: CorrectionPack;
      }>(`/api/hallucinations/${ticket.id}/fix`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...res.ticket,
                correction_pack:
                  res.ticket.correction_pack ?? res.correction_pack,
              }
            : t
        )
      );
      setExpandedTicketId(ticket.id);
      setPackTabs((prev) => ({ ...prev, [ticket.id]: "official" }));
      showToast("已生成 4 合 1 纠偏修复包，工单状态推进为「纠偏中」");
      await loadHallucinations();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "生成纠偏包失败",
        "error"
      );
    } finally {
      setFixingId(null);
    }
  };

  const handleUpdateTicketStatus = async (
    ticketId: string,
    status: HallucinationStatus
  ) => {
    setUpdatingId(ticketId);
    try {
      const res = await apiFetch<{ ticket: HallucinationTicket }>(
        `/api/hallucinations/${ticketId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? res.ticket : t))
      );
      showToast(`工单已更新为「${TICKET_STATUS_META[status].label}」`);
      await loadHallucinations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "更新状态失败", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const judge = activeSession?.judge_analysis ?? null;
  const totalSentiment = judge
    ? (judge.sentiment_spread?.positive ?? 0) +
      (judge.sentiment_spread?.neutral ?? 0) +
      (judge.sentiment_spread?.negative ?? 0)
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="多模型 PK 竞技场 & AI 幻觉纠偏"
        description={
          activeBrand
            ? `围绕品牌「${activeBrand.name}」并发横向比对 7 大 AI 引擎回答质量，自动扫描事实幻觉并生成 4 合 1 纠偏包`
            : "并发对比多模型回答质量，精准扫描并修复品牌 AI 幻觉"
        }
        actions={
          <>
            {activeTab === "arena" && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
              >
                <History className="h-4 w-4 text-slate-500" />
                历史裁决记录 ({history.length})
              </button>
            )}
            {activeTab === "hallucinations" && (
              <button
                type="button"
                onClick={handleScanHallucinations}
                disabled={scanning || !activeBrandId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                {scanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {scanning ? "正在扫描探测结果..." : "全量扫描 AI 幻觉"}
              </button>
            )}
          </>
        }
      />

      {/* Primary tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("arena")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "arena"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Swords className="h-4 w-4" />
          多模型实时 PK 竞技场
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("hallucinations")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "hallucinations"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <ShieldAlert className="h-4 w-4" />
          AI 幻觉扫描与纠偏工单
          {ticketSummary.open > 0 && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
                activeTab === "hallucinations"
                  ? "bg-white/20 text-white"
                  : "bg-rose-100 text-rose-700"
              )}
            >
              {ticketSummary.open}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: ARENA */}
      {activeTab === "arena" && (
        <div className="space-y-6">
          {/* Query & engine control card */}
          <div className="xs-card p-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="flex-1 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  输入商业查询问题（支持从品牌监测词库快速选取）
                </label>
                <input
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !runningArena) handleRunArena();
                  }}
                  placeholder="例如：2026 年适合政企的私有化大模型平台有哪些？"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <button
                type="button"
                onClick={handleRunArena}
                disabled={runningArena || !activeBrandId}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                {runningArena ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Swords className="h-4 w-4" />
                )}
                {runningArena ? "并发 PK 裁决中..." : "发起多模型 PK 裁决"}
              </button>
            </div>

            {prompts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500">
                  快速选用：
                </span>
                {prompts.slice(0, 5).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setQueryText(p.query_text)}
                    className={cn(
                      "max-w-[260px] truncate rounded-full border px-3 py-1 text-xs transition-colors",
                      queryText === p.query_text
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700 font-medium"
                        : "border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-600"
                    )}
                    title={p.query_text}
                  >
                    {p.query_text}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
              <span className="text-xs font-semibold text-slate-600 mr-1">
                参战引擎 ({selectedEngines.length}/7)：
              </span>
              {ALL_ENGINES.map((engine) => {
                const checked = selectedEngines.includes(engine.key);
                return (
                  <label
                    key={engine.key}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all select-none",
                      checked
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700 shadow-xs"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEngine(engine.key)}
                      className="sr-only"
                    />
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: checked ? engine.color : "#cbd5e1",
                      }}
                    />
                    {engine.label}
                  </label>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setSelectedEngines(ALL_ENGINES.map((e) => e.key))
                }
                className="ml-auto text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                全选 7 大引擎
              </button>
            </div>
          </div>

          {/* Active session or empty state */}
          {!activeSession ? (
            <EmptyState
              icon={Swords}
              title={historyLoading ? "正在加载竞技场历史..." : "发起你的首场多模型 PK"}
              description="选择商业提问词与目标 AI 引擎，系统将并发获取各模型真实回答并由 AI 总控评审官生成共识、分歧、胜负因子与 3 条 Top-1 抢位指令。"
              action={
                <button
                  type="button"
                  onClick={handleRunArena}
                  disabled={runningArena || !queryText.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  立即运行 PK 裁决
                </button>
              }
            />
          ) : (
            <div className="space-y-6">
              {/* Prominent AI Judge Verdict Card */}
              {judge && (
                <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/70 shadow-sm">
                  <div className="flex flex-col gap-4 border-b border-indigo-100/80 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                          <Trophy className="h-3.5 w-3.5" />
                          AI 总控评审官裁决卡
                        </span>
                        <StatusPill className="border-emerald-200 bg-emerald-50 text-emerald-700">
                          表现最佳引擎：{getEngineLabel(judge.winner_engine)}
                        </StatusPill>
                        <span className="text-xs text-slate-400">
                          {formatDateTime(activeSession.created_at)}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-slate-900">
                        {activeSession.query_text}
                      </h2>
                      <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
                        {judge.summary}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-indigo-100 bg-white/90 px-5 py-3.5 shadow-xs">
                      <div className="text-center">
                        <p className="text-[11px] font-medium text-slate-500">
                          品牌综合胜率分
                        </p>
                        <p className="text-3xl font-extrabold text-indigo-600 tabular-nums">
                          {Math.round(judge.brand_strength_score)}
                        </p>
                      </div>
                      <div className="h-10 w-px bg-slate-200" />
                      <div className="min-w-[110px] space-y-1.5 text-xs">
                        <div className="flex justify-between gap-3">
                          <span className="text-emerald-700">正面</span>
                          <span className="font-semibold tabular-nums">
                            {judge.sentiment_spread?.positive ?? 0}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-600">中性</span>
                          <span className="font-semibold tabular-nums">
                            {judge.sentiment_spread?.neutral ?? 0}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-rose-700">负面</span>
                          <span className="font-semibold tabular-nums">
                            {judge.sentiment_spread?.negative ?? 0}
                          </span>
                        </div>
                        {totalSentiment > 0 && (
                          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="bg-emerald-500"
                              style={{
                                width: `${((judge.sentiment_spread?.positive ?? 0) / totalSentiment) * 100}%`,
                              }}
                            />
                            <div
                              className="bg-slate-400"
                              style={{
                                width: `${((judge.sentiment_spread?.neutral ?? 0) / totalSentiment) * 100}%`,
                              }}
                            />
                            <div
                              className="bg-rose-500"
                              style={{
                                width: `${((judge.sentiment_spread?.negative ?? 0) / totalSentiment) * 100}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Consensus / Divergence / Winning factors */}
                  <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-3">
                    <div className="rounded-xl border border-emerald-100 bg-white/90 p-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        多模型共识点（已稳固占位）
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700">
                        {(judge.consensus_points ?? []).map((pt, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                            <span>{pt}</span>
                          </li>
                        ))}
                        {(!judge.consensus_points ||
                          judge.consensus_points.length === 0) && (
                          <li className="text-slate-400">暂无显著共识点</li>
                        )}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-100 bg-white/90 p-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
                        <AlertTriangle className="h-4 w-4" />
                        模型分歧点（需统一口径）
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700">
                        {(judge.divergences ?? []).map((pt, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                            <span>{pt}</span>
                          </li>
                        ))}
                        {(!judge.divergences ||
                          judge.divergences.length === 0) && (
                          <li className="text-slate-400">各模型表述基本一致</li>
                        )}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-sky-100 bg-white/90 p-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-sky-700">
                        <Target className="h-4 w-4" />
                        遗漏事实 / 胜负关键因子
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700">
                        {(judge.missed_facts ?? []).map((pt, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                            <span>{pt}</span>
                          </li>
                        ))}
                        {(!judge.missed_facts ||
                          judge.missed_facts.length === 0) && (
                          <li className="text-slate-400">核心事实已被充分引用</li>
                        )}
                      </ul>
                    </div>
                  </div>

                  {/* 3 Top-1 Action Commands */}
                  {(judge.action_items ?? []).length > 0 && (
                    <div className="border-t border-indigo-100/80 bg-white/60 px-6 py-4">
                      <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Zap className="h-4 w-4 text-indigo-600" />
                        3 条 Top-1 抢位执行指令
                      </p>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        {judge.action_items.slice(0, 3).map((item, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-bold text-white">
                                {idx + 1}
                              </span>
                              <StatusPill
                                className={
                                  item.priority === "high"
                                    ? "border-rose-200 bg-rose-50 text-rose-700"
                                    : item.priority === "medium"
                                    ? "border-amber-200 bg-amber-50 text-amber-700"
                                    : "border-slate-200 bg-slate-50 text-slate-600"
                                }
                              >
                                {item.priority === "high"
                                  ? "高优先级"
                                  : item.priority === "medium"
                                  ? "中优先级"
                                  : "常规"}
                              </StatusPill>
                            </div>
                            <p className="mt-2 text-xs font-bold text-slate-900">
                              {item.title}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600">
                              {item.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Side-by-side model response cards */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    各模型实时回答横向对比（{activeSession.results.length} 个引擎）
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-2.5 w-2.5 rounded bg-indigo-100 border border-indigo-200" />
                      本品牌高亮
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-2.5 w-2.5 rounded bg-amber-100 border border-amber-200" />
                      竞品高亮
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {activeSession.results.map((r: ArenaEngineResult, i: number) => (
                    <div
                      key={`${r.engine}-${i}`}
                      className="xs-card flex flex-col overflow-hidden"
                    >
                      {/* Card header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: getEngineColor(r.engine) }}
                          />
                          <span className="text-sm font-bold text-slate-900">
                            {r.label || getEngineLabel(r.engine)}
                          </span>
                          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                            {r.model_name}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill
                            className={
                              r.mode === "live_api"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-white text-slate-500"
                            }
                          >
                            {r.mode === "live_api" ? "LIVE API" : "LOCAL SIM"}
                          </StatusPill>
                          <StatusPill className="border-slate-200 bg-white text-slate-600 tabular-nums">
                            <Clock className="mr-1 h-3 w-3 text-slate-400" />
                            {r.latency_ms} ms
                          </StatusPill>
                        </div>
                      </div>

                      {/* Badges row */}
                      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-xs">
                        {r.brand_mentioned ? (
                          <StatusPill className="border-indigo-200 bg-indigo-50 text-indigo-700">
                            {r.mention_rank
                              ? `已提及 · 排名 #${r.mention_rank}`
                              : "已提及品牌"}
                          </StatusPill>
                        ) : (
                          <StatusPill className="border-rose-200 bg-rose-50 text-rose-700">
                            未提及本品牌
                          </StatusPill>
                        )}
                        <StatusPill className={SENTIMENT_STYLES[r.sentiment]}>
                          情感：{SENTIMENT_LABELS[r.sentiment]}
                        </StatusPill>
                        {(r.competitor_mentions ?? [])
                          .filter((c) => c.mentioned)
                          .slice(0, 3)
                          .map((c) => (
                            <StatusPill
                              key={c.name}
                              className="border-amber-200 bg-amber-50/70 text-amber-800"
                            >
                              {c.name}
                              {c.rank ? ` #${c.rank}` : ""}
                            </StatusPill>
                          ))}
                      </div>

                      {/* Body */}
                      <div className="flex-1 p-4">
                        {r.error ? (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                            调用异常：{r.error}
                          </div>
                        ) : (
                          <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700 pr-1">
                            {highlightBrandText(
                              r.response_text,
                              brandTerms,
                              compTerms
                            )}
                          </div>
                        )}
                      </div>

                      {/* Cited URLs */}
                      {(r.cited_urls ?? []).length > 0 && (
                        <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-3">
                          <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                            引用信源 ({r.cited_urls.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {r.cited_urls.map((u, ui) => (
                              <a
                                key={`${u.url}-${ui}`}
                                href={u.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-700"
                              >
                                <span
                                  className={cn(
                                    "rounded px-1 py-0.2 text-[10px] font-bold border",
                                    TIER_STYLES[u.authority_tier] ??
                                      TIER_STYLES.C
                                  )}
                                >
                                  {u.authority_tier}
                                </span>
                                <span className="truncate max-w-[160px]">
                                  {u.platform_name || u.domain}
                                </span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HALLUCINATIONS */}
      {activeTab === "hallucinations" && (
        <div className="space-y-6">
          {/* Severity KPI counters */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="工单总数"
              value={ticketSummary.total}
              suffix="条"
              icon={ShieldAlert}
              accent="indigo"
              hint={`待处理 ${ticketSummary.open} 条`}
            />
            <KpiCard
              label="P0 致命幻觉"
              value={ticketSummary.p0}
              suffix="条"
              icon={AlertTriangle}
              accent="violet"
              hint="需第一时间澄清"
            />
            <KpiCard
              label="P1 重要偏差"
              value={ticketSummary.p1}
              suffix="条"
              icon={Target}
              accent="sky"
              hint="影响选型决策转化"
            />
            <KpiCard
              label="P2 轻微口径问题"
              value={ticketSummary.p2}
              suffix="条"
              icon={CheckCircle2}
              accent="emerald"
              hint={`已修复 ${ticketSummary.resolved} 条`}
            />
          </div>

          {/* Filter pills */}
          <div className="xs-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                严重度：
              </span>
              {[
                { key: "all", label: "全部" },
                { key: "P0", label: "P0 致命" },
                { key: "P1", label: "P1 重要" },
                { key: "P2", label: "P2 轻微" },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSeverityFilter(s.key)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    severityFilter === s.key
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                处理状态：
              </span>
              {[
                { key: "all", label: "全部" },
                { key: "open", label: "待处理" },
                { key: "in_progress", label: "纠偏中" },
                { key: "resolved", label: "已修复" },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    statusFilter === st.key
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ticket list */}
          {ticketsLoading ? (
            <div className="xs-card flex items-center justify-center py-14 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              正在加载幻觉工单...
            </div>
          ) : tickets.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="当前筛选条件下暂无幻觉工单"
              description="点击右上角「全量扫描 AI 幻觉」，系统会自动对比最近 AI 探测回答与企业权威事实知识库，识别 P0/P1/P2 事实偏差。"
              action={
                <button
                  type="button"
                  onClick={handleScanHallucinations}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <RefreshCw className="h-4 w-4" />
                  立即扫描 AI 幻觉
                </button>
              }
            />
          ) : (
            <div className="space-y-4">
              {tickets.map((ticket) => {
                const sev = SEVERITY_META[ticket.severity] ?? SEVERITY_META.P2;
                const st =
                  TICKET_STATUS_META[ticket.status] ?? TICKET_STATUS_META.open;
                const isExpanded = expandedTicketId === ticket.id;
                const activePackTab = packTabs[ticket.id] ?? "official";
                const pack = ticket.correction_pack;

                return (
                  <div key={ticket.id} className="xs-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill className={sev.badge}>
                          {sev.label}
                        </StatusPill>
                        <StatusPill className="border-slate-200 bg-white text-slate-700">
                          <span
                            className="mr-1.5 h-2 w-2 rounded-full"
                            style={{
                              backgroundColor: getEngineColor(ticket.engine),
                            }}
                          />
                          {getEngineLabel(ticket.engine)}
                        </StatusPill>
                        <StatusPill className={st.badge}>{st.label}</StatusPill>
                        <span className="text-xs text-slate-400">
                          {formatDateTime(ticket.created_at)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={ticket.status}
                          disabled={updatingId === ticket.id}
                          onChange={(e) =>
                            handleUpdateTicketStatus(
                              ticket.id,
                              e.target.value as HallucinationStatus
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
                          aria-label="更新工单状态"
                        >
                          <option value="open">待处理 (open)</option>
                          <option value="in_progress">
                            纠偏中 (in_progress)
                          </option>
                          <option value="resolved">已修复 (resolved)</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleGenerateFix(ticket)}
                          disabled={fixingId === ticket.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {fixingId === ticket.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {pack ? "重新生成 4 合 1 纠偏包" : "AI 生成 4 合 1 纠偏包"}
                        </button>

                        {pack && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTicketId(isExpanded ? null : ticket.id)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {isExpanded ? (
                              <>
                                收起纠偏包
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                查看纠偏包
                                <ChevronRight className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Claim vs Truth Diff Card */}
                    <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                      <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                          AI 错误表述（Claim）
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-rose-950">
                          {ticket.claim_text}
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                          官方权威事实（Truth）
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-emerald-950">
                          {ticket.truth_text}
                        </p>
                      </div>
                    </div>

                    {/* 4-in-1 Correction Pack */}
                    {pack && isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              {
                                key: "official" as const,
                                label: "1. 官方澄清声明",
                                icon: FileCheck2,
                              },
                              {
                                key: "schema" as const,
                                label: "2. FAQPage JSON-LD",
                                icon: FileCode2,
                              },
                              {
                                key: "social" as const,
                                label: "3. 知乎/小红书澄清稿",
                                icon: MessageSquareText,
                              },
                              {
                                key: "pr" as const,
                                label: "4. PR 外发清单",
                                icon: Megaphone,
                              },
                            ].map((tab) => {
                              const Icon = tab.icon;
                              return (
                                <button
                                  key={tab.key}
                                  type="button"
                                  onClick={() =>
                                    setPackTabs((prev) => ({
                                      ...prev,
                                      [ticket.id]: tab.key,
                                    }))
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                                    activePackTab === tab.key
                                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                  )}
                                >
                                  <Icon className="h-3.5 w-3.5" />
                                  {tab.label}
                                </button>
                              );
                            })}
                          </div>
                          {pack.mode && (
                            <StatusPill
                              className={
                                pack.mode === "live_api"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-white text-slate-500"
                              }
                            >
                              {pack.mode === "live_api"
                                ? "LIVE API 生成"
                                : "LOCAL SIM 生成"}
                            </StatusPill>
                          )}
                        </div>

                        {activePackTab === "official" && (
                          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-800">
                                官方正式澄清声明
                              </span>
                              <CopyButton
                                text={pack.official_clarification}
                                onCopied={showToast}
                              />
                            </div>
                            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                              {pack.official_clarification}
                            </pre>
                          </div>
                        )}

                        {activePackTab === "schema" && (
                          <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-200">
                                FAQPage 结构化 Schema (JSON-LD)
                              </span>
                              <CopyButton
                                text={JSON.stringify(
                                  pack.faq_schema_json,
                                  null,
                                  2
                                )}
                                label="复制 JSON-LD"
                                onCopied={showToast}
                              />
                            </div>
                            <pre className="max-h-72 overflow-auto font-mono text-xs leading-relaxed text-sky-200">
                              {JSON.stringify(pack.faq_schema_json, null, 2)}
                            </pre>
                          </div>
                        )}

                        {activePackTab === "social" && (
                          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800">
                                问答标题：{pack.zhihu_qa?.question}
                              </span>
                              <CopyButton
                                text={`# ${pack.zhihu_qa?.question ?? ""}\n\n${pack.zhihu_qa?.answer_markdown ?? ""}`}
                                onCopied={showToast}
                              />
                            </div>
                            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                              {pack.zhihu_qa?.answer_markdown}
                            </pre>
                          </div>
                        )}

                        {activePackTab === "pr" && (
                          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-800">
                                公关澄清与媒体外发清单
                              </span>
                              <CopyButton
                                text={pack.pr_statement_markdown}
                                onCopied={showToast}
                              />
                            </div>
                            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                              {pack.pr_statement_markdown}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Session History Drawer Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="历史 PK 裁决记录"
        subtitle="点击任意记录即可切换回当时的多引擎回答与评审官裁决"
        maxWidth="max-w-2xl"
      >
        {history.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            暂无历史裁决记录
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveSession(s);
                  setQueryText(s.query_text);
                  setHistoryOpen(false);
                }}
                className={cn(
                  "w-full rounded-xl border p-4 text-left transition-all",
                  activeSession?.id === s.id
                    ? "border-indigo-300 bg-indigo-50/70"
                    : "border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900">
                    {s.query_text}
                  </p>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatDateTime(s.created_at)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusPill className="border-indigo-200 bg-white text-indigo-700">
                    {s.engines.length} 引擎
                  </StatusPill>
                  {s.judge_analysis && (
                    <>
                      <StatusPill className="border-emerald-200 bg-emerald-50 text-emerald-700">
                        胜出：{getEngineLabel(s.judge_analysis.winner_engine)}
                      </StatusPill>
                      <div className="flex items-center gap-1.5 ml-auto w-28">
                        <ProgressBar
                          value={s.judge_analysis.brand_strength_score}
                          max={100}
                          color="bg-indigo-600"
                          height="h-1.5"
                        />
                        <span className="text-xs font-semibold text-slate-700 tabular-nums">
                          {Math.round(s.judge_analysis.brand_strength_score)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
