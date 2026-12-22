import type { EngineKey, PlanCode, PlanDefinition, ProviderKey } from "@/types/geo";

export interface DefaultProviderMeta {
  provider_key: ProviderKey;
  label: string;
  base_url: string;
  model_name: string;
  vendor?: string;
  region?: "cn" | "global" | "custom";
}

export const DEFAULT_PROVIDERS: DefaultProviderMeta[] = [
  {
    provider_key: "deepseek",
    label: "DeepSeek",
    base_url: "https://api.deepseek.com/v1",
    model_name: "deepseek-chat",
    vendor: "深度求索",
    region: "cn",
  },
  {
    provider_key: "doubao",
    label: "豆包 (火山方舟)",
    base_url: "https://ark.cn-beijing.volces.com/api/v3",
    model_name: "doubao-pro-32k",
    vendor: "字节跳动",
    region: "cn",
  },
  {
    provider_key: "yuanbao",
    label: "腾讯元宝 (混元)",
    base_url: "https://api.hunyuan.cloud.tencent.com/v1",
    model_name: "hunyuan-turbo",
    vendor: "腾讯",
    region: "cn",
  },
  {
    provider_key: "kimi",
    label: "Kimi (月之暗面)",
    base_url: "https://api.moonshot.cn/v1",
    model_name: "moonshot-v1-8k",
    vendor: "月之暗面",
    region: "cn",
  },
  {
    provider_key: "qwen",
    label: "通义千问 (百炼)",
    base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model_name: "qwen-plus",
    vendor: "阿里云",
    region: "cn",
  },
  {
    provider_key: "openai",
    label: "ChatGPT (OpenAI)",
    base_url: "https://api.openai.com/v1",
    model_name: "gpt-4o-mini",
    vendor: "OpenAI",
    region: "global",
  },
  {
    provider_key: "perplexity",
    label: "Perplexity",
    base_url: "https://api.perplexity.ai",
    model_name: "sonar",
    vendor: "Perplexity AI",
    region: "global",
  },
  {
    provider_key: "gemini",
    label: "Gemini (Google)",
    base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
    model_name: "gemini-2.5-flash",
    vendor: "Google",
    region: "global",
  },
  {
    provider_key: "claude",
    label: "Claude (Anthropic 兼容网关)",
    base_url: "https://api.anthropic.com/v1",
    model_name: "claude-3-7-sonnet-latest",
    vendor: "Anthropic",
    region: "global",
  },
  {
    provider_key: "custom_gateway",
    label: "自定义 OpenAI 兼容网关 (OneAPI / OpenRouter)",
    base_url: "https://openrouter.ai/api/v1",
    model_name: "deepseek/deepseek-chat",
    vendor: "统一网关",
    region: "custom",
  },
];

export const ALL_ENGINES: Array<{
  key: EngineKey;
  label: string;
  shortLabel: string;
  vendor: string;
  region: "cn" | "global";
  color: string;
}> = [
  { key: "deepseek", label: "DeepSeek", shortLabel: "DS", vendor: "深度求索", region: "cn", color: "#4F46E5" },
  { key: "doubao", label: "豆包", shortLabel: "豆包", vendor: "字节跳动", region: "cn", color: "#0EA5E9" },
  { key: "yuanbao", label: "腾讯元宝", shortLabel: "元宝", vendor: "腾讯", region: "cn", color: "#10B981" },
  { key: "kimi", label: "Kimi", shortLabel: "Kimi", vendor: "月之暗面", region: "cn", color: "#6366F1" },
  { key: "qwen", label: "通义千问", shortLabel: "千问", vendor: "阿里云", region: "cn", color: "#8B5CF6" },
  { key: "chatgpt", label: "ChatGPT", shortLabel: "GPT", vendor: "OpenAI", region: "global", color: "#14B8A6" },
  { key: "perplexity", label: "Perplexity", shortLabel: "PPLX", vendor: "Perplexity AI", region: "global", color: "#0284C7" },
];

export const ENGINE_LABEL_MAP: Record<EngineKey, string> = ALL_ENGINES.reduce(
  (acc, e) => {
    acc[e.key] = e.label;
    return acc;
  },
  {} as Record<EngineKey, string>
);

export const PLANS: Record<PlanCode, PlanDefinition> = {
  free: {
    code: "free",
    name: "免费体验版",
    tagline: "快速诊断站点 GEO 现状，体验 AI 可见度基础监测",
    price_monthly_fen: 0,
    price_yearly_fen: 0,
    prompt_limit: 5,
    probe_limit: 20,
    content_limit: 3,
    engines_allowed: ["deepseek", "doubao", "qwen"],
    features: [
      "1 个品牌档案管理",
      "最多 5 条监测提示词",
      "每月 20 次 AI 探测任务",
      "每月 3 篇 GEO 内容生成与评分",
      "覆盖 DeepSeek / 豆包 / 通义千问",
      "基础站点 GEO 体检与 llms.txt 预览",
    ],
  },
  pro: {
    code: "pro",
    name: "专业增长版",
    tagline: "适合成长型 SaaS 与品牌市场团队，全网引擎持续追赶竞品",
    price_monthly_fen: 29900,
    price_yearly_fen: 299000,
    prompt_limit: 50,
    probe_limit: 500,
    content_limit: 50,
    engines_allowed: [
      "deepseek",
      "doubao",
      "yuanbao",
      "kimi",
      "qwen",
      "chatgpt",
      "perplexity",
    ],
    highlighted: true,
    badge: "最受欢迎",
    features: [
      "最多 5 个品牌档案 + 竞品矩阵追踪",
      "最多 50 条高意图商业提示词",
      "每月 500 次全引擎 AI 探测任务",
      "每月 50 篇多渠道 GEO 内容与 Schema 生成",
      "覆盖全部 7 大国内外 AI 搜索引擎",
      "信源引用分析 + 竞品声量 SoV 雷达",
      "自定义 LLM API Key 接入真实探测",
      "可下载电子账单与发票凭证",
    ],
  },
  enterprise: {
    code: "enterprise",
    name: "企业旗舰版",
    tagline: "面向多品牌集团、大型 B2B 与 GEO 服务商的规模化平台",
    price_monthly_fen: 99900,
    price_yearly_fen: 999000,
    prompt_limit: 300,
    probe_limit: 3000,
    content_limit: 99999,
    engines_allowed: [
      "deepseek",
      "doubao",
      "yuanbao",
      "kimi",
      "qwen",
      "chatgpt",
      "perplexity",
    ],
    badge: "无限内容",
    features: [
      "不限品牌档案与竞品追踪数量",
      "最多 300 条行业级提示词库",
      "每月 3,000 次高频并发探测任务",
      "不限量 GEO 内容生成、改写与评分",
      "全部 7 大 AI 引擎 + 幻觉/负面实时预警",
      "全量信源权重分级（S/A/B/C）与导出",
      "专属 API 接入与企业级技术支持",
      "定制季度 GEO 增长策略报告",
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [
  PLANS.free,
  PLANS.pro,
  PLANS.enterprise,
];

export function getPlanPriceFen(
  planCode: PlanCode,
  cycle: "monthly" | "yearly"
): number {
  const plan = PLANS[planCode];
  return cycle === "yearly" ? plan.price_yearly_fen : plan.price_monthly_fen;
}

export function formatYuan(amountFen: number): string {
  if (amountFen === 0) return "¥0";
  const yuan = amountFen / 100;
  return Number.isInteger(yuan) ? `¥${yuan.toLocaleString("zh-CN")}` : `¥${yuan.toFixed(2)}`;
}
