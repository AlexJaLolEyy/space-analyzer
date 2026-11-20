import type { ReactNode } from "react";

interface PageHeaderProps {
    title: string;
    description?: ReactNode;
    actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
    return (
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 shrink-0">
            <div className="min-w-0">
                <h1 className="text-xl font-semibold text-text leading-tight">{title}</h1>
                {description && <p className="text-sm text-text-muted mt-0.5">{description}</p>}
            </div>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
    );
}