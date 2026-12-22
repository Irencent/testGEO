import { NextResponse } from "next/server";
import { jsonError, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import type { Order } from "@/types/geo";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: RouteContext) {
  try {
    const { user } = await requireUser(req);
    const { id } = await context.params;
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
        { error: "订单不存在或无权查看发票", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const plan = PLANS[order.plan_code] ?? PLANS.pro;
    const cycleLabel = order.billing_cycle === "yearly" ? "年付" : "月付";
    const taxRate = 0.06;
    const taxAmountFen = Math.round(
      (order.amount_fen * taxRate) / (1 + taxRate)
    );

    const invoice = {
      invoice_no: `INV-${order.order_no}`,
      order_no: order.order_no,
      seller: {
        name: "星枢智联科技有限公司",
        tax_no: "91110108MA01XSHU88",
        address: "北京市海淀区中关村软件园二期",
        bank: "招商银行北京海淀科技园支行",
      },
      buyer: {
        name: user.company || user.name,
        contact: user.name,
        email: user.email,
      },
      item: {
        description: `星枢 GEO ${plan.name}（${cycleLabel}）`,
        plan_code: order.plan_code,
        billing_cycle: order.billing_cycle,
        payment_method: order.payment_method,
        amount_fen: Number(order.amount_fen),
        tax_rate: taxRate,
        tax_amount_fen: taxAmountFen,
        net_amount_fen: Number(order.amount_fen) - taxAmountFen,
      },
      status: order.status === "paid" ? "issued" : "pending",
      issued_at: order.paid_at || order.created_at,
    };

    return NextResponse.json({ invoice });
  } catch (err) {
    return jsonError(err);
  }
}
