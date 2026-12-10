import { cn } from "../../lib/utils";

interface AppIconProps {
    size?: number;
    className?: string;
}

/** Placeholder brand mark (swap for the real icon later). */
export function AppIcon({ size = 40, className }: AppIconProps) {
    const r = Math.round(size * 0.2);
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={cn("shrink-0", className)}
            aria-hidden
        >
            <rect width="40" height="40" rx="10" fill="var(--accent)" />
            <rect x="7" y="7" width="12" height="14" rx={r} fill="white" fillOpacity="0.95" />
            <rect x="22" y="7" width="11" height="9" rx={r} fill="white" fillOpacity="0.55" />
            <rect x="22" y="19" width="11" height="14" rx={r} fill="white" fillOpacity="0.75" />
            <rect x="7" y="24" width="12" height="9" rx={r} fill="white" fillOpacity="0.4" />
        </svg>
    );
}