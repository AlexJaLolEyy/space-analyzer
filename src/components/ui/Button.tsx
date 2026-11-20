import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    size?: Size;
}

const VARIANTS: Record<Variant, string> = {
    primary: "bg-accent text-accent-foreground hover:brightness-110 active:brightness-95",
    secondary: "bg-surface-2 text-text border border-border hover:bg-surface-3",
    ghost: "bg-transparent text-text-muted hover:bg-surface-2 hover:text-text",
    danger: "bg-transparent text-danger border border-border hover:bg-danger/10",
};

const SIZES: Record<Size, string> = {
    sm: "h-7 px-2.5 text-xs gap-1.5",
    md: "h-8 px-3 text-sm gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { variant = "secondary", size = "md", className, type = "button", ...props },
    ref
) {
    return (
        <button
            ref={ref}
            type={type}
            className={cn(
                "inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap select-none",
                "transition-[background-color,filter,color] duration-120 ease-[cubic-bezier(0.2,0,0,1)]",
                "disabled:opacity-50 disabled:pointer-events-none",
                VARIANTS[variant],
                SIZES[size],
                className
            )}
            {...props}
        />
    );
});