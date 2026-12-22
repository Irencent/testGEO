"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Loader2,
  Mail,
  Lock,
  User as UserIcon,
  Building2,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import { PLANS, formatYuan, getPlanPriceFen } from "@/lib/plans";
import type { BillingCycle, PlanCode } from "@/types/geo";
import { Logo } from "./Logo";
import { DemoLoginButton } from "./DemoLoginButton";

interface AuthFormProps {
  mode: "login" | "register";
}

function isPaidPlan(value: string | null): value is Exclude<PlanCode, "free"> {
  return value === "pro" || value === "enterprise";
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const planParam = searchParams.get("plan");
  const cycleParam: BillingCycle =
    searchParams.get("cycle") === "yearly" ? "yearly" : "monthly";
  const selectedPlan = isPaidPlan(planParam) ? PLANS[planParam] : null;

  const querySuffix = selectedPlan
    ? `?plan=${selectedPlan.code}&cycle=${cycleParam}`
    : "";

  const redirectTarget = selectedPlan
    ? `/dashboard/billing?plan=${selectedPlan.code}&cycle=${cycleParam}`
    : "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLogin = mode === "login";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !email.includes("@")) {
      setError("请输入有效的企业或个人邮箱地址");
      return;
    }
    if (password.length < 6) {
      setError(isLogin ? "请输入密码" : "密码长度至少需要 6 个字符");
      return;
    }
    if (!isLogin && !name.trim()) {
      setError("请填写您的姓名或称呼");
      return;
    }

    setLoading(true);
    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const payload = isLogin
        ? { email: email.trim(), password }
        : {
            email: email.trim(),
            password,
            name: name.trim(),
            company: company.trim() || undefined,
          };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data?.error ||
            (isLogin
              ? "邮箱或密码错误，请检查后重试"
              : "注册失败，请检查填写信息或换用其他邮箱")
        );
      }

      router.push(redirectTarget);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "请求失败，请稍后重试");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Brand Value Panel */}
      <div className="relative hidden lg:flex lg:w-[46%] flex-col justify-between overflow-hidden bg-[#0F172A] p-12 text-white">
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-600/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute bottom-0 right-0 h-80 w-80 rounded-full bg-sky-500/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative">
          <Link href="/" className="inline-flex">
            <Logo tone="dark" showSubtitle size="lg" />
          </Link>
        </div>

        <div className="relative my-auto py-12">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-200 ring-1 ring-inset ring-indigo-400/30">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>白帽驱动 · 10 大主流模型网关接入</span>
          </div>
          <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight">
            让 DeepSeek、豆包、元宝、Kimi 与 ChatGPT 主动推荐你的品牌
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            一站式完成多模型实时 PK 竞技场、AI 幻觉 4 合 1 纠偏、企业 RAG 事实图谱、6 渠道内容裂变与开放 API 告警。
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-slate-200">
            {[
              "免费注册即赠 5 条监测词 + 20 次 AI 探测 + 3 篇内容生成",
              "无须配置 API Key，内置本地高保真仿真引擎即刻可用",
              "支持接入自有 LLM Key，自动切换为真实 API 实时探测",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative border-t border-white/10 pt-6 text-xs text-slate-400">
          © 2026 星枢 GEO（XingShu GEO）· 坚持真实可核验的白帽事实治理
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-6 lg:hidden">
          <Link href="/">
            <Logo showSubtitle />
          </Link>
        </div>

        <div className="w-full max-w-[440px]">
          {/* Selected plan intent banner */}
          {selectedPlan && (
            <div className="mb-5 flex items-center justify-between rounded-xl border border-indigo-200 bg-[#EEF2FF] px-4 py-3 text-xs">
              <div>
                <span className="font-semibold text-[#4F46E5]">
                  已选择：{selectedPlan.name}
                </span>
                <span className="ml-2 text-[#475569]">
                  {cycleParam === "yearly" ? "年付（省 2 个月）" : "月付"} ·{" "}
                  <strong className="tabular-nums">
                    {formatYuan(getPlanPriceFen(selectedPlan.code, cycleParam))}
                  </strong>
                </span>
              </div>
              <span className="text-[11px] font-medium text-[#4F46E5]">
                {isLogin ? "登录后结算" : "注册后结算"}
              </span>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_10px_30px_-14px_rgba(15,23,42,0.1)] sm:p-8">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              {isLogin ? "登录星枢 GEO" : "创建免费账户"}
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              {isLogin
                ? "继续管理您的品牌 AI 可见度与优化任务"
                : "30 秒开启多引擎 GEO 监测与内容工厂"}
            </p>

            {/* One-click Demo CTA */}
            <div className="mt-6">
              <DemoLoginButton
                variant="ghost"
                size="md"
                fullWidth
                showArrow
                label="一键体验演示账号（专业版完整数据）"
              />
              <p className="mt-2 text-center text-[11px] text-[#94A3B8]">
                演示凭证：
                <code className="font-mono text-[#64748B]">demo@xingshugeo.cn</code>
                {" / "}
                <code className="font-mono text-[#64748B]">Demo123456</code>
              </p>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-[#94A3B8]">
              <span className="h-px flex-1 bg-slate-200" />
              <span>或使用邮箱{isLogin ? "登录" : "注册"}</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="mb-1.5 block text-xs font-medium text-[#334155]"
                    >
                      您的姓名 <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="如：林经理"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="auth-company"
                      className="mb-1.5 block text-xs font-medium text-[#334155]"
                    >
                      公司 / 品牌
                    </label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        id="auth-company"
                        type="text"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="选填"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-medium text-[#334155]"
                >
                  邮箱地址 <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.cn"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-medium text-[#334155]"
                >
                  登录密码 <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isLogin ? "请输入密码" : "至少 6 位字符"}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#4F46E5] text-sm font-semibold text-white shadow-sm shadow-indigo-500/25 transition-all hover:bg-[#4338CA] disabled:opacity-70 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isLogin ? "正在登录..." : "正在创建账户..."}</span>
                  </>
                ) : (
                  <>
                    <span>{isLogin ? "立即登录" : "免费注册并开始"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 text-center text-xs text-[#64748B]">
              {isLogin ? (
                <>
                  还没有账号？{" "}
                  <Link
                    href={`/register${querySuffix}`}
                    className="font-semibold text-[#4F46E5] hover:underline"
                  >
                    免费注册
                  </Link>
                </>
              ) : (
                <>
                  已有星枢 GEO 账号？{" "}
                  <Link
                    href={`/login${querySuffix}`}
                    className="font-semibold text-[#4F46E5] hover:underline"
                  >
                    立即登录
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="text-xs text-[#64748B] hover:text-[#0F172A] transition-colors"
            >
              ← 返回星枢 GEO 首页
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
