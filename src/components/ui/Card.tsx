import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
    title?: ReactNode;
    action?: ReactNode;
    padded?: boolean;
}

/** Solid surface with a hairline border and one soft shadow. */
export function Card({ title, action, padded = true, className, children, ...props }: CardProps) {
    return (
        <div className={cn("surface-card flex flex-col min-w-0", padded && "p-4", className)} {...props}>
            {(title || action) && (
                <div className="flex items-center justify-between gap-2 mb-3">
                    {title && <h3 className="text-body font-semibold text-text">{title}</h3>}
                    {action}
                </div>
            )}
            {children}
        </div>
    );
}