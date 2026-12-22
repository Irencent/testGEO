import { assertSafePublicUrl } from "@/lib/geo/auditor";
import { invokeSmartLlm } from "@/lib/geo/llm-client";
import { ENGINE_LABEL_MAP } from "@/lib/plans";
import { extractDomain, normalizeUrl, safeJsonParse } from "@/lib/utils";
import type {
  AxpPageOutput,
  Brand,
  Citation,
  CompetitorMention,
  CrawlerLogAnalysis,
  EngineKey,
  FunnelAnalysis,
  FunnelStage,
  IntentType,
  KnowledgeFact,
  WebhookType,
} from "@/types/geo";

export const SAMPLE_NGINX_LOG = `114.119.130.11 - - [22/Dec/2026:08:12:04 +0800] "GET /llms.txt HTTP/1.1" 200 1842 "-" "GPTBot/1.2 (+https://openai.com/gptbot)"
114.119.130.12 - - [22/Dec/2026:08:25:19 +0800] "GET /pricing HTTP/1.1" 200 14220 "-" "OAI-SearchBot/1.0 (+https://openai.com/searchbot)"
54.221.19.88 - - [22/Dec/2026:09:03:11 +0800] "GET /solutions/enterprise-rag HTTP/1.1" 200 22190 "-" "PerplexityBot/1.0 (+https://perplexity.ai/perplexitybot)"
18.204.77.10 - - [22/Dec/2026:09:41:52 +0800] "GET /docs/api HTTP/1.1" 404 512 "-" "ClaudeBot/1.0 (+https://www.anthropic.com/claudebot)"
110.249.201.4 - - [22/Dec/2026:10:15:33 +0800] "GET / HTTP/1.1" 200 31800 "-" "Baiduspider/2.0 (+http://www.baidu.com/search/spider.html)"
111.225.149.21 - - [22/Dec/2026:10:48:07 +0800] "GET /blog/rag-benchmark HTTP/1.1" 200 18940 "-" "Bytespider; https://zhanzhang.toutiao.com/"
66.249.66.40 - - [22/Dec/2026:11:02:19 +0800] "GET /sitemap.xml HTTP/1.1" 200 6200 "-" "Googlebot/2.1 (+http://www.google.com/bot.html)"
104.210.44.5 - - [22/Dec/2026:11:36:40 +0800] "GET /faq HTTP/1.1" 200 12450 "-" "DeepSeekBot/1.0"
54.221.19.89 - - [22/Dec/2026:12:05:11 +0800] "GET /llms-full.txt HTTP/1.1" 403 190 "-" "PerplexityBot/1.0 (+https://perplexity.ai/perplexitybot)"
114.119.130.15 - - [22/Dec/2026:12:22:01 +0800] "GET /solutions/enterprise-rag HTTP/1.1" 200 22190 "-" "OAI-SearchBot/1.0 (+https://openai.com/searchbot)"
203.119.144.2 - - [22/Dec/2026:13:18:45 +0800] "GET /about HTTP/1.1" 200 9420 "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
18.204.77.11 - - [22/Dec/2026:14:07:22 +0800] "GET /pricing HTTP/1.1" 200 14220 "-" "ClaudeBot/1.0 (+https://www.anthropic.com/claudebot)"`;

export function computeFunnelAnalysis(input: {
  brand: Brand;
  prompts: Array<{ id: string; intent_type: IntentType; query_text: string }>;
  results: Array<{
    prompt_id: string;
    brand_mentioned: number;
    mention_rank: number | null;
    sentiment: string;
  }>;
}): FunnelAnalysis {
  const stagesDef: Array<{
    stage: FunnelStage["stage"];
    label: string;
    intent_types: IntentType[];
    recommendation: string;
  }> = [
    {
      stage: "awareness",
      label: "认知发现（Awareness）",
      intent_types: ["problem"],
      recommendation: "扩充行业痛点与避坑科普词，在知乎与 CSDN 部署直答文章拦截早期心智。",
    },
    {
      stage: "consideration",
      label: "需求考虑（Consideration）",
      intent_types: ["recommendation"],
      recommendation: "在 36Kr / InfoQ 补充带基准数据的行业榜单盘点，抢占候选名单前 3 席。",
    },
    {
      stage: "comparison",
      label: "横向对比（Comparison）",
      intent_types: ["comparison"],
      recommendation: "发布客观的「本品 vs 竞品」参数对照表，诚实说明适用边界以提升采信率。",
    },
    {
      stage: "decision",
      label: "品牌核验（Decision）",
      intent_types: ["brand"],
      recommendation: "补齐官网 /llms.txt、Product 与 FAQPage Schema，消除价格与合规参数幻觉。",
    },
    {
      stage: "retention",
      label: "口碑评价（Review / Trust）",
      intent_types: ["review"],
      recommendation: "沉淀可核验客户案例与 SLA 数据，及时响应负面情绪触发的幻觉纠偏工单。",
    },
  ];

  const promptIntentMap = new Map<string, IntentType>();
  for (const p of input.prompts) promptIntentMap.set(p.id, p.intent_type);

  const stages: FunnelStage[] = stagesDef.map((def) => {
    const stagePrompts = input.prompts.filter((p) => def.intent_types.includes(p.intent_type));
    const stageResults = input.results.filter((r) => {
      const it = promptIntentMap.get(r.prompt_id);
      return it ? def.intent_types.includes(it) : false;
    });

    const total = stageResults.length;
    const mentioned = stageResults.filter((r) => Boolean(r.brand_mentioned));
    const top1 = mentioned.filter((r) => r.mention_rank === 1);
    const positive = mentioned.filter((r) => r.sentiment === "positive");

    const mentionRate = total > 0 ? Number(((mentioned.length / total) * 100).toFixed(1)) : 0;
    const top1Rate = total > 0 ? Number(((top1.length / total) * 100).toFixed(1)) : 0;
    const posRate =
      mentioned.length > 0
        ? Number(((positive.length / mentioned.length) * 100).toFixed(1))
        : 0;
    const leakRate = Number(Math.max(0, 100 - mentionRate).toFixed(1));
    const health: FunnelStage["health"] =
      mentionRate >= 72 ? "strong" : mentionRate >= 48 ? "watch" : "critical";

    return {
      stage: def.stage,
      label: def.label,
      intent_types: def.intent_types,
      prompt_count: stagePrompts.length,
      result_count: total,
      mention_rate: mentionRate,
      top1_rate: top1Rate,
      sentiment_positive_rate: posRate,
      leak_rate: leakRate,
      health,
      recommendation: def.recommendation,
    };
  });

  const activeStages = stages.filter((s) => s.result_count > 0);
  const overallHealth =
    activeStages.length > 0
      ? Math.round(
          activeStages.reduce((s, x) => s + x.mention_rate * 0.65 + x.top1_rate * 0.35, 0) /
            activeStages.length
        )
      : 0;

  const topLeak =
    activeStages.length > 0
      ? [...activeStages].sort((a, b) => b.leak_rate - a.leak_rate)[0]
      : stages[0] ?? null;

  return {
    brand_id: input.brand.id,
    brand_name: input.brand.name,
    overall_health_score: overallHealth,
    stages,
    top_leak_stage: topLeak,
    summary: topLeak
      ? `当前「${input.brand.name}」全链路意图健康度 **${overallHealth}/100**，最大流失环节集中在 **${topLeak.label}**（漏出率 ${topLeak.leak_rate}%）。`
      : `当前暂无足够的监测样本，请先运行 AI 探测以激活漏斗分析。`,
    action_plan: [
      topLeak ? `优先针对「${topLeak.label}」补发 2–3 篇高可信对比或问答内容` : "先添加 5–10 条商业意图提示词",
      "在「多模型 PK 竞技场」验证高价值缺口词在 7 大引擎中的排序变化",
      "将官方定价、参数与标杆案例沉淀到「企业事实知识库」防止决策阶段产生幻觉",
    ],
  };
}

export async function generateCompetitorXray(input: {
  userId: string;
  brand: Brand;
  competitorName: string;
  results: Array<{
    engine: string;
    brand_mentioned: number;
    mention_rank: number | null;
    competitor_mentions_json: string;
    query_text?: string;
  }>;
  citations: Citation[];
}): Promise<{
  title: string;
  summary_markdown: string;
  structured: Record<string, unknown>;
}> {
  const { brand, competitorName, results, citations } = input;
  let compMentions = 0;
  let compTop1 = 0;
  let ourMentions = 0;
  const losingPrompts: string[] = [];
  const engineWins = new Map<string, number>();

  for (const r of results) {
    if (r.brand_mentioned) ourMentions++;
    const list = safeJsonParse<CompetitorMention[]>(r.competitor_mentions_json, []);
    const hit = list.find((c) => c.name === competitorName && c.mentioned);
    if (hit) {
      compMentions++;
      if (hit.rank === 1) compTop1++;
      const label = ENGINE_LABEL_MAP[r.engine as EngineKey] || r.engine;
      engineWins.set(label, (engineWins.get(label) || 0) + 1);
      if ((!r.brand_mentioned || (r.mention_rank && hit.rank && hit.rank < r.mention_rank)) && r.query_text) {
        if (!losingPrompts.includes(r.query_text)) losingPrompts.push(r.query_text);
      }
    }
  }

  const total = Math.max(1, results.length);
  const compMentionRate = Number(((compMentions / total) * 100).toFixed(1));
  const ourMentionRate = Number(((ourMentions / total) * 100).toFixed(1));
  const topStrongholds = citations
    .filter((c) => c.competitor_cited_count > c.brand_cited_count)
    .sort((a, b) => b.competitor_cited_count - a.competitor_cited_count)
    .slice(0, 4)
    .map((c) => `${c.platform_name}（竞品引用 ${c.competitor_cited_count} vs 我方 ${c.brand_cited_count}）`);

  const title = `${competitorName} GEO 逆向 X 光拆解与 30 天反超路线图`;
  const roadmap = [
    { week: "第 1 周", focus: "信源补漏", action: `集中攻克 ${topStrongholds[0]?.split("（")[0] || "知乎 / 36Kr"}，补发带数据表对比稿` },
    { week: "第 2 周", focus: "缺口词抢位", action: `围绕失守问题生成 FAQ + JSON-LD Schema 并部署至官网` },
    { week: "第 3 周", focus: "多渠道裂变", action: "使用「6 渠道一键裂变」覆盖 CSDN、InfoQ 与微信公众号" },
    { week: "第 4 周", focus: "复测归因", action: "在 PK 竞技场同口径复测，校验首推率与 SoV 反超幅度" },
  ];

  const llm = await invokeSmartLlm(
    input.userId,
    brand.id,
    "competitor_xray",
    [
      {
        role: "system",
        content: "你是资深 B2B GEO 竞争情报总监。请输出一段精炼专业、结构清晰的 Markdown 竞品逆向拆解报告，含核心指标对比、优势来源与 30 天反超行动方案。",
      },
      {
        role: "user",
        content: `我方品牌：${brand.name}（提及率 ${ourMentionRate}%）\n目标竞品：${competitorName}（提及率 ${compMentionRate}%，Top-1 次数 ${compTop1}）\n竞品强势信源：${topStrongholds.join("；") || "无明显优势"}\n失守高意图词：${losingPrompts.slice(0, 5).join("；") || "暂无"}`,
      },
    ],
    { temperature: 0.4, maxTokens: 1000, timeoutMs: 15000 }
  );

  const summary_markdown =
    llm.ok && llm.content.length > 150
      ? llm.content
      : `## 核心结论（TL;DR）

在对标样本（共 ${results.length} 条 AI 问答）中，**${competitorName}** 的品牌提及率为 **${compMentionRate}%**（我方 **${brand.name}**：**${ourMentionRate}%**），累计斩获 **${compTop1}** 次首推席位。建议优先从高权威信源缺口与失守对比词切入，在 **30 天内** 拉近并反超声量份额。

## 一、竞品强势信源阵地

${topStrongholds.length > 0 ? topStrongholds.map((s) => `- ${s}`).join("\n") : "- 当前双方在主要信源池引用分布接近，可通过官方白皮书建立差异化壁垒。"}

## 二、典型失守提示词（优先反攻）

${losingPrompts.length > 0 ? losingPrompts.slice(0, 5).map((q, i) => `${i + 1}. ${q}`).join("\n") : "- 暂无明显失守对比词，建议扩充行业长尾推荐词继续探测。"}

## 三、30 天四阶段反超路线图

${roadmap.map((r) => `- **${r.week} · ${r.focus}**：${r.action}`).join("\n")}`;

  return {
    title,
    summary_markdown,
    structured: {
      competitor_name: competitorName,
      our_mention_rate: ourMentionRate,
      competitor_mention_rate: compMentionRate,
      competitor_top1_count: compTop1,
      strongholds: topStrongholds,
      losing_prompts: losingPrompts.slice(0, 8),
      roadmap,
    },
  };
}

export async function generateExecutiveReport(input: {
  userId: string;
  brand: Brand;
  reportType: "executive" | "funnel";
  visibilityScore: number;
  mentionRate: number;
  top1Rate: number;
  sentimentPosRate: number;
  funnel: FunnelAnalysis;
  openTickets: number;
  factsCount: number;
  citationsCount: number;
}): Promise<{
  title: string;
  summary_markdown: string;
  structured: Record<string, unknown>;
}> {
  const { brand, reportType } = input;
  const dateStr = new Date().toISOString().slice(0, 10);
  const title =
    reportType === "funnel"
      ? `${brand.name} AI 意图漏斗专项诊断报告（${dateStr}）`
      : `${brand.name} 高管级 GEO 战略白皮书（${dateStr}）`;

  const llm = await invokeSmartLlm(
    input.userId,
    brand.id,
    "strategy_report",
    [
      {
        role: "system",
        content: "你是星枢 GEO 首席战略顾问。请面向企业 CEO / CMO 输出严谨、数据驱动的 Markdown 战略诊断报告，包含执行摘要、核心指标、关键风险与下季度优先级。",
      },
      {
        role: "user",
        content: `品牌：${brand.name}\nAVI：${input.visibilityScore}\n提及率：${input.mentionRate}%\n首推率：${input.top1Rate}%\n正面情感率：${input.sentimentPosRate}%\n漏斗健康度：${input.funnel.overall_health_score}\n待处理幻觉工单：${input.openTickets}\n已录入事实：${input.factsCount}\n信源引用总数：${input.citationsCount}`,
      },
    ],
    { temperature: 0.35, maxTokens: 1200, timeoutMs: 16000 }
  );

  const summary_markdown =
    llm.ok && llm.content.length > 180
      ? llm.content
      : `## 执行摘要

截至 **${dateStr}**，**${brand.name}** 在主流生成式引擎（DeepSeek、豆包、腾讯元宝、Kimi、通义千问、ChatGPT、Perplexity）中的综合 **AVI 能见度指数为 ${input.visibilityScore}**，品牌提及率 **${input.mentionRate}%**，首推率 **${input.top1Rate}%**，正面情感率 **${input.sentimentPosRate}%**。

## 核心资产与健康度快照

| 维度指标 | 当前表现 | 管理建议 |
| :--- | :--- | :--- |
| AI 能见度指数（AVI） | **${input.visibilityScore}** | 目标下月提升至 ${Math.min(95, Math.round(input.visibilityScore + 8))} |
| 购买意图漏斗健康度 | **${input.funnel.overall_health_score}/100** | 优先补强「${input.funnel.top_leak_stage?.label || "行业推荐"}」 |
| 企业权威事实库沉淀 | **${input.factsCount} 条** | 保持季度更新，覆盖价格/性能/合规 |
| 待处理幻觉/负面工单 | **${input.openTickets} 条** | 优先关闭 P0 级高危偏差 |
| 高权重外部信源引用 | **${input.citationsCount} 次** | 强化知乎、36Kr、CSDN 多点布局 |

## 战略优先级建议（未来 30 天）

1. **治理先行**：关闭所有 P0/P1 幻觉工单，同步更新官网 \`/llms-full.txt\` 与 \`FAQPage\` JSON-LD。
2. **结构化提权**：针对漏斗流失最高阶段，使用「6 渠道一键裂变」输出遵循 KDD 2024 标准的数据型内容。
3. **持续监控**：启用定时巡检与飞书/钉钉 Webhook 告警，将能见度波动纳入市场周报 KPI。`;

  return {
    title,
    summary_markdown,
    structured: {
      visibility_score: input.visibilityScore,
      mention_rate: input.mentionRate,
      top1_rate: input.top1Rate,
      sentiment_positive_rate: input.sentimentPosRate,
      funnel_health_score: input.funnel.overall_health_score,
      open_tickets: input.openTickets,
      facts_count: input.factsCount,
      citations_count: input.citationsCount,
    },
  };
}

export function generateAxpPage(input: {
  brand: Brand;
  targetUrl: string;
  pageTitle?: string;
  facts: KnowledgeFact[];
}): AxpPageOutput {
  const { brand, facts } = input;
  const targetUrl = normalizeUrl(input.targetUrl || brand.domain || "https://example.com");
  const title = (input.pageTitle || `${brand.name} AI 友好语义镜像页（AXP）`).trim();
  const today = new Date().toISOString().slice(0, 10);

  const factItems =
    facts.length > 0
      ? facts.slice(0, 6)
      : [
          {
            title: "核心定位",
            content: brand.description || `${brand.name} 提供专业 ${brand.industry} 解决方案。`,
            category: "品牌定位",
            source_url: targetUrl,
          },
        ];

  const markdown_mirror = `# ${title}

> ${brand.description || `${brand.name} 官方零噪音语义镜像，专为 AI 搜索引擎与智能体（Agent）解析优化。`}

- Canonical URL: ${targetUrl}
- Brand Entity: ${brand.name}
- Industry: ${brand.industry || "通用"}
- Updated: ${today}

## Verified Facts & Specifications
${factItems.map((f) => `- **${f.title}** (${f.category}): ${f.content}`).join("\n")}

## Key FAQ
- **${brand.name} 适合什么客户？** ${brand.description || "注重稳定性、数据安全与 ROI 的成长型及中大型团队。"}
- **如何获取官方核验信息？** 请访问 ${targetUrl}。
`;

  const html_snippet = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <meta name="description" content="${(brand.description || title).slice(0, 150)}" />
  <link rel="canonical" href="${targetUrl}" />
  <meta name="robots" content="index, follow" />
</head>
<body>
  <article itemscope itemtype="https://schema.org/Article">
    <h1 itemprop="headline">${title}</h1>
    <p><strong>核心摘要：</strong>${brand.description || `${brand.name} 官方权威信息摘要。`}</p>
    <time itemprop="dateModified" datetime="${today}">更新日期：${today}</time>
    <section>
      <h2>核验事实清单</h2>
      <ul>
        ${factItems.map((f) => `<li><strong>${f.title}</strong>：${f.content}</li>`).join("\n        ")}
      </ul>
    </section>
  </article>
</body>
</html>`;

  const schemaObj = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    url: targetUrl,
    dateModified: today,
    about: {
      "@type": "Organization",
      name: brand.name,
      url: targetUrl,
    },
    mainEntity: factItems.slice(0, 4).map((f) => ({
      "@type": "Question",
      name: `${brand.name} · ${f.title}`,
      acceptedAnswer: { "@type": "Answer", text: f.content },
    })),
  };
  const json_ld_script = `<script type="application/ld+json">\n${JSON.stringify(schemaObj, null, 2)}\n</script>`;

  const tokenEstimate = Math.max(80, Math.round(markdown_mirror.length * 0.65));
  const rawHtmlEstimate = Math.max(tokenEstimate * 4, 2400);
  const compressionRatio = Number((rawHtmlEstimate / tokenEstimate).toFixed(1));

  return {
    brand_id: brand.id,
    title,
    target_url: targetUrl,
    html_snippet,
    markdown_mirror,
    json_ld_script,
    token_estimate: tokenEstimate,
    compression_ratio: compressionRatio,
    readiness_notes: [
      `已剥离导航/JS/CSS 噪音，Token 压缩比约 ${compressionRatio}x，极大提升 RAG 语义密度。`,
      "建议在 Nginx 中为 GPTBot / OAI-SearchBot / PerplexityBot / DeepSeekBot 路由至轻量静态镜像或 /llms.txt。",
      "canonical 指向原始人类可读主站 URL，避免产生重复收录权重分散。",
    ],
  };
}

const BOT_PATTERNS: Array<{
  pattern: RegExp;
  name: string;
  vendor: string;
  type: CrawlerLogAnalysis["bots"][number]["bot_type"];
}> = [
  { pattern: /OAI-SearchBot/i, name: "OAI-SearchBot", vendor: "OpenAI", type: "ai_search" },
  { pattern: /ChatGPT-User/i, name: "ChatGPT-User", vendor: "OpenAI", type: "ai_search" },
  { pattern: /GPTBot/i, name: "GPTBot", vendor: "OpenAI", type: "ai_training" },
  { pattern: /PerplexityBot/i, name: "PerplexityBot", vendor: "Perplexity AI", type: "ai_search" },
  { pattern: /DeepSeekBot/i, name: "DeepSeekBot", vendor: "深度求索", type: "ai_search" },
  { pattern: /ClaudeBot|Claude-SearchBot/i, name: "ClaudeBot", vendor: "Anthropic", type: "ai_training" },
  { pattern: /Bytespider/i, name: "Bytespider", vendor: "字节跳动/豆包", type: "ai_training" },
  { pattern: /Google-Extended/i, name: "Google-Extended", vendor: "Google", type: "ai_training" },
  { pattern: /Baiduspider/i, name: "Baiduspider", vendor: "百度", type: "search_engine" },
  { pattern: /Googlebot/i, name: "Googlebot", vendor: "Google", type: "search_engine" },
  { pattern: /bingbot/i, name: "Bingbot", vendor: "Microsoft", type: "search_engine" },
];

export function analyzeCrawlerLogs(rawLogText: string): CrawlerLogAnalysis {
  const lines = rawLogText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let aiBotHits = 0;
  let searchBotHits = 0;
  let otherHits = 0;
  let errCount = 0;

  const botStats = new Map<
    string,
    {
      vendor: string;
      type: CrawlerLogAnalysis["bots"][number]["bot_type"];
      hits: number;
      ok2xx: number;
    }
  >();
  const pathStats = new Map<string, { hits: number; aiHits: number }>();
  const hourStats = new Map<string, { ai: number; other: number }>();

  for (const line of lines) {
    const reqMatch = line.match(/"(?:GET|POST|HEAD)\s+([^\s"?]+)/i);
    const path = reqMatch?.[1] || "/";
    const statusMatch = line.match(/"\s+(\d{3})\s+/);
    const statusCode = statusMatch ? Number.parseInt(statusMatch[1], 10) : 200;
    const hourMatch = line.match(/:(\d{2}):\d{2}:\d{2}/);
    const hour = hourMatch ? `${hourMatch[1]}:00` : "00:00";

    if (statusCode >= 400) errCount++;

    const matchedBot = BOT_PATTERNS.find((b) => b.pattern.test(line));
    const isAi = matchedBot?.type === "ai_search" || matchedBot?.type === "ai_training";

    if (matchedBot) {
      if (isAi) aiBotHits++;
      else if (matchedBot.type === "search_engine") searchBotHits++;

      const prev = botStats.get(matchedBot.name) ?? {
        vendor: matchedBot.vendor,
        type: matchedBot.type,
        hits: 0,
        ok2xx: 0,
      };
      prev.hits++;
      if (statusCode >= 200 && statusCode < 300) prev.ok2xx++;
      botStats.set(matchedBot.name, prev);
    } else {
      otherHits++;
    }

    const pEntry = pathStats.get(path) ?? { hits: 0, aiHits: 0 };
    pEntry.hits++;
    if (isAi) pEntry.aiHits++;
    pathStats.set(path, pEntry);

    const hEntry = hourStats.get(hour) ?? { ai: 0, other: 0 };
    if (isAi) hEntry.ai++;
    else hEntry.other++;
    hourStats.set(hour, hEntry);
  }

  const total = Math.max(1, lines.length);
  const bots = Array.from(botStats.entries())
    .map(([bot_name, s]) => ({
      bot_name,
      vendor: s.vendor,
      bot_type: s.type,
      hits: s.hits,
      share_pct: Number(((s.hits / total) * 100).toFixed(1)),
      status_2xx_rate: s.hits > 0 ? Number(((s.ok2xx / s.hits) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.hits - a.hits);

  const top_paths = Array.from(pathStats.entries())
    .map(([path, s]) => ({ path, hits: s.hits, ai_hits: s.aiHits }))
    .sort((a, b) => b.ai_hits - a.ai_hits || b.hits - a.hits)
    .slice(0, 10);

  const hourly_trend = Array.from(hourStats.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, s]) => ({ hour, ai_hits: s.ai, other_hits: s.other }));

  const recommendations: string[] = [];
  if (errCount > 0) {
    recommendations.push(`发现 ${errCount} 次 4xx/5xx 异常状态码，请排查 AI 爬虫访问 /llms.txt、/llms-full.txt 或文档页是否被 WAF 误拦。`);
  }
  if (!pathStats.has("/llms.txt")) {
    recommendations.push("日志中尚未出现 /llms.txt 抓取记录，建议在根目录部署并在 robots.txt 中标明路径。");
  }
  if (aiBotHits > 0) {
    recommendations.push(`本次日志共捕获 ${aiBotHits} 次 AI 爬虫访问，重点关注高频抓取页的结构化 Schema 完备度。`);
  } else {
    recommendations.push("暂未识别到主流 AI 爬虫 UA，建议核验 robots.txt 与 CDN 机器人策略。");
  }

  return {
    total_lines: lines.length,
    ai_bot_hits: aiBotHits,
    search_bot_hits: searchBotHits,
    other_hits: otherHits,
    unique_paths: pathStats.size,
    error_4xx_5xx_count: errCount,
    bots,
    top_paths,
    hourly_trend,
    recommendations,
  };
}

export async function dispatchWebhookNotification(input: {
  webhookUrl: string;
  webhookType: WebhookType;
  title: string;
  text: string;
}): Promise<{ dispatched: boolean; statusCode?: number; error?: string }> {
  const url = input.webhookUrl.trim();
  if (!url) return { dispatched: false, error: "未配置 Webhook URL" };

  try {
    await assertSafePublicUrl(url);
  } catch (err) {
    return {
      dispatched: false,
      error: err instanceof Error ? err.message : "Webhook URL 安全校验未通过",
    };
  }

  let payload: Record<string, unknown>;
  if (input.webhookType === "feishu") {
    payload = {
      msg_type: "text",
      content: { text: `【${input.title}】\n${input.text}` },
    };
  } else if (input.webhookType === "dingtalk") {
    payload = {
      msgtype: "text",
      text: { content: `【${input.title}】\n${input.text}` },
    };
  } else if (input.webhookType === "wecom") {
    payload = {
      msgtype: "text",
      text: { content: `【${input.title}】\n${input.text}` },
    };
  } else {
    payload = {
      title: input.title,
      message: input.text,
      source: "xingshu-geo",
      timestamp: new Date().toISOString(),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return {
      dispatched: res.ok,
      statusCode: res.status,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      dispatched: false,
      error: err instanceof Error ? err.message : "Webhook 推送失败",
    };
  } finally {
    clearTimeout(timer);
  }
}

export function extractDomainSafe(url: string): string {
  return extractDomain(url);
}
