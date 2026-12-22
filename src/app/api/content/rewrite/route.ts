import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { safeFetchText, SsrfError } from "@/lib/geo/auditor";
import { getUserBrand } from "@/lib/geo/mappers";
import { rewriteGeoContent } from "@/lib/geo/v2-content";

const rewriteSchema = z.object({
  brand_id: z.string().trim().optional(),
  brand_name: z.string().trim().optional(),
  title: z.string().trim().optional(),
  source_url: z.string().trim().optional(),
  body_markdown: z.string().trim().optional().default(""),
  target_prompt: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = rewriteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "改写参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    let sourceText = parsed.data.body_markdown;
    if (!sourceText && parsed.data.source_url) {
      const fetched = await safeFetchText(parsed.data.source_url, 8000, 150_000);
      if (fetched.ok && fetched.text) {
        sourceText = fetched.text
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 4500);
      } else {
        return NextResponse.json(
          { error: fetched.error || "无法抓取目标 URL 内容", code: "FETCH_FAILED" },
          { status: 400 }
        );
      }
    }

    if (!sourceText) {
      return NextResponse.json(
        { error: "请输入原文正文或提供一个可访问的网页 URL", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    const result = await rewriteGeoContent({
      userId: user.id,
      brandId: brand?.id ?? null,
      brandName: parsed.data.brand_name || brand?.name,
      title: parsed.data.title,
      bodyMarkdown: sourceText,
      targetPrompt: parsed.data.target_prompt,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof SsrfError) {
      return NextResponse.json(
        { error: err.message, code: "INVALID_OR_UNSAFE_URL" },
        { status: 400 }
      );
    }
    return jsonError(err);
  }
}
