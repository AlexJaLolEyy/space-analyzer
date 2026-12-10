import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

interface PageHeaderProps {
    title: string;
    description?: ReactNode;
    actions?: ReactNode;
    icon?: LucideIcon;
    className?: string;
}

export function PageHeader({ title, description, actions, icon: Icon, className }: PageHeaderProps) {
    return (
        <div className={cn("flex items-start justify-between gap-4 px-6 pt-5 pb-4 shrink-0", className)}>
            <div className="min-w-0 flex items-start gap-3">
                {Icon && (
                    <span className="size-8 shrink-0 rounded-lg bg-accent-soft text-accent-text flex items-center justify-center mt-0.5">
                        <Icon size={16} aria-hidden />
                    </span>
                )}
                <div className="min-w-0">
                <h1 className="text-xl font-semibold text-text leading-tight">{title}</h1>
                {description && <p className="text-sm text-text-muted mt-0.5">{description}</p>}
                </div>
            </div>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
    );
}