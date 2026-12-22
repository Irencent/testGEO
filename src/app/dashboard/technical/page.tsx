"use client";

import React from "react";
import {
  ShieldCheck,
  FileCode2,
  Braces,
  Bot,
  Loader2,
  Copy,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  Grid2x2Check,
  FileSearch,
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
import type {
  AxpPageOutput,
  BatchAuditResult,
  CrawlerLogAnalysis,
  SiteAudit,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import {
  apiFetch,
  copyToClipboard,
  downloadTextFile,
} from "@/components/dashboard/api";
import { PageHeader, ProgressBar, StatusPill } from "@/components/dashboard/ui";
import { formatDateTime, cn } from "@/lib/utils";

type TechTab = "audit" | "batch" | "llms" | "schema" | "robots" | "axp";
type SchemaType = "Organization" | "Product" | "FAQPage" | "Article";

const SEARCH_BOTS = [
  { key: "OAI-SearchBot", label: "OAI-SearchBot", vendor: "OpenAI 搜索引用" },
  { key: "PerplexityBot", label: "PerplexityBot", vendor: "Perplexity 实时检索" },
  { key: "DeepSeekBot", label: "DeepSeekBot", vendor: "DeepSeek 检索索引" },
  { key: "ChatGPT-User", label: "ChatGPT-User", vendor: "ChatGPT 用户即时抓取" },
  { key: "Baiduspider", label: "Baiduspider", vendor: "百度 / 文心一言底座" },
];

const TRAINING_BOTS = [
  { key: "GPTBot", label: "GPTBot", vendor: "OpenAI 预训练语料" },
  { key: "ClaudeBot", label: "ClaudeBot", vendor: "Anthropic 模型训练" },
  { key: "Bytespider", label: "Bytespider", vendor: "字节跳动 / 豆包训练" },
  { key: "Google-Extended", label: "Google-Extended", vendor: "Gemini 训练控制" },
  { key: "CCBot", label: "CCBot", vendor: "Common Crawl 语料" },
];

const AUDIT_CATEGORY_LABELS: Record<string, string> = {
  crawlability: "AI 可抓取性",
  structured_data: "结构化数据",
  content_authority: "内容权威度",
  technical_geo: "技术 GEO 基建",
  entity_clarity: "实体清晰度",
};

const SAMPLE_CRAWLER_LOG = `103.21.244.1 - - [22/Dec/2026:09:12:01 +0800] "GET /llms.txt HTTP/1.1" 200 1842 "-" "GPTBot/1.2"
103.21.244.2 - - [22/Dec/2026:09:18:14 +0800] "GET /solutions/rag HTTP/1.1" 200 9421 "-" "PerplexityBot/1.0"
110.242.68.3 - - [22/Dec/2026:10:05:33 +0800] "GET /pricing HTTP/1.1" 200 6120 "-" "Bytespider/1.0"
172.64.11.4 - - [22/Dec/2026:10:42:08 +0800] "GET /docs/api HTTP/1.1" 403 182 "-" "ClaudeBot/1.0"
110.242.68.5 - - [22/Dec/2026:11:15:22 +0800] "GET /blog/geo-guide HTTP/1.1" 200 12300 "-" "Baiduspider/2.0"
103.21.244.6 - - [22/Dec/2026:11:48:09 +0800] "GET /llms-full.txt HTTP/1.1" 404 512 "-" "OAI-SearchBot/1.0"
172.64.11.7 - - [22/Dec/2026:12:04:55 +0800] "GET / HTTP/1.1" 200 14820 "-" "DeepSeekBot/1.0"
198.51.100.8 - - [22/Dec/2026:13:22:10 +0800] "GET /sitemap.xml HTTP/1.1" 200 2048 "-" "PerplexityBot/1.0"`;

export default function TechnicalGeoPage() {
  const { activeBrand, showToast } = useDashboard();
  const [tab, setTab] = React.useState<TechTab>("audit");

  // Tab 1: Audit
  const [auditUrl, setAuditUrl] = React.useState("");
  const [auditing, setAuditing] = React.useState(false);
  const [currentAudit, setCurrentAudit] = React.useState<SiteAudit | null>(null);
  const [auditHistory, setAuditHistory] = React.useState<SiteAudit[]>([]);

  // Tab 2: Batch Audit
  const [batchUrlsText, setBatchUrlsText] = React.useState(
    "https://xingtucloud.cn\nhttps://deepseek.com\nhttps://zhihu.com"
  );
  const [batchLoading, setBatchLoading] = React.useState(false);
  const [batchResult, setBatchResult] = React.useState<BatchAuditResult | null>(null);

  // Tab 3: llms.txt
  const [siteUrl, setSiteUrl] = React.useState("");
  const [siteName, setSiteName] = React.useState("");
  const [siteDesc, setSiteDesc] = React.useState("");
  const [llmsLoading, setLlmsLoading] = React.useState(false);
  const [llmsTxt, setLlmsTxt] = React.useState("");
  const [llmsFullTxt, setLlmsFullTxt] = React.useState("");
  const [llmsPreviewMode, setLlmsPreviewMode] = React.useState<"short" | "full">("short");

  // Tab 4: Schema
  const [schemaType, setSchemaType] = React.useState<SchemaType>("Organization");
  const [schemaLoading, setSchemaLoading] = React.useState(false);
  const [scriptTag, setScriptTag] = React.useState("");

  // Tab 5: robots.txt
  const [botPolicy, setBotPolicy] = React.useState<Record<string, boolean>>({
    "OAI-SearchBot": true,
    PerplexityBot: true,
    DeepSeekBot: true,
    "ChatGPT-User": true,
    Baiduspider: true,
    GPTBot: true,
    ClaudeBot: false,
    Bytespider: true,
    "Google-Extended": false,
    CCBot: false,
  });

  // Tab 6: AXP & Crawler Logs
  const [axpUrl, setAxpUrl] = React.useState("");
  const [axpTitle, setAxpTitle] = React.useState("");
  const [axpLoading, setAxpLoading] = React.useState(false);
  const [axpOutput, setAxpOutput] = React.useState<AxpPageOutput | null>(null);
  const [axpView, setAxpView] = React.useState<"html" | "markdown" | "jsonld">("markdown");

  const [logText, setLogText] = React.useState("");
  const [logLoading, setLogLoading] = React.useState(false);
  const [logResult, setLogResult] = React.useState<CrawlerLogAnalysis | null>(null);

  React.useEffect(() => {
    if (activeBrand) {
      const normalizedUrl = activeBrand.domain
        ? activeBrand.domain.startsWith("http")
          ? activeBrand.domain
          : `https://${activeBrand.domain}`
        : "";
      setAuditUrl((prev) => prev || normalizedUrl);
      setSiteUrl(normalizedUrl);
      setSiteName(activeBrand.name);
      setSiteDesc(activeBrand.description || "");
      setAxpUrl((prev) => prev || (normalizedUrl ? `${normalizedUrl}/solutions` : ""));
      setAxpTitle((prev) => prev || `${activeBrand.name} 核心解决方案`);
    }
  }, [activeBrand]);

  const fetchAuditHistory = React.useCallback(async () => {
    try {
      const res = await apiFetch<{ audits: SiteAudit[] }>("/api/audit?limit=15");
      const list = res.audits ?? [];
      setAuditHistory(list);
      if (list.length > 0 && !currentAudit) setCurrentAudit(list[0]);
    } catch {
      // ignore
    }
  }, [currentAudit]);

  React.useEffect(() => {
    fetchAuditHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRunAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditUrl.trim()) return;
    setAuditing(true);
    try {
      const res = await apiFetch<{ audit: SiteAudit }>("/api/audit", {
        method: "POST",
        body: JSON.stringify({ url: auditUrl.trim() }),
      });
      setCurrentAudit(res.audit);
      setAuditHistory((prev) => [res.audit, ...prev]);
      showToast(`体检完成：${res.audit.url} 综合得分 ${res.audit.overall_score}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "体检失败", "error");
    } finally {
      setAuditing(false);
    }
  };

  const handleRunBatchAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    const urls = batchUrlsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (urls.length === 0) {
      showToast("请至少输入 1 个 URL", "error");
      return;
    }
    setBatchLoading(true);
    try {
      const res = await apiFetch<BatchAuditResult>("/api/audit/batch", {
        method: "POST",
        body: JSON.stringify({ urls }),
      });
      setBatchResult(res);
      showToast(
        `批量体检完成：成功 ${res.summary.succeeded}/${res.summary.total}，均分 ${res.summary.avg_score}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "批量体检失败", "error");
    } finally {
      setBatchLoading(false);
    }
  };

  const handleGenerateLlms = async () => {
    setLlmsLoading(true);
    try {
      const res = await apiFetch<{
        llms_txt: string;
        llms_full_txt: string;
      }>("/api/technical/llms-txt", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrand?.id,
          site_url: siteUrl || undefined,
          site_name: siteName || undefined,
          description: siteDesc || undefined,
        }),
      });
      setLlmsTxt(res.llms_txt);
      setLlmsFullTxt(res.llms_full_txt);
      showToast("已生成 llms.txt 规范文件");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "生成失败", "error");
    } finally {
      setLlmsLoading(false);
    }
  };

  const handleGenerateSchema = React.useCallback(
    async (typeToGen: SchemaType) => {
      setSchemaLoading(true);
      try {
        const res = await apiFetch<{ script_tag: string }>(
          "/api/technical/schema",
          {
            method: "POST",
            body: JSON.stringify({
              brand_id: activeBrand?.id,
              schema_type: typeToGen,
              payload:
                typeToGen === "FAQPage"
                  ? {
                      faqs: [
                        {
                          question: `${activeBrand?.name || "本产品"}适合哪些企业？`,
                          answer:
                            activeBrand?.description ||
                            "面向追求高效 AI 搜索可见度与合规事实治理的成长型及企业级客户。",
                        },
                        {
                          question: `如何快速开始使用${activeBrand?.name || "产品"}？`,
                          answer: `访问官方域名 ${activeBrand?.domain || "官网"} 注册并创建品牌档案，即可启动全引擎监测与 GEO 优化。`,
                        },
                      ],
                    }
                  : {},
            }),
          }
        );
        setScriptTag(res.script_tag);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "生成 Schema 失败", "error");
      } finally {
        setSchemaLoading(false);
      }
    },
    [activeBrand, showToast]
  );

  React.useEffect(() => {
    if (tab === "schema" && !scriptTag) {
      handleGenerateSchema(schemaType);
    }
  }, [tab, scriptTag, schemaType, handleGenerateSchema]);

  const handleGenerateAxp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBrand?.id) {
      showToast("请先选择品牌", "error");
      return;
    }
    setAxpLoading(true);
    try {
      const res = await apiFetch<AxpPageOutput>("/api/technical/axp", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrand.id,
          target_url: axpUrl.trim() || undefined,
          page_title: axpTitle.trim() || undefined,
        }),
      });
      setAxpOutput(res);
      showToast("已生成 AXP 智能体零噪音语义镜像页");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "生成 AXP 失败", "error");
    } finally {
      setAxpLoading(false);
    }
  };

  const handleAnalyzeLogs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logText.trim()) {
      showToast("请粘贴访问日志或点击「加载示例日志」", "error");
      return;
    }
    setLogLoading(true);
    try {
      const res = await apiFetch<CrawlerLogAnalysis>(
        "/api/technical/crawler-logs",
        {
          method: "POST",
          body: JSON.stringify({ log_text: logText }),
        }
      );
      setLogResult(res);
      showToast(`日志解析完成：识别 ${res.ai_bot_hits} 次 AI 爬虫访问`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "解析日志失败", "error");
    } finally {
      setLogLoading(false);
    }
  };

  const robotsOutput = React.useMemo(() => {
    const lines = [
      `# robots.txt generated by 星枢 GEO (XingShu GEO)`,
      `# 区分「实时搜索引用爬虫」与「预训练语料爬虫」精细化策略`,
      ``,
      `User-agent: *`,
      `Allow: /`,
      ``,
      `# --- 实时搜索与引用爬虫 ---`,
    ];
    for (const bot of SEARCH_BOTS) {
      lines.push(`User-agent: ${bot.key}`);
      lines.push(botPolicy[bot.key] ? "Allow: /" : "Disallow: /");
      lines.push("");
    }
    lines.push(`# --- 模型预训练爬虫 ---`);
    for (const bot of TRAINING_BOTS) {
      lines.push(`User-agent: ${bot.key}`);
      lines.push(botPolicy[bot.key] ? "Allow: /" : "Disallow: /");
      lines.push("");
    }
    const baseDomain = siteUrl || "https://example.com";
    lines.push(`Sitemap: ${baseDomain.replace(/\/$/, "")}/sitemap.xml`);
    return lines.join("\n");
  }, [botPolicy, siteUrl]);

  const tabs: Array<{
    key: TechTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { key: "audit", label: "网站 GEO 体检", icon: ShieldCheck },
    { key: "batch", label: "批量 URL 矩阵体检", icon: Grid2x2Check, badge: "2.0" },
    { key: "llms", label: "llms.txt 生成器", icon: FileCode2 },
    { key: "schema", label: "JSON-LD Schema", icon: Braces },
    { key: "robots", label: "AI爬虫 robots.txt", icon: Bot },
    { key: "axp", label: "AXP 代理页 & 爬虫日志", icon: FileSearch, badge: "2.0" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="技术 GEO 工作室"
        description="一站式白帽技术基建：单站与批量矩阵体检、llms.txt、JSON-LD Schema、robots.txt、AXP 镜像页与 AI 爬虫日志解析"
      />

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

      {/* Tab 1: Single Audit */}
      {tab === "audit" && (
        <div className="space-y-5">
          <form onSubmit={handleRunAudit} className="xs-card p-5">
            <label className="mb-2 block text-xs font-semibold text-slate-800">
              输入目标官网 URL 执行 GEO 就绪度检测
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={auditUrl}
                onChange={(e) => setAuditUrl(e.target.value)}
                placeholder="https://example.com"
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <button
                type="submit"
                disabled={auditing || !auditUrl.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {auditing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {auditing ? "正在抓取分析..." : "开始体检"}
              </button>
            </div>
          </form>

          {currentAudit && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="xs-card p-5 space-y-4">
                <div>
                  <p className="text-xs text-slate-500">当前体检站点</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                    {currentAudit.url}
                  </p>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-indigo-600 tabular-nums">
                    {currentAudit.overall_score}
                  </span>
                  <span className="text-sm text-slate-400">/ 100</span>
                </div>
                <div className="space-y-2.5">
                  {Object.entries(currentAudit.scores).map(([k, v]) => (
                    <div key={k}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-600">
                          {AUDIT_CATEGORY_LABELS[k] || k}
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {v}
                        </span>
                      </div>
                      <ProgressBar
                        value={v}
                        max={100}
                        height="h-1.5"
                        color={
                          v >= 80
                            ? "bg-emerald-500"
                            : v >= 60
                            ? "bg-indigo-600"
                            : "bg-amber-500"
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="xs-card p-5 lg:col-span-2 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  检测明细（{currentAudit.checks.length} 项）
                </h3>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {currentAudit.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                    >
                      {chk.status === "pass" ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : chk.status === "warn" ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {chk.label}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {chk.value}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {chk.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="xs-card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                历史体检记录（{auditHistory.length}）
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">URL</th>
                    <th className="px-4 py-2.5 font-medium">总分</th>
                    <th className="px-4 py-2.5 font-medium">检测时间</th>
                    <th className="px-5 py-2.5 font-medium text-right">查看</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditHistory.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        暂无历史体检记录
                      </td>
                    </tr>
                  ) : (
                    auditHistory.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 font-medium text-slate-800">
                          {item.url}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusPill
                            className={
                              item.overall_score >= 80
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : item.overall_score >= 60
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }
                          >
                            {item.overall_score} 分
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          {formatDateTime(item.created_at)}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setCurrentAudit(item)}
                            className="text-indigo-600 font-medium hover:underline"
                          >
                            查看报告
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Batch Audit */}
      {tab === "batch" && (
        <div className="space-y-5">
          <form onSubmit={handleRunBatchAudit} className="xs-card p-5 space-y-3">
            <label className="block text-xs font-semibold text-slate-800">
              输入多条待检 URL（每行一条，最多 10 个）
            </label>
            <textarea
              value={batchUrlsText}
              onChange={(e) => setBatchUrlsText(e.target.value)}
              rows={4}
              placeholder="https://example.com&#10;https://docs.example.com"
              className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={batchLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {batchLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Grid2x2Check className="h-4 w-4" />
                )}
                {batchLoading ? "正在并发扫描..." : "启动批量矩阵体检"}
              </button>
            </div>
          </form>

          {batchResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="xs-card p-4">
                  <p className="text-xs text-slate-500">扫描成功</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    {batchResult.summary.succeeded}/{batchResult.summary.total}
                  </p>
                </div>
                <div className="xs-card p-4">
                  <p className="text-xs text-slate-500">矩阵平均分</p>
                  <p className="mt-1 text-2xl font-bold text-indigo-600 tabular-nums">
                    {batchResult.summary.avg_score}
                  </p>
                </div>
                <div className="xs-card p-4">
                  <p className="text-xs text-slate-500">最高分站点</p>
                  <p className="mt-1 truncate text-xs font-semibold text-emerald-700">
                    {batchResult.summary.best_url || "—"}
                  </p>
                </div>
                <div className="xs-card p-4">
                  <p className="text-xs text-slate-500">优先修复站点</p>
                  <p className="mt-1 truncate text-xs font-semibold text-rose-600">
                    {batchResult.summary.worst_url || "—"}
                  </p>
                </div>
              </div>

              <div className="xs-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="bg-slate-50/80 text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-medium">站点 URL</th>
                        <th className="px-4 py-3 font-medium">综合得分</th>
                        <th className="px-4 py-3 font-medium">llms.txt</th>
                        <th className="px-4 py-3 font-medium">robots.txt</th>
                        <th className="px-4 py-3 font-medium">JSON-LD 数</th>
                        <th className="px-5 py-3 font-medium">状态</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batchResult.items.map((item) => (
                        <tr key={item.url} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 font-mono font-medium text-slate-900">
                            {item.url}
                          </td>
                          <td className="px-4 py-3 font-bold text-indigo-600 tabular-nums">
                            {item.status === "ok" ? `${item.overall_score} 分` : "—"}
                          </td>
                          <td className="px-4 py-3">
                            {item.has_llms_txt ? (
                              <span className="text-emerald-600 font-medium">已部署</span>
                            ) : (
                              <span className="text-rose-500">缺失</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {item.has_robots_txt ? (
                              <span className="text-emerald-600 font-medium">已配置</span>
                            ) : (
                              <span className="text-amber-600">缺失</span>
                            )}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">
                            {item.json_ld_count}
                          </td>
                          <td className="px-5 py-3">
                            <StatusPill
                              className={
                                item.status === "ok"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }
                            >
                              {item.status === "ok" ? "已完成" : item.error || "失败"}
                            </StatusPill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: llms.txt */}
      {tab === "llms" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="xs-card p-5 space-y-4 lg:col-span-2">
            <h3 className="text-sm font-semibold text-slate-900">
              站点基础信息配置
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                品牌 / 站点名称
              </label>
              <input
                type="text"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                官方 URL
              </label>
              <input
                type="text"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                一句话权威定位与描述
              </label>
              <textarea
                value={siteDesc}
                onChange={(e) => setSiteDesc(e.target.value)}
                rows={4}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="button"
              onClick={handleGenerateLlms}
              disabled={llmsLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {llmsLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              一键生成 llms.txt
            </button>
          </div>

          <div className="xs-card flex flex-col overflow-hidden lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLlmsPreviewMode("short")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium",
                    llmsPreviewMode === "short"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  )}
                >
                  llms.txt
                </button>
                <button
                  type="button"
                  onClick={() => setLlmsPreviewMode("full")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium",
                    llmsPreviewMode === "full"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  )}
                >
                  llms-full.txt
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!llmsTxt}
                  onClick={async () => {
                    const txt =
                      llmsPreviewMode === "short" ? llmsTxt : llmsFullTxt;
                    const ok = await copyToClipboard(txt);
                    showToast(ok ? "已复制文件内容" : "复制失败", ok ? "success" : "error");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  复制
                </button>
                <button
                  type="button"
                  disabled={!llmsTxt}
                  onClick={() =>
                    downloadTextFile(
                      llmsPreviewMode === "short" ? "llms.txt" : "llms-full.txt",
                      llmsPreviewMode === "short" ? llmsTxt : llmsFullTxt
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  下载
                </button>
              </div>
            </div>
            <pre className="flex-1 min-h-[340px] max-h-[480px] overflow-auto bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {llmsPreviewMode === "short"
                ? llmsTxt || "# 点击左侧「一键生成 llms.txt」即可预览标准文件内容"
                : llmsFullTxt || "# 生成后可切换查看完整版本 llms-full.txt"}
            </pre>
          </div>
        </div>
      )}

      {/* Tab 4: JSON-LD Schema */}
      {tab === "schema" && (
        <div className="xs-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              {(["Organization", "Product", "FAQPage", "Article"] as SchemaType[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setSchemaType(st);
                      handleGenerateSchema(st);
                    }}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                      schemaType === st
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              disabled={!scriptTag}
              onClick={async () => {
                const ok = await copyToClipboard(scriptTag);
                showToast(ok ? "已复制 <script> 标签代码" : "复制失败", ok ? "success" : "error");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Copy className="h-3.5 w-3.5" />
              复制 JSON-LD 代码
            </button>
          </div>
          <div className="p-5">
            {schemaLoading ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
                正在生成 {schemaType} Schema...
              </div>
            ) : (
              <pre className="max-h-[460px] overflow-auto rounded-xl bg-slate-900 p-5 font-mono text-xs leading-relaxed text-emerald-300">
                {scriptTag}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: robots.txt */}
      {tab === "robots" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="xs-card p-5 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                实时搜索 / 引用爬虫（建议全部放行）
              </h3>
              <p className="text-xs text-slate-500">
                决定品牌是否能被 AI 搜索实时检索并附带原文链接
              </p>
              <div className="mt-3 space-y-2">
                {SEARCH_BOTS.map((bot) => (
                  <label
                    key={bot.key}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">
                        {bot.label}
                      </span>
                      <span className="ml-2 text-slate-500">{bot.vendor}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(botPolicy[bot.key])}
                      onChange={(e) =>
                        setBotPolicy((prev) => ({
                          ...prev,
                          [bot.key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                模型预训练爬虫（按版权策略配置）
              </h3>
              <p className="text-xs text-slate-500">
                SaaS / B2B 获客型品牌建议放行以增强长期参数化记忆
              </p>
              <div className="mt-3 space-y-2">
                {TRAINING_BOTS.map((bot) => (
                  <label
                    key={bot.key}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">
                        {bot.label}
                      </span>
                      <span className="ml-2 text-slate-500">{bot.vendor}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(botPolicy[bot.key])}
                      onChange={(e) =>
                        setBotPolicy((prev) => ({
                          ...prev,
                          [bot.key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="xs-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="font-mono text-xs font-semibold text-slate-800">
                robots.txt 实时预览
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(robotsOutput);
                    showToast(ok ? "已复制 robots.txt" : "复制失败", ok ? "success" : "error");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  复制
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile("robots.txt", robotsOutput)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  下载
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto bg-slate-900 p-4 font-mono text-xs leading-relaxed text-sky-200">
              {robotsOutput}
            </pre>
          </div>
        </div>
      )}

      {/* Tab 6: AXP Mirror Page & AI Crawler Logs */}
      {tab === "axp" && (
        <div className="space-y-6">
          {/* AXP Generator */}
          <div className="xs-card p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                AXP（Agent eXperience Page）零噪音语义镜像页生成器
              </h3>
              <p className="text-xs text-slate-500">
                专为 AI 爬虫与智能体生成高信息密度、低 Token 消耗的 HTML / Markdown / JSON-LD 镜像页
              </p>
            </div>
            <form
              onSubmit={handleGenerateAxp}
              className="grid grid-cols-1 gap-3 md:grid-cols-5"
            >
              <input
                type="text"
                value={axpTitle}
                onChange={(e) => setAxpTitle(e.target.value)}
                placeholder="镜像页标题"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500 md:col-span-2"
              />
              <input
                type="text"
                value={axpUrl}
                onChange={(e) => setAxpUrl(e.target.value)}
                placeholder="https://example.com/solutions"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500 md:col-span-2"
              />
              <button
                type="submit"
                disabled={axpLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {axpLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                生成 AXP
              </button>
            </form>

            {axpOutput && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                      {(
                        [
                          { k: "markdown", l: "Markdown 镜像" },
                          { k: "html", l: "精简 HTML" },
                          { k: "jsonld", l: "JSON-LD" },
                        ] as const
                      ).map((v) => (
                        <button
                          key={v.k}
                          type="button"
                          onClick={() => setAxpView(v.k)}
                          className={cn(
                            "rounded-md px-2.5 py-1 font-medium",
                            axpView === v.k
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-500"
                          )}
                        >
                          {v.l}
                        </button>
                      ))}
                    </div>
                    <StatusPill className="bg-emerald-50 text-emerald-700 border-emerald-200">
                      预估 {axpOutput.token_estimate} Tokens · 压缩比{" "}
                      {axpOutput.compression_ratio}x
                    </StatusPill>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const content =
                          axpView === "html"
                            ? axpOutput.html_snippet
                            : axpView === "jsonld"
                            ? axpOutput.json_ld_script
                            : axpOutput.markdown_mirror;
                        const ok = await copyToClipboard(content);
                        showToast(ok ? "已复制 AXP 代码" : "复制失败", ok ? "success" : "error");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      复制
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          axpView === "html"
                            ? "axp.html"
                            : axpView === "jsonld"
                            ? "axp-schema.html"
                            : "axp.md",
                          axpView === "html"
                            ? axpOutput.html_snippet
                            : axpView === "jsonld"
                            ? axpOutput.json_ld_script
                            : axpOutput.markdown_mirror
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      下载
                    </button>
                  </div>
                </div>
                <pre className="max-h-80 overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-emerald-300">
                  {axpView === "html"
                    ? axpOutput.html_snippet
                    : axpView === "jsonld"
                    ? axpOutput.json_ld_script
                    : axpOutput.markdown_mirror}
                </pre>
              </div>
            )}
          </div>

          {/* Crawler Log Analyzer */}
          <div className="xs-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  AI 爬虫日志分析器（Nginx / Caddy / Cloudflare）
                </h3>
                <p className="text-xs text-slate-500">
                  统计 GPTBot、ClaudeBot、PerplexityBot、Bytespider 等抓取分布与 403/404 异常阻断
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLogText(SAMPLE_CRAWLER_LOG)}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                加载示例日志
              </button>
            </div>
            <form onSubmit={handleAnalyzeLogs} className="space-y-3">
              <textarea
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                rows={5}
                placeholder="粘贴 Nginx/Caddy 访问日志文本，或点击右上角「加载示例日志」体验..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/40 p-3 font-mono text-[11px] outline-none focus:border-indigo-500 focus:bg-white"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={logLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {logLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileSearch className="h-3.5 w-3.5" />
                  )}
                  开始解析日志
                </button>
              </div>
            </form>

            {logResult && (
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                    <p className="text-[11px] text-slate-500">解析总行数</p>
                    <p className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums">
                      {logResult.total_lines}
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-3">
                    <p className="text-[11px] text-indigo-700">AI 爬虫命中</p>
                    <p className="mt-0.5 text-xl font-bold text-indigo-600 tabular-nums">
                      {logResult.ai_bot_hits}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-3">
                    <p className="text-[11px] text-sky-700">传统搜索爬虫</p>
                    <p className="mt-0.5 text-xl font-bold text-sky-600 tabular-nums">
                      {logResult.search_bot_hits}
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-50/60 border border-rose-100 p-3">
                    <p className="text-[11px] text-rose-700">4xx / 5xx 阻断</p>
                    <p className="mt-0.5 text-xl font-bold text-rose-600 tabular-nums">
                      {logResult.error_4xx_5xx_count}
                    </p>
                  </div>
                </div>

                {logResult.bots.length > 0 && (
                  <div className="h-60 w-full rounded-xl border border-slate-100 p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={logResult.bots}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          dataKey="bot_name"
                          tick={{ fill: "#475569", fontSize: 11 }}
                        />
                        <YAxis tick={{ fill: "#64748B", fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#fff",
                            border: "1px solid #E2E8F0",
                            borderRadius: "10px",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="hits"
                          name="命中次数"
                          fill="#4F46E5"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={36}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {logResult.recommendations.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-1.5">
                    <p className="text-xs font-semibold text-amber-800">
                      抓取健康诊断建议
                    </p>
                    {logResult.recommendations.map((rec, idx) => (
                      <p key={idx} className="text-xs text-amber-700">
                        • {rec}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
