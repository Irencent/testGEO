import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserSubscription, jsonError, requireUser } from "@/lib/auth";
import { getDb, withTransaction } from "@/lib/db";
import { mapOrderRow } from "@/lib/geo/mappers";
import { PLANS } from "@/lib/plans";
import type { Order } from "@/types/geo";

const paySchema = z.object({
  payment_method: z.enum(["wechat", "alipay", "card"]).optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = paySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "支付方式参数无效", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const db = getDb();
    const order = db
      .prepare(
        `SELECT id, order_no, user_id, plan_code, billing_cycle, amount_fen,
                payment_method, status, paid_at, created_at
         FROM orders
         WHERE id = ? AND user_id = ?`
      )
      .get(id, user.id) as Order | undefined;

    if (!order) {
      return NextResponse.json(
        { error: "订单不存在或无权操作", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    if (order.status === "paid") {
      const subscription = getUserSubscription(user.id);
      return NextResponse.json({
        order: mapOrderRow(order),
        subscription,
        already_paid: true,
      });
    }

    if (order.status !== "pending") {
      return NextResponse.json(
        { error: `当前订单状态（${order.status}）不可支付`, code: "INVALID_ORDER_STATUS" },
        { status: 400 }
      );
    }

    const plan = PLANS[order.plan_code] ?? PLANS.pro;
    const method = parsed.data.payment_method ?? order.payment_method;
    const now = new Date();
    const paidAt = now.toISOString();
    const periodEnd = new Date(now);
    if (order.billing_cycle === "yearly") {
      periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
    } else {
      periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
    }

    withTransaction((tx) => {
      tx.prepare(
        `UPDATE orders
         SET status = 'paid', payment_method = ?, paid_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(method, paidAt, order.id, user.id);

      tx.prepare(
        `UPDATE subscriptions
         SET plan_code = ?,
             billing_cycle = ?,
             status = 'active',
             prompt_limit = ?,
             probe_limit = ?,
             content_limit = ?,
             probes_used = 0,
             contents_used = 0,
             current_period_end = ?,
             updated_at = ?
         WHERE user_id = ?`
      ).run(
        order.plan_code,
        order.billing_cycle,
        plan.prompt_limit,
        plan.probe_limit,
        plan.content_limit,
        periodEnd.toISOString(),
        paidAt,
        user.id
      );
    });

    const updatedOrder = db
      .prepare(
        `SELECT id, order_no, user_id, plan_code, billing_cycle, amount_fen,
                payment_method, status, paid_at, created_at
         FROM orders WHERE id = ?`
      )
      .get(order.id) as Order;

    const subscription = getUserSubscription(user.id);

    return NextResponse.json({
      order: mapOrderRow(updatedOrder),
      subscription,
    });
  } catch (err) {
    return jsonError(err);
  }
}
