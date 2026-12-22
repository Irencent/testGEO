"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart3,
  Globe2,
  ExternalLink,
  Sparkles,
  AlertCircle,
  Loader2,
  ArrowRight,
  Target,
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
import type { AuthorityTier, Citation, IntentType } from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch } from "@/components/dashboard/api";
import { PageHeader, StatusPill } from "@/components/dashboard/ui";
import {
  INTENT_LABELS,
  TIER_DESC,
  TIER_STYLES,
} from "@/components/dashboard/constants";
import { formatPercent, formatDateTime, cn } from "@/lib/utils";

interface CompareResponse {
  brand: { id: string; name: string };
  summary: Array<{
    name: string;
    is_self: boolean;
    mention_count: number;
    mention_rate: number;
    top1_rate: number;
    sov_share: number;
    avg_rank: number | null;
    sentiment_positive_rate: number;
  }>;
  by_engine: Array<{
    engine: string;
    label: string;
    scores: Record<string, number>;
  }>;
  by_intent: Array<{
    intent_type: IntentType;
    label: string;
    scores: Record<string, number>;
  }>;
  gaps: Array<{
    prompt_id: string;
    query_text: string;
    engine: string;
    our_rank: number | null;
    leader_competitor: string;
  }>;
}

interface CitationsResponse {
  citations: Citation[];
  summary: {
    total_sources: number;
    total_cites: number;
    brand_cites: number;
    competitor_cites: number;
    tier_distribution: Record<AuthorityTier, number>;
  };
}

const CHART_COLORS = ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#94A3B8"];

export default function CitationsPage() {
  const { activeBrandId, showToast } = useDashboard();
  const [tab, setTab] = React.useState<"sov" | "citations">("sov");

  // Tab 1 state
  const [compare, setCompare] = React.useState<CompareResponse | null>(null);
  const [loadingCompare, setLoadingCompare] = React.useState(true);

  // Tab 2 state
  const [citationsData, setCitationsData] =
    React.useState<CitationsResponse | null>(null);
  const [tierFilter, setTierFilter] = React.useState<"all" | AuthorityTier>(
    "all"
  );
  const [onlyGaps, setOnlyGaps] = React.useState(false);
  const [loadingCitations, setLoadingCitations] = React.useState(true);

  const fetchCompare = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingCompare(true);
    try {
      const res = await apiFetch<CompareResponse>(
        `/api/competitors/compare?brandId=${encodeURIComponent(activeBrandId)}&days=30`
      );
      setCompare(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载竞品对比失败", "error");
    } finally {
      setLoadingCompare(false);
    }
  }, [activeBrandId, showToast]);

  const fetchCitations = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingCitations(true);
    try {
      const qs = new URLSearchParams({
        brandId: activeBrandId,
        sort: "cite_count",
      });
      if (tierFilter !== "all") qs.set("tier", tierFilter);
      const res = await apiFetch<CitationsResponse>(
        `/api/citations?${qs.toString()}`
      );
      setCitationsData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载信源数据失败", "error");
    } finally {
      setLoadingCitations(false);
    }
  }, [activeBrandId, tierFilter, showToast]);

  React.useEffect(() => {
    fetchCompare();
  }, [fetchCompare]);

  React.useEffect(() => {
    fetchCitations();
  }, [fetchCitations]);

  const entityNames = React.useMemo(
    () => (compare?.summary ?? []).map((s) => s.name),
    [compare]
  );

  const engineChartData = React.useMemo(
    () =>
      (compare?.by_engine ?? []).map((row) => ({
        name: row.label,
        ...row.scores,
      })),
    [compare]
  );

  const filteredCitations = React.useMemo(() => {
    const list = citationsData?.citations ?? [];
    if (!onlyGaps) return list;
    return list.filter(
      (c) => c.competitor_cited_count > 0 && c.brand_cited_count === 0
    );
  }, [citationsData, onlyGaps]);

  const gapCount = React.useMemo(
    () =>
      (citationsData?.citations ?? []).filter(
        (c) => c.competitor_cited_count > 0 && c.brand_cited_count === 0
      ).length,
    [citationsData]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="竞品与信源情报"
        description="横向对比核心竞品声量份额（SoV），追踪高权重信源并一键补齐引用缺口"
        actions={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("sov")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors",
                tab === "sov"
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              竞品声量对比 (SoV)
            </button>
            <button
              type="button"
              onClick={() => setTab("citations")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors",
                tab === "citations"
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Globe2 className="h-3.5 w-3.5" />
              高权威信源与缺口
              {gapCount > 0 && (
                <span
                  className={cn(
                    "ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    tab === "citations"
                      ? "bg-white/20 text-white"
                      : "bg-rose-100 text-rose-700"
                  )}
                >
                  {gapCount}
                </span>
              )}
            </button>
          </div>
        }
      />

      {tab === "sov" ? (
        loadingCompare ? (
          <div className="xs-card flex h-64 items-center justify-center text-slate-400">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
            正在汇总竞品声量矩阵...
          </div>
        ) : !compare || compare.summary.length === 0 ? (
          <div className="xs-card p-12 text-center text-sm text-slate-400">
            暂无竞品对比数据，请先在「AI搜索监测」中配置竞品并执行探测。
          </div>
        ) : (
          <div className="space-y-5">
            {/* Summary Table */}
            <div className="xs-card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  品牌 vs 竞品核心指标总览
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">品牌名称</th>
                      <th className="px-4 py-3 font-medium">声量份额 (SoV)</th>
                      <th className="px-4 py-3 font-medium">提及率</th>
                      <th className="px-4 py-3 font-medium">首推率 (Top-1)</th>
                      <th className="px-4 py-3 font-medium">平均排位</th>
                      <th className="px-4 py-3 font-medium">正面情感率</th>
                      <th className="px-5 py-3 font-medium text-right">总提及数</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {compare.summary.map((row) => (
                      <tr
                        key={row.name}
                        className={cn(
                          row.is_self
                            ? "bg-indigo-50/40"
                            : "hover:bg-slate-50/60"
                        )}
                      >
                        <td className="px-5 py-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{row.name}</span>
                            {row.is_self && (
                              <StatusPill className="bg-indigo-600 text-white border-indigo-600">
                                本品
                              </StatusPill>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={cn(
                                  "h-full rounded-full",
                                  row.is_self ? "bg-indigo-600" : "bg-slate-400"
                                )}
                                style={{
                                  width: `${Math.min(100, row.sov_share)}%`,
                                }}
                              />
                            </div>
                            <span className="font-semibold text-slate-800">
                              {formatPercent(row.sov_share)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums">
                          {formatPercent(row.mention_rate)}
                        </td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums">
                          {formatPercent(row.top1_rate)}
                        </td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums">
                          {row.avg_rank !== null
                            ? `#${row.avg_rank.toFixed(1)}`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-emerald-700 font-medium tabular-nums">
                          {formatPercent(row.sentiment_positive_rate)}
                        </td>
                        <td className="px-5 py-3 text-right text-slate-600 tabular-nums">
                          {row.mention_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Chart by Engine */}
            <div className="xs-card p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                分引擎能见度对比
              </h2>
              <p className="mb-4 text-xs text-slate-500">
                对比本品与核心竞品在各大 AI 引擎下的推荐表现
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={engineChartData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#475569", fontSize: 12 }}
                      axisLine={{ stroke: "#E2E8F0" }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: "#64748B", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #E2E8F0",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    {entityNames.slice(0, 5).map((name, idx) => (
                      <Bar
                        key={name}
                        dataKey={name}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                        isAnimationActive={false}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Intent Breakdown + Gaps */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="xs-card overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    按用户意图分类对比
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 text-slate-500">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">意图类型</th>
                        {entityNames.slice(0, 4).map((n) => (
                          <th key={n} className="px-3 py-2.5 font-medium">
                            {n}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(compare.by_intent ?? []).map((row) => (
                        <tr key={row.intent_type} className="hover:bg-slate-50/60">
                          <td className="px-5 py-2.5 font-medium text-slate-800">
                            {row.label || INTENT_LABELS[row.intent_type]}
                          </td>
                          {entityNames.slice(0, 4).map((n, i) => (
                            <td
                              key={n}
                              className={cn(
                                "px-3 py-2.5 tabular-nums",
                                i === 0
                                  ? "font-semibold text-indigo-700"
                                  : "text-slate-600"
                              )}
                            >
                              {row.scores[n] !== undefined
                                ? `${row.scores[n].toFixed(1)}%`
                                : "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="xs-card p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Target className="h-4 w-4 text-rose-500" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    落后竞品的提问词缺口（{compare.gaps.length}）
                  </h2>
                </div>
                {compare.gaps.length === 0 ? (
                  <p className="rounded-xl bg-emerald-50 p-6 text-center text-xs text-emerald-700">
                    当前暂无明显落后于竞品的核心提问词！
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {compare.gaps.slice(0, 10).map((gap, idx) => (
                      <div
                        key={`${gap.prompt_id}-${idx}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {gap.query_text}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            引擎：{gap.engine} · 领先竞品：
                            <span className="font-medium text-amber-700">
                              {gap.leader_competitor}
                            </span>
                          </p>
                        </div>
                        <Link
                          href={`/dashboard/content?prompt=${encodeURIComponent(gap.query_text)}`}
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          去优化
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      ) : (
        /* Tab 2: Citations */
        <div className="space-y-5">
          {/* Summary Stats */}
          {citationsData && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="xs-card p-4">
                <p className="text-xs text-slate-500">监测信源域名数</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                  {citationsData.summary.total_sources}
                </p>
              </div>
              <div className="xs-card p-4">
                <p className="text-xs text-slate-500">总引用频次</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                  {citationsData.summary.total_cites}
                </p>
              </div>
              <div className="xs-card p-4">
                <p className="text-xs text-slate-500">本品被引用次数</p>
                <p className="mt-1 text-2xl font-bold text-indigo-600 tabular-nums">
                  {citationsData.summary.brand_cites}
                </p>
              </div>
              <div className="xs-card p-4 border-rose-200 bg-rose-50/40">
                <p className="text-xs text-rose-700 font-medium">
                  信源缺口机会（仅竞品）
                </p>
                <p className="mt-1 text-2xl font-bold text-rose-600 tabular-nums">
                  {gapCount}
                </p>
              </div>
            </div>
          )}

          {/* Filter Bar */}
          <div className="xs-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-500">
                权威度分级：
              </span>
              {(["all", "S", "A", "B", "C"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    tierFilter === tier
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {tier === "all" ? "全部" : `${tier}级 · ${TIER_DESC[tier]}`}
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-1.5 text-xs font-medium text-rose-700">
              <input
                type="checkbox"
                checked={onlyGaps}
                onChange={(e) => setOnlyGaps(e.target.checked)}
                className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
              />
              仅看「信源缺口机会」
            </label>
          </div>

          {/* Citations Table */}
          <div className="xs-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">权重</th>
                    <th className="px-4 py-3 font-medium">平台 / 域名</th>
                    <th className="px-4 py-3 font-medium">总引用</th>
                    <th className="px-4 py-3 font-medium">本品引用</th>
                    <th className="px-4 py-3 font-medium">竞品引用</th>
                    <th className="px-4 py-3 font-medium">状态标识</th>
                    <th className="px-4 py-3 font-medium">最近出现</th>
                    <th className="px-5 py-3 font-medium text-right">行动建议</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingCitations ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        正在加载信源追踪表...
                      </td>
                    </tr>
                  ) : filteredCitations.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        当前筛选条件下暂无信源记录
                      </td>
                    </tr>
                  ) : (
                    filteredCitations.map((c) => {
                      const isGap =
                        c.competitor_cited_count > 0 &&
                        c.brand_cited_count === 0;
                      const channelParam = encodeURIComponent(
                        c.platform_name || c.domain
                      );
                      const promptParam = encodeURIComponent(
                        `围绕「${c.platform_name || c.domain}」渠道偏好撰写权威引用内容`
                      );
                      return (
                        <tr
                          key={c.id}
                          className={cn(
                            isGap ? "bg-rose-50/35" : "hover:bg-slate-50/60"
                          )}
                        >
                          <td className="px-5 py-3">
                            <StatusPill className={TIER_STYLES[c.authority_tier]}>
                              {c.authority_tier}级
                            </StatusPill>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {c.platform_name || c.domain}
                            </div>
                            <a
                              href={c.sample_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-indigo-600"
                            >
                              {c.domain}
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800 tabular-nums">
                            {c.cite_count}
                          </td>
                          <td className="px-4 py-3 font-semibold text-indigo-600 tabular-nums">
                            {c.brand_cited_count}
                          </td>
                          <td className="px-4 py-3 text-amber-700 tabular-nums">
                            {c.competitor_cited_count}
                          </td>
                          <td className="px-4 py-3">
                            {isGap ? (
                              <StatusPill className="bg-rose-50 text-rose-700 border-rose-200 gap-1">
                                <AlertCircle className="h-3 w-3" />
                                信源缺口机会
                              </StatusPill>
                            ) : c.brand_cited_count > c.competitor_cited_count ? (
                              <StatusPill className="bg-emerald-50 text-emerald-700 border-emerald-200">
                                本品占优
                              </StatusPill>
                            ) : (
                              <StatusPill className="bg-slate-100 text-slate-600 border-slate-200">
                                双方均覆盖
                              </StatusPill>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                            {formatDateTime(c.last_seen_at)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <Link
                              href={`/dashboard/content?channel=${channelParam}&prompt=${promptParam}`}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap",
                                isGap
                                  ? "bg-indigo-600 text-white hover:bg-indigo-700"
                                  : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                              )}
                            >
                              <Sparkles className="h-3 w-3" />
                              去生成对应渠道内容
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
