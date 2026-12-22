"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowRight, LayoutDashboard } from "lucide-react";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";

interface AuthState {
  checked: boolean;
  loggedIn: boolean;
  userName?: string;
}

const NAV_LINKS = [
  { href: "/#matrix-2", label: "2.0 智脑" },
  { href: "/#capabilities", label: "核心功能" },
  { href: "/audit", label: "免费 GEO 体检" },
  { href: "/pricing", label: "定价方案" },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [auth, setAuth] = useState<AuthState>({ checked: false, loggedIn: false });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json().catch(() => null);
          setAuth({
            checked: true,
            loggedIn: true,
            userName: data?.user?.name || data?.user?.email,
          });
        } else {
          setAuth({ checked: true, loggedIn: false });
        }
      })
      .catch(() => {
        if (!cancelled) setAuth({ checked: true, loggedIn: false });
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-200",
        scrolled
          ? "bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
          : "bg-[#F8FAFC]/80 backdrop-blur-sm border-b border-transparent"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg">
          <Logo />
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="主导航">
          {NAV_LINKS.map((item) => {
            const active =
              !item.href.startsWith("/#") && pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#EEF2FF] text-[#4F46E5]"
                    : "text-[#475569] hover:text-[#0F172A] hover:bg-slate-100/80"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          {auth.loggedIn ? (
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-sm font-medium text-white shadow-sm shadow-indigo-500/20 transition-all hover:bg-[#4338CA]"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>进入控制台</span>
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-xl px-3.5 text-sm font-medium text-[#475569] transition-colors hover:bg-slate-100 hover:text-[#0F172A]"
              >
                登录
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#0F172A] px-4 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#4F46E5]"
              >
                <span>免费开始</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 md:hidden cursor-pointer"
          aria-label="切换导航菜单"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-slate-50"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            {auth.loggedIn ? (
              <Link
                href="/dashboard"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#4F46E5] text-sm font-medium text-white"
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>进入控制台</span>
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-medium text-[#0F172A]"
                >
                  登录账户
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] text-sm font-medium text-white"
                >
                  <span>免费注册开始</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
