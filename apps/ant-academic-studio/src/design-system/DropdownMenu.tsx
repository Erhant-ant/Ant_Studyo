import * as RadixMenu from "@radix-ui/react-dropdown-menu";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

export const DropdownMenu = RadixMenu.Root;
export const DropdownMenuTrigger = RadixMenu.Trigger;

export function DropdownMenuContent({
  className = "",
  align = "end",
  sideOffset = 6,
  ...props
}: ComponentPropsWithoutRef<typeof RadixMenu.Content>) {
  return (
    <RadixMenu.Portal>
      <RadixMenu.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={`z-50 min-w-48 rounded-md border p-1 ${className}`}
        style={{
          backgroundColor: "var(--bg-surface)",
          color: "var(--text-primary)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        {...props}
      />
    </RadixMenu.Portal>
  );
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return (
    <RadixMenu.Label
      className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider"
      style={{ color: "var(--text-secondary)" }}
    >
      {children}
    </RadixMenu.Label>
  );
}

export function DropdownMenuSeparator() {
  return (
    <RadixMenu.Separator
      className="my-1 h-px"
      style={{ backgroundColor: "var(--border-subtle)" }}
    />
  );
}

export interface DropdownMenuItemProps extends ComponentPropsWithoutRef<typeof RadixMenu.Item> {
  shortcut?: string;
  icon?: ReactNode;
}

export function DropdownMenuItem({
  shortcut,
  icon,
  children,
  className = "",
  ...props
}: DropdownMenuItemProps) {
  return (
    <RadixMenu.Item
      className={`flex min-h-8 select-none items-center justify-between gap-3 rounded px-2 py-1.5 text-xs outline-none cursor-pointer data-[highlighted]:bg-[var(--bg-hover)] ${className}`}
      {...props}
    >
      <span className="inline-flex items-center gap-2">
        {icon && (
          <span aria-hidden="true" className="inline-flex shrink-0 items-center">
            {icon}
          </span>
        )}
        <span>{children}</span>
      </span>
      {shortcut && (
        <kbd
          className="rounded border px-1 py-0.5 text-[10px] tabular-nums"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {shortcut}
        </kbd>
      )}
    </RadixMenu.Item>
  );
}
