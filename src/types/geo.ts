export type PlanCode = "free" | "pro" | "enterprise";
export type BillingCycle = "monthly" | "yearly";
export type PaymentMethod = "wechat" | "alipay" | "card";
export type OrderStatus = "pending" | "paid" | "cancelled";
export type SubscriptionStatus = "active" | "past_due" | "cancelled" | "trialing";
export type UserRole = "user" | "admin";

export type IntentType =
  | "brand"
  | "comparison"
  | "recommendation"
  | "problem"
  | "review";

export type EngineKey =
  | "deepseek"
  | "doubao"
  | "yuanbao"
  | "kimi"
  | "qwen"
  | "chatgpt"
  | "perplexity";

export type Sentiment = "positive" | "neutral" | "negative";
export type ProbeMode = "live_api" | "local_sim";
export type ProbeRunStatus = "pending" | "running" | "completed" | "failed";
export type AuthorityTier = "S" | "A" | "B" | "C";

export type ContentType =
  | "qa"
  | "comparison"
  | "whitepaper"
  | "review"
  | "press";

export type ContentStatus = "draft" | "ready" | "published";

export type ProviderKey =
  | "deepseek"
  | "doubao"
  | "yuanbao"
  | "kimi"
  | "qwen"
  | "openai"
  | "perplexity";

export interface User {
  id: string;
  email: string;
  name: string;
  company: string;
  role: UserRole;
  created_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan_code: PlanCode;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  prompt_limit: number;
  probe_limit: number;
  content_limit: number;
  probes_used: number;
  contents_used: number;
  current_period_end: string;
  updated_at: string;
}

export interface Order {
  id: string;
  order_no: string;
  user_id: string;
  plan_code: PlanCode;
  billing_cycle: BillingCycle;
  amount_fen: number;
  payment_method: PaymentMethod;
  status: OrderStatus;
  paid_at: string | null;
  created_at: string;
}

export interface CompetitorItem {
  name: string;
  domain?: string;
  aliases?: string[];
}

export interface Brand {
  id: string;
  user_id: string;
  name: string;
  aliases: string[];
  domain: string;
  industry: string;
  description: string;
  competitors: CompetitorItem[];
  created_at: string;
}

export interface PromptItem {
  id: string;
  brand_id: string;
  query_text: string;
  intent_type: IntentType;
  category: string;
  is_active: boolean;
  created_at: string;
}

export interface ProbeRun {
  id: string;
  user_id: string;
  brand_id: string;
  engines: EngineKey[];
  status: ProbeRunStatus;
  total_tasks: number;
  completed_tasks: number;
  visibility_score: number;
  mention_rate: number;
  top1_rate: number;
  sentiment_positive_rate: number;
  created_at: string;
  completed_at: string | null;
}

export interface CitedUrl {
  url: string;
  title?: string;
  domain: string;
  platform_name: string;
  authority_tier: AuthorityTier;
}

export interface CompetitorMention {
  name: string;
  mentioned: boolean;
  rank: number | null;
  sentiment: Sentiment;
}

export interface ProbeResult {
  id: string;
  run_id: string;
  brand_id: string;
  prompt_id: string;
  query_text?: string;
  intent_type?: IntentType;
  engine: EngineKey;
  response_text: string;
  brand_mentioned: boolean;
  mention_rank: number | null;
  sentiment: Sentiment;
  cited_urls: CitedUrl[];
  competitor_mentions: CompetitorMention[];
  mode: ProbeMode;
  created_at: string;
}

export interface Citation {
  id: string;
  brand_id: string;
  domain: string;
  platform_name: string;
  authority_tier: AuthorityTier;
  cite_count: number;
  brand_cited_count: number;
  competitor_cited_count: number;
  sample_url: string;
  last_seen_at: string;
}

export interface ContentScoreBreakdown {
  structure: number;
  authority_signals: number;
  entity_density: number;
  answer_directness: number;
  citation_readiness: number;
  freshness_and_data: number;
}

export interface GeoContent {
  id: string;
  user_id: string;
  brand_id: string;
  title: string;
  content_type: ContentType;
  target_channel: string;
  target_prompt: string;
  body_markdown: string;
  geo_score: number;
  score_breakdown: ContentScoreBreakdown;
  schema_json: Record<string, unknown> | null;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface AuditScores {
  crawlability: number;
  structured_data: number;
  content_authority: number;
  technical_geo: number;
  entity_clarity: number;
}

export interface AuditCheck {
  id: string;
  category: keyof AuditScores;
  label: string;
  status: "pass" | "warn" | "fail";
  value: string;
  detail: string;
  weight: number;
}

export interface AuditRecommendation {
  priority: "high" | "medium" | "low";
  title: string;
  impact: string;
  action: string;
  category: keyof AuditScores;
}

export interface SiteAudit {
  id: string;
  user_id: string | null;
  url: string;
  overall_score: number;
  scores: AuditScores;
  checks: AuditCheck[];
  recommendations: AuditRecommendation[];
  raw_signals: Record<string, unknown>;
  created_at: string;
}

export interface ProviderConfig {
  id: string;
  user_id: string;
  provider_key: ProviderKey;
  label: string;
  base_url: string;
  api_key_masked: string;
  has_api_key: boolean;
  model_name: string;
  is_enabled: boolean;
  last_tested_at: string | null;
  last_status: string | null;
}

export interface PlanDefinition {
  code: PlanCode;
  name: string;
  tagline: string;
  price_monthly_fen: number;
  price_yearly_fen: number;
  prompt_limit: number;
  probe_limit: number;
  content_limit: number;
  engines_allowed: EngineKey[];
  features: string[];
  highlighted?: boolean;
  badge?: string;
}

export interface DashboardOverview {
  brand: Brand | null;
  latest_run: ProbeRun | null;
  kpis: {
    visibility_score: number;
    visibility_delta: number;
    mention_rate: number;
    mention_rate_delta: number;
    top1_rate: number;
    top1_rate_delta: number;
    sentiment_positive_rate: number;
    sentiment_delta: number;
    total_citations: number;
    total_contents: number;
  };
  trend: Array<{
    date: string;
    visibility_score: number;
    mention_rate: number;
    top1_rate: number;
    sentiment_positive_rate: number;
  }>;
  engine_breakdown: Array<{
    engine: EngineKey;
    label: string;
    visibility_score: number;
    mention_rate: number;
    top1_rate: number;
    avg_rank: number | null;
    sentiment_positive_rate: number;
    total_results: number;
  }>;
  competitor_sov: Array<{
    name: string;
    is_self: boolean;
    mention_count: number;
    mention_rate: number;
    sov_share: number;
    avg_rank: number | null;
  }>;
  top_citations: Citation[];
  recent_results: ProbeResult[];
  alerts: Array<{
    id: string;
    severity: "high" | "medium" | "low";
    title: string;
    description: string;
    engine?: EngineKey;
    created_at: string;
  }>;
}

export interface ApiErrorResponse {
  error: string;
  code?: string;
  details?: unknown;
}
