import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "geo.sqlite");

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  plan_code TEXT NOT NULL DEFAULT 'free' CHECK (plan_code IN ('free', 'pro', 'enterprise')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  status TEXT NOT NULL DEFAULT 'active',
  prompt_limit INTEGER NOT NULL DEFAULT 5,
  probe_limit INTEGER NOT NULL DEFAULT 20,
  content_limit INTEGER NOT NULL DEFAULT 3,
  probes_used INTEGER NOT NULL DEFAULT 0,
  contents_used INTEGER NOT NULL DEFAULT 0,
  current_period_end TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('free', 'pro', 'enterprise')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  amount_fen INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('wechat', 'alipay', 'card')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  paid_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  domain TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  competitors_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL,
  query_text TEXT NOT NULL,
  intent_type TEXT NOT NULL DEFAULT 'recommendation' CHECK (intent_type IN ('brand', 'comparison', 'recommendation', 'problem', 'review')),
  category TEXT NOT NULL DEFAULT '通用场景',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS probe_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  engines_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  total_tasks INTEGER NOT NULL DEFAULT 0,
  completed_tasks INTEGER NOT NULL DEFAULT 0,
  visibility_score REAL NOT NULL DEFAULT 0,
  mention_rate REAL NOT NULL DEFAULT 0,
  top1_rate REAL NOT NULL DEFAULT 0,
  sentiment_positive_rate REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS probe_results (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  prompt_id TEXT NOT NULL,
  engine TEXT NOT NULL,
  response_text TEXT NOT NULL,
  brand_mentioned INTEGER NOT NULL DEFAULT 0,
  mention_rank INTEGER,
  sentiment TEXT NOT NULL DEFAULT 'neutral' CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  cited_urls_json TEXT NOT NULL DEFAULT '[]',
  competitor_mentions_json TEXT NOT NULL DEFAULT '[]',
  mode TEXT NOT NULL DEFAULT 'local_sim' CHECK (mode IN ('live_api', 'local_sim')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES probe_runs(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS citations (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  platform_name TEXT NOT NULL,
  authority_tier TEXT NOT NULL DEFAULT 'B' CHECK (authority_tier IN ('S', 'A', 'B', 'C')),
  cite_count INTEGER NOT NULL DEFAULT 0,
  brand_cited_count INTEGER NOT NULL DEFAULT 0,
  competitor_cited_count INTEGER NOT NULL DEFAULT 0,
  sample_url TEXT NOT NULL DEFAULT '',
  last_seen_at TEXT NOT NULL,
  UNIQUE(brand_id, domain),
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS geo_contents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'qa' CHECK (content_type IN ('qa', 'comparison', 'whitepaper', 'review', 'press')),
  target_channel TEXT NOT NULL DEFAULT '官网专栏',
  target_prompt TEXT NOT NULL DEFAULT '',
  body_markdown TEXT NOT NULL DEFAULT '',
  geo_score REAL NOT NULL DEFAULT 0,
  score_breakdown_json TEXT NOT NULL DEFAULT '{}',
  schema_json TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'published')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS site_audits (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  url TEXT NOT NULL,
  overall_score REAL NOT NULL DEFAULT 0,
  scores_json TEXT NOT NULL DEFAULT '{}',
  checks_json TEXT NOT NULL DEFAULT '[]',
  recommendations_json TEXT NOT NULL DEFAULT '[]',
  raw_signals_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS provider_configs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  label TEXT NOT NULL,
  base_url TEXT NOT NULL DEFAULT '',
  api_key TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL DEFAULT '',
  is_enabled INTEGER NOT NULL DEFAULT 0,
  last_tested_at TEXT,
  last_status TEXT,
  UNIQUE(user_id, provider_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- Flagship 2.0 Tables (Backward-compatible IF NOT EXISTS)
-- ============================================================

CREATE TABLE IF NOT EXISTS knowledge_facts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '品牌定位',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL DEFAULT 0.9,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS hallucination_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  probe_result_id TEXT,
  engine TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'P1' CHECK (severity IN ('P0', 'P1', 'P2')),
  claim_text TEXT NOT NULL,
  truth_text TEXT NOT NULL DEFAULT '',
  correction_pack_json TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  FOREIGN KEY (probe_result_id) REFERENCES probe_results(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS arena_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  query_text TEXT NOT NULL,
  engines_json TEXT NOT NULL DEFAULT '[]',
  results_json TEXT NOT NULL DEFAULT '[]',
  judge_analysis_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS strategy_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  report_type TEXT NOT NULL CHECK (report_type IN ('executive', 'competitor_xray', 'funnel')),
  target_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  summary_markdown TEXT NOT NULL DEFAULT '',
  structured_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scheduled_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT NOT NULL,
  name TEXT NOT NULL,
  cron_label TEXT NOT NULL,
  engines_json TEXT NOT NULL DEFAULT '[]',
  alert_threshold REAL NOT NULL DEFAULT 60,
  webhook_url TEXT NOT NULL DEFAULT '',
  webhook_type TEXT NOT NULL DEFAULT 'feishu' CHECK (webhook_type IN ('feishu', 'dingtalk', 'wecom', 'custom')),
  is_active INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  last_status TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS api_call_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  brand_id TEXT,
  feature_key TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  model_name TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'local_sim' CHECK (mode IN ('live_api', 'local_sim')),
  latency_ms INTEGER NOT NULL DEFAULT 0,
  input_chars INTEGER NOT NULL DEFAULT 0,
  output_chars INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'error')),
  error_message TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS workspace_api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  last_used_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_brands_user_id ON brands(user_id);
CREATE INDEX IF NOT EXISTS idx_prompts_brand_id ON prompts(brand_id);
CREATE INDEX IF NOT EXISTS idx_probe_runs_user_id ON probe_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_probe_runs_brand_id ON probe_runs(brand_id);
CREATE INDEX IF NOT EXISTS idx_probe_results_run_id ON probe_results(run_id);
CREATE INDEX IF NOT EXISTS idx_probe_results_brand_id ON probe_results(brand_id);
CREATE INDEX IF NOT EXISTS idx_probe_results_prompt_id ON probe_results(prompt_id);
CREATE INDEX IF NOT EXISTS idx_citations_brand_id ON citations(brand_id);
CREATE INDEX IF NOT EXISTS idx_geo_contents_user_id ON geo_contents(user_id);
CREATE INDEX IF NOT EXISTS idx_geo_contents_brand_id ON geo_contents(brand_id);
CREATE INDEX IF NOT EXISTS idx_site_audits_user_id ON site_audits(user_id);
CREATE INDEX IF NOT EXISTS idx_provider_configs_user_id ON provider_configs(user_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_facts_user_brand ON knowledge_facts(user_id, brand_id);
CREATE INDEX IF NOT EXISTS idx_hallucination_tickets_user_brand ON hallucination_tickets(user_id, brand_id);
CREATE INDEX IF NOT EXISTS idx_hallucination_tickets_status ON hallucination_tickets(status);
CREATE INDEX IF NOT EXISTS idx_arena_sessions_user_brand ON arena_sessions(user_id, brand_id);
CREATE INDEX IF NOT EXISTS idx_strategy_reports_user_brand ON strategy_reports(user_id, brand_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_user_brand ON scheduled_jobs(user_id, brand_id);
CREATE INDEX IF NOT EXISTS idx_api_call_logs_user_created ON api_call_logs(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_api_call_logs_feature ON api_call_logs(feature_key);
CREATE INDEX IF NOT EXISTS idx_workspace_api_keys_user_id ON workspace_api_keys(user_id);
`;

const globalForDb = globalThis as unknown as {
  __xingshuGeoDb?: Database.Database;
  __xingshuGeoDbPath?: string;
};

export function getDbPath(): string {
  return process.env.GEO_DB_PATH || DEFAULT_DB_PATH;
}

export function getDb(): Database.Database {
  const dbPath = getDbPath();
  if (globalForDb.__xingshuGeoDb && globalForDb.__xingshuGeoDbPath === dbPath) {
    return globalForDb.__xingshuGeoDb;
  }

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  db.exec(SCHEMA_SQL);

  globalForDb.__xingshuGeoDb = db;
  globalForDb.__xingshuGeoDbPath = dbPath;

  return db;
}

export function withTransaction<T>(fn: (db: Database.Database) => T): T {
  const db = getDb();
  const tx = db.transaction(() => fn(db));
  return tx();
}

export function closeDb(): void {
  if (globalForDb.__xingshuGeoDb) {
    globalForDb.__xingshuGeoDb.close();
    globalForDb.__xingshuGeoDb = undefined;
    globalForDb.__xingshuGeoDbPath = undefined;
  }
}
