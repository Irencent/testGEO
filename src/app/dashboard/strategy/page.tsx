"use client";

import React from "react";
import Link from "next/link";
import {
  Radar,
  Filter,
  FileText,
  Sparkles,
  Loader2,
  Download,
  Printer,
  ArrowRight,
  Target,
  ShieldCheck,
  AlertTriangle,
  TrendingDown,
  CalendarDays,
  CheckCircle2,
  Globe,
  BookOpen,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import type {
  FunnelAnalysis,
  ProbeResult,
  StrategyReport,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch, downloadTextFile } from "@/components/dashboard/api";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  ProgressBar,
  StatusPill,
} from "@/components/dashboard/ui";
import {
  INTENT_BADGE_STYLES,
  INTENT_LABELS,
} from "@/components/dashboard/constants";
import { cn, formatDateTime } from "@/lib/utils";

function renderInlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-indigo-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function CleanMarkdownViewer({ markdown }: { markdown: string }) {
  const lines = (markdown || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Code block
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="my-3 overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100"
        >
          {codeLines.join("\n")}
        </pre>
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-5 border-slate-200" />);
      i++;
      continue;
    }

    // Headings
    if (trimmed.startsWith("#")) {
      const match = trimmed.match(/^(#{1,4})\s+(.*)$/);
      if (match) {
        const level = match[1].length;
        const text = match[2];
        if (level === 1) {
          blocks.push(
            <h1
              key={`h1-${i}`}
              className="mt-2 mb-4 border-b border-slate-200 pb-3 text-xl font-bold text-slate-900"
            >
              {renderInlineMarkdown(text)}
            </h1>
          );
        } else if (level === 2) {
          blocks.push(
            <h2
              key={`h2-${i}`}
              className="mt-6 mb-2.5 flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <span className="h-4 w-1 rounded-full bg-indigo-600" />
              {renderInlineMarkdown(text)}
            </h2>
          );
        } else {
          blocks.push(
            <h3
              key={`h3-${i}`}
              className="mt-4 mb-2 text-sm font-bold text-slate-800"
            >
              {renderInlineMarkdown(text)}
            </h3>
          );
        }
        i++;
        continue;
      }
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 rounded-r-xl border-l-4 border-indigo-400 bg-indigo-50/60 px-4 py-3 text-sm leading-relaxed text-slate-700"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInlineMarkdown(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Markdown Table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(lines[i]);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-4 overflow-x-auto rounded-xl border border-slate-200"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-3.5 py-2.5 font-semibold text-slate-700"
                  >
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((r, ri) => (
                <tr key={ri} className="hover:bg-slate-50/70">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3.5 py-2.5 text-slate-700">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2.5 space-y-1.5 pl-1">
          {items.map((item, li) => (
            <li
              key={li}
              className="flex gap-2.5 text-sm leading-relaxed text-slate-700"
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span>{renderInlineMarkdown(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-2.5 space-y-1.5 pl-1">
          {items.map((item, li) => (
            <li
              key={li}
              className="flex gap-2.5 text-sm leading-relaxed text-slate-700"
            >
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-[11px] font-bold text-indigo-700">
                {li + 1}
              </span>
              <span>{renderInlineMarkdown(item)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={`p-${i}`} className="my-2 text-sm leading-relaxed text-slate-700">
        {renderInlineMarkdown(trimmed)}
      </p>
    );
    i++;
  }

  return <div className="space-y-0.5">{blocks}</div>;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) =>
    typeof item === "string"
      ? item
      : typeof item === "object" && item !== null
      ? (item as { title?: string; name?: string; query_text?: string; domain?: string; action?: string }).title ??
        (item as { name?: string }).name ??
        (item as { query_text?: string }).query_text ??
        (item as { domain?: string }).domain ??
        (item as { action?: string }).action ??
        JSON.stringify(item)
      : String(item)
  );
}

interface RoadmapWeek {
  week: string;
  focus: string;
  actions: string[];
}

function parseRoadmap(raw: unknown): RoadmapWeek[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    if (typeof item === "string") {
      return { week: `第 ${idx + 1} 周`, focus: item, actions: [] };
    }
    const obj = item as Record<string, unknown>;
    return {
      week: String(obj.week ?? obj.phase ?? `第 ${idx + 1} 周`),
      focus: String(obj.focus ?? obj.title ?? obj.goal ?? "核心执行阶段"),
      actions: asStringArray(obj.actions ?? obj.tasks ?? []),
    };
  });
}

export default function StrategyPage() {
  const { activeBrand, activeBrandId, showToast } = useDashboard();
  const [activeTab, setActiveTab] = React.useState<
    "xray" | "funnel" | "reports"
  >("xray");

  // X-ray state
  const [selectedCompetitor, setSelectedCompetitor] = React.useState("");
  const [customCompetitor, setCustomCompetitor] = React.useState("");
  const [generatingXray, setGeneratingXray] = React.useState(false);
  const [xrayReport, setXrayReport] = React.useState<StrategyReport | null>(
    null
  );
  const [xrayHistory, setXrayHistory] = React.useState<StrategyReport[]>([]);

  // Funnel state
  const [funnelDays, setFunnelDays] = React.useState(7);
  const [funnel, setFunnel] = React.useState<FunnelAnalysis | null>(null);
  const [loadingFunnel, setLoadingFunnel] = React.useState(false);
  const [missedPrompts, setMissedPrompts] = React.useState<
    Array<{
      query_text: string;
      intent_type?: string;
      missed_count: number;
      engines: string[];
    }>
  >([]);

  // Executive reports state
  const [reports, setReports] = React.useState<StrategyReport[]>([]);
  const [activeReport, setActiveReport] = React.useState<StrategyReport | null>(
    null
  );
  const [loadingReports, setLoadingReports] = React.useState(false);
  const [generatingReport, setGeneratingReport] = React.useState(false);
  const [reportTypeToGen, setReportTypeToGen] = React.useState<
    "executive" | "funnel"
  >("executive");

  React.useEffect(() => {
    const first = activeBrand?.competitors?.[0]?.name ?? "";
    setSelectedCompetitor(first);
  }, [activeBrand]);

  const loadReports = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingReports(true);
    try {
      const res = await apiFetch<{ reports: StrategyReport[] }>(
        `/api/strategy/reports?brandId=${encodeURIComponent(activeBrandId)}&limit=30`
      );
      const all = res.reports ?? [];
      setReports(all);
      const xrays = all.filter((r) => r.report_type === "competitor_xray");
      setXrayHistory(xrays);
      setXrayReport((prev) =>
        prev && prev.brand_id === activeBrandId ? prev : xrays[0] ?? null
      );
      const execs = all.filter((r) => r.report_type !== "competitor_xray");
      setActiveReport((prev) =>
        prev && prev.brand_id === activeBrandId
          ? prev
          : execs[0] ?? all[0] ?? null
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载报告失败", "error");
    } finally {
      setLoadingReports(false);
    }
  }, [activeBrandId, showToast]);

  const loadFunnel = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingFunnel(true);
    try {
      const [funnelRes, probeRes] = await Promise.all([
        apiFetch<FunnelAnalysis>(
          `/api/strategy/funnel?brandId=${encodeURIComponent(activeBrandId)}&days=${funnelDays}`
        ),
        apiFetch<{ results: ProbeResult[] }>(
          `/api/probes/results?brandId=${encodeURIComponent(activeBrandId)}&limit=100`
        ).catch(() => ({ results: [] as ProbeResult[] })),
      ]);
      setFunnel(funnelRes);

      // Compute golden missed commercial prompts
      const map = new Map<
        string,
        {
          query_text: string;
          intent_type?: string;
          missed_count: number;
          engines: Set<string>;
        }
      >();
      for (const r of probeRes.results ?? []) {
        if (r.brand_mentioned || !r.query_text) continue;
        const existing = map.get(r.query_text) ?? {
          query_text: r.query_text,
          intent_type: r.intent_type,
          missed_count: 0,
          engines: new Set<string>(),
        };
        existing.missed_count += 1;
        existing.engines.add(r.engine);
        map.set(r.query_text, existing);
      }
      setMissedPrompts(
        Array.from(map.values())
          .map((m) => ({
            query_text: m.query_text,
            intent_type: m.intent_type,
            missed_count: m.missed_count,
            engines: Array.from(m.engines),
          }))
          .sort((a, b) => b.missed_count - a.missed_count)
          .slice(0, 10)
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载意图漏斗失败", "error");
    } finally {
      setLoadingFunnel(false);
    }
  }, [activeBrandId, funnelDays, showToast]);

  React.useEffect(() => {
    loadReports();
  }, [loadReports]);

  React.useEffect(() => {
    if (activeTab === "funnel") {
      loadFunnel();
    }
  }, [activeTab, loadFunnel]);

  const handleGenerateXray = async () => {
    if (!activeBrandId) return;
    const compName = (customCompetitor.trim() || selectedCompetitor).trim();
    if (!compName) {
      showToast("请选择或输入要逆向拆解的竞品名称", "error");
      return;
    }
    setGeneratingXray(true);
    try {
      const res = await apiFetch<{ report: StrategyReport }>(
        "/api/strategy/competitor-xray",
        {
          method: "POST",
          body: JSON.stringify({
            brand_id: activeBrandId,
            competitor_name: compName,
          }),
        }
      );
      setXrayReport(res.report);
      setXrayHistory((prev) => [
        res.report,
        ...prev.filter((r) => r.id !== res.report.id),
      ]);
      setReports((prev) => [
        res.report,
        ...prev.filter((r) => r.id !== res.report.id),
      ]);
      showToast(`已完成竞品「${compName}」X 光逆向拆解`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "X 光拆解失败", "error");
    } finally {
      setGeneratingXray(false);
    }
  };

  const handleGenerateExecutiveReport = async () => {
    if (!activeBrandId) return;
    setGeneratingReport(true);
    try {
      const res = await apiFetch<{ report: StrategyReport }>(
        "/api/strategy/report",
        {
          method: "POST",
          body: JSON.stringify({
            brand_id: activeBrandId,
            report_type: reportTypeToGen,
            days: funnelDays,
          }),
        }
      );
      setActiveReport(res.report);
      setReports((prev) => [
        res.report,
        ...prev.filter((r) => r.id !== res.report.id),
      ]);
      showToast("最新高管级 GEO 诊断白皮书已生成并归档");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "报告生成失败", "error");
    } finally {
      setGeneratingReport(false);
    }
  };

  // Extract structured X-ray fields defensively
  const xrayStructured = (xrayReport?.structured ?? {}) as Record<
    string,
    unknown
  >;
  const hasOwnWinning = Boolean(
    xrayStructured.winning_prompts ?? xrayStructured.brand_strengths
  );
  const hasCompWeaknesses = !hasOwnWinning && Boolean(xrayStructured.weaknesses);
  const winningGaps = asStringArray(
    xrayStructured.winning_prompts ??
      xrayStructured.brand_strengths ??
      xrayStructured.weaknesses
  );
  const hasOwnLosing = Boolean(
    xrayStructured.losing_prompts ??
      xrayStructured.prompt_gaps ??
      xrayStructured.competitor_advantages
  );
  const hasCompStrengths = !hasOwnLosing && Boolean(xrayStructured.strengths);
  const losingGaps = asStringArray(
    xrayStructured.losing_prompts ??
      xrayStructured.prompt_gaps ??
      xrayStructured.competitor_advantages ??
      xrayStructured.strengths
  );
  const citationStrongholds = asStringArray(
    xrayStructured.citation_strongholds ??
      xrayStructured.top_sources ??
      xrayStructured.sources
  );
  const contentPlaybook = asStringArray(
    xrayStructured.content_playbook ??
      xrayStructured.attack_playbook ??
      xrayStructured.tactics
  );
  const roadmapWeeks = parseRoadmap(
    xrayStructured.roadmap_30d ??
      xrayStructured.roadmap ??
      xrayStructured.overtake_roadmap
  );

  const funnelChartData = (funnel?.stages ?? []).map((s) => ({
    name: s.label,
    提及率: Number(s.mention_rate.toFixed(1)),
    Top1占率: Number(s.top1_rate.toFixed(1)),
    流失率: Number(s.leak_rate.toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="战略拆解、意图漏斗与高管白皮书"
          description={
            activeBrand
              ? `针对「${activeBrand.name}」执行竞品 X 光逆向进攻拆解、5 阶段商业决策漏斗体检与高管汇报白皮书生成`
              : "竞品 GEO 逆向拆解、购买意图漏斗分析与高管级诊断白皮书"
          }
          actions={
            activeTab === "reports" && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={reportTypeToGen}
                  onChange={(e) =>
                    setReportTypeToGen(
                      e.target.value as "executive" | "funnel"
                    )
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
                >
                  <option value="executive">高管季度/月度白皮书</option>
                  <option value="funnel">意图漏斗专项诊断</option>
                </select>
                <button
                  type="button"
                  onClick={handleGenerateExecutiveReport}
                  disabled={generatingReport || !activeBrandId}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {generatingReport ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {generatingReport ? "生成白皮书中..." : "生成最新高管白皮书"}
                </button>
              </div>
            )
          }
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 no-print">
        <button
          type="button"
          onClick={() => setActiveTab("xray")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "xray"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Radar className="h-4 w-4" />
          竞品 GEO 逆向 X 光拆解
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("funnel")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "funnel"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Filter className="h-4 w-4" />
          购买意图漏斗 & 黄金缺口词
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("reports")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "reports"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <FileText className="h-4 w-4" />
          高管级 GEO 诊断白皮书 ({reports.length})
        </button>
      </div>

      {/* TAB 1: COMPETITOR X-RAY */}
      {activeTab === "xray" && (
        <div className="space-y-6">
          <div className="xs-card p-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="flex-1 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  选择要逆向拆解的竞品（来自品牌档案或手动输入）
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {(activeBrand?.competitors ?? []).map((comp) => (
                    <button
                      key={comp.name}
                      type="button"
                      onClick={() => {
                        setSelectedCompetitor(comp.name);
                        setCustomCompetitor("");
                      }}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                        selectedCompetitor === comp.name && !customCompetitor
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-600"
                      )}
                    >
                      {comp.name}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={customCompetitor}
                    onChange={(e) => setCustomCompetitor(e.target.value)}
                    placeholder="或输入其他竞品名称..."
                    className="w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateXray}
                disabled={generatingXray || !activeBrandId}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {generatingXray ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Radar className="h-4 w-4" />
                )}
                {generatingXray ? "深度透视拆解中..." : "生成 X 光深度拆解"}
              </button>
            </div>

            {xrayHistory.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">已存档 X 光：</span>
                {xrayHistory.slice(0, 5).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setXrayReport(r)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs transition-colors",
                      xrayReport?.id === r.id
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700 font-medium"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    {r.target_name || r.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!xrayReport ? (
            <EmptyState
              icon={Radar}
              title="选择竞品并启动 GEO 逆向 X 光透视"
              description="系统将拆解目标竞品的提示词胜负缺口、高权重信源阵地、内容打法套路，并生成可落地的 4 周 30 天反超路线图。"
              action={
                <button
                  type="button"
                  onClick={handleGenerateXray}
                  disabled={generatingXray}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Sparkles className="h-4 w-4" />
                  生成 X 光深度拆解
                </button>
              }
            />
          ) : (
            <div className="space-y-5">
              {/* Header banner */}
              <div className="xs-card flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-50/70 via-white to-sky-50/60 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusPill className="border-indigo-200 bg-indigo-600 text-white">
                      竞品 X 光报告
                    </StatusPill>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(xrayReport.created_at)}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">
                    {xrayReport.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `xray-${xrayReport.target_name || "competitor"}.md`,
                      xrayReport.summary_markdown
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出拆解 Markdown
                </button>
              </div>

              {/* Structured X-Ray Cards */}
              {(winningGaps.length > 0 ||
                losingGaps.length > 0 ||
                citationStrongholds.length > 0 ||
                contentPlaybook.length > 0) && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="xs-card p-5">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      {hasCompWeaknesses
                        ? "竞品薄弱环节 / 我方反超切口"
                        : "我方优势阵地 / 胜出提示词"}
                    </h3>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
                      {winningGaps.map((g, i) => (
                        <li
                          key={i}
                          className="rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-2"
                        >
                          {g}
                        </li>
                      ))}
                      {winningGaps.length === 0 && (
                        <li className="text-slate-400">详见下方深度分析正文</li>
                      )}
                    </ul>
                  </div>

                  <div className="xs-card p-5">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-rose-700">
                      <AlertTriangle className="h-4 w-4" />
                      {hasCompStrengths
                        ? "竞品核心优势 / 领先维度"
                        : "失守缺口 / 竞品领先维度"}
                    </h3>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
                      {losingGaps.map((g, i) => (
                        <li
                          key={i}
                          className="rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2"
                        >
                          {g}
                        </li>
                      ))}
                      {losingGaps.length === 0 && (
                        <li className="text-slate-400">详见下方深度分析正文</li>
                      )}
                    </ul>
                  </div>

                  <div className="xs-card p-5">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-sky-700">
                      <Globe className="h-4 w-4" />
                      竞品核心信源据点
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {citationStrongholds.map((s, i) => (
                        <StatusPill
                          key={i}
                          className="border-sky-200 bg-sky-50 text-sky-700 px-3 py-1 text-xs"
                        >
                          {s}
                        </StatusPill>
                      ))}
                      {citationStrongholds.length === 0 && (
                        <span className="text-xs text-slate-400">
                          详见下方深度分析正文
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="xs-card p-5">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-indigo-700">
                      <BookOpen className="h-4 w-4" />
                      竞品内容打法与反制策略
                    </h3>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
                      {contentPlaybook.map((p, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                          <span>{p}</span>
                        </li>
                      ))}
                      {contentPlaybook.length === 0 && (
                        <li className="text-slate-400">详见下方深度分析正文</li>
                      )}
                    </ul>
                  </div>
                </div>
              )}

              {/* 4-week 30-day overtake roadmap */}
              {roadmapWeeks.length > 0 && (
                <div className="xs-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <CalendarDays className="h-4 w-4 text-indigo-600" />
                    4 周 30 天反超进攻路线图
                  </h3>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {roadmapWeeks.map((wk, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-indigo-700">
                            {wk.week}
                          </span>
                        </div>
                        <p className="mt-2 text-xs font-bold text-slate-900">
                          {wk.focus}
                        </p>
                        {wk.actions.length > 0 && (
                          <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-600">
                            {wk.actions.map((a, ai) => (
                              <li key={ai} className="flex gap-1.5">
                                <span className="text-indigo-500">•</span>
                                <span>{a}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Markdown analysis */}
              <div className="xs-card p-6">
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  完整逆向透视研判报告
                </h3>
                <CleanMarkdownViewer markdown={xrayReport.summary_markdown} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTENT FUNNEL */}
      {activeTab === "funnel" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              按商业采购决策阶段（认知 → 考虑 → 对比 → 决策 → 口碑复购）量化 AI
              声量流失环节
            </p>
            <div className="flex items-center gap-1.5">
              {[7, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setFunnelDays(d)}
                  className={cn(
                    "rounded-lg border px-3 py-1 text-xs font-medium transition-colors",
                    funnelDays === d
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  近 {d} 天
                </button>
              ))}
            </div>
          </div>

          {loadingFunnel || !funnel ? (
            <div className="xs-card flex items-center justify-center py-20 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              正在计算商业购买意图漏斗...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                  label="漏斗综合健康分"
                  value={Math.round(funnel.overall_health_score)}
                  suffix="/ 100"
                  icon={ShieldCheck}
                  accent="indigo"
                  hint="综合覆盖与转化势能"
                />
                <KpiCard
                  label="最大流失环节"
                  value={funnel.top_leak_stage?.label ?? "无"}
                  icon={TrendingDown}
                  accent="violet"
                  hint={
                    funnel.top_leak_stage
                      ? `流失率 ${funnel.top_leak_stage.leak_rate.toFixed(1)}%`
                      : "全链路健康"
                  }
                />
                <KpiCard
                  label="监测意图阶段"
                  value={funnel.stages.length}
                  suffix="阶段"
                  icon={Filter}
                  accent="sky"
                  hint="覆盖全购买旅程"
                />
                <KpiCard
                  label="黄金缺口词数量"
                  value={missedPrompts.length}
                  suffix="词"
                  icon={Target}
                  accent="emerald"
                  hint="未提及品牌的高意图词"
                />
              </div>

              {/* Funnel BarChart */}
              <div className="xs-card p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      各阶段 AI 提及率、Top-1 占率与流失率对比
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {funnel.summary}
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={funnelChartData}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 12, fill: "#475569" }}
                        axisLine={{ stroke: "#CBD5E1" }}
                      />
                      <YAxis
                        unit="%"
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
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="提及率"
                        fill="#4F46E5"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="Top1占率"
                        fill="#10B981"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="流失率"
                        fill="#0EA5E9"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Stage health cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                {funnel.stages.map((s) => (
                  <div
                    key={s.stage}
                    className="xs-card flex flex-col justify-between p-4 space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">
                          {s.label}
                        </h4>
                        <StatusPill
                          className={
                            s.health === "strong"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : s.health === "watch"
                              ? "border-amber-200 bg-amber-50 text-amber-700"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                          }
                        >
                          {s.health === "strong"
                            ? "健康"
                            : s.health === "watch"
                            ? "关注"
                            : "告急"}
                        </StatusPill>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">提及率</span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {s.mention_rate.toFixed(1)}%
                          </span>
                        </div>
                        <ProgressBar
                          value={s.mention_rate}
                          max={100}
                          color={
                            s.health === "strong"
                              ? "bg-emerald-500"
                              : s.health === "watch"
                              ? "bg-amber-500"
                              : "bg-rose-500"
                          }
                          height="h-1.5"
                        />
                        <div className="flex justify-between pt-1">
                          <span className="text-slate-500">Top-1 率</span>
                          <span className="font-medium tabular-nums">
                            {s.top1_rate.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">样本量</span>
                          <span className="font-medium tabular-nums">
                            {s.prompt_count} 词 / {s.result_count} 答
                          </span>
                        </div>
                      </div>
                    </div>
                    <p className="border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-600">
                      {s.recommendation}
                    </p>
                  </div>
                ))}
              </div>

              {/* Golden missed commercial prompts table */}
              <div className="xs-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      黄金缺口商业提示词（未提及本品牌的高价值流量）
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      点击右侧按钮即可一键携带提示词直达 GEO 内容工厂补位创作
                    </p>
                  </div>
                </div>

                {missedPrompts.length === 0 ? (
                  <div className="px-5 py-10 text-center text-xs text-slate-500">
                    太棒了！近期探测结果暂未发现完全遗漏品牌的高频商业提示词。
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3 font-semibold">商业提示词</th>
                          <th className="px-4 py-3 font-semibold">意图阶段</th>
                          <th className="px-4 py-3 font-semibold">缺失引擎数</th>
                          <th className="px-4 py-3 font-semibold text-right">
                            补位动作
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {missedPrompts.map((mp) => (
                          <tr key={mp.query_text} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 font-medium text-slate-900">
                              {mp.query_text}
                            </td>
                            <td className="px-4 py-3">
                              {mp.intent_type &&
                              INTENT_LABELS[
                                mp.intent_type as keyof typeof INTENT_LABELS
                              ] ? (
                                <StatusPill
                                  className={
                                    INTENT_BADGE_STYLES[
                                      mp.intent_type as keyof typeof INTENT_BADGE_STYLES
                                    ]
                                  }
                                >
                                  {
                                    INTENT_LABELS[
                                      mp.intent_type as keyof typeof INTENT_LABELS
                                    ]
                                  }
                                </StatusPill>
                              ) : (
                                <StatusPill className="border-slate-200 bg-slate-50 text-slate-600">
                                  商业选型
                                </StatusPill>
                              )}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-rose-700 font-semibold">
                              漏失 {mp.missed_count} 次（{mp.engines.length} 引擎）
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Link
                                href={`/dashboard/content?prompt=${encodeURIComponent(mp.query_text)}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
                              >
                                去内容工厂补位
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: EXECUTIVE WHITEPAPER */}
      {activeTab === "reports" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-4">
          {/* Saved reports sidebar */}
          <div className="xs-card p-4 space-y-3 no-print xl:col-span-1">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              历史归档报告 ({reports.length})
            </h3>
            {loadingReports ? (
              <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                加载中...
              </div>
            ) : reports.length === 0 ? (
              <p className="py-6 text-xs text-slate-400">
                尚未生成白皮书，点击右上角按钮即可一键生成。
              </p>
            ) : (
              <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
                {reports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setActiveReport(rep)}
                    className={cn(
                      "w-full rounded-xl border p-3 text-left transition-all",
                      activeReport?.id === rep.id
                        ? "border-indigo-300 bg-indigo-50/70"
                        : "border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill
                        className={
                          rep.report_type === "executive"
                            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                            : rep.report_type === "competitor_xray"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                        }
                      >
                        {rep.report_type === "executive"
                          ? "高管白皮书"
                          : rep.report_type === "competitor_xray"
                          ? "竞品 X 光"
                          : "漏斗诊断"}
                      </StatusPill>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-slate-900">
                      {rep.title}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatDateTime(rep.created_at)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Report viewer */}
          <div className="xl:col-span-3">
            {!activeReport ? (
              <EmptyState
                icon={FileText}
                title="生成首份高管级 GEO 诊断白皮书"
                description="自动汇总品牌 AI 可见度、7 大引擎表现、竞品 SoV 差距、幻觉风险与下月增长执行路径，支持下载 Markdown 或直接打印导出 PDF。"
                action={
                  <button
                    type="button"
                    onClick={handleGenerateExecutiveReport}
                    disabled={generatingReport}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <Sparkles className="h-4 w-4" />
                    生成最新高管白皮书
                  </button>
                }
              />
            ) : (
              <div className="xs-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4 no-print">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusPill className="border-indigo-200 bg-indigo-50 text-indigo-700">
                        {activeReport.report_type === "executive"
                          ? "高管级战略白皮书"
                          : activeReport.report_type === "competitor_xray"
                          ? "竞品逆向 X 光"
                          : "漏斗诊断报告"}
                      </StatusPill>
                      <span className="text-xs text-slate-400">
                        {formatDateTime(activeReport.created_at)}
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-bold text-slate-900">
                      {activeReport.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `${activeReport.title.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]/g, "_")}.md`,
                          activeReport.summary_markdown
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      下载 .md
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      打印 / 导出 PDF
                    </button>
                  </div>
                </div>

                <div className="p-6 md:p-8">
                  <div className="hidden print:block mb-6 border-b border-slate-200 pb-4">
                    <p className="text-xs font-semibold text-indigo-600">
                      星枢 GEO 旗舰版 2.0 · 高管战略诊断报告
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                      {activeReport.title}
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">
                      生成时间：{formatDateTime(activeReport.created_at)}
                    </p>
                  </div>
                  <CleanMarkdownViewer
                    markdown={activeReport.summary_markdown}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
