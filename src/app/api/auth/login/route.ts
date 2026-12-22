import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSessionToken,
  getUserSubscription,
  jsonError,
  verifyPassword,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getActiveBrandCount } from "@/lib/geo/mappers";
import type { User, UserRole } from "@/types/geo";

const loginSchema = z.object({
  email: z.string().trim().email("请输入有效的邮箱地址"),
  password: z.string().min(1, "请输入密码"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "请输入邮箱与密码",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, email, password_hash, name, company, role, created_at
         FROM users WHERE LOWER(email) = ?`
      )
      .get(email) as
      | (User & { password_hash: string; role: UserRole })
      | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "邮箱或密码错误", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(parsed.data.password, row.password_hash);
    if (!ok) {
      return NextResponse.json(
        { error: "邮箱或密码错误", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    const user: User = {
      id: row.id,
      email: row.email,
      name: row.name,
      company: row.company,
      role: row.role,
      created_at: row.created_at,
    };
    const subscription = getUserSubscription(user.id);
    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    const response = NextResponse.json({
      user,
      subscription,
      brand_count: getActiveBrandCount(user.id),
    });
    return attachSessionCookie(response, token, req);
  } catch (err) {
    return jsonError(err);
  }
}
