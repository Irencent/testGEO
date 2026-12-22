import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  tone?: "light" | "dark";
}

export function Logo({
  className,
  size = "md",
  showSubtitle = false,
  tone = "light",
}: LogoProps) {
  const iconDim = size === "sm" ? 28 : size === "lg" ? 38 : 32;
  const titleCls =
    size === "sm"
      ? "text-[15px]"
      : size === "lg"
      ? "text-[20px]"
      : "text-[17px]";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="xs-logo-grad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="65%" stopColor="#4338CA" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill="url(#xs-logo-grad)" />
        {/* Orbital hub lines */}
        <circle cx="18" cy="18" r="10.5" stroke="white" strokeOpacity="0.24" strokeWidth="1.2" strokeDasharray="2.5 2.5" />
        <path
          d="M18 8.5L18 27.5M9.5 18L26.5 18"
          stroke="white"
          strokeOpacity="0.32"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        {/* Four-point star hub */}
        <path
          d="M18 9.2L20.1 15.9L26.8 18L20.1 20.1L18 26.8L15.9 20.1L9.2 18L15.9 15.9L18 9.2Z"
          fill="white"
        />
        {/* Satellite signal nodes */}
        <circle cx="25.5" cy="10.5" r="2.1" fill="#38BDF8" stroke="#4F46E5" strokeWidth="0.9" />
        <circle cx="10.5" cy="25.5" r="1.8" fill="#34D399" stroke="#4338CA" strokeWidth="0.9" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="inline-flex items-baseline gap-1.5">
          <span
            className={cn(
              "font-bold tracking-tight",
              titleCls,
              tone === "dark" ? "text-white" : "text-[#0F172A]"
            )}
          >
            星枢
          </span>
          <span
            className={cn(
              "inline-flex items-center rounded-[5px] px-1.5 py-[2px] text-[11px] font-semibold tracking-wide",
              tone === "dark"
                ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-400/30"
                : "bg-[#EEF2FF] text-[#4F46E5] ring-1 ring-inset ring-indigo-200/70"
            )}
          >
            GEO
          </span>
        </span>
        {showSubtitle && (
          <span
            className={cn(
              "mt-1 text-[10px] font-medium tracking-wider uppercase",
              tone === "dark" ? "text-slate-400" : "text-[#64748B]"
            )}
          >
            XingShu GEO
          </span>
        )}
      </span>
    </span>
  );
}
