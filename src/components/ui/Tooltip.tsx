import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

interface TooltipProps {
    label: ReactNode;
    children: ReactNode;
    side?: "top" | "bottom" | "right";
    className?: string;
}

/** Lightweight hover/focus tooltip. */
export function Tooltip({ label, children, side = "top", className }: TooltipProps) {
    return (
        <span className={cn("relative inline-flex group/tip", className)}>
            {children}
            <span
                role="tooltip"
                className={cn(
                    "pointer-events-none absolute z-50 whitespace-nowrap rounded-md px-2 py-1 text-xs text-text frost shadow-[var(--shadow-pop)]",
                    "opacity-0 transition-opacity duration-120 delay-300 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100",
                    side === "top" && "bottom-full left-1/2 -translate-x-1/2 mb-1.5",
                    side === "bottom" && "top-full left-1/2 -translate-x-1/2 mt-1.5",
                    side === "right" && "left-full top-1/2 -translate-y-1/2 ml-2"
                )}
            >
                {label}
            </span>
        </span>
    );
}