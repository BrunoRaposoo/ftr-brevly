import { forwardRef, useId, type InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, className, id: idProp, ...props },
  ref
) {
  const id = idProp ?? useId();
  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className={cn("text-[10px]", error ? "text-error" : "text-foreground-muted")}
      >
        {label}
      </label>
      <input
        id={id}
        ref={ref}
        className={cn(
          "h-12 rounded-lg border px-4 text-sm outline-none transition-colors",
          "border-border focus:border-primary",
          error && "border-error",
          className
        )}
        {...props}
      />
      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  );
});
