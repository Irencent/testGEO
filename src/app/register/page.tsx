import { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { AuthForm } from "@/components/marketing/AuthForm";

export const metadata: Metadata = {
  title: "免费注册 · 星枢 GEO",
  description: "免费注册星枢 GEO 账户，开启多引擎 AI 可见度监测与白帽 GEO 优化。",
};

function AuthFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
      <Loader2 className="h-5 w-5 animate-spin text-[#4F46E5]" />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<AuthFallback />}>
      <AuthForm mode="register" />
    </Suspense>
  );
}
