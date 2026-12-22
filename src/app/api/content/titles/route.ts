import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getUserBrand } from "@/lib/geo/mappers";
import { generateTitleLab } from "@/lib/geo/v2-content";

const titlesSchema = z.object({
  brand_id: z.string().trim().optional(),
  topic: z.string().trim().min(2, "请输入文章主题或核心关键词").max(200),
  target_prompt: z.string().trim().optional(),
  channel: z.string().trim().optional().default("知乎"),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = titlesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "标题实验室参数无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    const result = await generateTitleLab({
      userId: user.id,
      brand,
      topic: parsed.data.topic,
      targetPrompt: parsed.data.target_prompt,
      channel: parsed.data.channel,
    });

    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
