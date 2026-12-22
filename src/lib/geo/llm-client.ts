import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { DEFAULT_PROVIDERS } from "@/lib/plans";
import { maskApiKey } from "@/lib/utils";
import type { EngineKey, ProbeMode, ProviderConfig, ProviderKey } from "@/types/geo";

export const ALL_PROVIDER_KEYS: ProviderKey[] = [
  "deepseek",
  "doubao",
  "yuanbao",
  "kimi",
  "qwen",
  "openai",
  "perplexity",
  "gemini",
  "claude",
  "custom_gateway",
];

export interface RawProviderRow {
  id: string;
  user_id: string;
  provider_key: ProviderKey;
  label: string;
  base_url: string;
  api_key: string;
  model_name: string;
  is_enabled: number;
  last_tested_at: string | null;
  last_status: string | null;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionResult {
  ok: boolean;
  content: string;
  latencyMs: number;
  statusCode?: number;
  model?: string;
  error?: string;
}

export interface SmartLlmResult {
  ok: boolean;
  mode: ProbeMode;
  content: string;
  providerKey: ProviderKey | string;
  modelName: string;
  latencyMs: number;
  error?: string;
}

export function engineToProviderKey(engine: EngineKey | string): ProviderKey {
  if (engine === "chatgpt") return "openai";
  if ((ALL_PROVIDER_KEYS as string[]).includes(engine)) {
    return engine as ProviderKey;
  }
  return "custom_gateway";
}

export function ensureAllProvidersForUser(userId: string): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO provider_configs
      (id, user_id, provider_key, label, base_url, api_key, model_name, is_enabled, last_tested_at, last_status)
    VALUES (?, ?, ?, ?, ?, '', ?, 0, NULL, NULL)
  `);
  for (const p of DEFAULT_PROVIDERS) {
    stmt.run(
      `prv_${userId}_${p.provider_key}`,
      userId,
      p.provider_key,
      p.label,
      p.base_url,
      p.model_name
    );
  }
}

export function maskProviderRow(row: RawProviderRow): ProviderConfig {
  const hasKey = Boolean(row.api_key && row.api_key.trim().length > 0);
  return {
    id: row.id,
    user_id: row.user_id,
    provider_key: row.provider_key,
    label: row.label,
    base_url: row.base_url,
    api_key_masked: hasKey ? maskApiKey(row.api_key) : "",
    has_api_key: hasKey,
    model_name: row.model_name,
    is_enabled: Boolean(row.is_enabled),
    last_tested_at: row.last_tested_at,
    last_status: row.last_status,
  };
}

export function getRawProviderConfigs(userId: string): RawProviderRow[] {
  ensureAllProvidersForUser(userId);
  const db = getDb();
  return db
    .prepare(
      `SELECT id, user_id, provider_key, label, base_url, api_key, model_name, is_enabled, last_tested_at, last_status
       FROM provider_configs
       WHERE user_id = ?
       ORDER BY CASE provider_key
         WHEN 'deepseek' THEN 1
         WHEN 'doubao' THEN 2
         WHEN 'yuanbao' THEN 3
         WHEN 'kimi' THEN 4
         WHEN 'qwen' THEN 5
         WHEN 'openai' THEN 6
         WHEN 'perplexity' THEN 7
         WHEN 'gemini' THEN 8
         WHEN 'claude' THEN 9
         WHEN 'custom_gateway' THEN 10
         ELSE 99
       END`
    )
    .all(userId) as RawProviderRow[];
}

export function getEnabledProviderForEngine(
  userId: string,
  engine: EngineKey | string
): RawProviderRow | null {
  const key = engineToProviderKey(engine);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, user_id, provider_key, label, base_url, api_key, model_name, is_enabled, last_tested_at, last_status
       FROM provider_configs
       WHERE user_id = ? AND provider_key = ? AND is_enabled = 1`
    )
    .get(userId, key) as RawProviderRow | undefined;

  if (!row || !row.api_key.trim() || !row.base_url.trim()) return null;
  return row;
}

export function getAnyEnabledProvider(userId: string): RawProviderRow | null {
  const rows = getRawProviderConfigs(userId);
  return (
    rows.find(
      (r) =>
        Boolean(r.is_enabled) &&
        Boolean(r.api_key && r.api_key.trim().length > 0) &&
        Boolean(r.base_url && r.base_url.trim().length > 0)
    ) ?? null
  );
}

export function logApiCall(entry: {
  userId: string;
  brandId?: string | null;
  featureKey: string;
  providerKey: ProviderKey | string;
  modelName?: string;
  mode: ProbeMode;
  latencyMs: number;
  inputChars: number;
  outputChars: number;
  status: "ok" | "error";
  errorMessage?: string | null;
}): void {
  try {
    const db = getDb();
    const id = `log_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    db.prepare(
      `INSERT INTO api_call_logs
        (id, user_id, brand_id, feature_key, provider_key, model_name, mode, latency_ms, input_chars, output_chars, status, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      entry.userId,
      entry.brandId ?? null,
      entry.featureKey,
      entry.providerKey,
      entry.modelName ?? "",
      entry.mode,
      Math.max(0, Math.round(entry.latencyMs)),
      Math.max(0, Math.round(entry.inputChars)),
      Math.max(0, Math.round(entry.outputChars)),
      entry.status,
      entry.errorMessage ?? null,
      new Date().toISOString()
    );
  } catch (err) {
    console.warn("[logApiCall] Failed to persist call log:", err);
  }
}

function normalizeEndpoint(baseUrl: string, suffix: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, "");
  if (clean.endsWith(suffix)) return clean;
  return `${clean}${suffix}`;
}

export async function callChatCompletion(
  config: Pick<RawProviderRow, "base_url" | "api_key" | "model_name">,
  messages: ChatMessage[],
  options?: {
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
  }
): Promise<ChatCompletionResult> {
  const started = Date.now();
  const endpoint = normalizeEndpoint(config.base_url, "/chat/completions");
  const timeoutMs = options?.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.api_key.trim()}`,
      },
      body: JSON.stringify({
        model: config.model_name.trim(),
        messages,
        temperature: options?.temperature ?? 0.4,
        max_tokens: options?.maxTokens ?? 1200,
      }),
      signal: controller.signal,
    });

    const latencyMs = Date.now() - started;
    const text = await res.text();
    let parsed: {
      choices?: Array<{ message?: { content?: string } }>;
      model?: string;
      error?: { message?: string } | string;
    } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      // non-JSON response body
    }

    if (!res.ok) {
      const errMsg =
        typeof parsed.error === "string"
          ? parsed.error
          : parsed.error?.message || `HTTP ${res.status}: ${text.slice(0, 180)}`;
      return {
        ok: false,
        content: "",
        latencyMs,
        statusCode: res.status,
        error: errMsg,
      };
    }

    const content = parsed.choices?.[0]?.message?.content ?? "";
    if (!content.trim()) {
      return {
        ok: false,
        content: "",
        latencyMs,
        statusCode: res.status,
        error: "模型返回了空内容",
      };
    }

    return {
      ok: true,
      content: content.trim(),
      latencyMs,
      statusCode: res.status,
      model: parsed.model || config.model_name,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      content: "",
      latencyMs,
      error: isAbort
        ? `请求超时（>${Math.round(timeoutMs / 1000)}s）`
        : err instanceof Error
        ? err.message
        : "网络请求失败",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function invokeSmartLlm(
  userId: string,
  brandId: string | null,
  featureKey: string,
  messages: ChatMessage[],
  options?: {
    preferredProvider?: ProviderKey | EngineKey | string;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
    skipLocalLog?: boolean;
  }
): Promise<SmartLlmResult> {
  const inputChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
  const provider = options?.preferredProvider
    ? getEnabledProviderForEngine(userId, options.preferredProvider)
    : getAnyEnabledProvider(userId);

  if (!provider) {
    if (!options?.skipLocalLog) {
      logApiCall({
        userId,
        brandId,
        featureKey,
        providerKey: options?.preferredProvider
          ? engineToProviderKey(options.preferredProvider)
          : "local_engine",
        modelName: "xingshu-local-sim",
        mode: "local_sim",
        latencyMs: 35,
        inputChars,
        outputChars: 0,
        status: "ok",
      });
    }
    return {
      ok: false,
      mode: "local_sim",
      content: "",
      providerKey: options?.preferredProvider
        ? engineToProviderKey(options.preferredProvider)
        : "deepseek",
      modelName: "xingshu-local-sim",
      latencyMs: 0,
    };
  }

  const res = await callChatCompletion(provider, messages, {
    temperature: options?.temperature,
    maxTokens: options?.maxTokens,
    timeoutMs: options?.timeoutMs,
  });

  logApiCall({
    userId,
    brandId,
    featureKey,
    providerKey: provider.provider_key,
    modelName: res.model || provider.model_name,
    mode: "live_api",
    latencyMs: res.latencyMs,
    inputChars,
    outputChars: res.content.length,
    status: res.ok ? "ok" : "error",
    errorMessage: res.error ?? null,
  });

  if (!res.ok) {
    return {
      ok: false,
      mode: "local_sim",
      content: "",
      providerKey: provider.provider_key,
      modelName: provider.model_name,
      latencyMs: res.latencyMs,
      error: res.error,
    };
  }

  return {
    ok: true,
    mode: "live_api",
    content: res.content,
    providerKey: provider.provider_key,
    modelName: res.model || provider.model_name,
    latencyMs: res.latencyMs,
  };
}

export async function probeProviderConnectivity(
  config: Pick<RawProviderRow, "base_url" | "api_key" | "model_name">,
  timeoutMs = 10000
): Promise<ChatCompletionResult> {
  if (!config.api_key.trim()) {
    return {
      ok: false,
      content: "",
      latencyMs: 0,
      error: "未填写 API Key，请先配置有效的密钥后再测试",
    };
  }

  const chatResult = await callChatCompletion(
    config,
    [{ role: "user", content: "请仅回复：OK" }],
    { temperature: 0, maxTokens: 16, timeoutMs }
  );

  if (chatResult.ok) return chatResult;

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(6000, timeoutMs));
  try {
    const res = await fetch(normalizeEndpoint(config.base_url, "/models"), {
      method: "GET",
      headers: { Authorization: `Bearer ${config.api_key.trim()}` },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (res.ok) {
      return {
        ok: true,
        content: "models_ok",
        latencyMs,
        statusCode: res.status,
        model: config.model_name,
      };
    }
    return chatResult;
  } catch {
    return chatResult;
  } finally {
    clearTimeout(timer);
  }
}
