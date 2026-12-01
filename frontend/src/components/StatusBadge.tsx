import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EvaluationStatus } from "@/types/recon";

interface StatusBadgeProps {
  status: EvaluationStatus;
  className?: string;
}

const STATUS_META: Record<
  EvaluationStatus,
  {
    label: string;
    classes: string;
    dotClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  allowed: {
    label: "Allowed",
    classes: "bg-[#10B981]/12 text-[#34D399] border border-[#10B981]/30",
    dotClass: "bg-[#10B981]",
    Icon: CheckCircle2,
  },
  warning: {
    label: "Warning",
    classes: "bg-[#F59E0B]/12 text-[#FBBF24] border border-[#F59E0B]/30",
    dotClass: "bg-[#F59E0B]",
    Icon: AlertTriangle,
  },
  needs_approval: {
    label: "Needs approval",
    classes: "bg-[#F59E0B]/12 text-[#FBBF24] border border-[#F59E0B]/30",
    dotClass: "bg-[#F59E0B]",
    Icon: Clock,
  },
  blocked: {
    label: "Blocked",
    classes: "bg-[#F43F5E]/12 text-[#FB7185] border border-[#F43F5E]/30",
    dotClass: "bg-[#F43F5E]",
    Icon: ShieldAlert,
  },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const { label, classes, dotClass, Icon } = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium leading-4 whitespace-nowrap",
        classes,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden="true" />
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function RiskBadge({ risk }: { risk: string }) {
  const normalized = risk.toLowerCase();
  const styles =
    normalized === "critical" || normalized === "high"
      ? "bg-[#F43F5E]/12 text-[#FB7185] border-[#F43F5E]/30"
      : normalized === "medium"
        ? "bg-[#F59E0B]/12 text-[#FBBF24] border-[#F59E0B]/30"
        : "bg-[#1E293B] text-[#CBD5E1] border-[#334566]";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
        styles,
      )}
    >
      {normalized}
    </span>
  );
}
