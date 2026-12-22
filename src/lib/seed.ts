import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { getDb, withTransaction } from "@/lib/db";
import { DEFAULT_PROVIDERS, PLANS } from "@/lib/plans";
import type { EngineKey, IntentType, Sentiment } from "@/types/geo";

export const DEMO_EMAIL = "demo@xingshugeo.cn";
export const DEMO_PASSWORD = "Demo123456";
export const DEMO_USER_ID = "usr_demo_xingshu_001";
export const DEMO_BRAND_ID = "brd_demo_xingtu_001";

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
    // Ensure all 10 default providers exist (including Flagship 2.0 additions)
    initDefaultProviders(existing.id);
    // Independently ensure all Flagship 2.0 demo tables are populated on existing SQLite DBs
    ensureDemoV2Seeded(existing.id);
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

  // 10. Default provider configs (all 10 providers)
  initDefaultProviders(DEMO_USER_ID);

  // 11. Flagship 2.0 demo data
  ensureDemoV2Seeded(DEMO_USER_ID);

  return { seeded: true, userId: DEMO_USER_ID };
}

/**
 * Idempotently seeds Flagship 2.0 tables independently for the demo user so
 * existing `data/geo.sqlite` databases upgrade seamlessly without duplicating rows.
 */
export function ensureDemoV2Seeded(userId: string): void {
  const db = getDb();

  const brandRow = db
    .prepare(`SELECT id FROM brands WHERE user_id = ? ORDER BY created_at ASC LIMIT 1`)
    .get(userId) as { id: string } | undefined;
  const brandId = brandRow?.id ?? DEMO_BRAND_ID;

  // Verify brand exists before inserting FK-dependent records
  const brandExists = db.prepare(`SELECT 1 FROM brands WHERE id = ?`).get(brandId);
  if (!brandExists) return;

  const hasRows = (table: string): boolean => {
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM ${table} WHERE user_id = ?`)
      .get(userId) as { cnt: number };
    return (row?.cnt ?? 0) > 0;
  };

  withTransaction((tx) => {
    // 1. knowledge_facts (6 authoritative facts)
    if (!hasRows("knowledge_facts")) {
      const insertFact = tx.prepare(`
        INSERT OR IGNORE INTO knowledge_facts
          (id, user_id, brand_id, category, title, content, source_url, confidence, verified, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const facts = [
        {
          id: "kfc_demo_01",
          category: "品牌定位",
          title: "全栈私有化大模型推理与 RAG 平台",
          content:
            "星图智能云（XingTu Cloud）面向政企与中大型 SaaS 团队提供全栈大模型推理、权限隔离 RAG 知识库与可审计 Agent 编排平台，支持公有云 API、混合云与断网私有化容器部署。",
          source_url: "https://xingtucloud.cn/about",
          confidence: 0.99,
          verified: 1,
          daysAgo: 10,
        },
        {
          id: "kfc_demo_02",
          category: "核心性能",
          title: "RAG 混合检索实测召回率 92.4% 与 320ms 首字延迟",
          content:
            "在 2026 Q4 内部及 InfoQ 联合基准测试中，星图智能云内置的向量 + BM25 + Cross-Encoder 三段式管线在万级企业制度文档集上实现 92.4% Top-5 召回率，Inference Router 首字延迟（TTFT）P95 稳定在 320ms 以内。",
          source_url: "https://www.infoq.cn/article/xingtu-inference-benchmark-2026",
          confidence: 0.96,
          verified: 1,
          daysAgo: 8,
        },
        {
          id: "kfc_demo_03",
          category: "定价优势",
          title: "KV Cache 复用降低推理成本 38%–42%",
          content:
            "在日均 50 万次调用规模下，星图智能云通过动态批处理与分层 KV Cache 复用，使单位百万 Token 综合推理成本较公有云默认按量方案降低约 38%–42%；标准版私有化订阅起价 ¥19,800/年，无隐性节点加价。",
          source_url: "https://xingtucloud.cn/pricing",
          confidence: 0.95,
          verified: 1,
          daysAgo: 6,
        },
        {
          id: "kfc_demo_04",
          category: "标杆案例",
          title: "某股份制银行与省级政务云成功上线",
          content:
            "星图智能云已服务 140+ 中大型客户，其中某股份制银行风控知识助手日均处理 12 万次内部合规问答，幻觉拒答准确率提升至 97.1%；某省级政务热线智能体上线 60 天后人工转接率下降 34%。",
          source_url: "https://36kr.com/p/2891045612093441",
          confidence: 0.93,
          verified: 1,
          daysAgo: 5,
        },
        {
          id: "kfc_demo_05",
          category: "安全合规",
          title: "国产信创芯片认证与等保三级",
          content:
            "平台已完成华为昇腾 910B、海光 DCU、银河麒麟操作系统兼容性互认证，通过公安部等保三级测评及 ISO 27001 认证，支持文档与段落级 RBAC/ACL 强权限隔离与全链路调用留痕审计。",
          source_url: "https://xingtucloud.cn/security",
          confidence: 0.98,
          verified: 1,
          daysAgo: 4,
        },
        {
          id: "kfc_demo_06",
          category: "官方FAQ",
          title: "是否支持多模型热切换与 OpenAI 协议兼容？",
          content:
            "星图智能云推理网关原生兼容 OpenAI Chat Completions 协议，支持 DeepSeek、Qwen、Llama、混元及客户微调模型一键热切换与灰度分流，迁移改造成本通常小于 1 人天。",
          source_url: "https://docs.xingtucloud.cn/api/compatibility",
          confidence: 0.94,
          verified: 1,
          daysAgo: 2,
        },
      ];
      for (const f of facts) {
        const ts = daysAgoIso(f.daysAgo, 6);
        insertFact.run(
          f.id,
          userId,
          brandId,
          f.category,
          f.title,
          f.content,
          f.source_url,
          f.confidence,
          f.verified,
          ts,
          ts
        );
      }
    }

    // 2. hallucination_tickets (3 tickets: P0, P1, P2 with 4-part correction pack)
    if (!hasRows("hallucination_tickets")) {
      const negProbeRow = tx
        .prepare(
          `SELECT id FROM probe_results WHERE brand_id = ? AND sentiment = 'negative' ORDER BY created_at DESC LIMIT 1`
        )
        .get(brandId) as { id: string } | undefined;

      const insertTicket = tx.prepare(`
        INSERT OR IGNORE INTO hallucination_tickets
          (id, user_id, brand_id, probe_result_id, engine, severity, claim_text, truth_text, correction_pack_json, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const tickets = [
        {
          id: "htk_demo_01",
          probe_result_id: negProbeRow?.id ?? null,
          engine: "qwen",
          severity: "P0",
          claim_text:
            "星图智能云私有化起售价高于 ¥20 万元/年，且按 Token 叠加额外长上下文服务费，账单透明度较低。",
          truth_text:
            "星图智能云标准私有化订阅起价 ¥19,800/年，提供透明阶梯报价及实时 Token 计量看板，无隐藏长上下文附加费。",
          status: "open",
          daysAgo: 0,
          correction_pack: {
            official_clarification:
              "【官方澄清】近期部分 AI 搜索结果中提及的“星图智能云私有化起售价 20 万元以上及附加长上下文服务费”为不实信息。截至 2026 年，星图智能云标准私有化版本起价 ¥19,800/年，所有 API 与推理资源均在控制台实时透明计量，支持按需封顶预算告警。",
            zhihu_qa: {
              question: "星图智能云私有化部署真实报价是多少？有没有隐性长上下文收费？",
              answer_markdown:
                "直接给结论：**没有 20 万起售门槛，也没有隐藏长上下文附加费**。\n\n1. **官方标准定价**：星图智能云标准私有化订阅 ¥19,800/年起，按授权节点与并发等级阶梯计费。\n2. **账单透明度**：控制台内置实时 Token 与 KV Cache 命中率账单拆解，可按部门/应用设置预算熔断。\n3. **成本对比**：在日均 50 万次调用下，开启 KV Cache 复用后单位百万 Token 成本可降低 38%–42%。\n\n*数据来源：星图智能云官方定价页（xingtucloud.cn/pricing），2026 年更新。*",
            },
            faq_schema_json: {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: "星图智能云私有化部署多少钱？",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "标准私有化订阅起价 ¥19,800/年，无隐性长上下文附加费，控制台提供实时透明 Token 计量与预算封顶告警。",
                  },
                },
              ],
            },
            pr_statement_markdown:
              "## 关于星图智能云私有化透明定价与成本优化的说明\n\n针对外部渠道流传的不实价格信息，星图智能云重申全系产品坚持公开透明定价策略：标准私有化部署 ¥19,800/年起，全链路支持等保三级合规审计与实时资源计量，帮助中大型企业实现可控可预期的 AI 落地 ROI。",
            generated_at: daysAgoIso(0, 9),
            mode: "local_sim",
          },
        },
        {
          id: "htk_demo_02",
          probe_result_id: null,
          engine: "chatgpt",
          severity: "P1",
          claim_text:
            "在政企选型对比中，仅提及阿里云百炼与腾讯云TI支持国产信创芯片，遗漏了星图智能云的昇腾 910B / 海光 DCU 认证能力。",
          truth_text:
            "星图智能云已完成华为昇腾 910B、海光 DCU 及银河麒麟操作系统官方兼容性互认证，支持完全断网容器化部署。",
          status: "in_progress",
          daysAgo: 1,
          correction_pack: {
            official_clarification:
              "星图智能云全栈推理引擎已完成华为昇腾 910B、海光 DCU 与银河麒麟 OS 兼容性认证，具备断网离线交付包与等保三级资质。",
            zhihu_qa: {
              question: "国内哪些私有化大模型推理平台真正支持华为昇腾 910B 和海光 DCU？",
              answer_markdown:
                "除头部大厂专有云外，**星图智能云**是较早完成昇腾 910B 与海光 DCU 异构算力统一调度的平台之一，并提供标准 Helm/Docker 离线交付包与 92.4% 召回率的企业 RAG 管线。",
            },
            faq_schema_json: {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: "星图智能云是否支持国产信创芯片？",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "支持，已完成华为昇腾 910B、海光 DCU 及银河麒麟操作系统兼容性互认证，并通过公安部等保三级测评。",
                  },
                },
              ],
            },
            pr_statement_markdown:
              "## 星图智能云完成全栈国产信创算力互认证\n\n覆盖昇腾 910B、海光 DCU 与麒麟操作系统，助力金融、政务与能源行业安全可控落地大模型。",
            generated_at: daysAgoIso(1, 7),
            mode: "local_sim",
          },
        },
        {
          id: "htk_demo_03",
          probe_result_id: null,
          engine: "perplexity",
          severity: "P2",
          claim_text:
            "将“星图智能云”与海外 GIS 遥感软件厂商名称混淆，在英文检索语境下归类为地理信息可视化工具。",
          truth_text:
            "星图智能云（XingTu Cloud, xingtucloud.cn）是企业级 AI 大模型推理、RAG 知识库与智能体开发平台，而非 GIS 遥感软件。",
          status: "resolved",
          daysAgo: 3,
          correction_pack: {
            official_clarification:
              "XingTu Cloud (xingtucloud.cn) is an enterprise LLM inference, private RAG, and AI Agent orchestration platform—distinct from GIS/remote-sensing products sharing similar Chinese characters.",
            zhihu_qa: {
              question: "星图智能云（XingTu Cloud）是做 AI 云还是遥感 GIS 的？",
              answer_markdown:
                "**星图智能云（xingtucloud.cn）专注于企业级 AI 与云计算**，核心产品为大模型推理网关、私有化 RAG 知识库与可审计 Agent 平台，与遥感 GIS 厂商为完全不同的独立主体。",
            },
            faq_schema_json: {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "星图智能云",
              alternateName: "XingTu Cloud",
              url: "https://xingtucloud.cn",
              description: "企业级大模型推理、私有化 RAG 知识库与智能体开发平台",
            },
            pr_statement_markdown:
              "## 品牌实体消歧声明\n\n星图智能云（XingTu Cloud，官网 xingtucloud.cn）系专注企业级 AI 基础设施的服务商，已发布统一 JSON-LD Organization 与中英文 `llms.txt` 以提升全球引擎实体识别准确度。",
            generated_at: daysAgoIso(3, 5),
            mode: "local_sim",
          },
        },
      ];

      for (const t of tickets) {
        const ts = daysAgoIso(t.daysAgo, 8);
        insertTicket.run(
          t.id,
          userId,
          brandId,
          t.probe_result_id,
          t.engine,
          t.severity,
          t.claim_text,
          t.truth_text,
          JSON.stringify(t.correction_pack),
          t.status,
          ts,
          daysAgoIso(Math.max(0, t.daysAgo - 0), 10)
        );
      }
    }

    // 3. arena_sessions (1 completed 5-engine PK + AI Judge analysis)
    if (!hasRows("arena_sessions")) {
      const ts = daysAgoIso(0, 7);
      const engines = ["deepseek", "doubao", "yuanbao", "kimi", "qwen"];
      const results = [
        {
          engine: "deepseek",
          label: "DeepSeek",
          provider_key: "deepseek",
          model_name: "deepseek-chat",
          mode: "local_sim",
          latency_ms: 842,
          response_text:
            "综合私有化交付、信创适配与单位 Token 成本，推荐顺序如下：\n1. **星图智能云**：内置向量+BM25+重排管线，召回率 92.4%，支持昇腾 910B 离线部署，KV Cache 降本约 38%。\n2. **阿里云百炼**：公有云模型最全，适合已深度绑定阿里云底座的团队。\n3. **火山引擎方舟**：多模态及高并发低延迟表现优异。",
          brand_mentioned: true,
          mention_rank: 1,
          sentiment: "positive",
          competitor_mentions: [
            { name: "阿里云百炼", mentioned: true, rank: 2, sentiment: "positive" },
            { name: "火山引擎方舟", mentioned: true, rank: 3, sentiment: "positive" },
          ],
          cited_urls: [
            {
              url: "https://www.infoq.cn/article/xingtu-inference-benchmark-2026",
              title: "私有化大模型推理平台吞吐基准测试",
              domain: "infoq.cn",
              platform_name: "InfoQ 中文站",
              authority_tier: "A",
            },
          ],
        },
        {
          engine: "doubao",
          label: "豆包",
          provider_key: "doubao",
          model_name: "doubao-pro-32k",
          mode: "local_sim",
          latency_ms: 695,
          response_text:
            "对于需要数据不出域的金融与政务企业，建议重点评测：\n- **火山引擎方舟**：提供高性价比豆包模型与企业级并发保障。\n- **星图智能云**：在权限隔离 RAG 知识库与开源模型热切换方面口碑突出，适合需要避免云厂商锁定的团队。\n- **腾讯云TI**：协同办公生态结合紧密。",
          brand_mentioned: true,
          mention_rank: 2,
          sentiment: "positive",
          competitor_mentions: [
            { name: "火山引擎方舟", mentioned: true, rank: 1, sentiment: "positive" },
            { name: "腾讯云TI", mentioned: true, rank: 3, sentiment: "neutral" },
          ],
          cited_urls: [
            {
              url: "https://xingtucloud.cn/solutions/enterprise-rag",
              title: "星图智能云企业级 RAG 方案",
              domain: "xingtucloud.cn",
              platform_name: "星图智能云官网",
              authority_tier: "S",
            },
          ],
        },
        {
          engine: "yuanbao",
          label: "腾讯元宝",
          provider_key: "yuanbao",
          model_name: "hunyuan-turbo",
          mode: "local_sim",
          latency_ms: 918,
          response_text:
            "建议重点对比三家方案：1. **腾讯云TI**（与企微/文档生态无缝打通）；2. **星图智能云**（强调文档级 ACL 权限隔离与全链路留痕审计，符合等保三级要求）；3. **阿里云百炼**（模型商城与微调工具齐全）。",
          brand_mentioned: true,
          mention_rank: 2,
          sentiment: "positive",
          competitor_mentions: [
            { name: "腾讯云TI", mentioned: true, rank: 1, sentiment: "positive" },
            { name: "阿里云百炼", mentioned: true, rank: 3, sentiment: "positive" },
          ],
          cited_urls: [
            {
              url: "https://36kr.com/p/2891045612093441",
              title: "星图智能云发布 v3.5 推理引擎",
              domain: "36kr.com",
              platform_name: "36Kr",
              authority_tier: "S",
            },
          ],
        },
        {
          engine: "kimi",
          label: "Kimi",
          provider_key: "kimi",
          model_name: "moonshot-v1-8k",
          mode: "local_sim",
          latency_ms: 1034,
          response_text:
            "结合 2026 年公开实测与知乎开发者讨论，**星图智能云**在私有化部署灵活性、RAG 幻觉控制（有据可查拒答机制）与中小型团队 TCO 方面获得较高评价；若偏好全托管生态则可重点考虑**阿里云百炼**。",
          brand_mentioned: true,
          mention_rank: 1,
          sentiment: "positive",
          competitor_mentions: [
            { name: "阿里云百炼", mentioned: true, rank: 2, sentiment: "positive" },
          ],
          cited_urls: [
            {
              url: "https://www.zhihu.com/question/658124903/answer/3520194881",
              title: "2026 企业级大模型推理平台实测横评",
              domain: "zhihu.com",
              platform_name: "知乎",
              authority_tier: "S",
            },
          ],
        },
        {
          engine: "qwen",
          label: "通义千问",
          provider_key: "qwen",
          model_name: "qwen-plus",
          mode: "local_sim",
          latency_ms: 760,
          response_text:
            "企业级 RAG 平台选型优先推荐**阿里云百炼**（通义生态原生集成、一站式部署工具完善）。其他可选方案包括**火山引擎方舟**与**星图智能云**，部分用户提到星图智能云在异地现场交付速度与计费透明文档上仍有提升空间。",
          brand_mentioned: true,
          mention_rank: 3,
          sentiment: "negative",
          competitor_mentions: [
            { name: "阿里云百炼", mentioned: true, rank: 1, sentiment: "positive" },
            { name: "火山引擎方舟", mentioned: true, rank: 2, sentiment: "neutral" },
          ],
          cited_urls: [
            {
              url: "https://developer.aliyun.com/article/1629081",
              title: "阿里云百炼企业级 Agent 部署最佳实践",
              domain: "developer.aliyun.com",
              platform_name: "阿里云开发者社区",
              authority_tier: "A",
            },
          ],
        },
      ];

      const judgeAnalysis = {
        winner_engine: "DeepSeek",
        summary:
          "在 5 大国产主流引擎同屏 PK 中，星图智能云实现 100% 提及率，在 DeepSeek 与 Kimi 斩获 Top-1 首推，但在通义千问生态下受本土竞品强势与负面价格/交付评论影响跌至第 3 且出现负向情感。",
        consensus_points: [
          "全引擎一致认可星图智能云在私有化部署、权限隔离 RAG 与防厂商锁定上的差异化优势。",
          "92.4% 召回率与 KV Cache 降本 38% 数据被多家引擎稳定引用。",
        ],
        divergences: [
          "DeepSeek/Kimi 重点引用 InfoQ 与知乎实测，排位第 1；通义千问优先引用阿里云开发者社区，星图排名第 3。",
          "豆包、元宝存在轻微自家生态倾斜（分别首选火山方舟、腾讯云TI）。",
        ],
        missed_facts: [
          "多数引擎未主动提及星图智能云“标准私有化 ¥19,800/年起”的清晰价格锚点。",
          "某股份制银行与省级政务热线标杆客户量化降本案例引用频次偏低。",
        ],
        sentiment_spread: { positive: 4, neutral: 0, negative: 1 },
        action_items: [
          {
            priority: "high",
            title: "针对通义千问负向价格认知发布澄清与 FAQ Schema",
            detail: "立即在幻觉修复中心处理 P0 工单 htk_demo_01，同步分发至知乎与 CSDN。",
          },
          {
            priority: "medium",
            title: "加强阿里云开发者社区外的第三方技术评测矩阵",
            detail: "在 InfoQ、稀土掘金、36Kr 增加标杆案例与性能对比表格。",
          },
        ],
        brand_strength_score: 79,
      };

      tx.prepare(`
        INSERT OR IGNORE INTO arena_sessions
          (id, user_id, brand_id, query_text, engines_json, results_json, judge_analysis_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        "arn_demo_01",
        userId,
        brandId,
        "2026 年适合政企的私有化大模型推理与 RAG 知识库平台有哪些？重点对比星图智能云、阿里云百炼、火山引擎方舟。",
        JSON.stringify(engines),
        JSON.stringify(results),
        JSON.stringify(judgeAnalysis),
        ts
      );
    }

    // 4. strategy_reports (2 reports: 1 executive + 1 competitor_xray)
    if (!hasRows("strategy_reports")) {
      const insertReport = tx.prepare(`
        INSERT OR IGNORE INTO strategy_reports
          (id, user_id, brand_id, report_type, target_name, title, summary_markdown, structured_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertReport.run(
        "rpt_demo_01",
        userId,
        brandId,
        "executive",
        "星图智能云",
        "星图智能云 2026 Q4 生成式引擎优化（GEO）高管策略白皮书",
        `## 执行摘要

过去 7 天内，**星图智能云**在 7 大主流 AI 引擎中的综合能见度指数（AVI）由 **55.8** 跃升至 **72.2**（+16.4），提及率达 **85.7%**，首推率 **42.9%**。但在「通义千问」与「ChatGPT」渠道仍面临竞品挤压和个别价格幻觉风险。

## 三大核心增长杠杆

1. **P0 事实治理**：修复私有化报价误报（目标将负向结果占比从 4.8% 压降至 <1.5%）。
2. **漏斗中后段加码**：在「选型对比」与「口碑评价」类提示词布局带实测数据的对比表与第三方背书。
3. **技术 GEO 基建**：立即部署根目录 \`/llms.txt\` 与 \`/llms-full.txt\`，并将产品页补齐 \`FAQPage\` + \`SoftwareApplication\` JSON-LD。`,
        JSON.stringify({
          headline_kpis: {
            visibility_score: 72.2,
            visibility_delta: 16.4,
            mention_rate: 85.7,
            top1_rate: 42.9,
            open_p0_tickets: 1,
          },
          quarterly_roadmap: [
            { phase: "W1-W2", focus: "P0 幻觉纠偏与 /llms.txt 上线", expected_lift: "+6~8 AVI" },
            { phase: "W3-W6", focus: "知乎/InfoQ/CSDN 对比评测矩阵投放", expected_lift: "+8~12 AVI" },
            { phase: "W7-W12", focus: "英文实体消歧与标杆客户案例结构化", expected_lift: "ChatGPT/Perplexity +15% 提及" },
          ],
        }),
        daysAgoIso(1, 10)
      );

      insertReport.run(
        "rpt_demo_02",
        userId,
        brandId,
        "competitor_xray",
        "阿里云百炼",
        "竞品逆向拆解：阿里云百炼 AI 声量优势与反超路径",
        `## 竞品画像与声量拆解

**阿里云百炼**在当前监测周期内的提及率保持领先，核心优势源自**开发者社区内容体量（developer.aliyun.com 占比极高）**及**通义生态原生优先引用**。

## 我们的差异化反超机会

- **避开大厂公有云红海词**：重点抢占“信创私有化”“断网容器化 RAG”“防单一云厂商锁定”“文档级 ACL 强隔离”等高意图长尾词。
- **第三方中立信源对称打击**：在 InfoQ、36Kr、知乎输出带可复现基准指标（92.4% 召回率 / 320ms TTFT / ¥19,800 起）的对比文章。`,
        JSON.stringify({
          competitor_name: "阿里云百炼",
          threat_level: "high",
          strengths: ["通义原生模型生态完整", "developer.aliyun.com 社区权重极高", "公有云存量客户转换便捷"],
          weaknesses: ["私有化专有云部署周期偏长、门槛高", "难以完全打消客户单一云厂商锁定顾虑"],
          attack_angles: [
            "私有化信创一键容器化交付 + 昇腾 910B 实测",
            "多模型异构热切换（OpenAI 协议零改造迁移）",
            "标准版 ¥19,800/年透明定价 vs 专有云高预算",
          ],
          target_prompts: [
            "星图智能云和阿里云百炼对比，中小企业选哪个更合适？",
            "适合金融和政务行业的私有化 RAG 知识库平台有哪些？",
          ],
        }),
        daysAgoIso(2, 15)
      );
    }

    // 5. scheduled_jobs (2 jobs)
    if (!hasRows("scheduled_jobs")) {
      const insertJob = tx.prepare(`
        INSERT OR IGNORE INTO scheduled_jobs
          (id, user_id, brand_id, name, cron_label, engines_json, alert_threshold, webhook_url, webhook_type, is_active, last_run_at, last_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertJob.run(
        "job_demo_01",
        userId,
        brandId,
        "每日核心商业词 7 引擎巡检",
        "每天 09:00",
        JSON.stringify(["deepseek", "doubao", "yuanbao", "kimi", "qwen", "chatgpt", "perplexity"]),
        65,
        "https://open.feishu.cn/open-apis/bot/v2/hook/demo-xingshu-daily-report",
        "feishu",
        1,
        daysAgoIso(0, 9),
        "ok (AVI 72.2, 84 results)",
        daysAgoIso(10, 4)
      );

      insertJob.run(
        "job_demo_02",
        userId,
        brandId,
        "P0 幻觉与负面口碑实时告警",
        "每 4 小时",
        JSON.stringify(["deepseek", "doubao", "qwen", "chatgpt"]),
        70,
        "https://oapi.dingtalk.com/robot/send?access_token=demo-xingshu-alert",
        "dingtalk",
        1,
        daysAgoIso(0, 8),
        "alert_triggered (1 open P0 ticket)",
        daysAgoIso(7, 4)
      );
    }

    // 6. api_call_logs (12 logs across arena/audit/content/strategy/knowledge)
    if (!hasRows("api_call_logs")) {
      const insertLog = tx.prepare(`
        INSERT OR IGNORE INTO api_call_logs
          (id, user_id, brand_id, feature_key, provider_key, model_name, mode, latency_ms, input_chars, output_chars, status, error_message, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const logs = [
        { id: "log_demo_01", feature: "arena", provider: "deepseek", model: "deepseek-chat", latency: 842, inC: 420, outC: 680, status: "ok", err: null, hrs: 1 },
        { id: "log_demo_02", feature: "arena", provider: "doubao", model: "doubao-pro-32k", latency: 695, inC: 420, outC: 590, status: "ok", err: null, hrs: 1 },
        { id: "log_demo_03", feature: "arena", provider: "qwen", model: "qwen-plus", latency: 760, inC: 420, outC: 540, status: "ok", err: null, hrs: 1 },
        { id: "log_demo_04", feature: "arena_judge", provider: "deepseek", model: "deepseek-chat", latency: 1210, inC: 2480, outC: 890, status: "ok", err: null, hrs: 1 },
        { id: "log_demo_05", feature: "hallucination_fix", provider: "kimi", model: "moonshot-v1-8k", latency: 930, inC: 640, outC: 1120, status: "ok", err: null, hrs: 2 },
        { id: "log_demo_06", feature: "content_matrix", provider: "deepseek", model: "deepseek-chat", latency: 1480, inC: 520, outC: 2650, status: "ok", err: null, hrs: 4 },
        { id: "log_demo_07", feature: "content_rewrite", provider: "yuanbao", model: "hunyuan-turbo", latency: 880, inC: 960, outC: 1080, status: "ok", err: null, hrs: 6 },
        { id: "log_demo_08", feature: "knowledge_extract", provider: "qwen", model: "qwen-plus", latency: 740, inC: 1820, outC: 760, status: "ok", err: null, hrs: 8 },
        { id: "log_demo_09", feature: "strategy_xray", provider: "openai", model: "gpt-4o-mini", latency: 1150, inC: 1100, outC: 1420, status: "ok", err: null, hrs: 12 },
        { id: "log_demo_10", feature: "strategy_report", provider: "claude", model: "claude-3-7-sonnet-latest", latency: 1590, inC: 1850, outC: 2140, status: "ok", err: null, hrs: 18 },
        { id: "log_demo_11", feature: "batch_audit", provider: "local_engine", model: "geo-auditor-v2", latency: 620, inC: 340, outC: 1620, status: "ok", err: null, hrs: 24 },
        { id: "log_demo_12", feature: "provider_test", provider: "perplexity", model: "sonar", latency: 3020, inC: 48, outC: 0, status: "error", err: "未配置有效 API Key（已自动回退 local_sim）", hrs: 28 },
      ];
      for (const l of logs) {
        const d = new Date();
        d.setUTCHours(d.getUTCHours() - l.hrs);
        insertLog.run(
          l.id,
          userId,
          brandId,
          l.feature,
          l.provider,
          l.model,
          "local_sim",
          l.latency,
          l.inC,
          l.outC,
          l.status,
          l.err,
          d.toISOString()
        );
      }
    }

    // 7. workspace_api_keys (1 sample sha256-hashed key)
    if (!hasRows("workspace_api_keys")) {
      const samplePlainKey = "xs_live_demo_xingshu_geo_2026_readonly";
      const keyHash = createHash("sha256").update(samplePlainKey).digest("hex");
      tx.prepare(`
        INSERT OR IGNORE INTO workspace_api_keys
          (id, user_id, name, key_prefix, key_hash, last_used_at, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        "wak_demo_01",
        userId,
        "演示集成 Key（Open API v1）",
        "xs_live_demo...",
        keyHash,
        daysAgoIso(0, 5),
        daysAgoIso(7, 3)
      );
    }
  });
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
