import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mapOrderRow } from "@/lib/geo/mappers";
import { getPlanPriceFen, PLANS } from "@/lib/plans";
import { generateOrderNo } from "@/lib/utils";
import type { Order } from "@/types/geo";

const createOrderSchema = z.object({
  plan_code: z.enum(["pro", "enterprise"]),
  billing_cycle: z.enum(["monthly", "yearly"]).default("monthly"),
  payment_method: z.enum(["wechat", "alipay", "card"]).default("alipay"),
});

export async function GET(req: Request) {
  try {
    const { user } = await requireUser(req);
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, order_no, user_id, plan_code, billing_cycle, amount_fen,
                payment_method, status, paid_at, created_at
         FROM orders
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(user.id) as Order[];

    return NextResponse.json({
      orders: rows.map(mapOrderRow),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const { user } = await requireUser(req);
    const body = await req.json().catch(() => null);
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "订单参数无效，请选择专业版或企业旗舰版",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const { plan_code, billing_cycle, payment_method } = parsed.data;
    const plan = PLANS[plan_code];
    const amountFen = getPlanPriceFen(plan_code, billing_cycle);
    const id = `ord_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const orderNo = generateOrderNo();
    const now = new Date().toISOString();

    const db = getDb();
    db.prepare(
      `INSERT INTO orders
        (id, order_no, user_id, plan_code, billing_cycle, amount_fen, payment_method, status, paid_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?)`
    ).run(id, orderNo, user.id, plan_code, billing_cycle, amountFen, payment_method, now);

    const row = db
      .prepare(
        `SELECT id, order_no, user_id, plan_code, billing_cycle, amount_fen,
                payment_method, status, paid_at, created_at
         FROM orders WHERE id = ?`
      )
      .get(id) as Order;

    const qrCodePayload = `xingshu://pay?order_no=${orderNo}&method=${payment_method}&amount_fen=${amountFen}&sandbox=1`;

    return NextResponse.json(
      {
        order: mapOrderRow(row),
        plan_name: plan.name,
        qr_code_payload: qrCodePayload,
        expires_in_seconds: 900,
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
