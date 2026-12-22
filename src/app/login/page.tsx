import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { AuthForm } from "@/components/marketing/AuthForm";

export const metadata: Metadata = {
  title: "登录 · 星枢 GEO",
  description: "登录星枢 GEO 控制台，监测品牌在 7 大主流 AI 引擎中的能见度与竞品声量。",
};

function AuthFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
      <Loader2 className="h-5 w-5 animate-spin text-[#4F46E5]" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthFallback />}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
