"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Globe, ArrowRight, Sparkles } from "lucide-react";
import { normalizeUrl } from "@/lib/utils";

const PRESET_SITES = [
  { label: "xingtucloud.cn", desc: "示例云平台" },
  { label: "deepseek.com", desc: "DeepSeek" },
  { label: "zhihu.com", desc: "知乎" },
];

export function AuditScannerWidget() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function goAudit(target: string) {
    const trimmed = target.trim();
    if (!trimmed) {
      setError("请输入要体检的官网域名或 URL");
      return;
    }
    const normalized = normalizeUrl(trimmed);
    try {
      const parsed = new URL(normalized);
      if (!parsed.hostname.includes(".")) {
        setError("请输入有效的域名，例如 xingtucloud.cn");
        return;
      }
      setError(null);
      router.push(`/audit?url=${encodeURIComponent(normalized)}`);
    } catch {
      setError("URL 格式不正确，请检查后重试");
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    goAudit(url);
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <form
        onSubmit={handleSubmit}
        className="relative flex flex-col gap-2 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-[0_8px_30px_-10px_rgba(15,23,42,0.12)] sm:flex-row sm:items-center focus-within:border-[#4F46E5] focus-within:ring-4 focus-within:ring-indigo-500/10 transition-all"
      >
        <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5">
          <Globe className="h-5 w-5 shrink-0 text-[#4F46E5]" />
          <input
            type="text"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            placeholder="输入官网地址免费体检，例如 xingtucloud.cn"
            className="w-full bg-transparent text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
            aria-label="官网地址"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-5 text-sm font-semibold text-white shadow-sm shadow-indigo-500/25 transition-all hover:bg-[#4338CA] cursor-pointer"
        >
          <span>免费 GEO 体检</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {error && (
        <p className="mt-2 text-left pl-3 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-[#64748B]">
        <span className="inline-flex items-center gap-1 text-[#475569]">
          <Sparkles className="h-3 w-3 text-[#4F46E5]" />
          快速体验：
        </span>
        {PRESET_SITES.map((site) => (
          <button
            key={site.label}
            type="button"
            onClick={() => {
              setUrl(site.label);
              goAudit(site.label);
            }}
            className="rounded-full border border-slate-200 bg-white/90 px-2.5 py-1 text-xs font-medium text-[#475569] transition-colors hover:border-indigo-300 hover:bg-[#EEF2FF] hover:text-[#4F46E5] cursor-pointer"
          >
            {site.label}
            <span className="ml-1 text-[#94A3B8]">· {site.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
