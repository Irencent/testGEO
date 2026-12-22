import type {
  AuthorityTier,
  ContentStatus,
  ContentType,
  HallucinationSeverity,
  HallucinationStatus,
  IntentType,
  PlanCode,
  ProviderKey,
  Sentiment,
  WebhookType,
} from "@/types/geo";

export const INTENT_LABELS: Record<IntentType, string> = {
  brand: "品牌认知",
  comparison: "选型对比",
  recommendation: "行业推荐",
  problem: "问题解决",
  review: "口碑评测",
};

export const INTENT_BADGE_STYLES: Record<IntentType, string> = {
  brand: "bg-indigo-50 text-indigo-700 border-indigo-200",
  comparison: "bg-sky-50 text-sky-700 border-sky-200",
  recommendation: "bg-emerald-50 text-emerald-700 border-emerald-200",
  problem: "bg-amber-50 text-amber-700 border-amber-200",
  review: "bg-violet-50 text-violet-700 border-violet-200",
};

export const SENTIMENT_LABELS: Record<Sentiment, string> = {
  positive: "正面",
  neutral: "中性",
  negative: "负面",
};

export const SENTIMENT_STYLES: Record<Sentiment, string> = {
  positive: "bg-emerald-50 text-emerald-700 border-emerald-200",
  neutral: "bg-slate-100 text-slate-600 border-slate-200",
  negative: "bg-rose-50 text-rose-700 border-rose-200",
};

export const CONTENT_TYPE_OPTIONS: Array<{
  value: ContentType;
  label: string;
  desc: string;
  defaultChannel: string;
}> = [
  {
    value: "qa",
    label: "知乎深度问答",
    desc: "结论前置 + 量化对比，适配 DeepSeek / 知乎 / Kimi",
    defaultChannel: "知乎",
  },
  {
    value: "comparison",
    label: "对比评测",
    desc: "客观多维矩阵对比，诚实列出适用边界",
    defaultChannel: "36Kr",
  },
  {
    value: "whitepaper",
    label: "权威白皮书",
    desc: "行业基准数据 + 方法论 + 权威出处引用",
    defaultChannel: "官网文档",
  },
  {
    value: "review",
    label: "口碑种草评测",
    desc: "真实场景体验与选型避坑建议",
    defaultChannel: "CSDN",
  },
  {
    value: "press",
    label: "新闻通稿",
    desc: "标准新闻五要素 + 事实核验声明",
    defaultChannel: "百家号",
  },
];

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  qa: "知乎深度问答",
  comparison: "对比评测",
  whitepaper: "权威白皮书",
  review: "口碑种草评测",
  press: "新闻通稿",
};

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "草稿",
  ready: "待发布",
  published: "已发布",
};

export const CONTENT_STATUS_STYLES: Record<ContentStatus, string> = {
  draft: "bg-slate-100 text-slate-600 border-slate-200",
  ready: "bg-amber-50 text-amber-700 border-amber-200",
  published: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export const TARGET_CHANNELS = [
  "知乎",
  "36Kr",
  "CSDN",
  "微信公众号",
  "百家号",
  "今日头条",
  "官网文档",
  "行业媒体",
];

export const TIER_STYLES: Record<AuthorityTier, string> = {
  S: "bg-indigo-600 text-white border-indigo-600",
  A: "bg-sky-50 text-sky-700 border-sky-200",
  B: "bg-emerald-50 text-emerald-700 border-emerald-200",
  C: "bg-slate-100 text-slate-600 border-slate-200",
};

export const TIER_DESC: Record<AuthorityTier, string> = {
  S: "顶级权威源",
  A: "核心行业媒体",
  B: "垂直社区/博客",
  C: "一般外部信源",
};

export const PLAN_SHORT_LABELS: Record<PlanCode, string> = {
  free: "免费版",
  pro: "专业版",
  enterprise: "企业旗舰版",
};

export const PLAN_BADGE_STYLES: Record<PlanCode, string> = {
  free: "bg-slate-100 text-slate-700 border-slate-200",
  pro: "bg-indigo-50 text-indigo-700 border-indigo-200",
  enterprise: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export const SCORE_DIMENSION_META = [
  {
    key: "structure" as const,
    label: "结构层级与可读性",
    hint: "Fluency · KDD 2024 +28%",
  },
  {
    key: "authority_signals" as const,
    label: "权威引用与专家观点",
    hint: "Cite & Quote · KDD 2024 +40%",
  },
  {
    key: "entity_density" as const,
    label: "品牌实体与概念清晰度",
    hint: "Entity Alignment",
  },
  {
    key: "answer_directness" as const,
    label: "结论前置与问答直达",
    hint: "TL;DR Answer First",
  },
  {
    key: "citation_readiness" as const,
    label: "RAG 可引述片段密度",
    hint: "Citation Readiness",
  },
  {
    key: "freshness_and_data" as const,
    label: "量化数据与时效信号",
    hint: "Statistics · KDD 2024 +37%",
  },
];

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  wechat: "微信支付",
  alipay: "支付宝",
  card: "银行卡测试",
};

// Flagship 2.0 Metadata
export const PROVIDER_META: Record<
  ProviderKey,
  { badge: string; vendor: string; region: "cn" | "global" | "custom"; color: string }
> = {
  deepseek: { badge: "DS", vendor: "深度求索", region: "cn", color: "#4F46E5" },
  doubao: { badge: "豆", vendor: "字节火山引擎", region: "cn", color: "#0EA5E9" },
  yuanbao: { badge: "元", vendor: "腾讯混元", region: "cn", color: "#10B981" },
  kimi: { badge: "K", vendor: "月之暗面", region: "cn", color: "#6366F1" },
  qwen: { badge: "Q", vendor: "阿里云百炼", region: "cn", color: "#8B5CF6" },
  openai: { badge: "G", vendor: "OpenAI", region: "global", color: "#14B8A6" },
  perplexity: { badge: "P", vendor: "Perplexity AI", region: "global", color: "#0284C7" },
  gemini: { badge: "Gm", vendor: "Google Gemini", region: "global", color: "#2563EB" },
  claude: { badge: "C", vendor: "Anthropic Claude", region: "global", color: "#D97706" },
  custom_gateway: { badge: "GW", vendor: "自定义网关", region: "custom", color: "#475569" },
};

export const HALLUCINATION_SEVERITY_STYLES: Record<HallucinationSeverity, string> = {
  P0: "bg-rose-50 text-rose-700 border-rose-200",
  P1: "bg-amber-50 text-amber-700 border-amber-200",
  P2: "bg-sky-50 text-sky-700 border-sky-200",
};

export const HALLUCINATION_SEVERITY_LABELS: Record<HallucinationSeverity, string> = {
  P0: "P0 严重幻觉",
  P1: "P1 中度偏差",
  P2: "P2 轻度瑕疵",
};

export const HALLUCINATION_STATUS_LABELS: Record<HallucinationStatus, string> = {
  open: "待处理",
  in_progress: "纠偏中",
  resolved: "已修复",
};

export const HALLUCINATION_STATUS_STYLES: Record<HallucinationStatus, string> = {
  open: "bg-rose-50 text-rose-700 border-rose-200",
  in_progress: "bg-amber-50 text-amber-700 border-amber-200",
  resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export const WEBHOOK_TYPE_LABELS: Record<WebhookType, string> = {
  feishu: "飞书机器人",
  dingtalk: "钉钉机器人",
  wecom: "企业微信",
  custom: "自定义 Webhook",
};

