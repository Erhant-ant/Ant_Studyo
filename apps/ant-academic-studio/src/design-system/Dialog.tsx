import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export interface DialogContentProps {
  title: string;
  description?: string;
  closeLabel: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function DialogContent({
  title,
  description,
  closeLabel,
  maxWidthClass = "max-w-lg",
  children,
}: DialogContentProps) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay
        className="fixed inset-0 z-40"
        style={{ backgroundColor: "var(--bg-overlay)" }}
      />
      <RadixDialog.Content
        className={`fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border p-5 ${maxWidthClass}`}
        style={{
          backgroundColor: "var(--bg-surface)",
          color: "var(--text-primary)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-dialog)",
        }}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <RadixDialog.Title className="m-0 text-base font-semibold tracking-tight">
              {title}
            </RadixDialog.Title>
            {description && (
              <RadixDialog.Description
                className="m-0 mt-1 text-xs leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                {description}
              </RadixDialog.Description>
            )}
          </div>
          <RadixDialog.Close asChild>
            <button
              type="button"
              aria-label={closeLabel}
              className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md border cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </RadixDialog.Close>
        </div>
        {children}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
