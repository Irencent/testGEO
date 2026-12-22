import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { WorkspaceApiKey } from "@/types/geo";

const createKeySchema = z.object({
  name: z.string().trim().min(1, "请输入 API Key 备注名称").max(80),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, user_id, name, key_prefix, last_used_at, is_active, created_at
         FROM workspace_api_keys
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(user.id) as Array<Omit<WorkspaceApiKey, "is_active"> & { is_active: number }>;

    return NextResponse.json({
      keys: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = createKeySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "密钥名称无效",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const plainKey = `xs_live_${crypto.randomBytes(16).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(plainKey).digest("hex");
    const keyPrefix = `${plainKey.slice(0, 14)}...`;
    const id = `wak_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const now = new Date().toISOString();

    const db = getDb();
    db.prepare(
      `INSERT INTO workspace_api_keys
        (id, user_id, name, key_prefix, key_hash, last_used_at, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 1, ?)`
    ).run(id, user.id, parsed.data.name, keyPrefix, keyHash, now);

    const key: WorkspaceApiKey = {
      id,
      user_id: user.id,
      name: parsed.data.name,
      key_prefix: keyPrefix,
      last_used_at: null,
      is_active: true,
      created_at: now,
    };

    return NextResponse.json({ key, plain_key: plainKey }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
