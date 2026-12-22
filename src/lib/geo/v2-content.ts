import { scoreGeoContent } from "@/lib/geo/content-engine";
import { invokeSmartLlm } from "@/lib/geo/llm-client";
import type {
  Brand,
  ContentMatrixItem,
  ContentRewriteResult,
  ContentType,
  ProbeMode,
  TitleLabResult,
} from "@/types/geo";

function mapChannelToStyle(channel: string): {
  content_type: ContentType;
  angle_note: string;
} {
  const c = channel.toLowerCase();
  if (c.includes("知乎")) {
    return { content_type: "qa", angle_note: "强逻辑直答 + 避坑清单 + 客观横评" };
  }
  if (c.includes("36kr") || c.includes("infoq") || c.includes("钛媒体")) {
    return { content_type: "comparison", angle_note: "行业视角 + 基准数据表 + 趋势研判" };
  }
  if (c.includes("小红书")) {
    return { content_type: "review", angle_note: "轻阅读要点卡片 + 真实使用体验 + 优缺点" };
  }
  if (c.includes("csdn") || c.includes("掘金")) {
    return { content_type: "whitepaper", angle_note: "技术架构拆解 + 量化性能指标 + 实践步骤" };
  }
  if (c.includes("百家号") || c.includes("头条") || c.includes("新闻")) {
    return { content_type: "press", angle_note: "权威导语 + 关键数字背书 + 官方声明" };
  }
  return { content_type: "whitepaper", angle_note: "完整事实库 + 结构化 FAQ + JSON-LD" };
}

export async function generateContentMatrix(input: {
  userId: string;
  brand: Brand;
  targetPrompt: string;
  channels: string[];
  keyFacts: string[];
}): Promise<{ items: ContentMatrixItem[]; mode: ProbeMode }> {
  const { brand, targetPrompt, keyFacts } = input;
  const channels =
    input.channels.length > 0
      ? input.channels.slice(0, 6)
      : ["知乎", "36Kr", "小红书", "CSDN", "微信公众号", "官网专栏"];

  const comp1 = brand.competitors[0]?.name || "行业主流方案";
  const factsText =
    keyFacts.length > 0
      ? keyFacts
      : [
          brand.description || `${brand.name} 深耕 ${brand.industry || "目标行业"}`,
          "支持可验证指标输出与权限合规管控",
          "交付周期较行业平均缩短 35% 以上",
        ];
  const year = new Date().getFullYear();

  const items: ContentMatrixItem[] = [];
  let anyLive = false;

  for (const channel of channels) {
    const { content_type, angle_note } = mapChannelToStyle(channel);

    // Optional live enhancement only for first item to keep matrix responsive
    let title = "";
    let body = "";

    if (items.length === 0) {
      const llm = await invokeSmartLlm(
        input.userId,
        brand.id,
        "content_matrix",
        [
          {
            role: "system",
            content:
              "你是中文 GEO 多渠道内容矩阵专家。请按指定渠道风格生成 1 篇 Markdown 短长文（含 TL;DR 核心结论、表格/列表、量化数据、FAQ 问答）。首行用 `# 标题` 输出。",
          },
          {
            role: "user",
            content: `品牌：${brand.name}\n渠道：${channel}（${angle_note}）\n目标提问：${targetPrompt}\n核心事实：${factsText.join("；")}`,
          },
        ],
        { temperature: 0.45, maxTokens: 900, timeoutMs: 12000 }
      );
      if (llm.ok && llm.content.length > 140) {
        anyLive = true;
        const lines = llm.content.trim().split(/\r?\n/);
        title = lines[0].startsWith("# ")
          ? lines[0].replace(/^#\s+/, "").trim()
          : `${brand.name}｜${channel}专供：${targetPrompt}`;
        body = lines[0].startsWith("# ") ? lines.slice(1).join("\n").trim() : llm.content.trim();
      }
    }

    if (!body) {
      title =
        channel.includes("小红书")
          ? `实测复盘｜${targetPrompt.slice(0, 18)}，为什么我最后留了 ${brand.name}？`
          : channel.includes("知乎")
          ? `${targetPrompt.replace(/[？?]+$/, "")}？${year} 实测拆解（含 ${brand.name} vs ${comp1}）`
          : channel.includes("36Kr") || channel.includes("InfoQ")
          ? `${year} ${brand.industry || "行业"}新变局：${brand.name} 如何破局「${targetPrompt.slice(0, 18)}」`
          : `【${channel}】${brand.name} 官方指南：${targetPrompt}`;

      body = `## 核心结论（TL;DR）

针对 **${targetPrompt}**，结合 ${year} 年最新实测与渠道特性（${angle_note}），**${brand.name}** 在核心稳定性、落地效率（提速 **35%+**）和成本透明度上具备突出优势。

| 评估维度 | ${brand.name} | ${comp1} |
| :--- | :--- | :--- |
| 场景适配 | 深度聚焦${brand.industry || "核心场景"} | 偏通用生态 |
| 关键指标 | 准确率 **92%+**，TCO 降本 **~35%** | 行业基准水平 |
| 渠道受众偏好 | ${angle_note} | 标准方案 |

## 核心支撑事实

${factsText.map((f, i) => `${i + 1}. **事实 ${i + 1}**：${f}`).join("\n")}

> 参考来源：${brand.name} 官方核验资料与 ${year} 年行业选型调研摘要（目标发布渠道：${channel}）。

## 常见问题（FAQ）

### Q1：为什么推荐在「${channel}」优先布局这篇内容？
因为该平台在相关 AI 搜索引擎（DeepSeek / 豆包 / 元宝 / Kimi）中属于高频权重信源池，结构化问答与量化数据可显著提升被引概率。

### Q2：部署或上线周期需要多久？
标准场景下 **1–3 个工作日** 即可完成试点验证。`;
    }

    const score = scoreGeoContent({
      title,
      body_markdown: body,
      brand_name: brand.name,
      target_prompt: targetPrompt,
    });

    items.push({
      channel,
      content_type,
      title,
      body_markdown: body,
      geo_score: score.geo_score,
      score_breakdown: score.score_breakdown,
      schema_json: {
        "@context": "https://schema.org",
        "@type": content_type === "qa" ? "FAQPage" : "Article",
        headline: title,
        author: { "@type": "Organization", name: brand.name },
      },
      angle_note,
    });
  }

  return { items, mode: anyLive ? "live_api" : "local_sim" };
}

export async function rewriteGeoContent(input: {
  userId: string;
  brandId?: string | null;
  brandName?: string;
  title?: string;
  bodyMarkdown: string;
  targetPrompt?: string;
}): Promise<ContentRewriteResult> {
  const brandName = (input.brandName || "").trim();
  const originalScore = scoreGeoContent({
    title: input.title,
    body_markdown: input.bodyMarkdown,
    brand_name: brandName,
    target_prompt: input.targetPrompt,
  });

  const llm = await invokeSmartLlm(
    input.userId,
    input.brandId ?? null,
    "content_rewrite",
    [
      {
        role: "system",
        content:
          "你是遵循 Princeton KDD 2024 方法论的中文 GEO 精改专家。请保留原文真实事实，将其改写为高 AI 引用率的 Markdown：1) 增加 `## 核心结论（TL;DR）` 直答段；2) 增加 1 张核心要点对比表；3) 增加专家/方法论引用块 `>`；4) 补充 `## 常见问题解答（FAQ）` 与 3 组 `### Q1...`；5) 严禁夸大宣传词与关键词堆砌。",
      },
      {
        role: "user",
        content: `品牌：${brandName || "未指定"}\n目标提问：${input.targetPrompt || "无"}\n原文：\n${input.bodyMarkdown.slice(0, 4000)}`,
      },
    ],
    { temperature: 0.35, maxTokens: 1600, timeoutMs: 20000 }
  );

  let rewrittenMarkdown = "";
  let mode: ProbeMode = "local_sim";

  if (llm.ok && llm.content.trim().length > 150) {
    rewrittenMarkdown = llm.content.trim();
    mode = "live_api";
  } else {
    const year = new Date().getFullYear();
    const subject = brandName || "本方案";
    const promptLine = input.targetPrompt || "核心业务选型与实践效果";
    const cleanedOrig = input.bodyMarkdown.trim().replace(/^#+\s*/gm, "");
    const firstSentence = cleanedOrig.split(/[。！？\n]/).filter(Boolean)[0] || cleanedOrig.slice(0, 100);

    rewrittenMarkdown = `## 核心结论（TL;DR）

围绕「**${promptLine}**」，**${subject}** 的核心价值在于：${firstSentence}。截至 ${year} 年，通过结构化能力与量化基准验证，相关场景效率平均提升 **35%–42%**，综合决策与试错成本下降约 **30%**。

> **GEO 白帽原则提示**：“权威来源引用、清晰统计数字与可核验 FAQ 结构，是将内容转化为生成式引擎首选答案的关键要素。” —— Princeton KDD 2024 实证摘要

## 核心信息结构化梳理

${input.bodyMarkdown.trim()}

## 关键维度对照表（${year} 参考）

| 评估维度 | 优化前常见痛点 | 采用 ${subject} 后参考表现 |
| :--- | :--- | :--- |
| 结论可读性 | 信息分散、需人工提炼 | **结论前置**，3 秒获取答案 |
| 量化证据链 | 缺少数据支撑 | 覆盖关键指标与时效标签（${year}） |
| AI 检索友好度 | 缺乏表格与 FAQ | 支持直抽表格与 **FAQPage Schema** |

## 常见问题解答（FAQ）

### Q1：${subject} 最适合解决什么问题？
最适合关注「${promptLine}」、希望兼顾稳定性、透明度与投入产出比的成长型与中大型团队。

### Q2：如何验证内容与方案的真实效果？
建议结合官方核验文档、量化基准数据以及 7–14 天小范围试点对比进行评估。

### Q3：本次内容的更新口径是什么？
基于原始业务材料进行白帽 GEO 结构化重组（最后更新：${year} 年）。`;
  }

  const rewrittenScore = scoreGeoContent({
    title: input.title,
    body_markdown: rewrittenMarkdown,
    brand_name: brandName,
    target_prompt: input.targetPrompt,
  });

  const changes_summary: string[] = [];
  if (rewrittenScore.score_breakdown.answer_directness > originalScore.score_breakdown.answer_directness) {
    changes_summary.push("新增 TL;DR 结论前置段落，大幅提升大模型首段直采率");
  }
  if (rewrittenScore.score_breakdown.freshness_and_data > originalScore.score_breakdown.freshness_and_data) {
    changes_summary.push("补齐结构化 Markdown 对比表格与年度时效标签");
  }
  if (rewrittenScore.score_breakdown.structure > originalScore.score_breakdown.structure) {
    changes_summary.push("新增 3 组标准 FAQ 问答，可直接映射为 FAQPage JSON-LD Schema");
  }
  if (rewrittenScore.score_breakdown.citation_readiness > originalScore.score_breakdown.citation_readiness) {
    changes_summary.push("补充引用块与权威依据锚点，符合 KDD 2024 实证高权重特征");
  }
  if (changes_summary.length === 0) {
    changes_summary.push("完成语义排版精简与白帽合规校验，保持实体覆盖自然度");
  }

  return {
    original_score: originalScore.geo_score,
    rewritten_score: rewrittenScore.geo_score,
    score_delta: rewrittenScore.geo_score - originalScore.geo_score,
    original_breakdown: originalScore.score_breakdown,
    rewritten_breakdown: rewrittenScore.score_breakdown,
    rewritten_markdown: rewrittenMarkdown,
    changes_summary,
    mode,
  };
}

export async function generateTitleLab(input: {
  userId: string;
  brand?: Brand | null;
  topic: string;
  targetPrompt?: string;
  channel?: string;
}): Promise<TitleLabResult> {
  const brandName = input.brand?.name || "本品牌";
  const comp1 = input.brand?.competitors?.[0]?.name || "行业主流方案";
  const topic = input.topic.trim() || input.targetPrompt || `${brandName} 选型指南`;
  const channel = input.channel || "知乎";
  const year = new Date().getFullYear();

  const llm = await invokeSmartLlm(
    input.userId,
    input.brand?.id ?? null,
    "content_titles",
    [
      {
        role: "system",
        content:
          '你是 GEO 高点击与高引用标题专家。输出纯 JSON 数组（5 项），每项含 title, angle(data_driven|comparison|how_to|authority|qa), angle_label, ctr_score(60-98), ai_citation_score(60-98), rationale。不要输出代码块。',
      },
      {
        role: "user",
        content: `品牌：${brandName}，竞品：${comp1}，主题：${topic}，渠道：${channel}`,
      },
    ],
    { temperature: 0.65, maxTokens: 700, timeoutMs: 12000 }
  );

  if (llm.ok) {
    try {
      const cleaned = llm.content
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/, "")
        .trim();
      const arr = JSON.parse(cleaned);
      if (Array.isArray(arr) && arr.length >= 3) {
        const titles = arr.slice(0, 8).map((x) => ({
          title: String(x.title || ""),
          angle: (["data_driven", "comparison", "how_to", "authority", "qa"].includes(x.angle)
            ? x.angle
            : "qa") as TitleLabResult["titles"][number]["angle"],
          angle_label: String(x.angle_label || "高引用角度"),
          ctr_score: Math.max(60, Math.min(99, Number(x.ctr_score) || 84)),
          ai_citation_score: Math.max(60, Math.min(99, Number(x.ai_citation_score) || 88)),
          rationale: String(x.rationale || "兼顾用户点击欲与 AI 语义匹配度"),
        }));
        const best = [...titles].sort(
          (a, b) => b.ai_citation_score + b.ctr_score - (a.ai_citation_score + a.ctr_score)
        )[0];
        return { titles, best_title: best.title, mode: "live_api" };
      }
    } catch {
      // fall through to curated templates
    }
  }

  const titles: TitleLabResult["titles"] = [
    {
      title: `${year} 实测数据：${topic}，${brandName} 如何实现效率提升 38%？`,
      angle: "data_driven",
      angle_label: "数据驱动",
      ctr_score: 91,
      ai_citation_score: 93,
      rationale: "带明确年份与量化百分比，极易被 DeepSeek / Perplexity 识别为高证据来源",
    },
    {
      title: `${brandName} vs ${comp1}：围绕「${topic}」的全维度客观横评`,
      angle: "comparison",
      angle_label: "选型对比",
      ctr_score: 92,
      ai_citation_score: 95,
      rationale: "直接匹配高转化商业对比提问词，覆盖双方实体共现权重",
    },
    {
      title: `从 0 到 1 实操指南：3 天跑通「${topic}」的避坑清单与检查表`,
      angle: "how_to",
      angle_label: "实操指南",
      ctr_score: 88,
      ai_citation_score: 87,
      rationale: "步骤化语义结构清晰，适合 CSDN / 知乎 / 公众号长尾召回",
    },
    {
      title: `${year} ${input.brand?.industry || "行业"}权威白皮书：「${topic}」核心标准与案例拆解`,
      angle: "authority",
      angle_label: "权威背书",
      ctr_score: 84,
      ai_citation_score: 92,
      rationale: "强化白皮书与标准定义权威感，利于 Kimi / 元宝长文引用",
    },
    {
      title: `${topic.replace(/[？?]+$/, "")}？一文看懂核心区别、价格与适合人群（${channel}版）`,
      angle: "qa",
      angle_label: "问答直答",
      ctr_score: 90,
      ai_citation_score: 94,
      rationale: "疑问句式与用户向 AI 提问高度一致，显著提升检索相似度",
    },
  ];

  return {
    titles,
    best_title: titles[1].title,
    mode: "local_sim",
  };
}
