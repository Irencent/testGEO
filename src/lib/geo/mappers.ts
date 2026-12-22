import { getDb } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";
import type {
  AuditCheck,
  AuditRecommendation,
  AuditScores,
  Brand,
  CitedUrl,
  CompetitorItem,
  CompetitorMention,
  ContentScoreBreakdown,
  ContentStatus,
  ContentType,
  EngineKey,
  GeoContent,
  IntentType,
  Order,
  ProbeMode,
  ProbeResult,
  ProbeRun,
  ProbeRunStatus,
  PromptItem,
  Sentiment,
  SiteAudit,
} from "@/types/geo";

interface BrandRow {
  id: string;
  user_id: string;
  name: string;
  aliases_json: string;
  domain: string;
  industry: string;
  description: string;
  competitors_json: string;
  created_at: string;
}

export function mapBrandRow(row: BrandRow): Brand {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    aliases: safeJsonParse<string[]>(row.aliases_json, []),
    domain: row.domain,
    industry: row.industry,
    description: row.description,
    competitors: safeJsonParse<CompetitorItem[]>(row.competitors_json, []),
    created_at: row.created_at,
  };
}

export function getUserBrand(userId: string, brandId?: string | null): Brand | null {
  const db = getDb();
  if (brandId) {
    const row = db
      .prepare(
        `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
         FROM brands WHERE id = ? AND user_id = ?`
      )
      .get(brandId, userId) as BrandRow | undefined;
    return row ? mapBrandRow(row) : null;
  }
  const first = db
    .prepare(
      `SELECT id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at
       FROM brands WHERE user_id = ? ORDER BY created_at ASC LIMIT 1`
    )
    .get(userId) as BrandRow | undefined;
  return first ? mapBrandRow(first) : null;
}

export function mapPromptRow(row: {
  id: string;
  brand_id: string;
  query_text: string;
  intent_type: string;
  category: string;
  is_active: number;
  created_at: string;
}): PromptItem {
  return {
    id: row.id,
    brand_id: row.brand_id,
    query_text: row.query_text,
    intent_type: row.intent_type as IntentType,
    category: row.category,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

export function mapProbeRunRow(row: {
  id: string;
  user_id: string;
  brand_id: string;
  engines_json: string;
  status: string;
  total_tasks: number;
  completed_tasks: number;
  visibility_score: number;
  mention_rate: number;
  top1_rate: number;
  sentiment_positive_rate: number;
  created_at: string;
  completed_at: string | null;
}): ProbeRun {
  return {
    id: row.id,
    user_id: row.user_id,
    brand_id: row.brand_id,
    engines: safeJsonParse<EngineKey[]>(row.engines_json, []),
    status: row.status as ProbeRunStatus,
    total_tasks: row.total_tasks,
    completed_tasks: row.completed_tasks,
    visibility_score: Number(row.visibility_score),
    mention_rate: Number(row.mention_rate),
    top1_rate: Number(row.top1_rate),
    sentiment_positive_rate: Number(row.sentiment_positive_rate),
    created_at: row.created_at,
    completed_at: row.completed_at,
  };
}

export function mapProbeResultRow(row: {
  id: string;
  run_id: string;
  brand_id: string;
  prompt_id: string;
  query_text?: string;
  intent_type?: string;
  engine: string;
  response_text: string;
  brand_mentioned: number;
  mention_rank: number | null;
  sentiment: string;
  cited_urls_json: string;
  competitor_mentions_json: string;
  mode: string;
  created_at: string;
}): ProbeResult {
  return {
    id: row.id,
    run_id: row.run_id,
    brand_id: row.brand_id,
    prompt_id: row.prompt_id,
    query_text: row.query_text,
    intent_type: row.intent_type as IntentType | undefined,
    engine: row.engine as EngineKey,
    response_text: row.response_text,
    brand_mentioned: Boolean(row.brand_mentioned),
    mention_rank: row.mention_rank,
    sentiment: row.sentiment as Sentiment,
    cited_urls: safeJsonParse<CitedUrl[]>(row.cited_urls_json, []),
    competitor_mentions: safeJsonParse<CompetitorMention[]>(
      row.competitor_mentions_json,
      []
    ),
    mode: row.mode as ProbeMode,
    created_at: row.created_at,
  };
}

export function mapContentRow(row: {
  id: string;
  user_id: string;
  brand_id: string;
  title: string;
  content_type: string;
  target_channel: string;
  target_prompt: string;
  body_markdown: string;
  geo_score: number;
  score_breakdown_json: string;
  schema_json: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}): GeoContent {
  return {
    id: row.id,
    user_id: row.user_id,
    brand_id: row.brand_id,
    title: row.title,
    content_type: row.content_type as ContentType,
    target_channel: row.target_channel,
    target_prompt: row.target_prompt,
    body_markdown: row.body_markdown,
    geo_score: Number(row.geo_score),
    score_breakdown: safeJsonParse<ContentScoreBreakdown>(
      row.score_breakdown_json,
      {
        structure: 0,
        authority_signals: 0,
        entity_density: 0,
        answer_directness: 0,
        citation_readiness: 0,
        freshness_and_data: 0,
      }
    ),
    schema_json: row.schema_json
      ? safeJsonParse<Record<string, unknown> | null>(row.schema_json, null)
      : null,
    status: row.status as ContentStatus,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapAuditRow(row: {
  id: string;
  user_id: string | null;
  url: string;
  overall_score: number;
  scores_json: string;
  checks_json: string;
  recommendations_json: string;
  raw_signals_json: string;
  created_at: string;
}): SiteAudit {
  return {
    id: row.id,
    user_id: row.user_id,
    url: row.url,
    overall_score: Number(row.overall_score),
    scores: safeJsonParse<AuditScores>(row.scores_json, {
      crawlability: 0,
      structured_data: 0,
      content_authority: 0,
      technical_geo: 0,
      entity_clarity: 0,
    }),
    checks: safeJsonParse<AuditCheck[]>(row.checks_json, []),
    recommendations: safeJsonParse<AuditRecommendation[]>(
      row.recommendations_json,
      []
    ),
    raw_signals: safeJsonParse<Record<string, unknown>>(row.raw_signals_json, {}),
    created_at: row.created_at,
  };
}

export function mapOrderRow(row: Order): Order {
  return {
    ...row,
    amount_fen: Number(row.amount_fen),
  };
}

export function getActiveBrandCount(userId: string): number {
  const db = getDb();
  const row = db
    .prepare(`SELECT COUNT(*) AS cnt FROM brands WHERE user_id = ?`)
    .get(userId) as { cnt: number };
  return row?.cnt ?? 0;
}

export function isMaskedPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const t = value.trim();
  if (!t) return true;
  return t.includes("****") || /^\*+$/.test(t);
}
