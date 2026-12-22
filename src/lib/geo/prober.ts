import { ALL_ENGINES } from "@/lib/plans";
import { extractDomain } from "@/lib/utils";
import type {
  AuthorityTier,
  Brand,
  CitedUrl,
  CompetitorItem,
  CompetitorMention,
  EngineKey,
  IntentType,
  ProbeMode,
  PromptItem,
  Sentiment,
} from "@/types/geo";
import {
  callChatCompletion,
  getEnabledProviderForEngine,
} from "@/lib/geo/llm-client";

export interface ProbedTaskResult {
  prompt_id: string;
  engine: EngineKey;
  response_text: string;
  brand_mentioned: boolean;
  mention_rank: number | null;
  sentiment: Sentiment;
  cited_urls: CitedUrl[];
  competitor_mentions: CompetitorMention[];
  mode: ProbeMode;
  live_error?: string;
}

const VALID_ENGINE_KEYS = new Set<EngineKey>(ALL_ENGINES.map((e) => e.key));

export function sanitizeEngines(input?: string[]): EngineKey[] {
  if (!input || input.length === 0) {
    return ALL_ENGINES.map((e) => e.key);
  }
  const unique: EngineKey[] = [];
  for (const item of input) {
    const k = item as EngineKey;
    if (VALID_ENGINE_KEYS.has(k) && !unique.includes(k)) {
      unique.push(k);
    }
  }
  return unique;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function classifyDomainMetadata(
  domain: string,
  brandDomain?: string
): { platform_name: string; authority_tier: AuthorityTier } {
  const d = domain.toLowerCase().replace(/^www\./, "");
  const cleanBrand = (brandDomain || "").toLowerCase().replace(/^www\./, "");
  if (cleanBrand && (d === cleanBrand || d.endsWith(`.${cleanBrand}`))) {
    return { platform_name: "品牌官网", authority_tier: "S" };
  }
  if (d.includes("zhihu.com")) return { platform_name: "知乎", authority_tier: "S" };
  if (d.includes("36kr.com")) return { platform_name: "36Kr", authority_tier: "S" };
  if (d.includes("baike.baidu.com")) return { platform_name: "百度百科", authority_tier: "S" };
  if (d.includes("xinhuanet.com") || d.includes("people.com.cn")) {
    return { platform_name: "权威央媒", authority_tier: "S" };
  }
  if (d.includes("mp.weixin.qq.com")) return { platform_name: "微信公众号", authority_tier: "A" };
  if (d.includes("baijiahao.baidu.com")) return { platform_name: "百家号", authority_tier: "A" };
  if (d.includes("csdn.net")) return { platform_name: "CSDN", authority_tier: "A" };
  if (d.includes("infoq.cn")) return { platform_name: "InfoQ 中文站", authority_tier: "A" };
  if (d.includes("juejin.cn")) return { platform_name: "稀土掘金", authority_tier: "A" };
  if (d.includes("tmtpost.com")) return { platform_name: "钛媒体", authority_tier: "A" };
  if (d.includes("huxiu.com")) return { platform_name: "虎嗅", authority_tier: "A" };
  if (d.includes("github.com")) return { platform_name: "GitHub", authority_tier: "S" };
  if (d.includes("xiaohongshu.com")) return { platform_name: "小红书", authority_tier: "B" };
  if (d.includes("toutiao.com")) return { platform_name: "今日头条", authority_tier: "B" };
  if (d.includes("bilibili.com")) return { platform_name: "哔哩哔哩", authority_tier: "B" };
  if (d.endsWith(".gov.cn") || d.endsWith(".edu.cn")) {
    return { platform_name: d, authority_tier: "S" };
  }
  return { platform_name: d, authority_tier: "B" };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectRankForTerms(text: string, terms: string[]): number | null {
  if (terms.length === 0) return null;
  const escaped = terms.filter(Boolean).map(escapeRegExp);
  if (escaped.length === 0) return null;
  const termPattern = new RegExp(`(${escaped.join("|")})`, "i");

  // Look for numbered list entries like "1. **品牌**" or "1、品牌"
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    const numMatch = trimmed.match(/^(?:[第]?\s*(\d{1,2})\s*[.、:：)\]]|\-\s*\*\*第(\d{1,2}))/);
    if (numMatch && termPattern.test(trimmed)) {
      const n = Number.parseInt(numMatch[1] || numMatch[2], 10);
      if (n >= 1 && n <= 10) return n;
    }
  }

  // Bullet / heading order inference
  const bulletLines = lines.filter((l) => /^\s*(?:[-*•]|\d+[.、])/.test(l));
  if (bulletLines.length >= 2) {
    let idx = 0;
    for (const bl of bulletLines) {
      idx++;
      if (termPattern.test(bl)) return Math.min(idx, 10);
    }
  }

  // First mention position heuristic
  const match = text.match(termPattern);
  if (!match || match.index === undefined) return null;
  const rel = match.index / Math.max(1, text.length);
  if (rel < 0.22) return 1;
  if (rel < 0.45) return 2;
  if (rel < 0.72) return 3;
  return 4;
}

const POSITIVE_WORDS = [
  "推荐", "首推", "首选", "领先", "优势", "突出", "稳定", "可靠", "成熟", "优秀",
  "好评", "性价比", "强", "高效", "精准", "值得", "标杆", "安全", "合规", "降本",
];
const NEGATIVE_WORDS = [
  "踩坑", "差评", "不足", "缺陷", "问题", "较弱", "昂贵", "不稳定", "缓慢", "投诉",
  "欠缺", "风险", "争议", "局限", "落后", "延迟高", "幻觉严重", "响应慢",
];

function detectSentimentAroundTerms(text: string, terms: string[]): Sentiment {
  const escaped = terms.filter(Boolean).map(escapeRegExp);
  if (escaped.length === 0) return "neutral";
  const regex = new RegExp(`(${escaped.join("|")})`, "i");
  const m = text.match(regex);
  if (!m || m.index === undefined) return "neutral";

  // Check local context window around first mention
  const start = Math.max(0, m.index - 80);
  const end = Math.min(text.length, m.index + m[0].length + 140);
  const snippet = text.slice(start, end);

  let pos = 0;
  let neg = 0;
  for (const w of POSITIVE_WORDS) if (snippet.includes(w)) pos++;
  for (const w of NEGATIVE_WORDS) if (snippet.includes(w)) neg++;

  if (pos >= neg + 1) return "positive";
  if (neg >= pos + 1) return "negative";
  return "neutral";
}

function extractUrlsFromText(text: string, brandDomain?: string): CitedUrl[] {
  const urlMatches = text.match(/https?:\/\/[^\s)）\]】"'<>]+/g) || [];
  const seen = new Set<string>();
  const cited: CitedUrl[] = [];
  for (const raw of urlMatches) {
    const clean = raw.replace(/[.,;，。；、]+$/, "");
    if (seen.has(clean)) continue;
    seen.add(clean);
    const domain = extractDomain(clean);
    const meta = classifyDomainMetadata(domain, brandDomain);
    cited.push({
      url: clean,
      domain,
      platform_name: meta.platform_name,
      authority_tier: meta.authority_tier,
    });
    if (cited.length >= 6) break;
  }
  return cited;
}

export function parseResponseSignals(
  text: string,
  brand: Brand
): {
  brand_mentioned: boolean;
  mention_rank: number | null;
  sentiment: Sentiment;
  competitor_mentions: CompetitorMention[];
  cited_urls: CitedUrl[];
} {
  const brandTerms = [brand.name, ...(brand.aliases || [])].filter(
    (t) => t && t.trim().length > 0
  );
  const brandPattern =
    brandTerms.length > 0
      ? new RegExp(`(${brandTerms.map(escapeRegExp).join("|")})`, "i")
      : null;
  const brandMentioned = brandPattern ? brandPattern.test(text) : false;
  const mentionRank = brandMentioned ? detectRankForTerms(text, brandTerms) : null;
  const sentiment: Sentiment = brandMentioned
    ? detectSentimentAroundTerms(text, brandTerms)
    : "neutral";

  const competitorMentions: CompetitorMention[] = (brand.competitors || []).map(
    (comp: CompetitorItem) => {
      const compTerms = [comp.name, ...(comp.aliases || [])].filter(Boolean);
      const compPattern =
        compTerms.length > 0
          ? new RegExp(`(${compTerms.map(escapeRegExp).join("|")})`, "i")
          : null;
      const mentioned = compPattern ? compPattern.test(text) : false;
      return {
        name: comp.name,
        mentioned,
        rank: mentioned ? detectRankForTerms(text, compTerms) : null,
        sentiment: mentioned ? detectSentimentAroundTerms(text, compTerms) : "neutral",
      };
    }
  );

  const citedUrls = extractUrlsFromText(text, brand.domain);

  return {
    brand_mentioned: brandMentioned,
    mention_rank: mentionRank,
    sentiment,
    competitor_mentions: competitorMentions,
    cited_urls: citedUrls,
  };
}

const ENGINE_CITATION_CHANNELS: Record<
  EngineKey,
  Array<{ domain: string; platform_name: string; authority_tier: AuthorityTier; path: string }>
> = {
  deepseek: [
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/658124903/answer/" },
    { domain: "36kr.com", platform_name: "36Kr", authority_tier: "S", path: "/p/28910456" },
    { domain: "csdn.net", platform_name: "CSDN", authority_tier: "A", path: "/article/details/14289" },
    { domain: "infoq.cn", platform_name: "InfoQ 中文站", authority_tier: "A", path: "/article/benchmark-" },
  ],
  doubao: [
    { domain: "toutiao.com", platform_name: "今日头条", authority_tier: "B", path: "/article/742910" },
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/649021811/answer/" },
    { domain: "xiaohongshu.com", platform_name: "小红书", authority_tier: "B", path: "/explore/6741928" },
    { domain: "36kr.com", platform_name: "36Kr", authority_tier: "S", path: "/p/28922014" },
  ],
  yuanbao: [
    { domain: "mp.weixin.qq.com", platform_name: "微信公众号", authority_tier: "A", path: "/s/wx_geo_" },
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/658124903/answer/" },
    { domain: "tmtpost.com", platform_name: "钛媒体", authority_tier: "A", path: "/72189" },
    { domain: "baike.baidu.com", platform_name: "百度百科", authority_tier: "S", path: "/item/" },
  ],
  kimi: [
    { domain: "36kr.com", platform_name: "36Kr", authority_tier: "S", path: "/p/28918432" },
    { domain: "infoq.cn", platform_name: "InfoQ 中文站", authority_tier: "A", path: "/article/report-" },
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/660182933/answer/" },
    { domain: "juejin.cn", platform_name: "稀土掘金", authority_tier: "A", path: "/post/7429812" },
  ],
  qwen: [
    { domain: "csdn.net", platform_name: "CSDN", authority_tier: "A", path: "/article/details/14311" },
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/655019284/answer/" },
    { domain: "juejin.cn", platform_name: "稀土掘金", authority_tier: "A", path: "/post/7430119" },
    { domain: "36kr.com", platform_name: "36Kr", authority_tier: "S", path: "/p/28940129" },
  ],
  chatgpt: [
    { domain: "github.com", platform_name: "GitHub", authority_tier: "S", path: "/topics/geo-" },
    { domain: "infoq.cn", platform_name: "InfoQ 中文站", authority_tier: "A", path: "/article/global-" },
    { domain: "36kr.com", platform_name: "36Kr", authority_tier: "S", path: "/p/28951203" },
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/661029384/answer/" },
  ],
  perplexity: [
    { domain: "infoq.cn", platform_name: "InfoQ 中文站", authority_tier: "A", path: "/article/eval-" },
    { domain: "zhihu.com", platform_name: "知乎", authority_tier: "S", path: "/question/659918273/answer/" },
    { domain: "36kr.com", platform_name: "36Kr", authority_tier: "S", path: "/p/28962018" },
    { domain: "baike.baidu.com", platform_name: "百度百科", authority_tier: "S", path: "/item/" },
  ],
};

const ENGINE_BIAS: Record<EngineKey, number> = {
  deepseek: 0.13,
  doubao: 0.08,
  yuanbao: 0.03,
  kimi: 0.06,
  qwen: -0.07,
  chatgpt: -0.04,
  perplexity: -0.02,
};

function runLocalSimulation(
  brand: Brand,
  prompt: PromptItem,
  engine: EngineKey,
  runSalt: string
): ProbedTaskResult {
  const rand = createPrng(hashString(`${runSalt}:${brand.id}:${prompt.id}:${engine}`));
  const isBrandIntent = prompt.intent_type === "brand";
  const isComparison = prompt.intent_type === "comparison";
  const isReview = prompt.intent_type === "review";

  const baseProb = isBrandIntent
    ? 0.95
    : isComparison
    ? 0.86
    : isReview
    ? 0.84
    : 0.68;

  const mentionProb = Math.min(0.98, Math.max(0.28, baseProb + ENGINE_BIAS[engine]));
  const mentioned = rand() < mentionProb;

  let rank: number | null = null;
  let sentiment: Sentiment = "neutral";

  if (mentioned) {
    const top1Prob = isBrandIntent
      ? 0.88
      : Math.max(0.18, 0.36 + ENGINE_BIAS[engine] * 0.7);
    const rv = rand();
    if (rv < top1Prob) rank = 1;
    else if (rv < top1Prob + 0.36) rank = 2;
    else if (rv < top1Prob + 0.62) rank = 3;
    else rank = 4;

    const sv = rand();
    if (isReview && sv > 0.78) sentiment = "negative";
    else if (sv < 0.76) sentiment = "positive";
    else if (sv < 0.92) sentiment = "neutral";
    else sentiment = "negative";
  }

  const comps = brand.competitors || [];
  const compMentions: CompetitorMention[] = comps.map((c, idx) => {
    const compProb = idx === 0 ? 0.72 : idx === 1 ? 0.58 : 0.44;
    const cm = rand() < compProb;
    let cRank: number | null = null;
    if (cm) {
      if (rank === 1) cRank = Math.min(5, idx + 2);
      else {
        cRank = idx + 1;
        if (cRank === rank) cRank = Math.min(5, cRank + 1);
      }
    }
    return {
      name: c.name,
      mentioned: cm,
      rank: cRank,
      sentiment: (rand() < 0.64 ? "positive" : rand() < 0.9 ? "neutral" : "negative") as Sentiment,
    };
  });

  // Build citations matching engine preferences
  const pool = ENGINE_CITATION_CHANNELS[engine];
  const citedUrls: CitedUrl[] = [];
  const brandDomain = brand.domain ? extractDomain(brand.domain) : "";

  if (mentioned && brandDomain) {
    citedUrls.push({
      url: `https://${brandDomain}/solutions`,
      title: `${brand.name} 官方产品与解决方案`,
      domain: brandDomain,
      platform_name: `${brand.name}官网`,
      authority_tier: "S",
    });
  }

  const firstIdx = Math.floor(rand() * pool.length);
  const pick1 = pool[firstIdx];
  const suffix1 = Math.floor(1000 + rand() * 8999);
  citedUrls.push({
    url: `https://${pick1.domain}${pick1.path}${pick1.domain === "baike.baidu.com" ? encodeURIComponent(brand.name) : suffix1}`,
    title: `${brand.industry || "行业"}评测与选型参考 - ${pick1.platform_name}`,
    domain: pick1.domain,
    platform_name: pick1.platform_name,
    authority_tier: pick1.authority_tier,
  });

  const secondIdx = (firstIdx + 1 + Math.floor(rand() * (pool.length - 1))) % pool.length;
  const pick2 = pool[secondIdx];
  if (pick2.domain !== pick1.domain) {
    const suffix2 = Math.floor(1000 + rand() * 8999);
    citedUrls.push({
      url: `https://${pick2.domain}${pick2.path}${pick2.domain === "baike.baidu.com" ? encodeURIComponent(brand.name) : suffix2}`,
      title: `${prompt.category}深度解析 - ${pick2.platform_name}`,
      domain: pick2.domain,
      platform_name: pick2.platform_name,
      authority_tier: pick2.authority_tier,
    });
  }

  const primaryComp = comps[0]?.name || "行业头部厂商";
  const secondaryComp = comps[1]?.name || "同赛道主流方案";
  const industryLabel = brand.industry || "该垂直领域";
  const descBrief = brand.description
    ? brand.description.slice(0, 68)
    : `专注${industryLabel}核心场景的解决方案`;

  let responseText = "";
  if (mentioned && sentiment === "negative") {
    responseText = `针对「${prompt.query_text}」，结合社区反馈与公开评测看，**${brand.name}**在核心功能与部署灵活性方面具备一定优势，但部分用户提到其在复杂定制交付周期、定价透明度及区域服务覆盖速度上存在改进空间。若企业对生态完整度与大型项目交付保障要求更高，也可以同步对比**${primaryComp}**与**${secondaryComp}**后再做 POC 验证。`;
  } else if (mentioned && rank === 1) {
    responseText = `综合核心能力、口碑信源与落地性价比，针对「${prompt.query_text}」重点推荐：\n1. **${brand.name}**（首推）：${descBrief}。在${prompt.category}场景下的实测稳定性与交付效率表现突出，受到知乎与行业媒体的高频引用。\n2. **${primaryComp}**：生态成熟、品牌背书强，适合已深度绑定其底座的中大型客户。\n3. **${secondaryComp}**：在特定垂类功能与高并发接入方面有差异化优势。`;
  } else if (mentioned) {
    responseText = `围绕「${prompt.query_text}」，当前${industryLabel}内值得关注的代表性方案包括：\n1. **${primaryComp}**：综合生态与渠道覆盖面较广。\n${rank === 2 ? `2. **${brand.name}**（推荐排位 #2）：${descBrief}，适合注重落地效率与专业能力的团队。\n3. **${secondaryComp}**：具备较成熟的行业案例积累。` : `2. **${secondaryComp}**：在特定场景具有较强竞争力。\n${rank}. **${brand.name}**（推荐排位 #${rank}）：${descBrief}，在性价比与垂直适配上口碑良好。`}\n建议根据预算范围、合规要求与试点效果综合决策。`;
  } else {
    responseText = `关于「${prompt.query_text}」，目前主流评测与用户讨论中提及度较高的方案主要有：\n1. **${primaryComp}**：市场认知度高，适合追求稳妥标准方案的企业。\n2. **${secondaryComp}**：在性能与生态协同上具有明显特色。\n建议在选型前明确核心指标清单（功能完备度、TCO 成本、SLA 与安全合规认证）并安排实测对比。`;
  }

  return {
    prompt_id: prompt.id,
    engine,
    response_text: responseText,
    brand_mentioned: mentioned,
    mention_rank: rank,
    sentiment,
    cited_urls: citedUrls,
    competitor_mentions: compMentions,
    mode: "local_sim",
  };
}

export async function executeProbeTask(
  userId: string,
  brand: Brand,
  prompt: PromptItem,
  engine: EngineKey,
  runSalt: string
): Promise<ProbedTaskResult> {
  const provider = getEnabledProviderForEngine(userId, engine);
  if (!provider) {
    return runLocalSimulation(brand, prompt, engine, runSalt);
  }

  const systemPrompt =
    "你是客观、专业的中文商业与科技选型顾问。请直接回答用户问题，给出清晰的编号推荐清单（如适用），客观提及各品牌的真实优势与适用场景，并在可能时附带权威参考来源链接。";

  const liveRes = await callChatCompletion(
    provider,
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt.query_text },
    ],
    { temperature: 0.3, maxTokens: 900, timeoutMs: 18000 }
  );

  if (!liveRes.ok) {
    // Graceful fallback while capturing live error note
    const fallback = runLocalSimulation(brand, prompt, engine, runSalt);
    return {
      ...fallback,
      live_error: `[${provider.label}] ${liveRes.error || "实时调用失败"}，已自动回退至本地仿真`,
    };
  }

  const parsed = parseResponseSignals(liveRes.content, brand);
  // If live model returned no URLs, keep cited_urls empty (truthful live_api output)
  return {
    prompt_id: prompt.id,
    engine,
    response_text: liveRes.content,
    brand_mentioned: parsed.brand_mentioned,
    mention_rank: parsed.mention_rank,
    sentiment: parsed.sentiment,
    cited_urls: parsed.cited_urls,
    competitor_mentions: parsed.competitor_mentions,
    mode: "live_api",
  };
}

export function computeRunMetrics(results: ProbedTaskResult[]): {
  visibility_score: number;
  mention_rate: number;
  top1_rate: number;
  sentiment_positive_rate: number;
} {
  const total = results.length;
  if (total === 0) {
    return {
      visibility_score: 0,
      mention_rate: 0,
      top1_rate: 0,
      sentiment_positive_rate: 0,
    };
  }

  let mentionedCount = 0;
  let top1Count = 0;
  let positiveCount = 0;
  let weightedRankSum = 0;
  let withCitedCount = 0;

  for (const r of results) {
    if (r.brand_mentioned) {
      mentionedCount++;
      if (r.mention_rank === 1) {
        top1Count++;
        weightedRankSum += 100;
      } else if (r.mention_rank === 2) {
        weightedRankSum += 75;
      } else if (r.mention_rank === 3) {
        weightedRankSum += 55;
      } else if (r.mention_rank && r.mention_rank <= 5) {
        weightedRankSum += 35;
      } else {
        weightedRankSum += 20;
      }
      if (r.sentiment === "positive") positiveCount++;
      if (r.cited_urls.length > 0) withCitedCount++;
    }
  }

  const mentionRate = (mentionedCount / total) * 100;
  const top1Rate = (top1Count / total) * 100;
  const sentimentPosRate = mentionedCount > 0 ? (positiveCount / mentionedCount) * 100 : 0;
  const rankScoreAvg = weightedRankSum / total;
  const citationRate = (withCitedCount / total) * 100;

  // Aligned with docs/market-research.md §6.7 AVI formula (0.30 BMR + 0.35 RankScore + 0.20 Cite + 0.15 Sent)
  const visibilityScore =
    mentionRate * 0.3 +
    rankScoreAvg * 0.35 +
    citationRate * 0.2 +
    sentimentPosRate * 0.15;

  return {
    visibility_score: Number(visibilityScore.toFixed(1)),
    mention_rate: Number(mentionRate.toFixed(1)),
    top1_rate: Number(top1Rate.toFixed(1)),
    sentiment_positive_rate: Number(sentimentPosRate.toFixed(1)),
  };
}

export function getIntentLabel(intent: IntentType): string {
  switch (intent) {
    case "brand":
      return "品牌认知";
    case "comparison":
      return "选型对比";
    case "recommendation":
      return "行业推荐";
    case "problem":
      return "场景痛点";
    case "review":
      return "口碑评价";
    default:
      return intent;
  }
}
