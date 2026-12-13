import { AlertTriangle, Info, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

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

/** Confirmation dialog built on shadcn AlertDialog (focus trap, Esc, focus return come from Radix). */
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
    const Icon = variant === "danger" ? Trash2 : variant === "warning" ? AlertTriangle : Info;

    return (
        <AlertDialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
            <AlertDialogContent className="max-w-md sm:max-w-md">
                <div className="flex gap-4">
                    <div
                        className={cn(
                            "mt-0.5 shrink-0 w-10 h-10 rounded-full flex items-center justify-center",
                            variant === "danger" && "bg-danger/10 text-danger",
                            variant === "warning" && "bg-warn/10 text-warn",
                            variant === "info" && "bg-brand-soft text-brand-text"
                        )}
                    >
                        <Icon size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <AlertDialogHeader>
                            <AlertDialogTitle>{title}</AlertDialogTitle>
                            <AlertDialogDescription className="whitespace-pre-wrap">{message}</AlertDialogDescription>
                        </AlertDialogHeader>
                        {checkbox && (
                            <label className="flex items-center gap-2 mt-4 text-sm cursor-pointer select-none text-text">
                                <Checkbox
                                    checked={checkbox.checked}
                                    onCheckedChange={(v) => checkbox.onChange(v === true)}
                                    aria-label={checkbox.label}
                                />
                                {checkbox.label}
                            </label>
                        )}
                    </div>
                </div>
                <AlertDialogFooter className="mt-4">
                    <AlertDialogCancel variant="ghost" size="default" disabled={isLoading}>
                        {cancelLabel}
                    </AlertDialogCancel>
                    <Button variant="default" onClick={onConfirm} disabled={isLoading}>
                        {isLoading ? "Processing…" : confirmLabel}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
