"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, Check, ArrowRight, Zap } from "lucide-react";
import { PLANS, formatYuan } from "@/lib/plans";
import type { PlanCode } from "@/types/geo";
import { Modal } from "./ui";

export function UpgradeModal({
  open,
  onClose,
  reason,
  currentPlanCode = "free",
}: {
  open: boolean;
  onClose: () => void;
  reason?: string;
  currentPlanCode?: PlanCode;
}) {
  const pro = PLANS.pro;
  const ent = PLANS.enterprise;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Zap className="h-4 w-4" />
          </span>
          升级订阅以解锁更多 AI 额度
        </span>
      }
      subtitle={reason || "当前套餐配额已用完或该功能需要更高版本支持。"}
      maxWidth="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            稍后再说
          </button>
          <Link
            href="/dashboard/billing?plan=pro&cycle=monthly"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            立即升级专业版
            <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="relative rounded-xl border-2 border-indigo-600 bg-indigo-50/30 p-5">
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-medium text-white">
            <Sparkles className="h-3 w-3" />
            推荐方案
          </span>
          <h4 className="text-base font-bold text-slate-900">{pro.name}</h4>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatYuan(pro.price_monthly_fen)}
            </span>
            <span className="text-xs text-slate-500">/ 月</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            年付仅 {formatYuan(pro.price_yearly_fen)}（省 2 个月）
          </p>
          <ul className="mt-4 space-y-2 text-xs text-slate-700">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              最多 <strong>{pro.prompt_limit}</strong> 条高意图提示词
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              每月 <strong>{pro.probe_limit}</strong> 次全引擎 AI 探测
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              每月 <strong>{pro.content_limit}</strong> 篇 GEO 优化内容
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              覆盖全部 7 大国内外 AI 搜索引擎
            </li>
          </ul>
          <Link
            href="/dashboard/billing?plan=pro&cycle=monthly"
            onClick={onClose}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            选择专业版
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h4 className="text-base font-bold text-slate-900">{ent.name}</h4>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatYuan(ent.price_monthly_fen)}
            </span>
            <span className="text-xs text-slate-500">/ 月</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            年付 {formatYuan(ent.price_yearly_fen)} · 多品牌团队首选
          </p>
          <ul className="mt-4 space-y-2 text-xs text-slate-700">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              最多 <strong>{ent.prompt_limit}</strong> 条行业级提示词
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              每月 <strong>{ent.probe_limit.toLocaleString("zh-CN")}</strong> 次并发探测
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <strong>不限量</strong> GEO 内容与 Schema 生成
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              幻觉/负面实时预警与定制报告
            </li>
          </ul>
          <Link
            href="/dashboard/billing?plan=enterprise&cycle=monthly"
            onClick={onClose}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            {currentPlanCode === "enterprise" ? "续费企业旗舰版" : "升级企业旗舰版"}
          </Link>
        </div>
      </div>
    </Modal>
  );
}
