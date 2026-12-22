import { NextResponse } from "next/server";
import {
  attachSessionCookie,
  createSessionToken,
  getUserSubscription,
  jsonError,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getActiveBrandCount } from "@/lib/geo/mappers";
import { DEMO_EMAIL, ensureDemoSeeded } from "@/lib/seed";
import type { User } from "@/types/geo";

export async function POST(req: Request) {
  try {
    ensureDemoSeeded();
    const db = getDb();
    const user = db
      .prepare(
        `SELECT id, email, name, company, role, created_at
         FROM users WHERE email = ?`
      )
      .get(DEMO_EMAIL) as User | undefined;

    if (!user) {
      return NextResponse.json(
        { error: "演示账号初始化失败", code: "DEMO_SEED_FAILED" },
        { status: 500 }
      );
    }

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
      demo: true,
    });
    return attachSessionCookie(response, token, req);
  } catch (err) {
    return jsonError(err);
  }
}
