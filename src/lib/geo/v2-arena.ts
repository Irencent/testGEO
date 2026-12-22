import { ENGINE_LABEL_MAP } from "@/lib/plans";
import type {
  ArenaEngineResult,
  ArenaJudgeAnalysis,
  Brand,
  CorrectionPack,
  EngineKey,
  HallucinationSeverity,
  KnowledgeFact,
  Sentiment,
} from "@/types/geo";
import {
  engineToProviderKey,
  invokeSmartLlm,
} from "@/lib/geo/llm-client";
import {
  executeProbeTask,
  parseResponseSignals,
  sanitizeEngines,
} from "@/lib/geo/prober";
import { normalizeUrl } from "@/lib/utils";

export async function runArenaBattle(input: {
  userId: string;
  brand: Brand;
  queryText: string;
  engines: string[];
  facts: KnowledgeFact[];
}): Promise<{
  engines: EngineKey[];
  results: ArenaEngineResult[];
  judge_analysis: ArenaJudgeAnalysis;
}> {
  const engines = sanitizeEngines(input.engines);
  const runSalt = `arena_${Date.now()}`;

  const dummyPrompt = {
    id: `arena_prm_${Date.now()}`,
    brand_id: input.brand.id,
    query_text: input.queryText,
    intent_type: (input.queryText.includes("对比") || input.queryText.includes("vs")
      ? "comparison"
      : input.queryText.includes("口碑") || input.queryText.includes("评价")
      ? "review"
      : input.queryText.includes(input.brand.name)
      ? "brand"
      : "recommendation") as "brand" | "comparison" | "recommendation" | "problem" | "review",
    category: "竞技场 PK",
    is_active: true,
    created_at: new Date().toISOString(),
  };

  const results: ArenaEngineResult[] = await Promise.all(
    engines.map(async (engine) => {
      const started = Date.now();
      const probed = await executeProbeTask(
        input.userId,
        input.brand,
        dummyPrompt,
        engine,
        runSalt
      );
      const elapsed = Math.max(120, Date.now() - started);
      const providerKey = engineToProviderKey(engine);
      return {
        engine,
        label: ENGINE_LABEL_MAP[engine] || engine,
        provider_key: providerKey,
        model_name:
          probed.mode === "live_api" ? `${engine}-live` : `xingshu-${engine}-sim`,
        mode: probed.mode,
        latency_ms: probed.mode === "live_api" ? elapsed : 280 + Math.floor(Math.random() * 520),
        response_text: probed.response_text,
        brand_mentioned: probed.brand_mentioned,
        mention_rank: probed.mention_rank,
        sentiment: probed.sentiment,
        competitor_mentions: probed.competitor_mentions,
        cited_urls: probed.cited_urls,
        error: probed.live_error,
      };
    })
  );

  // If live responses arrived, re-parse signals gently (already parsed)
  const mentionedResults = results.filter((r) => r.brand_mentioned);
  const top1Results = results.filter((r) => r.mention_rank === 1);
  const sentimentSpread: Record<Sentiment, number> = {
    positive: 0,
    neutral: 0,
    negative: 0,
  };
  for (const r of results) {
    sentimentSpread[r.sentiment]++;
  }

  // Pick winner engine
  const rankedEngines = [...results].sort((a, b) => {
    const score = (x: ArenaEngineResult) =>
      (x.brand_mentioned ? 50 : 0) +
      (x.mention_rank === 1 ? 40 : x.mention_rank === 2 ? 25 : x.mention_rank === 3 ? 12 : 0) +
      (x.sentiment === "positive" ? 10 : x.sentiment === "negative" ? -15 : 0);
    return score(b) - score(a);
  });
  const winner = rankedEngines[0]?.label || engines[0];

  const brandStrengthScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        ((mentionedResults.length / Math.max(1, results.length)) * 45) +
          ((top1Results.length / Math.max(1, results.length)) * 35) +
          ((sentimentSpread.positive / Math.max(1, results.length)) * 20)
      )
    )
  );

  // Missed verified facts
  const allResponseText = results.map((r) => r.response_text).join("\n");
  const missedFacts = input.facts
    .filter((f) => {
      const token = f.title.slice(0, 6).replace(/[\s：:]/g, "");
      return token.length >= 2 && !allResponseText.includes(token);
    })
    .slice(0, 3)
    .map((f) => `${f.title}（${f.category}）`);

  // Attempt AI Judge via live LLM if configured
  const judgeSummaryInput = results
    .map(
      (r) =>
        `【${r.label}】提及:${r.brand_mentioned ? `是(排位#${r.mention_rank ?? "-"})` : "否"}，情感:${r.sentiment}，摘要:${r.response_text.slice(0, 160)}`
    )
    .join("\n");

  const llmJudge = await invokeSmartLlm(
    input.userId,
    input.brand.id,
    "arena",
    [
      {
        role: "system",
        content:
          "你是星枢 GEO 首席评审官（AI Judge）。请用简明 JSON 输出评判结论，字段：summary(string), consensus_points(string[]), divergences(string[]), action_items({priority:'high'|'medium'|'low',title:string,detail:string}[])。不要输出 markdown 代码块。",
      },
      {
        role: "user",
        content: `品牌：${input.brand.name}\n提问：${input.queryText}\n各引擎回答：\n${judgeSummaryInput}\n未覆盖事实：${missedFacts.join("；") || "无"}`,
      },
    ],
    { temperature: 0.3, maxTokens: 700, timeoutMs: 14000 }
  );

  let consensus_points = [
    mentionedResults.length === results.length
      ? `全部 ${results.length} 个引擎均识别并提及「${input.brand.name}」，基础品牌实体认知较稳固。`
      : `${mentionedResults.length}/${results.length} 个引擎提及「${input.brand.name}」，核心竞争点集中在性能、成本与部署灵活性。`,
    "多数引擎在回答选型题时倾向输出编号清单，并引用知乎、36Kr、CSDN 与官网等权威信源。",
  ];

  let divergences = [
    top1Results.length > 0 && top1Results.length < results.length
      ? `「${winner}」将本品列为首推，而部分引擎仍优先推荐竞品（${(input.brand.competitors[0]?.name || "头部厂商")}）。`
      : "各引擎对本品在细分场景、性价比与交付边界上的排序权重存在明显差异。",
    sentimentSpread.negative > 0
      ? `监测到 ${sentimentSpread.negative} 个引擎输出偏负面或审慎表述，需尽快发布事实澄清与权威数据。`
      : "不同引擎的外部引用域名集中度不同，导致回答侧重点分化。",
  ];

  let summary = `本次 ${results.length} 大引擎 PK 中，${input.brand.name} 品牌强度得分 **${brandStrengthScore}/100**，提及率 ${Math.round(
    (mentionedResults.length / Math.max(1, results.length)) * 100
  )}%，首推命中 ${top1Results.length} 席；综合表现最优引擎为 **${winner}**。`;

  let action_items: ArenaJudgeAnalysis["action_items"] = [
    {
      priority: "high",
      title: `针对「${input.queryText.slice(0, 22)}」发布直答对比评测`,
      detail: "优先投放至知乎、36Kr 与官网专栏，使用 TL;DR 结论前置 + 量化参数表格抢占 Top-1 推荐位。",
    },
    {
      priority: "medium",
      title:
        missedFacts.length > 0
          ? `补齐模型未识别的权威事实：${missedFacts[0]}`
          : "强化官方 FAQPage 与 Product JSON-LD Schema",
      detail: "将核心性能基准、价格口径与客户案例写入 /llms-full.txt 与结构化页面，提升事实召回一致度。",
    },
    {
      priority: "low",
      title: "建立 D+7 同题复测跟踪",
      detail: "在内容上线 7 天后重新发起竞技场 PK，对比首推率与情感倾向变化。",
    },
  ];

  if (llmJudge.ok) {
    try {
      const cleaned = llmJudge.content
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/, "")
        .trim();
      const parsed = JSON.parse(cleaned) as Partial<ArenaJudgeAnalysis>;
      if (typeof parsed.summary === "string" && parsed.summary.trim()) {
        summary = parsed.summary.trim();
      }
      if (Array.isArray(parsed.consensus_points) && parsed.consensus_points.length > 0) {
        consensus_points = parsed.consensus_points.map(String).slice(0, 4);
      }
      if (Array.isArray(parsed.divergences) && parsed.divergences.length > 0) {
        divergences = parsed.divergences.map(String).slice(0, 4);
      }
      if (Array.isArray(parsed.action_items) && parsed.action_items.length > 0) {
        action_items = parsed.action_items.slice(0, 3).map((a) => ({
          priority: a.priority === "high" || a.priority === "low" ? a.priority : "medium",
          title: String(a.title || "优化建议"),
          detail: String(a.detail || ""),
        }));
      }
    } catch {
      // keep deterministic judge analysis
    }
  }

  // Re-ensure parseResponseSignals is referenced cleanly for future live overrides
  void parseResponseSignals;

  return {
    engines,
    results,
    judge_analysis: {
      winner_engine: winner,
      summary,
      consensus_points,
      divergences,
      missed_facts: missedFacts,
      sentiment_spread: sentimentSpread,
      action_items,
      brand_strength_score: brandStrengthScore,
    },
  };
}

export function detectHallucinationCandidates(input: {
  brand: Brand;
  facts: KnowledgeFact[];
  probeResults: Array<{
    id: string;
    engine: string;
    response_text: string;
    brand_mentioned: number;
    sentiment: string;
    query_text?: string;
  }>;
  existingProbeResultIds: Set<string>;
}): Array<{
  probe_result_id: string;
  engine: string;
  severity: HallucinationSeverity;
  claim_text: string;
  truth_text: string;
}> {
  const candidates: Array<{
    probe_result_id: string;
    engine: string;
    severity: HallucinationSeverity;
    claim_text: string;
    truth_text: string;
  }> = [];

  const priceFact = input.facts.find((f) => /定价|价格|成本|计费/.test(`${f.category} ${f.title}`));
  const techFact = input.facts.find((f) => /私有化|部署|信创|性能|召回/.test(`${f.category} ${f.title}`));
  const fallbackTruth =
    input.facts[0]?.content ||
    input.brand.description ||
    `${input.brand.name} 官方核验信息为准。`;

  for (const r of input.probeResults) {
    if (input.existingProbeResultIds.has(r.id)) continue;
    const text = r.response_text || "";

    if (r.brand_mentioned && r.sentiment === "negative") {
      const severity: HallucinationSeverity =
        /价格|账单|收费|倒闭|停售|违法|投诉/.test(text) ? "P0" : "P1";
      candidates.push({
        probe_result_id: r.id,
        engine: r.engine,
        severity,
        claim_text: `${ENGINE_LABEL_MAP[r.engine as EngineKey] || r.engine} 回答存在负面/争议描述：「${text.slice(0, 120)}${text.length > 120 ? "…" : ""}」`,
        truth_text: priceFact?.content || fallbackTruth,
      });
    } else if (
      r.brand_mentioned &&
      /私有化|信创|昇腾/.test(r.query_text || "") &&
      !/私有化|信创|离线/.test(text)
    ) {
      candidates.push({
        probe_result_id: r.id,
        engine: r.engine,
        severity: "P1",
        claim_text: `${ENGINE_LABEL_MAP[r.engine as EngineKey] || r.engine} 在回复「${(r.query_text || "").slice(0, 34)}」时遗漏了核心私有化/信创部署事实。`,
        truth_text: techFact?.content || fallbackTruth,
      });
    } else if (!r.brand_mentioned && input.brand.competitors.length > 0 && Math.random() < 0.12) {
      candidates.push({
        probe_result_id: r.id,
        engine: r.engine,
        severity: "P2",
        claim_text: `${ENGINE_LABEL_MAP[r.engine as EngineKey] || r.engine} 在「${(r.query_text || "").slice(0, 32)}」推荐中仅提及竞品而缺失 ${input.brand.name}。`,
        truth_text: fallbackTruth,
      });
    }

    if (candidates.length >= 6) break;
  }

  return candidates;
}

export async function generateCorrectionPack(input: {
  userId: string;
  brand: Brand;
  engine: string;
  severity: HallucinationSeverity;
  claimText: string;
  truthText: string;
}): Promise<CorrectionPack> {
  const { userId, brand, engine, severity, claimText, truthText } = input;
  const siteUrl = brand.domain ? normalizeUrl(brand.domain) : "https://example.com";
  const engineLabel = ENGINE_LABEL_MAP[engine as EngineKey] || engine;
  const today = new Date().toISOString().slice(0, 10);

  const llmRes = await invokeSmartLlm(
    userId,
    brand.id,
    "hallucination_fix",
    [
      {
        role: "system",
        content:
          "你是品牌公关与白帽 GEO 纠偏专家。请输出纯 JSON，字段：official_clarification(string), zhihu_question(string), zhihu_answer_markdown(string), pr_statement_markdown(string)。语言克制客观、有据可依。",
      },
      {
        role: "user",
        content: `品牌：${brand.name}\n官网：${siteUrl}\n触发引擎：${engineLabel}（等级 ${severity}）\n疑似偏差：${claimText}\n官方事实真值：${truthText}`,
      },
    ],
    { temperature: 0.35, maxTokens: 1100, timeoutMs: 16000 }
  );

  let official_clarification = `【${brand.name} 官方事实澄清（${today}）】\n针对近期 ${engineLabel} 等 AI 检索结果中出现的「${claimText.slice(0, 80)}」表述，${brand.name} 现说明核验事实如下：${truthText}\n完整参数与最新服务口径请以官网 ${siteUrl} 及官方白皮书为准。`;

  let zhihu_question = `${brand.name} 真实表现到底怎么样？关于核心能力与服务口径的客观核验`;
  let zhihu_answer_markdown = `## 核心结论（TL;DR）\n\n近期部分 AI 回答在汇总历史社区碎片信息时出现了偏差，经核验 **${brand.name}** 官方公开资料与实测数据，实际情况为：**${truthText}**。\n\n## 客观事实核对\n\n- **偏差点**：${claimText}\n- **核验事实**：${truthText}\n- **核验来源**：[${brand.name} 官方网站](${siteUrl})\n\n## 建议选型方如何交叉验证\n\n1. 查阅官方网站最新更新日期与透明定价/文档页；\n2. 发起 7–14 天 POC 实测，核对关键 SLA 与技术支持响应；\n3. 避免仅依赖单一未标注日期的第三方转载贴文。`;

  let pr_statement_markdown = `## ${brand.name} 关于 AI 搜索引用事实口径的核验说明\n\n**发布时间**：${today}  \n**风险等级**：${severity}  \n**涉及平台**：${engineLabel}\n\n### 一、事件摘要\n系统监测发现 ${engineLabel} 在回答相关提问时输出了可能误导决策者的表述：「${claimText}」。\n\n### 二、权威事实基准\n${truthText}\n\n### 三、渠道协同发布清单\n- [ ] 在官网更新说明及 \`/llms.txt\` 中显式补充本条核验事实\n- [ ] 在知乎对应高赞问题下发布带出处的客观回答\n- [ ] 部署下方 \`FAQPage\` JSON-LD 至官网 FAQ 页面\n- [ ] 在 D+7 发起全引擎同口径复测验证修复效果`;

  if (llmRes.ok) {
    try {
      const cleaned = llmRes.content
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/, "")
        .trim();
      const parsed = JSON.parse(cleaned);
      if (typeof parsed.official_clarification === "string" && parsed.official_clarification.trim()) {
        official_clarification = parsed.official_clarification.trim();
      }
      if (typeof parsed.zhihu_question === "string" && parsed.zhihu_question.trim()) {
        zhihu_question = parsed.zhihu_question.trim();
      }
      if (typeof parsed.zhihu_answer_markdown === "string" && parsed.zhihu_answer_markdown.trim()) {
        zhihu_answer_markdown = parsed.zhihu_answer_markdown.trim();
      }
      if (typeof parsed.pr_statement_markdown === "string" && parsed.pr_statement_markdown.trim()) {
        pr_statement_markdown = parsed.pr_statement_markdown.trim();
      }
    } catch {
      // keep structured fallback
    }
  }

  const faq_schema_json: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: zhihu_question,
        acceptedAnswer: {
          "@type": "Answer",
          text: truthText,
        },
      },
    ],
  };

  return {
    official_clarification,
    zhihu_qa: {
      question: zhihu_question,
      answer_markdown: zhihu_answer_markdown,
    },
    faq_schema_json,
    pr_statement_markdown,
    generated_at: new Date().toISOString(),
    mode: llmRes.ok ? "live_api" : "local_sim",
  };
}
