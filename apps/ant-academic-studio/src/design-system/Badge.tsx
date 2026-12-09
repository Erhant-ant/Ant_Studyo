import type { ReactNode } from "react";

export type BadgeVariant = "neutral" | "brand" | "human" | "ai" | "mixed" | "uncertain" | "danger";

export interface BadgeProps {
  variant?: BadgeVariant;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

const BADGE_STYLES: Record<BadgeVariant, React.CSSProperties> = {
  neutral: {
    backgroundColor: "var(--bg-subtle)",
    color: "var(--text-secondary)",
    borderColor: "var(--border-subtle)",
    borderStyle: "solid",
  },
  brand: {
    backgroundColor: "var(--bg-accent-soft)",
    color: "var(--text-accent)",
    borderColor: "var(--border-subtle)",
    borderStyle: "solid",
  },
  human: {
    backgroundColor: "var(--signal-human-2)",
    color: "var(--signal-human-text)",
    borderColor: "var(--signal-human-border)",
    borderStyle: "solid",
  },
  ai: {
    backgroundColor: "var(--signal-ai-2)",
    color: "var(--signal-ai-text)",
    borderColor: "var(--signal-ai-border)",
    borderStyle: "dashed",
  },
  mixed: {
    backgroundColor: "var(--signal-mixed-bg)",
    color: "var(--signal-mixed-text)",
    borderColor: "var(--signal-mixed-border)",
    borderStyle: "double",
  },
  uncertain: {
    backgroundColor: "var(--signal-uncertain-bg)",
    color: "var(--signal-uncertain-text)",
    borderColor: "var(--signal-uncertain-border)",
    borderStyle: "dotted",
  },
  danger: {
    backgroundColor: "var(--error-bg)",
    color: "var(--error-text)",
    borderColor: "var(--error-border)",
    borderStyle: "solid",
  },
};

export function Badge({ variant = "neutral", icon, children, className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium leading-tight ${className}`}
      style={BADGE_STYLES[variant]}
    >
      {icon && (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
