import { motion } from "motion/react";
import { AlertTriangle, Info, Trash2 } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { popVariants } from "../../lib/motion";
import { cn } from "../../lib/utils";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "danger" | "warning" | "info";
    onConfirm: () => void;
    onCancel: () => void;
    isLoading?: boolean;
    checkbox?: { label: string; checked: boolean; onChange: (v: boolean) => void };
}

export function ConfirmModal({
    isOpen,
    title,
    message,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    variant = "danger",
    onConfirm,
    onCancel,
    isLoading = false,
    checkbox,
}: ConfirmModalProps) {
    const titleId = useId();
    const cancelRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!isOpen) return;
        cancelRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onCancel();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, onCancel]);

    if (!isOpen) return null;

    const Icon = variant === "danger" ? Trash2 : variant === "warning" ? AlertTriangle : Info;

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4 overscroll-contain">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="absolute inset-0 bg-black/50"
                onClick={onCancel}
            />

            <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                variants={popVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="relative w-full max-w-md rounded-xl border border-border bg-surface-1 shadow-pop p-6"
            >
                <div className="flex gap-4">
                    <div
                        className={cn(
                            "mt-0.5 shrink-0 w-10 h-10 rounded-full flex items-center justify-center",
                            variant === "danger" && "bg-danger/10 text-danger",
                            variant === "warning" && "bg-warn/10 text-warn",
                            variant === "info" && "bg-accent-soft text-accent-text"
                        )}
                    >
                        <Icon size={20} />
                    </div>

                    <div className="flex-1 min-w-0">
                        <h2 id={titleId} className="text-lg font-semibold text-text">
                            {title}
                        </h2>
                        <p className="text-sm text-text-muted mt-2 whitespace-pre-wrap">{message}</p>
                        {checkbox && (
                            <label className="flex items-center gap-2 mt-4 text-sm cursor-pointer select-none text-text">
                                <Checkbox
                                    checked={checkbox.checked}
                                    onCheckedChange={checkbox.onChange}
                                    aria-label={checkbox.label}
                                />
                                {checkbox.label}
                            </label>
                        )}
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 mt-8">
                    <Button ref={cancelRef} variant="ghost" onClick={onCancel} disabled={isLoading}>
                        {cancelLabel}
                    </Button>
                    <Button variant={variant === "danger" ? "primary" : "primary"} onClick={onConfirm} disabled={isLoading}>
                        {isLoading ? "Processing…" : confirmLabel}
                    </Button>
                </div>
            </motion.div>
        </div>
    );
}