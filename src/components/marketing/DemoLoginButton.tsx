"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DemoLoginButtonProps {
  label?: string;
  variant?: "primary" | "secondary" | "ghost" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
  showArrow?: boolean;
  fullWidth?: boolean;
  redirectTo?: string;
}

export function DemoLoginButton({
  label = "一键体验专业版演示",
  variant = "secondary",
  size = "md",
  className,
  showArrow = false,
  fullWidth = false,
  redirectTo = "/dashboard",
}: DemoLoginButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDemoLogin() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "演示账号暂时不可用，请稍后重试");
      }
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "启动演示失败");
      setLoading(false);
    }
  }

  const sizeCls =
    size === "sm"
      ? "h-9 px-3.5 text-xs gap-1.5"
      : size === "lg"
      ? "h-12 px-6 text-[15px] gap-2"
      : "h-10 px-4 text-sm gap-2";

  const variantCls = {
    primary:
      "bg-[#4F46E5] text-white hover:bg-[#4338CA] shadow-sm shadow-indigo-500/20 border border-transparent",
    secondary:
      "bg-white text-[#0F172A] hover:bg-slate-50 border border-slate-200 hover:border-indigo-300 shadow-xs",
    ghost:
      "bg-indigo-50/80 text-[#4F46E5] hover:bg-indigo-100/80 border border-indigo-200/70",
    dark:
      "bg-white/10 text-white hover:bg-white/20 border border-white/20 backdrop-blur-xs",
  }[variant];

  return (
    <div className={cn("inline-flex flex-col", fullWidth && "w-full")}>
      <button
        type="button"
        onClick={handleDemoLogin}
        disabled={loading}
        className={cn(
          "inline-flex items-center justify-center rounded-xl font-medium transition-all duration-150 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed whitespace-nowrap",
          sizeCls,
          variantCls,
          fullWidth && "w-full",
          className
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
        ) : (
          <Sparkles className={cn("h-4 w-4 shrink-0", variant === "secondary" && "text-[#4F46E5]")} />
        )}
        <span>{loading ? "正在准备演示数据..." : label}</span>
        {showArrow && !loading && <ArrowRight className="h-4 w-4 shrink-0" />}
      </button>
      {error && (
        <span className="mt-1.5 text-xs text-rose-600">{error}</span>
      )}
    </div>
  );
}
