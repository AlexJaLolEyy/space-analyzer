import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

type Tone = "neutral" | "accent" | "warn" | "ok";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    tone?: Tone;
}

const TONES: Record<Tone, string> = {
    neutral: "bg-surface-2 text-text-muted",
    accent: "bg-accent-soft text-accent-text",
    warn: "bg-warn/15 text-warn",
    ok: "bg-ok/15 text-ok",
};

export function Badge({ tone = "neutral", className, ...props }: BadgeProps) {
    return (
        <span
            className={cn("inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap", TONES[tone], className)}
            {...props}
        />
    );
}