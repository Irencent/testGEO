import { NextResponse } from "next/server";
import { getCurrentUser, jsonError } from "@/lib/auth";
import { getActiveBrandCount } from "@/lib/geo/mappers";
import { ensureDemoSeeded } from "@/lib/seed";

export async function GET(req: Request) {
  try {
    // Ensure demo account exists lazily on fresh DB startup
    ensureDemoSeeded();

    const ctx = await getCurrentUser(req);
    if (!ctx) {
      return NextResponse.json(
        { error: "未登录", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const brandCount = getActiveBrandCount(ctx.user.id);
    return NextResponse.json({
      user: ctx.user,
      subscription: ctx.subscription,
      brand_count: brandCount,
      active_brand_count: brandCount,
    });
  } catch (err) {
    return jsonError(err);
  }
}
