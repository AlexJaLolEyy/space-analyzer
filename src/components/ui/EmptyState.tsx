import type { ReactNode } from "react";

interface EmptyStateProps {
    icon?: ReactNode;
    title: string;
    description?: ReactNode;
    action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
    return (
        <div className="flex flex-col items-center justify-center text-center gap-2 py-16 px-6">
            {icon && <div className="text-text-subtle mb-1">{icon}</div>}
            <p className="text-body font-medium text-text">{title}</p>
            {description && <p className="text-body text-text-muted max-w-sm">{description}</p>}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}