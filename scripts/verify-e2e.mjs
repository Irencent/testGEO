#!/usr/bin/env node
/**
 * End-to-end functional, commercial billing, Flagship 2.0 API matrix,
 * and headless Chrome UI verification for 星枢 GEO (XingShu GEO).
 *
 * Uses Node 24 built-ins (fetch, WebSocket, child_process, fs) + existing
 * better-sqlite3 package to clean up temporary verification records.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Database = require("better-sqlite3");

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const CDP_PORT = Number(process.env.CDP_PORT || 9222);
const CHROME_BIN = process.env.CHROME_BIN || "/usr/bin/google-chrome";
const SCREENSHOT_DIR =
  process.env.SCREENSHOT_DIR ||
  "/home/huyanshen/.gemini/antigravity-cli/brain/e865e149-c788-463c-bb0e-bab98ee7f4e1";
const DB_PATH = path.resolve(process.cwd(), "data/geo.sqlite");

const failures = [];
const warnings = [];
const screenshots = [];

function pass(label, detail = "") {
  console.log(`✅ [PASS] ${label}${detail ? ` — ${detail}` : ""}`);
}

function fail(label, detail = "") {
  const msg = `${label}${detail ? ` — ${detail}` : ""}`;
  console.error(`❌ [FAIL] ${msg}`);
  failures.push(msg);
}

function warn(label, detail = "") {
  const msg = `${label}${detail ? ` — ${detail}` : ""}`;
  console.warn(`⚠️  [WARN] ${msg}`);
  warnings.push(msg);
}

function assert(cond, label, detail = "") {
  if (cond) pass(label, detail);
  else fail(label, detail);
  return cond;
}

class HttpClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  getCookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  captureSetCookies(res) {
    const list =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : res.headers.get("set-cookie")
          ? [res.headers.get("set-cookie")]
          : [];
    for (const raw of list) {
      const pair = raw.split(";")[0];
      const eq = pair.indexOf("=");
      if (eq === -1) continue;
      const key = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (!val || /max-age=0/i.test(raw)) {
        this.cookies.delete(key);
      } else {
        this.cookies.set(key, val);
      }
    }
  }

  async req(method, urlPath, body, extraHeaders = {}) {
    const headers = { ...extraHeaders };
    const cookieHeader = this.getCookieHeader();
    if (cookieHeader && !headers.authorization) headers.cookie = cookieHeader;
    if (body !== undefined) headers["content-type"] = "application/json";

    const res = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    this.captureSetCookies(res);

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json };
  }
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function cleanupTestUserByEmail(email) {
  if (!fs.existsSync(DB_PATH)) {
    warn("Cleanup DB skipped", `DB file not found at ${DB_PATH}`);
    return;
  }
  const db = new Database(DB_PATH);
  try {
    db.pragma("foreign_keys = ON");
    const row = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (!row) {
      pass("Cleanup temp test user", `no row found for ${email}`);
      return;
    }
    const delUser = db.prepare("DELETE FROM users WHERE id = ?").run(row.id);
    db.prepare("DELETE FROM site_audits WHERE user_id = ?").run(row.id);
    pass("Cleanup temp test user", `deleted ${email} (changes=${delUser.changes})`);
  } finally {
    db.close();
  }
}

function cleanupOrphanedTestAudit(testUrl) {
  if (!fs.existsSync(DB_PATH)) return;
  const db = new Database(DB_PATH);
  try {
    db.prepare(
      "DELETE FROM site_audits WHERE user_id IS NULL AND url LIKE ?"
    ).run(`${testUrl}%`);
  } finally {
    db.close();
  }
}

async function runApiVerification() {
  console.log("\n=== 1. V1 API & Commercial Loop Verification ===");

  const anon = new HttpClient(BASE_URL);

  // 1a. Confirm home page returns 200
  const home = await anon.req("GET", "/");
  assert(home.status === 200, "GET / returns 200", `status=${home.status}`);

  // 1b. Unauthenticated protected endpoints return 401
  const protectedEndpoints = [
    ["GET", "/api/auth/me"],
    ["GET", "/api/brands"],
    ["GET", "/api/prompts"],
    ["GET", "/api/competitors"],
    ["GET", "/api/competitors/compare"],
    ["GET", "/api/monitor/runs"],
    ["GET", "/api/monitor/results"],
    ["GET", "/api/dashboard/overview"],
    ["GET", "/api/citations"],
    ["GET", "/api/content"],
    ["GET", "/api/billing/subscription"],
    ["GET", "/api/billing/orders"],
    ["GET", "/api/settings/providers"],
    ["GET", "/api/audit"],
    ["GET", "/api/arena/history"],
    ["GET", "/api/hallucinations"],
    ["GET", "/api/knowledge"],
    ["GET", "/api/knowledge/graph"],
    ["GET", "/api/strategy/funnel"],
    ["GET", "/api/strategy/reports"],
    ["GET", "/api/automation/jobs"],
    ["GET", "/api/automation/logs"],
    ["GET", "/api/automation/keys"],
  ];
  for (const [m, p] of protectedEndpoints) {
    const r = await anon.req(m, p);
    assert(r.status === 401, `Unauth ${m} ${p} -> 401`, `status=${r.status}`);
  }

  // 1c. Public plans endpoint
  const plansRes = await anon.req("GET", "/api/billing/plans");
  assert(
    plansRes.status === 200 &&
      Array.isArray(plansRes.json?.plans) &&
      plansRes.json.plans.length === 3,
    "GET /api/billing/plans returns 3 plans",
    `status=${plansRes.status}, count=${plansRes.json?.plans?.length}`
  );

  // 1d. Public audit + SSRF guard
  const auditUrl = "https://xingtucloud.cn";
  const auditRes = await anon.req("POST", "/api/audit", { url: auditUrl });
  const audit = auditRes.json?.audit;
  assert(
    auditRes.status === 200 &&
      typeof audit?.overall_score === "number" &&
      audit.overall_score >= 0 &&
      audit.overall_score <= 100 &&
      Array.isArray(audit?.checks) &&
      audit.checks.length > 0 &&
      audit?.scores,
    "Public POST /api/audit returns structured score",
    `status=${auditRes.status}, score=${audit?.overall_score}, checks=${audit?.checks?.length}`
  );
  cleanupOrphanedTestAudit(auditUrl);

  const ssrfRes = await anon.req("POST", "/api/audit", {
    url: "http://127.0.0.1:3000/api/auth/me",
  });
  assert(
    ssrfRes.status === 400 || ssrfRes.status === 403 || ssrfRes.status === 422,
    "SSRF guard blocks loopback URL on POST /api/audit",
    `status=${ssrfRes.status}, err=${ssrfRes.json?.error}`
  );

  // 1e. Register new test user -> verify free plan & limits
  const ts = Date.now();
  const testEmail = `e2e-test-${ts}@xingshugeo.local`;
  const testClient = new HttpClient(BASE_URL);
  let testUserId = null;

  try {
    const regRes = await testClient.req("POST", "/api/auth/register", {
      email: testEmail,
      password: "TestPassword123!",
      name: "自动化测试用户",
      company: "测试科技有限公司",
    });
    testUserId = regRes.json?.user?.id;
    const sub = regRes.json?.subscription;
    assert(
      regRes.status === 201 &&
        sub?.plan_code === "free" &&
        sub?.prompt_limit === 5 &&
        sub?.probe_limit === 20 &&
        sub?.content_limit === 3 &&
        sub?.probes_used === 0 &&
        sub?.contents_used === 0,
      "POST /api/auth/register creates free plan user",
      `status=${regRes.status}, plan=${sub?.plan_code}, limits=${sub?.prompt_limit}/${sub?.probe_limit}/${sub?.content_limit}`
    );

    const brandRes = await testClient.req("POST", "/api/brands", {
      name: "智算云测",
      aliases: ["智算云"],
      domain: "zhisuan-e2e.cn",
      industry: "企业级 AI 基础设施",
      description: "面向政企客户的大模型推理与知识库检索平台",
      competitors: [
        { name: "竞品A云", domain: "competitora.cn" },
        { name: "竞品B智能", domain: "competitorb.cn" },
      ],
    });
    const brandId = brandRes.json?.brand?.id;
    assert(
      brandRes.status === 201 && !!brandId,
      "POST /api/brands creates brand",
      `status=${brandRes.status}, id=${brandId}`
    );

    const sugRes = await testClient.req("POST", "/api/prompts/suggest", {
      brand_id: brandId,
      count: 6,
    });
    assert(
      sugRes.status === 200 &&
        Array.isArray(sugRes.json?.suggestions) &&
        sugRes.json.suggestions.length >= 3,
      "POST /api/prompts/suggest returns commercial suggestions",
      `status=${sugRes.status}, count=${sugRes.json?.suggestions?.length}`
    );

    const p1Res = await testClient.req("POST", "/api/prompts", {
      brand_id: brandId,
      query_text: "2026年企业私有化大模型推理平台推荐哪家？",
      intent_type: "recommendation",
      category: "行业推荐",
    });
    const p2Res = await testClient.req("POST", "/api/prompts", {
      brand_id: brandId,
      query_text: "智算云测和竞品A云怎么选？",
      intent_type: "comparison",
      category: "选型对比",
    });
    const promptIds = [p1Res.json?.prompt?.id, p2Res.json?.prompt?.id].filter(Boolean);
    assert(
      p1Res.status === 201 && p2Res.status === 201 && promptIds.length === 2,
      "POST /api/prompts adds 2 prompts",
      `statuses=${p1Res.status},${p2Res.status}`
    );

    const runRes = await testClient.req("POST", "/api/monitor/run", {
      brand_id: brandId,
      engines: ["deepseek", "doubao"],
      prompt_ids: promptIds,
    });
    const runId = runRes.json?.run?.id;
    assert(
      runRes.status === 201 &&
        !!runId &&
        runRes.json?.results_count === 4 &&
        runRes.json?.quota?.used === 4,
      "POST /api/monitor/run executes 4 probes & increments probes_used",
      `status=${runRes.status}, runId=${runId}, results=${runRes.json?.results_count}, used=${runRes.json?.quota?.used}`
    );

    const runsList = await testClient.req("GET", `/api/monitor/runs?brandId=${brandId}`);
    assert(
      runsList.status === 200 && runsList.json?.runs?.some((r) => r.id === runId),
      "GET /api/monitor/runs persists new run",
      `count=${runsList.json?.runs?.length}`
    );

    const resList = await testClient.req(
      "GET",
      `/api/monitor/results?brandId=${brandId}&runId=${runId}`
    );
    assert(
      resList.status === 200 &&
        resList.json?.results?.length === 4 &&
        resList.json?.total === 4,
      "GET /api/monitor/results persists 4 results",
      `count=${resList.json?.results?.length}`
    );

    const citeList = await testClient.req("GET", `/api/citations?brandId=${brandId}`);
    assert(
      citeList.status === 200 &&
        Array.isArray(citeList.json?.citations) &&
        citeList.json.citations.length > 0,
      "GET /api/citations updated after monitor run",
      `sources=${citeList.json?.citations?.length}`
    );

    const genRes = await testClient.req("POST", "/api/content/generate", {
      brand_id: brandId,
      content_type: "qa",
      target_channel: "知乎",
      target_prompt: "2026年企业私有化大模型推理平台推荐哪家？",
      key_facts: ["支持国产芯片异构部署", "端到端延迟降低45%"],
      save: true,
    });
    const contentId = genRes.json?.content?.id;
    assert(
      genRes.status === 201 &&
        !!contentId &&
        typeof genRes.json?.content?.geo_score === "number" &&
        genRes.json?.content?.body_markdown?.length > 100 &&
        genRes.json?.quota?.used === 1,
      "POST /api/content/generate creates scored content & increments contents_used",
      `status=${genRes.status}, score=${genRes.json?.content?.geo_score}, used=${genRes.json?.quota?.used}`
    );

    const scoreRes = await testClient.req("POST", "/api/content/score", {
      title: "企业级私有化大模型推理平台选型指南",
      body_markdown: genRes.json?.content?.body_markdown || "测试内容",
      brand_name: "智算云测",
      target_prompt: "2026年企业私有化大模型推理平台推荐哪家？",
    });
    assert(
      scoreRes.status === 200 &&
        typeof scoreRes.json?.geo_score === "number" &&
        scoreRes.json?.score_breakdown,
      "POST /api/content/score returns breakdown",
      `status=${scoreRes.status}, score=${scoreRes.json?.geo_score}`
    );

    const llmsRes = await testClient.req("POST", "/api/technical/llms-txt", {
      brand_id: brandId,
      site_url: "https://zhisuan-e2e.cn",
    });
    assert(
      llmsRes.status === 200 &&
        typeof llmsRes.json?.llms_txt === "string" &&
        llmsRes.json.llms_txt.includes("智算云测") &&
        typeof llmsRes.json?.robots_txt_snippet === "string",
      "POST /api/technical/llms-txt generates llms.txt & robots.txt",
      `status=${llmsRes.status}, len=${llmsRes.json?.llms_txt?.length}`
    );

    const schemaRes = await testClient.req("POST", "/api/technical/schema", {
      brand_id: brandId,
      schema_type: "FAQPage",
      payload: {
        faqs: [
          {
            question: "智算云测支持哪些大模型部署方式？",
            answer: "支持公有云 SaaS、VPC 专有云与本地化信创一体机部署。",
          },
        ],
      },
    });
    assert(
      schemaRes.status === 200 &&
        schemaRes.json?.schema_json?.["@type"] === "FAQPage" &&
        typeof schemaRes.json?.script_tag === "string" &&
        schemaRes.json.script_tag.includes("application/ld+json"),
      "POST /api/technical/schema generates valid FAQPage JSON-LD",
      `status=${schemaRes.status}`
    );

    // Payment closed loop
    const orderRes = await testClient.req("POST", "/api/billing/orders", {
      plan_code: "pro",
      billing_cycle: "monthly",
      payment_method: "alipay",
    });
    const orderId = orderRes.json?.order?.id;
    assert(
      orderRes.status === 201 &&
        !!orderId &&
        orderRes.json?.order?.status === "pending" &&
        orderRes.json?.order?.amount_fen === 29900,
      "POST /api/billing/orders creates pending pro order (¥299)",
      `status=${orderRes.status}, orderId=${orderId}, fen=${orderRes.json?.order?.amount_fen}`
    );

    const payRes = await testClient.req("POST", `/api/billing/orders/${orderId}/pay`, {
      payment_method: "alipay",
    });
    assert(
      payRes.status === 200 &&
        payRes.json?.order?.status === "paid" &&
        !!payRes.json?.order?.paid_at &&
        payRes.json?.subscription?.plan_code === "pro" &&
        payRes.json?.subscription?.prompt_limit === 50 &&
        payRes.json?.subscription?.probe_limit === 500 &&
        payRes.json?.subscription?.content_limit === 50,
      "POST /api/billing/orders/[id]/pay upgrades subscription to pro",
      `status=${payRes.status}, plan=${payRes.json?.subscription?.plan_code}`
    );

    const invRes = await testClient.req("GET", `/api/billing/orders/${orderId}/invoice`);
    assert(
      invRes.status === 200 &&
        !!invRes.json?.invoice?.invoice_no &&
        invRes.json?.invoice?.item?.amount_fen === 29900,
      "GET /api/billing/orders/[id]/invoice returns invoice",
      `status=${invRes.status}, invoice_no=${invRes.json?.invoice?.invoice_no}`
    );

    const subRes = await testClient.req("GET", "/api/billing/subscription");
    assert(
      subRes.status === 200 &&
        subRes.json?.subscription?.plan_code === "pro" &&
        subRes.json?.usage?.probes?.limit === 500 &&
        subRes.json?.usage?.contents?.limit === 50 &&
        subRes.json?.usage?.probes?.used === 0 &&
        subRes.json?.usage?.contents?.used === 0,
      "GET /api/billing/subscription reflects pro plan & reset period quota",
      `plan=${subRes.json?.subscription?.plan_code}, probes=${subRes.json?.usage?.probes?.used}/${subRes.json?.usage?.probes?.limit}`
    );

    const loRes = await testClient.req("POST", "/api/auth/logout");
    assert(loRes.status === 200 && loRes.json?.ok === true, "POST /api/auth/logout");
  } finally {
    if (testUserId || testEmail) {
      cleanupTestUserByEmail(testEmail);
    }
  }

  // Demo login & seeded rich data check
  const demo = new HttpClient(BASE_URL);
  const demoRes = await demo.req("POST", "/api/auth/demo");
  assert(
    demoRes.status === 200 &&
      demoRes.json?.user?.email === "demo@xingshugeo.cn" &&
      demoRes.json?.subscription?.plan_code === "pro",
    "POST /api/auth/demo logs in Pro demo user",
    `status=${demoRes.status}, email=${demoRes.json?.user?.email}`
  );

  const demoChecks = [
    [
      "/api/dashboard/overview",
      (j) =>
        typeof j?.kpis?.visibility_score === "number" &&
        Array.isArray(j?.trend) &&
        j.trend.length >= 5 &&
        Array.isArray(j?.engine_breakdown) &&
        j.engine_breakdown.length === 7,
      (j) => `vis=${j?.kpis?.visibility_score}, trend=${j?.trend?.length}, engines=${j?.engine_breakdown?.length}`,
    ],
    [
      "/api/citations",
      (j) => Array.isArray(j?.citations) && j.citations.length >= 5,
      (j) => `sources=${j?.citations?.length}, cites=${j?.summary?.total_cites}`,
    ],
    [
      "/api/competitors/compare",
      (j) =>
        Array.isArray(j?.summary) &&
        j.summary.length >= 3 &&
        Array.isArray(j?.by_engine) &&
        j.by_engine.length >= 5,
      (j) => `competitors=${j?.summary?.length}, engines=${j?.by_engine?.length}`,
    ],
    [
      "/api/monitor/results?limit=50",
      (j) => Array.isArray(j?.results) && j.results.length >= 20 && j?.total >= 100,
      (j) => `returned=${j?.results?.length}, total=${j?.total}`,
    ],
    [
      "/api/content",
      (j) => Array.isArray(j?.contents) && j.contents.length >= 3,
      (j) => `contents=${j?.contents?.length}`,
    ],
    [
      "/api/billing/orders",
      (j) => Array.isArray(j?.orders) && j.orders.length >= 1,
      (j) => `orders=${j?.orders?.length}`,
    ],
    [
      "/api/settings/providers",
      (j) =>
        Array.isArray(j?.providers) &&
        j.providers.length === 10 &&
        j.providers.every((p) => !("api_key" in p) || !p.api_key),
      (j) => `providers=${j?.providers?.length}, keysMasked=true`,
    ],
  ];

  for (const [ep, validator, summarize] of demoChecks) {
    const r = await demo.req("GET", ep);
    const ok = r.status === 200 && validator(r.json);
    assert(ok, `Demo GET ${ep}`, `status=${r.status}, ${summarize(r.json)}`);
  }

  return demo;
}

async function runV2ApiVerification(demo) {
  console.log("\n=== 2. Flagship 2.0 API Matrix Verification ===");

  const brandsRes = await demo.req("GET", "/api/brands");
  const demoBrandId = brandsRes.json?.brands?.[0]?.id;
  assert(Boolean(demoBrandId), "Demo brand resolved for v2 tests", `brandId=${demoBrandId}`);

  // Snapshot baseline IDs so we can clean up any temporary records created against demo DB
  const db = new Database(DB_PATH);
  const baseArenaIds = new Set(
    db.prepare("SELECT id FROM arena_sessions").all().map((r) => r.id)
  );
  const baseTicketIds = new Set(
    db.prepare("SELECT id FROM hallucination_tickets").all().map((r) => r.id)
  );
  const baseReportIds = new Set(
    db.prepare("SELECT id FROM strategy_reports").all().map((r) => r.id)
  );
  const baseLogIds = new Set(
    db.prepare("SELECT id FROM api_call_logs").all().map((r) => r.id)
  );
  const baseAuditIds = new Set(
    db.prepare("SELECT id FROM site_audits").all().map((r) => r.id)
  );
  const baseLogCount = baseLogIds.size;
  const origTicketSnapshot = db
    .prepare("SELECT id, status, correction_pack_json, updated_at FROM hallucination_tickets")
    .all();
  db.close();

  const tempKnowledgeIds = [];
  const tempJobIds = [];
  const tempKeyIds = [];

  try {
    // 2a. Providers v2 (10 providers + test-all)
    const provRes = await demo.req("GET", "/api/settings/providers");
    const keys = (provRes.json?.providers || []).map((p) => p.provider_key);
    assert(
      provRes.status === 200 &&
        keys.length === 10 &&
        keys.includes("gemini") &&
        keys.includes("claude") &&
        keys.includes("custom_gateway"),
      "GET /api/settings/providers includes all 10 providers",
      `keys=${keys.join(",")}`
    );

    const testAllRes = await demo.req("POST", "/api/settings/providers/test-all", {});
    assert(
      testAllRes.status === 200 &&
        Array.isArray(testAllRes.json?.results) &&
        testAllRes.json.results.length === 10 &&
        typeof testAllRes.json?.summary?.total === "number",
      "POST /api/settings/providers/test-all checks all 10 providers",
      `status=${testAllRes.status}, total=${testAllRes.json?.summary?.total}, configured=${testAllRes.json?.summary?.configured}`
    );

    // 2b. Arena run + history
    const arenaRes = await demo.req("POST", "/api/arena/run", {
      brand_id: demoBrandId,
      query_text: "2026年政企私有化大模型推理平台推荐哪家？",
      engines: ["deepseek", "doubao", "qwen"],
    });
    const arenaId = arenaRes.json?.session?.id;
    assert(
      (arenaRes.status === 201 || arenaRes.status === 200) &&
        Boolean(arenaId) &&
        Array.isArray(arenaRes.json?.session?.results) &&
        arenaRes.json.session.results.length === 3 &&
        Boolean(arenaRes.json?.session?.judge_analysis),
      "POST /api/arena/run executes 3 engines + AI Judge",
      `status=${arenaRes.status}, id=${arenaId}, engines=${arenaRes.json?.session?.results?.length}`
    );

    const arenaHistRes = await demo.req(
      "GET",
      `/api/arena/history?brandId=${demoBrandId}&limit=10`
    );
    assert(
      arenaHistRes.status === 200 &&
        arenaHistRes.json?.sessions?.some((s) => s.id === arenaId),
      "GET /api/arena/history persists new arena session",
      `count=${arenaHistRes.json?.sessions?.length}`
    );

    // 2c. Hallucinations list + scan + fix + patch
    const halListRes = await demo.req("GET", `/api/hallucinations?brandId=${demoBrandId}`);
    const seedTicket = halListRes.json?.tickets?.[0];
    assert(
      halListRes.status === 200 &&
        Array.isArray(halListRes.json?.tickets) &&
        halListRes.json.tickets.length >= 3 &&
        halListRes.json?.summary?.total >= 3,
      "GET /api/hallucinations returns seeded tickets & summary",
      `total=${halListRes.json?.summary?.total}, p0=${halListRes.json?.summary?.p0}`
    );

    const scanRes = await demo.req("POST", "/api/hallucinations/scan", {
      brand_id: demoBrandId,
      limit: 30,
    });
    assert(
      (scanRes.status === 201 || scanRes.status === 200) &&
        typeof scanRes.json?.created_count === "number" &&
        Array.isArray(scanRes.json?.tickets),
      "POST /api/hallucinations/scan scans probe_results",
      `status=${scanRes.status}, created=${scanRes.json?.created_count}`
    );

    if (seedTicket?.id) {
      const fixRes = await demo.req("POST", `/api/hallucinations/${seedTicket.id}/fix`, {});
      const pack = fixRes.json?.correction_pack;
      assert(
        fixRes.status === 200 &&
          Boolean(pack?.official_clarification) &&
          Boolean(pack?.zhihu_qa) &&
          Boolean(pack?.faq_schema_json) &&
          Boolean(pack?.pr_statement_markdown),
        "POST /api/hallucinations/[id]/fix generates 4-part correction pack",
        `status=${fixRes.status}, ticketId=${seedTicket.id}`
      );

      const patchRes = await demo.req("PATCH", `/api/hallucinations/${seedTicket.id}`, {
        status: "in_progress",
      });
      assert(
        patchRes.status === 200 && patchRes.json?.ticket?.status === "in_progress",
        "PATCH /api/hallucinations/[id] updates status",
        `status=${patchRes.status}, newStatus=${patchRes.json?.ticket?.status}`
      );
    }

    // 2d. Knowledge CRUD + extract + graph
    const knowListRes = await demo.req("GET", `/api/knowledge?brandId=${demoBrandId}`);
    assert(
      knowListRes.status === 200 && knowListRes.json?.facts?.length >= 6,
      "GET /api/knowledge returns seeded facts",
      `count=${knowListRes.json?.facts?.length}`
    );

    const knowCreateRes = await demo.req("POST", "/api/knowledge", {
      brand_id: demoBrandId,
      category: "核心性能",
      title: "E2E验证临时事实条目",
      content: "星图智能云在 128K 上下文下首字延迟低于 420ms，支持国密 SM4。",
      source_url: "https://xingtucloud.cn/docs/perf",
      confidence: 0.95,
      verified: false,
    });
    const kId = knowCreateRes.json?.fact?.id;
    if (kId) tempKnowledgeIds.push(kId);
    assert(
      knowCreateRes.status === 201 && Boolean(kId),
      "POST /api/knowledge creates fact",
      `status=${knowCreateRes.status}, id=${kId}`
    );

    const knowPatchRes = await demo.req("PATCH", `/api/knowledge/${kId}`, {
      verified: true,
      confidence: 0.99,
    });
    assert(
      knowPatchRes.status === 200 && knowPatchRes.json?.fact?.verified === true,
      "PATCH /api/knowledge/[id] updates fact",
      `status=${knowPatchRes.status}`
    );

    const knowExtRes = await demo.req("POST", "/api/knowledge/extract", {
      brand_id: demoBrandId,
      raw_text:
        "星图智能云通过国家信创认证与等保三级，2026年推出全新推理网关，综合调用成本较行业均值降低38%，已服务120余家金融与政企客户。",
      save: false,
    });
    assert(
      knowExtRes.status === 200 &&
        Array.isArray(knowExtRes.json?.facts) &&
        knowExtRes.json.facts.length >= 1,
      "POST /api/knowledge/extract parses structured facts",
      `status=${knowExtRes.status}, count=${knowExtRes.json?.facts?.length}`
    );

    const graphRes = await demo.req("GET", `/api/knowledge/graph?brandId=${demoBrandId}`);
    assert(
      graphRes.status === 200 &&
        Array.isArray(graphRes.json?.nodes) &&
        graphRes.json.nodes.length >= 5 &&
        Array.isArray(graphRes.json?.edges) &&
        graphRes.json.edges.length >= 4 &&
        typeof graphRes.json?.llms_full_txt === "string" &&
        graphRes.json.llms_full_txt.includes("星图智能云") &&
        Boolean(graphRes.json?.unified_schema_json),
      "GET /api/knowledge/graph returns nodes/edges/llms_full_txt/unified_schema_json",
      `nodes=${graphRes.json?.nodes?.length}, edges=${graphRes.json?.edges?.length}, llmsLen=${graphRes.json?.llms_full_txt?.length}`
    );

    const knowDelRes = await demo.req("DELETE", `/api/knowledge/${kId}`);
    assert(
      knowDelRes.status === 200 && knowDelRes.json?.ok === true,
      "DELETE /api/knowledge/[id] deletes temp fact",
      `status=${knowDelRes.status}`
    );
    tempKnowledgeIds.length = 0;

    // 2e. Content v2: matrix (6 channels), rewrite, titles
    const matRes = await demo.req("POST", "/api/content/matrix", {
      brand_id: demoBrandId,
      target_prompt: "2026年适合金融行业的私有化 RAG 平台有哪些？",
      channels: ["知乎", "36Kr", "小红书", "CSDN", "微信公众号", "官网专栏"],
      key_facts: ["支持昇腾910B", "RAG 召回率 92.4%"],
      save: false,
    });
    assert(
      matRes.status === 200 &&
        Array.isArray(matRes.json?.items) &&
        matRes.json.items.length === 6,
      "POST /api/content/matrix generates 6 channel variants",
      `status=${matRes.status}, count=${matRes.json?.items?.length}`
    );

    const rwRes = await demo.req("POST", "/api/content/rewrite", {
      brand_id: demoBrandId,
      title: "企业大模型部署介绍",
      body_markdown: "我们公司提供很好用的大模型平台，价格很实惠，性能很强大，欢迎联系咨询。",
      target_prompt: "企业私有化大模型平台选型推荐",
    });
    assert(
      rwRes.status === 200 &&
        typeof rwRes.json?.original_score === "number" &&
        typeof rwRes.json?.rewritten_score === "number" &&
        typeof rwRes.json?.score_delta === "number" &&
        typeof rwRes.json?.rewritten_markdown === "string" &&
        rwRes.json.rewritten_markdown.length > 100,
      "POST /api/content/rewrite returns original/rewritten/delta scores",
      `original=${rwRes.json?.original_score}, rewritten=${rwRes.json?.rewritten_score}, delta=${rwRes.json?.score_delta}`
    );

    const titlesRes = await demo.req("POST", "/api/content/titles", {
      brand_id: demoBrandId,
      topic: "金融行业私有化 RAG 平台选型指南",
      target_prompt: "适合金融行业的私有化 RAG 平台有哪些？",
      channel: "知乎",
    });
    assert(
      titlesRes.status === 200 &&
        Array.isArray(titlesRes.json?.titles) &&
        titlesRes.json.titles.length >= 5,
      "POST /api/content/titles generates GEO titles & outline",
      `status=${titlesRes.status}, titles=${titlesRes.json?.titles?.length}`
    );

    // 2f. Strategy: competitor-xray, funnel, report, reports
    const xrayRes = await demo.req("POST", "/api/strategy/competitor-xray", {
      brand_id: demoBrandId,
      competitor_name: "阿里云百炼",
    });
    assert(
      (xrayRes.status === 201 || xrayRes.status === 200) &&
        Boolean(xrayRes.json?.report?.id) &&
        typeof xrayRes.json?.report?.summary_markdown === "string",
      "POST /api/strategy/competitor-xray creates X-Ray report",
      `status=${xrayRes.status}, id=${xrayRes.json?.report?.id}`
    );

    const funnelRes = await demo.req("GET", `/api/strategy/funnel?brandId=${demoBrandId}&days=7`);
    assert(
      funnelRes.status === 200 &&
        Array.isArray(funnelRes.json?.stages) &&
        funnelRes.json.stages.length >= 4,
      "GET /api/strategy/funnel returns intent funnel stages",
      `status=${funnelRes.status}, stages=${funnelRes.json?.stages?.length}`
    );

    const repGenRes = await demo.req("POST", "/api/strategy/report", {
      brand_id: demoBrandId,
      report_type: "executive",
      days: 7,
    });
    const repId = repGenRes.json?.report?.id;
    assert(
      (repGenRes.status === 201 || repGenRes.status === 200) && Boolean(repId),
      "POST /api/strategy/report generates executive whitepaper",
      `status=${repGenRes.status}, id=${repId}`
    );

    const repsListRes = await demo.req("GET", `/api/strategy/reports?brandId=${demoBrandId}`);
    assert(
      repsListRes.status === 200 &&
        repsListRes.json?.reports?.some((r) => r.id === repId),
      "GET /api/strategy/reports lists saved reports",
      `count=${repsListRes.json?.reports?.length}`
    );

    // 2g. Technical GEO Pro: batch audit, AXP, crawler logs
    const batchRes = await demo.req("POST", "/api/audit/batch", {
      urls: ["https://xingtucloud.cn", "https://docs.xingtucloud.cn"],
    });
    assert(
      batchRes.status === 200 &&
        Array.isArray(batchRes.json?.items) &&
        batchRes.json.items.length === 2,
      "POST /api/audit/batch audits 2 URLs",
      `status=${batchRes.status}, count=${batchRes.json?.items?.length}, avg=${batchRes.json?.avg_score}`
    );

    const axpRes = await demo.req("POST", "/api/technical/axp", {
      brand_id: demoBrandId,
      target_url: "https://xingtucloud.cn/solutions/enterprise-rag",
      page_title: "星图智能云企业级 RAG 方案",
    });
    assert(
      axpRes.status === 200 &&
        typeof axpRes.json?.html_snippet === "string" &&
        typeof axpRes.json?.markdown_mirror === "string" &&
        typeof axpRes.json?.json_ld_script === "string" &&
        typeof axpRes.json?.compression_ratio === "number",
      "POST /api/technical/axp generates HTML/Markdown/JSON-LD AXP",
      `status=${axpRes.status}, tokens=${axpRes.json?.token_estimate}, compression=${axpRes.json?.compression_ratio}`
    );

    const crawlRes = await demo.req("POST", "/api/technical/crawler-logs", {
      use_sample: true,
    });
    assert(
      crawlRes.status === 200 &&
        crawlRes.json?.total_lines > 0 &&
        crawlRes.json?.ai_bot_hits > 0 &&
        Array.isArray(crawlRes.json?.bots) &&
        crawlRes.json.bots.length > 0,
      "POST /api/technical/crawler-logs analyzes sample logs",
      `lines=${crawlRes.json?.total_lines}, ai_hits=${crawlRes.json?.ai_bot_hits}, bots=${crawlRes.json?.bots?.length}`
    );

    // 2h. Automation jobs CRUD + trigger + logs
    const jobCreateRes = await demo.req("POST", "/api/automation/jobs", {
      brand_id: demoBrandId,
      name: "E2E验证临时巡检任务",
      cron_label: "每天 08:30",
      engines: ["deepseek", "doubao"],
      alert_threshold: 65,
      webhook_url: "",
      webhook_type: "feishu",
      is_active: true,
    });
    const jobId = jobCreateRes.json?.job?.id;
    if (jobId) tempJobIds.push(jobId);
    assert(
      jobCreateRes.status === 201 && Boolean(jobId),
      "POST /api/automation/jobs creates scheduled job",
      `status=${jobCreateRes.status}, id=${jobId}`
    );

    const jobListRes = await demo.req("GET", `/api/automation/jobs?brandId=${demoBrandId}`);
    assert(
      jobListRes.status === 200 && jobListRes.json?.jobs?.some((j) => j.id === jobId),
      "GET /api/automation/jobs lists new job",
      `count=${jobListRes.json?.jobs?.length}`
    );

    const jobPatchRes = await demo.req("PATCH", `/api/automation/jobs/${jobId}`, {
      name: "E2E验证已更新巡检任务",
      alert_threshold: 70,
    });
    assert(
      jobPatchRes.status === 200 &&
        jobPatchRes.json?.job?.name === "E2E验证已更新巡检任务",
      "PATCH /api/automation/jobs/[id] updates job",
      `status=${jobPatchRes.status}`
    );

    const trigRes = await demo.req("POST", `/api/automation/jobs/${jobId}/trigger`, {});
    assert(
      trigRes.status === 200 && typeof trigRes.json?.avi_score === "number",
      "POST /api/automation/jobs/[id]/trigger runs job check",
      `status=${trigRes.status}, avi=${trigRes.json?.avi_score}`
    );

    const jobDelRes = await demo.req("DELETE", `/api/automation/jobs/${jobId}`);
    assert(
      jobDelRes.status === 200 && jobDelRes.json?.ok === true,
      "DELETE /api/automation/jobs/[id] deletes temp job",
      `status=${jobDelRes.status}`
    );
    tempJobIds.length = 0;

    // 2i. Open API keys CRUD + Bearer auth /api/v1/geo/diagnose
    const keyCreateRes = await demo.req("POST", "/api/automation/keys", {
      name: "E2E-CI-Key",
    });
    const keyId = keyCreateRes.json?.key?.id;
    const plainKey = keyCreateRes.json?.plain_key;
    if (keyId) tempKeyIds.push(keyId);
    assert(
      keyCreateRes.status === 201 &&
        Boolean(keyId) &&
        typeof plainKey === "string" &&
        plainKey.startsWith("xs_live_"),
      "POST /api/automation/keys issues xs_live_ key once",
      `status=${keyCreateRes.status}, prefix=${keyCreateRes.json?.key?.key_prefix}`
    );

    const keysListRes = await demo.req("GET", "/api/automation/keys");
    assert(
      keysListRes.status === 200 &&
        keysListRes.json?.keys?.some((k) => k.id === keyId) &&
        keysListRes.json.keys.every((k) => !("plain_key" in k) && !("key_hash" in k)),
      "GET /api/automation/keys masks keys securely",
      `count=${keysListRes.json?.keys?.length}`
    );

    // Invalid key -> 401
    const anonV1 = new HttpClient(BASE_URL);
    const badV1 = await anonV1.req(
      "POST",
      "/api/v1/geo/diagnose",
      { url: "https://xingtucloud.cn" },
      { authorization: "Bearer xs_live_invalidkey00000000" }
    );
    assert(
      badV1.status === 401,
      "POST /api/v1/geo/diagnose rejects invalid Bearer key (401)",
      `status=${badV1.status}`
    );

    // Valid Bearer key — URL mode
    const urlV1 = await anonV1.req(
      "POST",
      "/api/v1/geo/diagnose",
      { url: "https://xingtucloud.cn", brand_name: "星图智能云" },
      { authorization: `Bearer ${plainKey}` }
    );
    assert(
      urlV1.status === 200 &&
        Boolean(urlV1.json?.request_id) &&
        typeof urlV1.json?.audit?.overall_score === "number" &&
        Boolean(urlV1.json?.ai_visibility_snapshot),
      "POST /api/v1/geo/diagnose works in URL mode with Bearer key",
      `status=${urlV1.status}, score=${urlV1.json?.audit?.overall_score}`
    );

    // Valid Bearer key — Text mode
    const txtV1 = await anonV1.req(
      "POST",
      "/api/v1/geo/diagnose",
      {
        query: "企业级私有化 RAG 平台推荐",
        text: "星图智能云 Enterprise RAG 支持昇腾910B与国密加密，召回率提升至92.4%，内置完整合规审计与FAQ结构。",
        brand_name: "星图智能云",
      },
      { authorization: `Bearer ${plainKey}` }
    );
    assert(
      txtV1.status === 200 &&
        typeof txtV1.json?.text_diagnosis?.geo_score === "number",
      "POST /api/v1/geo/diagnose works in text mode with Bearer key",
      `status=${txtV1.status}, geo_score=${txtV1.json?.text_diagnosis?.geo_score}`
    );

    const keyDelRes = await demo.req("DELETE", `/api/automation/keys/${keyId}`);
    assert(
      keyDelRes.status === 200 && keyDelRes.json?.ok === true,
      "DELETE /api/automation/keys/[id] revokes temp key",
      `status=${keyDelRes.status}`
    );
    tempKeyIds.length = 0;

    // 2j. Verify api_call_logs telemetry grew
    const logsRes = await demo.req("GET", "/api/automation/logs?limit=50");
    assert(
      logsRes.status === 200 &&
        Array.isArray(logsRes.json?.logs) &&
        logsRes.json?.stats?.total_calls > baseLogCount,
      "GET /api/automation/logs telemetry grew after v2 calls",
      `before=${baseLogCount}, after=${logsRes.json?.stats?.total_calls}`
    );
  } finally {
    // Restore demo DB to spotless seeded state
    const cleanDb = new Database(DB_PATH);
    try {
      for (const r of cleanDb.prepare("SELECT id FROM arena_sessions").all()) {
        if (!baseArenaIds.has(r.id)) {
          cleanDb.prepare("DELETE FROM arena_sessions WHERE id = ?").run(r.id);
        }
      }
      for (const r of cleanDb.prepare("SELECT id FROM hallucination_tickets").all()) {
        if (!baseTicketIds.has(r.id)) {
          cleanDb.prepare("DELETE FROM hallucination_tickets WHERE id = ?").run(r.id);
        }
      }
      for (const orig of origTicketSnapshot) {
        cleanDb
          .prepare(
            "UPDATE hallucination_tickets SET status = ?, correction_pack_json = ?, updated_at = ? WHERE id = ?"
          )
          .run(orig.status, orig.correction_pack_json, orig.updated_at, orig.id);
      }
      for (const r of cleanDb.prepare("SELECT id FROM strategy_reports").all()) {
        if (!baseReportIds.has(r.id)) {
          cleanDb.prepare("DELETE FROM strategy_reports WHERE id = ?").run(r.id);
        }
      }
      for (const r of cleanDb.prepare("SELECT id FROM api_call_logs").all()) {
        if (!baseLogIds.has(r.id)) {
          cleanDb.prepare("DELETE FROM api_call_logs WHERE id = ?").run(r.id);
        }
      }
      for (const r of cleanDb.prepare("SELECT id FROM site_audits").all()) {
        if (!baseAuditIds.has(r.id)) {
          cleanDb.prepare("DELETE FROM site_audits WHERE id = ?").run(r.id);
        }
      }
      for (const id of tempKnowledgeIds) {
        cleanDb.prepare("DELETE FROM knowledge_facts WHERE id = ?").run(id);
      }
      for (const id of tempJobIds) {
        cleanDb.prepare("DELETE FROM scheduled_jobs WHERE id = ?").run(id);
      }
      for (const id of tempKeyIds) {
        cleanDb.prepare("DELETE FROM workspace_api_keys WHERE id = ?").run(id);
      }
      pass("Cleanup demo DB temp v2 records", "restored spotless seeded state");
    } finally {
      cleanDb.close();
    }
  }
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const fns = this.listeners.get(msg.method) || [];
        for (const fn of fns) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  clearListeners(method) {
    this.listeners.delete(method);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 20000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function waitForCDP(port, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(200);
  }
  throw new Error(`Chrome CDP did not start on port ${port} within ${timeoutMs}ms`);
}

async function captureScreenshot(cdp, filePath) {
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
  });
  fs.writeFileSync(filePath, Buffer.from(data, "base64"));
}

async function runBrowserVerification() {
  console.log("\n=== 3. Headless Google Chrome Verification — All 16 Routes (1440x900 Light) ===");
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const chromeUserData = `/tmp/xingshu-chrome-cdp-${Date.now()}`;
  const chrome = spawn(
    CHROME_BIN,
    [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      "--window-size=1440,900",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-extensions",
      "--no-first-run",
      "--lang=zh-CN",
      `--user-data-dir=${chromeUserData}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let cdp = null;
  try {
    const version = await waitForCDP(CDP_PORT);
    pass("Headless Chrome started", version.Browser || "Chrome");

    const targetsRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error("No page target found in Chrome CDP");
    }

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Log.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "light" }],
    });

    let currentErrors = [];
    let currentExceptions = [];
    let current500s = [];
    let currentUnexpected4xx = [];
    let allowUnauth401 = true;

    cdp.on("Runtime.consoleAPICalled", (evt) => {
      if (evt.type === "error") {
        const text = (evt.args || [])
          .map((a) => a.value ?? a.description ?? a.type)
          .join(" ");
        if (allowUnauth401 && /status of 401/i.test(text)) return;
        currentErrors.push(text);
      }
    });

    cdp.on("Log.entryAdded", (evt) => {
      const entry = evt.entry;
      if (entry?.level === "error") {
        if (
          allowUnauth401 &&
          /401/.test(entry.text || "") &&
          /\/api\/auth\/me/.test(entry.url || "")
        ) {
          return;
        }
        currentErrors.push(`[Log] ${entry.text} (${entry.url || ""})`);
      }
    });

    cdp.on("Runtime.exceptionThrown", (evt) => {
      const desc =
        evt.exceptionDetails?.exception?.description ||
        evt.exceptionDetails?.text ||
        "unknown exception";
      currentExceptions.push(desc);
    });

    cdp.on("Network.responseReceived", (evt) => {
      const { status, url } = evt.response;
      if (status >= 500) {
        current500s.push(`${status} ${url}`);
      } else if (status >= 400) {
        if (allowUnauth401 && status === 401 && url.includes("/api/auth/me")) {
          return;
        }
        currentUnexpected4xx.push(`${status} ${url}`);
      }
    });

    async function visitRoute(route, opts = {}) {
      currentErrors = [];
      currentExceptions = [];
      current500s = [];
      currentUnexpected4xx = [];
      allowUnauth401 = Boolean(opts.allowUnauth401);

      const loadDone = new Promise((resolve) => {
        const handler = () => {
          cdp.clearListeners("Page.loadEventFired");
          resolve();
        };
        cdp.on("Page.loadEventFired", handler);
        setTimeout(resolve, 10000);
      });

      await cdp.send("Page.navigate", { url: `${BASE_URL}${route}` });
      await loadDone;
      await sleep(opts.waitMs || 1400);

      if (opts.waitForText) {
        const start = Date.now();
        while (Date.now() - start < 8000) {
          const check = await cdp.send("Runtime.evaluate", {
            expression: `document.body && document.body.innerText.includes(${JSON.stringify(opts.waitForText)})`,
            returnByValue: true,
          });
          if (check.result?.value) break;
          await sleep(250);
        }
        await sleep(opts.settleAfterTextMs || 600);
      }

      const infoEval = await cdp.send("Runtime.evaluate", {
        expression: `(() => {
          const text = (document.body?.innerText || "").trim();
          const cjkCount = (text.match(/[\\u4e00-\\u9fff]/g) || []).length;
          return {
            href: location.href,
            title: document.title,
            textLen: text.length,
            cjkCount,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth
          };
        })()`,
        returnByValue: true,
      });
      const info = infoEval.result?.value || {};

      const ok =
        current500s.length === 0 &&
        currentExceptions.length === 0 &&
        currentErrors.length === 0 &&
        info.cjkCount >= (opts.minCjk || 30) &&
        (!opts.expectPath || info.href.includes(opts.expectPath));

      const detail = `url=${info.href}, cjk=${info.cjkCount}, len=${info.textLen}, err=${currentErrors.length}, exc=${currentExceptions.length}, 500s=${current500s.length}`;
      assert(ok, `UI route ${route}`, detail);
      if (currentErrors.length) console.error("   console.error:", currentErrors);
      if (currentExceptions.length) console.error("   exceptions:", currentExceptions);
      if (current500s.length) console.error("   HTTP 500:", current500s);
      if (currentUnexpected4xx.length) {
        warn(`UI route ${route} had 4xx responses`, currentUnexpected4xx.join(", "));
      }
      if (info.scrollWidth > info.innerWidth + 2) {
        warn(
          `UI route ${route} horizontal overflow`,
          `scrollWidth=${info.scrollWidth} > innerWidth=${info.innerWidth}`
        );
      }

      if (opts.screenshot) {
        const outPath = path.join(SCREENSHOT_DIR, opts.screenshot.file);
        await captureScreenshot(cdp, outPath);
        screenshots.push({ path: outPath, desc: opts.screenshot.desc });
        console.log(`   📸 Captured ${outPath}`);
      }
      return info;
    }

    // Public routes (5)
    await visitRoute("/", {
      allowUnauth401: true,
      waitMs: 1200,
      screenshot: { file: "v2-01-landing.png", desc: "星枢GEO2.0首页与10大模型矩阵" },
    });
    await visitRoute("/audit?url=https%3A%2F%2Fxingtucloud.cn", {
      allowUnauth401: true,
      waitMs: 1800,
      waitForText: "GEO 综合评分",
    });
    await visitRoute("/pricing", { allowUnauth401: true, waitMs: 1000 });
    await visitRoute("/register", { allowUnauth401: true, waitMs: 900 });
    await visitRoute("/login", { allowUnauth401: true, waitMs: 900 });

    // Demo login click
    currentErrors = [];
    currentExceptions = [];
    current500s = [];
    allowUnauth401 = false;

    const clickRes = await cdp.send("Runtime.evaluate", {
      expression: `(() => {
        const btn = Array.from(document.querySelectorAll("button")).find((b) =>
          /体验|演示/.test(b.innerText || "")
        );
        if (!btn) return { found: false };
        btn.click();
        return { found: true, text: btn.innerText.trim() };
      })()`,
      returnByValue: true,
    });
    assert(
      Boolean(clickRes.result?.value?.found),
      "Click demo login button on /login",
      `text=${clickRes.result?.value?.text}`
    );

    let landedOnDashboard = false;
    for (let i = 0; i < 30; i++) {
      await sleep(300);
      const loc = await cdp.send("Runtime.evaluate", {
        expression: "location.pathname",
        returnByValue: true,
      });
      if (loc.result?.value === "/dashboard") {
        landedOnDashboard = true;
        break;
      }
    }
    assert(landedOnDashboard, "Demo login redirects to /dashboard");

    // Workspace routes (11)
    await visitRoute("/dashboard", {
      expectPath: "/dashboard",
      waitMs: 1800,
      waitForText: "星图智能云",
      screenshot: { file: "v2-02-dashboard.png", desc: "2.0总览驾驶舱与智脑入口" },
    });
    await visitRoute("/dashboard/monitor", {
      expectPath: "/dashboard/monitor",
      waitMs: 1600,
      waitForText: "AI 搜索监测",
    });
    await visitRoute("/dashboard/citations", {
      expectPath: "/dashboard/citations",
      waitMs: 1600,
      waitForText: "竞品",
    });
    await visitRoute("/dashboard/arena", {
      expectPath: "/dashboard/arena",
      waitMs: 1600,
      waitForText: "竞技场",
      screenshot: { file: "v2-03-arena.png", desc: "多模型实时PK竞技场与AI评审" },
    });
    await visitRoute("/dashboard/knowledge", {
      expectPath: "/dashboard/knowledge",
      waitMs: 1600,
      waitForText: "事实",
      screenshot: { file: "v2-04-knowledge.png", desc: "企业权威事实知识库" },
    });
    await visitRoute("/dashboard/strategy", {
      expectPath: "/dashboard/strategy",
      waitMs: 1600,
      waitForText: "战略",
      screenshot: { file: "v2-05-strategy.png", desc: "竞品X光拆解与意图漏斗" },
    });
    await visitRoute("/dashboard/content", {
      expectPath: "/dashboard/content",
      waitMs: 1500,
      waitForText: "GEO 内容",
      screenshot: { file: "v2-06-content.png", desc: "GEO内容工厂与6渠道裂变" },
    });
    await visitRoute("/dashboard/technical", {
      expectPath: "/dashboard/technical",
      waitMs: 1500,
      waitForText: "技术 GEO",
      screenshot: { file: "v2-07-technical.png", desc: "技术GEO工作室与AXP日志" },
    });
    await visitRoute("/dashboard/automation", {
      expectPath: "/dashboard/automation",
      waitMs: 1600,
      waitForText: "自动化",
      screenshot: { file: "v2-08-automation.png", desc: "自动化巡检与API审计台" },
    });
    await visitRoute("/dashboard/billing", {
      expectPath: "/dashboard/billing",
      waitMs: 1400,
      waitForText: "套餐",
    });
    await visitRoute("/dashboard/settings", {
      expectPath: "/dashboard/settings",
      waitMs: 1500,
      waitForText: "模型",
      screenshot: { file: "v2-09-settings.png", desc: "10大模型统一网关配置与测速" },
    });
  } finally {
    cdp?.close();
    chrome.kill("SIGTERM");
    await sleep(300);
    try {
      fs.rmSync(chromeUserData, { recursive: true, force: true });
    } catch {}
  }
}

async function main() {
  console.log(`Starting Flagship 2.0 E2E verification against ${BASE_URL}`);
  const demo = await runApiVerification();
  await runV2ApiVerification(demo);
  await runBrowserVerification();

  console.log("\n=== Summary ===");
  console.log(`Failures: ${failures.length}, Warnings: ${warnings.length}`);
  if (screenshots.length) {
    console.log("\nScreenshots:");
    for (const s of screenshots) {
      console.log(`Screenshot: ${s.path} | ${s.desc}`);
    }
  }
  if (warnings.length) {
    console.log("\nWarnings:");
    for (const w of warnings) console.log(`- ${w}`);
  }
  if (failures.length) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`- ${f}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal verification error:", err);
  process.exit(1);
});
