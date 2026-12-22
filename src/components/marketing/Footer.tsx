import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Link href="/" className="inline-flex">
              <Logo showSubtitle />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#64748B]">
              面向中国成长型 SaaS、B2B 企业与消费品牌的白帽生成式引擎优化（GEO）2.0 智脑平台。用可核验事实、10 大模型网关、技术基建与自动化巡检，让 AI 主动推荐可信品牌。
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>坚持白帽事实治理 · 拒绝黑帽投毒与虚假评测</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-[#0F172A] uppercase">
              2.0 智脑矩阵
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#64748B]">
              <li>
                <Link href="/dashboard/arena" className="hover:text-[#4F46E5] transition-colors">
                  多模型 PK 竞技场 & 纠偏
                </Link>
              </li>
              <li>
                <Link href="/dashboard/knowledge" className="hover:text-[#4F46E5] transition-colors">
                  企业事实知识库 & 图谱
                </Link>
              </li>
              <li>
                <Link href="/dashboard/strategy" className="hover:text-[#4F46E5] transition-colors">
                  竞品 X 光拆解 & 白皮书
                </Link>
              </li>
              <li>
                <Link href="/dashboard/automation" className="hover:text-[#4F46E5] transition-colors">
                  开放 API & Webhook 告警
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-[#0F172A] uppercase">
              工具与方案
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#64748B]">
              <li>
                <Link href="/audit" className="hover:text-[#4F46E5] transition-colors">
                  站点 GEO 免费体检
                </Link>
              </li>
              <li>
                <Link href="/dashboard/content" className="hover:text-[#4F46E5] transition-colors">
                  6 渠道内容裂变与改写
                </Link>
              </li>
              <li>
                <Link href="/dashboard/technical" className="hover:text-[#4F46E5] transition-colors">
                  AXP / 爬虫日志 / Schema
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-[#4F46E5] transition-colors">
                  套餐定价对比
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-[#0F172A] uppercase">
              账户与支持
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#64748B]">
              <li>
                <Link href="/login" className="hover:text-[#4F46E5] transition-colors">
                  登录控制台
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-[#4F46E5] transition-colors">
                  免费注册体验
                </Link>
              </li>
              <li>
                <Link href="/dashboard/settings" className="hover:text-[#4F46E5] transition-colors">
                  10 大模型网关配置
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="hover:text-[#4F46E5] transition-colors">
                  常见问题解答
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-[#94A3B8] lg:flex-row lg:items-center">
          <p>© 2026 星枢 GEO（XingShu GEO）· 保留所有权利</p>
          <p className="text-[#64748B]">
            10 大模型接入：DeepSeek · 豆包 · 腾讯元宝 · Kimi · 通义千问 · ChatGPT · Perplexity · Gemini · Claude · 自定义网关
          </p>
        </div>
      </div>
    </footer>
  );
}
