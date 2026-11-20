import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Copy, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { scheduleDeferredDeleteMany } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { useInsightsStore, type DuplicateGroup } from "../../stores/insightsStore";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

interface DuplicateProgressPayload {
    phase: string;
    processed: number;
    total: number;
    bytes: number;
    bytes_total: number;
}

const MIN_SIZES = [
    { label: "1 MB", bytes: 1024 ** 2 },
    { label: "10 MB", bytes: 10 * 1024 ** 2 },
    { label: "100 MB", bytes: 100 * 1024 ** 2 },
];

function formatEta(seconds: number): string {
    if (!isFinite(seconds) || seconds < 0) return "";
    if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s left`;
    const m = Math.floor(seconds / 60);
    return m < 60 ? `${m} min left` : `${Math.floor(m / 60)} h ${m % 60} min left`;
}

export function DuplicatesPage() {
    const fmt = useFormatBytes();
    const scanTree = useScanStore((s) => s.scanTree);
    const addToast = useToastStore((s) => s.addToast);
    // results live in the insights store so they survive switching pages
    const groups = useInsightsStore((s) => s.duplicateGroups);
    const setGroups = useInsightsStore((s) => s.setDuplicateGroups);
    const [loading, setLoading] = useState(false);
    const [progress, setProgress] = useState<DuplicateProgressPayload | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [quickScan, setQuickScan] = useState(true);
    const [minSize, setMinSize] = useState(MIN_SIZES[1].bytes);
    const phaseStart = useRef<{ phase: string; at: number } | null>(null);
    const [deleteConfig, setDeleteConfig] = useState<{ open: boolean; targets: string[] }>({ open: false, targets: [] });

    useEffect(() => {
        let unlisten: (() => void) | undefined;
        let unlistenGroups: (() => void) | undefined;
        listen<DuplicateProgressPayload>("duplicate-progress", (e) => {
            const p = e.payload;
            if (phaseStart.current?.phase !== p.phase) phaseStart.current = { phase: p.phase, at: Date.now() };
            setProgress(p);
        })
            .then((u) => {
                unlisten = u;
            })
            .catch(() => {});
        // groups arrive while hashing, so the list fills up instead of staying empty
        listen<DuplicateGroup[]>("duplicate-groups", (e) => {
            const cur = useInsightsStore.getState().duplicateGroups ?? [];
            useInsightsStore.getState().setDuplicateGroups([...cur, ...e.payload].sort((a, b) => b.total_wasted - a.total_wasted));
        })
            .then((u) => {
                unlistenGroups = u;
            })
            .catch(() => {});
        return () => {
            unlisten?.();
            unlistenGroups?.();
        };
    }, []);

    const runScan = useCallback(async () => {
        if (!scanTree) return;
        setLoading(true);
        setProgress(null);
        phaseStart.current = null;
        setGroups([]);
        try {
            const res = await invoke<DuplicateGroup[]>("find_duplicates", { quickScan, minSize });
            setGroups(res);
        } catch (err) {
            if (String(err).includes("cancelled")) addToast("info", "Duplicate search cancelled");
            else addToast("error", `Duplicate search failed: ${err}`);
            setGroups(useInsightsStore.getState().duplicateGroups?.length ? useInsightsStore.getState().duplicateGroups : null);
        } finally {
            setLoading(false);
            setProgress(null);
        }
    }, [scanTree, quickScan, minSize, addToast, setGroups]);

    const cancelScan = () => void invoke("cancel_duplicate_scan").catch(() => {});

    const q = searchQuery.toLowerCase();
    const list = groups ?? [];
    const filteredGroups = list.filter((g) => !q || g.files.some((f) => f.name.toLowerCase().includes(q)));
    const totalWasted = list.reduce((acc, g) => acc + g.total_wasted, 0);

    const scrollRef = useRef<HTMLDivElement>(null);
    const virtualizer = useVirtualizer({
        count: filteredGroups.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => 150,
        overscan: 4,
    });

    const confirmDelete = () => {
        const targets = deleteConfig.targets;
        const before = groups;
        const drop = new Set(targets);
        setDeleteConfig({ open: false, targets: [] });
        setGroups(
            list.map((g) => ({ ...g, files: g.files.filter((f) => !drop.has(f.path)) })).filter((g) => g.files.length > 1)
        );
        scheduleDeferredDeleteMany(targets, {
            onUndo: () => setGroups(before),
            onFailed: () => setGroups(before),
        });
    };

    // full hashing is measured in bytes, which gives a steadier ETA than file counts
    const useBytes = progress?.phase === "full_hash" && progress.bytes_total > 0;
    const done = progress ? (useBytes ? progress.bytes : progress.processed) : 0;
    const whole = progress ? (useBytes ? progress.bytes_total : progress.total) : 0;
    const pct = whole > 0 ? Math.min(100, (done / whole) * 100) : 0;
    const elapsed = phaseStart.current ? (Date.now() - phaseStart.current.at) / 1000 : 0;
    const eta = done > 0 && elapsed > 2 ? formatEta((elapsed * (whole - done)) / done) : "";
    const phaseLabel = progress?.phase === "full_hash" ? "Comparing full contents" : quickScan ? "Sampling files" : "Reading file samples";

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                title="Duplicates"
                description={
                    groups ? `${list.length} groups, ${fmt(totalWasted)} wasted` : "Find identical files that waste space."
                }
                actions={
                    loading ? (
                        <Button variant="secondary" onClick={cancelScan}>
                            Cancel
                        </Button>
                    ) : (
                        <Button variant="primary" disabled={!scanTree} onClick={() => void runScan()}>
                            {groups ? "Search again" : "Find duplicates"}
                        </Button>
                    )
                }
            />

            <div className="flex items-center gap-3 px-6 pb-3 shrink-0">
                <SegmentedControl
                    value={quickScan ? "quick" : "deep"}
                    onChange={(v) => setQuickScan(v === "quick")}
                    options={[
                        { value: "quick", label: "Quick", title: "Same size, then a large sample of each file. Fast, but only likely matches." },
                        { value: "deep", label: "Deep", title: "Same size, then sample and full hash. Exact matches." },
                    ]}
                />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border w-64 focus-within:border-accent">
                    <Search size={13} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Filter by name…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-sm w-full placeholder:text-text-subtle"
                    />
                </div>
                <select
                    value={minSize}
                    onChange={(e) => setMinSize(Number(e.target.value))}
                    aria-label="Minimum file size"
                    className="h-8 px-2 rounded-md bg-surface-2 border border-border text-sm text-text outline-none focus:border-accent"
                >
                    {MIN_SIZES.map((m) => (
                        <option key={m.bytes} value={m.bytes}>
                            Files over {m.label}
                        </option>
                    ))}
                </select>
                <span className="text-xs text-text-subtle">
                    {quickScan ? "Quick: same size and sampled content. Results are likely duplicates." : "Deep: compares whole files. Slower, exact."}
                </span>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 pb-6">
                {loading && (
                    <div className="surface-card p-4 mb-3 space-y-2">
                        <div className="flex items-center justify-between text-sm">
                            <span className="font-medium">{phaseLabel}</span>
                            <span className="text-xs text-text-muted tabular-nums">
                                {useBytes ? `${fmt(done)} of ${fmt(whole)}` : whole > 0 ? `${done.toLocaleString()} of ${whole.toLocaleString()} files` : ""}
                                {eta && ` · ${eta}`}
                            </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden">
                            <div className="h-full bg-accent transition-[width] duration-180" style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                )}
                {!scanTree ? (
                    <EmptyState title="No scan loaded" description="Scan a drive or folder first, then look for duplicates." />
                ) : groups === null ? (
                    <EmptyState
                        icon={<Copy size={32} />}
                        title="Ready to search"
                        description="Choose Quick or Deep, then find duplicates."
                    />
                ) : list.length === 0 ? (
                    loading ? null : <EmptyState icon={<Copy size={32} />} title="No duplicates found" />
                ) : filteredGroups.length === 0 ? (
                    <EmptyState title="No duplicates match your filter" />
                ) : (
                    <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
                        {virtualizer.getVirtualItems().map((vr) => {
                            const group = filteredGroups[vr.index];
                            if (!group) return null;
                            return (
                                <div
                                    key={`${group.content_hash}-${vr.index}`}
                                    data-index={vr.index}
                                    ref={virtualizer.measureElement}
                                    style={{
                                        position: "absolute",
                                        top: 0,
                                        left: 0,
                                        width: "100%",
                                        transform: `translateY(${vr.start}px)`,
                                        paddingBottom: 12,
                                    }}
                                >
                                    <div className="surface-card overflow-hidden">
                                        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border gap-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium tabular-nums">
                                                    {fmt(group.size)} each
                                                    <span className="text-text-muted font-normal">
                                                        {" "}
                                                        · {group.files.length} copies · {fmt(group.total_wasted)} wasted
                                                    </span>
                                                    {group.likely && (
                                                        <span className="ml-2 align-middle">
                                                            <Badge>Likely</Badge>
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={() =>
                                                    setDeleteConfig({ open: true, targets: group.files.slice(1).map((f) => f.path) })
                                                }
                                                title="Keep the first copy, trash the rest"
                                            >
                                                Keep first
                                            </Button>
                                        </div>
                                        {group.files.map((f) => (
                                            <div
                                                key={f.path}
                                                className="flex px-4 h-9 hover:bg-surface-2 transition-colors duration-120 text-xs items-center justify-between group/file"
                                            >
                                                <span className="mono text-text-muted truncate" title={f.path}>
                                                    {f.path}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteConfig({ open: true, targets: [f.path] })}
                                                    className="opacity-0 group-hover/file:opacity-100 focus:opacity-100 p-1 text-text-muted hover:text-danger rounded transition-opacity duration-120"
                                                    title="Move this copy to the Recycle Bin"
                                                    aria-label={`Move ${f.name} to the Recycle Bin`}
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <ConfirmModal
                isOpen={deleteConfig.open}
                title="Move duplicates to the Recycle Bin?"
                message={`Move ${deleteConfig.targets.length} file(s) to the Recycle Bin? You can undo for a few seconds.`}
                confirmLabel="Move to Bin"
                variant="warning"
                isLoading={false}
                onConfirm={confirmDelete}
                onCancel={() => setDeleteConfig({ open: false, targets: [] })}
            />
        </div>
    );
}
