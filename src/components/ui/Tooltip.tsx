import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";

interface TooltipProps {
    label: ReactNode;
    shortcut?: string;
    children: ReactNode;
    side?: "top" | "bottom" | "right";
    className?: string;
}

const SHOW_MS = 300;
const HIDE_MS = 150;

/** Tooltip rendered in a portal so it is not clipped by overflow containers. */
export function Tooltip({ label, shortcut, children, side = "top", className }: TooltipProps) {
    const id = useId();
    const triggerRef = useRef<HTMLSpanElement>(null);
    const [open, setOpen] = useState(false);
    const [visible, setVisible] = useState(false);
    const [pos, setPos] = useState({ top: 0, left: 0 });

    const place = useCallback(() => {
        const el = triggerRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const gap = 8;
        if (side === "right") {
            setPos({ top: r.top + r.height / 2, left: r.right + gap });
        } else if (side === "bottom") {
            setPos({ top: r.bottom + gap, left: r.left + r.width / 2 });
        } else {
            setPos({ top: r.top - gap, left: r.left + r.width / 2 });
        }
    }, [side]);

    useEffect(() => {
        if (!open) {
            setVisible(false);
            return;
        }
        place();
        const show = window.setTimeout(() => setVisible(true), SHOW_MS);
        const onScroll = () => place();
        window.addEventListener("scroll", onScroll, { passive: true, capture: true });
        window.addEventListener("resize", place);
        return () => {
            window.clearTimeout(show);
            window.removeEventListener("scroll", onScroll, true);
            window.removeEventListener("resize", place);
        };
    }, [open, place]);

    const hideSoon = () => {
        setVisible(false);
        window.setTimeout(() => setOpen(false), HIDE_MS);
    };

    const bubble = open
        ? createPortal(
              <span
                  id={id}
                  role="tooltip"
                  className={cn(
                      "fixed z-[200] pointer-events-none max-w-xs rounded-md px-2 py-1 text-xs text-text frost shadow-pop",
                      "transition-opacity duration-150",
                      visible ? "opacity-100" : "opacity-0",
                      side === "right" && "-translate-y-1/2",
                      side === "top" && "-translate-x-1/2 -translate-y-full",
                      side === "bottom" && "-translate-x-1/2"
                  )}
                  style={{ top: pos.top, left: pos.left }}
              >
                  <span className="inline-flex items-center gap-2">
                      <span>{label}</span>
                      {shortcut && <span className="text-text-muted">{shortcut}</span>}
                  </span>
              </span>,
              document.body
          )
        : null;

    return (
        <span
            ref={triggerRef}
            className={cn("inline-flex", className)}
            aria-describedby={open ? id : undefined}
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={hideSoon}
            onFocus={() => setOpen(true)}
            onBlur={hideSoon}
        >
            {children}
            {bubble}
        </span>
    );
}