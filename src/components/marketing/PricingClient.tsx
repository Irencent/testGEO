"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Minus, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { PLAN_LIST, formatYuan, getPlanPriceFen } from "@/lib/plans";
import type { BillingCycle, PlanCode } from "@/types/geo";
import { cn } from "@/lib/utils";
import { FaqAccordion, type FaqItem } from "./FaqAccordion";
import { DemoLoginButton } from "./DemoLoginButton";

const COMPARISON_ROWS: Array<{
  label: string;
  values: Record<PlanCode, string | boolean>;
}> = [
  { label: "监测词上限", values: { free: "5 条", pro: "50 条", enterprise: "300 条" } },
  { label: "月度 AI 探测次数", values: { free: "20 次", pro: "500 次", enterprise: "3,000 次" } },
  { label: "GEO 内容生成", values: { free: "3 篇 / 月", pro: "50 篇 / 月", enterprise: "不限量" } },
  { label: "覆盖 AI 引擎", values: { free: "3 大引擎", pro: "全部 7 大引擎", enterprise: "全部 7 大引擎" } },
  { label: "竞品 SoV 追踪", values: { free: false, pro: true, enterprise: true } },
  { label: "信源缺口挖掘", values: { free: false, pro: true, enterprise: true } },
  { label: "技术 GEO 工具 (llms.txt / Schema)", values: { free: "基础预览", pro: "全量导出", enterprise: "全量导出" } },
  { label: "自定义 API 直连 (真实探测)", values: { free: false, pro: true, enterprise: true } },
  { label: "发票与电子账单支持", values: { free: false, pro: true, enterprise: true } },
];

const BILLING_FAQ: FaqItem[] = [
  {
    question: "年付「省 2 个月」具体如何计算？",
    answer:
      "专业增长版月付 ¥299/月（12 个月 ¥3,588），年付仅需 ¥2,990/年，立省 ¥598（相当于 10 个月价格享 12 个月服务）。企业旗舰版月付 ¥999/月，年付 ¥9,990/年，立省 ¥1,998。",
  },
  {
    question: "未配置自己的大模型 API Key 时还能正常使用吗？",
    answer:
      "可以。所有套餐开箱即用，系统内置高质量本地 GEO 探测与内容生成引擎。专业增长版与企业旗舰版还支持填入自有 DeepSeek、豆包、Kimi、通义千问、OpenAI、Perplexity API Key，自动切换为实时 API 探测。",
  },
  {
    question: "探测次数和内容生成额度用完怎么办？",
    answer:
      "当月度配额耗尽时，系统会给出清晰提示，不会产生隐性扣费。您可以随时在工作台「套餐与账单」中平滑升级至更高版本，新配额与权益将立即生效。",
  },
  {
    question: "支持哪些支付方式与发票凭证？",
    answer:
      "支持微信支付、支付宝与银行卡支付。专业增长版与企业旗舰版支付完成后，可在「套餐与账单」页面一键查看并打印结构化电子账单与发票凭证（本地演示环境提供完整沙箱支付闭环）。",
  },
  {
    question: "可以先体验完整专业版功能再决定付费吗？",
    answer:
      "当然可以。点击「一键体验专业版演示」即可直接进入预置完整数据的专业增长版工作台，浏览 7 大引擎监控、竞品 SoV 矩阵、信源缺口分析、内容工厂与技术工具箱。",
  },
];

export function PricingClient() {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>("yearly");
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (!cancelled) setLoggedIn(res.ok);
      })
      .catch(() => {
        if (!cancelled) setLoggedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleSelectPlan(planCode: PlanCode) {
    if (planCode === "free") {
      router.push(loggedIn ? "/dashboard" : "/register");
      return;
    }
    const target = loggedIn
      ? `/dashboard/billing?plan=${planCode}&cycle=${cycle}`
      : `/register?plan=${planCode}&cycle=${cycle}`;
    router.push(target);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mx-auto max-w-2xl text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#4F46E5]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>透明公开定价 · 无隐性发稿捆绑</span>
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
          选择适合你团队的 GEO 增长方案
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#475569]">
          告别动辄数万元的不透明代运营年框，按需订阅白帽监测、内容工厂与技术基建能力，随时可升级。
        </p>

        {/* Cycle Toggle */}
        <div className="mt-8 inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setCycle("monthly")}
            className={cn(
              "rounded-xl px-5 py-2 text-sm font-medium transition-all cursor-pointer",
              cycle === "monthly"
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-[#64748B] hover:text-[#0F172A]"
            )}
          >
            按月付费
          </button>
          <button
            type="button"
            onClick={() => setCycle("yearly")}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-medium transition-all cursor-pointer",
              cycle === "yearly"
                ? "bg-[#4F46E5] text-white shadow-xs"
                : "text-[#64748B] hover:text-[#0F172A]"
            )}
          >
            <span>按年付费</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                cycle === "yearly"
                  ? "bg-white/20 text-white"
                  : "bg-emerald-50 text-emerald-700"
              )}
            >
              年付省 2 个月
            </span>
          </button>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {PLAN_LIST.map((plan) => {
          const priceFen = getPlanPriceFen(plan.code, cycle);
          const isPro = !!plan.highlighted;
          const isFree = plan.code === "free";

          return (
            <div
              key={plan.code}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-white p-7 transition-all",
                isPro
                  ? "border-[#4F46E5] ring-1 ring-[#4F46E5]/20 shadow-[0_20px_50px_-20px_rgba(79,70,229,0.28)]"
                  : "border-slate-200 shadow-xs hover:border-slate-300"
              )}
            >
              {isPro && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-[#4F46E5] px-3.5 py-1 text-xs font-semibold text-white shadow-sm">
                  推荐方案 · {plan.badge}
                </div>
              )}

              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">{plan.name}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                    {plan.tagline}
                  </p>
                </div>
                {!isPro && plan.badge && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                    {plan.badge}
                  </span>
                )}
              </div>

              <div className="mt-6 flex items-baseline gap-1.5 border-b border-slate-100 pb-6">
                <span className="text-4xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                  {formatYuan(priceFen)}
                </span>
                <span className="text-sm text-[#64748B]">
                  {isFree ? "/ 永久免费" : cycle === "yearly" ? "/ 年" : "/ 月"}
                </span>
                {!isFree && cycle === "yearly" && (
                  <span className="ml-auto rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                    折合 {formatYuan(Math.round(priceFen / 12))}/月
                  </span>
                )}
              </div>

              {/* Quotas quick summary */}
              <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-[#F8FAFC] p-3 text-center">
                <div>
                  <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {plan.prompt_limit}
                  </div>
                  <div className="text-[11px] text-[#64748B]">监测词</div>
                </div>
                <div className="border-x border-slate-200/80">
                  <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {plan.probe_limit.toLocaleString("zh-CN")}
                  </div>
                  <div className="text-[11px] text-[#64748B]">探测/月</div>
                </div>
                <div>
                  <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {plan.content_limit >= 9999 ? "不限" : plan.content_limit}
                  </div>
                  <div className="text-[11px] text-[#64748B]">内容/月</div>
                </div>
              </div>

              <ul className="mt-6 flex-1 space-y-3 text-sm text-[#334155]">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        isPro ? "text-[#4F46E5]" : "text-emerald-500"
                      )}
                    />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => handleSelectPlan(plan.code)}
                className={cn(
                  "mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all cursor-pointer",
                  isPro
                    ? "bg-[#4F46E5] text-white shadow-sm shadow-indigo-500/25 hover:bg-[#4338CA]"
                    : "bg-[#0F172A] text-white hover:bg-slate-800"
                )}
              >
                <span>
                  {isFree
                    ? loggedIn
                      ? "进入控制台"
                      : "免费开始体验"
                    : loggedIn
                    ? `立即升级${plan.name}`
                    : `选择${plan.name}`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Reassurance strip */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-[#64748B]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          透明按月/年计费，无强绑定代理差价
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Check className="h-4 w-4 text-[#4F46E5]" />
          支持微信支付 / 支付宝 / 银行卡与电子发票
        </span>
        <DemoLoginButton variant="ghost" size="sm" label="先体验专业版演示工作台" />
      </div>

      {/* Detailed Feature Comparison Table */}
      <div className="mt-20">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            完整功能与配额对比
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">
            覆盖监测、竞品、信源、内容生成、技术基建与合规财务全维度
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC]">
                <th className="px-6 py-4 font-semibold text-[#0F172A]">能力 / 配额项</th>
                <th className="px-6 py-4 text-center font-semibold text-[#0F172A]">
                  免费体验版
                  <div className="mt-0.5 text-xs font-normal text-[#64748B]">¥0</div>
                </th>
                <th className="bg-[#EEF2FF]/60 px-6 py-4 text-center font-semibold text-[#4F46E5]">
                  专业增长版（推荐）
                  <div className="mt-0.5 text-xs font-normal text-[#4F46E5]/80 tabular-nums">
                    {formatYuan(getPlanPriceFen("pro", cycle))}/{cycle === "yearly" ? "年" : "月"}
                  </div>
                </th>
                <th className="px-6 py-4 text-center font-semibold text-[#0F172A]">
                  企业旗舰版
                  <div className="mt-0.5 text-xs font-normal text-[#64748B] tabular-nums">
                    {formatYuan(getPlanPriceFen("enterprise", cycle))}/{cycle === "yearly" ? "年" : "月"}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4 font-medium text-[#334155]">{row.label}</td>
                  {(["free", "pro", "enterprise"] as PlanCode[]).map((code) => {
                    const val = row.values[code];
                    return (
                      <td
                        key={code}
                        className={cn(
                          "px-6 py-4 text-center tabular-nums",
                          code === "pro" && "bg-[#EEF2FF]/25 font-medium"
                        )}
                      >
                        {typeof val === "boolean" ? (
                          val ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="inline-flex h-6 w-6 items-center justify-center text-slate-300">
                              <Minus className="h-4 w-4" />
                            </span>
                          )
                        ) : (
                          <span
                            className={cn(
                              "text-sm",
                              code === "pro" ? "text-[#4F46E5] font-semibold" : "text-[#475569]"
                            )}
                          >
                            {val}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Billing FAQ */}
      <div className="mx-auto mt-20 max-w-3xl">
        <h2 className="mb-6 text-center text-2xl font-bold tracking-tight text-[#0F172A]">
          计费与订阅常见问题
        </h2>
        <FaqAccordion items={BILLING_FAQ} />
      </div>
    </div>
  );
}
