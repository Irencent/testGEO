import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen xs-hero-glow flex flex-col items-center justify-center px-6 py-24 text-center">
      <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white/90 px-4 py-1.5 text-xs font-medium text-indigo-700 shadow-sm">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        星枢 GEO · XingShu GEO
      </div>
      <h1 className="mt-6 max-w-2xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
        让中国品牌成为 AI 搜索的<span className="text-indigo-600">默认首选答案</span>
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
        覆盖 DeepSeek、豆包、腾讯元宝、Kimi、通义千问、ChatGPT 与 Perplexity 的一站式生成式引擎优化（GEO）工作台。
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/app"
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
        >
          进入工作台
        </Link>
        <Link
          href="/pricing"
          className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300"
        >
          查看套餐定价
        </Link>
      </div>
    </main>
  );
}
