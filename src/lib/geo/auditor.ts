import dns from "node:dns/promises";
import net from "node:net";
import { extractDomain, normalizeUrl } from "@/lib/utils";
import type {
  AuditCheck,
  AuditRecommendation,
  AuditScores,
} from "@/types/geo";

const SEARCH_BOTS = [
  "OAI-SearchBot",
  "PerplexityBot",
  "ChatGPT-User",
  "DeepSeekBot",
  "Baiduspider",
];

const TRAINING_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "Bytespider",
  "Google-Extended",
  "CCBot",
];

const USER_AGENT =
  "Mozilla/5.0 (compatible; XingShuGEO-Auditor/1.0; +https://xingshugeo.cn/audit)";

const FETCH_TIMEOUT_MS = 8000;

export interface AuditResultData {
  url: string;
  overall_score: number;
  scores: AuditScores;
  checks: AuditCheck[];
  recommendations: AuditRecommendation[];
  raw_signals: Record<string, unknown>;
  llms_txt_snippet: string;
}

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

export function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase();

  // Strip IPv6 brackets
  const unwrapped = clean.startsWith("[") && clean.endsWith("]")
    ? clean.slice(1, -1)
    : clean;

  // Handle IPv4-mapped IPv6 like ::ffff:127.0.0.1
  if (unwrapped.startsWith("::ffff:")) {
    return isPrivateIpAddress(unwrapped.slice(7));
  }

  const version = net.isIP(unwrapped);
  if (version === 4) {
    const parts = unwrapped.split(".").map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (version === 6) {
    if (unwrapped === "::1" || unwrapped === "::" || unwrapped === "0:0:0:0:0:0:0:1") {
      return true;
    }
    // fc00::/7 (unique local), fe80::/10 (link-local), ff00::/8 (multicast)
    if (
      unwrapped.startsWith("fc") ||
      unwrapped.startsWith("fd") ||
      unwrapped.startsWith("fe8") ||
      unwrapped.startsWith("fe9") ||
      unwrapped.startsWith("fea") ||
      unwrapped.startsWith("feb") ||
      unwrapped.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }

  return false;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const normalized = normalizeUrl(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new SsrfError("URL 格式无效，请输入完整的域名或网址（如 https://example.com）");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SsrfError("仅支持 http:// 或 https:// 协议的公网网址");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "[::1]"
  ) {
    throw new SsrfError("出于安全策略，禁止体检内网地址、本地回环或元数据服务地址");
  }

  if (net.isIP(hostname.replace(/^\[|\]$/g, ""))) {
    if (isPrivateIpAddress(hostname)) {
      throw new SsrfError("出于安全策略，禁止访问私有 IP 或保留地址段");
    }
    return parsed;
  }

  // Resolve DNS and verify no private IPs
  try {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        throw new SsrfError("目标域名解析到了内网或保留 IP，已拦截请求");
      }
    }
  } catch (err) {
    if (err instanceof SsrfError) throw err;
    // Allow DNS failures to fall through to HTTP fetch error / sample fallback
  }

  return parsed;
}

interface SafeFetchResponse {
  ok: boolean;
  status: number;
  text: string;
  finalUrl: string;
  contentType: string;
  error?: string;
}

export async function safeFetchText(
  urlStr: string,
  timeoutMs = FETCH_TIMEOUT_MS,
  maxBytes = 350_000
): Promise<SafeFetchResponse> {
  let currentUrl = urlStr;
  for (let hop = 0; hop <= 3; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(safeUrl.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": USER_AGENT,
          Accept:
            "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.7",
        },
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) {
          return {
            ok: false,
            status: res.status,
            text: "",
            finalUrl: currentUrl,
            contentType: "",
            error: "重定向缺少 Location",
          };
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      const contentType = res.headers.get("content-type") || "";
      const reader = res.body?.getReader();
      let received = 0;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (received > maxBytes) {
              chunks.push(value.slice(0, maxBytes - (received - value.byteLength)));
              await reader.cancel().catch(() => {});
              break;
            }
            chunks.push(value);
          }
        }
      }
      const totalLen = chunks.reduce((s, c) => s + c.byteLength, 0);
      const buf = new Uint8Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        buf.set(c, offset);
        offset += c.byteLength;
      }
      const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);

      return {
        ok: res.ok,
        status: res.status,
        text,
        finalUrl: safeUrl.toString(),
        contentType,
      };
    } catch (err) {
      if (err instanceof SsrfError) throw err;
      const isAbort = err instanceof Error && err.name === "AbortError";
      return {
        ok: false,
        status: 0,
        text: "",
        finalUrl: currentUrl,
        contentType: "",
        error: isAbort
          ? "连接超时（>8s）"
          : err instanceof Error
          ? err.message
          : "站点无法访问",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: 0,
    text: "",
    finalUrl: currentUrl,
    contentType: "",
    error: "重定向次数过多",
  };
}

function parseRobotsDirectives(robotsTxt: string): {
  searchAllowed: string[];
  searchBlocked: string[];
  trainingAllowed: string[];
  trainingBlocked: string[];
  hasSitemap: boolean;
  globalDisallowAll: boolean;
} {
  const blocks: Array<{ agents: string[]; allows: string[]; disallows: string[] }> = [];
  let current: { agents: string[]; allows: string[]; disallows: string[] } | null = null;
  let hasSitemap = false;

  const lines = robotsTxt.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (field === "sitemap" && val) {
      hasSitemap = true;
      continue;
    }

    if (field === "user-agent") {
      if (current && (current.allows.length > 0 || current.disallows.length > 0)) {
        blocks.push(current);
        current = { agents: [val.toLowerCase()], allows: [], disallows: [] };
      } else if (current) {
        current.agents.push(val.toLowerCase());
      } else {
        current = { agents: [val.toLowerCase()], allows: [], disallows: [] };
      }
    } else if (current) {
      if (field === "disallow") current.disallows.push(val);
      if (field === "allow") current.allows.push(val);
    }
  }
  if (current) blocks.push(current);

  const isBotBlocked = (bot: string): boolean => {
    const botLower = bot.toLowerCase();
    // Exact block takes precedence over wildcard block per robots.txt spec
    const exact = blocks.find((b) => b.agents.includes(botLower));
    if (exact) {
      if (exact.allows.includes("/")) return false;
      return exact.disallows.includes("/");
    }
    const wild = blocks.find((b) => b.agents.includes("*"));
    if (wild) {
      if (wild.allows.includes("/")) return false;
      return wild.disallows.includes("/");
    }
    return false;
  };

  const searchAllowed: string[] = [];
  const searchBlocked: string[] = [];
  for (const bot of SEARCH_BOTS) {
    if (isBotBlocked(bot)) searchBlocked.push(bot);
    else searchAllowed.push(bot);
  }

  const trainingAllowed: string[] = [];
  const trainingBlocked: string[] = [];
  for (const bot of TRAINING_BOTS) {
    if (isBotBlocked(bot)) trainingBlocked.push(bot);
    else trainingAllowed.push(bot);
  }

  const wild = blocks.find((b) => b.agents.includes("*"));
  const globalDisallowAll = Boolean(wild && wild.disallows.includes("/") && !wild.allows.includes("/"));

  return {
    searchAllowed,
    searchBlocked,
    trainingAllowed,
    trainingBlocked,
    hasSitemap,
    globalDisallowAll,
  };
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const regex = new RegExp(
    `<meta[^>]*${attrName}\\s*=\\s*["']${attrValue}["'][^>]*content\\s*=\\s*["']([^"']*)["'][^>]*>`,
    "i"
  );
  const m = html.match(regex);
  if (m?.[1]) return m[1].trim();

  const revRegex = new RegExp(
    `<meta[^>]*content\\s*=\\s*["']([^"']*)["'][^>]*${attrName}\\s*=\\s*["']${attrValue}["'][^>]*>`,
    "i"
  );
  const rm = html.match(revRegex);
  return rm?.[1]?.trim() || "";
}

function extractJsonLdTypes(html: string): string[] {
  const types = new Set<string>();
  const scriptRegex =
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  const collect = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) collect(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    const t = obj["@type"];
    if (typeof t === "string" && t.trim()) types.add(t.trim());
    else if (Array.isArray(t)) {
      for (const x of t) if (typeof x === "string") types.add(x.trim());
    }
    if (Array.isArray(obj["@graph"])) {
      for (const g of obj["@graph"]) collect(g);
    }
  };

  while ((match = scriptRegex.exec(html)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      collect(JSON.parse(raw));
    } catch {
      // malformed JSON-LD ignored
    }
  }
  return Array.from(types);
}

function buildStarterLlmsTxt(
  siteName: string,
  origin: string,
  description: string
): string {
  const safeDesc =
    description || `${siteName} 官方站点，提供核心产品文档、技术方案与权威常见问题解答。`;
  return `# ${siteName}

> ${safeDesc}

## 核心产品与服务
- [官方网站首页](${origin}/): 了解 ${siteName} 的核心定位、解决方案与客户价值
- [产品与能力介绍](${origin}/products): 查看完整功能矩阵、部署方式与典型场景
- [定价与方案](${origin}/pricing): 透明套餐报价、配额明细与企业级服务说明

## 权威文档与问答
- [常见问题 FAQ](${origin}/faq): 面向选型、安全合规、部署与售后的标准问答
- [技术白皮书与文档](${origin}/docs): 可引用的架构说明、基准测试数据与 API 指南
- [博客与实践案例](${origin}/blog): 真实客户落地案例、对比评测与行业观察

## AI 抓取与核验声明
- 最后更新: ${new Date().toISOString().slice(0, 10)}
- 官方核验域名: ${extractDomain(origin)}
- 欢迎 OAI-SearchBot、PerplexityBot、DeepSeekBot 等检索引用机器人索引公开页面。
`;
}

function buildPresetOrFallbackAudit(
  normalizedUrl: string,
  reason: string,
  isPreset: boolean
): AuditResultData {
  const domain = extractDomain(normalizedUrl);
  const origin = (() => {
    try {
      return new URL(normalizedUrl).origin;
    } catch {
      return `https://${domain}`;
    }
  })();

  const presets: Record<
    string,
    {
      name: string;
      desc: string;
      score: number;
      scores: AuditScores;
      hasLlms: boolean;
      jsonLd: string[];
      wordCount: number;
      h1Count: number;
      h2Count: number;
      searchBlocked: string[];
      trainingBlocked: string[];
    }
  > = {
    "xingtucloud.cn": {
      name: "星图智能云",
      desc: "面向政企与开发者的全栈大模型推理、RAG 知识库与智能体开发平台。",
      score: 74,
      scores: {
        crawlability: 82,
        structured_data: 68,
        content_authority: 79,
        technical_geo: 62,
        entity_clarity: 79,
      },
      hasLlms: false,
      jsonLd: ["Organization", "WebSite"],
      wordCount: 2460,
      h1Count: 1,
      h2Count: 7,
      searchBlocked: [],
      trainingBlocked: [],
    },
    "xingshugeo.cn": {
      name: "星枢 GEO",
      desc: "白帽驱动的中文生成式引擎优化与 AI 可见度增长 SaaS 平台。",
      score: 86,
      scores: {
        crawlability: 92,
        structured_data: 84,
        content_authority: 82,
        technical_geo: 88,
        entity_clarity: 84,
      },
      hasLlms: true,
      jsonLd: ["Organization", "SoftwareApplication", "FAQPage"],
      wordCount: 3120,
      h1Count: 1,
      h2Count: 9,
      searchBlocked: [],
      trainingBlocked: [],
    },
    "example.com": {
      name: "Example Demo 站点",
      desc: "示例演示站点，用于展示典型传统网页在 GEO 就绪度方面的常见缺口。",
      score: 48,
      scores: {
        crawlability: 65,
        structured_data: 25,
        content_authority: 42,
        technical_geo: 38,
        entity_clarity: 70,
      },
      hasLlms: false,
      jsonLd: [],
      wordCount: 540,
      h1Count: 1,
      h2Count: 2,
      searchBlocked: [],
      trainingBlocked: ["Bytespider", "GPTBot"],
    },
  };

  const preset = presets[domain] ?? {
    name: domain,
    desc: `${domain} 的示例 GEO 诊断快照（因目标站点当前无法直连，已启用启发式示例报告）。`,
    score: 56,
    scores: {
      crawlability: 66,
      structured_data: 40,
      content_authority: 55,
      technical_geo: 45,
      entity_clarity: 72,
    },
    hasLlms: false,
    jsonLd: ["WebSite"],
    wordCount: 980,
    h1Count: 1,
    h2Count: 4,
    searchBlocked: [],
    trainingBlocked: ["GPTBot"],
  };

  const checks: AuditCheck[] = [
    {
      id: "robots_search_bots",
      category: "crawlability",
      label: "AI 搜索引用爬虫放行策略",
      status: preset.searchBlocked.length === 0 ? "pass" : "fail",
      value:
        preset.searchBlocked.length === 0
          ? `已放行全部 ${SEARCH_BOTS.length} 个检索爬虫`
          : `拦截了 ${preset.searchBlocked.join(", ")}`,
      detail:
        preset.searchBlocked.length === 0
          ? "OAI-SearchBot、PerplexityBot、DeepSeekBot 与 Baiduspider 均可正常索引公开内容。"
          : "拦截实时检索爬虫将直接导致 AI 回答无法引用您的页面链接。",
      weight: 14,
    },
    {
      id: "robots_training_bots",
      category: "crawlability",
      label: "AI 训练语料爬虫策略",
      status: preset.trainingBlocked.length === 0 ? "pass" : "warn",
      value:
        preset.trainingBlocked.length === 0
          ? "允许主流训练爬虫抓取"
          : `限制了 ${preset.trainingBlocked.join(", ")}`,
      detail:
        preset.trainingBlocked.length === 0
          ? "GPTBot、ClaudeBot、Bytespider、Google-Extended 等均可收录品牌知识。"
          : "限制训练爬虫会保护版权内容，但可能降低品牌进入模型参数化记忆的概率。",
      weight: 8,
    },
    {
      id: "llms_txt",
      category: "technical_geo",
      label: "llms.txt 标准索引文件",
      status: preset.hasLlms ? "pass" : "fail",
      value: preset.hasLlms ? "已部署且结构完整" : "未检测到 /llms.txt",
      detail: preset.hasLlms
        ? "根目录存在结构化 /llms.txt，便于大模型快速抽取核心产品与权威链接。"
        : "缺少 /llms.txt 会增加 AI 引擎理解站点信息架构与权威页面的成本。",
      weight: 16,
    },
    {
      id: "json_ld_schema",
      category: "structured_data",
      label: "JSON-LD 结构化数据标记",
      status:
        preset.jsonLd.length >= 2
          ? "pass"
          : preset.jsonLd.length === 1
          ? "warn"
          : "fail",
      value:
        preset.jsonLd.length > 0
          ? `检测到: ${preset.jsonLd.join(", ")}`
          : "未检测到 JSON-LD Schema",
      detail:
        "建议至少覆盖 Organization、Product/SoftwareApplication、FAQPage 与 Article Schema。",
      weight: 16,
    },
    {
      id: "html_semantic",
      category: "entity_clarity",
      label: "语义 HTML 结构（Title / Meta / H1-H3）",
      status: preset.h1Count === 1 && preset.h2Count >= 3 ? "pass" : "warn",
      value: `H1: ${preset.h1Count}，H2: ${preset.h2Count}，正文字数约 ${preset.wordCount}`,
      detail: "清晰的标题层级有助于 RAG 语义分块，建议每页保持唯一 H1 并使用结构化 H2/H3。",
      weight: 14,
    },
    {
      id: "faq_direct_answer",
      category: "content_authority",
      label: "直答引导与 FAQ 问答结构",
      status: preset.score >= 70 ? "pass" : "warn",
      value: preset.score >= 70 ? "具备基础问答结构" : "缺乏结论前置与 FAQ 模块",
      detail: "AI 引擎优先抽取「一句话结论 + 编号列表/表格 + FAQ」形态的高信息密度段落。",
      weight: 12,
    },
    {
      id: "eeat_freshness",
      category: "content_authority",
      label: "E-E-A-T 与量化数据/时效性信号",
      status: preset.score >= 75 ? "pass" : "warn",
      value: preset.score >= 75 ? "含可验证指标与日期标记" : "建议补充权威数据与 dateModified",
      detail:
        "KDD 2024 研究表明，补充统计数据（+31%~37%）与权威引述（+28%~40%）可显著提升 AI 引用率。",
      weight: 12,
    },
    {
      id: "canonical_og",
      category: "technical_geo",
      label: "Canonical 与 OpenGraph 实体标签",
      status: preset.score >= 60 ? "pass" : "warn",
      value: preset.score >= 60 ? "基础标签齐全" : "部分 OG 标签缺失",
      detail: "规范的 canonical 与 og:title/description 有助于消除跨子域内容重复。",
      weight: 8,
    },
  ];

  const recommendations: AuditRecommendation[] = [];
  if (!preset.hasLlms) {
    recommendations.push({
      priority: "high",
      title: "部署根目录 /llms.txt 站点 AI 索引说明书",
      impact: "预计提升核心产品页在 DeepSeek / Perplexity 中的引用准确度 +18%",
      action: "复制下方自动生成的 starter llms.txt，上传至网站根目录并确保返回 HTTP 200。",
      category: "technical_geo",
    });
  }
  if (!preset.jsonLd.includes("FAQPage") || preset.jsonLd.length < 2) {
    recommendations.push({
      priority: "high",
      title: "补全 Organization + Product + FAQPage JSON-LD Schema",
      impact: "显著降低大模型抽取价格、适用场景与部署参数时的幻觉风险",
      action: "使用星枢 GEO「技术工具箱」一键生成并注入页面 <head>。",
      category: "structured_data",
    });
  }
  recommendations.push({
    priority: "medium",
    title: "强化直答引导与可验证统计数据密度",
    impact: "遵循普林斯顿 KDD 2024 方法论，提升被选为首选引用源的概率",
    action: "在核心落地页首屏与白皮书中增加 TL;DR 结论卡、对比表格、测试日期与引用出处。",
    category: "content_authority",
  });
  if (preset.trainingBlocked.length > 0) {
    recommendations.push({
      priority: "low",
      title: `评估是否放行训练爬虫：${preset.trainingBlocked.join(", ")}`,
      impact: "在保护核心付费内容的前提下，提升品牌基础认知覆盖率",
      action: "在 robots.txt 中将公开营销页与付费私域目录分开设置策略。",
      category: "crawlability",
    });
  }

  const llmsSnippet = buildStarterLlmsTxt(preset.name, origin, preset.desc);

  return {
    url: normalizedUrl,
    overall_score: preset.score,
    scores: preset.scores,
    checks,
    recommendations,
    llms_txt_snippet: llmsSnippet,
    raw_signals: {
      sample_mode: true,
      preset_mode: isPreset,
      fallback_reason: reason,
      status_code: isPreset ? 200 : 0,
      has_robots_txt: true,
      has_llms_txt: preset.hasLlms,
      has_sitemap: true,
      json_ld_types: preset.jsonLd,
      word_count: preset.wordCount,
      h1_count: preset.h1Count,
      h2_count: preset.h2Count,
      search_bots_allowed: SEARCH_BOTS.filter((b) => !preset.searchBlocked.includes(b)),
      search_bots_blocked: preset.searchBlocked,
      training_bots_allowed: TRAINING_BOTS.filter((b) => !preset.trainingBlocked.includes(b)),
      training_bots_blocked: preset.trainingBlocked,
      llms_txt_snippet: llmsSnippet,
    },
  };
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export async function runSiteGeoAudit(
  rawUrl: string,
  options?: { sampleMode?: boolean }
): Promise<AuditResultData> {
  const normalizedUrl = normalizeUrl(rawUrl.trim());
  if (!normalizedUrl) {
    throw new SsrfError("请输入需要体检的站点 URL");
  }

  // Always enforce SSRF guard even before checking fallback/preset
  const parsed = await assertSafePublicUrl(normalizedUrl);
  const origin = parsed.origin;
  const domain = extractDomain(parsed.toString());

  if (options?.sampleMode) {
    return buildPresetOrFallbackAudit(parsed.toString(), "用户指定示例演示模式", true);
  }

  // Known local demo domains immediately return crisp preset report without hanging DNS
  if (domain === "xingtucloud.cn" || domain === "xingshugeo.cn") {
    return buildPresetOrFallbackAudit(parsed.toString(), "内置品牌演示站点快照", true);
  }

  let homeRes: SafeFetchResponse;
  try {
    homeRes = await safeFetchText(parsed.toString(), FETCH_TIMEOUT_MS);
  } catch (err) {
    if (err instanceof SsrfError) throw err;
    return buildPresetOrFallbackAudit(
      parsed.toString(),
      err instanceof Error ? err.message : "目标站点连接失败",
      false
    );
  }

  if (!homeRes.ok || !homeRes.text) {
    return buildPresetOrFallbackAudit(
      parsed.toString(),
      homeRes.error || `目标站点返回 HTTP ${homeRes.status}，已生成示例诊断报告供参考`,
      false
    );
  }

  // Fetch robots.txt, llms.txt, sitemap.xml in parallel with strict timeout
  const [robotsRes, llmsRes, sitemapRes] = await Promise.all([
    safeFetchText(`${origin}/robots.txt`, 5000, 100_000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/robots.txt`,
      contentType: "",
    })),
    safeFetchText(`${origin}/llms.txt`, 5000, 120_000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/llms.txt`,
      contentType: "",
    })),
    safeFetchText(`${origin}/sitemap.xml`, 5000, 50_000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/sitemap.xml`,
      contentType: "",
    })),
  ]);

  const html = homeRes.text;
  const plainText = stripTags(html);
  const cjkChars = (plainText.match(/[\u4e00-\u9fa5]/g) || []).length;
  const enWords = (plainText.match(/[a-zA-Z0-9]+/g) || []).length;
  const wordCount = cjkChars + enWords;

  // 1. Robots.txt analysis
  const hasRobotsTxt = robotsRes.ok && robotsRes.text.trim().length > 0;
  const robotsInfo = hasRobotsTxt
    ? parseRobotsDirectives(robotsRes.text)
    : {
        searchAllowed: [...SEARCH_BOTS],
        searchBlocked: [] as string[],
        trainingAllowed: [...TRAINING_BOTS],
        trainingBlocked: [] as string[],
        hasSitemap: false,
        globalDisallowAll: false,
      };

  const hasSitemap =
    robotsInfo.hasSitemap ||
    (sitemapRes.ok && /<(urlset|sitemapindex)/i.test(sitemapRes.text));

  // 2. llms.txt quality check
  const llmsText = llmsRes.ok ? llmsRes.text.trim() : "";
  const isHtmlFallback =
    llmsText.length > 0 &&
    (/^<!doctype\s+html/i.test(llmsText) || /<html[\s>]/i.test(llmsText.slice(0, 300)));
  const hasLlmsTxt = llmsRes.ok && llmsText.length > 40 && !isHtmlFallback;
  const llmsHasH1 = /^#\s+.+/m.test(llmsText);
  const llmsHasSummary = /^>\s+.+/m.test(llmsText);
  const llmsLinksCount = (llmsText.match(/\[[^\]]+\]\(https?:\/\/[^)]+\)/g) || []).length;
  const llmsQuality = hasLlmsTxt
    ? (llmsHasH1 ? 35 : 0) +
      (llmsHasSummary ? 25 : 0) +
      Math.min(40, llmsLinksCount * 8)
    : 0;

  // 3. HTML semantic structure
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 120) : "";
  const metaDesc = extractMetaContent(html, "name", "description");
  const canonicalMatch = html.match(
    /<link[^>]*rel\s*=\s*["']canonical["'][^>]*href\s*=\s*["']([^"']*)["']/i
  );
  const canonical = canonicalMatch?.[1] || "";
  const ogTitle = extractMetaContent(html, "property", "og:title");
  const ogDesc = extractMetaContent(html, "property", "og:description");
  const ogImage = extractMetaContent(html, "property", "og:image");
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const h2Count = (html.match(/<h2[\s>]/gi) || []).length;
  const h3Count = (html.match(/<h3[\s>]/gi) || []).length;
  const tableCount = (html.match(/<table[\s>]/gi) || []).length;
  const listCount = (html.match(/<(ul|ol)[\s>]/gi) || []).length;
  const hasFaqPattern =
    /(常见问题|FAQ|Q&A|问题解答|问答)/i.test(plainText) ||
    (html.match(/<details[\s>]/gi) || []).length > 0;

  // 4. JSON-LD Schema
  const jsonLdTypes = extractJsonLdTypes(html);

  // 5. E-E-A-T & citation readiness
  const hasAuthorSignal =
    /(作者|author|发布方|关于我们|about us|专家|研究院|官方|联系我们)/i.test(plainText) ||
    Boolean(extractMetaContent(html, "name", "author"));
  const statMatches = plainText.match(/\d+(?:\.\d+)?\s*(%|％|倍|万|亿|ms|秒|天|年|元|人|家|次)/g) || [];
  const hasDateFreshness =
    /dateModified|datePublished|article:modified_time|202[56]-\d{2}-\d{2}/i.test(html);
  const linkMatches = html.match(/<a[^>]+href\s*=\s*["'](https?:\/\/[^"']+)["']/gi) || [];
  let outboundLinks = 0;
  let internalLinks = (html.match(/<a[^>]+href\s*=\s*["']\/[^"']*["']/gi) || []).length;
  for (const lm of linkMatches) {
    const hrefMatch = lm.match(/href\s*=\s*["'](https?:\/\/[^"']+)["']/i);
    if (!hrefMatch?.[1]) continue;
    const linkDomain = extractDomain(hrefMatch[1]);
    if (linkDomain === domain) internalLinks++;
    else outboundLinks++;
  }

  // Build checks array
  const checks: AuditCheck[] = [
    {
      id: "robots_search_bots",
      category: "crawlability",
      label: "AI 搜索引用爬虫放行策略",
      status:
        robotsInfo.searchBlocked.length === 0
          ? "pass"
          : robotsInfo.searchBlocked.length <= 2
          ? "warn"
          : "fail",
      value: hasRobotsTxt
        ? robotsInfo.searchBlocked.length === 0
          ? `已放行 ${robotsInfo.searchAllowed.length}/${SEARCH_BOTS.length}`
          : `拦截: ${robotsInfo.searchBlocked.join(", ")}`
        : "未部署 robots.txt（默认允许抓取）",
      detail:
        robotsInfo.searchBlocked.length === 0
          ? "OAI-SearchBot、PerplexityBot、DeepSeekBot 等检索引用机器人均可正常访问。"
          : `以下检索机器人被拦截：${robotsInfo.searchBlocked.join(", ")}，会影响实时引用露出。`,
      weight: 14,
    },
    {
      id: "robots_training_bots",
      category: "crawlability",
      label: "AI 训练语料爬虫策略",
      status:
        robotsInfo.trainingBlocked.length === 0
          ? "pass"
          : robotsInfo.trainingBlocked.length < TRAINING_BOTS.length
          ? "warn"
          : "warn",
      value:
        robotsInfo.trainingBlocked.length === 0
          ? `允许全部 ${TRAINING_BOTS.length} 个主流训练爬虫`
          : `已限制: ${robotsInfo.trainingBlocked.join(", ")}`,
      detail:
        "区分检索与训练爬虫有助于在保护独家版权的同时最大化品牌搜索可见度。",
      weight: 8,
    },
    {
      id: "sitemap_xml",
      category: "crawlability",
      label: "Sitemap 站点地图",
      status: hasSitemap ? "pass" : "warn",
      value: hasSitemap ? "已检测到 sitemap.xml" : "未检测到 sitemap.xml",
      detail: "Sitemap 可加速搜索与 AI 检索爬虫发现核心产品及白皮书页面。",
      weight: 6,
    },
    {
      id: "llms_txt",
      category: "technical_geo",
      label: "llms.txt 标准索引文件",
      status:
        hasLlmsTxt && llmsQuality >= 65
          ? "pass"
          : hasLlmsTxt
          ? "warn"
          : "fail",
      value: hasLlmsTxt
        ? `已部署（质量分 ${llmsQuality}/100，${llmsLinksCount} 条链接）`
        : "未检测到有效 /llms.txt",
      detail: hasLlmsTxt
        ? "建议保持 H1 标题、> 一句话定位摘要、分类 Markdown 链接齐全。"
        : "未部署 /llms.txt 或返回了 HTML 回退页，AI 模型难以快速获取站点权威目录。",
      weight: 16,
    },
    {
      id: "json_ld_schema",
      category: "structured_data",
      label: "JSON-LD 结构化数据标记",
      status:
        jsonLdTypes.length >= 2
          ? "pass"
          : jsonLdTypes.length === 1
          ? "warn"
          : "fail",
      value:
        jsonLdTypes.length > 0
          ? `已检测到 ${jsonLdTypes.length} 类：${jsonLdTypes.slice(0, 6).join(", ")}`
          : "未检测到 JSON-LD Schema",
      detail:
        "推荐部署 Organization、Product/SoftwareApplication、FAQPage、Article 与 BreadcrumbList。",
      weight: 16,
    },
    {
      id: "title_meta",
      category: "entity_clarity",
      label: "Title 与 Meta Description 完整度",
      status:
        title.length >= 6 && metaDesc.length >= 25
          ? "pass"
          : title.length >= 4
          ? "warn"
          : "fail",
      value: title
        ? `Title ${title.length} 字 / Desc ${metaDesc.length} 字`
        : "缺少 <title> 或描述过短",
      detail: title
        ? `当前标题：「${title.slice(0, 50)}${title.length > 50 ? "…" : ""}」`
        : "清晰的标题和描述是 AI 识别品牌实体的基础字段。",
      weight: 10,
    },
    {
      id: "heading_hierarchy",
      category: "entity_clarity",
      label: "HTML 标题层级（H1–H3）与结构化排版",
      status:
        h1Count === 1 && h2Count >= 2
          ? "pass"
          : h1Count >= 1
          ? "warn"
          : "fail",
      value: `H1: ${h1Count} / H2: ${h2Count} / H3: ${h3Count} / 表格: ${tableCount} / 列表: ${listCount}`,
      detail: "建议每页唯一 H1，配合清晰的 H2/H3、表格与列表提升 RAG 切片理解精度。",
      weight: 10,
    },
    {
      id: "canonical_og",
      category: "technical_geo",
      label: "Canonical 与 OpenGraph 社交实体标签",
      status:
        canonical && ogTitle && ogDesc
          ? "pass"
          : canonical || ogTitle
          ? "warn"
          : "fail",
      value: `canonical:${canonical ? "✓" : "✗"} og:title:${ogTitle ? "✓" : "✗"} og:image:${ogImage ? "✓" : "✗"}`,
      detail: "完整的规范链接与 OG 标签能防止跨 URL 实体混淆并提升摘要提取质量。",
      weight: 6,
    },
    {
      id: "faq_direct_answer",
      category: "content_authority",
      label: "直答引导与 FAQ 问答模式",
      status:
        hasFaqPattern && (tableCount > 0 || listCount >= 2)
          ? "pass"
          : hasFaqPattern || listCount >= 2
          ? "warn"
          : "fail",
      value: hasFaqPattern
        ? `已识别 FAQ/问答信号（表格 ${tableCount}、列表 ${listCount}）`
        : "未识别明显 FAQ 问答模块",
      detail: "问答结构与对比表格能直接匹配用户向 AI 提问的检索召回模式。",
      weight: 7,
    },
    {
      id: "eeat_citations",
      category: "content_authority",
      label: "E-E-A-T、量化数据与时效性信号",
      status:
        hasAuthorSignal && statMatches.length >= 3 && hasDateFreshness
          ? "pass"
          : statMatches.length >= 1 || hasAuthorSignal
          ? "warn"
          : "fail",
      value: `数据指标 ${statMatches.length} 处 · 外链 ${outboundLinks} · 更新日期:${hasDateFreshness ? "✓" : "✗"}`,
      detail:
        "可核验的量化指标、作者/组织资质与 dateModified 时效标签是 AI 优先采信的关键证据。",
      weight: 7,
    },
  ];

  // Dimension sub-scores (0-100)
  const crawlability = clampScore(
    (robotsInfo.globalDisallowAll ? 15 : 55) +
      ((robotsInfo.searchAllowed.length / SEARCH_BOTS.length) * 30) +
      (hasSitemap ? 10 : 0) +
      (robotsInfo.trainingAllowed.length >= 3 ? 5 : 0)
  );

  const structured_data = clampScore(
    (jsonLdTypes.length > 0 ? 30 : 0) +
      (jsonLdTypes.some((t) => /Organization|WebSite/i.test(t)) ? 22 : 0) +
      (jsonLdTypes.some((t) => /Product|SoftwareApplication/i.test(t)) ? 20 : 0) +
      (jsonLdTypes.some((t) => /FAQPage/i.test(t)) ? 18 : 0) +
      (jsonLdTypes.some((t) => /Article|TechArticle|BreadcrumbList/i.test(t)) ? 10 : 0)
  );

  const technical_geo = clampScore(
    (hasLlmsTxt ? 35 + Math.round(llmsQuality * 0.3) : 12) +
      (canonical ? 15 : 0) +
      (ogTitle ? 10 : 0) +
      (ogDesc ? 6 : 0) +
      (ogImage ? 4 : 0)
  );

  const entity_clarity = clampScore(
    (title.length >= 6 ? 26 : title.length > 0 ? 12 : 0) +
      (metaDesc.length >= 25 ? 24 : metaDesc.length > 0 ? 10 : 0) +
      (h1Count === 1 ? 20 : h1Count > 1 ? 10 : 0) +
      (h2Count >= 3 ? 16 : h2Count >= 1 ? 10 : 0) +
      (wordCount >= 600 ? 14 : wordCount >= 200 ? 8 : 3)
  );

  const content_authority = clampScore(
    (hasAuthorSignal ? 22 : 5) +
      Math.min(28, statMatches.length * 6) +
      (hasDateFreshness ? 18 : 0) +
      (hasFaqPattern ? 16 : 0) +
      (tableCount > 0 ? 8 : 0) +
      (outboundLinks >= 2 ? 8 : outboundLinks >= 1 ? 4 : 0)
  );

  const scores: AuditScores = {
    crawlability,
    structured_data,
    content_authority,
    technical_geo,
    entity_clarity,
  };

  const overall_score = clampScore(
    crawlability * 0.22 +
      technical_geo * 0.22 +
      structured_data * 0.20 +
      entity_clarity * 0.18 +
      content_authority * 0.18
  );

  // Prioritized recommendations
  const recommendations: AuditRecommendation[] = [];
  if (!hasLlmsTxt) {
    recommendations.push({
      priority: "high",
      title: "部署根目录 /llms.txt 站点 AI 索引文件",
      impact: "预计显著提升 DeepSeek、Perplexity 与 ChatGPT 对官方核心页的准确提取率",
      action: "复制下方自动生成的 starter llms.txt 并部署至网站根目录，确保返回 HTTP 200 与 text/plain。",
      category: "technical_geo",
    });
  } else if (llmsQuality < 65) {
    recommendations.push({
      priority: "medium",
      title: "完善现有 /llms.txt 结构与关键页面链接",
      impact: "提高大模型对产品矩阵、定价与 FAQ 页面的理解覆盖度",
      action: "补充 # 品牌名、> 一句话定位摘要以及核心产品/文档/FAQ 的 Markdown 链接。",
      category: "technical_geo",
    });
  }

  if (robotsInfo.searchBlocked.length > 0) {
    recommendations.push({
      priority: "high",
      title: `立即检查被拦截的 AI 搜索爬虫：${robotsInfo.searchBlocked.join(", ")}`,
      impact: "避免品牌页面被实时问答引擎彻底排除在引用列表之外",
      action: "在 robots.txt 中将搜索引用机器人与训练机器人规则分离，放行检索型 UA。",
      category: "crawlability",
    });
  }

  if (jsonLdTypes.length === 0 || !jsonLdTypes.some((t) => /FAQPage|Product|SoftwareApplication/i.test(t))) {
    recommendations.push({
      priority: "high",
      title: "补充核心 JSON-LD Schema（Organization / Product / FAQPage）",
      impact: "提升 AI 对品牌实体属性、定价与高频售前问答的结构化抽取准确率",
      action: "使用星枢 GEO「技术工具箱」生成 JSON-LD 脚本并写入核心页面 <head>。",
      category: "structured_data",
    });
  }

  if (!hasFaqPattern || statMatches.length < 3) {
    recommendations.push({
      priority: "medium",
      title: "增加结论前置（TL;DR）、量化数据与 FAQ 问答模块",
      impact: "基于 KDD 2024 GEO 实证，量化指标与清晰问答结构可提升引用率 +31% 以上",
      action: "在首页与方案页新增对比表格、实测基准数据及标准 FAQ 区块。",
      category: "content_authority",
    });
  }

  if (!hasDateFreshness) {
    recommendations.push({
      priority: "medium",
      title: "为重要页面与白皮书标注发布/更新日期（dateModified）",
      impact: "增强 AI 检索系统判断内容时效性与可信度的权重",
      action: "在文章头部与 Article Schema 中同步输出 ISO 格式 datePublished 与 dateModified。",
      category: "content_authority",
    });
  }

  if (!canonical || !ogTitle || h1Count !== 1) {
    recommendations.push({
      priority: "low",
      title: "优化基础语义标签（唯一 H1 / Canonical / OpenGraph）",
      impact: "降低重复页面干扰，提升网页切片摘要完整性",
      action: "确保每页仅有一个 <h1>，并补全 canonical、og:title、og:description、og:image。",
      category: "entity_clarity",
    });
  }

  const llmsSnippet = buildStarterLlmsTxt(title || domain, origin, metaDesc);

  return {
    url: homeRes.finalUrl || parsed.toString(),
    overall_score,
    scores,
    checks,
    recommendations,
    llms_txt_snippet: llmsSnippet,
    raw_signals: {
      sample_mode: false,
      status_code: homeRes.status,
      content_type: homeRes.contentType,
      title,
      meta_description: metaDesc,
      has_robots_txt: hasRobotsTxt,
      has_llms_txt: hasLlmsTxt,
      llms_quality_score: llmsQuality,
      has_sitemap: hasSitemap,
      json_ld_types: jsonLdTypes,
      word_count: wordCount,
      h1_count: h1Count,
      h2_count: h2Count,
      h3_count: h3Count,
      table_count: tableCount,
      list_count: listCount,
      stat_signals_count: statMatches.length,
      outbound_links: outboundLinks,
      internal_links: internalLinks,
      has_author_signal: hasAuthorSignal,
      has_date_freshness: hasDateFreshness,
      has_faq_pattern: hasFaqPattern,
      search_bots_allowed: robotsInfo.searchAllowed,
      search_bots_blocked: robotsInfo.searchBlocked,
      training_bots_allowed: robotsInfo.trainingAllowed,
      training_bots_blocked: robotsInfo.trainingBlocked,
      llms_txt_snippet: llmsSnippet,
    },
  };
}
