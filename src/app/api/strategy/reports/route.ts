import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import { safeJsonParse } from "@/lib/utils";
import type { StrategyReport, StrategyReportType } from "@/types/geo";

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const reportType = searchParams.get("report_type");
    const limitRaw = Number.parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(50, limitRaw)) : 20;

    if (!brand) {
      return NextResponse.json({ reports: [] });
    }

    const clauses = ["user_id = ?", "brand_id = ?"];
    const args: Array<string | number> = [user.id, brand.id];
    if (reportType && reportType !== "all") {
      clauses.push("report_type = ?");
      args.push(reportType);
    }

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, brand_id, report_type, target_name, title, summary_markdown, structured_json, created_at
         FROM strategy_reports
         WHERE ${clauses.join(" AND ")}
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(...args, limit) as Array<{
      id: string;
      user_id: string;
      brand_id: string;
      report_type: StrategyReportType;
      target_name: string;
      title: string;
      summary_markdown: string;
      structured_json: string;
      created_at: string;
    }>;

    const reports: StrategyReport[] = rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      brand_id: r.brand_id,
      report_type: r.report_type,
      target_name: r.target_name,
      title: r.title,
      summary_markdown: r.summary_markdown,
      structured: safeJsonParse<Record<string, unknown>>(r.structured_json, {}),
      created_at: r.created_at,
    }));

    return NextResponse.json({ reports });
  } catch (err) {
    return jsonError(err);
  }
}
