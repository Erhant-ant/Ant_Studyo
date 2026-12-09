import * as RadixTabs from "@radix-ui/react-tabs";
import type { ComponentPropsWithoutRef } from "react";

export const Tabs = RadixTabs.Root;

export function TabsList({
  className = "",
  style,
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={`flex items-center gap-0.5 overflow-x-auto border-b px-2 pt-1.5 ${className}`}
      style={{ borderColor: "var(--border-subtle)", ...style }}
      {...props}
    />
  );
}

export function TabsTrigger({
  className = "",
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={`relative min-h-8 shrink-0 whitespace-nowrap rounded-t px-2 py-1.5 text-xs font-medium cursor-pointer data-[state=active]:font-semibold data-[state=active]:border-b-2 ${className}`}
      style={{
        color: "var(--text-primary)",
        borderColor: "var(--brand-primary)",
      }}
      {...props}
    />
  );
}

export function TabsContent({
  className = "",
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={`flex-1 overflow-y-auto p-4 ${className}`} {...props} />;
}
