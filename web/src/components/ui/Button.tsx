import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

const baseStyles =
  "inline-flex cursor-pointer items-center justify-center gap-2 font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "rounded-lg bg-primary text-white hover:bg-primary-hover h-12 px-5 text-sm",
  secondary: "rounded bg-border-soft text-foreground-muted hover:bg-border h-8 px-2 text-xs",
  danger: "rounded-lg bg-error text-white hover:bg-error-hover h-12 px-5 text-sm",
};

export function Button({ variant = "primary", className, children, ...props }: ButtonProps) {
  return (
    <button className={cn(baseStyles, variants[variant], className)} {...props}>
      {children}
    </button>
  );
}
