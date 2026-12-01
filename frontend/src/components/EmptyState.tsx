import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/motion/button/base";

interface EmptyStateProps {
  Icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#23304A] bg-[#141E30] px-6 py-12 text-center shadow-[0_1px_2px_rgba(2,6,23,0.45)]">
      <div className="flex size-10 items-center justify-center rounded-full bg-[#1E293B] text-[#94A3B8] ring-1 ring-[#334566]">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <h2 className="mt-3 text-sm font-semibold text-[#F1F5F9]">{title}</h2>
      <p className="mt-1 max-w-md text-xs leading-5 text-[#94A3B8]">{description}</p>
      {actionLabel && onAction && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAction}
          className="mt-4 h-8 rounded-[8px] border border-[#334566] bg-[#0E1626] px-3 text-xs font-medium text-[#E2E8F0] hover:border-[#475569] hover:bg-[#1A2740]"
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
