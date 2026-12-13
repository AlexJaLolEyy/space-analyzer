import { create } from "zustand";
import { toast } from "sonner";

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastAction {
    label: string;
    onClick: () => void;
}

interface ToastState {
    addToast: (type: ToastType, message: string, options?: { action?: ToastAction; durationMs?: number }) => void;
}

/** Thin wrapper over Sonner so call sites keep one `addToast(type, message, { action, durationMs })` API. */
export const useToastStore = create<ToastState>(() => ({
    addToast: (type, message, options) => {
        toast[type](message, {
            duration: options?.durationMs ?? 4000,
            action: options?.action ? { label: options.action.label, onClick: options.action.onClick } : undefined,
        });
    },
}));
