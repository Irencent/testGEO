import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { scoreGeoContent } from "@/lib/geo/content-engine";

const scoreSchema = z.object({
  title: z.string().optional().default(""),
  body_markdown: z.string().min(1, "请输入需要评分的 Markdown 正文"),
  brand_name: z.string().optional().default(""),
  target_prompt: z.string().optional().default(""),
});

export async function POST(req: Request) {
  try {
    await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = scoreSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "评分参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = scoreGeoContent(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
