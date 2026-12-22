import Link from "next/link";
import {
  Activity,
  BarChart3,
  Link2,
  FileText,
  Code2,
  ShieldAlert,
  ArrowRight,
  Check,
  ShieldCheck,
  Sparkles,
  ScanSearch,
  Layers,
  RefreshCw,
  Swords,
  Database,
  Share2,
  Telescope,
  Webhook,
  Cpu,
} from "lucide-react";
import { Navbar } from "@/components/marketing/Navbar";
import { Footer } from "@/components/marketing/Footer";
import { AuditScannerWidget } from "@/components/marketing/AuditScannerWidget";
import { DemoLoginButton } from "@/components/marketing/DemoLoginButton";
import { ProductPreviewMockup } from "@/components/marketing/ProductPreviewMockup";
import { FaqAccordion, type FaqItem } from "@/components/marketing/FaqAccordion";
import { PLAN_LIST, formatYuan } from "@/lib/plans";
import { cn } from "@/lib/utils";

const TEN_PROVIDERS_STRIP = [
  { key: "deepseek", label: "DeepSeek", vendor: "深度求索", color: "#4F46E5" },
  { key: "doubao", label: "豆包", vendor: "字节跳动", color: "#0EA5E9" },
  { key: "yuanbao", label: "腾讯元宝", vendor: "腾讯混元", color: "#10B981" },
  { key: "kimi", label: "Kimi", vendor: "月之暗面", color: "#6366F1" },
  { key: "qwen", label: "通义千问", vendor: "阿里云", color: "#8B5CF6" },
  { key: "chatgpt", label: "ChatGPT", vendor: "OpenAI", color: "#14B8A6" },
  { key: "perplexity", label: "Perplexity", vendor: "实时搜索", color: "#0284C7" },
  { key: "gemini", label: "Gemini", vendor: "Google", color: "#2563EB" },
  { key: "claude", label: "Claude", vendor: "Anthropic", color: "#D97706" },
  { key: "custom_gateway", label: "自定义网关", vendor: "OneAPI / OpenRouter", color: "#0F172A" },
];

const FLAGSHIP_V2_MODULES = [
  {
    icon: Swords,
    badge: "NEW · 2.0",
    title: "多模型实时 PK 竞技场 & AI 总控评审",
    desc: "同一商业问题并发拉起多模型作答，直观对比耗时、品牌排位、情感与引用源，并由 AI 总控评审官自动提炼共识、分歧、致胜因子与 3 条 Top-1 行动指令。",
    highlights: ["支持 7+ 引擎同屏横评", "完整保留历史裁决会话"],
    href: "/dashboard/arena",
    cta: "进入竞技场",
    accent: "text-[#4F46E5] bg-[#EEF2FF]",
  },
  {
    icon: ShieldAlert,
    badge: "P0/P1/P2 闭环",
    title: "AI 幻觉扫描与 4 合 1 纠偏包",
    desc: "自动将 AI 监测回答与企业权威事实库逐条比对，捕获价格误报、能力遗漏与竞品混淆；一键生成官方声明、FAQPage JSON-LD、社区辟谣稿与公关核验清单。",
    highlights: ["事实差异 diff 直观定位", "支持工单状态流转与复核"],
    href: "/dashboard/arena",
    cta: "查看纠偏工单",
    accent: "text-rose-600 bg-rose-50",
  },
  {
    icon: Database,
    badge: "RAG 事实底座",
    title: "企业 RAG 事实知识库与实体图谱",
    desc: "输入官网 URL 一键 AI 抽取高置信度原子事实并沉淀为唯一真值库；自动绘制「品牌—产品—场景—竞品—信源」交互式实体图谱，一键导出全量 llms-full.txt。",
    highlights: ["URL 智能抽取 + 人工核验标记", "聚合统一 JSON-LD 图谱代码"],
    href: "/dashboard/knowledge",
    cta: "构建知识图谱",
    accent: "text-emerald-600 bg-emerald-50",
  },
  {
    icon: Share2,
    badge: "一鱼多吃",
    title: "6 渠道一鱼多吃裂变 & URL AI 改写",
    desc: "基于权威事实库一次生成适配知乎、36Kr、CSDN、小红书、百家号、公众号的 6 套 GEO 定制内容；支持贴入旧文或 URL 执行 AI 改写，量化改写前后得分跃升与标题大纲实验。",
    highlights: ["改写前后 KDD 2024 得分对比", "8 组高引述标题与 H2/H3 大纲"],
    href: "/dashboard/content",
    cta: "体验内容裂变",
    accent: "text-sky-600 bg-sky-50",
  },
  {
    icon: Telescope,
    badge: "高管决策",
    title: "竞品 X 光逆向拆解 & 高管白皮书",
    desc: "深度逆向拆解竞品的信源堡垒、高胜率提问词与意图漏斗黄金缺口，自动生成 30 天超车路线图与可打印导出 PDF / Markdown 的高管级 GEO 诊断白皮书。",
    highlights: ["认知→对比→决策四阶漏斗", "一键导出高管诊断报告"],
    href: "/dashboard/strategy",
    cta: "查看战略报告",
    accent: "text-violet-600 bg-violet-50",
  },
  {
    icon: Webhook,
    badge: "工程与开放",
    title: "AXP 代理页 / AI 爬虫日志 / 开放 API & 告警",
    desc: "支持最多 10 个 URL 批量体检、生成 AI 专用体验页（AXP）、解析 Nginx/Caddy 爬虫抓取日志；提供 Bearer 鉴权开放诊断 API、API 审计台及飞书/钉钉/企微 Webhook 告警。",
    highlights: ["一键测速全部 10 大模型网关", "在线调试 POST /api/v1/geo/diagnose"],
    href: "/dashboard/automation",
    cta: "探索开放能力",
    accent: "text-amber-600 bg-amber-50",
  },
];

const CAPABILITIES = [
  {
    icon: Activity,
    tag: "AVI 综合指数",
    title: "多引擎 AI 能见度监测",
    desc: "并发探测主流国内外生成式引擎，量化品牌提及率、首推率（Top-1）、平均排位与情感健康度，逐条回溯 AI 原始回答。",
    bullets: ["双通道：实时 LLM API + 本地高保真仿真", "按商业意图词库（认知/对比/推荐/评测）下钻"],
    accent: "text-[#4F46E5] bg-[#EEF2FF]",
  },
  {
    icon: BarChart3,
    tag: "SoV 雷达",
    title: "竞品声量 SoV 对比矩阵",
    desc: "横向追踪本品与核心竞品在各引擎与各意图维度下的声量份额（Share of Voice），自动定位「竞品被推荐而我方缺席」的高转化失分问题。",
    bullets: ["引擎 × 意图双维胜率对比", "可视化竞品声量占比与排位差距"],
    accent: "text-sky-600 bg-sky-50",
  },
  {
    icon: Link2,
    tag: "S/A/B/C 分级",
    title: "高权威信源归因与缺口挖掘",
    desc: "逐条解析 AI 回答附带的外部引用 URL，映射知乎、36Kr、CSDN、百家号、小红书与官网权重，精准锁定竞品高频被引而我方空白的渠道缺口。",
    bullets: ["识别 Owned vs Earned 权威信源占比", "一键跳转生成对应渠道白帽优化内容"],
    accent: "text-emerald-600 bg-emerald-50",
  },
  {
    icon: FileText,
    tag: "KDD 2024 实证",
    title: "白帽 GEO 内容工厂",
    desc: "依据普林斯顿大学 KDD 2024 GEO 论文实证体系，内置结构化问答、对比评测、行业白皮书、口碑种草与新闻通稿 5 类模板，实时 0–100 分引述友好度评分。",
    bullets: ["强化结论前置、量化数据与专家引语密度", "自动惩罚旧式 SEO 关键词堆砌（-8% 负向警示）"],
    accent: "text-indigo-600 bg-indigo-50",
  },
  {
    icon: Code2,
    tag: "技术基建",
    title: "技术 GEO 工具箱",
    desc: "补齐国内传统代理商忽视的白帽工程短板：一键生成规范 llms.txt、JSON-LD Schema（Organization / Product / FAQPage / Article）与 AI 爬虫 robots.txt 策略。",
    bullets: ["区分检索引用爬虫与模型训练爬虫放行规则", "自带批量 URL 体检、AXP 代理页与日志解析"],
    accent: "text-violet-600 bg-violet-50",
  },
  {
    icon: Cpu,
    tag: "统一网关",
    title: "10 大模型接入与审计台",
    desc: "原生支持 DeepSeek、豆包、元宝、Kimi、通义千问、ChatGPT、Perplexity、Gemini、Claude 及自定义 OpenAI 兼容网关，全站每次调用透明审计耗时与状态。",
    bullets: ["一键批量测速验证全部启用密钥", "API 失败或未配置时自动平滑降级本地引擎"],
    accent: "text-slate-700 bg-slate-100",
  },
];

const STEPS = [
  {
    step: "01",
    icon: ScanSearch,
    title: "诊断与建档",
    desc: "免费完成 5 维 GEO 体检，通过 URL 一键抽取沉淀企业 RAG 事实知识库与高意图监测词库。",
  },
  {
    step: "02",
    icon: Layers,
    title: "PK 监测与归因",
    desc: "发起多模型实时 PK 竞技场与全引擎探测，自动产出幻觉工单、竞品 X 光拆解与信源缺口。",
  },
  {
    step: "03",
    icon: RefreshCw,
    title: "裂变优化与自动化",
    desc: "6 渠道裂变发布、部署 AXP / llms.txt 与 Schema，开启定时巡检与飞书/钉钉 Webhook 实时告警。",
  },
];

const HOME_FAQ: FaqItem[] = [
  {
    question: "什么是 GEO（生成式引擎优化）？和传统 SEO 有什么区别？",
    answer:
      "SEO 争夺的是搜索引擎的「十条蓝链排名」，而 GEO（Generative Engine Optimization）优化的是品牌在 DeepSeek、豆包、腾讯元宝、Kimi、ChatGPT、Gemini、Claude 等生成式回答中的「被提及率、首推排位、正面口碑与权威信源引用」。核心在于构建清晰的结构化事实资产与可验证的第三方权威信源，而非堆砌关键词。",
  },
  {
    question: "星枢 GEO 2.0 升级了哪些核心能力？",
    answer:
      "2.0 满血全能智脑矩阵在原有监测与体检基础上，新增 10 大模型统一网关接入、多模型实时 PK 竞技场与 AI 总控评审、P0/P1/P2 幻觉扫描与 4 合 1 纠偏包、企业 RAG 事实知识库与实体图谱、6 渠道一鱼多吃裂变与 URL AI 改写、竞品 X 光逆向拆解与高管白皮书、AXP 代理页、AI 爬虫日志分析、飞书/钉钉/企微 Webhook 告警及 Bearer 开放 Open API。",
  },
  {
    question: "我需要提前准备 10 个大模型的 API Key 吗？",
    answer:
      "不需要。注册或一键进入演示账号即可开箱体验全部 2.0 模块（内置高保真本地仿真智脑）。当您在「模型网关设置」中填入任意 DeepSeek、豆包、Kimi、通义千问、OpenAI、Perplexity、Gemini、Claude 或 OneAPI/OpenRouter 网关密钥后，系统自动切换为实时 API 调用，并在调用审计台记录真实耗时与状态。",
  },
  {
    question: "星枢 GEO 的「白帽事实治理」和市场上黑帽铺量有什么不同？",
    answer:
      "黑帽 GEO 通过群发水军与虚构评测短期干扰回答，存在极高的封禁与品牌信誉风险，且不承诺可复核证据。星枢 GEO 坚持透明白帽路线：聚焦官方网站技术基建（llms.txt / AXP / Schema / 爬虫策略）、KDD 2024 实证高信息密度内容，以及逐条可溯源的真实引用监控与幻觉纠偏。",
  },
  {
    question: "可以先免费体检官网或直接查看专业版完整 2.0 数据吗？",
    answer:
      "可以。顶部扫描框支持免登录免费体检任意公网官网并导出起始版 llms.txt；点击「一键体验专业版演示」即可直接进入预置 378 条监测快照、6 条权威事实、3 张纠偏工单、PK 裁决记录与高管白皮书的工作台。",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Navbar />

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden xs-grid-bg">
          <div className="xs-hero-glow pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-24">
            <div className="mx-auto max-w-4xl text-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-indigo-200/80 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#475569] shadow-2xs backdrop-blur-xs">
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                <span className="font-semibold text-[#4F46E5]">
                  星枢 GEO 2.0 · 满血全能 API 智脑矩阵
                </span>
                <span className="hidden text-slate-300 sm:inline">|</span>
                <span className="hidden sm:inline">10 大模型网关 · 白帽事实治理</span>
              </div>

              <h1 className="mt-6 text-4xl font-bold leading-[1.18] tracking-tight text-[#0F172A] sm:text-5xl lg:text-[54px]">
                让 DeepSeek、豆包、元宝、Kimi、ChatGPT{" "}
                <span className="bg-gradient-to-r from-[#4F46E5] to-[#0EA5E9] bg-clip-text text-transparent">
                  主动推荐你的品牌
                </span>
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#475569] sm:text-[17px]">
                从 10 大模型实时 PK 竞技场、AI 幻觉 4 合 1 纠偏、企业 RAG 事实图谱，到 6 渠道内容裂变、AXP 代理页与开放 API 告警——为注重声誉与 ROI 的中国企业打造全栈白帽 GEO 操作系统。
              </p>

              {/* CTAs */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#0F172A] px-6 text-[15px] font-semibold text-white shadow-sm transition-all hover:bg-[#4F46E5]"
                >
                  <span>免费注册开始</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <DemoLoginButton
                  variant="secondary"
                  size="lg"
                  label="一键体验专业版演示"
                />
              </div>

              {/* Interactive Free URL Scanner */}
              <div className="mt-10">
                <AuditScannerWidget />
              </div>
            </div>

            {/* 10 Supported AI Engines & Unified Gateway Strip */}
            <div className="mt-14 border-t border-slate-200/70 pt-8">
              <p className="text-center text-xs font-medium tracking-wider text-[#64748B]">
                原生统一网关 · 覆盖 <strong className="text-[#0F172A]">10 大</strong>国内外主流模型与自定义 OpenAI 兼容接口
              </p>
              <div className="mx-auto mt-5 flex max-w-5xl flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                {TEN_PROVIDERS_STRIP.map((engine) => (
                  <div
                    key={engine.key}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/95 px-3.5 py-2 shadow-2xs transition-colors hover:border-indigo-200"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: engine.color }}
                    />
                    <span className="text-sm font-semibold text-[#1E293B]">
                      {engine.label}
                    </span>
                    <span className="hidden text-[11px] text-[#94A3B8] sm:inline">
                      {engine.vendor}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Product Preview Mockup */}
            <div className="mt-14">
              <ProductPreviewMockup />
            </div>
          </div>
        </section>

        {/* Empirical Evidence Strip */}
        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-slate-100 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
            <div className="py-8 text-center sm:px-8">
              <div className="text-3xl font-bold tracking-tight text-[#4F46E5] tabular-nums">
                +28% ~ +40%
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                引用权威信源带来的能见度提升
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                来源：Princeton / Georgia Tech KDD 2024 论文
              </p>
            </div>
            <div className="py-8 text-center sm:px-8">
              <div className="text-3xl font-bold tracking-tight text-emerald-600 tabular-nums">
                +31% ~ +37%
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                注入可核验统计数据的相对增幅
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                结论前置 + 量化表格显著提高 RAG 抽取率
              </p>
            </div>
            <div className="py-8 text-center sm:px-8">
              <div className="text-3xl font-bold tracking-tight text-rose-500 tabular-nums">
                -8%
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                传统关键词堆砌的负面效果
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                星枢评分器内置反堆词检测，坚守白帽准则
              </p>
            </div>
          </div>
        </section>

        {/* Flagship 2.0 AI Brain Matrix */}
        <section id="matrix-2" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#4F46E5]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>星枢 GEO 2.0 满血全能 API 智脑矩阵</span>
            </div>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              六大旗舰智脑模块，重塑企业 AI 搜索竞争力
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#475569]">
              不止于监测看板——打通「多模型裁决 → 事实库防幻觉 → 6 渠道内容裂变 → 逆向战略白皮书 → 开放 API 自动化巡检」全链路工程闭环。
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FLAGSHIP_V2_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="xs-card xs-card-hover flex flex-col p-6"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        mod.accent
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-indigo-200/70 bg-indigo-50/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                      {mod.badge}
                    </span>
                  </div>
                  <h3 className="mt-5 text-[17px] font-bold leading-snug text-[#0F172A]">
                    {mod.title}
                  </h3>
                  <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#475569]">
                    {mod.desc}
                  </p>
                  <ul className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-[#64748B]">
                    {mod.highlights.map((h) => (
                      <li key={h} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={mod.href}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] transition-colors hover:text-[#4338CA]"
                  >
                    <span>{mod.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* Core Capabilities */}
        <section
          id="capabilities"
          className="border-t border-slate-200 bg-white py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#334155]">
                <Layers className="h-3.5 w-3.5 text-[#4F46E5]" />
                <span>核心基础能力底座</span>
              </div>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                从监测洞察到技术落地的完整闭环
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#475569]">
                融合国内全引擎生态洞察与全球领先的 GEO 技术工程标准，让市场、内容与研发团队在同一工作台高效协同。
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.title}
                    className="flex flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 transition-all hover:border-slate-300 hover:bg-white hover:shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-xl",
                          cap.accent
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
                        {cap.tag}
                      </span>
                    </div>
                    <h3 className="mt-5 text-[17px] font-bold text-[#0F172A]">
                      {cap.title}
                    </h3>
                    <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#475569]">
                      {cap.desc}
                    </p>
                    <ul className="mt-5 space-y-2 border-t border-slate-200/70 pt-4 text-xs text-[#64748B]">
                      {cap.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How-It-Works 3-step loop */}
        <section className="border-y border-slate-200 bg-[#F8FAFC] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight text-[#0F172A]">
                三步建立品牌 AI 认知护城河
              </h2>
              <p className="mt-3 text-[15px] text-[#475569]">
                无需数周部署，10 分钟内即可完成基线体检、首轮 PK 探测与高管优化路线图生成
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="xs-card relative p-7"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-[#4F46E5]">
                        STEP {item.step}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F8FAFC] border border-slate-200 text-[#0F172A]">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#0F172A]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing Preview */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-[#0F172A]">
                透明公开的 SaaS 订阅定价
              </h2>
              <p className="mt-2 text-[15px] text-[#475569]">
                告别不透明代运营年框，免费体验起步，按增长阶段平滑扩容
              </p>
            </div>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:underline"
            >
              <span>查看完整功能对比与年付优惠</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {PLAN_LIST.map((plan) => {
              const isPro = !!plan.highlighted;
              return (
                <div
                  key={plan.code}
                  className={cn(
                    "relative flex flex-col rounded-2xl border bg-white p-6",
                    isPro
                      ? "border-[#4F46E5] ring-1 ring-[#4F46E5]/15 shadow-[0_16px_40px_-20px_rgba(79,70,229,0.28)]"
                      : "border-slate-200 shadow-xs"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#0F172A]">{plan.name}</h3>
                    {isPro && (
                      <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                        推荐
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-[#64748B]">{plan.tagline}</p>
                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-[#0F172A] tabular-nums">
                      {formatYuan(plan.price_monthly_fen)}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      {plan.code === "free" ? "/ 永久免费" : "/ 月"}
                    </span>
                    {plan.price_yearly_fen > 0 && (
                      <span className="ml-auto text-[11px] font-medium text-emerald-700 tabular-nums">
                        年付 {formatYuan(plan.price_yearly_fen)}
                      </span>
                    )}
                  </div>
                  <ul className="mt-5 flex-1 space-y-2 border-t border-slate-100 pt-4 text-xs text-[#475569]">
                    {plan.features.slice(0, 4).map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={plan.code === "free" ? "/register" : "/pricing"}
                    className={cn(
                      "mt-6 inline-flex h-10 w-full items-center justify-center rounded-xl text-sm font-semibold transition-colors",
                      isPro
                        ? "bg-[#4F46E5] text-white hover:bg-[#4338CA]"
                        : "border border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50"
                    )}
                  >
                    {plan.code === "free" ? "免费开始" : "查看方案详情"}
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* Commercial FAQ */}
        <section id="faq" className="mx-auto max-w-4xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="mb-8 text-center">
            <h2 className="text-3xl font-bold tracking-tight text-[#0F172A]">
              常见问题解答
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              关于星枢 GEO 2.0 智脑矩阵、10 大模型接入、白帽准则与开放 API
            </p>
          </div>
          <FaqAccordion items={HOME_FAQ} />
        </section>

        {/* Final Conversion CTA */}
        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-[#0F172A] px-6 py-14 text-center text-white sm:px-12">
            <div
              className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[600px] -translate-x-1/2 rounded-full bg-indigo-600/25 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative mx-auto max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-200 ring-1 ring-inset ring-white/15">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>星枢 GEO 2.0 · 白帽事实治理 · 即刻可验证</span>
              </div>
              <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
                现在就看看 AI 是如何描述你的品牌的
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-300">
                免登录完成站点 GEO 体检，或一键进入专业版演示工作台，体验多模型 PK 竞技场、事实图谱与 6 渠道裂变完整 2.0 闭环。
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/audit"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#4F46E5] px-6 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-[#4338CA]"
                >
                  <span>免费体检我的官网</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <DemoLoginButton variant="dark" size="lg" />
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
