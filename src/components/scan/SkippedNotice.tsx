import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "../../lib/errors";
import { invoke } from "../../lib/ipc";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import type { SkippedPath } from "../../types/scan";

const REASON_LABEL: Record<SkippedPath["reason"], (code: number) => string> = {
    access_denied: () => "No access",
    in_use: () => "In use",
    other: (code) => `Error ${code}`,
};

/** One row above the content when the last scan couldn't open some folders. */
export function SkippedNotice() {
    const skipped = useScanStore((s) => s.skipped);
    const total = useScanStore((s) => s.skippedTotal);
    const dismissed = useScanStore((s) => s.skippedDismissed);
    const dismiss = useScanStore((s) => s.dismissSkipped);
    const rootPath = useScanStore((s) => s.scanTree?.path ?? null);
    const [elevated, setElevated] = useState<boolean | null>(null);
    const [open, setOpen] = useState(false);
    const [relaunching, setRelaunching] = useState(false);

    useEffect(() => {
        let alive = true;
        invoke<{ is_elevated: boolean }>("get_privilege_status")
            .then((s) => alive && setElevated(s.is_elevated))
            .catch(() => alive && setElevated(false));
        return () => {
            alive = false;
        };
    }, []);

    if (!rootPath || total <= 0 || dismissed) return null;

    const retry = async () => {
        setRelaunching(true);
        try {
            await invoke("relaunch_as_admin", { path: rootPath });
        } catch (err) {
            useToastStore.getState().addToast("error", `Couldn't restart as admin: ${errorMessage(err)}`);
            setRelaunching(false);
        }
    };

    const n = total.toLocaleString();
    return (
        <div className="shrink-0 border-b border-border bg-card">
            <div role="status" className="flex items-center gap-3 px-4 py-2 text-body text-text-muted">
                <TriangleAlert size={16} aria-hidden className="shrink-0 text-warn" />
                <span className="min-w-0 flex-1">
                    {elevated
                        ? `${n} folders skipped, even as admin.`
                        : `${n} folders skipped (no access). They count as 0 bytes.`}
                </span>
                <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                    Show list
                </Button>
                {elevated === false && (
                    <Button variant="secondary" size="sm" disabled={relaunching} onClick={retry}>
                        Retry as admin
                    </Button>
                )}
                <Button variant="ghost" size="sm" onClick={dismiss}>
                    Skip
                </Button>
            </div>
            {open && (
                <ul className="max-h-48 overflow-auto border-t border-border px-4 py-2">
                    {skipped.map((s) => (
                        <li key={s.path} className="flex items-baseline justify-between gap-4 py-0.5 text-meta">
                            <span className="mono truncate text-text" title={s.path}>
                                {s.path}
                            </span>
                            <span className="shrink-0 text-text-muted">{REASON_LABEL[s.reason](s.code)}</span>
                        </li>
                    ))}
                    {total > skipped.length && (
                        <li className="py-0.5 text-meta text-text-muted">
                            and {(total - skipped.length).toLocaleString()} more not listed
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
