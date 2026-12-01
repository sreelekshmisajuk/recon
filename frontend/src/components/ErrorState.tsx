import { AlertCircle, RefreshCw } from "lucide-react";
import {
  Alert,
  AlertAction,
  AlertContent,
  AlertDescription,
  AlertIcon,
  AlertTitle,
} from "@/components/motion/alert";
import { Button } from "@/components/motion/button/base";

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry: () => void;
  isRetrying?: boolean;
}

export function ErrorState({
  title = "Unable to load data from Recon",
  description = "Check that the backend API is running and reachable.",
  onRetry,
  isRetrying = false,
}: ErrorStateProps) {
  return (
    <Alert
      variant="warning"
      className="rounded-[10px] border border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FBBF24] shadow-[0_1px_2px_rgba(2,6,23,0.35)]"
    >
      <AlertIcon>
        <AlertCircle className="size-4 text-[#FBBF24]" />
      </AlertIcon>
      <AlertContent>
        <AlertTitle className="text-sm font-semibold text-[#F8FAFC]">{title}</AlertTitle>
        <AlertDescription className="text-xs text-[#CBD5E1]">{description}</AlertDescription>
        <AlertAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={isRetrying}
            className="h-8 rounded-[8px] border border-[#334566] bg-[#0E1626] px-3 text-xs font-medium text-[#F1F5F9] hover:border-[#475569] hover:bg-[#1A2740]"
          >
            <RefreshCw className={isRetrying ? "size-3 animate-spin" : "size-3"} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </AlertAction>
      </AlertContent>
    </Alert>
  );
}
