import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

interface StatProps {
    label: string;
    value: ReactNode;
    hint?: ReactNode;
    size?: "md" | "lg";
    className?: string;
}

/** Numbers always use the normal text color. */
export function Stat({ label, value, hint, size = "md", className }: StatProps) {
    return (
        <div className={cn("flex flex-col gap-1 min-w-0", className)}>
            <span className="text-meta text-text-muted">{label}</span>
            <span className={cn("font-semibold text-text tabular-nums leading-tight", size === "lg" ? "text-3xl" : "text-xl")}>{value}</span>
            {hint && <span className="text-meta text-text-subtle">{hint}</span>}
        </div>
    );
}