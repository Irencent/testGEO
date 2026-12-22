import { NextResponse } from "next/server";
import { checkPromptQuota, jsonError, requireUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

export async function GET(req: Request) {
  try {
    const { user, subscription } = await requireUser(req);
    const plan = PLANS[subscription.plan_code] ?? PLANS.free;
    const promptQuota = checkPromptQuota(user.id, 0);

    return NextResponse.json({
      subscription,
      plan,
      usage: {
        prompts: {
          used: promptQuota.used,
          limit: subscription.prompt_limit,
        },
        probes: {
          used: subscription.probes_used,
          limit: subscription.probe_limit,
        },
        contents: {
          used: subscription.contents_used,
          limit: subscription.content_limit,
        },
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
