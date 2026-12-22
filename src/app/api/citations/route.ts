import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUserBrand } from "@/lib/geo/mappers";
import type { Citation } from "@/types/geo";

function recommendChannelAction(platform: string, domain: string): {
  recommended_content_type: string;
  recommended_channel: string;
} {
  const lower = `${platform} ${domain}`.toLowerCase();
  if (lower.includes("zhihu") || lower.includes("知乎")) {
    return { recommended_content_type: "qa", recommended_channel: "知乎" };
  }
  if (lower.includes("36kr") || lower.includes("tmtpost") || lower.includes("huxiu")) {
    return { recommended_content_type: "comparison", recommended_channel: "36Kr / InfoQ" };
  }
  if (lower.includes("csdn") || lower.includes("infoq") || lower.includes("juejin") || lower.includes("aliyun")) {
    return { recommended_content_type: "whitepaper", recommended_channel: "CSDN / 技术社区" };
  }
  if (lower.includes("xiaohongshu") || lower.includes("小红书")) {
    return { recommended_content_type: "review", recommended_channel: "小红书" };
  }
  return { recommended_content_type: "press", recommended_channel: platform || "行业媒体" };
}

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const brand = getUserBrand(user.id, searchParams.get("brandId"));
    const tier = searchParams.get("tier");
    const sort = searchParams.get("sort") || "cite_count";

    if (!brand) {
      return NextResponse.json({
        citations: [],
        gaps: [],
        summary: {
          total_sources: 0,
          total_cites: 0,
          brand_cites: 0,
          competitor_cites: 0,
          tier_distribution: { S: 0, A: 0, B: 0, C: 0 },
        },
      });
    }

    const db = getDb();
    const allRows = db
      .prepare(
        `SELECT id, brand_id, domain, platform_name, authority_tier,
                cite_count, brand_cited_count, competitor_cited_count, sample_url, last_seen_at
         FROM citations
         WHERE brand_id = ?`
      )
      .all(brand.id) as Citation[];

    const tierDist = { S: 0, A: 0, B: 0, C: 0 };
    let totalCites = 0;
    let brandCites = 0;
    let compCites = 0;
    for (const c of allRows) {
      totalCites += c.cite_count;
      brandCites += c.brand_cited_count;
      compCites += c.competitor_cited_count;
      if (c.authority_tier in tierDist) {
        tierDist[c.authority_tier]++;
      }
    }

    const filtered =
      tier && tier !== "all"
        ? allRows.filter((c) => c.authority_tier === tier)
        : allRows;

    const sorted = [...filtered].sort((a, b) => {
      if (sort === "brand_cited_count") return b.brand_cited_count - a.brand_cited_count;
      if (sort === "competitor_cited_count")
        return b.competitor_cited_count - a.competitor_cited_count;
      if (sort === "last_seen_at") return b.last_seen_at.localeCompare(a.last_seen_at);
      return b.cite_count - a.cite_count;
    });

    // Identify citation gaps where competitors dominate or brand citation ratio is very low
    const gaps = allRows
      .filter(
        (c) =>
          c.competitor_cited_count > c.brand_cited_count ||
          (c.competitor_cited_count >= 5 && c.brand_cited_count <= Math.round(c.competitor_cited_count * 0.6))
      )
      .sort(
        (a, b) =>
          b.competitor_cited_count -
          b.brand_cited_count -
          (a.competitor_cited_count - a.brand_cited_count)
      )
      .map((c) => ({
        ...c,
        gap_delta: c.competitor_cited_count - c.brand_cited_count,
        ...recommendChannelAction(c.platform_name, c.domain),
      }));

    return NextResponse.json({
      citations: sorted,
      gaps,
      summary: {
        total_sources: allRows.length,
        total_cites: totalCites,
        brand_cites: brandCites,
        competitor_cites: compCites,
        tier_distribution: tierDist,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
