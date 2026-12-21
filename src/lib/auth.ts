import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { Subscription, User, UserRole } from "@/types/geo";

export const SESSION_COOKIE_NAME = "xingshu_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "xingshu-geo-local-dev-secret-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

export class AuthError extends Error {
  status: number;
  code: string;

  constructor(message = "请先登录后再操作", status = 401, code = "UNAUTHORIZED") {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

export class QuotaExceededError extends Error {
  status: number;
  code: string;
  details: { resource: string; used: number; limit: number; required: number };

  constructor(
    resource: string,
    used: number,
    limit: number,
    required = 1,
    message?: string
  ) {
    super(
      message ||
        `当前套餐${resource}配额不足（已用 ${used}/${limit}，本次需要 ${required}），请升级套餐后继续使用。`
    );
    this.name = "QuotaExceededError";
    this.status = 403;
    this.code = "QUOTA_EXCEEDED";
    this.details = { resource, used, limit, required };
  }
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export interface AuthContext {
  user: User;
  subscription: Subscription;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function createSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId === "string" &&
      typeof payload.email === "string"
    ) {
      return {
        userId: payload.userId,
        email: payload.email,
        role: (payload.role === "admin" ? "admin" : "user") as UserRole,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function attachSessionCookie(
  response: NextResponse,
  token: string,
  req?: Request
): NextResponse {
  const isHttps =
    process.env.COOKIE_SECURE === "true" ||
    (req ? req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https://") : false);

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isHttps,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  const parts = header.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getUserSubscription(userId: string): Subscription | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, user_id, plan_code, billing_cycle, status,
              prompt_limit, probe_limit, content_limit,
              probes_used, contents_used, current_period_end, updated_at
       FROM subscriptions WHERE user_id = ?`
    )
    .get(userId) as Subscription | undefined;
  return row ?? null;
}

export async function getCurrentUser(req?: Request): Promise<AuthContext | null> {
  let token: string | null = null;

  if (req) {
    token = parseCookieHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  }

  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, email, name, company, role, created_at
       FROM users WHERE id = ?`
    )
    .get(payload.userId) as User | undefined;

  if (!user) return null;

  const subscription = getUserSubscription(user.id);
  if (!subscription) return null;

  return { user, subscription };
}

export async function requireUser(req?: Request): Promise<AuthContext> {
  const ctx = await getCurrentUser(req);
  if (!ctx) {
    throw new AuthError("未登录或会话已过期，请重新登录", 401, "UNAUTHORIZED");
  }
  return ctx;
}

export interface QuotaCheckResult {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}

export function checkPromptQuota(
  userId: string,
  additionalCount = 1
): QuotaCheckResult {
  const db = getDb();
  const sub = getUserSubscription(userId);
  if (!sub) {
    return { allowed: false, used: 0, limit: 0, remaining: 0 };
  }
  const row = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM prompts p
       JOIN brands b ON b.id = p.brand_id
       WHERE b.user_id = ?`
    )
    .get(userId) as { cnt: number };
  const used = row?.cnt ?? 0;
  const limit = sub.prompt_limit;
  const remaining = Math.max(0, limit - used);
  return {
    allowed: used + additionalCount <= limit,
    used,
    limit,
    remaining,
  };
}

export function checkProbeQuota(
  userId: string,
  additionalCount = 1
): QuotaCheckResult {
  const sub = getUserSubscription(userId);
  if (!sub) {
    return { allowed: false, used: 0, limit: 0, remaining: 0 };
  }
  const used = sub.probes_used;
  const limit = sub.probe_limit;
  const remaining = Math.max(0, limit - used);
  return {
    allowed: used + additionalCount <= limit,
    used,
    limit,
    remaining,
  };
}

export function incrementProbeUsage(userId: string, count = 1): void {
  if (count <= 0) return;
  const db = getDb();
  db.prepare(
    `UPDATE subscriptions
     SET probes_used = probes_used + ?, updated_at = ?
     WHERE user_id = ?`
  ).run(count, new Date().toISOString(), userId);
}

export function checkContentQuota(
  userId: string,
  additionalCount = 1
): QuotaCheckResult {
  const sub = getUserSubscription(userId);
  if (!sub) {
    return { allowed: false, used: 0, limit: 0, remaining: 0 };
  }
  const used = sub.contents_used;
  const limit = sub.content_limit;
  const remaining = Math.max(0, limit - used);
  return {
    allowed: used + additionalCount <= limit,
    used,
    limit,
    remaining,
  };
}

export function incrementContentUsage(userId: string, count = 1): void {
  if (count <= 0) return;
  const db = getDb();
  db.prepare(
    `UPDATE subscriptions
     SET contents_used = contents_used + ?, updated_at = ?
     WHERE user_id = ?`
  ).run(count, new Date().toISOString(), userId);
}

export function jsonError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof QuotaExceededError) {
    return NextResponse.json(
      { error: err.message, code: err.code, details: err.details },
      { status: err.status }
    );
  }
  console.error("[API Error]", err);
  const message =
    err instanceof Error ? err.message : "服务器内部错误，请稍后重试";
  return NextResponse.json(
    { error: message, code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
