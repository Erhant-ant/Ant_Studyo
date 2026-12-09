import { type ButtonHTMLAttributes, forwardRef } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-8 px-2.5 py-1 text-xs gap-1.5",
  md: "min-h-9 px-3.5 py-1.5 text-sm gap-2",
  icon: "min-h-8 min-w-8 p-1.5 text-xs",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className = "", style, type = "button", ...props },
  ref,
) {
  const variantStyles: Record<ButtonVariant, React.CSSProperties> = {
    primary: {
      backgroundColor: "var(--brand-primary)",
      color: "var(--brand-on-primary)",
      borderColor: "var(--brand-primary)",
    },
    secondary: {
      backgroundColor: "var(--bg-surface)",
      color: "var(--text-primary)",
      borderColor: "var(--border-subtle)",
    },
    ghost: {
      backgroundColor: "transparent",
      color: "var(--text-primary)",
      borderColor: "transparent",
    },
    danger: {
      backgroundColor: "var(--bg-surface)",
      color: "var(--error-text)",
      borderColor: "var(--border-subtle)",
    },
  };

  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center rounded-md border font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${SIZE_CLASSES[size]} ${className}`}
      style={{ ...variantStyles[variant], ...style }}
      {...props}
    />
  );
});
