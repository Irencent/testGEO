import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { analyzeCrawlerLogs, SAMPLE_NGINX_LOG } from "@/lib/geo/v2-strategy";

const logSchema = z.object({
  log_text: z.string().optional().default(""),
  use_sample: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    await requireUser(req);
    const body = await req.json().catch(() => ({}));
    const parsed = logSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "日志分析参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const text =
      parsed.data.use_sample || !parsed.data.log_text.trim()
        ? SAMPLE_NGINX_LOG
        : parsed.data.log_text;

    const analysis = analyzeCrawlerLogs(text);
    return NextResponse.json(analysis);
  } catch (err) {
    return jsonError(err);
  }
}
