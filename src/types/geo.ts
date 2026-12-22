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
  | "perplexity"
  | "gemini"
  | "claude"
  | "custom_gateway";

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

// ============================================================
// Flagship 2.0 Types (满血全能 API 智脑矩阵)
// ============================================================

export type HallucinationSeverity = "P0" | "P1" | "P2";
export type HallucinationStatus = "open" | "in_progress" | "resolved";
export type StrategyReportType = "executive" | "competitor_xray" | "funnel";
export type WebhookType = "feishu" | "dingtalk" | "wecom" | "custom";

export interface KnowledgeFact {
  id: string;
  user_id: string;
  brand_id: string;
  category: string;
  title: string;
  content: string;
  source_url: string;
  confidence: number;
  verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface EntityGraphNode {
  id: string;
  label: string;
  type: "brand" | "category" | "fact" | "competitor" | "source";
  weight: number;
  meta?: string;
}

export interface EntityGraphEdge {
  source: string;
  target: string;
  relation: string;
  strength: number;
}

export interface EntityGraphData {
  brand_id: string;
  brand_name: string;
  nodes: EntityGraphNode[];
  edges: EntityGraphEdge[];
  llms_full_txt: string;
  unified_schema_json: Record<string, unknown>;
  stats: {
    total_facts: number;
    verified_facts: number;
    categories: number;
    avg_confidence: number;
  };
}

export interface CorrectionPack {
  official_clarification: string;
  zhihu_qa: {
    question: string;
    answer_markdown: string;
  };
  faq_schema_json: Record<string, unknown>;
  pr_statement_markdown: string;
  generated_at?: string;
  mode?: ProbeMode;
}

export interface HallucinationTicket {
  id: string;
  user_id: string;
  brand_id: string;
  probe_result_id: string | null;
  engine: EngineKey | string;
  severity: HallucinationSeverity;
  claim_text: string;
  truth_text: string;
  correction_pack: CorrectionPack | null;
  status: HallucinationStatus;
  created_at: string;
  updated_at: string;
}

export interface ArenaEngineResult {
  engine: EngineKey | string;
  label: string;
  provider_key: ProviderKey;
  model_name: string;
  mode: ProbeMode;
  latency_ms: number;
  response_text: string;
  brand_mentioned: boolean;
  mention_rank: number | null;
  sentiment: Sentiment;
  competitor_mentions: CompetitorMention[];
  cited_urls: CitedUrl[];
  error?: string;
}

export interface ArenaJudgeAnalysis {
  winner_engine: string;
  summary: string;
  consensus_points: string[];
  divergences: string[];
  missed_facts: string[];
  sentiment_spread: Record<Sentiment, number>;
  action_items: Array<{
    priority: "high" | "medium" | "low";
    title: string;
    detail: string;
  }>;
  brand_strength_score: number;
}

export interface ArenaSession {
  id: string;
  user_id: string;
  brand_id: string;
  query_text: string;
  engines: string[];
  results: ArenaEngineResult[];
  judge_analysis: ArenaJudgeAnalysis | null;
  created_at: string;
}

export interface StrategyReport {
  id: string;
  user_id: string;
  brand_id: string;
  report_type: StrategyReportType;
  target_name: string;
  title: string;
  summary_markdown: string;
  structured: Record<string, unknown>;
  created_at: string;
}

export interface FunnelStage {
  stage: "awareness" | "consideration" | "comparison" | "decision" | "retention";
  label: string;
  intent_types: IntentType[];
  prompt_count: number;
  result_count: number;
  mention_rate: number;
  top1_rate: number;
  sentiment_positive_rate: number;
  leak_rate: number;
  health: "strong" | "watch" | "critical";
  recommendation: string;
}

export interface FunnelAnalysis {
  brand_id: string;
  brand_name: string;
  overall_health_score: number;
  stages: FunnelStage[];
  top_leak_stage: FunnelStage | null;
  summary: string;
  action_plan: string[];
}

export interface ScheduledJob {
  id: string;
  user_id: string;
  brand_id: string;
  name: string;
  cron_label: string;
  engines: string[];
  alert_threshold: number;
  webhook_url: string;
  webhook_type: WebhookType;
  is_active: boolean;
  last_run_at: string | null;
  last_status: string | null;
  created_at: string;
}

export interface ApiCallLog {
  id: string;
  user_id: string;
  brand_id: string | null;
  feature_key: string;
  provider_key: ProviderKey | string;
  model_name: string;
  mode: ProbeMode;
  latency_ms: number;
  input_chars: number;
  output_chars: number;
  status: "ok" | "error";
  error_message: string | null;
  created_at: string;
}

export interface ApiLogStats {
  total_calls: number;
  live_api_calls: number;
  local_sim_calls: number;
  error_calls: number;
  success_rate: number;
  avg_latency_ms: number;
  total_input_chars: number;
  total_output_chars: number;
  by_feature: Array<{
    feature_key: string;
    calls: number;
    avg_latency_ms: number;
    error_calls: number;
  }>;
  by_provider: Array<{
    provider_key: string;
    calls: number;
    live_calls: number;
    avg_latency_ms: number;
  }>;
}

export interface WorkspaceApiKey {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  last_used_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface BatchAuditItem {
  url: string;
  audit_id: string | null;
  overall_score: number;
  scores: AuditScores | null;
  has_llms_txt: boolean;
  has_robots_txt: boolean;
  json_ld_count: number;
  status: "ok" | "error";
  error?: string;
}

export interface BatchAuditResult {
  items: BatchAuditItem[];
  summary: {
    total: number;
    succeeded: number;
    failed: number;
    avg_score: number;
    best_url: string | null;
    worst_url: string | null;
  };
  matrix: Array<{
    dimension: keyof AuditScores;
    label: string;
    scores_by_url: Record<string, number>;
  }>;
}

export interface AxpPageOutput {
  brand_id: string;
  title: string;
  target_url: string;
  html_snippet: string;
  markdown_mirror: string;
  json_ld_script: string;
  token_estimate: number;
  compression_ratio: number;
  readiness_notes: string[];
}

export interface CrawlerLogAnalysis {
  total_lines: number;
  ai_bot_hits: number;
  search_bot_hits: number;
  other_hits: number;
  unique_paths: number;
  error_4xx_5xx_count: number;
  bots: Array<{
    bot_name: string;
    vendor: string;
    bot_type: "ai_search" | "ai_training" | "search_engine" | "other";
    hits: number;
    share_pct: number;
    status_2xx_rate: number;
  }>;
  top_paths: Array<{
    path: string;
    hits: number;
    ai_hits: number;
  }>;
  hourly_trend: Array<{
    hour: string;
    ai_hits: number;
    other_hits: number;
  }>;
  recommendations: string[];
}

export interface ContentMatrixItem {
  channel: string;
  content_type: ContentType;
  title: string;
  body_markdown: string;
  geo_score: number;
  score_breakdown: ContentScoreBreakdown;
  schema_json: Record<string, unknown> | null;
  angle_note: string;
  content_id?: string;
}

export interface ContentRewriteResult {
  original_score: number;
  rewritten_score: number;
  score_delta: number;
  original_breakdown: ContentScoreBreakdown;
  rewritten_breakdown: ContentScoreBreakdown;
  rewritten_markdown: string;
  changes_summary: string[];
  mode: ProbeMode;
}

export interface TitleLabResult {
  titles: Array<{
    title: string;
    angle: "data_driven" | "comparison" | "how_to" | "authority" | "qa";
    angle_label: string;
    ctr_score: number;
    ai_citation_score: number;
    rationale: string;
  }>;
  best_title: string;
  mode: ProbeMode;
}
