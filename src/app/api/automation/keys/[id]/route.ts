import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const db = getDb();
    const res = db
      .prepare(`DELETE FROM workspace_api_keys WHERE id = ? AND user_id = ?`)
      .run(id, user.id);

    if (res.changes === 0) {
      return NextResponse.json(
        { error: "API Key 不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
