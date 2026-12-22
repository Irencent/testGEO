"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import type { Brand, Subscription, User } from "@/types/geo";
import { apiFetch, DashboardApiError } from "./api";
import { UpgradeModal } from "./UpgradeModal";
import { BrandModal } from "./BrandModal";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "info";
interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface DashboardContextValue {
  user: User | null;
  subscription: Subscription | null;
  brands: Brand[];
  activeBrandId: string | null;
  activeBrand: Brand | null;
  authLoading: boolean;
  brandsLoading: boolean;
  setActiveBrandId: (id: string) => void;
  refreshAuth: () => Promise<void>;
  refreshBrands: (preferBrandId?: string) => Promise<void>;
  setSubscriptionState: (sub: Subscription) => void;
  openUpgradeModal: (reason?: string) => void;
  openNewBrandModal: () => void;
  openEditBrandModal: (brand: Brand) => void;
  showToast: (message: string, type?: ToastType) => void;
  handleLogout: () => Promise<void>;
}

const DashboardContext = React.createContext<DashboardContextValue | null>(
  null
);

const ACTIVE_BRAND_STORAGE_KEY = "xingshu_active_brand_id";

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<User | null>(null);
  const [subscription, setSubscription] = React.useState<Subscription | null>(
    null
  );
  const [brands, setBrands] = React.useState<Brand[]>([]);
  const [activeBrandId, setActiveBrandIdState] = React.useState<string | null>(
    null
  );
  const [authLoading, setAuthLoading] = React.useState(true);
  const [brandsLoading, setBrandsLoading] = React.useState(true);

  const [upgradeOpen, setUpgradeOpen] = React.useState(false);
  const [upgradeReason, setUpgradeReason] = React.useState<string | undefined>(
    undefined
  );

  const [brandModalOpen, setBrandModalOpen] = React.useState(false);
  const [brandModalMode, setBrandModalMode] = React.useState<"create" | "edit">(
    "create"
  );
  const [editingBrand, setEditingBrand] = React.useState<Brand | null>(null);

  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const toastSeq = React.useRef(1);

  const showToast = React.useCallback(
    (message: string, type: ToastType = "success") => {
      const id = toastSeq.current++;
      setToasts((prev) => [...prev, { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const setActiveBrandId = React.useCallback((id: string) => {
    setActiveBrandIdState(id);
    try {
      localStorage.setItem(ACTIVE_BRAND_STORAGE_KEY, id);
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshAuth = React.useCallback(async () => {
    try {
      const data = await apiFetch<{ user: User; subscription: Subscription }>(
        "/api/auth/me"
      );
      setUser(data.user);
      setSubscription(data.subscription);
    } catch (err) {
      if (err instanceof DashboardApiError && err.status === 401) {
        setUser(null);
        setSubscription(null);
        router.replace("/login");
      }
    } finally {
      setAuthLoading(false);
    }
  }, [router]);

  const refreshBrands = React.useCallback(
    async (preferBrandId?: string) => {
      setBrandsLoading(true);
      try {
        const data = await apiFetch<{ brands: Brand[] }>("/api/brands");
        const list = data.brands ?? [];
        setBrands(list);
        if (list.length === 0) {
          setActiveBrandIdState(null);
          return;
        }
        let saved: string | null = null;
        try {
          saved = localStorage.getItem(ACTIVE_BRAND_STORAGE_KEY);
        } catch {
          saved = null;
        }
        const preferred =
          preferBrandId && list.some((b) => b.id === preferBrandId)
            ? preferBrandId
            : saved && list.some((b) => b.id === saved)
            ? saved
            : list[0].id;
        setActiveBrandId(preferred);
      } catch (err) {
        if (err instanceof DashboardApiError && err.status === 401) {
          router.replace("/login");
        }
      } finally {
        setBrandsLoading(false);
      }
    },
    [router, setActiveBrandId]
  );

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiFetch<{ user: User; subscription: Subscription }>(
          "/api/auth/me"
        );
        if (!active) return;
        setUser(data.user);
        setSubscription(data.subscription);
        setAuthLoading(false);
        await refreshBrands();
      } catch (err) {
        if (!active) return;
        setAuthLoading(false);
        setBrandsLoading(false);
        if (err instanceof DashboardApiError && err.status === 401) {
          router.replace("/login");
        } else {
          router.replace("/login");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [router, refreshBrands]);

  const activeBrand = React.useMemo(
    () => brands.find((b) => b.id === activeBrandId) ?? brands[0] ?? null,
    [brands, activeBrandId]
  );

  const openUpgradeModal = React.useCallback((reason?: string) => {
    setUpgradeReason(reason);
    setUpgradeOpen(true);
  }, []);

  const openNewBrandModal = React.useCallback(() => {
    setBrandModalMode("create");
    setEditingBrand(null);
    setBrandModalOpen(true);
  }, []);

  const openEditBrandModal = React.useCallback((brand: Brand) => {
    setBrandModalMode("edit");
    setEditingBrand(brand);
    setBrandModalOpen(true);
  }, []);

  const handleBrandSaved = React.useCallback(
    (saved: Brand) => {
      setBrands((prev) => {
        const exists = prev.some((b) => b.id === saved.id);
        if (exists) {
          return prev.map((b) => (b.id === saved.id ? saved : b));
        }
        return [saved, ...prev];
      });
      setActiveBrandId(saved.id);
      showToast(
        brandModalMode === "edit" ? "品牌档案已更新" : `已创建品牌「${saved.name}」`
      );
    },
    [brandModalMode, setActiveBrandId, showToast]
  );

  const handleLogout = React.useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setUser(null);
    setSubscription(null);
    router.replace("/login");
  }, [router]);

  const value: DashboardContextValue = {
    user,
    subscription,
    brands,
    activeBrandId: activeBrand?.id ?? null,
    activeBrand,
    authLoading,
    brandsLoading,
    setActiveBrandId,
    refreshAuth,
    refreshBrands,
    setSubscriptionState: setSubscription,
    openUpgradeModal,
    openNewBrandModal,
    openEditBrandModal,
    showToast,
    handleLogout,
  };

  return (
    <DashboardContext.Provider value={value}>
      {children}

      <UpgradeModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        reason={upgradeReason}
        currentPlanCode={subscription?.plan_code ?? "free"}
      />

      <BrandModal
        open={brandModalOpen}
        onClose={() => setBrandModalOpen(false)}
        mode={brandModalMode}
        initialBrand={editingBrand}
        onSaved={handleBrandSaved}
      />

      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 no-print pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex items-center gap-2.5 rounded-xl border bg-white px-4 py-2.5 text-sm shadow-lg transition-all",
              t.type === "success" && "border-emerald-200 text-slate-900",
              t.type === "error" && "border-rose-200 text-rose-800",
              t.type === "info" && "border-sky-200 text-slate-900"
            )}
          >
            {t.type === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            {t.type === "error" && (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            {t.type === "info" && (
              <Info className="h-4 w-4 shrink-0 text-sky-600" />
            )}
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== t.id))
              }
              className="ml-1 text-slate-400 hover:text-slate-700"
              aria-label="关闭提示"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = React.useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useDashboard must be used within DashboardProvider");
  }
  return ctx;
}
