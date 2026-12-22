import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { generatePromptSuggestions } from "@/lib/geo/content-engine";
import { getUserBrand } from "@/lib/geo/mappers";

const suggestSchema = z.object({
  brand_id: z.string().trim().optional(),
  industry: z.string().trim().max(100).optional(),
  count: z.number().int().min(3).max(15).optional().default(8),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = suggestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "拓词参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    if (!brand) {
      return NextResponse.json(
        { error: "请先创建品牌档案后再使用 AI 智能拓词", code: "BRAND_NOT_FOUND" },
        { status: 404 }
      );
    }

    const suggestions = await generatePromptSuggestions({
      userId: user.id,
      brand,
      industry: parsed.data.industry,
      count: parsed.data.count,
    });

    return NextResponse.json({ suggestions });
  } catch (err) {
    return jsonError(err);
  }
}
