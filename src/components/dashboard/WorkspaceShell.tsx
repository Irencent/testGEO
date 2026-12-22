"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Radar,
  Globe2,
  FilePenLine,
  Wrench,
  CreditCard,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  Plus,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Building2,
  Sparkles,
  Check,
  Rocket,
  Swords,
  Compass,
  BookOpenCheck,
  Workflow,
} from "lucide-react";
import { useDashboard } from "./DashboardContext";
import { PLAN_BADGE_STYLES, PLAN_SHORT_LABELS } from "./constants";
import { ProgressBar } from "./ui";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badge?: string;
};

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "核心监测",
    items: [
      { href: "/dashboard", label: "总览驾驶舱", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/monitor", label: "AI搜索监测", icon: Radar },
      { href: "/dashboard/citations", label: "竞品与信源", icon: Globe2 },
    ],
  },
  {
    title: "AI智脑诊断",
    items: [
      { href: "/dashboard/arena", label: "多模型PK竞技场", icon: Swords, badge: "2.0" },
      { href: "/dashboard/strategy", label: "战略拆解与报告", icon: Compass, badge: "2.0" },
      { href: "/dashboard/knowledge", label: "企业事实知识库", icon: BookOpenCheck, badge: "2.0" },
    ],
  },
  {
    title: "创作与技术基建",
    items: [
      { href: "/dashboard/content", label: "GEO内容工厂", icon: FilePenLine },
      { href: "/dashboard/technical", label: "技术GEO工作室", icon: Wrench },
    ],
  },
  {
    title: "自动化与商业化",
    items: [
      { href: "/dashboard/automation", label: "自动化与开放API", icon: Workflow, badge: "2.0" },
      { href: "/dashboard/billing", label: "套餐与账单", icon: CreditCard },
      { href: "/dashboard/settings", label: "模型网关设置", icon: Settings },
    ],
  },
];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    subscription,
    brands,
    activeBrand,
    authLoading,
    brandsLoading,
    setActiveBrandId,
    openNewBrandModal,
    handleLogout,
  } = useDashboard();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [brandMenuOpen, setBrandMenuOpen] = React.useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setBrandMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isBrandIndependentPage =
    pathname.startsWith("/dashboard/billing") ||
    pathname.startsWith("/dashboard/settings") ||
    pathname.startsWith("/dashboard/technical");

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200 animate-pulse">
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-slate-600">
            正在进入星枢 GEO 工作台...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const planCode = subscription?.plan_code ?? "free";
  const probesUsed = subscription?.probes_used ?? 0;
  const probeLimit = subscription?.probe_limit ?? 20;
  const probePct = probeLimit > 0 ? Math.min(100, (probesUsed / probeLimit) * 100) : 0;

  const isNavActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-slate-100 px-4",
          !isMobile && collapsed ? "justify-center px-2" : "justify-between"
        )}
      >
        <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          {(isMobile || !collapsed) && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold tracking-tight text-slate-900">
                  星枢 GEO
                </span>
                <span className="rounded bg-indigo-50 px-1 py-0.5 text-[10px] font-semibold text-indigo-600">
                  2.0
                </span>
              </div>
              <p className="truncate text-[10px] text-slate-400">
                AI 智脑增长工作台
              </p>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="关闭菜单"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          !collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="收起侧边栏"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-0.5">
            {(isMobile || !collapsed) && (
              <p className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                {group.title}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={!isMobile && collapsed ? item.label : undefined}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all",
                    !isMobile && collapsed && "justify-center px-2",
                    active
                      ? "bg-indigo-50 text-indigo-700 shadow-[inset_0_0_0_1px_rgba(79,70,229,0.14)]"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active
                        ? "text-indigo-600"
                        : "text-slate-400 group-hover:text-slate-700"
                    )}
                  />
                  {(isMobile || !collapsed) && (
                    <>
                      <span className="truncate flex-1">{item.label}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            "rounded px-1 py-0.5 text-[9px] font-semibold leading-none",
                            active
                              ? "bg-indigo-600 text-white"
                              : "bg-indigo-50 text-indigo-600"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-slate-100 p-3 space-y-2.5">
        {!isMobile && collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="flex w-full items-center justify-center rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="展开侧边栏"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">本月探测额度</span>
                <span className="tabular-nums text-slate-500">
                  {probesUsed}/{probeLimit}
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={probesUsed}
                  max={probeLimit}
                  height="h-1.5"
                  color={
                    probePct >= 90
                      ? "bg-rose-500"
                      : probePct >= 70
                      ? "bg-amber-500"
                      : "bg-indigo-600"
                  }
                />
              </div>
              <Link
                href="/dashboard/billing"
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-indigo-600 border border-indigo-100 hover:bg-indigo-50 transition-colors"
              >
                {planCode === "free" ? "升级解锁 7 大引擎" : "管理套餐与额度"}
              </Link>
            </div>
            <div className="flex items-center gap-2.5 px-1.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                {(user.name || user.email).slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user.name || user.email}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {user.company || user.email}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print sticky top-0 hidden h-screen shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block",
          collapsed ? "w-[72px]" : "w-60"
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="打开导航"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Brand Switcher */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setBrandMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <Building2 className="h-4 w-4 text-indigo-600 shrink-0" />
                <span className="max-w-[140px] truncate sm:max-w-[200px]">
                  {activeBrand ? activeBrand.name : brandsLoading ? "加载中..." : "尚未创建品牌"}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </button>

              {brandMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-medium text-slate-400">
                    切换监测品牌（{brands.length}）
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1">
                    {brands.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-slate-400">
                        暂无品牌，点击下方按钮立即创建
                      </p>
                    ) : (
                      brands.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setActiveBrandId(b.id);
                            setBrandMenuOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50",
                            b.id === activeBrand?.id
                              ? "bg-indigo-50/70 text-indigo-700 font-semibold"
                              : "text-slate-700"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{b.name}</p>
                            <p className="truncate text-[11px] font-normal text-slate-400">
                              {b.domain || b.industry || "未填域名"}
                            </p>
                          </div>
                          {b.id === activeBrand?.id && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          )}
                        </button>
                      ))
                    )}
                  </div>
                  <div className="border-t border-slate-100 p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBrandMenuOpen(false);
                        openNewBrandModal();
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      新建品牌
                    </button>
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/dashboard/billing"
              className={cn(
                "hidden sm:inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-85",
                PLAN_BADGE_STYLES[planCode]
              )}
            >
              {PLAN_SHORT_LABELS[planCode]}
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Compact quota bar */}
            <Link
              href="/dashboard/billing"
              className="hidden md:flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs hover:border-indigo-200 hover:bg-indigo-50/40 transition-colors"
              title="查看订阅与配额详情"
            >
              <span className="text-slate-500">探测额度</span>
              <div className="w-20">
                <ProgressBar
                  value={probesUsed}
                  max={probeLimit}
                  height="h-1.5"
                  color={
                    probePct >= 90
                      ? "bg-rose-500"
                      : probePct >= 70
                      ? "bg-amber-500"
                      : "bg-indigo-600"
                  }
                />
              </div>
              <span className="font-semibold text-slate-800 tabular-nums">
                {probesUsed}/{probeLimit}
              </span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">返回官网</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              title="退出登录"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1440px]">
            {!brandsLoading && brands.length === 0 && !isBrandIndependentPage ? (
              <div className="xs-card mx-auto mt-8 max-w-xl p-8 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-lg shadow-indigo-200">
                  <Rocket className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  欢迎使用星枢 GEO 工作台
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  只需 1 步创建你的首个品牌档案，即可立即开启 7 大 AI 搜索引擎可见度监测、竞品声量对比与 GEO 内容生成。
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={openNewBrandModal}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    创建首个品牌档案
                  </button>
                  <Link
                    href="/dashboard/technical"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    先做免费站点体检
                  </Link>
                </div>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
