import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

interface Option<T extends string> {
    value: T;
    label: ReactNode;
    title?: string;
}

interface SegmentedControlProps<T extends string> {
    value: T;
    onChange: (value: T) => void;
    options: Option<T>[];
    size?: "sm" | "md";
    className?: string;
}

export function SegmentedControl<T extends string>({ value, onChange, options, size = "md", className }: SegmentedControlProps<T>) {
    return (
        <div role="radiogroup" className={cn("inline-flex rounded-md bg-surface-2 border border-border p-0.5 gap-0.5", className)}>
            {options.map((o) => {
                const active = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={o.title}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            "inline-flex items-center justify-center gap-1.5 rounded-[5px] font-medium whitespace-nowrap",
                            "transition-colors duration-120 ease-[cubic-bezier(0.2,0,0,1)]",
                            size === "sm" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-sm",
                            active ? "bg-surface-1 text-text shadow-sm" : "text-text-muted hover:text-text"
                        )}
                    >
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}