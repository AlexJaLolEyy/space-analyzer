import { useRef } from "react";
import { LIST_COLUMN_MIN } from "../../stores/settingsStore";

interface ColumnResizeHandleProps {
    label: string;
    width: number;
    /** Live width while dragging. */
    onResize: (width: number) => void;
    /** Final width once the drag or key press ends; null resets to the default. */
    onCommit: (width: number | null) => void;
}

/**
 * 4 px grab strip on the left edge of a right-aligned column. Columns to the right stay put, so
 * dragging left makes this column wider. Double-click resets; Left and Right arrows nudge by 8 px.
 */
export function ColumnResizeHandle({ label, width, onResize, onCommit }: ColumnResizeHandleProps) {
    const drag = useRef<{ startX: number; startWidth: number; last: number } | null>(null);

    return (
        <div
            role="separator"
            aria-orientation="vertical"
            aria-label={`Resize ${label} column`}
            aria-valuenow={width}
            aria-valuemin={LIST_COLUMN_MIN}
            tabIndex={0}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={() => onCommit(null)}
            onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { startX: e.clientX, startWidth: width, last: width };
            }}
            onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                d.last = Math.max(LIST_COLUMN_MIN, d.startWidth + (d.startX - e.clientX));
                onResize(d.last);
            }}
            onPointerUp={(e) => {
                const d = drag.current;
                drag.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                if (d && d.last !== d.startWidth) onCommit(d.last);
            }}
            onKeyDown={(e) => {
                if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    onCommit(width + 8);
                } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    onCommit(Math.max(LIST_COLUMN_MIN, width - 8));
                } else if (e.key === "Enter" || e.key === "Backspace") {
                    e.preventDefault();
                    onCommit(null);
                }
            }}
            className="absolute -left-2 top-1 bottom-1 w-1 cursor-col-resize touch-none rounded-full bg-transparent hover:bg-border-strong focus-visible:bg-brand focus-visible:outline-none active:bg-brand"
        />
    );
}
