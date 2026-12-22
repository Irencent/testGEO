"use client";

import React from "react";
import {
  Database,
  Network,
  Plus,
  Sparkles,
  Loader2,
  CheckCircle2,
  Circle,
  Pencil,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Download,
  Search,
  FileCode2,
  FileText,
  Globe,
  RotateCcw,
} from "lucide-react";
import type {
  EntityGraphData,
  EntityGraphNode,
  KnowledgeFact,
} from "@/types/geo";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import {
  apiFetch,
  copyToClipboard,
  downloadTextFile,
} from "@/components/dashboard/api";
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  ProgressBar,
  StatusPill,
} from "@/components/dashboard/ui";
import { cn, formatDateTime } from "@/lib/utils";

const NODE_STYLE: Record<
  EntityGraphNode["type"],
  { label: string; fill: string; stroke: string; text: string; badge: string }
> = {
  brand: {
    label: "核心品牌",
    fill: "#4F46E5",
    stroke: "#3730A3",
    text: "#FFFFFF",
    badge: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  category: {
    label: "知识维度",
    fill: "#0EA5E9",
    stroke: "#0284C7",
    text: "#FFFFFF",
    badge: "border-sky-200 bg-sky-50 text-sky-700",
  },
  fact: {
    label: "权威事实",
    fill: "#10B981",
    stroke: "#059669",
    text: "#FFFFFF",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  competitor: {
    label: "竞品实体",
    fill: "#F59E0B",
    stroke: "#D97706",
    text: "#FFFFFF",
    badge: "border-amber-200 bg-amber-50 text-amber-700",
  },
  source: {
    label: "引用信源",
    fill: "#8B5CF6",
    stroke: "#6D28D9",
    text: "#FFFFFF",
    badge: "border-violet-200 bg-violet-50 text-violet-700",
  },
};

const DEFAULT_CATEGORIES = [
  "核心性能",
  "产品能力",
  "定价优势",
  "安全合规",
  "客户案例",
  "技术架构",
];

function computeGraphLayout(
  nodes: EntityGraphNode[]
): Record<string, { x: number; y: number; r: number }> {
  const cx = 460;
  const cy = 260;
  const pos: Record<string, { x: number; y: number; r: number }> = {};

  const brands = nodes.filter((n) => n.type === "brand");
  const categories = nodes.filter((n) => n.type === "category");
  const facts = nodes.filter((n) => n.type === "fact");
  const competitors = nodes.filter((n) => n.type === "competitor");
  const sources = nodes.filter((n) => n.type === "source");

  brands.forEach((n, idx) => {
    const offset = brands.length === 1 ? 0 : (idx - (brands.length - 1) / 2) * 80;
    pos[n.id] = { x: cx + offset, y: cy, r: 34 };
  });

  // Ring 1: categories on top/bottom/left-right
  categories.forEach((n, idx) => {
    const angle = (Math.PI * 2 * idx) / Math.max(categories.length, 1) - Math.PI / 2;
    pos[n.id] = {
      x: cx + Math.cos(angle) * 145,
      y: cy + Math.sin(angle) * 115,
      r: 22,
    };
  });

  // Ring 2: facts on outer ring
  facts.forEach((n, idx) => {
    const angle = (Math.PI * 2 * idx) / Math.max(facts.length, 1) - Math.PI / 2.2;
    pos[n.id] = {
      x: cx + Math.cos(angle) * 265,
      y: cy + Math.sin(angle) * 190,
      r: 16,
    };
  });

  // Left cluster: competitors
  competitors.forEach((n, idx) => {
    const total = competitors.length;
    const ySpan = Math.min(340, Math.max(120, total * 70));
    const y =
      total === 1 ? cy : cy - ySpan / 2 + (idx * ySpan) / (total - 1);
    pos[n.id] = { x: 88, y, r: 21 };
  });

  // Right cluster: sources
  sources.forEach((n, idx) => {
    const total = sources.length;
    const ySpan = Math.min(360, Math.max(120, total * 68));
    const y =
      total === 1 ? cy : cy - ySpan / 2 + (idx * ySpan) / (total - 1);
    pos[n.id] = { x: 832, y, r: 20 };
  });

  return pos;
}

export default function KnowledgePage() {
  const { activeBrand, activeBrandId, showToast } = useDashboard();
  const [activeTab, setActiveTab] = React.useState<"facts" | "graph">("facts");

  // Facts state
  const [facts, setFacts] = React.useState<KnowledgeFact[]>([]);
  const [categories, setCategories] = React.useState<string[]>([]);
  const [loadingFacts, setLoadingFacts] = React.useState(false);
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");

  // CRUD Modal
  const [factModalOpen, setFactModalOpen] = React.useState(false);
  const [editingFact, setEditingFact] = React.useState<KnowledgeFact | null>(
    null
  );
  const [formCategory, setFormCategory] = React.useState("核心性能");
  const [formTitle, setFormTitle] = React.useState("");
  const [formContent, setFormContent] = React.useState("");
  const [formSourceUrl, setFormSourceUrl] = React.useState("");
  const [formConfidence, setFormConfidence] = React.useState(0.92);
  const [formVerified, setFormVerified] = React.useState(true);
  const [savingFact, setSavingFact] = React.useState(false);

  // Extract Modal
  const [extractOpen, setExtractOpen] = React.useState(false);
  const [extractUrl, setExtractUrl] = React.useState("");
  const [extractText, setExtractText] = React.useState("");
  const [extractSaveDirectly, setExtractSaveDirectly] = React.useState(false);
  const [extracting, setExtracting] = React.useState(false);
  const [extractedPreview, setExtractedPreview] = React.useState<KnowledgeFact[]>(
    []
  );
  const [extractMode, setExtractMode] = React.useState<string | null>(null);
  const [savingPreviewIdx, setSavingPreviewIdx] = React.useState<number | null>(
    null
  );

  // Graph state
  const [graph, setGraph] = React.useState<EntityGraphData | null>(null);
  const [loadingGraph, setLoadingGraph] = React.useState(false);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(
    null
  );
  const [hoveredNodeId, setHoveredNodeId] = React.useState<string | null>(null);
  const [outputTab, setOutputTab] = React.useState<"llms" | "schema">("llms");
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [hiddenTypes, setHiddenTypes] = React.useState<
    Set<EntityGraphNode["type"]>
  >(new Set());

  const loadFacts = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingFacts(true);
    try {
      const qs = new URLSearchParams({ brandId: activeBrandId });
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (verifiedOnly) qs.set("verified", "true");
      const res = await apiFetch<{
        facts: KnowledgeFact[];
        categories: string[];
      }>(`/api/knowledge?${qs.toString()}`);
      setFacts(res.facts ?? []);
      setCategories(res.categories ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加载知识库失败", "error");
    } finally {
      setLoadingFacts(false);
    }
  }, [activeBrandId, categoryFilter, verifiedOnly, showToast]);

  const loadGraph = React.useCallback(async () => {
    if (!activeBrandId) return;
    setLoadingGraph(true);
    try {
      const res = await apiFetch<EntityGraphData>(
        `/api/knowledge/graph?brandId=${encodeURIComponent(activeBrandId)}`
      );
      setGraph(res);
      setSelectedNodeId(res.nodes?.[0]?.id ?? null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "加载实体图谱失败",
        "error"
      );
    } finally {
      setLoadingGraph(false);
    }
  }, [activeBrandId, showToast]);

  React.useEffect(() => {
    loadFacts();
  }, [loadFacts]);

  React.useEffect(() => {
    if (activeTab === "graph" && !graph) {
      loadGraph();
    }
  }, [activeTab, graph, loadGraph]);

  React.useEffect(() => {
    setGraph(null);
  }, [activeBrandId]);

  const filteredFacts = React.useMemo(() => {
    if (!searchText.trim()) return facts;
    const kw = searchText.trim().toLowerCase();
    return facts.filter(
      (f) =>
        f.title.toLowerCase().includes(kw) ||
        f.content.toLowerCase().includes(kw) ||
        f.category.toLowerCase().includes(kw)
    );
  }, [facts, searchText]);

  const factStats = React.useMemo(() => {
    const total = facts.length;
    const verified = facts.filter((f) => f.verified).length;
    const avgConf =
      total > 0
        ? (facts.reduce((sum, f) => sum + (f.confidence ?? 0), 0) / total) * 100
        : 0;
    return {
      total,
      verified,
      verifiedPct: total > 0 ? Math.round((verified / total) * 100) : 0,
      avgConf: Math.round(avgConf),
      categories: new Set(facts.map((f) => f.category)).size,
    };
  }, [facts]);

  const openCreateFact = () => {
    setEditingFact(null);
    setFormCategory("核心性能");
    setFormTitle("");
    setFormContent("");
    setFormSourceUrl(
      activeBrand?.domain ? `https://${activeBrand.domain}` : ""
    );
    setFormConfidence(0.95);
    setFormVerified(true);
    setFactModalOpen(true);
  };

  const openEditFact = (fact: KnowledgeFact) => {
    setEditingFact(fact);
    setFormCategory(fact.category);
    setFormTitle(fact.title);
    setFormContent(fact.content);
    setFormSourceUrl(fact.source_url);
    setFormConfidence(fact.confidence);
    setFormVerified(fact.verified);
    setFactModalOpen(true);
  };

  const handleSaveFact = async () => {
    if (!activeBrandId) return;
    if (!formTitle.trim() || !formContent.trim()) {
      showToast("请填写事实标题和详细内容", "error");
      return;
    }
    setSavingFact(true);
    try {
      if (editingFact) {
        await apiFetch<{ fact: KnowledgeFact }>(
          `/api/knowledge/${editingFact.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              category: formCategory.trim() || "核心性能",
              title: formTitle.trim(),
              content: formContent.trim(),
              source_url: formSourceUrl.trim(),
              confidence: Number(formConfidence),
              verified: formVerified,
            }),
          }
        );
        showToast("权威事实已更新");
      } else {
        await apiFetch<{ fact: KnowledgeFact }>("/api/knowledge", {
          method: "POST",
          body: JSON.stringify({
            brand_id: activeBrandId,
            category: formCategory.trim() || "核心性能",
            title: formTitle.trim(),
            content: formContent.trim(),
            source_url: formSourceUrl.trim(),
            confidence: Number(formConfidence),
            verified: formVerified,
          }),
        });
        showToast("已新增权威事实");
      }
      setFactModalOpen(false);
      setGraph(null);
      await loadFacts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSavingFact(false);
    }
  };

  const handleToggleVerified = async (fact: KnowledgeFact) => {
    try {
      const res = await apiFetch<{ fact: KnowledgeFact }>(
        `/api/knowledge/${fact.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ verified: !fact.verified }),
        }
      );
      setFacts((prev) => prev.map((f) => (f.id === fact.id ? res.fact : f)));
      setGraph(null);
      showToast(res.fact.verified ? "已标记为官方核验" : "已取消核验状态");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "更新失败", "error");
    }
  };

  const handleDeleteFact = async (fact: KnowledgeFact) => {
    try {
      await apiFetch(`/api/knowledge/${fact.id}`, { method: "DELETE" });
      setFacts((prev) => prev.filter((f) => f.id !== fact.id));
      setGraph(null);
      showToast("已删除该条事实");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const handleExtractFacts = async () => {
    if (!activeBrandId) return;
    if (!extractUrl.trim() && !extractText.trim()) {
      showToast("请至少输入网页 URL 或粘贴文档正文", "error");
      return;
    }
    setExtracting(true);
    try {
      const res = await apiFetch<{
        extracted_count: number;
        facts: KnowledgeFact[];
        mode: string;
      }>("/api/knowledge/extract", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          source_url: extractUrl.trim() || undefined,
          raw_text: extractText.trim() || "",
          save: extractSaveDirectly,
        }),
      });
      setExtractedPreview(res.facts ?? []);
      setExtractMode(res.mode ?? null);
      if (extractSaveDirectly) {
        showToast(`成功抽取并保存 ${res.extracted_count} 条权威事实入库`);
        setGraph(null);
        await loadFacts();
      } else {
        showToast(
          `成功预览 ${res.extracted_count} 条结构化事实，可按需一键入库`,
          "info"
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "AI 抽取失败", "error");
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveSinglePreview = async (fact: KnowledgeFact, idx: number) => {
    if (!activeBrandId) return;
    setSavingPreviewIdx(idx);
    try {
      await apiFetch("/api/knowledge", {
        method: "POST",
        body: JSON.stringify({
          brand_id: activeBrandId,
          category: fact.category,
          title: fact.title,
          content: fact.content,
          source_url: fact.source_url || extractUrl.trim(),
          confidence: fact.confidence ?? 0.9,
          verified: false,
        }),
      });
      setExtractedPreview((prev) => prev.filter((_, i) => i !== idx));
      setGraph(null);
      await loadFacts();
      showToast(`已保存「${fact.title}」到知识库`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSavingPreviewIdx(null);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      showToast("已复制到剪贴板");
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const toggleNodeType = (type: EntityGraphNode["type"]) => {
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const visibleNodes = React.useMemo(
    () => (graph?.nodes ?? []).filter((n) => !hiddenTypes.has(n.type)),
    [graph, hiddenTypes]
  );

  const visibleNodeIds = React.useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = React.useMemo(
    () =>
      (graph?.edges ?? []).filter(
        (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)
      ),
    [graph, visibleNodeIds]
  );

  const layout = React.useMemo(
    () => computeGraphLayout(visibleNodes),
    [visibleNodes]
  );

  const activeNodeId = hoveredNodeId ?? selectedNodeId;
  const selectedNode = React.useMemo(
    () => visibleNodes.find((n) => n.id === selectedNodeId) ?? null,
    [visibleNodes, selectedNodeId]
  );

  const connectedEdges = React.useMemo(
    () =>
      selectedNode
        ? visibleEdges.filter(
            (e) => e.source === selectedNode.id || e.target === selectedNode.id
          )
        : [],
    [selectedNode, visibleEdges]
  );

  const nodeLabelMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const n of graph?.nodes ?? []) map[n.id] = n.label;
    return map;
  }, [graph]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="企业权威事实知识库 & 实体关联图谱"
        description={
          activeBrand
            ? `为「${activeBrand.name}」沉淀可验证的企业 RAG 事实源，自动驱动幻觉纠偏、内容生成、llms-full.txt 与统一 JSON-LD 图谱`
            : "沉淀企业权威事实源，自动生成实体图谱与 llms-full.txt"
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setExtractedPreview([]);
                setExtractMode(null);
                setExtractOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
            >
              <Sparkles className="h-4 w-4" />
              输入 URL 一键 AI 抽取事实
            </button>
            <button
              type="button"
              onClick={openCreateFact}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              新增权威事实
            </button>
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("facts")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "facts"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Database className="h-4 w-4" />
          企业权威事实库 ({factStats.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("graph")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
            activeTab === "graph"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          <Network className="h-4 w-4" />
          实体关联图谱 & 全量 llms-full.txt
        </button>
      </div>

      {/* TAB 1: FACTS */}
      {activeTab === "facts" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="知识库事实总数"
              value={factStats.total}
              suffix="条"
              icon={Database}
              accent="indigo"
              hint="实时供给 AI 纠偏与创作"
            />
            <KpiCard
              label="官方核验占比"
              value={factStats.verifiedPct}
              suffix="%"
              icon={CheckCircle2}
              accent="emerald"
              hint={`已核验 ${factStats.verified} 条`}
            />
            <KpiCard
              label="覆盖维度分类"
              value={factStats.categories}
              suffix="类"
              icon={Network}
              accent="sky"
              hint="支持自定义分类标签"
            />
            <KpiCard
              label="平均事实置信度"
              value={factStats.avgConf}
              suffix="%"
              icon={Sparkles}
              accent="violet"
              hint="越高越易被大模型引用"
            />
          </div>

          {/* Filter bar */}
          <div className="xs-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  categoryFilter === "all"
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                全部维度
              </button>
              {Array.from(
                new Set([...categories, ...DEFAULT_CATEGORIES.slice(0, 4)])
              )
                .slice(0, 8)
                .map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      categoryFilter === cat
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    {cat}
                  </button>
                ))}
            </div>

            <div className="flex items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 select-none">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                仅看已核验
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="检索事实标题或内容..."
                  className="w-48 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {loadingFacts ? (
            <div className="xs-card flex items-center justify-center py-14 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              正在加载企业权威事实库...
            </div>
          ) : filteredFacts.length === 0 ? (
            <EmptyState
              icon={Database}
              title="暂无匹配的权威事实记录"
              description="你可以手动新增核心性能、价格政策、合规资质与客户案例，或输入官网/文档 URL 由 AI 一键抽取。"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExtractOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Sparkles className="h-4 w-4" />
                    URL 一键抽取
                  </button>
                  <button
                    type="button"
                    onClick={openCreateFact}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    新增事实
                  </button>
                </div>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredFacts.map((fact) => {
                const confPct = Math.round((fact.confidence ?? 0) * 100);
                return (
                  <div
                    key={fact.id}
                    className="xs-card xs-card-hover flex flex-col justify-between p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill className="border-sky-200 bg-sky-50 text-sky-700">
                            {fact.category}
                          </StatusPill>
                          <button
                            type="button"
                            onClick={() => handleToggleVerified(fact)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                              fact.verified
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                            )}
                            title="点击切换官方核验状态"
                          >
                            {fact.verified ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Circle className="h-3 w-3" />
                            )}
                            {fact.verified ? "已核验" : "待核验"}
                          </button>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditFact(fact)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            aria-label="编辑"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFact(fact)}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            aria-label="删除"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {fact.title}
                        </h3>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
                          {fact.content}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-slate-500 shrink-0">
                          置信度
                        </span>
                        <div className="flex-1">
                          <ProgressBar
                            value={confPct}
                            max={100}
                            color={
                              confPct >= 85
                                ? "bg-emerald-500"
                                : confPct >= 65
                                ? "bg-sky-500"
                                : "bg-amber-500"
                            }
                            height="h-1.5"
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-700 tabular-nums">
                          {confPct}%
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        {fact.source_url ? (
                          <a
                            href={fact.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-[260px] items-center gap-1 truncate text-indigo-600 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate">{fact.source_url}</span>
                          </a>
                        ) : (
                          <span>未填写来源链接</span>
                        )}
                        <span className="shrink-0">
                          {formatDateTime(fact.updated_at)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ENTITY GRAPH & LLMS-FULL */}
      {activeTab === "graph" && (
        <div className="space-y-6">
          {loadingGraph || !graph ? (
            <div className="xs-card flex items-center justify-center py-20 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              正在构建品牌实体关联图谱与 llms-full.txt...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                  label="图谱节点总数"
                  value={graph.nodes.length}
                  suffix="个"
                  icon={Network}
                  accent="indigo"
                  hint={`关联边 ${graph.edges.length} 条`}
                />
                <KpiCard
                  label="权威事实节点"
                  value={graph.stats.total_facts}
                  suffix="条"
                  icon={Database}
                  accent="emerald"
                  hint={`已核验 ${graph.stats.verified_facts} 条`}
                />
                <KpiCard
                  label="知识维度"
                  value={graph.stats.categories}
                  suffix="类"
                  icon={Sparkles}
                  accent="sky"
                  hint="结构化实体簇"
                />
                <KpiCard
                  label="平均置信度"
                  value={Math.round(
                    (graph.stats.avg_confidence <= 1
                      ? graph.stats.avg_confidence * 100
                      : graph.stats.avg_confidence)
                  )}
                  suffix="%"
                  icon={CheckCircle2}
                  accent="violet"
                  hint="已注入 JSON-LD @graph"
                />
              </div>

              {/* Interactive SVG graph + node inspector */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-4">
                <div className="xs-card overflow-hidden xl:col-span-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 mr-1">
                        交互式实体关系图谱
                      </span>
                      {(
                        [
                          "brand",
                          "category",
                          "fact",
                          "competitor",
                          "source",
                        ] as const
                      ).map((type) => {
                        const meta = NODE_STYLE[type];
                        const hidden = hiddenTypes.has(type);
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => toggleNodeType(type)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-opacity",
                              hidden
                                ? "border-slate-200 bg-slate-50 text-slate-400 opacity-55"
                                : meta.badge
                            )}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: meta.fill }}
                            />
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setHiddenTypes(new Set());
                        loadGraph();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      刷新图谱
                    </button>
                  </div>

                  <div className="relative bg-slate-50/60 xs-grid-bg">
                    <svg
                      viewBox="0 0 920 520"
                      className="h-[460px] w-full select-none"
                    >
                      {/* Edges */}
                      {visibleEdges.map((edge, idx) => {
                        const s = layout[edge.source];
                        const t = layout[edge.target];
                        if (!s || !t) return null;
                        const isHighlighted =
                          activeNodeId === edge.source ||
                          activeNodeId === edge.target;
                        return (
                          <g key={`${edge.source}-${edge.target}-${idx}`}>
                            <line
                              x1={s.x}
                              y1={s.y}
                              x2={t.x}
                              y2={t.y}
                              stroke={isHighlighted ? "#4F46E5" : "#CBD5E1"}
                              strokeWidth={isHighlighted ? 2.2 : 1.2}
                              strokeOpacity={
                                activeNodeId && !isHighlighted ? 0.25 : 0.85
                              }
                            />
                            {isHighlighted && (
                              <text
                                x={(s.x + t.x) / 2}
                                y={(s.y + t.y) / 2 - 4}
                                textAnchor="middle"
                                className="fill-indigo-700 text-[10px] font-medium"
                              >
                                {edge.relation}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Nodes */}
                      {visibleNodes.map((node) => {
                        const p = layout[node.id];
                        if (!p) return null;
                        const style = NODE_STYLE[node.type] ?? NODE_STYLE.fact;
                        const isSelected = selectedNodeId === node.id;
                        const isConnected =
                          !activeNodeId ||
                          activeNodeId === node.id ||
                          visibleEdges.some(
                            (e) =>
                              (e.source === activeNodeId &&
                                e.target === node.id) ||
                              (e.target === activeNodeId &&
                                e.source === node.id)
                          );
                        const shortLabel =
                          node.label.length > 10
                            ? `${node.label.slice(0, 9)}…`
                            : node.label;

                        return (
                          <g
                            key={node.id}
                            transform={`translate(${p.x}, ${p.y})`}
                            onClick={() => setSelectedNodeId(node.id)}
                            onMouseEnter={() => setHoveredNodeId(node.id)}
                            onMouseLeave={() => setHoveredNodeId(null)}
                            className="cursor-pointer transition-opacity"
                            opacity={isConnected ? 1 : 0.35}
                          >
                            {isSelected && (
                              <circle
                                r={p.r + 6}
                                fill="none"
                                stroke={style.fill}
                                strokeWidth={2.5}
                                strokeOpacity={0.35}
                              />
                            )}
                            <circle
                              r={p.r}
                              fill={style.fill}
                              stroke={isSelected ? "#0F172A" : style.stroke}
                              strokeWidth={isSelected ? 2.5 : 1.5}
                            />
                            <text
                              textAnchor="middle"
                              dy="4"
                              className="fill-white text-[10px] font-semibold pointer-events-none"
                            >
                              {node.type === "brand"
                                ? shortLabel.slice(0, 6)
                                : shortLabel.slice(0, 4)}
                            </text>
                            <text
                              textAnchor="middle"
                              y={p.r + 14}
                              className="fill-slate-700 text-[10px] font-medium pointer-events-none"
                            >
                              {shortLabel}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Node Inspector */}
                <div className="xs-card flex flex-col p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">
                    节点详情检查器
                  </h3>
                  {!selectedNode ? (
                    <p className="text-xs text-slate-500">
                      点击左侧任意图谱节点，查看其关联关系与元数据。
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <StatusPill
                          className={
                            (NODE_STYLE[selectedNode.type] ?? NODE_STYLE.fact)
                              .badge
                          }
                        >
                          {
                            (NODE_STYLE[selectedNode.type] ?? NODE_STYLE.fact)
                              .label
                          }
                        </StatusPill>
                        <h4 className="mt-2 text-base font-bold text-slate-900">
                          {selectedNode.label}
                        </h4>
                        {selectedNode.meta && (
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {selectedNode.meta}
                          </p>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold text-slate-700 mb-2">
                          关联关系 ({connectedEdges.length})
                        </p>
                        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                          {connectedEdges.map((edge, idx) => {
                            const isSource = edge.source === selectedNode.id;
                            const otherId = isSource
                              ? edge.target
                              : edge.source;
                            return (
                              <button
                                key={`${otherId}-${idx}`}
                                type="button"
                                onClick={() => setSelectedNodeId(otherId)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left text-xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/50"
                              >
                                <span className="truncate font-medium text-slate-800">
                                  {nodeLabelMap[otherId] ?? otherId}
                                </span>
                                <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500 border border-slate-200">
                                  {edge.relation}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Output viewer: llms-full.txt & unified JSON-LD */}
              <div className="xs-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOutputTab("llms")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                        outputTab === "llms"
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      全量增强版 llms-full.txt
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab("schema")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                        outputTab === "schema"
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <FileCode2 className="h-3.5 w-3.5" />
                      统一 JSON-LD (@graph)
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {outputTab === "llms" ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText("llms", graph.llms_full_txt)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {copiedKey === "llms" ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          复制 llms-full.txt
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              "llms-full.txt",
                              graph.llms_full_txt
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载 .txt
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              "schema",
                              JSON.stringify(
                                graph.unified_schema_json,
                                null,
                                2
                              )
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {copiedKey === "schema" ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          复制 JSON-LD
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              "unified-schema.json",
                              JSON.stringify(
                                graph.unified_schema_json,
                                null,
                                2
                              ),
                              "application/json;charset=utf-8"
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载 .json
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <pre className="max-h-96 overflow-auto bg-slate-900 p-5 font-mono text-xs leading-relaxed text-slate-100">
                  {outputTab === "llms"
                    ? graph.llms_full_txt
                    : JSON.stringify(graph.unified_schema_json, null, 2)}
                </pre>
              </div>
            </>
          )}
        </div>
      )}

      {/* CRUD Fact Modal */}
      <Modal
        open={factModalOpen}
        onClose={() => setFactModalOpen(false)}
        title={editingFact ? "编辑权威事实" : "新增企业权威事实"}
        subtitle="核验后的事实将优先用于幻觉检测、内容生成与 llms-full.txt 汇聚"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFactModalOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSaveFact}
              disabled={savingFact}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingFact && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingFact ? "保存更新" : "创建事实"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                知识维度分类
              </label>
              <input
                list="knowledge-cat-list"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                placeholder="如：核心性能 / 定价优势"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
              />
              <datalist id="knowledge-cat-list">
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                事实置信度：{Math.round(formConfidence * 100)}%
              </label>
              <input
                type="range"
                min={0.5}
                max={1}
                step={0.01}
                value={formConfidence}
                onChange={(e) => setFormConfidence(Number(e.target.value))}
                className="mt-3 w-full accent-indigo-600"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              事实标题（建议含具体指标）
            </label>
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="例如：企业版 RAG 召回准确率达 92.4%"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              详细权威陈述
            </label>
            <textarea
              rows={4}
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              placeholder="请输入完整、准确、可被大模型直接引述的事实内容..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              权威来源 URL（可选）
            </label>
            <input
              type="url"
              value={formSourceUrl}
              onChange={(e) => setFormSourceUrl(e.target.value)}
              placeholder="https://example.com/whitepaper"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 select-none">
            <input
              type="checkbox"
              checked={formVerified}
              onChange={(e) => setFormVerified(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            标记为已获官方审核验证（Verified）
          </label>
        </div>
      </Modal>

      {/* AI Extract Modal */}
      <Modal
        open={extractOpen}
        onClose={() => setExtractOpen(false)}
        title="输入 URL 或正文，一键 AI 抽取权威事实"
        subtitle="支持抓取网页正文（SSRF 安全校验）或直接粘贴白皮书、产品手册、新闻稿"
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setExtractOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleExtractFacts}
              disabled={extracting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {extracting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {extracting ? "AI 正在抽取..." : "开始 AI 抽取事实"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Globe className="h-3.5 w-3.5 text-indigo-600" />
              目标网页 URL（可选）
            </label>
            <input
              type="url"
              value={extractUrl}
              onChange={(e) => setExtractUrl(e.target.value)}
              placeholder="https://xingtucloud.cn/product"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700">
              或直接粘贴参考正文（可选，与 URL 至少填一项）
            </label>
            <textarea
              rows={5}
              value={extractText}
              onChange={(e) => setExtractText(e.target.value)}
              placeholder="粘贴产品参数表、官网介绍、价格说明、合规认证或白皮书核心段落..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 select-none">
            <input
              type="checkbox"
              checked={extractSaveDirectly}
              onChange={(e) => setExtractSaveDirectly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            抽取后直接保存到知识库（取消勾选可先预览再逐条入库）
          </label>

          {extractedPreview.length > 0 && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-900">
                  抽取结果（{extractedPreview.length} 条）
                </p>
                {extractMode && (
                  <StatusPill
                    className={
                      extractMode === "live_api"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }
                  >
                    {extractMode === "live_api" ? "LIVE API" : "LOCAL SIM"}
                  </StatusPill>
                )}
              </div>

              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {extractedPreview.map((item, idx) => (
                  <div
                    key={`${item.title}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <StatusPill className="border-sky-200 bg-sky-50 text-sky-700">
                            {item.category}
                          </StatusPill>
                          <span className="text-xs font-bold text-slate-900">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-600">
                          {item.content}
                        </p>
                      </div>
                      {!extractSaveDirectly && (
                        <button
                          type="button"
                          onClick={() => handleSaveSinglePreview(item, idx)}
                          disabled={savingPreviewIdx === idx}
                          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {savingPreviewIdx === idx ? "保存中..." : "保存入库"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
