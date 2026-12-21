import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "星枢 GEO · 生成式引擎优化与 AI 可见度增长平台",
  description:
    "帮助中国品牌在 DeepSeek、豆包、腾讯元宝、Kimi、通义千问、ChatGPT、Perplexity 等生成式引擎中实现品牌提及、首推占位、信源引用与内容结构化优化。",
  keywords: [
    "GEO",
    "生成式引擎优化",
    "AI搜索优化",
    "DeepSeek优化",
    "豆包优化",
    "AI可见度监测",
    "星枢GEO",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
