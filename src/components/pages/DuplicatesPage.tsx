import { useVirtualizer } from "@tanstack/react-virtual";
import { Copy, Search, ShieldCheck, Trash2, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelDuplicateScan, runDuplicateScan } from "../../lib/duplicates";
import { scheduleDeferredDeleteMany } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { cn } from "../../lib/utils";
import { useRowEntrance } from "../../lib/motion";
import { NAV_ITEMS } from "../../lib/nav";
import { useInsightsStore } from "../../stores/insightsStore";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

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
    const groups = useInsightsStore((s) => s.duplicateGroups);
    const setGroups = useInsightsStore((s) => s.setDuplicateGroups);
    const dupStatus = useInsightsStore((s) => s.dupStatus);
    const loading = dupStatus === "running";
    const progress = useInsightsStore((s) => s.dupProgress);
    const dupMode = useInsightsStore((s) => s.dupMode);
    const minSize = useInsightsStore((s) => s.dupMinSize);
    const [quickMin, setQuickMin] = useState(minSize);
    const [deepMin, setDeepMin] = useState(minSize);
    const [searchQuery, setSearchQuery] = useState("");
    const phaseStart = useRef<{ phase: string; at: number } | null>(null);
    const [deleteConfig, setDeleteConfig] = useState<{ open: boolean; targets: string[] }>({ open: false, targets: [] });

    const showChooser = groups === null && dupStatus === "idle";
    const hasResults = groups !== null;

    useEffect(() => {
        const p = progress;
        if (p && phaseStart.current?.phase !== p.phase) phaseStart.current = { phase: p.phase, at: Date.now() };
        if (!p) phaseStart.current = null;
    }, [progress]);

    const runScan = useCallback(
        async (mode: "quick" | "deep", size: number) => {
            if (!scanTree) return;
            phaseStart.current = null;
            try {
                await runDuplicateScan(mode, size);
            } catch (err) {
                if (String(err).includes("cancelled")) addToast("info", "Duplicate search cancelled");
                else addToast("error", `Duplicate search failed: ${err}`);
            }
        },
        [scanTree, addToast]
    );

    const cancelScan = () => cancelDuplicateScan();

    const q = searchQuery.toLowerCase();
    const list = groups ?? [];
    const filteredGroups = list.filter((g) => !q || g.files.some((f) => f.name.toLowerCase().includes(q)));
    const totalWasted = list.reduce((acc, g) => acc + g.total_wasted, 0);

    const scrollRef = useRef<HTMLDivElement>(null);
    const rowEntrance = useRowEntrance("duplicates", !loading && filteredGroups.length > 0);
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

    const useBytes = progress?.phase === "full_hash" && progress.bytes_total > 0;
    const done = progress ? (useBytes ? progress.bytes : progress.processed) : 0;
    const whole = progress ? (useBytes ? progress.bytes_total : progress.total) : 0;
    const pct = whole > 0 ? Math.min(100, (done / whole) * 100) : 0;
    const elapsed = phaseStart.current ? (Date.now() - phaseStart.current.at) / 1000 : 0;
    const eta = done > 0 && elapsed > 2 ? formatEta((elapsed * (whole - done)) / done) : "";
    const quickScan = dupMode === "quick";
    const phaseLabel =
        progress?.phase === "full_hash" ? "Comparing full contents" : quickScan ? "Sampling files" : "Reading file samples";

    const navIcon = NAV_ITEMS.find((n) => n.id === "duplicates")?.icon;

    return (
        <div className="flex-1 flex flex-col min-h-0 max-w-6xl w-full mx-auto">
            <PageHeader
                icon={navIcon}
                title="Duplicates"
                description={
                    hasResults ? `${list.length} groups, ${fmt(totalWasted)} wasted` : "Find identical files that waste space."
                }
            />

            {hasResults && !loading && (
                <div className="flex items-center gap-3 px-3 pb-3 shrink-0 flex-wrap">
                    <Badge>{dupMode === "quick" ? "Quick" : "Deep"}</Badge>
                    <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border w-64 focus-within:border-brand">
                        <Search size={16} className="text-text-subtle shrink-0" />
                        <input
                            type="text"
                            placeholder="Filter by name…"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="bg-transparent border-none outline-none text-body w-full placeholder:text-text-subtle"
                        />
                    </div>
                    <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setGroups(null)}>
                        New search
                    </Button>
                </div>
            )}

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 pb-3">
                {loading && (
                    <div className="surface-card p-4 mb-3 space-y-3">
                        <div className="flex items-center justify-between text-body gap-3">
                            <span className="font-medium">{phaseLabel}</span>
                            <Button variant="secondary" size="sm" onClick={cancelScan}>
                                Cancel
                            </Button>
                        </div>
                        <div className="flex items-center justify-between text-meta text-text-muted tabular-nums">
                            <span>
                                {useBytes ? `${fmt(done)} of ${fmt(whole)}` : whole > 0 ? `${done.toLocaleString()} of ${whole.toLocaleString()} files` : ""}
                            </span>
                            {eta && <span>{eta}</span>}
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden">
                            <div className="h-full bg-brand transition-[width] duration-180" style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                )}
                {!scanTree ? (
                    <EmptyState title="No scan loaded" description="Scan a drive or folder first, then look for duplicates." />
                ) : showChooser && !loading ? (
                    <div className="grid grid-cols-2 gap-4">
                        <div className="surface-card p-3 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <span className="size-10 rounded-lg bg-brand-soft text-brand-text flex items-center justify-center">
                                    <Zap size={20} />
                                </span>
                                <div>
                                    <p className="text-body font-semibold">Quick scan</p>
                                    <p className="text-body text-text-muted text-pretty">
                                        Same size plus sampled content. Fast; results are likely duplicates.
                                    </p>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <p className="text-meta text-text-muted">Minimum file size</p>
                                <SegmentedControl
                                    value={String(quickMin)}
                                    onChange={(v) => setQuickMin(Number(v))}
                                    options={MIN_SIZES.map((m) => ({ value: String(m.bytes), label: m.label }))}
                                />
                            </div>
                            <Button variant="default" className="mt-auto" onClick={() => void runScan("quick", quickMin)}>
                                Start quick scan
                            </Button>
                        </div>
                        <div className="surface-card p-3 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <span className="size-10 rounded-lg bg-brand-soft text-brand-text flex items-center justify-center">
                                    <ShieldCheck size={20} />
                                </span>
                                <div>
                                    <p className="text-body font-semibold">Deep scan</p>
                                    <p className="text-body text-text-muted text-pretty">
                                        Compares whole files byte by byte. Slower; exact matches.
                                    </p>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <p className="text-meta text-text-muted">Minimum file size</p>
                                <SegmentedControl
                                    value={String(deepMin)}
                                    onChange={(v) => setDeepMin(Number(v))}
                                    options={MIN_SIZES.map((m) => ({ value: String(m.bytes), label: m.label }))}
                                />
                            </div>
                            <Button variant="default" className="mt-auto" onClick={() => void runScan("deep", deepMin)}>
                                Start deep scan
                            </Button>
                        </div>
                    </div>
                ) : groups === null ? (
                    loading ? null : (
                        <EmptyState icon={<Copy size={20} />} title="Ready to search" description="Choose a scan mode to begin." />
                    )
                ) : list.length === 0 ? (
                    loading ? null : <EmptyState icon={<Copy size={20} />} title="No duplicates found" />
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
                                    <div className={cn("surface-card overflow-hidden", rowEntrance(vr.index).className)} style={rowEntrance(vr.index).style}>
                                        <div className="flex items-center justify-between px-3 py-2 border-b border-divider gap-3">
                                            <div className="min-w-0">
                                                <p className="text-body font-medium tabular-nums">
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
                                                className="flex px-4 h-9 hover:bg-surface-2 transition-colors duration-120 text-meta items-center justify-between group/file"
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
                                                    <Trash2 size={16} />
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
                onConfirm={confirmDelete}
                onCancel={() => setDeleteConfig({ open: false, targets: [] })}
            />
        </div>
    );
}