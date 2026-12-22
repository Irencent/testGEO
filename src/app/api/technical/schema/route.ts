import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { generateSchemaJsonLd } from "@/lib/geo/content-engine";
import { getUserBrand } from "@/lib/geo/mappers";

const schemaReq = z.object({
  brand_id: z.string().trim().optional(),
  schema_type: z
    .enum([
      "Organization",
      "Product",
      "SoftwareApplication",
      "FAQPage",
      "Article",
      "TechArticle",
    ])
    .optional()
    .default("FAQPage"),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = schemaReq.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Schema 生成参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const brand = getUserBrand(user.id, parsed.data.brand_id);
    const { schema_json, script_tag } = generateSchemaJsonLd({
      schema_type: parsed.data.schema_type,
      brand,
      payload: parsed.data.payload,
    });

    return NextResponse.json({
      schema_type: parsed.data.schema_type,
      schema_json,
      script_tag,
    });
  } catch (err) {
    return jsonError(err);
  }
}
