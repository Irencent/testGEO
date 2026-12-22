"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Eye,
  Trophy,
  SmilePlus,
  Radar,
  FilePenLine,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  ArrowRight,
  ShieldAlert,
  Info,
  Swords,
  BookOpenCheck,
  Compass,
  Workflow,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  Legend,
} from "recharts";
import type { DashboardOverview } from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch } from "@/components/dashboard/api";
import {
  KpiCard,
  EngineBadge,
  PageHeader,
  SkeletonDashboard,
  StatusPill,
} from "@/components/dashboard/ui";
import {
  SENTIMENT_LABELS,
  SENTIMENT_STYLES,
} from "@/components/dashboard/constants";
import { formatDateTime, formatPercent, formatShortDate, cn } from "@/lib/utils";

const ALERT_BADGE_MAP = {
  high: { label: "P0 高危预警", style: "bg-rose-50 text-rose-700 border-rose-200" },
  medium: { label: "P1 中度偏差", style: "bg-amber-50 text-amber-700 border-amber-200" },
  low: { label: "P2 轻度提示", style: "bg-sky-50 text-sky-700 border-sky-200" },
};

export default function DashboardOverviewPage() {
  const { activeBrand, activeBrandId, showToast } = useDashboard();
  const [days, setDays] = React.useState(7);
  const [data, setData] = React.useState<DashboardOverview | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const fetchOverview = React.useCallback(async () => {
    if (!activeBrandId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<DashboardOverview>(
        `/api/dashboard/overview?brandId=${encodeURIComponent(activeBrandId)}&days=${days}`
      );
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "加载驾驶舱数据失败";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [activeBrandId, days, showToast]);

  React.useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="总览驾驶舱"
          description="实时汇总品牌在 7 大生成式 AI 引擎的可见度、排位与竞品声量表现"
        />
        <SkeletonDashboard />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-5">
        <PageHeader title="总览驾驶舱" />
        <div className="xs-card p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-rose-500" />
          <p className="text-sm font-medium text-slate-900">{error}</p>
          <button
            type="button"
            onClick={fetchOverview}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <RefreshCw className="h-4 w-4" />
            重新加载
          </button>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis ?? {
    visibility_score: 0,
    visibility_delta: 0,
    mention_rate: 0,
    mention_rate_delta: 0,
    top1_rate: 0,
    top1_rate_delta: 0,
    sentiment_positive_rate: 0,
    sentiment_delta: 0,
    total_citations: 0,
    total_contents: 0,
  };

  const trendData = (data?.trend ?? []).map((t) => ({
    ...t,
    shortDate: formatShortDate(t.date),
  }));

  const sovData = [...(data?.competitor_sov ?? [])].sort(
    (a, b) => b.sov_share - a.sov_share
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`总览驾驶舱 · ${activeBrand?.name ?? ""}`}
        description={
          data?.latest_run
            ? `最近探测：${formatDateTime(data.latest_run.completed_at || data.latest_run.created_at)} · 已追踪 ${kpis.total_citations} 条外部信源引用`
            : "尚未执行 AI 探测，点击右侧按钮发起首轮全引擎可见度扫描"
        }
        actions={
          <>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    days === d
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-500 hover:text-slate-900"
                  )}
                >
                  近{d}天
                </button>
              ))}
            </div>
            <Link
              href="/dashboard/content"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <FilePenLine className="h-3.5 w-3.5 text-sky-600" />
              生成GEO优化内容
            </Link>
            <Link
              href="/dashboard/monitor"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Radar className="h-3.5 w-3.5" />
              发起新一轮AI探测
            </Link>
          </>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="AI能见度指数 (AVI)"
          value={kpis.visibility_score.toFixed(1)}
          suffix="/ 100"
          delta={kpis.visibility_delta}
          deltaSuffix="分"
          icon={Activity}
          accent="indigo"
          hint="综合权重总分"
        />
        <KpiCard
          label="品牌提及率 (BMR)"
          value={kpis.mention_rate.toFixed(1)}
          suffix="%"
          delta={kpis.mention_rate_delta}
          icon={Eye}
          accent="sky"
          hint="跨引擎平均覆盖"
        />
        <KpiCard
          label="首推率 (Top-1)"
          value={kpis.top1_rate.toFixed(1)}
          suffix="%"
          delta={kpis.top1_rate_delta}
          icon={Trophy}
          accent="violet"
          hint="首位推荐占比"
        />
        <KpiCard
          label="正面情感率"
          value={kpis.sentiment_positive_rate.toFixed(1)}
          suffix="%"
          delta={kpis.sentiment_delta}
          icon={SmilePlus}
          accent="emerald"
          hint="口碑健康度指标"
        />
      </div>

      {/* 2.0 AI Intelligence Quick Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            href: "/dashboard/arena",
            title: "多模型 PK 竞技场",
            desc: "多引擎并发裁决 + 幻觉纠偏包",
            icon: Swords,
            badge: "2.0",
            accent: "bg-indigo-50 text-indigo-600 border-indigo-100",
          },
          {
            href: "/dashboard/knowledge",
            title: "企业事实知识库",
            desc: "RAG 原子事实 + 实体关系图谱",
            icon: BookOpenCheck,
            badge: "2.0",
            accent: "bg-sky-50 text-sky-600 border-sky-100",
          },
          {
            href: "/dashboard/strategy",
            title: "战略拆解与报告",
            desc: "竞品 X 光拆解 + 高管白皮书",
            icon: Compass,
            badge: "2.0",
            accent: "bg-emerald-50 text-emerald-600 border-emerald-100",
          },
          {
            href: "/dashboard/automation",
            title: "自动化与开放 API",
            desc: "巡检 Webhook + 调用审计台",
            icon: Workflow,
            badge: "2.0",
            accent: "bg-violet-50 text-violet-600 border-violet-100",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="xs-card xs-card-hover group flex items-center gap-3.5 p-4"
            >
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                  card.accent
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                    {card.title}
                  </span>
                  <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 border border-indigo-100">
                    {card.badge}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {card.desc}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:translate-x-0.5 group-hover:text-indigo-600 transition-all" />
            </Link>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Trend Area Chart */}
        <div className="xs-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                AI 能见度与品牌提及率趋势
              </h2>
              <p className="text-xs text-slate-500">
                按日追踪综合能见度指数 (AVI) 与提及率变化
              </p>
            </div>
            <Link
              href="/dashboard/monitor"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              查看探测详情
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {trendData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
              暂无趋势数据，发起首轮探测后自动绘制
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="aviGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="bmrGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="shortDate"
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    axisLine={{ stroke: "#E2E8F0" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      border: "1px solid #E2E8F0",
                      borderRadius: "12px",
                      fontSize: "12px",
                      boxShadow: "0 8px 24px -8px rgba(15,23,42,0.12)",
                    }}
                    formatter={(val: unknown, name: unknown) => [
                      `${Number(val ?? 0).toFixed(1)}${name === "AI能见度指数" ? " 分" : "%"}`,
                      String(name ?? ""),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Area
                    type="monotone"
                    dataKey="visibility_score"
                    name="AI能见度指数"
                    stroke="#4F46E5"
                    strokeWidth={2.5}
                    fill="url(#aviGrad)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="mention_rate"
                    name="品牌提及率"
                    stroke="#0EA5E9"
                    strokeWidth={2}
                    fill="url(#bmrGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Competitor SoV BarChart */}
        <div className="xs-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                竞品声量份额 (SoV)
              </h2>
              <p className="text-xs text-slate-500">
                品牌池内 AI 提及声量占比对比
              </p>
            </div>
            <Link
              href="/dashboard/citations"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              详情
            </Link>
          </div>
          {sovData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
              暂无竞品对比数据
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sovData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, "auto"]}
                    tick={{ fill: "#64748B", fontSize: 11 }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={78}
                    tick={{ fill: "#334155", fontSize: 12 }}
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
                    formatter={(v: unknown) => [`${Number(v ?? 0).toFixed(1)}%`, "声量份额"]}
                  />
                  <Bar
                    dataKey="sov_share"
                    radius={[0, 6, 6, 0]}
                    barSize={20}
                    isAnimationActive={false}
                  >
                    {sovData.map((entry, idx) => (
                      <Cell
                        key={`${entry.name}-${idx}`}
                        fill={entry.is_self ? "#4F46E5" : "#94A3B8"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 flex items-center gap-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
              本品
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
              竞品
            </span>
          </div>
        </div>
      </div>

      {/* Multi-Engine Visibility Matrix */}
      <div className="xs-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              多引擎 AI 可见度矩阵
            </h2>
            <p className="text-xs text-slate-500">
              覆盖 DeepSeek、豆包、腾讯元宝、Kimi、通义千问、ChatGPT、Perplexity
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            {data?.engine_breakdown?.length ?? 0} 个引擎
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">AI 搜索引擎</th>
                <th className="px-4 py-3 font-medium">能见度分</th>
                <th className="px-4 py-3 font-medium">品牌提及率</th>
                <th className="px-4 py-3 font-medium">首推率 (Top-1)</th>
                <th className="px-4 py-3 font-medium">平均排位</th>
                <th className="px-4 py-3 font-medium">正面情感占比</th>
                <th className="px-5 py-3 font-medium text-right">样本数</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.engine_breakdown ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-slate-400"
                  >
                    暂无引擎探测数据
                  </td>
                </tr>
              ) : (
                (data?.engine_breakdown ?? []).map((row) => (
                  <tr key={row.engine} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <EngineBadge engine={row.engine} />
                    </td>
                    <td className="px-4 py-3 font-semibold text-indigo-700 tabular-nums">
                      {row.visibility_score.toFixed(1)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <div className="flex items-center gap-2">
                        <div className="w-16 overflow-hidden rounded-full bg-slate-100 h-1.5">
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{ width: `${Math.min(100, row.mention_rate)}%` }}
                          />
                        </div>
                        <span className="text-slate-700">
                          {formatPercent(row.mention_rate)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 tabular-nums">
                      {formatPercent(row.top1_rate)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 tabular-nums">
                      {row.avg_rank !== null ? `#${row.avg_rank.toFixed(1)}` : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <div className="flex items-center gap-2">
                        <div className="w-16 overflow-hidden rounded-full bg-slate-100 h-1.5">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{
                              width: `${Math.min(100, row.sentiment_positive_rate)}%`,
                            }}
                          />
                        </div>
                        <span className="text-emerald-700 font-medium">
                          {formatPercent(row.sentiment_positive_rate)}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right text-slate-500 tabular-nums">
                      {row.total_results}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Split: Alerts & Recent AI Snapshots */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Alert Feed */}
        <div className="xs-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4.5 w-4.5 text-rose-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                幻觉与负面风险预警
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">
              P0 / P1 / P2 分级
            </span>
          </div>
          {(data?.alerts ?? []).length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl bg-emerald-50/50 border border-emerald-100 py-10 px-4 text-center">
              <Info className="h-5 w-5 text-emerald-600 mb-2" />
              <p className="text-xs font-medium text-emerald-800">
                当前未检测到严重幻觉或负面风险
              </p>
              <p className="mt-1 text-[11px] text-emerald-600">
                持续监测中，一旦发现偏差将自动在此推送
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.alerts ?? []).map((alert) => {
                const meta = ALERT_BADGE_MAP[alert.severity] ?? ALERT_BADGE_MAP.low;
                return (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill className={meta.style}>{meta.label}</StatusPill>
                      {alert.engine && <EngineBadge engine={alert.engine} />}
                    </div>
                    <p className="mt-2 text-xs font-semibold text-slate-900">
                      {alert.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {alert.description}
                    </p>
                    <p className="mt-2 text-[10px] text-slate-400">
                      {formatDateTime(alert.created_at)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent AI Answer Snapshots */}
        <div className="xs-card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              最新 AI 回答快照
            </h2>
            <Link
              href="/dashboard/monitor"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              全部溯源记录
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {(data?.recent_results ?? []).length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
              暂无回答快照
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.recent_results ?? []).slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-100 bg-white p-3.5 hover:border-indigo-100 hover:bg-indigo-50/20 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <EngineBadge engine={item.engine} />
                      <StatusPill className={SENTIMENT_STYLES[item.sentiment]}>
                        {SENTIMENT_LABELS[item.sentiment]}
                      </StatusPill>
                      {item.brand_mentioned ? (
                        <StatusPill className="bg-indigo-50 text-indigo-700 border-indigo-200">
                          {item.mention_rank ? `排名 #${item.mention_rank}` : "已提及"}
                        </StatusPill>
                      ) : (
                        <StatusPill className="bg-slate-100 text-slate-500 border-slate-200">
                          未提及
                        </StatusPill>
                      )}
                      <StatusPill
                        className={
                          item.mode === "live_api"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-50 text-slate-500 border-slate-200"
                        }
                      >
                        {item.mode === "live_api" ? "实时API" : "本地仿真"}
                      </StatusPill>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                  {item.query_text && (
                    <p className="mt-2 text-xs font-semibold text-slate-900">
                      提问：{item.query_text}
                    </p>
                  )}
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {item.response_text}
                  </p>
                  {item.cited_urls.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {item.cited_urls.slice(0, 3).map((cite, idx) => (
                        <a
                          key={idx}
                          href={cite.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          {cite.platform_name || cite.domain}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
