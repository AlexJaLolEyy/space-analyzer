import type { ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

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

/** Single-select segmented control built on shadcn ToggleGroup (arrow keys move between segments). */
export function SegmentedControl<T extends string>({ value, onChange, options, size = "md", className }: SegmentedControlProps<T>) {
    return (
        <ToggleGroup
            type="single"
            value={value}
            onValueChange={(v) => v && onChange(v as T)}
            className={cn("inline-flex rounded-md bg-surface-2 border border-border p-0.5 gap-0.5", className)}
        >
            {options.map((o) => (
                <ToggleGroupItem
                    key={o.value}
                    value={o.value}
                    title={o.title}
                    className={cn(
                        "gap-1.5 !rounded-[5px] font-medium text-text-muted hover:bg-transparent hover:text-text",
                        "data-[state=on]:bg-card data-[state=on]:border data-[state=on]:border-border data-[state=on]:text-text",
                        size === "sm" ? "h-6 min-w-0 px-2 text-xs" : "h-7 min-w-0 px-2.5 text-sm"
                    )}
                >
                    {o.label}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}
