import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { popVariants } from "../../lib/motion";
import { cn } from "../../lib/utils";

interface PopoverProps {
    open: boolean;
    onClose: () => void;
    /** The element the popover is anchored to. */
    trigger: ReactNode;
    children: ReactNode;
    align?: "start" | "end";
    side?: "bottom" | "top" | "right";
    className?: string;
}

/** Frost popover anchored to its trigger. Closes on outside click and Escape. */
export function Popover({ open, onClose, trigger, children, align = "start", side = "bottom", className }: PopoverProps) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
            }
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey, true);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey, true);
        };
    }, [open, onClose]);

    return (
        <div ref={ref} className="relative inline-flex">
            {trigger}
            <AnimatePresence>
                {open && (
                    <motion.div
                        variants={popVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        className={cn(
                            "absolute z-50 min-w-48 rounded-lg frost shadow-[var(--shadow-pop)] p-1",
                            side === "bottom" && "top-full mt-1.5",
                            side === "top" && "bottom-full mb-1.5",
                            side === "right" && "left-full ml-2 top-0",
                            side !== "right" && (align === "end" ? "right-0" : "left-0"),
                            className
                        )}
                    >
                        {children}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}