"use client";

import React from "react";
import { Plus, Trash2, Building2, Loader2 } from "lucide-react";
import type { Brand, CompetitorItem } from "@/types/geo";
import { apiFetch } from "./api";
import { Modal } from "./ui";

export function BrandModal({
  open,
  onClose,
  mode,
  initialBrand,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  initialBrand?: Brand | null;
  onSaved: (brand: Brand) => void;
}) {
  const [name, setName] = React.useState("");
  const [aliasesText, setAliasesText] = React.useState("");
  const [domain, setDomain] = React.useState("");
  const [industry, setIndustry] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [competitors, setCompetitors] = React.useState<CompetitorItem[]>([]);
  const [newCompName, setNewCompName] = React.useState("");
  const [newCompDomain, setNewCompDomain] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    if (mode === "edit" && initialBrand) {
      setName(initialBrand.name);
      setAliasesText((initialBrand.aliases ?? []).join("，"));
      setDomain(initialBrand.domain ?? "");
      setIndustry(initialBrand.industry ?? "");
      setDescription(initialBrand.description ?? "");
      setCompetitors(initialBrand.competitors ?? []);
    } else {
      setName("");
      setAliasesText("");
      setDomain("");
      setIndustry("");
      setDescription("");
      setCompetitors([]);
    }
    setNewCompName("");
    setNewCompDomain("");
    setError("");
  }, [open, mode, initialBrand]);

  const handleAddCompetitor = () => {
    const trimmed = newCompName.trim();
    if (!trimmed) return;
    if (competitors.some((c) => c.name === trimmed)) {
      setError("该竞品已在列表中");
      return;
    }
    setCompetitors((prev) => [
      ...prev,
      { name: trimmed, domain: newCompDomain.trim() || undefined },
    ]);
    setNewCompName("");
    setNewCompDomain("");
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("请输入品牌名称");
      return;
    }
    setSaving(true);
    setError("");

    const aliases = aliasesText
      .split(/[,，、;；]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      aliases,
      domain: domain.trim(),
      industry: industry.trim(),
      description: description.trim(),
      competitors,
    };

    try {
      const res =
        mode === "edit" && initialBrand
          ? await apiFetch<{ brand: Brand }>(`/api/brands/${initialBrand.id}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            })
          : await apiFetch<{ brand: Brand }>("/api/brands", {
              method: "POST",
              body: JSON.stringify(payload),
            });
      onSaved(res.brand);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存品牌失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <Building2 className="h-4.5 w-4.5 text-indigo-600" />
          {mode === "edit" ? "编辑品牌档案与竞品" : "新建品牌档案"}
        </span>
      }
      subtitle="配置品牌别名、官网域名与核心竞品，用于精准识别 AI 回答提及率与声量份额。"
      maxWidth="max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="submit"
            form="brand-modal-form"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "edit" ? "保存修改" : "立即创建品牌"}
          </button>
        </>
      }
    >
      <form id="brand-modal-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              品牌名称 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如：星图智能云"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              品牌简称 / 别名
            </label>
            <input
              type="text"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="逗号分隔，如：星图云，XingTu"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              官方域名
            </label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="如：xingtucloud.cn"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              所属行业
            </label>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="如：企业级 AI 与云计算"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            品牌核心定位与原子事实
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="简洁描述产品核心优势、目标客户、关键数据指标等（用于智能拓词、内容生成与 llms.txt）。"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-800">
              核心竞品列表（{competitors.length}）
            </label>
            <span className="text-[11px] text-slate-500">
              用于计算声量份额 SoV 与信源缺口
            </span>
          </div>

          {competitors.length > 0 && (
            <div className="mb-3 space-y-2">
              {competitors.map((comp, idx) => (
                <div
                  key={`${comp.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">
                      {comp.name}
                    </span>
                    {comp.domain && (
                      <span className="ml-2 text-slate-400">{comp.domain}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCompetitors((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-rose-600"
                    aria-label="删除竞品"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newCompName}
              onChange={(e) => setNewCompName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCompetitor();
                }
              }}
              placeholder="竞品名称，如：阿里云百炼"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              value={newCompDomain}
              onChange={(e) => setNewCompDomain(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCompetitor();
                }
              }}
              placeholder="竞品域名（可选）"
              className="sm:w-40 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleAddCompetitor}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              添加
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
