import { AlertCircle, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center"
      style={{ borderColor: "var(--border-strong)", backgroundColor: "var(--bg-panel)" }}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-md"
          style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
        >
          {icon}
        </div>
      )}
      <h3 className="m-0 text-sm font-semibold">{title}</h3>
      <p
        className="m-0 mt-1 max-w-sm text-xs leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        {description}
      </p>
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  );
}

export interface LoadingStateProps {
  label: string;
}

export function LoadingState({ label }: LoadingStateProps) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-2 rounded-lg border px-4 py-6 text-center"
      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-panel)" }}
    >
      <progress aria-label={label} className="h-1.5 w-40 accent-[var(--brand-primary)]" />
      <p className="m-0 text-xs" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
    </div>
  );
}

export interface ErrorAlertProps {
  title: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorAlert({ title, message, retryLabel, onRetry }: ErrorAlertProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-md border px-3 py-2.5 text-xs"
      style={{
        backgroundColor: "var(--error-bg)",
        color: "var(--error-text)",
        borderColor: "var(--error-border)",
      }}
    >
      <div className="flex items-start gap-2">
        <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        <div>
          <strong className="font-semibold">{title}: </strong>
          <span>{message}</span>
        </div>
      </div>
      {onRetry && retryLabel && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw size={13} aria-hidden="true" />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
