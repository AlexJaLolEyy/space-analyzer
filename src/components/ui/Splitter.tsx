import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface SplitterProps {
    /** Current size in px of the pane this divider resizes. */
    value: number;
    min: number;
    max: number;
    onChange: (next: number) => void;
    /** `1` when dragging right grows the pane (pane on the left), `-1` when it shrinks it. */
    direction: 1 | -1;
    label: string;
    /** Double-click resets the pane. */
    onReset?: () => void;
}

const KEY_STEP = 16;

/** Vertical divider: 4 px hit area, 1 px line, drag with the pointer or nudge with ←/→ by 16 px. */
export function Splitter({ value, min, max, onChange, direction, label, onReset }: SplitterProps) {
    const [dragging, setDragging] = useState(false);
    const start = useRef({ x: 0, v: 0 });
    const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));

    return (
        <div
            role="separator"
            aria-orientation="vertical"
            aria-label={label}
            aria-valuenow={Math.round(value)}
            aria-valuemin={min}
            aria-valuemax={max}
            tabIndex={0}
            onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = { x: e.clientX, v: value };
                setDragging(true);
            }}
            onPointerMove={(e) => {
                if (!dragging) return;
                onChange(clamp(start.current.v + (e.clientX - start.current.x) * direction));
            }}
            onPointerUp={(e) => {
                e.currentTarget.releasePointerCapture(e.pointerId);
                setDragging(false);
            }}
            onPointerCancel={() => setDragging(false)}
            onDoubleClick={onReset}
            onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                const sign = e.key === "ArrowRight" ? 1 : -1;
                onChange(clamp(value + sign * direction * KEY_STEP));
            }}
            className={cn(
                "group relative w-1 shrink-0 cursor-col-resize touch-none outline-none select-none",
                "before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-border before:transition-colors",
                "hover:before:bg-border-strong focus-visible:before:bg-brand",
                dragging && "before:bg-brand"
            )}
        />
    );
}
