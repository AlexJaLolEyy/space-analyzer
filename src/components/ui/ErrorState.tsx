import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
    /** What failed to load, lower case: "the treemap" gives "Couldn't load the treemap". */
    title: string;
    detail?: string;
    onRetry?: () => void;
    className?: string;
}

/** Fills the same box as the view it replaces, so the layout does not move. */
export function ErrorState({ title, detail, onRetry, className }: ErrorStateProps) {
    return (
        <div
            role="alert"
            className={`flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-2 px-6 py-10 ${className ?? ""}`}
        >
            <TriangleAlert size={20} className="text-text-subtle mb-1" />
            <p className="text-body font-medium text-text">{`Couldn't load ${title}`}</p>
            {detail && <p className="text-body text-text-muted max-w-md break-words">{detail}</p>}
            {onRetry && (
                <Button variant="secondary" className="mt-2" onClick={onRetry}>
                    Retry
                </Button>
            )}
        </div>
    );
}
