import { Check } from "lucide-react";
import { cn } from "../../lib/utils";

interface CheckboxProps {
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    "aria-label": string;
    className?: string;
}

export function Checkbox({ checked, onCheckedChange, "aria-label": ariaLabel, className }: CheckboxProps) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={ariaLabel}
            onClick={() => onCheckedChange(!checked)}
            className={cn(
                "size-4 shrink-0 rounded-[4px] border border-border bg-surface-1 flex items-center justify-center",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
                checked && "bg-accent border-accent text-accent-foreground",
                className
            )}
        >
            {checked && <Check size={12} strokeWidth={3} />}
        </button>
    );
}