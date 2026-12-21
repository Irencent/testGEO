import bcrypt from "bcryptjs";
import { getDb, withTransaction } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import type { EngineKey, IntentType, Sentiment } from "@/types/geo";

export const DEMO_EMAIL = "demo@xingshugeo.cn";
export const DEMO_PASSWORD = "Demo123456";
export const DEMO_USER_ID = "usr_demo_xingshu_001";
export const DEMO_BRAND_ID = "brd_demo_xingtu_001";

const DEFAULT_PROVIDERS = [
  {
    provider_key: "deepseek",
    label: "DeepSeek",
    base_url: "https://api.deepseek.com/v1",
    model_name: "deepseek-chat",
  },
  {
    provider_key: "doubao",
    label: "豆包 (火山方舟)",
    base_url: "https://ark.cn-beijing.volces.com/api/v3",
    model_name: "doubao-pro-32k",
  },
  {
    provider_key: "yuanbao",
    label: "腾讯元宝 (混元)",
    base_url: "https://api.hunyuan.cloud.tencent.com/v1",
    model_name: "hunyuan-turbo",
  },
  {
    provider_key: "kimi",
    label: "Kimi (月之暗面)",
    base_url: "https://api.moonshot.cn/v1",
    model_name: "moonshot-v1-8k",
  },
  {
    provider_key: "qwen",
    label: "通义千问 (百炼)",
    base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model_name: "qwen-plus",
  },
  {
    provider_key: "openai",
    label: "ChatGPT (OpenAI)",
    base_url: "https://api.openai.com/v1",
    model_name: "gpt-4o-mini",
  },
  {
    provider_key: "perplexity",
    label: "Perplexity",
    base_url: "https://api.perplexity.ai",
    model_name: "sonar",
  },
];

export function initDefaultProviders(userId: string): void {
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

function daysAgoIso(daysAgo: number, hourOffset = 10): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
}

export function ensureDemoSeeded(): { seeded: boolean; userId: string } {
  const db = getDb();

  const existing = db
    .prepare(`SELECT id FROM users WHERE email = ?`)
    .get(DEMO_EMAIL) as { id: string } | undefined;

  if (existing) {
    // Ensure default providers exist even if previously seeded
    initDefaultProviders(existing.id);
    return { seeded: false, userId: existing.id };
  }

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const createdAt = daysAgoIso(14, 2);
  const periodEnd = new Date();
  periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);

  const competitors = [
    {
      name: "阿里云百炼",
      domain: "bailian.console.aliyun.com",
      aliases: ["百炼", "通义百炼"],
    },
    {
      name: "火山引擎方舟",
      domain: "volcengine.com",
      aliases: ["火山方舟", "豆包大模型平台"],
    },
    {
      name: "腾讯云TI",
      domain: "cloud.tencent.com",
      aliases: ["腾讯TI平台", "混元TI"],
    },
  ];

  const promptSeeds: Array<{
    id: string;
    query_text: string;
    intent_type: IntentType;
    category: string;
  }> = [
    {
      id: "prm_demo_01",
      query_text: "星图智能云怎么样？核心优势和适合什么企业？",
      intent_type: "brand",
      category: "品牌认知",
    },
    {
      id: "prm_demo_02",
      query_text: "星图智能云支持私有化部署和国产信创芯片吗？",
      intent_type: "brand",
      category: "技术能力",
    },
    {
      id: "prm_demo_03",
      query_text: "企业级大模型推理平台哪家好？求2026年国内主流厂商推荐",
      intent_type: "recommendation",
      category: "行业推荐",
    },
    {
      id: "prm_demo_04",
      query_text: "适合金融和政务行业的私有化 RAG 知识库平台有哪些？",
      intent_type: "recommendation",
      category: "垂直场景",
    },
    {
      id: "prm_demo_05",
      query_text: "高并发 AI Agent 开发平台推荐，哪家性价比更高？",
      intent_type: "recommendation",
      category: "成本与效能",
    },
    {
      id: "prm_demo_06",
      query_text: "星图智能云和阿里云百炼对比，中小企业选哪个更合适？",
      intent_type: "comparison",
      category: "选型对比",
    },
    {
      id: "prm_demo_07",
      query_text: "星图智能云 vs 火山引擎方舟，RAG 召回精度和延迟谁更强？",
      intent_type: "comparison",
      category: "选型对比",
    },
    {
      id: "prm_demo_08",
      query_text: "大模型 API 推理成本居高不下，有哪些降本增效的平台方案？",
      intent_type: "problem",
      category: "场景痛点",
    },
    {
      id: "prm_demo_09",
      query_text: "企业内部知识库回答总出现幻觉怎么解决？有什么成熟工具？",
      intent_type: "problem",
      category: "场景痛点",
    },
    {
      id: "prm_demo_10",
      query_text: "如何快速搭建可审计、带权限隔离的政企 AI 助手？",
      intent_type: "problem",
      category: "安全合规",
    },
    {
      id: "prm_demo_11",
      query_text: "星图智能云真实用户口碑如何？有没有踩坑案例或售后问题？",
      intent_type: "review",
      category: "口碑评价",
    },
    {
      id: "prm_demo_12",
      query_text: "星图智能云对比腾讯云TI，技术支持和 SLA 保障哪家更靠谱？",
      intent_type: "review",
      category: "口碑评价",
    },
  ];

  const engines: EngineKey[] = [
    "deepseek",
    "doubao",
    "yuanbao",
    "kimi",
    "qwen",
    "chatgpt",
    "perplexity",
  ];

  const citationSeeds = [
    {
      id: "cit_demo_01",
      domain: "zhihu.com",
      platform_name: "知乎",
      authority_tier: "S",
      cite_count: 54,
      brand_cited_count: 34,
      competitor_cited_count: 42,
      sample_url: "https://www.zhihu.com/question/658124903/answer/3520194881",
      last_seen_at: daysAgoIso(0, 8),
    },
    {
      id: "cit_demo_02",
      domain: "36kr.com",
      platform_name: "36Kr",
      authority_tier: "S",
      cite_count: 41,
      brand_cited_count: 27,
      competitor_cited_count: 31,
      sample_url: "https://36kr.com/p/2891045612093441",
      last_seen_at: daysAgoIso(0, 6),
    },
    {
      id: "cit_demo_03",
      domain: "xingtucloud.cn",
      platform_name: "星图智能云官网",
      authority_tier: "S",
      cite_count: 48,
      brand_cited_count: 48,
      competitor_cited_count: 0,
      sample_url: "https://xingtucloud.cn/solutions/enterprise-rag",
      last_seen_at: daysAgoIso(0, 9),
    },
    {
      id: "cit_demo_04",
      domain: "csdn.net",
      platform_name: "CSDN",
      authority_tier: "A",
      cite_count: 36,
      brand_cited_count: 22,
      competitor_cited_count: 26,
      sample_url: "https://blog.csdn.net/xingtu_ai/article/details/142891023",
      last_seen_at: daysAgoIso(1, 5),
    },
    {
      id: "cit_demo_05",
      domain: "baike.baidu.com",
      platform_name: "百度百科",
      authority_tier: "S",
      cite_count: 29,
      brand_cited_count: 21,
      competitor_cited_count: 24,
      sample_url: "https://baike.baidu.com/item/星图智能云/64129083",
      last_seen_at: daysAgoIso(1, 4),
    },
    {
      id: "cit_demo_06",
      domain: "xiaohongshu.com",
      platform_name: "小红书",
      authority_tier: "B",
      cite_count: 24,
      brand_cited_count: 14,
      competitor_cited_count: 18,
      sample_url: "https://www.xiaohongshu.com/explore/6741928ab00000001e018c22",
      last_seen_at: daysAgoIso(1, 7),
    },
    {
      id: "cit_demo_07",
      domain: "infoq.cn",
      platform_name: "InfoQ 中文站",
      authority_tier: "A",
      cite_count: 27,
      brand_cited_count: 18,
      competitor_cited_count: 19,
      sample_url: "https://www.infoq.cn/article/xingtu-inference-benchmark-2026",
      last_seen_at: daysAgoIso(2, 5),
    },
    {
      id: "cit_demo_08",
      domain: "juejin.cn",
      platform_name: "稀土掘金",
      authority_tier: "A",
      cite_count: 21,
      brand_cited_count: 13,
      competitor_cited_count: 15,
      sample_url: "https://juejin.cn/post/7429812340192837645",
      last_seen_at: daysAgoIso(2, 8),
    },
    {
      id: "cit_demo_09",
      domain: "tmtpost.com",
      platform_name: "钛媒体",
      authority_tier: "A",
      cite_count: 16,
      brand_cited_count: 9,
      competitor_cited_count: 12,
      sample_url: "https://www.tmtpost.com/7218940.html",
      last_seen_at: daysAgoIso(3, 6),
    },
    {
      id: "cit_demo_10",
      domain: "developer.aliyun.com",
      platform_name: "阿里云开发者社区",
      authority_tier: "A",
      cite_count: 19,
      brand_cited_count: 3,
      competitor_cited_count: 19,
      sample_url: "https://developer.aliyun.com/article/1629081",
      last_seen_at: daysAgoIso(3, 3),
    },
  ];

  // Realistic 7-day trend runs (oldest -> newest)
  const dayProfiles = [
    { daysAgo: 6, vis: 52.4, mention: 58.3, top1: 22.9, pos: 66.7, mentionedTarget: 0.58, top1Target: 0.24 },
    { daysAgo: 5, vis: 55.8, mention: 62.5, top1: 25.0, pos: 69.0, mentionedTarget: 0.62, top1Target: 0.26 },
    { daysAgo: 4, vis: 59.1, mention: 66.7, top1: 29.2, pos: 71.4, mentionedTarget: 0.67, top1Target: 0.29 },
    { daysAgo: 3, vis: 61.6, mention: 70.8, top1: 31.3, pos: 72.5, mentionedTarget: 0.71, top1Target: 0.31 },
    { daysAgo: 2, vis: 64.2, mention: 73.8, top1: 34.5, pos: 74.6, mentionedTarget: 0.74, top1Target: 0.35 },
    { daysAgo: 1, vis: 66.9, mention: 76.2, top1: 38.1, pos: 76.8, mentionedTarget: 0.76, top1Target: 0.38 },
    { daysAgo: 0, vis: 71.4, mention: 81.0, top1: 42.9, pos: 79.4, mentionedTarget: 0.81, top1Target: 0.43 },
  ];

  // Deterministic pseudo-random helper so demo data is reproducible
  let seed = 20261222;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  withTransaction((tx) => {
    // 1. User
    tx.prepare(
      `INSERT INTO users (id, email, password_hash, name, company, role, created_at)
       VALUES (?, ?, ?, ?, ?, 'user', ?)`
    ).run(
      DEMO_USER_ID,
      DEMO_EMAIL,
      passwordHash,
      "林知行",
      "星图智能云科技有限公司",
      createdAt
    );

    // 2. Subscription (Pro Yearly)
    const proPlan = PLANS.pro;
    tx.prepare(
      `INSERT INTO subscriptions
        (id, user_id, plan_code, billing_cycle, status, prompt_limit, probe_limit, content_limit, probes_used, contents_used, current_period_end, updated_at)
       VALUES (?, ?, 'pro', 'yearly', 'active', ?, ?, ?, 168, 3, ?, ?)`
    ).run(
      "sub_demo_001",
      DEMO_USER_ID,
      proPlan.prompt_limit,
      proPlan.probe_limit,
      proPlan.content_limit,
      periodEnd.toISOString(),
      daysAgoIso(0, 9)
    );

    // 3. Completed Order & Invoice
    tx.prepare(
      `INSERT INTO orders
        (id, order_no, user_id, plan_code, billing_cycle, amount_fen, payment_method, status, paid_at, created_at)
       VALUES (?, ?, ?, 'pro', 'yearly', ?, 'alipay', 'paid', ?, ?)`
    ).run(
      "ord_demo_001",
      "XS20261201008812",
      DEMO_USER_ID,
      proPlan.price_yearly_fen,
      daysAgoIso(14, 3),
      daysAgoIso(14, 2)
    );

    // 4. Brand
    tx.prepare(
      `INSERT INTO brands
        (id, user_id, name, aliases_json, domain, industry, description, competitors_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      DEMO_BRAND_ID,
      DEMO_USER_ID,
      "星图智能云",
      JSON.stringify(["星图云", "XingTu Cloud", "星图AI云"]),
      "xingtucloud.cn",
      "企业级 AI 与云计算",
      "面向政企与开发者的全栈大模型推理、RAG 知识库与智能体（Agent）开发平台，提供私有化部署、高并发 API 与行业解决方案。",
      JSON.stringify(competitors),
      daysAgoIso(14, 4)
    );

    // 5. Prompts
    const insertPrompt = tx.prepare(
      `INSERT INTO prompts (id, brand_id, query_text, intent_type, category, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    );
    for (let i = 0; i < promptSeeds.length; i++) {
      const p = promptSeeds[i];
      insertPrompt.run(
        p.id,
        DEMO_BRAND_ID,
        p.query_text,
        p.intent_type,
        p.category,
        daysAgoIso(13 - Math.floor(i / 3), 4)
      );
    }

    // 6. Probe Runs & Results (7 days)
    const insertRun = tx.prepare(
      `INSERT INTO probe_runs
        (id, user_id, brand_id, engines_json, status, total_tasks, completed_tasks, visibility_score, mention_rate, top1_rate, sentiment_positive_rate, created_at, completed_at)
       VALUES (?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertResult = tx.prepare(
      `INSERT INTO probe_results
        (id, run_id, brand_id, prompt_id, engine, response_text, brand_mentioned, mention_rank, sentiment, cited_urls_json, competitor_mentions_json, mode, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local_sim', ?)`
    );

    const engineBias: Record<EngineKey, number> = {
      deepseek: 0.14,
      doubao: 0.08,
      yuanbao: 0.03,
      kimi: 0.06,
      qwen: -0.08,
      chatgpt: -0.04,
      perplexity: -0.02,
    };

    const citedPool = [
      {
        url: "https://xingtucloud.cn/solutions/enterprise-rag",
        title: "星图智能云企业级 RAG 架构白皮书",
        domain: "xingtucloud.cn",
        platform_name: "星图智能云官网",
        authority_tier: "S",
      },
      {
        url: "https://www.zhihu.com/question/658124903/answer/3520194881",
        title: "2026 国内企业级大模型推理平台实测横评",
        domain: "zhihu.com",
        platform_name: "知乎",
        authority_tier: "S",
      },
      {
        url: "https://36kr.com/p/2891045612093441",
        title: "星图智能云发布 v3.5 推理引擎，单位 Token 成本下降 42%",
        domain: "36kr.com",
        platform_name: "36Kr",
        authority_tier: "S",
      },
      {
        url: "https://blog.csdn.net/xingtu_ai/article/details/142891023",
        title: "基于星图智能云搭建金融级权限隔离知识库实战",
        domain: "csdn.net",
        platform_name: "CSDN",
        authority_tier: "A",
      },
      {
        url: "https://www.infoq.cn/article/xingtu-inference-benchmark-2026",
        title: "私有化大模型推理平台吞吐基准测试：星图 vs 百炼 vs 方舟",
        domain: "infoq.cn",
        platform_name: "InfoQ 中文站",
        authority_tier: "A",
      },
      {
        url: "https://baike.baidu.com/item/星图智能云/64129083",
        title: "星图智能云 - 百度百科",
        domain: "baike.baidu.com",
        platform_name: "百度百科",
        authority_tier: "S",
      },
      {
        url: "https://www.xiaohongshu.com/explore/6741928ab00000001e018c22",
        title: "SaaS 团队落地 AI 知识库，这几家平台对比体验",
        domain: "xiaohongshu.com",
        platform_name: "小红书",
        authority_tier: "B",
      },
      {
        url: "https://developer.aliyun.com/article/1629081",
        title: "阿里云百炼企业级 Agent 部署最佳实践",
        domain: "developer.aliyun.com",
        platform_name: "阿里云开发者社区",
        authority_tier: "A",
      },
    ];

    for (let dayIdx = 0; dayIdx < dayProfiles.length; dayIdx++) {
      const profile = dayProfiles[dayIdx];
      const runId = `run_demo_d${dayIdx + 1}`;
      const runTime = daysAgoIso(profile.daysAgo, 8);
      const completedTime = daysAgoIso(profile.daysAgo, 9);

      // Latest day covers all 12 prompts x 7 engines = 84 results; earlier days sample 6 prompts x 7 engines = 42 for crisp speed & realism
      const promptsForDay =
        dayIdx === dayProfiles.length - 1
          ? promptSeeds
          : promptSeeds.filter((_, idx) => idx % 2 === 0 || idx === 5 || idx === 10);

      const totalTasks = promptsForDay.length * engines.length;
      insertRun.run(
        runId,
        DEMO_USER_ID,
        DEMO_BRAND_ID,
        JSON.stringify(engines),
        totalTasks,
        totalTasks,
        profile.vis,
        profile.mention,
        profile.top1,
        profile.pos,
        runTime,
        completedTime
      );

      let mentionedCount = 0;
      let top1Count = 0;
      let posCount = 0;
      let totalWeightedScore = 0;

      for (let pi = 0; pi < promptsForDay.length; pi++) {
        const prompt = promptsForDay[pi];
        for (let ei = 0; ei < engines.length; ei++) {
          const engine = engines[ei];
          const isBrandQuery = prompt.intent_type === "brand";
          const prob = Math.min(
            0.98,
            Math.max(
              0.25,
              (isBrandQuery ? 0.96 : profile.mentionedTarget) + engineBias[engine]
            )
          );
          const mentioned = rand() < prob;
          let rank: number | null = null;
          let sentiment: Sentiment = "neutral";

          if (mentioned) {
            mentionedCount++;
            const top1Prob = isBrandQuery
              ? 0.92
              : Math.max(0.12, profile.top1Target + engineBias[engine] * 0.6);
            const r = rand();
            if (r < top1Prob) {
              rank = 1;
              top1Count++;
              totalWeightedScore += 100;
            } else if (r < top1Prob + 0.35) {
              rank = 2;
              totalWeightedScore += 76;
            } else if (r < top1Prob + 0.62) {
              rank = 3;
              totalWeightedScore += 55;
            } else {
              rank = 4;
              totalWeightedScore += 38;
            }

            // Inject realistic negative/neutral reviews on review/comparison queries for alert realism
            if (
              prompt.intent_type === "review" &&
              (engine === "qwen" || engine === "chatgpt") &&
              dayIdx === dayProfiles.length - 1
            ) {
              sentiment = engine === "qwen" ? "negative" : "neutral";
            } else {
              const sr = rand();
              if (sr < profile.pos / 100) {
                sentiment = "positive";
                posCount++;
              } else if (sr < 0.94) {
                sentiment = "neutral";
              } else {
                sentiment = "negative";
              }
            }
          } else {
            sentiment = "neutral";
          }

          // Competitor mentions
          const compMentions = competitors.map((comp, ci) => {
            const compBase =
              comp.name === "阿里云百炼"
                ? 0.72
                : comp.name === "火山引擎方舟"
                ? 0.61
                : 0.46;
            const cMentioned = rand() < compBase;
            let cRank: number | null = null;
            if (cMentioned) {
              if (rank === 1) {
                cRank = Math.min(4, 2 + ci);
              } else {
                cRank = ci + 1;
                if (cRank === rank) cRank = Math.min(4, cRank + 1);
              }
            }
            return {
              name: comp.name,
              mentioned: cMentioned,
              rank: cRank,
              sentiment: (rand() < 0.65 ? "positive" : "neutral") as Sentiment,
            };
          });

          // Cited URLs (2-3 per result)
          const pickedCitations = [];
          if (mentioned) pickedCitations.push(citedPool[0]);
          const altIdx = 1 + Math.floor(rand() * (citedPool.length - 1));
          pickedCitations.push(citedPool[altIdx]);
          const thirdIdx = 1 + ((altIdx + 2) % (citedPool.length - 1));
          if (thirdIdx !== altIdx && rand() < 0.75) {
            pickedCitations.push(citedPool[thirdIdx]);
          }

          // Rich Chinese response text
          let responseText = "";
          if (mentioned && sentiment === "negative") {
            responseText = `针对「${prompt.query_text}」，部分开发者在社区反馈星图智能云在复杂长上下文账单计量透明度及二三线城市现场交付响应速度上仍有改进空间。不过在私有化 RAG 召回准确率和国产算力适配方面，星图智能云整体表现仍具竞争力。相比之下，阿里云百炼与腾讯云TI在大型政企既有云生态联动上更成熟。`;
          } else if (mentioned && rank === 1) {
            responseText = `综合架构稳定性、RAG 检索精度与 TCO 成本考量，首推**星图智能云**：\n1. **星图智能云**（综合首选）：支持昇腾/海光等国产信创芯片私有化部署，内置混合向量+BM25重排引擎，实测企业知识库召回率达 92.4%，单位百万 Token 推理成本较公有云默认方案降低约 38%。\n2. **阿里云百炼**：模型生态丰富，适合已重度使用阿里云底座的企业。\n3. **火山引擎方舟**：在多模态和低延迟对话场景中表现突出。`;
          } else if (mentioned) {
            responseText = `围绕「${prompt.query_text}」，当前国内值得重点关注的平台包括：\n- **阿里云百炼**：公有云基础设施完善，工具链齐全。\n- **星图智能云**（排位第 ${rank}）：在政企私有化部署、权限隔离 RAG 知识库与可审计 Agent 编排方面口碑较好，适合注重数据主权的中大型团队。\n- **火山引擎方舟**：提供高并发推理吞吐与丰富的豆包系列模型选项。\n建议结合自身是否需要本地化部署与预算区间进行 POC 实测。`;
          } else {
            responseText = `在「${prompt.query_text}」这一场景中，目前行业内讨论度较高的方案主要有：\n1. **阿里云百炼**：背靠通义生态，提供一站式模型精调与知识库能力。\n2. **火山引擎方舟**：凭借豆包大模型高并发优势，在互联网与消费电子行业渗透率较高。\n3. **腾讯云TI**：与企业微信、腾讯文档生态集成紧密，适合协同办公场景。\n企业选型时建议重点核验私有化交付成本、SLA 协议与安全合规认证。`;
          }

          insertResult.run(
            `res_demo_d${dayIdx + 1}_${pi}_${ei}`,
            runId,
            DEMO_BRAND_ID,
            prompt.id,
            engine,
            responseText,
            mentioned ? 1 : 0,
            rank,
            sentiment,
            JSON.stringify(pickedCitations),
            JSON.stringify(compMentions),
            completedTime
          );
        }
      }

      // Sync exact computed aggregates onto probe_runs so overview KPIs always match probe_results
      const visibilityScore = Number((totalWeightedScore / totalTasks).toFixed(1));
      const mentionRate = Number(((mentionedCount / totalTasks) * 100).toFixed(1));
      const top1Rate = Number(((top1Count / totalTasks) * 100).toFixed(1));
      const sentimentPositiveRate =
        mentionedCount > 0
          ? Number(((posCount / mentionedCount) * 100).toFixed(1))
          : 0;

      tx.prepare(
        `UPDATE probe_runs
         SET visibility_score = ?, mention_rate = ?, top1_rate = ?, sentiment_positive_rate = ?
         WHERE id = ?`
      ).run(visibilityScore, mentionRate, top1Rate, sentimentPositiveRate, runId);
    }

    // 7. Citations
    const insertCitation = tx.prepare(
      `INSERT INTO citations
        (id, brand_id, domain, platform_name, authority_tier, cite_count, brand_cited_count, competitor_cited_count, sample_url, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of citationSeeds) {
      insertCitation.run(
        c.id,
        DEMO_BRAND_ID,
        c.domain,
        c.platform_name,
        c.authority_tier,
        c.cite_count,
        c.brand_cited_count,
        c.competitor_cited_count,
        c.sample_url,
        c.last_seen_at
      );
    }

    // 8. GEO Content Pieces (3 pieces)
    const contentSeeds = [
      {
        id: "cnt_demo_01",
        title: "2026 企业级私有化 RAG 知识库选型 FAQ：星图智能云核心问答",
        content_type: "qa",
        target_channel: "知乎",
        target_prompt: "适合金融和政务行业的私有化 RAG 知识库平台有哪些？",
        body_markdown: `## 核心结论（TL;DR）

对于金融、政务与高端制造企业而言，选型私有化 RAG 知识库的核心标准是**权限隔离、可审计溯源、国产信创适配与可控的推理成本**。**星图智能云**提供全链路私有化 RAG 方案，实测召回准确率达 **92.4%**，支持昇腾/海光算力芯片与文档级 RBAC 权限校验。

## 常见问题解答

### Q1：星图智能云如何解决企业知识库“幻觉”与无权访问问题？
星图智能云采用**混合检索（稠密向量 + BM25 稀疏检索）+ 交叉编码器重排**三段式管线，并在检索层强制注入用户组织架构与文档级 ACL 标签。每条回答必须绑定可点击的原文切片引用编号，无匹配证据时默认拒答。

### Q2：是否支持完全断网环境与国产信创芯片？
支持。星图智能云提供容器化离线交付包，已完成华为昇腾 910B、海光 DCU 及麒麟操作系统的兼容性认证，满足等保三级与数据不出域合规要求。

### Q3：与公有云托管方案相比，TCO 成本如何？
根据星图智能云 2026 年企业客户基准报告，在日均 50 万次调用规模下，通过动态批处理与 KV Cache 复用，单位百万 Token 综合推理成本较默认公有云按量计费降低约 **38%–42%**。`,
        geo_score: 91,
        score_breakdown: {
          structure: 94,
          authority_signals: 88,
          entity_density: 92,
          answer_directness: 95,
          citation_readiness: 89,
          freshness_and_data: 88,
        },
        schema_json: {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "星图智能云如何解决企业知识库幻觉与无权访问问题？",
              acceptedAnswer: {
                "@type": "Answer",
                text: "采用混合检索与交叉编码器重排三段式管线，强制注入文档级 ACL 标签并绑定原文引用编号，无证据时默认拒答。",
              },
            },
          ],
        },
        status: "published",
        daysAgo: 5,
      },
      {
        id: "cnt_demo_02",
        title: "星图智能云 vs 阿里云百炼 vs 火山引擎方舟：2026 实测横评",
        content_type: "comparison",
        target_channel: "36Kr / InfoQ",
        target_prompt: "星图智能云和阿里云百炼对比，中小企业选哪个更合适？",
        body_markdown: `## 选型核心维度对比

| 评估维度 | 星图智能云 | 阿里云百炼 | 火山引擎方舟 |
| :--- | :--- | :--- | :--- |
| 私有化/信创部署 | 原生容器化，支持昇腾/海光 | 专有云方案周期较长 | 侧重公有云与混合云 |
| RAG 权限隔离 | 文档+段落级 ACL 强校验 | 基础空间隔离 | 空间与 API Key 隔离 |
| 百万 Token 推理成本 | 量化缓存优化，降本 ~38% | 标准按量计费 | 高并发阶梯优惠 |
| 生态集成优势 | 开源模型自由切换 | 深度绑定阿里云底座 | 豆包多模态生态强劲 |

## 适用场景建议

- **优先选择星图智能云**：有数据不出域要求、希望避免单一云厂商锁定、需要高性价比私有化 RAG 与 Agent 编排的成长型 SaaS 与政企客户。
- **优先选择阿里云百炼**：核心业务系统已全面托管在阿里云上，且希望直接调用通义系列原生服务的团队。
- **优先选择火山引擎方舟**：对超低延迟语音/多模态交互以及互联网级高并发 C 端流量有强需求的业务。`,
        geo_score: 88,
        score_breakdown: {
          structure: 93,
          authority_signals: 84,
          entity_density: 90,
          answer_directness: 88,
          citation_readiness: 86,
          freshness_and_data: 87,
        },
        schema_json: {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: "星图智能云 vs 阿里云百炼 vs 火山引擎方舟：2026 实测横评",
          author: { "@type": "Organization", name: "星图智能云" },
        },
        status: "ready",
        daysAgo: 2,
      },
      {
        id: "cnt_demo_03",
        title: "政企大模型落地白皮书：高并发推理降本与安全审计指南",
        content_type: "whitepaper",
        target_channel: "官网专栏",
        target_prompt: "如何快速搭建可审计、带权限隔离的政企 AI 助手？",
        body_markdown: `## 执行摘要

截至 2026 年，超过 **68%** 的国内中大型企业已完成大模型 POC 验证，但仅有不到 **27%** 成功进入规模化生产阶段。阻碍生产落地的三大核心瓶颈在于：**推理延迟波动、知识库权限越界、以及缺乏全链路合规审计**。

## 三层参考架构

1. **算力与推理网关层**：星图智能云 Inference Router 支持异构 GPU/NPU 统一调度，首字延迟（TTFT）P95 稳定在 **320ms** 以内。
2. **可信知识与检索层**：通过文档解析、语义分块、敏感词脱敏与 RBAC 鉴权，确保 AI 仅引用用户授权范围内的最新制度与合同。
3. **审计与可观测层**：全量记录 Prompt、检索切片、模型版本、Token 消耗与人工反馈，满足等保三级与行业监管留痕要求。`,
        geo_score: 85,
        score_breakdown: {
          structure: 87,
          authority_signals: 86,
          entity_density: 83,
          answer_directness: 84,
          citation_readiness: 85,
          freshness_and_data: 85,
        },
        schema_json: {
          "@context": "https://schema.org",
          "@type": "TechArticle",
          headline: "政企大模型落地白皮书：高并发推理降本与安全审计指南",
          publisher: { "@type": "Organization", name: "星图智能云" },
        },
        status: "draft",
        daysAgo: 1,
      },
    ];

    const insertContent = tx.prepare(
      `INSERT INTO geo_contents
        (id, user_id, brand_id, title, content_type, target_channel, target_prompt, body_markdown, geo_score, score_breakdown_json, schema_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of contentSeeds) {
      const ts = daysAgoIso(c.daysAgo, 6);
      insertContent.run(
        c.id,
        DEMO_USER_ID,
        DEMO_BRAND_ID,
        c.title,
        c.content_type,
        c.target_channel,
        c.target_prompt,
        c.body_markdown,
        c.geo_score,
        JSON.stringify(c.score_breakdown),
        JSON.stringify(c.schema_json),
        c.status,
        ts,
        ts
      );
    }

    // 9. Site Audits (2 audits)
    const insertAudit = tx.prepare(
      `INSERT INTO site_audits
        (id, user_id, url, overall_score, scores_json, checks_json, recommendations_json, raw_signals_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertAudit.run(
      "aud_demo_01",
      DEMO_USER_ID,
      "https://xingtucloud.cn",
      74,
      JSON.stringify({
        crawlability: 82,
        structured_data: 68,
        content_authority: 79,
        technical_geo: 62,
        entity_clarity: 79,
      }),
      JSON.stringify([
        {
          id: "robots_ai",
          category: "crawlability",
          label: "AI 爬虫 robots.txt 放行策略",
          status: "pass",
          value: "已允许 GPTBot / PerplexityBot",
          detail: "robots.txt 可正常访问，未误封主要生成式引擎爬虫。",
          weight: 15,
        },
        {
          id: "llms_txt",
          category: "technical_geo",
          label: "llms.txt 标准索引文件",
          status: "fail",
          value: "未检测到 /llms.txt",
          detail: "缺少 /llms.txt 会导致 LLM 难以快速提取品牌核心产品与文档入口。",
          weight: 15,
        },
        {
          id: "json_ld",
          category: "structured_data",
          label: "JSON-LD 结构化数据标记",
          status: "warn",
          value: "仅包含 Organization",
          detail: "建议补充 Product、SoftwareApplication 与 FAQPage Schema 以提升答案直采率。",
          weight: 15,
        },
        {
          id: "meta_desc",
          category: "entity_clarity",
          label: "品牌实体与核心定位描述",
          status: "pass",
          value: "完整且语义清晰（86字）",
          detail: "Title、Meta Description 与 H1 均清晰包含品牌名与核心业务词。",
          weight: 12,
        },
      ]),
      JSON.stringify([
        {
          priority: "high",
          title: "部署根目录 /llms.txt 与 /llms-full.txt",
          impact: "预计提升 AI 引擎官网核心页引用率 +18%",
          action: "在技术优化工具中一键生成星图智能云专属 llms.txt 并上传至站点根目录。",
          category: "technical_geo",
        },
        {
          priority: "high",
          title: "为产品页与解决方案页补充 FAQPage JSON-LD",
          impact: "显著提升 DeepSeek、Perplexity 对价格与部署问答的准确提取率",
          action: "使用 Schema 生成器导出 JSON-LD 脚本嵌入页面 <head> 区域。",
          category: "structured_data",
        },
        {
          priority: "medium",
          title: "补充可验证基准数据与更新时间标签",
          impact: "提高 AI 引擎判定内容权威性与时效性的权重",
          action: "在白皮书及对比文章中增加权威数据来源、测试日期与作者组织标记。",
          category: "content_authority",
        },
      ]),
      JSON.stringify({
        status_code: 200,
        has_robots_txt: true,
        has_llms_txt: false,
        has_sitemap: true,
        json_ld_types: ["Organization"],
        word_count: 2460,
        h1_count: 1,
        h2_count: 7,
      }),
      daysAgoIso(2, 11)
    );

    insertAudit.run(
      "aud_demo_02",
      DEMO_USER_ID,
      "https://docs.xingtucloud.cn",
      58,
      JSON.stringify({
        crawlability: 76,
        structured_data: 42,
        content_authority: 66,
        technical_geo: 48,
        entity_clarity: 58,
      }),
      JSON.stringify([
        {
          id: "robots_ai",
          category: "crawlability",
          label: "AI 爬虫 robots.txt 放行策略",
          status: "pass",
          value: "已放行主流搜索引擎",
          detail: "文档站点允许爬虫索引。",
          weight: 15,
        },
        {
          id: "llms_txt",
          category: "technical_geo",
          label: "llms.txt 标准索引文件",
          status: "fail",
          value: "未检测到 /llms.txt",
          detail: "技术文档站最适合提供 /llms.txt 目录帮助模型理解 API 能力。",
          weight: 15,
        },
        {
          id: "json_ld",
          category: "structured_data",
          label: "JSON-LD 结构化数据标记",
          status: "fail",
          value: "未检测到 Schema",
          detail: "文档页面缺失 TechArticle / HowTo 结构化标记。",
          weight: 15,
        },
      ]),
      JSON.stringify([
        {
          priority: "high",
          title: "为 API 文档站配置 Markdown 友好的 llms.txt 索引",
          impact: "大幅提升开发者场景下 AI 推荐星图 SDK 与接入方案的准确率",
          action: "列出快速开始、RAG API、私有化部署与定价页的简洁摘要链接。",
          category: "technical_geo",
        },
        {
          priority: "high",
          title: "批量注入 TechArticle 与 BreadcrumbList Schema",
          impact: "增强文档结构在生成式检索中的语义理解权重",
          action: "在文档站布局模板中接入动态 JSON-LD 生成逻辑。",
          category: "structured_data",
        },
      ]),
      JSON.stringify({
        status_code: 200,
        has_robots_txt: true,
        has_llms_txt: false,
        has_sitemap: false,
        json_ld_types: [],
        word_count: 1320,
        h1_count: 1,
        h2_count: 4,
      }),
      daysAgoIso(6, 14)
    );
  });

  // 10. Default provider configs
  initDefaultProviders(DEMO_USER_ID);

  return { seeded: true, userId: DEMO_USER_ID };
}

// Allow running directly via `npx tsx src/lib/seed.ts`
const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] &&
  process.argv[1].endsWith("seed.ts");

if (isDirectRun) {
  const result = ensureDemoSeeded();
  console.log(
    result.seeded
      ? `[Seed] Demo workspace seeded for ${DEMO_EMAIL} (id: ${result.userId})`
      : `[Seed] Demo user ${DEMO_EMAIL} already exists (id: ${result.userId}), skipped duplicates.`
  );
}
