import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { CARD_TARGET_CLASS, Card } from "@/components/motion/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: number;
  Icon: LucideIcon;
  iconColorClass: string;
  iconBgClass?: string;
  accentBarClass?: string;
  onClick?: () => void;
  hint?: string;
}

export function StatCard({
  label,
  value,
  Icon,
  iconColorClass,
  iconBgClass = "bg-[#3B82F6]/15",
  accentBarClass = "bg-[#3B82F6]",
  onClick,
  hint,
}: StatCardProps) {
  return (
    <Card
      size="compact"
      interactive={Boolean(onClick)}
      className={cn(
        "group relative gap-2.5 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] px-5 py-4 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)] transition-colors duration-150",
        onClick
          ? "hover:border-[#3B82F6]/50 hover:bg-[#182338]"
          : "hover:border-[#334566]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-[2px] opacity-85", accentBarClass)}
      />

      {onClick && (
        <button
          type="button"
          onClick={onClick}
          aria-label={hint ? `${label}: ${value}. ${hint}` : `${label}: ${value}`}
          className={cn(
            CARD_TARGET_CLASS,
            "cursor-pointer rounded-[12px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]",
          )}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#94A3B8] transition-colors group-hover:text-[#CBD5E1]">
          {label}
        </span>
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-[8px] ring-1 ring-white/5",
            iconBgClass,
          )}
          aria-hidden="true"
        >
          <Icon className={cn("size-3.5", iconColorClass)} />
        </span>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="text-[28px] leading-[34px] font-semibold tracking-tight tabular-nums text-[#F8FAFC]">
          {value}
        </div>
        {hint && onClick && (
          <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#64748B] transition-colors group-hover:text-[#60A5FA]">
            <span>{hint}</span>
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </span>
        )}
      </div>
    </Card>
  );
}
