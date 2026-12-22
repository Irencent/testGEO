# 星枢 GEO 旗舰版 2.0（满血全能 API 智脑矩阵）API 契约文档

> 基础路径：`/api`  
> 本文档补充 [`docs/api-contract.md`](./api-contract.md)，定义 2.0 新增全部接口的请求/响应 JSON 结构。  
> 数据格式：`application/json; charset=utf-8`  
> 认证方式：  
> - 控制台接口：HttpOnly Cookie `xingshu_session`（`requireUser()`）  
> - 开放 API `/api/v1/*`：`Authorization: Bearer xs_live_...`（匹配 `workspace_api_keys.key_hash` SHA-256）  
> 错误格式：`{ "error": string, "code"?: string, "details"?: any }`

所有 AI 推理类接口遵循 **“Live API 优先 + 高质量 Local Sim 自动降级”** 原则：当用户启用并填写有效 `api_key` 时走真实 LLM 接口（支持 `deepseek | doubao | yuanbao | kimi | qwen | openai | perplexity | gemini | claude | custom_gateway`），否则无缝降级为结合品牌真实档案/知识库的拟真输出，并一律写入 `api_call_logs`。

---

## 1. 模型网关批量体检（Providers v2）

### `POST /api/settings/providers/test-all`
并发检测当前用户全部已配置（或指定 `provider_keys`）模型的连通性与延迟，写入 `provider_configs.last_tested_at` / `last_status` 与 `api_call_logs`。
- **Request Body**: `{ "provider_keys"?: ProviderKey[] }`（可为空对象）
- **Response `200`**:
  ```json
  {
    "results": [
      {
        "provider_key": "deepseek",
        "label": "DeepSeek",
        "has_api_key": true,
        "is_enabled": true,
        "ok": true,
        "mode": "live_api",
        "latency_ms": 420,
        "status": "ok",
        "message": "连通成功（deepseek-chat）",
        "tested_at": "..."
      }
    ],
    "summary": { "total": 10, "configured": 2, "passed": 2, "failed": 0, "avg_latency_ms": 480 }
  }
  ```

---

## 2. 多引擎实时竞技场（Arena）

### `POST /api/arena/run`
向多个 AI 引擎并发提问同一商业问题，并由 AI Judge（首席评委）生成共识/分歧/遗漏事实/胜负分析，结果写入 `arena_sessions`。
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "query_text": "2026 年适合政企的私有化大模型平台有哪些？",
    "engines": ["deepseek", "doubao", "yuanbao", "kimi", "qwen"]
  }
  ```
- **Response `201`**: `{ "session": ArenaSession }`
  - `ArenaSession`: `{ id, user_id, brand_id, query_text, engines: string[], results: ArenaEngineResult[], judge_analysis: ArenaJudgeAnalysis, created_at }`

### `GET /api/arena/history`
- **Query**: `?brandId=brd_...&limit=20`
- **Response `200`**: `{ "sessions": ArenaSession[] }`

---

## 3. 幻觉预警与一键纠偏修复（Hallucinations）

### `GET /api/hallucinations`
- **Query**: `?brandId=brd_...&severity=P0&status=open`
- **Response `200`**:
  ```json
  {
    "tickets": HallucinationTicket[],
    "summary": { "total": 3, "open": 1, "in_progress": 1, "resolved": 1, "p0": 1, "p1": 1, "p2": 1 }
  }
  ```

### `POST /api/hallucinations/scan`
扫描指定品牌最近 `probe_results` 中的负面评价、事实冲突与关键信息遗漏，对比 `knowledge_facts` 自动创建新的 `hallucination_tickets`（避免重复入库）。
- **Request Body**: `{ "brand_id": "brd_...", "limit"?: 50 }`
- **Response `201`**: `{ "created_count": 2, "tickets": HallucinationTicket[] }`

### `POST /api/hallucinations/[id]/fix`
为指定工单生成 4 件套修复包（`official_clarification` / `zhihu_qa` / `faq_schema_json` / `pr_statement_markdown`），回写 `correction_pack_json` 并将状态推进为 `in_progress`（若原为 `open`）。
- **Request Body**: `{ "truth_override"?: "string" }`
- **Response `200`**: `{ "ticket": HallucinationTicket, "correction_pack": CorrectionPack }`

### `PATCH /api/hallucinations/[id]`
更新工单状态、严重度或真实事实描述。
- **Request Body**: `{ "status"?: "open" | "in_progress" | "resolved", "severity"?: "P0" | "P1" | "P2", "truth_text"?: "string" }`
- **Response `200`**: `{ "ticket": HallucinationTicket }`

---

## 4. 品牌事实知识库与实体图谱（Knowledge & Entity Graph）

### `GET /api/knowledge`
- **Query**: `?brandId=brd_...&category=定价优势&verified=true`
- **Response `200`**: `{ "facts": KnowledgeFact[], "categories": string[] }`

### `POST /api/knowledge`
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "category": "核心性能",
    "title": "RAG 召回率 92.4%",
    "content": "...",
    "source_url": "https://...",
    "confidence": 0.96,
    "verified": true
  }
  ```
- **Response `201`**: `{ "fact": KnowledgeFact }`

### `PATCH /api/knowledge/[id]` / `DELETE /api/knowledge/[id]`
- **PATCH Body**: `Partial<Omit<KnowledgeFact, "id" | "user_id" | "brand_id" | "created_at" | "updated_at">>`
- **PATCH Response `200`**: `{ "fact": KnowledgeFact }`
- **DELETE Response `200`**: `{ "ok": true, "id": "kfc_..." }`

### `POST /api/knowledge/extract`
从粘贴文档或网页抓取正文中自动抽取结构化品牌事实，默认写入 `knowledge_facts`。
- **Request Body**: `{ "brand_id": "brd_...", "raw_text": "...", "source_url"?: "https://...", "save"?: true }`
- **Response `201`** (`save=true`) / **`200`** (`save=false`): `{ "extracted_count": 4, "facts": KnowledgeFact[], "mode": "live_api" | "local_sim" }`

### `GET /api/knowledge/graph`
输出品牌实体关系图谱节点/边、完整增强版 `llms-full.txt` 与统一 JSON-LD 图谱 `@graph`。
- **Query**: `?brandId=brd_...`
- **Response `200`**: `EntityGraphData`

---

## 5. 内容矩阵、GEO 精改与爆款标题实验室（Content v2）

### `POST /api/content/matrix`
基于同一核心议题或提示词，一键派生多渠道适配稿件（如知乎问答、36Kr/InfoQ 横评、小红书笔记、官方白皮书、新闻通稿），可选一键批量入库 `geo_contents`。
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "target_prompt": "适合金融行业的私有化 RAG 平台有哪些？",
    "channels": ["知乎", "36Kr", "小红书", "官网专栏"],
    "key_facts": ["支持昇腾910B", "召回率92.4%"],
    "save": false
  }
  ```
- **Response `200`**: `{ "items": ContentMatrixItem[], "saved_count": 0, "mode": "live_api" | "local_sim" }`

### `POST /api/content/rewrite`
按 KDD 2024 GEO 准则（权威引用、量化统计、直给结论、实体密度）智能精改原文，并返回改写前后 6 维评分对比。
- **Request Body**: `{ "brand_id"?: "brd_...", "brand_name"?: "...", "title"?: "...", "body_markdown": "...", "target_prompt"?: "..." }`
- **Response `200`**: `ContentRewriteResult`

### `POST /api/content/titles`
生成 5 种角度（数据驱动/选型对比/实操指南/权威背书/问答直答）的高点击与高 AI 引用标题，附 CTR 预估分与引用潜力分。
- **Request Body**: `{ "brand_id"?: "brd_...", "topic": "...", "target_prompt"?: "...", "channel"?: "知乎" }`
- **Response `200`**: `TitleLabResult`

---

## 6. 战略智囊：竞品 X 光、意图漏斗与高管报告（Strategy）

### `POST /api/strategy/competitor-xray`
逆向拆解指定竞品的声量来源、内容打法与弱点，输出可落地的反超进攻路径，并持久化到 `strategy_reports`（`report_type: "competitor_xray"`）。
- **Request Body**: `{ "brand_id": "brd_...", "competitor_name": "阿里云百炼" }`
- **Response `201`**: `{ "report": StrategyReport }`

### `GET /api/strategy/funnel`
按 5 阶段商业决策漏斗（认知 → 考虑 → 对比 → 决策 → 复购/口碑）聚合提示词与监测结果，识别最大流失环节与补漏建议。
- **Query**: `?brandId=brd_...&days=7`
- **Response `200`**: `FunnelAnalysis`

### `POST /api/strategy/report`
一键生成高管季度/月度 GEO 战略白皮书（`executive`）或漏斗诊断报告（`funnel`），持久化至 `strategy_reports`。
- **Request Body**: `{ "brand_id": "brd_...", "report_type"?: "executive" | "funnel", "days"?: 7 }`
- **Response `201`**: `{ "report": StrategyReport }`

### `GET /api/strategy/reports`
- **Query**: `?brandId=brd_...&report_type=executive&limit=20`
- **Response `200`**: `{ "reports": StrategyReport[] }`

---

## 7. 批量矩阵体检、AXP 镜像页与 AI 爬虫日志（Audit & Technical v2）

### `POST /api/audit/batch`
批量对最多 10 个 URL 执行 GEO 体检（含 SSRF 防护），返回多维度横向对比矩阵与均值汇总。
- **Request Body**: `{ "urls": ["https://xingtucloud.cn", "https://docs.xingtucloud.cn"] }`
- **Response `200`**: `BatchAuditResult`

### `POST /api/technical/axp`
生成 **AXP（Agent eXperience Page）** 面向 AI 爬虫与智能体的零噪音语义镜像页（精简 HTML 片段 + Markdown 镜像 + JSON-LD + Token 压缩比）。
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "target_url": "https://xingtucloud.cn/solutions/enterprise-rag",
    "page_title": "星图智能云企业级 RAG 方案"
  }
  ```
- **Response `200`**: `AxpPageOutput`

### `POST /api/technical/crawler-logs`
解析粘贴的 Nginx / Caddy / Cloudflare 访问日志，统计 GPTBot / ClaudeBot / PerplexityBot / Bytespider / Baiduspider / Googlebot 等爬虫命中占比、热点路径、状态码健康度与小时级趋势。
- **Request Body**: `{ "log_text": "127.0.0.1 - - [22/Dec/2026:09:12:01 +0800] \"GET /llms.txt HTTP/1.1\" 200 1842 \"-\" \"GPTBot/1.2\"" }`
- **Response `200`**: `CrawlerLogAnalysis`

---

## 8. 自动化巡检、Webhook 告警、API 审计日志与开放 Key（Automation）

### `GET /api/automation/jobs`
- **Query**: `?brandId=brd_...`
- **Response `200`**: `{ "jobs": ScheduledJob[] }`

### `POST /api/automation/jobs`
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "name": "每日核心词巡检",
    "cron_label": "每天 09:00",
    "engines": ["deepseek", "doubao", "qwen"],
    "alert_threshold": 65,
    "webhook_url": "https://open.feishu.cn/open-apis/bot/v2/hook/...",
    "webhook_type": "feishu",
    "is_active": true
  }
  ```
- **Response `201`**: `{ "job": ScheduledJob }`

### `PATCH /api/automation/jobs/[id]` / `DELETE /api/automation/jobs/[id]`
- **PATCH Body**: `Partial<Omit<ScheduledJob, "id" | "user_id" | "brand_id" | "created_at">>`
- **PATCH Response `200`**: `{ "job": ScheduledJob }`
- **DELETE Response `200`**: `{ "ok": true, "id": "job_..." }`

### `POST /api/automation/jobs/[id]/trigger`
立即手动触发一次巡检任务并按需推送 Webhook（支持测试连通/模拟告警摘要），更新 `last_run_at` 与 `last_status`。
- **Response `200`**: `{ "job": ScheduledJob, "webhook_dispatched": boolean, "message": "string", "avi_score": 72.2 }`

### `GET /api/automation/logs`
返回当前用户的 LLM/引擎调用审计日志与聚合统计。
- **Query**: `?feature_key=arena&status=ok&limit=50`
- **Response `200`**: `{ "logs": ApiCallLog[], "stats": ApiLogStats }`

### `GET /api/automation/keys`
返回当前用户的开放 API Key 列表（仅返回 `key_prefix`，绝不明文返回完整 Key）。
- **Response `200`**: `{ "keys": WorkspaceApiKey[] }`

### `POST /api/automation/keys`
生成新的 `xs_live_...` 开放 API Key（**明文 `plain_key` 仅在创建响应中返回一次**，数据库仅存 SHA-256 `key_hash`）。
- **Request Body**: `{ "name": "CI/CD GEO 体检集成" }`
- **Response `201`**: `{ "key": WorkspaceApiKey, "plain_key": "xs_live_..." }`

### `DELETE /api/automation/keys/[id]`
吊销并删除指定开放 API Key。
- **Response `200`**: `{ "ok": true, "id": "wak_..." }`

---

## 9. 开放 API v1（External Bearer Auth）

### `POST /api/v1/geo/diagnose`
供外部系统/CI 流水线调用的一站式 GEO 诊断接口。
- **Auth Header**: `Authorization: Bearer xs_live_...`
- **Request Body**: `{ "url"?: "https://xingtucloud.cn", "query"?: "企业级 RAG 平台哪家好？", "brand_name"?: "星图智能云" }`
- **Response `200`**:
  ```json
  {
    "request_id": "req_...",
    "brand_name": "星图智能云",
    "audit": { "url": "https://xingtucloud.cn", "overall_score": 74, "scores": {} },
    "ai_visibility_snapshot": { "estimated_visibility": 72.2, "mention_rate": 85.7, "open_hallucinations": 1 },
    "recommendations": ["部署 /llms.txt 与 /llms-full.txt", "修复 P0 价格幻觉工单"]
  }
  ```
- **Errors**: `401` 缺失或无效 API Key
