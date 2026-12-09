import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorCode: string;
}

/**
 * Local-first top-level React ErrorBoundary (Phase 10).
 * Captures unexpected UI faults cleanly without exposing raw user manuscript text in logs.
 */
export class WorkspaceErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    errorCode: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    // Keep only error class name — never serialize user manuscript prose into crash UI/logs
    return {
      hasError: true,
      errorCode: error.name || "RenderError",
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Privacy-safe diagnostic log: error class & component stack only (zero manuscript content)
    console.error("[AntAcademicStudio] UI recovery boundary caught:", {
      name: error.name,
      componentStackLines: (info.componentStack ?? "").split("\n").slice(0, 4),
    });
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorCode: "" });
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn = typeof document !== "undefined" && document.documentElement.lang === "en";
    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center p-6"
        style={{
          backgroundColor: "var(--bg-app, #f7f9f8)",
          color: "var(--text-primary, #182522)",
        }}
      >
        <div
          className="w-full max-w-md space-y-3 rounded-lg border p-6"
          style={{
            backgroundColor: "var(--bg-surface, #ffffff)",
            borderColor: "var(--error-border, #dc2626)",
          }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle
              size={18}
              aria-hidden="true"
              style={{ color: "var(--error-text, #b91c1c)" }}
            />
            <span>
              {isEn
                ? "Workspace recovered from an unexpected UI error"
                : "Çalışma alanı beklenmeyen bir arayüz hatasından kurtarıldı"}
            </span>
          </div>
          <p
            className="m-0 text-xs leading-relaxed"
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {isEn
              ? "Your local SQLite documents remain safe on disk. Reload the workspace to continue."
              : "Yerel SQLite belgeleriniz diskte güvendedir. Devam etmek için çalışma alanını yenileyin."}
          </p>
          <div className="flex items-center justify-between pt-2">
            <code className="text-[11px]">{this.state.errorCode}</code>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: "var(--brand-primary, #087f5b)",
                color: "var(--brand-on-primary, #ffffff)",
                borderColor: "var(--brand-primary, #087f5b)",
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              {isEn ? "Reload Workspace" : "Çalışma Alanını Yenile"}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
