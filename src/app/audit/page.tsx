import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { Navbar } from "@/components/marketing/Navbar";
import { Footer } from "@/components/marketing/Footer";
import { AuditClient } from "@/components/marketing/AuditClient";

export const metadata: Metadata = {
  title: "免费站点 GEO 体检 · 星枢 GEO",
  description:
    "免登录检测网站 AI 爬虫放行策略、llms.txt 规范、语义 HTML 结构、JSON-LD Schema 与 E-E-A-T 引用准备度，并自动生成起始版 llms.txt。",
};

function AuditFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="inline-flex items-center gap-2 text-sm text-[#64748B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />
        <span>正在加载体检工具...</span>
      </div>
    </div>
  );
}

export default function AuditPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<AuditFallback />}>
          <AuditClient />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
