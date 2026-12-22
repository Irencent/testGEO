import type { Metadata } from "next";
import { Navbar } from "@/components/marketing/Navbar";
import { Footer } from "@/components/marketing/Footer";
import { PricingClient } from "@/components/marketing/PricingClient";

export const metadata: Metadata = {
  title: "定价方案 · 星枢 GEO",
  description:
    "透明公开的星枢 GEO SaaS 订阅方案：免费体验版 ¥0、专业增长版 ¥299/月（年付 ¥2,990）、企业旗舰版 ¥999/月（年付 ¥9,990）。",
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <Navbar />
      <main className="flex-1">
        <PricingClient />
      </main>
      <Footer />
    </div>
  );
}
