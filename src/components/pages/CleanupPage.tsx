import { invoke } from "../../lib/ipc";
import { ChevronDown, CircleCheck } from "lucide-react";
import { useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { scheduleDeferredDeleteMany } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { useRowEntrance } from "../../lib/motion";
import { NAV_ITEMS } from "../../lib/nav";
import { refreshChanged } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmModal } from "../ui/ConfirmModal";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { Reveal } from "../ui/Reveal";
import { errorMessage } from "../../lib/errors";
import { PageHeader } from "../ui/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";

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

const SAFETY: Record<CleanupCategory["safety"], { label: string; tone: "ok" | "default" | "warn" }> = {
    safe: { label: "Safe", tone: "ok" },
    review: { label: "Review", tone: "default" },
    careful: { label: "Careful", tone: "warn" },
};

/** Known Windows junk found in the scan, each with how safe it is to remove. */
export function CleanupPage() {
    const fmt = useFormatBytes();
    const addToast = useToastStore((s) => s.addToast);
    const scanTree = useScanStore((s) => s.scanTree);
    const [confirm, setConfirm] = useState<CleanupCategory | null>(null);
    const [confirmAllSafe, setConfirmAllSafe] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [picked, setPicked] = useState<Set<string>>(new Set());

    const root = scanTree?.path;
    const { data: cats, reload: reloadCats, error: catsError } = useCachedInvoke<CleanupCategory[]>(
        "get_cleanup_categories",
        undefined,
        { enabled: !!root }
    );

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
            await reloadCats();
        } catch (e) {
            addToast("error", `Cleanup failed: ${e}`);
        } finally {
            setBusy(null);
        }
    };

    const safeOnes = (cats ?? []).filter((c) => c.safety === "safe" && c.action === "clean");
    const safeTotal = safeOnes.reduce((a, c) => a + c.size, 0);
    const cleanAllSafe = async () => {
        setConfirmAllSafe(false);
        for (const c of safeOnes) await clean(c);
    };

    const trashPicked = (c: CleanupCategory) => {
        const paths = c.items.filter((i) => picked.has(i.path)).map((i) => i.path);
        scheduleDeferredDeleteMany(paths);
        setPicked(new Set());
        void reloadCats();
    };
    const togglePick = (path: string) =>
        setPicked((s) => {
            const n = new Set(s);
            if (!n.delete(path)) n.add(path);
            return n;
        });

    const total = (cats ?? []).filter((c) => c.action !== "manual").reduce((a, c) => a + c.size, 0);
    const loading = cats === null;
    const rowEntrance = useRowEntrance("cleanup", !loading && (cats?.length ?? 0) > 0);
    const navIcon = NAV_ITEMS.find((n) => n.id === "cleanup")?.icon;

    return (
        <div className="flex-1 flex flex-col min-h-0 max-w-6xl w-full mx-auto">
            <PageHeader
                icon={navIcon}
                title="Cleanup"
                description={
                    !loading
                        ? `${fmt(total)} could be reclaimed from known Windows locations in this scan.`
                        : "Looking for known junk in this scan…"
                }
                actions={
                    safeOnes.length > 0 && (
                        <Button variant="default" disabled={busy !== null} onClick={() => setConfirmAllSafe(true)}>
                            Clean all safe ({fmt(safeTotal)})
                        </Button>
                    )
                }
            />
            <div className="flex-1 overflow-y-auto px-3 pb-3 flex flex-col gap-3">
                {catsError ? (
                    <ErrorState
                        title="cleanup suggestions"
                        detail={errorMessage(catsError)}
                        onRetry={() => void reloadCats().catch(() => {})}
                    />
                ) : loading ? (
                    <>
                        <Skeleton className="h-24" />
                        <Skeleton className="h-24" />
                        <Skeleton className="h-24" />
                    </>
                ) : cats.length === 0 ? (
                    <EmptyState
                        icon={<CircleCheck size={20} />}
                        title="Nothing to clean here"
                        description="No known cleanup locations were found in this scan. Scan your system drive to see Windows temp files and caches."
                    />
                ) : (
                    <Reveal className="flex flex-col gap-3">
                    {cats.map((c, i) => (
                        <div key={c.id} className={cn("surface-card overflow-hidden", rowEntrance(i).className)} style={rowEntrance(i).style}>
                            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 items-center px-3 py-2">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-body font-medium">{c.title}</h3>
                                        <Badge variant={SAFETY[c.safety].tone}>{SAFETY[c.safety].label}</Badge>
                                    </div>
                                    <p className="text-meta text-text-muted mt-1 text-pretty">{c.description}</p>
                                    {c.note && <p className="text-meta text-text-subtle mt-1 text-pretty">{c.note}</p>}
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                    <span className="text-body tabular-nums">{fmt(c.size)}</span>
                                    {c.action === "clean" && (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={busy !== null}
                                            onClick={() => setConfirm(c)}
                                        >
                                            {busy === c.id ? "Cleaning…" : "Clean"}
                                        </Button>
                                    )}
                                    {c.action === "list" && (
                                        <Button size="sm" variant="secondary" onClick={() => setOpen(open === c.id ? null : c.id)}>
                                            Review{" "}
                                            <ChevronDown size={16} className={cn("transition-transform duration-120", open === c.id && "rotate-180")} />
                                        </Button>
                                    )}
                                </div>
                            </div>
                            {c.action === "list" && open === c.id && (
                                <div className="border-t border-divider">
                                    <div className="max-h-64 overflow-y-auto">
                                        {c.items.map((i) => (
                                            <label key={i.path} className="flex items-center gap-3 px-4 h-9 text-body hover:bg-surface-2 cursor-pointer">
                                                <Checkbox
                                                    checked={picked.has(i.path)}
                                                    onCheckedChange={() => togglePick(i.path)}
                                                    aria-label={`Select ${i.name}`}
                                                />
                                                <span className="truncate flex-1" title={i.path}>
                                                    {i.name}
                                                </span>
                                                <span className="tabular-nums text-text-muted">{fmt(i.size)}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <div className="flex items-center justify-between px-3 py-1 border-t border-border">
                                        <span className="text-meta text-text-muted">{picked.size} selected. They go to the Recycle Bin.</span>
                                        <Button size="sm" variant="default" disabled={picked.size === 0} onClick={() => trashPicked(c)}>
                                            Move to Recycle Bin
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                    </Reveal>
                )}
            </div>

            <ConfirmModal
                isOpen={!!confirm}
                title={confirm ? `Clean ${confirm.title.toLowerCase()}?` : "Confirm"}
                message={confirm ? `${fmt(confirm.size)} will be removed permanently.${confirm.note ? `\n\n${confirm.note}` : ""}` : ""}
                confirmLabel="Clean"
                variant="warning"
                pending={busy === confirm?.id}
                onConfirm={() => confirm && void clean(confirm)}
                onCancel={() => setConfirm(null)}
            />
            <ConfirmModal
                isOpen={confirmAllSafe}
                title="Clean all safe categories?"
                message={`${fmt(safeTotal)} across ${safeOnes.length} categories will be removed permanently. This cannot be undone.`}
                confirmLabel="Clean all"
                variant="warning"
                pending={busy !== null}
                onConfirm={() => void cleanAllSafe()}
                onCancel={() => setConfirmAllSafe(false)}
            />
        </div>
    );
}
