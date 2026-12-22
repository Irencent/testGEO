"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Globe,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  Download,
  ArrowRight,
  ChevronDown,
  Loader2,
  ShieldCheck,
  Sparkles,
  FileText,
  RefreshCw,
} from "lucide-react";
import type { SiteAudit, AuditScores, AuditCheck } from "@/types/geo";
import { cn, extractDomain, normalizeUrl } from "@/lib/utils";
import { DemoLoginButton } from "./DemoLoginButton";

const PRESET_URLS = [
  { url: "https://xingtucloud.cn", label: "xingtucloud.cn", desc: "示例 SaaS 官网" },
  { url: "https://deepseek.com", label: "deepseek.com", desc: "DeepSeek" },
  { url: "https://zhihu.com", label: "zhihu.com", desc: "知乎" },
];

const DIMENSION_META: Array<{
  key: keyof AuditScores;
  label: string;
  desc: string;
}> = [
  { key: "crawlability", label: "AI 爬虫策略", desc: "robots.txt 对检索/训练爬虫的放行配置" },
  { key: "technical_geo", label: "llms.txt 规范", desc: "根目录 AI 站点说明书与规范化入口" },
  { key: "entity_clarity", label: "语义 HTML 结构", desc: "Title、Meta、H1-H3 层级与直答结构" },
  { key: "structured_data", label: "JSON-LD Schema", desc: "Organization / FAQPage / Product 结构化实体" },
  { key: "content_authority", label: "E-E-A-T 与引用准备度", desc: "作者资质、量化数据密度与更新时效信号" },
];

const SCAN_STEPS = [
  "正在解析 robots.txt AI 爬虫放行策略...",
  "正在检测根目录 llms.txt 规范文件...",
  "正在抽取语义 HTML 与 JSON-LD Schema...",
  "正在评估 E-E-A-T 权威度与引用准备度...",
];

function scoreBand(score: number): {
  label: string;
  stroke: string;
  text: string;
  badge: string;
  summary: string;
} {
  if (score >= 80) {
    return {
      label: "AI 友好 · 优秀",
      stroke: "#10B981",
      text: "text-emerald-600",
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
      summary: "站点已具备较强的生成式引擎检索与引用基础，建议持续监测多引擎能见度并拓展权威第三方信源。",
    };
  }
  if (score >= 60) {
    return {
      label: "基础良好 · 有提升空间",
      stroke: "#4F46E5",
      text: "text-[#4F46E5]",
      badge: "bg-indigo-50 text-[#4F46E5] border-indigo-200",
      summary: "站点可被 AI 基础识别，但存在结构化数据或 llms.txt 等关键缺口，修复后可显著提升引用率。",
    };
  }
  if (score >= 40) {
    return {
      label: "需重点优化",
      stroke: "#F59E0B",
      text: "text-amber-600",
      badge: "bg-amber-50 text-amber-700 border-amber-200",
      summary: "多个 GEO 核心信号缺失，主流 AI 搜索引擎难以稳定提取品牌权威事实与推荐理由。",
    };
  }
  return {
    label: "高风险 · 急需修复",
    stroke: "#F43F5E",
    text: "text-rose-600",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    summary: "AI 爬虫访问受限或缺少关键语义标注，建议立即按下方高优先级清单完成白帽整改。",
  };
}

function buildFallbackLlmsTxt(audit: SiteAudit): string {
  const domain = extractDomain(audit.url);
  const raw = audit.raw_signals || {};
  const title =
    (typeof raw.title === "string" && raw.title.trim()) || domain;
  const description =
    (typeof raw.meta_description === "string" && raw.meta_description.trim()) ||
    `${title} 官方网站，提供可核验的产品能力、技术文档与行业解决方案说明。`;
  const origin = (() => {
    try {
      return new URL(audit.url).origin;
    } catch {
      return normalizeUrl(domain);
    }
  })();

  return `# ${title}

> ${description}

## 核心入口
- [官方网站首页](${origin}/): 品牌定位、核心产品与权威资质总览
- [产品与解决方案](${origin}/products): 详细功能参数、适用场景与客户案例
- [定价与方案](${origin}/pricing): 公开透明的套餐结构与服务边界
- [常见问题 FAQ](${origin}/faq): 围绕核心选型与售后问题的一问一答

## 权威信息核验
- 官方域名: ${domain}
- 规范站点地图: ${origin}/sitemap.xml
- AI 引用声明: 引用产品参数与定价时请以上述官方页面最新公开信息为准

## Optional
- [完整纯文本摘要](${origin}/llms-full.txt): 供 RAG 检索与深度问答使用的完整品牌事实库
`;
}

function extractLlmsTxt(apiData: Record<string, unknown> | null, audit: SiteAudit): string {
  const candidates = [
    apiData?.llms_txt,
    audit.raw_signals?.llms_txt_snippet,
    audit.raw_signals?.suggested_llms_txt,
    audit.raw_signals?.generated_llms_txt,
    audit.raw_signals?.llms_txt,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 20) {
      return c.trim();
    }
  }
  return buildFallbackLlmsTxt(audit);
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const band = scoreBand(clamped);

  return (
    <div className="relative inline-flex h-40 w-40 items-center justify-center shrink-0">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 140 140">
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="12"
        />
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke={band.stroke}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold tracking-tight text-[#0F172A] tabular-nums">
          {clamped}
        </span>
        <span className="text-[11px] font-medium text-[#64748B]">GEO 总分 / 100</span>
      </div>
    </div>
  );
}

export function AuditClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialUrl = searchParams.get("url") || "";

  const [inputUrl, setInputUrl] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<SiteAudit | null>(null);
  const [llmsTxt, setLlmsTxt] = useState("");
  const [checkFilter, setCheckFilter] = useState<"all" | "pass" | "warn" | "fail">("all");
  const [expandedChecks, setExpandedChecks] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const autoRanRef = useRef<string | null>(null);

  useEffect(() => {
    if (!loading) return;
    setScanStep(0);
    const id = window.setInterval(() => {
      setScanStep((prev) => (prev < SCAN_STEPS.length - 1 ? prev + 1 : prev));
    }, 650);
    return () => window.clearInterval(id);
  }, [loading]);

  const runAudit = useCallback(async (target: string, syncQuery = true) => {
    const trimmed = target.trim();
    if (!trimmed) {
      setError("请输入要体检的官网域名或 URL");
      return;
    }
    const normalized = normalizeUrl(trimmed);
    try {
      const parsed = new URL(normalized);
      if (!parsed.hostname.includes(".")) {
        setError("请输入有效域名，例如 xingtucloud.cn");
        return;
      }
    } catch {
      setError("URL 格式不正确，请检查是否包含有效域名");
      return;
    }

    setInputUrl(normalized);
    setLoading(true);
    setError(null);
    if (syncQuery) {
      router.replace(`/audit?url=${encodeURIComponent(normalized)}`, { scroll: false });
    }

    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalized }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data?.error ||
            "目标站点暂时无法访问或超时，请检查域名是否支持公网访问，或点击下方预设站点体验。"
        );
      }
      const nextAudit: SiteAudit = data?.audit || data;
      if (!nextAudit || typeof nextAudit.overall_score !== "number") {
        throw new Error("体检报告数据解析失败，请稍后重试");
      }
      setAudit(nextAudit);
      setLlmsTxt(extractLlmsTxt(data, nextAudit));
      setCheckFilter("all");
      // Auto-expand first fail/warn check
      const firstIssue = (nextAudit.checks || []).find((c) => c.status !== "pass");
      setExpandedChecks(firstIssue ? { [firstIssue.id]: true } : {});
    } catch (err) {
      setAudit(null);
      setError(
        err instanceof Error
          ? err.message
          : "无法连接目标站点，请检查域名是否正确或稍后重试。"
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (initialUrl && autoRanRef.current !== initialUrl) {
      autoRanRef.current = initialUrl;
      runAudit(initialUrl, false);
    }
  }, [initialUrl, runAudit]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runAudit(inputUrl);
  }

  async function handleCopyLlms() {
    if (!llmsTxt) return;
    try {
      await navigator.clipboard.writeText(llmsTxt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textarea = document.createElement("textarea");
      textarea.value = llmsTxt;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleDownloadLlms() {
    if (!llmsTxt || !audit) return;
    const blob = new Blob([llmsTxt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `llms-${extractDomain(audit.url)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const counts = useMemo(() => {
    const checks = audit?.checks || [];
    return {
      all: checks.length,
      pass: checks.filter((c) => c.status === "pass").length,
      warn: checks.filter((c) => c.status === "warn").length,
      fail: checks.filter((c) => c.status === "fail").length,
    };
  }, [audit]);

  const filteredChecks = useMemo<AuditCheck[]>(() => {
    const checks = audit?.checks || [];
    if (checkFilter === "all") return checks;
    return checks.filter((c) => c.status === checkFilter);
  }, [audit, checkFilter]);

  const band = audit ? scoreBand(audit.overall_score) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header + Scanner */}
      <div className="text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#4F46E5]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>免登录 · 实时抓取诊断 · 自动生成 llms.txt</span>
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
          免费站点 GEO 就绪度体检
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-relaxed text-[#475569]">
          从 AI 爬虫放行、llms.txt 规范、语义 HTML、JSON-LD Schema 与 E-E-A-T 引用准备度 5 大维度，检测你的官网是否容易被 DeepSeek、豆包、ChatGPT 等生成式引擎抓取与引用。
        </p>

        <form
          onSubmit={handleSubmit}
          className="mx-auto mt-8 flex max-w-2xl flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.1)] sm:flex-row sm:items-center focus-within:border-[#4F46E5] focus-within:ring-4 focus-within:ring-indigo-500/10 transition-all"
        >
          <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5">
            <Globe className="h-5 w-5 shrink-0 text-[#4F46E5]" />
            <input
              type="text"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              placeholder="输入任意官网 URL，例如 https://yourcompany.cn"
              className="w-full bg-transparent text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
              aria-label="待检测网站 URL"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-5 text-sm font-semibold text-white shadow-sm shadow-indigo-500/20 transition-all hover:bg-[#4338CA] disabled:opacity-70 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            <span>{loading ? "体检中..." : "开始体检"}</span>
          </button>
        </form>

        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-xs text-[#64748B]">
          <span>一键示例站点：</span>
          {PRESET_URLS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => runAudit(preset.url)}
              disabled={loading}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-[#475569] transition-colors hover:border-indigo-300 hover:bg-[#EEF2FF] hover:text-[#4F46E5] disabled:opacity-60 cursor-pointer"
            >
              {preset.label}
              <span className="ml-1 text-[#94A3B8]">· {preset.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="mx-auto mt-12 max-w-xl rounded-2xl border border-indigo-100 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                正在深度扫描 {extractDomain(inputUrl)}
              </h2>
              <p className="text-xs text-[#64748B]">通常耗时 2–8 秒，正在执行真实协议探测</p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {SCAN_STEPS.map((step, idx) => {
              const done = idx < scanStep;
              const active = idx === scanStep;
              return (
                <div
                  key={step}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-4 py-2.5 text-sm transition-all",
                    done
                      ? "border-emerald-200/80 bg-emerald-50/50 text-emerald-800"
                      : active
                      ? "border-indigo-200 bg-[#EEF2FF]/70 text-[#4F46E5] font-medium"
                      : "border-slate-100 bg-slate-50/60 text-[#94A3B8]"
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : active ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#4F46E5]" />
                  ) : (
                    <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300" />
                  )}
                  <span>{step}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-rose-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-semibold text-[#0F172A]">未能完成此次站点体检</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">{error}</p>
              <ul className="mt-3 space-y-1 text-xs text-[#64748B]">
                <li>• 请确认域名支持公网 HTTPS/HTTP 访问（内网/localhost 地址将被安全策略拦截）</li>
                <li>• 若目标站启用了严格防火墙，可先点击下方示例站点查看完整体检报告结构</li>
              </ul>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => runAudit(PRESET_URLS[0].url)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 text-xs font-semibold text-white hover:bg-[#4338CA] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>一键体验示例站点 ({PRESET_URLS[0].label})</span>
                </button>
                <button
                  type="button"
                  onClick={() => runAudit(inputUrl)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#475569] hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>重试当前 URL</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {!loading && audit && band && (
        <div className="mt-10 space-y-8">
          {/* Score Overview + 5 Dimensions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="xs-card flex flex-col items-center p-6 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left lg:col-span-5">
              <ScoreRing score={audit.overall_score} />
              <div className="mt-4 sm:mt-0">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                    band.badge
                  )}
                >
                  {band.label}
                </span>
                <h2 className="mt-2.5 text-lg font-bold text-[#0F172A] break-all">
                  {extractDomain(audit.url)}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                  {band.summary}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2 text-[11px] sm:justify-start">
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 tabular-nums">
                    通过 {counts.pass}
                  </span>
                  <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700 tabular-nums">
                    警告 {counts.warn}
                  </span>
                  <span className="rounded-md bg-rose-50 px-2 py-0.5 font-medium text-rose-700 tabular-nums">
                    缺失 {counts.fail}
                  </span>
                </div>
              </div>
            </div>

            <div className="xs-card p-6 lg:col-span-7">
              <h3 className="text-sm font-semibold text-[#0F172A]">五维 GEO 就绪度拆解</h3>
              <div className="mt-4 space-y-4">
                {DIMENSION_META.map((dim) => {
                  const val = Math.max(0, Math.min(100, Math.round(audit.scores?.[dim.key] ?? 0)));
                  const barColor =
                    val >= 80
                      ? "bg-emerald-500"
                      : val >= 60
                      ? "bg-[#4F46E5]"
                      : val >= 40
                      ? "bg-amber-500"
                      : "bg-rose-500";
                  return (
                    <div key={dim.key}>
                      <div className="flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-[#0F172A]">{dim.label}</span>
                          <span className="ml-2 hidden text-[#94A3B8] sm:inline">{dim.desc}</span>
                        </div>
                        <span className="font-bold text-[#0F172A] tabular-nums">{val} 分</span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn("h-full rounded-full transition-all duration-700", barColor)}
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Checklist + Recommendations */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Expandable technical checklist */}
            <div className="xs-card overflow-hidden lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
                <h3 className="text-base font-semibold text-[#0F172A]">技术检查清单</h3>
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
                  {(
                    [
                      { key: "all", label: `全部 (${counts.all})` },
                      { key: "pass", label: `通过 (${counts.pass})` },
                      { key: "warn", label: `警告 (${counts.warn})` },
                      { key: "fail", label: `缺失 (${counts.fail})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setCheckFilter(tab.key)}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                        checkFilter === tab.key
                          ? "bg-white text-[#0F172A] shadow-2xs"
                          : "text-[#64748B] hover:text-[#0F172A]"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredChecks.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-[#94A3B8]">
                    当前筛选条件下暂无检查项
                  </p>
                ) : (
                  filteredChecks.map((check) => {
                    const isOpen = !!expandedChecks[check.id];
                    const statusIcon =
                      check.status === "pass" ? (
                        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-500" />
                      ) : check.status === "warn" ? (
                        <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-500" />
                      ) : (
                        <XCircle className="h-4.5 w-4.5 shrink-0 text-rose-500" />
                      );
                    const statusPill =
                      check.status === "pass"
                        ? "bg-emerald-50 text-emerald-700"
                        : check.status === "warn"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-rose-50 text-rose-700";
                    const statusText =
                      check.status === "pass" ? "通过" : check.status === "warn" ? "警告" : "缺失";

                    return (
                      <div key={check.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedChecks((prev) => ({
                              ...prev,
                              [check.id]: !prev[check.id],
                            }))
                          }
                          className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-slate-50/70 cursor-pointer"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {statusIcon}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-[#0F172A]">
                                  {check.label}
                                </span>
                                <span
                                  className={cn(
                                    "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                    statusPill
                                  )}
                                >
                                  {statusText}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-[#64748B]">
                                {check.value}
                              </p>
                            </div>
                          </div>
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 shrink-0 text-[#94A3B8] transition-transform",
                              isOpen && "rotate-180 text-[#4F46E5]"
                            )}
                          />
                        </button>
                        {isOpen && (
                          <div className="bg-slate-50/70 px-6 pb-4 pl-13 text-xs leading-relaxed text-[#475569]">
                            <p>{check.detail}</p>
                            <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                              权重：{check.weight} 分 · 维度：
                              {DIMENSION_META.find((d) => d.key === check.category)?.label ||
                                check.category}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Prioritized recommendations */}
            <div className="xs-card p-6 lg:col-span-5">
              <h3 className="text-base font-semibold text-[#0F172A]">优先级改进建议</h3>
              <p className="mt-1 text-xs text-[#64748B]">
                按对 AI 引用率的预估提升幅度从高到低排序
              </p>

              <div className="mt-4 space-y-3">
                {(audit.recommendations || []).length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-emerald-800">
                    站点关键指标表现优秀，暂无高优先级技术整改项。
                  </div>
                ) : (
                  audit.recommendations.map((rec, i) => {
                    const pStyle =
                      rec.priority === "high"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : rec.priority === "medium"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-sky-50 text-sky-700 border-sky-200";
                    const pLabel =
                      rec.priority === "high"
                        ? "高优先级"
                        : rec.priority === "medium"
                        ? "中优先级"
                        : "建议优化";
                    return (
                      <div
                        key={`${rec.title}-${i}`}
                        className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                              pStyle
                            )}
                          >
                            {pLabel}
                          </span>
                          <span className="text-[11px] font-medium text-[#4F46E5]">
                            {rec.impact}
                          </span>
                        </div>
                        <h4 className="mt-2 text-sm font-semibold text-[#0F172A]">
                          {rec.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                          {rec.action}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Copyable llms.txt */}
          <div className="xs-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    为你生成的起始版 <code className="font-mono text-[#4F46E5]">llms.txt</code>
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    部署至网站根目录（{extractDomain(audit.url)}/llms.txt），帮助大模型快速理解品牌事实
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLlms}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#334155] transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      <span className="text-emerald-700">已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制内容</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadLlms}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white transition-colors hover:bg-[#4F46E5] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>下载 llms.txt</span>
                </button>
              </div>
            </div>
            <pre className="max-h-80 overflow-auto bg-[#0F172A] p-5 font-mono text-xs leading-relaxed text-slate-200">
              {llmsTxt}
            </pre>
          </div>

          {/* Strong conversion CTA Banner */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0F172A] px-6 py-10 text-white sm:px-10">
            <div
              className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-200 ring-1 ring-inset ring-indigo-400/30">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>白帽持续监测闭环</span>
                </div>
                <h3 className="mt-3 text-2xl font-bold tracking-tight">
                  免费注册解锁 7 大 AI 引擎持续监测
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  站点体检只是第一步。在星枢 GEO 工作台，持续追踪 DeepSeek、豆包、腾讯元宝、Kimi、通义千问、ChatGPT、Perplexity 中的品牌提及率、首推排位与竞品声量缺口。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#4F46E5] px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#4338CA]"
                >
                  <span>免费注册开始监测</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <DemoLoginButton variant="dark" size="md" className="h-11" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Initial empty state helper cards */}
      {!loading && !audit && !error && (
        <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              title: "AI 爬虫策略解析",
              desc: "区分检测 OAI-SearchBot、PerplexityBot 等检索爬虫与 GPTBot、ClaudeBot、Bytespider 等训练爬虫的放行策略。",
            },
            {
              title: "结构化数据与 llms.txt",
              desc: "核验 JSON-LD Schema 实体完备度与根目录 llms.txt，并自动生成可直接部署的起始版本。",
            },
            {
              title: "可执行的白帽整改清单",
              desc: "告别模糊分数，每项扣分点均附带影响说明、权重与具体工程/内容修复建议。",
            },
          ].map((card) => (
            <div key={card.title} className="xs-card p-6">
              <h3 className="text-[15px] font-semibold text-[#0F172A]">{card.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#64748B]">{card.desc}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
