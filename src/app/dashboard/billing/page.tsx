"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  CreditCard,
  Receipt,
  Loader2,
  Sparkles,
  CheckCircle2,
  Printer,
  ShieldCheck,
  QrCode,
  Smartphone,
  Wallet,
} from "lucide-react";
import { formatYuan, getPlanPriceFen } from "@/lib/plans";
import type {
  BillingCycle,
  Order,
  PaymentMethod,
  PlanCode,
  PlanDefinition,
  Subscription,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { apiFetch } from "@/components/dashboard/api";
import {
  Modal,
  PageHeader,
  ProgressBar,
  StatusPill,
} from "@/components/dashboard/ui";
import { PAYMENT_METHOD_LABELS } from "@/components/dashboard/constants";
import { formatDateTime, cn } from "@/lib/utils";

interface SubscriptionResponse {
  subscription: Subscription;
  plan: PlanDefinition;
  usage: {
    prompts: { used: number; limit: number };
    probes: { used: number; limit: number };
    contents: { used: number; limit: number };
  };
}

interface InvoiceData {
  invoice_no: string;
  order_no: string;
  seller: { name: string; tax_no: string; address: string };
  buyer: { name: string; email: string };
  item: { description: string; amount_fen: number; tax_rate: number };
  status: string;
  issued_at: string;
}

function StylizedSandboxQR({ orderNo }: { orderNo: string }) {
  // Deterministic crisp SVG QR-like pattern for sandbox demo
  const seed = orderNo
    .split("")
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3), 0);
  const cells: React.ReactNode[] = [];
  const size = 15;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inCorner =
        (x < 4 && y < 4) ||
        (x >= size - 4 && y < 4) ||
        (x < 4 && y >= size - 4);
      if (inCorner) continue;
      const hash = ((x * 37 + y * 91 + seed) ^ (x * y * 13)) % 10;
      if (hash < 5) {
        cells.push(
          <rect
            key={`${x}-${y}`}
            x={x * 10 + 10}
            y={y * 10 + 10}
            width="8.5"
            height="8.5"
            rx="1.5"
            fill="#0F172A"
          />
        );
      }
    }
  }

  return (
    <div className="flex flex-col items-center rounded-2xl border border-indigo-100 bg-gradient-to-b from-white to-indigo-50/40 p-5">
      <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
        <svg viewBox="0 0 170 170" className="h-36 w-36">
          <rect x="0" y="0" width="170" height="170" fill="#FFFFFF" />
          {/* Finder patterns */}
          <rect x="10" y="10" width="38" height="38" rx="6" fill="none" stroke="#4F46E5" strokeWidth="5" />
          <rect x="20" y="20" width="18" height="18" rx="3" fill="#4F46E5" />
          <rect x="122" y="10" width="38" height="38" rx="6" fill="none" stroke="#4F46E5" strokeWidth="5" />
          <rect x="132" y="20" width="18" height="18" rx="3" fill="#4F46E5" />
          <rect x="10" y="122" width="38" height="38" rx="6" fill="none" stroke="#4F46E5" strokeWidth="5" />
          <rect x="20" y="132" width="18" height="18" rx="3" fill="#4F46E5" />
          {cells}
        </svg>
      </div>
      <div className="mt-3 flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-medium text-amber-800">
        <QrCode className="h-3.5 w-3.5" />
        本地沙箱支付闭环（不产生真实扣款）
      </div>
    </div>
  );
}

function BillingInner() {
  const searchParams = useSearchParams();
  const { setSubscriptionState, refreshAuth, showToast } = useDashboard();

  const [subData, setSubData] = React.useState<SubscriptionResponse | null>(null);
  const [plans, setPlans] = React.useState<PlanDefinition[]>([]);
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [billingCycle, setBillingCycle] =
    React.useState<BillingCycle>("monthly");

  // Checkout Modal State
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const [checkoutPlan, setCheckoutPlan] = React.useState<PlanCode>("pro");
  const [checkoutCycle, setCheckoutCycle] =
    React.useState<BillingCycle>("monthly");
  const [paymentMethod, setPaymentMethod] =
    React.useState<PaymentMethod>("alipay");
  const [checkoutStep, setCheckoutStep] = React.useState<
    "confirm" | "pay" | "success"
  >("confirm");
  const [createdOrder, setCreatedOrder] = React.useState<Order | null>(null);
  const [submittingOrder, setSubmittingOrder] = React.useState(false);
  const [payingOrder, setPayingOrder] = React.useState(false);

  // Invoice Modal State
  const [invoiceOpen, setInvoiceOpen] = React.useState(false);
  const [invoiceLoading, setInvoiceLoading] = React.useState(false);
  const [invoice, setInvoice] = React.useState<InvoiceData | null>(null);

  const fetchAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [subRes, plansRes, ordersRes] = await Promise.all([
        apiFetch<SubscriptionResponse>("/api/billing/subscription"),
        apiFetch<{ plans: PlanDefinition[] }>("/api/billing/plans"),
        apiFetch<{ orders: Order[] }>("/api/billing/orders"),
      ]);
      setSubData(subRes);
      setPlans(plansRes.plans ?? []);
      setOrders(ordersRes.orders ?? []);
      if (subRes.subscription) setSubscriptionState(subRes.subscription);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载账单信息失败", "error");
    } finally {
      setLoading(false);
    }
  }, [setSubscriptionState, showToast]);

  React.useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Auto-open Checkout Modal from URL query params
  const openedFromParams = React.useRef(false);
  React.useEffect(() => {
    if (openedFromParams.current || plans.length === 0) return;
    const qp = searchParams.get("plan");
    const qc = searchParams.get("cycle");
    if (qp === "pro" || qp === "enterprise") {
      openedFromParams.current = true;
      setCheckoutPlan(qp);
      const validCycle: BillingCycle = qc === "yearly" ? "yearly" : "monthly";
      setCheckoutCycle(validCycle);
      setBillingCycle(validCycle);
      setCheckoutStep("confirm");
      setCreatedOrder(null);
      setCheckoutOpen(true);
    }
  }, [searchParams, plans]);

  const openCheckout = (code: PlanCode) => {
    if (code === "free") return;
    setCheckoutPlan(code);
    setCheckoutCycle(billingCycle);
    setCheckoutStep("confirm");
    setCreatedOrder(null);
    setCheckoutOpen(true);
  };

  const handleCreateOrder = async () => {
    setSubmittingOrder(true);
    try {
      const res = await apiFetch<{ order: Order }>("/api/billing/orders", {
        method: "POST",
        body: JSON.stringify({
          plan_code: checkoutPlan,
          billing_cycle: checkoutCycle,
          payment_method: paymentMethod,
        }),
      });
      setCreatedOrder(res.order);
      setCheckoutStep("pay");
      setOrders((prev) => [res.order, ...prev]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "创建订单失败", "error");
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSimulatePay = async () => {
    if (!createdOrder) return;
    setPayingOrder(true);
    try {
      const res = await apiFetch<{ order: Order; subscription: Subscription }>(
        `/api/billing/orders/${createdOrder.id}/pay`,
        {
          method: "POST",
          body: JSON.stringify({ payment_method: paymentMethod }),
        }
      );
      setCreatedOrder(res.order);
      setSubscriptionState(res.subscription);
      setCheckoutStep("success");
      showToast("支付成功！订阅套餐与额度已即时生效");
      await Promise.all([fetchAll(), refreshAuth()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "模拟支付失败", "error");
    } finally {
      setPayingOrder(false);
    }
  };

  const handleOpenInvoice = async (orderId: string) => {
    setInvoiceOpen(true);
    setInvoiceLoading(true);
    setInvoice(null);
    try {
      const res = await apiFetch<{ invoice: InvoiceData }>(
        `/api/billing/orders/${orderId}/invoice`
      );
      setInvoice(res.invoice);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载发票失败", "error");
      setInvoiceOpen(false);
    } finally {
      setInvoiceLoading(false);
    }
  };

  const selectedPlanObj = plans.find((p) => p.code === checkoutPlan);
  const checkoutAmountFen = getPlanPriceFen(checkoutPlan, checkoutCycle);

  if (loading && !subData) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        正在加载订阅与账单...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="套餐与账单中心"
        description="管理当前订阅配额、自助升级套餐与查看可打印电子发票凭证"
      />

      {/* Current Subscription Card */}
      {subData && (
        <div className="xs-card p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-slate-100 pb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-slate-900">
                  {subData.plan.name}
                </h2>
                <StatusPill className="bg-emerald-50 text-emerald-700 border-emerald-200">
                  生效中
                </StatusPill>
                <StatusPill className="bg-slate-100 text-slate-600 border-slate-200">
                  {subData.subscription.billing_cycle === "yearly" ? "年付" : "月付"}
                </StatusPill>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {subData.plan.tagline}
              </p>
            </div>
            <div className="text-left md:text-right">
              <p className="text-xs text-slate-500">当前周期到期日</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                {formatDateTime(subData.subscription.current_period_end)}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {[
              {
                label: "监测词额度 (Prompts)",
                used: subData.usage.prompts.used,
                limit: subData.usage.prompts.limit,
                color: "bg-indigo-600",
              },
              {
                label: "本月 AI 探测次数",
                used: subData.usage.probes.used,
                limit: subData.usage.probes.limit,
                color: "bg-sky-500",
              },
              {
                label: "本月 GEO 内容生成",
                used: subData.usage.contents.used,
                limit: subData.usage.contents.limit,
                color: "bg-emerald-500",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {item.used} /{" "}
                    {item.limit >= 99999 ? "不限量" : item.limit}
                  </span>
                </div>
                <div className="mt-2.5">
                  <ProgressBar
                    value={item.used}
                    max={item.limit >= 99999 ? Math.max(100, item.used) : item.limit}
                    color={item.color}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Plans Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">选择或升级套餐</h2>
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 font-medium transition-colors",
                billingCycle === "monthly"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              按月付费
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-medium transition-colors",
                billingCycle === "yearly"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              按年付费
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                  billingCycle === "yearly"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-50 text-emerald-700"
                )}
              >
                省 2 个月
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = subData?.subscription.plan_code === plan.code;
            const priceFen =
              billingCycle === "yearly"
                ? plan.price_yearly_fen
                : plan.price_monthly_fen;
            return (
              <div
                key={plan.code}
                className={cn(
                  "xs-card relative flex flex-col p-6",
                  plan.highlighted && "border-2 border-indigo-600 shadow-lg"
                )}
              >
                {plan.badge && (
                  <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-medium text-white">
                    <Sparkles className="h-3 w-3" />
                    {plan.badge}
                  </span>
                )}
                <h3 className="text-base font-bold text-slate-900">
                  {plan.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500 min-h-[32px]">
                  {plan.tagline}
                </p>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-slate-900 tabular-nums">
                    {formatYuan(priceFen)}
                  </span>
                  <span className="text-xs text-slate-500">
                    / {billingCycle === "yearly" ? "年" : "月"}
                  </span>
                </div>

                <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-700">
                  {plan.features.map((f, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={plan.code === "free"}
                  onClick={() => openCheckout(plan.code)}
                  className={cn(
                    "mt-6 w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors",
                    plan.code === "free"
                      ? "border border-slate-200 bg-slate-50 text-slate-400 cursor-default"
                      : plan.highlighted
                      ? "bg-indigo-600 text-white hover:bg-indigo-700"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  )}
                >
                  {plan.code === "free"
                    ? isCurrent
                      ? "当前免费版"
                      : "基础版"
                    : isCurrent
                    ? "续费 / 变更周期"
                    : `立即升级 ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Order History */}
      <div className="xs-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
          <Receipt className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            订单记录与发票（{orders.length}）
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">订单号</th>
                <th className="px-4 py-3 font-medium">套餐内容</th>
                <th className="px-4 py-3 font-medium">金额</th>
                <th className="px-4 py-3 font-medium">支付方式</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">创建时间</th>
                <th className="px-5 py-3 font-medium text-right">电子发票</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    暂无订单记录
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-mono font-medium text-slate-800">
                      {ord.order_no}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {ord.plan_code === "enterprise" ? "企业旗舰版" : "专业增长版"} ·{" "}
                      {ord.billing_cycle === "yearly" ? "年付" : "月付"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      {formatYuan(ord.amount_fen)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {PAYMENT_METHOD_LABELS[ord.payment_method] ||
                        ord.payment_method}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        className={
                          ord.status === "paid"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : ord.status === "pending"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }
                      >
                        {ord.status === "paid"
                          ? "已支付"
                          : ord.status === "pending"
                          ? "待支付"
                          : "已取消"}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDateTime(ord.created_at)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {ord.status === "paid" ? (
                        <button
                          type="button"
                          onClick={() => handleOpenInvoice(ord.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          <Receipt className="h-3 w-3" />
                          查看 / 打印
                        </button>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Checkout Modal */}
      <Modal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title={
          checkoutStep === "success"
            ? "支付成功"
            : checkoutStep === "pay"
            ? "扫码完成支付"
            : "确认升级订单"
        }
        subtitle={
          checkoutStep === "confirm"
            ? "支持微信支付、支付宝与银行卡测试（本地沙箱闭环演示）"
            : undefined
        }
        maxWidth="max-w-md"
      >
        {checkoutStep === "confirm" && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">订阅套餐</span>
                <span className="font-bold text-slate-900">
                  {selectedPlanObj?.name ?? checkoutPlan}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">计费周期</span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  {(["monthly", "yearly"] as BillingCycle[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCheckoutCycle(c)}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium",
                        checkoutCycle === c
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600"
                      )}
                    >
                      {c === "yearly" ? "年付(省2月)" : "月付"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="font-medium text-slate-700">应付金额</span>
                <span className="text-xl font-bold text-indigo-600 tabular-nums">
                  {formatYuan(checkoutAmountFen)}
                </span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-800">
                选择支付方式
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "wechat" as PaymentMethod, label: "微信支付", icon: Smartphone },
                  { key: "alipay" as PaymentMethod, label: "支付宝", icon: Wallet },
                  { key: "card" as PaymentMethod, label: "银行卡测试", icon: CreditCard },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setPaymentMethod(m.key)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-medium transition-all",
                        active
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <Icon className="h-4.5 w-4.5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateOrder}
              disabled={submittingOrder}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submittingOrder && <Loader2 className="h-4 w-4 animate-spin" />}
              提交订单（{formatYuan(checkoutAmountFen)}）
            </button>
          </div>
        )}

        {checkoutStep === "pay" && createdOrder && (
          <div className="space-y-4 text-center">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs space-y-1">
              <p className="text-slate-500">
                订单号：<span className="font-mono font-semibold text-slate-900">{createdOrder.order_no}</span>
              </p>
              <p className="text-2xl font-bold text-indigo-600 tabular-nums">
                {formatYuan(createdOrder.amount_fen)}
              </p>
              <p className="text-slate-500">
                支付方式：{PAYMENT_METHOD_LABELS[paymentMethod]}
              </p>
            </div>

            <StylizedSandboxQR orderNo={createdOrder.order_no} />

            <button
              type="button"
              onClick={handleSimulatePay}
              disabled={payingOrder}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {payingOrder ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              {payingOrder ? "正在核验并开通额度..." : "模拟扫码完成支付"}
            </button>
          </div>
        )}

        {checkoutStep === "success" && (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-slate-900">
                套餐升级成功！
              </h4>
              <p className="mt-1 text-xs text-slate-500">
                新的提示词、AI 探测与 GEO 内容生成额度已立即生效。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              返回工作台
            </button>
          </div>
        )}
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        title="电子发票 / 账单凭证"
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setInvoiceOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" />
              打印 / 导出 PDF
            </button>
          </>
        }
      >
        {invoiceLoading || !invoice ? (
          <div className="flex h-48 items-center justify-center text-xs text-slate-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            正在生成发票凭证...
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-dashed border-slate-300 pb-4">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  星枢 GEO 电子增值税普通发票
                </h4>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  发票号：{invoice.invoice_no}
                </p>
              </div>
              <StatusPill className="bg-emerald-50 text-emerald-700 border-emerald-200">
                已开具
              </StatusPill>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-slate-400">销售方</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {invoice.seller.name}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  税号：{invoice.seller.tax_no}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {invoice.seller.address}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">购买方</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {invoice.buyer.name}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {invoice.buyer.email}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  订单号：{invoice.order_no}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-3.5 flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-900">
                  {invoice.item.description}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  税率：{Math.round(invoice.item.tax_rate * 100)}%
                </p>
              </div>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {formatYuan(invoice.item.amount_fen)}
              </p>
            </div>

            <p className="text-[11px] text-slate-400 text-right">
              开具时间：{formatDateTime(invoice.issued_at)}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-sm text-slate-400">
          正在加载套餐与账单...
        </div>
      }
    >
      <BillingInner />
    </Suspense>
  );
}
