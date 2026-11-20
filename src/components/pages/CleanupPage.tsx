import { invoke } from "@tauri-apps/api/core";
import { ChevronDown, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { scheduleDeferredDeleteMany } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { refreshChanged } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";

interface CleanupItem {
    path: string;
    name: string;
    size: number;
}

export interface CleanupCategory {
    id: string;
    title: string;
    description: string;
    safety: "safe" | "review" | "careful";
    action: "clean" | "list" | "manual";
    size: number;
    count: number;
    items: CleanupItem[];
    note: string | null;
}

interface CleanResult {
    removed: number;
    failed: number;
    dirs: string[];
}

const SAFETY: Record<CleanupCategory["safety"], { label: string; tone: "ok" | "neutral" | "warn" }> = {
    safe: { label: "Safe", tone: "ok" },
    review: { label: "Review", tone: "neutral" },
    careful: { label: "Careful", tone: "warn" },
};

/** Known Windows junk found in the scan, each with how safe it is to remove. */
export function CleanupPage() {
    const fmt = useFormatBytes();
    const addToast = useToastStore((s) => s.addToast);
    const scanTree = useScanStore((s) => s.scanTree);
    const [cats, setCats] = useState<CleanupCategory[] | null>(null);
    const [confirm, setConfirm] = useState<CleanupCategory | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [picked, setPicked] = useState<Set<string>>(new Set());

    const root = scanTree?.path;
    const load = useCallback(async () => {
        try {
            setCats(await invoke<CleanupCategory[]>("get_cleanup_categories"));
        } catch (e) {
            setCats([]);
            addToast("error", `Cleanup search failed: ${e}`);
        }
    }, [addToast]);
    useEffect(() => {
        if (root) void load();
    }, [root, load]);

    const clean = async (c: CleanupCategory) => {
        setConfirm(null);
        setBusy(c.id);
        try {
            const res = await invoke<CleanResult>("clean_category", { id: c.id });
            if (res.failed > 0 && res.removed === 0) {
                addToast("error", `Could not clean ${c.title.toLowerCase()}. Files may be in use.`);
            } else if (res.failed > 0) {
                addToast("warning", `Cleaned ${c.title.toLowerCase()}; ${res.failed} item(s) were in use and skipped.`);
            } else {
                addToast("success", `${c.title} cleaned`);
            }
            await refreshChanged(res.dirs);
            await load();
        } catch (e) {
            addToast("error", `Cleanup failed: ${e}`);
        } finally {
            setBusy(null);
        }
    };

    const safeOnes = (cats ?? []).filter((c) => c.safety === "safe" && c.action === "clean");
    const safeTotal = safeOnes.reduce((a, c) => a + c.size, 0);
    const cleanAllSafe = async () => {
        for (const c of safeOnes) await clean(c);
    };

    const trashPicked = (c: CleanupCategory) => {
        const paths = c.items.filter((i) => picked.has(i.path)).map((i) => i.path);
        scheduleDeferredDeleteMany(paths);
        setCats((prev) =>
            (prev ?? [])
                .map((x) => {
                    if (x.id !== c.id) return x;
                    const items = x.items.filter((i) => !picked.has(i.path));
                    return { ...x, items, count: items.length, size: items.reduce((a, i) => a + i.size, 0) };
                })
                .filter((x) => x.count > 0)
        );
        setPicked(new Set());
    };
    const togglePick = (path: string) =>
        setPicked((s) => {
            const n = new Set(s);
            if (!n.delete(path)) n.add(path);
            return n;
        });

    const total = (cats ?? []).filter((c) => c.action !== "manual").reduce((a, c) => a + c.size, 0);

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                title="Cleanup"
                description={cats ? `${fmt(total)} could be reclaimed from known Windows locations in this scan.` : "Looking for known junk in this scan…"}
                actions={
                    safeOnes.length > 0 && (
                        <Button variant="primary" disabled={busy !== null} onClick={() => void cleanAllSafe()}>
                            Clean all safe ({fmt(safeTotal)})
                        </Button>
                    )
                }
            />
            <div className="flex-1 overflow-y-auto px-6 pb-6 flex flex-col gap-3">
                {cats === null ? (
                    <EmptyState title="Searching…" />
                ) : cats.length === 0 ? (
                    <EmptyState
                        icon={<Sparkles size={32} />}
                        title="Nothing to clean here"
                        description="No known cleanup locations were found in this scan. Scan your system drive to see Windows temp files and caches."
                    />
                ) : (
                    cats.map((c) => (
                        <div key={c.id} className="surface-card overflow-hidden">
                            <div className="flex items-center gap-4 px-4 py-3">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-medium truncate">{c.title}</h3>
                                        <Badge tone={SAFETY[c.safety].tone}>{SAFETY[c.safety].label}</Badge>
                                    </div>
                                    <p className="text-xs text-text-muted mt-0.5">{c.description}</p>
                                    {c.note && <p className="text-xs text-text-subtle mt-0.5">{c.note}</p>}
                                </div>
                                <span className="text-sm tabular-nums shrink-0">{fmt(c.size)}</span>
                                {c.action === "clean" && (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        disabled={busy !== null}
                                        onClick={() => (c.safety === "safe" ? void clean(c) : setConfirm(c))}
                                    >
                                        {busy === c.id ? "Cleaning…" : "Clean"}
                                    </Button>
                                )}
                                {c.action === "list" && (
                                    <Button size="sm" variant="secondary" onClick={() => setOpen(open === c.id ? null : c.id)}>
                                        Review <ChevronDown size={13} className={cn("transition-transform duration-120", open === c.id && "rotate-180")} />
                                    </Button>
                                )}
                            </div>
                            {c.action === "list" && open === c.id && (
                                <div className="border-t border-border">
                                    <div className="max-h-64 overflow-y-auto">
                                        {c.items.map((i) => (
                                            <label key={i.path} className="flex items-center gap-3 px-4 h-9 text-sm hover:bg-surface-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={picked.has(i.path)}
                                                    onChange={() => togglePick(i.path)}
                                                    className="accent-[var(--accent)]"
                                                />
                                                <span className="truncate flex-1" title={i.path}>
                                                    {i.name}
                                                </span>
                                                <span className="tabular-nums text-text-muted">{fmt(i.size)}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <div className="flex items-center justify-between px-4 py-2 border-t border-border">
                                        <span className="text-xs text-text-muted">{picked.size} selected. They go to the Recycle Bin.</span>
                                        <Button size="sm" variant="primary" disabled={picked.size === 0} onClick={() => trashPicked(c)}>
                                            Move to Recycle Bin
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>

            <ConfirmModal
                isOpen={!!confirm}
                title={confirm ? `Clean ${confirm.title.toLowerCase()}?` : "Confirm"}
                message={confirm ? `${fmt(confirm.size)} will be removed permanently.${confirm.note ? `\n\n${confirm.note}` : ""}` : ""}
                confirmLabel="Clean"
                variant="warning"
                isLoading={false}
                onConfirm={() => confirm && void clean(confirm)}
                onCancel={() => setConfirm(null)}
            />
        </div>
    );
}
