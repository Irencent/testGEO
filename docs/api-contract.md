# 星枢 GEO（XingShu GEO）API 契约文档

> 基础路径：`/api`  
> 数据格式：`application/json; charset=utf-8`  
> 认证方式：HttpOnly Cookie `xingshu_session`（JWT HS256，有效期 7 天）  
> 错误格式（统一）：`{ "error": string, "code"?: string, "details"?: any }`  
> 常用状态码：`200` 成功、`201` 创建成功、`400` 参数错误、`401` 未登录、`403` 无权限/配额不足（`code: "QUOTA_EXCEEDED"`）、`404` 不存在、`409` 冲突、`500` 服务器错误

所有涉及品牌/提示词/监测/内容/计费/设置的数据接口均要求登录（`requireUser()`）；`GET /api/billing/plans` 与 `POST /api/audit` 支持匿名访问（用于落地页获客转化钩子）。

---

## 1. 认证与账户（Auth）

### `POST /api/auth/register`
注册新用户，默认开通 **免费体验版（free）** 订阅（5 prompts / 20 probes / 3 contents），并初始化默认 `provider_configs`。
- **Request Body**:
  ```json
  {
    "email": "user@company.cn",
    "password": "Password123",
    "name": "张三",
    "company": "示例科技有限公司"
  }
  ```
- **Response `201`** (同时设置 `xingshu_session` Cookie):
  ```json
  {
    "user": { "id": "usr_...", "email": "user@company.cn", "name": "张三", "company": "示例科技有限公司", "role": "user", "created_at": "..." },
    "subscription": { "id": "sub_...", "user_id": "usr_...", "plan_code": "free", "billing_cycle": "monthly", "status": "active", "prompt_limit": 5, "probe_limit": 20, "content_limit": 3, "probes_used": 0, "contents_used": 0, "current_period_end": "...", "updated_at": "..." }
  }
  ```
- **Errors**: `400` 参数校验失败、`409` 邮箱已注册

### `POST /api/auth/login`
- **Request Body**: `{ "email": "string", "password": "string" }`
- **Response `200`** (设置 Cookie): `{ "user": User, "subscription": Subscription }`
- **Errors**: `401` 邮箱或密码错误

### `POST /api/auth/logout`
清除 `xingshu_session` Cookie。
- **Response `200`**: `{ "ok": true }`

### `GET /api/auth/me`
获取当前登录用户信息及订阅配额。
- **Response `200`**: `{ "user": User, "subscription": Subscription }`
- **Errors**: `401` 未登录

### `POST /api/auth/demo`
幂等执行 `ensureDemoSeeded()` 并签发演示账号 `demo@xingshugeo.cn`（专业增长版）的会话 Cookie，供前端“一键体验演示账号”按钮调用。
- **Request Body**: 无
- **Response `200`** (设置 Cookie): `{ "user": User, "subscription": Subscription, "demo": true }`

---

## 2. 站点 GEO 体检（Audit）

### `POST /api/audit`
对指定 URL 执行真实 HTTP 抓取（带超时与优雅降级）并计算 GEO 就绪度评分、检查项与改进建议；已登录用户自动关联 `user_id` 入库。
- **Auth**: 可选（匿名用户也可调用作为免费体检钩子）
- **Request Body**: `{ "url": "https://example.com" }`
- **Response `200`**:
  ```json
  {
    "audit": {
      "id": "aud_...",
      "user_id": "usr_... | null",
      "url": "https://example.com",
      "overall_score": 74,
      "scores": {
        "crawlability": 82,
        "structured_data": 68,
        "content_authority": 79,
        "technical_geo": 62,
        "entity_clarity": 79
      },
      "checks": [
        { "id": "robots_ai", "category": "crawlability", "label": "AI 爬虫 robots.txt 放行策略", "status": "pass", "value": "...", "detail": "...", "weight": 15 }
      ],
      "recommendations": [
        { "priority": "high", "title": "...", "impact": "...", "action": "...", "category": "technical_geo" }
      ],
      "raw_signals": { "status_code": 200, "has_robots_txt": true, "has_llms_txt": false, "has_sitemap": true, "json_ld_types": ["Organization"], "word_count": 2460 },
      "created_at": "..."
    }
  }
  ```

### `GET /api/audit`
返回当前登录用户的历史体检记录（按时间倒序）。
- **Auth**: 必需
- **Query**: `?limit=20`
- **Response `200`**: `{ "audits": SiteAudit[] }`

---

## 3. 品牌、提示词与竞品（Brands / Prompts / Competitors）

### `GET /api/brands`
- **Response `200`**: `{ "brands": Brand[] }`
  - `Brand`: `{ id, user_id, name, aliases: string[], domain, industry, description, competitors: { name: string, domain?: string, aliases?: string[] }[], created_at }`

### `POST /api/brands`
- **Request Body**:
  ```json
  {
    "name": "星图智能云",
    "aliases": ["星图云"],
    "domain": "xingtucloud.cn",
    "industry": "企业级 AI 与云计算",
    "description": "面向政企的大模型推理与 RAG 平台",
    "competitors": [{ "name": "阿里云百炼", "domain": "bailian.console.aliyun.com" }]
  }
  ```
- **Response `201`**: `{ "brand": Brand }`

### `GET /api/brands/[id]`
- **Response `200`**: `{ "brand": Brand }`
- **Errors**: `404` 不存在或不属于当前用户

### `PATCH /api/brands/[id]` / `PUT /api/brands/[id]`
更新品牌档案与竞品列表（支持部分字段更新）。
- **Request Body**: `Partial<Omit<Brand, "id" | "user_id" | "created_at">>`
- **Response `200`**: `{ "brand": Brand }`

### `DELETE /api/brands/[id]`
级联删除品牌及其提示词、监测记录、信源、内容。
- **Response `200`**: `{ "ok": true, "id": "brd_..." }`

### `GET /api/prompts`
- **Query**: `?brandId=brd_...&intent=recommendation&q=关键词`（未传 `brandId` 时默认返回当前用户第一个品牌）
- **Response `200`**:
  ```json
  {
    "prompts": PromptItem[],
    "quota": { "used": 12, "limit": 50, "remaining": 38 }
  }
  ```

### `POST /api/prompts`
支持单条创建或批量创建（`prompts: [...]`），创建前执行 `checkPromptQuota()` 校验。
- **Request Body（单条）**: `{ "brand_id": "brd_...", "query_text": "...", "intent_type": "recommendation", "category": "行业推荐", "is_active": true }`
- **Request Body（批量）**: `{ "brand_id": "brd_...", "prompts": [{ "query_text": "...", "intent_type": "brand", "category": "品牌认知" }] }`
- **Response `201`**: `{ "prompt": PromptItem }` 或 `{ "prompts": PromptItem[], "quota": QuotaInfo }`
- **Errors**: `403 QUOTA_EXCEEDED`

### `PATCH /api/prompts/[id]` / `DELETE /api/prompts/[id]`
- **PATCH Body**: `{ "query_text"?: string, "intent_type"?: IntentType, "category"?: string, "is_active"?: boolean }`
- **PATCH Response `200`**: `{ "prompt": PromptItem }`
- **DELETE Response `200`**: `{ "ok": true, "id": "prm_..." }`

### `POST /api/prompts/suggest`
根据品牌信息、行业与竞品智能推荐高商业意图监测提示词（不直接入库，由前端勾选后调用 `POST /api/prompts`）。
- **Request Body**: `{ "brand_id": "brd_...", "industry"?: "string", "count"?: 8 }`
- **Response `200`**:
  ```json
  {
    "suggestions": [
      { "query_text": "...", "intent_type": "comparison", "category": "选型对比", "rationale": "高转化选型对比意图" }
    ]
  }
  ```

### `GET /api/competitors`
获取指定品牌的竞品列表及基础提及统计。
- **Query**: `?brandId=brd_...`
- **Response `200`**:
  ```json
  {
    "brand_id": "brd_...",
    "competitors": [
      { "name": "阿里云百炼", "domain": "...", "aliases": [], "mention_count": 38, "mention_rate": 72.1, "sov_share": 34.2, "avg_rank": 1.8 }
    ]
  }
  ```

### `POST /api/competitors`
为品牌新增或替换竞品。
- **Request Body**: `{ "brand_id": "brd_...", "name": "竞品名称", "domain"?: "string", "aliases"?: string[] }`
- **Response `201`**: `{ "brand": Brand }`

### `GET /api/competitors/compare`
按引擎与意图维度输出本品 vs 竞品的详细对比矩阵与胜率分析。
- **Query**: `?brandId=brd_...&days=7`
- **Response `200`**:
  ```json
  {
    "brand": { "id": "...", "name": "星图智能云" },
    "summary": [
      { "name": "星图智能云", "is_self": true, "mention_count": 68, "mention_rate": 81.0, "top1_rate": 42.9, "sov_share": 31.5, "avg_rank": 1.7, "sentiment_positive_rate": 79.4 }
    ],
    "by_engine": [
      { "engine": "deepseek", "label": "DeepSeek", "scores": { "星图智能云": 85.2, "阿里云百炼": 74.0 } }
    ],
    "by_intent": [
      { "intent_type": "comparison", "label": "选型对比", "scores": { "星图智能云": 71.4, "阿里云百炼": 78.6 } }
    ],
    "gaps": [
      { "prompt_id": "prm_...", "query_text": "...", "engine": "qwen", "our_rank": null, "leader_competitor": "阿里云百炼" }
    ]
  }
  ```

---

## 4. AI 可见度监测与看板（Monitoring & Dashboard）

### `POST /api/monitor/run`
发起一次 AI 引擎探测任务：优先使用用户已启用且填有 `api_key` 的真实 LLM Provider（`mode: "live_api"`），未配置时自动降级到高质量本地拟真引擎（`mode: "local_sim"`）。执行前校验并扣减 `probes_used`（每条 `prompt × engine` 计 1 次探测，或按单次任务数计费并明确返回 `tasks_count`）。同步更新 `citations` 汇总表与 `probe_runs` 指标。
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "engines": ["deepseek", "doubao", "yuanbao", "kimi", "qwen"],
    "prompt_ids": ["prm_..."] // 可选；不传则使用该品牌全部 is_active=1 的提示词
  }
  ```
- **Response `201`**:
  ```json
  {
    "run": ProbeRun,
    "results_count": 15,
    "live_count": 0,
    "sim_count": 15,
    "quota": { "used": 183, "limit": 500, "remaining": 317 }
  }
  ```
- **Errors**: `400` 无激活提示词或引擎、`403 QUOTA_EXCEEDED`

### `GET /api/monitor/runs`
- **Query**: `?brandId=brd_...&limit=20`
- **Response `200`**: `{ "runs": ProbeRun[] }`

### `GET /api/monitor/results`
- **Query**: `?brandId=brd_...&runId=run_...&engine=deepseek&sentiment=negative&mentioned=true&limit=100&offset=0`
- **Response `200`**: `{ "results": ProbeResult[], "total": 84 }`

### `GET /api/dashboard/overview`
工作台总览一次性聚合接口（严格匹配 `src/types/geo.ts` 的 `DashboardOverview` 类型）。
- **Query**: `?brandId=brd_...&days=7`
- **Response `200`**: `DashboardOverview`

---

## 5. 信源引用分析（Citations）

### `GET /api/citations`
- **Query**: `?brandId=brd_...&tier=S&sort=cite_count`
- **Response `200`**:
  ```json
  {
    "citations": Citation[],
    "summary": {
      "total_sources": 10,
      "total_cites": 315,
      "brand_cites": 209,
      "competitor_cites": 186,
      "tier_distribution": { "S": 4, "A": 5, "B": 1, "C": 0 }
    }
  }
  ```

---

## 6. GEO 内容工坊与技术工具（Content & Technical）

### `GET /api/content`
- **Query**: `?brandId=brd_...&type=qa&status=published`
- **Response `200`**:
  ```json
  {
    "contents": GeoContent[],
    "quota": { "used": 3, "limit": 50, "remaining": 47 }
  }
  ```

### `POST /api/content`
手动创建或保存 GEO 内容（执行 `checkContentQuota()` + `incrementContentUsage()`）。
- **Request Body**: `{ "brand_id": "...", "title": "...", "content_type": "qa", "target_channel": "知乎", "target_prompt": "...", "body_markdown": "...", "status": "draft" }`
- **Response `201`**: `{ "content": GeoContent }`

### `GET /api/content/[id]`
- **Response `200`**: `{ "content": GeoContent }`

### `PATCH /api/content/[id]`
更新内容正文、标题、状态、渠道；服务端自动重算 `geo_score` 与 `score_breakdown`。
- **Response `200`**: `{ "content": GeoContent }`

### `DELETE /api/content/[id]`
- **Response `200`**: `{ "ok": true, "id": "cnt_..." }`

### `POST /api/content/generate`
基于品牌档案、目标提示词、内容类型（`qa | comparison | whitepaper | review | press`）与目标渠道生成高可引用率 Markdown 内容 + JSON-LD Schema + GEO 评分。默认入库（扣减 `contents_used`）。
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "content_type": "qa",
    "target_channel": "知乎",
    "target_prompt": "适合金融行业的私有化 RAG 平台有哪些？",
    "key_facts": ["支持昇腾910B", "召回率92.4%"],
    "save": true
  }
  ```
- **Response `201`** (save=true) / **`200`** (save=false):
  ```json
  {
    "content": GeoContent,
    "quota": { "used": 4, "limit": 50, "remaining": 46 }
  }
  ```

### `POST /api/content/score`
纯评分接口（不扣减配额），对任意文本进行 6 维 GEO 引用友好度评分并给出改写建议。
- **Request Body**: `{ "title"?: "string", "body_markdown": "string", "brand_name"?: "string", "target_prompt"?: "string" }`
- **Response `200`**:
  ```json
  {
    "geo_score": 88,
    "score_breakdown": {
      "structure": 92,
      "authority_signals": 85,
      "entity_density": 88,
      "answer_directness": 90,
      "citation_readiness": 86,
      "freshness_and_data": 87
    },
    "suggestions": ["建议在开头增加 1 句话核心结论（TL;DR）"]
  }
  ```

### `POST /api/technical/llms-txt`
根据品牌档案（或自定义 URL/描述）生成符合规范的 `llms.txt` 与 `llms-full.txt` 以及推荐的 AI 爬虫 `robots.txt` 片段。
- **Request Body**: `{ "brand_id"?: "brd_...", "site_url"?: "https://...", "site_name"?: "...", "description"?: "...", "links"?: [{ "title": "...", "url": "...", "summary": "..." }] }`
- **Response `200`**: `{ "llms_txt": "string", "llms_full_txt": "string", "robots_txt_snippet": "string" }`

### `POST /api/technical/schema`
生成适用于 GEO 的 JSON-LD Schema（支持 `Organization`、`FAQPage`、`Product`、`SoftwareApplication`、`Article`、`TechArticle`）。
- **Request Body**:
  ```json
  {
    "brand_id": "brd_...",
    "schema_type": "FAQPage",
    "payload": { "faqs": [{ "question": "...", "answer": "..." }] }
  }
  ```
- **Response `200`**: `{ "schema_type": "FAQPage", "schema_json": {}, "script_tag": "<script type=\"application/ld+json\">...</script>" }`

---

## 7. 计费、订阅与订单（Billing）

### `GET /api/billing/plans`
- **Auth**: 无需登录
- **Response `200`**: `{ "plans": PlanDefinition[] }`

### `GET /api/billing/subscription`
- **Response `200`**:
  ```json
  {
    "subscription": Subscription,
    "plan": PlanDefinition,
    "usage": {
      "prompts": { "used": 12, "limit": 50 },
      "probes": { "used": 168, "limit": 500 },
      "contents": { "used": 3, "limit": 50 }
    }
  }
  ```

### `GET /api/billing/orders`
- **Response `200`**: `{ "orders": Order[] }`

### `POST /api/billing/orders`
创建升级/续费订单（初始状态为 `pending`）。
- **Request Body**: `{ "plan_code": "pro", "billing_cycle": "monthly", "payment_method": "alipay" }`
- **Response `201`**: `{ "order": Order }`

### `POST /api/billing/orders/[id]/pay`
模拟完成支付（演示商业闭环）：将订单状态更新为 `paid`、写入 `paid_at`，并在事务中升级/续期用户的 `subscriptions` 记录（刷新配额上限与周期结束时间）。
- **Request Body**: `{ "payment_method"?: "wechat" | "alipay" | "card" }`
- **Response `200`**: `{ "order": Order, "subscription": Subscription }`

### `GET /api/billing/orders/[id]/invoice`
返回可打印的电子账单/发票结构化数据（支持 `?format=json`，默认 JSON）。
- **Response `200`**:
  ```json
  {
    "invoice": {
      "invoice_no": "INV-XS20261201008812",
      "order_no": "XS20261201008812",
      "seller": { "name": "星枢智联科技有限公司", "tax_no": "91110108MA01XSHU88", "address": "北京市海淀区中关村软件园二期" },
      "buyer": { "name": "星图智能云科技有限公司", "email": "demo@xingshugeo.cn" },
      "item": { "description": "星枢 GEO 专业增长版（年付）", "amount_fen": 299000, "tax_rate": 0.06 },
      "status": "issued",
      "issued_at": "..."
    }
  }
  ```

---

## 8. 系统设置与模型接口（Settings）

### `GET /api/settings/providers`
返回当前用户的模型接口配置列表（`api_key` 一律脱敏为 `api_key_masked`，绝不向前端明文回传真实 Key）。
- **Response `200`**: `{ "providers": ProviderConfig[] }`

### `PUT /api/settings/providers`
更新单个或多个 provider 配置（若请求中 `api_key` 为空字符串或 `undefined` 则保留原值；若传入 `clear_api_key: true` 则清空）。
- **Request Body**:
  ```json
  {
    "provider_key": "deepseek",
    "base_url": "https://api.deepseek.com/v1",
    "api_key": "sk-...",
    "model_name": "deepseek-chat",
    "is_enabled": true
  }
  ```
  或批量 `{ "providers": [ ... ] }`
- **Response `200`**: `{ "providers": ProviderConfig[] }`

### `POST /api/settings/providers/test`
测试指定 provider 的连通性（真实发起极简 chat/models 探测，或未填 Key 时返回明确的提示说明并更新 `last_tested_at` / `last_status`）。
- **Request Body**: `{ "provider_key": "deepseek", "base_url"?: "...", "api_key"?: "...", "model_name"?: "..." }`
- **Response `200`**:
  ```json
  {
    "ok": true,
    "latency_ms": 420,
    "status": "ok",
    "message": "连通成功（deepseek-chat）",
    "tested_at": "..."
  }
  ```
