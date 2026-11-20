import { cn } from "../../lib/utils";

interface SwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label?: string;
    disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border",
                "transition-colors duration-120 ease-[cubic-bezier(0.2,0,0,1)] disabled:opacity-50",
                checked ? "bg-accent border-transparent" : "bg-surface-3"
            )}
        >
            <span
                className={cn(
                    "h-3.5 w-3.5 rounded-full bg-surface-1 shadow-sm",
                    "transition-transform duration-120 ease-[cubic-bezier(0.2,0,0,1)]",
                    checked ? "translate-x-[18px]" : "translate-x-[3px]"
                )}
            />
        </button>
    );
}