import type { ReactNode } from "react";

export function Kbd({ children }: { children: ReactNode }) {
    return (
        <kbd className="inline-flex items-center rounded-sm border border-border bg-surface-2 px-2 py-px text-caption font-medium text-text-muted font-sans">
            {children}
        </kbd>
    );
}