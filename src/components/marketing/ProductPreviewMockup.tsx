import { TrendingUp, CheckCircle2, Globe2, ShieldCheck, ArrowUpRight } from "lucide-react";

const TREND_POINTS = [
  { date: "12/15", avi: 55.8, mention: 68 },
  { date: "12/16", avi: 59.4, mention: 71 },
  { date: "12/17", avi: 62.1, mention: 73 },
  { date: "12/18", avi: 65.0, mention: 76 },
  { date: "12/19", avi: 67.3, mention: 77 },
  { date: "12/20", avi: 69.8, mention: 79 },
  { date: "12/21", avi: 72.2, mention: 81 },
];

const ENGINE_BARS = [
  { name: "DeepSeek", score: 85.2, top1: "52%", color: "#4F46E5" },
  { name: "豆包", score: 78.6, top1: "46%", color: "#0EA5E9" },
  { name: "Kimi", score: 75.4, top1: "44%", color: "#6366F1" },
  { name: "腾讯元宝", score: 71.8, top1: "40%", color: "#10B981" },
  { name: "通义千问", score: 69.1, top1: "38%", color: "#8B5CF6" },
  { name: "ChatGPT", score: 64.5, top1: "35%", color: "#14B8A6" },
  { name: "Perplexity", score: 60.8, top1: "31%", color: "#0284C7" },
];

const SOURCE_CHIPS = [
  { name: "知乎", share: "31%", tier: "S" },
  { name: "36Kr", share: "22%", tier: "S" },
  { name: "CSDN", share: "18%", tier: "A" },
  { name: "企业官网", share: "15%", tier: "S" },
  { name: "百度百科", share: "9%", tier: "A" },
  { name: "小红书", share: "5%", tier: "B" },
];

function buildSvgPaths(values: number[], width: number, height: number, padX: number, padY: number) {
  const min = Math.min(...values) - 5;
  const max = Math.max(...values) + 5;
  const span = max - min || 1;
  const stepX = (width - padX * 2) / (values.length - 1);

  const pts = values.map((v, i) => ({
    x: padX + i * stepX,
    y: padY + (1 - (v - min) / span) * (height - padY * 2),
  }));

  const line = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

  return { line, area, pts };
}

export function ProductPreviewMockup() {
  const width = 460;
  const height = 165;
  const { line, area, pts } = buildSvgPaths(
    TREND_POINTS.map((p) => p.avi),
    width,
    height,
    18,
    18
  );

  return (
    <div className="relative mx-auto max-w-6xl">
      {/* Subtle halo behind card */}
      <div
        className="pointer-events-none absolute -inset-4 rounded-[28px] bg-gradient-to-b from-indigo-100/60 via-sky-50/40 to-transparent blur-2xl"
        aria-hidden="true"
      />

      <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.16),0_4px_16px_-6px_rgba(15,23,42,0.06)]">
        {/* Browser window chrome */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300/90" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300/90" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300/90" />
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-white px-3 py-1 text-[11px] text-[#64748B]">
            <ShieldCheck className="h-3 w-3 text-emerald-500" />
            <span className="font-mono">app.xingshugeo.cn/dashboard</span>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/70">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              7 引擎实时监测
            </span>
          </div>
        </div>

        {/* Workspace body */}
        <div className="bg-[#F8FAFC] p-4 sm:p-6">
          {/* Mock workspace header */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#0F172A]">星图智能云</span>
                <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#4F46E5]">
                  专业增长版 · 演示快照
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                监测提示词 12 条 · 近 7 日采样 378 次 · 对标阿里云百炼、火山引擎方舟、腾讯云TI
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#475569]">
              <Globe2 className="h-3.5 w-3.5 text-[#4F46E5]" />
              <span>近 7 天综合看板</span>
            </div>
          </div>

          {/* 4 KPI cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-indigo-200/70 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">AI 能见度指数 (AVI)</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums">
                  <ArrowUpRight className="h-3 w-3" />
                  +5.8
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl tabular-nums">
                  72.2
                </span>
                <span className="text-xs text-[#94A3B8]">/ 100</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-indigo-50">
                <div className="h-full w-[72.2%] rounded-full bg-[#4F46E5]" />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">品牌提及率 (BMR)</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums">
                  +6.4%
                </span>
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl tabular-nums">
                81.0<span className="text-base font-semibold text-[#64748B]">%</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B]">领先竞品均值 +14.2%</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">首推率 (Top-1)</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 tabular-nums">
                  +4.1%
                </span>
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl tabular-nums">
                42.9<span className="text-base font-semibold text-[#64748B]">%</span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B]">DeepSeek 表现最优 (52%)</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">正面情感率</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums">
                  +3.2%
                </span>
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl tabular-nums">
                79.4<span className="text-base font-semibold text-[#64748B]">%</span>
              </div>
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-emerald-600">
                <CheckCircle2 className="h-3 w-3" />
                0 条 P0 严重幻觉
              </p>
            </div>
          </div>

          {/* Trend + Engine Breakdown */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-[#0F172A]">AVI 能见度增长趋势</h4>
                  <p className="text-[11px] text-[#64748B]">结构化内容与 llms.txt 上线后 7 日跃升曲线</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-[#4F46E5] tabular-nums">
                  <TrendingUp className="h-3 w-3" />
                  55.8 → 72.2
                </span>
              </div>

              <div className="mt-3">
                <svg
                  viewBox={`0 0 ${width} ${height}`}
                  className="h-40 w-full overflow-visible"
                  role="img"
                  aria-label="AVI能见度指数7日上升趋势图"
                >
                  <defs>
                    <linearGradient id="xs-avi-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  {[0.2, 0.5, 0.8].map((ratio) => (
                    <line
                      key={ratio}
                      x1="14"
                      x2={width - 14}
                      y1={height * ratio}
                      y2={height * ratio}
                      stroke="#E2E8F0"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />
                  ))}
                  <path d={area} fill="url(#xs-avi-fill)" />
                  <path
                    d={line}
                    fill="none"
                    stroke="#4F46E5"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {pts.map((pt, i) => (
                    <g key={TREND_POINTS[i].date}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={i === pts.length - 1 ? 4.5 : 3}
                        fill="#FFFFFF"
                        stroke="#4F46E5"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={height - 2}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#64748B"
                      >
                        {TREND_POINTS[i].date}
                      </text>
                      {(i === 0 || i === pts.length - 1) && (
                        <text
                          x={pt.x}
                          y={pt.y - 9}
                          textAnchor={i === 0 ? "start" : "end"}
                          fontSize="10.5"
                          fontWeight="600"
                          fill={i === pts.length - 1 ? "#4F46E5" : "#475569"}
                        >
                          {TREND_POINTS[i].avi}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-[#0F172A]">各引擎能见度分布</h4>
                <span className="text-[11px] text-[#64748B]">得分 / 首推率</span>
              </div>
              <div className="space-y-2.5">
                {ENGINE_BARS.map((item) => (
                  <div key={item.name} className="flex items-center gap-2.5">
                    <span className="w-16 shrink-0 text-xs font-medium text-[#334155]">
                      {item.name}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${item.score}%`, backgroundColor: item.color }}
                      />
                    </div>
                    <span className="w-9 text-right text-xs font-semibold text-[#0F172A] tabular-nums">
                      {item.score.toFixed(1)}
                    </span>
                    <span className="w-8 text-right text-[11px] text-[#64748B] tabular-nums">
                      {item.top1}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Citation source strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <span className="text-xs font-semibold text-[#0F172A]">核心信源引用分布：</span>
            <div className="flex flex-wrap items-center gap-2">
              {SOURCE_CHIPS.map((src) => (
                <span
                  key={src.name}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs"
                >
                  <span className="rounded bg-indigo-100 px-1 py-[1px] text-[10px] font-bold text-[#4F46E5]">
                    {src.tier}
                  </span>
                  <span className="font-medium text-[#334155]">{src.name}</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">{src.share}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
