import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { generateLlmsTxtAndRobots } from "@/lib/geo/content-engine";
import { getUserBrand } from "@/lib/geo/mappers";

const llmsSchema = z.object({
  brand_id: z.string().trim().optional(),
  site_url: z.string().trim().optional(),
  site_name: z.string().trim().optional(),
  description: z.string().trim().optional(),
  links: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        url: z.string().trim().min(1),
        summary: z.string().trim().default(""),
      })
    )
    .optional(),
  allow_search_bots: z.boolean().optional(),
  allow_training_bots: z.boolean().optional(),
  bot_overrides: z.record(z.string(), z.boolean()).optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = llmsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "生成参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    const siteUrl =
      parsed.data.site_url ||
      (brand?.domain ? `https://${brand.domain}` : "https://example.com");
    const siteName = parsed.data.site_name || brand?.name || "星枢 GEO";
    const description =
      parsed.data.description ||
      brand?.description ||
      `${siteName} 官方站点，提供核心产品能力、文档与权威问答。`;

    const result = generateLlmsTxtAndRobots({
      site_url: siteUrl,
      site_name: siteName,
      description,
      links: parsed.data.links,
      allow_search_bots: parsed.data.allow_search_bots,
      allow_training_bots: parsed.data.allow_training_bots,
      bot_overrides: parsed.data.bot_overrides,
    });

    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
