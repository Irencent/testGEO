import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSessionToken,
  getUserSubscription,
  hashPassword,
  jsonError,
} from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import { initDefaultProviders } from "@/lib/seed";
import type { User } from "@/types/geo";

const registerSchema = z.object({
  email: z.string().trim().email("请输入有效的电子邮箱地址"),
  password: z.string().min(6, "密码长度至少需要 6 位").max(128, "密码过长"),
  name: z.string().trim().min(1, "请输入您的姓名").max(60, "姓名过长"),
  company: z.string().trim().max(120, "公司名称过长").optional().default(""),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "请求参数校验失败",
          code: "VALIDATION_ERROR",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const { password, name, company } = parsed.data;
    const db = getDb();

    const existing = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
      .get(email) as { id: string } | undefined;
    if (existing) {
      return NextResponse.json(
        { error: "该邮箱已注册，请直接登录或更换邮箱", code: "EMAIL_EXISTS" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const userId = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const subId = `sub_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const now = new Date().toISOString();
    const periodEnd = new Date();
    periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
    const freePlan = PLANS.free;

    withTransaction((tx) => {
      tx.prepare(
        `INSERT INTO users (id, email, password_hash, name, company, role, created_at)
         VALUES (?, ?, ?, ?, ?, 'user', ?)`
      ).run(userId, email, passwordHash, name, company, now);

      tx.prepare(
        `INSERT INTO subscriptions
          (id, user_id, plan_code, billing_cycle, status, prompt_limit, probe_limit, content_limit, probes_used, contents_used, current_period_end, updated_at)
         VALUES (?, ?, 'free', 'monthly', 'active', ?, ?, ?, 0, 0, ?, ?)`
      ).run(
        subId,
        userId,
        freePlan.prompt_limit,
        freePlan.probe_limit,
        freePlan.content_limit,
        periodEnd.toISOString(),
        now
      );
    });

    initDefaultProviders(userId);

    const user: User = {
      id: userId,
      email,
      name,
      company,
      role: "user",
      created_at: now,
    };
    const subscription = getUserSubscription(userId);
    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    const response = NextResponse.json(
      { user, subscription, brand_count: 0 },
      { status: 201 }
    );
    return attachSessionCookie(response, token, req);
  } catch (err) {
    return jsonError(err);
  }
}
