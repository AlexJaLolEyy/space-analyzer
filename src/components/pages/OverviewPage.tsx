import { ArrowRight, Search } from "lucide-react";
import { useMemo } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { useScanDrive } from "../../hooks/useScanDrive";
import {
    CATEGORY_LABEL,
    categoryBarBackground,
    deltaClass,
    getCategoryColor,
    sortCategoriesOtherLast,
    usageTextClass,
} from "../../lib/colors";
import { NAV_ITEMS } from "../../lib/nav";
import { cn } from "../../lib/utils";
import { formatDate, formatDelta, timeAgo, useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { useInsightsStore } from "../../stores/insightsStore";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import type { ChangesSummary, FileCategory, ScanNode } from "../../types/scan";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Card } from "../ui/Card";
import { PageHeader } from "../ui/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "../ui/Reveal";
import { Stat } from "../ui/Stat";

interface CategoryEntry {
    category: string;
    size: number;
}

function parentDir(p: string): string {
    const norm = p.replace(/[/\\]+$/, "");
    const i = Math.max(norm.lastIndexOf("\\"), norm.lastIndexOf("/"));
    return i <= 0 ? norm : norm.slice(0, i);
}

export function OverviewPage() {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const drive = useScanDrive();
    const scanTree = useScanStore((s) => s.scanTree);
    const scanInfo = useScanStore((s) => s.scanInfo);
    const deltasVersion = useScanStore((s) => s.deltasVersion);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);
    const setTypesCategory = useUiStore((s) => s.setTypesCategory);
    const setPage = useUiStore((s) => s.setPage);
    const duplicatesWasted = useInsightsStore((s) => s.duplicatesWasted);

    const root = scanTree?.path;

    const { data: categoriesData } = useCachedInvoke<CategoryEntry[]>(
        "get_category_breakdown",
        { path: root ?? "" },
        { enabled: !!root }
    );
    const { data: topFilesData } = useCachedInvoke<ScanNode[]>("get_top_files", { n: 5 }, { enabled: !!scanTree });
    const { data: cleanupCats } = useCachedInvoke<{ size: number; action: string }[]>("get_cleanup_categories", undefined, {
        enabled: !!root,
    });
    const { data: changes } = useCachedInvoke<ChangesSummary>(
        "get_changes_summary",
        { n: 5 },
        { enabled: !!root, deltasVersion }
    );

    const categories = useMemo(
        () => sortCategoriesOtherLast(categoriesData ?? []),
        [categoriesData]
    );
    const topFiles = topFilesData ?? [];
    const cleanupBytes = useMemo(() => {
        if (!cleanupCats) return null;
        return cleanupCats.filter((c) => c.action !== "manual").reduce((a, c) => a + c.size, 0);
    }, [cleanupCats]);

    const topFolders = useMemo(() => {
        if (!scanTree) return [];
        return scanTree.children
            .filter((c) => c.is_dir)
            .map((c) => ({ node: c, size: nodeSize(c, mode) }))
            .sort((a, b) => b.size - a.size)
            .slice(0, 6);
    }, [scanTree, mode]);

    if (!scanTree) return null;

    const folderCount = scanTree.children.filter((c) => c.is_dir).length;
    const scanned = nodeSize(scanTree, mode);
    const capacity = drive?.total_bytes ?? 0;
    const osUsed = drive?.used_bytes ?? 0;
    const free = drive?.free_bytes ?? 0;
    const barTotal = capacity > 0 ? capacity : scanned;
    const notScanned = capacity > 0 ? Math.max(0, osUsed - scanned) : 0;
    const catTotal = categories.reduce((a, c) => a + c.size, 0);
    // scale category sizes so on-disk mode and rounding never overflow the bar
    const catScale = catTotal > 0 ? scanned / catTotal : 1;
    const pctOf = (n: number) => (barTotal > 0 ? (n / barTotal) * 100 : 0);
    const freePct = capacity > 0 ? (free / capacity) * 100 : 0;

    const openFolder = (path: string) => {
        navigateToAbsolutePath(path);
        setPage("explore");
    };
    const openType = (category: string) => {
        setTypesCategory(category);
        setPage("types");
    };

    const reclaimable = (cleanupBytes ?? 0) + (duplicatesWasted ?? 0);
    const navIcon = NAV_ITEMS.find((n) => n.id === "overview")?.icon;

    return (
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto max-w-6xl w-full mx-auto">
            <PageHeader
                icon={navIcon}
                title="Overview"
                description={drive?.name || drive?.mount_point || scanTree.name}
                actions={
                    <Button variant="secondary" onClick={() => setPage("explore")}>
                        Explore <ArrowRight size={16} />
                    </Button>
                }
            />
            <div className="px-3 pb-3 flex flex-col gap-3 w-full">
                <Card className="gap-3">
                    <div className="flex flex-wrap gap-x-10 gap-y-3">
                        <Stat
                            size="lg"
                            label="Used"
                            value={fmt(osUsed > 0 ? osUsed : scanned)}
                            hint={capacity > 0 ? `of ${fmt(capacity)}` : "scanned"}
                        />
                        <Stat size="lg" label="Files" value={scanTree.file_count.toLocaleString()} />
                        <Stat size="lg" label="Folders in root" value={folderCount.toLocaleString()} />
                        {capacity > 0 && (
                            <Stat
                                size="lg"
                                label="Free"
                                value={fmt(free)}
                                hint={
                                    <span className={cn("font-medium tabular-nums", usageTextClass(100 - freePct))}>
                                        {freePct.toFixed(0)}% free
                                    </span>
                                }
                            />
                        )}
                    </div>

                    <div className="flex flex-col gap-2">
                        {categoriesData === null ? (
                            <>
                                <Skeleton className="h-3 w-full rounded-full" />
                                <Skeleton className="h-4 w-2/3 max-w-md" />
                            </>
                        ) : (
                        <Reveal className="flex flex-col gap-2">
                        <div className="flex h-3 w-full rounded-full overflow-hidden bg-surface-2 gap-px" role="img" aria-label="Space by category">
                            {categories.map((c) => (
                                <div
                                    key={c.category}
                                    title={`${CATEGORY_LABEL[c.category as FileCategory] ?? c.category}: ${fmt(c.size * catScale)}`}
                                    style={{
                                        width: `${pctOf(c.size * catScale)}%`,
                                        background: categoryBarBackground(c.category as FileCategory),
                                    }}
                                />
                            ))}
                            {notScanned > 0 && (
                                <div
                                    title={`System / not scanned: ${fmt(notScanned)}`}
                                    style={{ width: `${pctOf(notScanned)}%`, background: "var(--surface-3)" }}
                                />
                            )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-text-muted">
                            {categories.slice(0, 6).map((c) => (
                                <span key={c.category} className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full" style={{ background: getCategoryColor(c.category as FileCategory) }} />
                                    {CATEGORY_LABEL[c.category as FileCategory] ?? c.category}{" "}
                                    <span className="text-text tabular-nums">{fmt(c.size * catScale)}</span>
                                </span>
                            ))}
                            {notScanned > 0 && (
                                <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-surface-3 border border-border" />
                                    System / not scanned <span className="text-text tabular-nums">{fmt(notScanned)}</span>
                                </span>
                            )}
                            {capacity > 0 && (
                                <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-surface-2 border border-border" />
                                    Free <span className="text-text tabular-nums">{fmt(free)}</span>
                                </span>
                            )}
                        </div>
                        </Reveal>
                        )}
                    </div>
                </Card>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <Card title="Top folders">
                        <div className="flex flex-col gap-1">
                            {topFolders.map(({ node, size }) => (
                                <button
                                    key={node.path}
                                    onClick={() => openFolder(node.path)}
                                    className="group flex flex-col gap-1 rounded-md px-2 py-2 -mx-2 text-left hover:bg-surface-2 transition-colors duration-120"
                                >
                                    <span className="flex items-center justify-between gap-3 text-body">
                                        <span className="truncate text-text" title={node.path}>
                                            {node.name}
                                        </span>
                                        <span className="shrink-0 tabular-nums text-text">{fmt(size)}</span>
                                    </span>
                                    <span className="h-1 rounded-full bg-surface-3 overflow-hidden">
                                        <span
                                            className="block h-full rounded-full bg-brand/70"
                                            style={{ width: `${scanned > 0 ? (size / scanned) * 100 : 0}%` }}
                                        />
                                    </span>
                                </button>
                            ))}
                            {topFolders.length === 0 && <p className="text-body text-text-muted">No folders found.</p>}
                        </div>
                    </Card>

                    <Card
                        title="Space by type"
                        action={
                            <Button variant="ghost" size="sm" onClick={() => setPage("types")}>
                                See all
                            </Button>
                        }
                    >
                        <div className="flex flex-col gap-1">
                            {categories.slice(0, 7).map((c) => (
                                <button
                                    key={c.category}
                                    onClick={() => openType(c.category)}
                                    className="flex items-center justify-between gap-3 rounded-md px-2 py-2 -mx-2 text-body hover:bg-surface-2 transition-colors duration-120"
                                >
                                    <span className="flex items-center gap-2 text-text">
                                        <span className="w-2 h-2 rounded-full" style={{ background: getCategoryColor(c.category as FileCategory) }} />
                                        {CATEGORY_LABEL[c.category as FileCategory] ?? c.category}
                                    </span>
                                    <span className="tabular-nums text-text">
                                        {fmt(c.size * catScale)}
                                        <span className="text-text-subtle ml-2 text-meta">
                                            {scanned > 0 ? ((c.size * catScale) / scanned * 100).toFixed(0) : 0}%
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </Card>

                    <Card
                        title={
                            changes?.since
                                ? `${changes.origin === 1 ? "Since background snapshot" : "Since"} ${formatDate(changes.since * 1000)}`
                                : "Changes since last scan"
                        }
                    >
                        {changes?.since ? (
                            <div className="flex flex-col gap-2">
                                <p
                                    className={cn(
                                        "text-xl font-semibold tabular-nums",
                                        changes.total_delta === 0 ? "text-text" : deltaClass(changes.total_delta)
                                    )}
                                >
                                    {changes.total_delta === 0 ? "No change" : formatDelta(changes.total_delta, fmt)}
                                </p>
                                <div className="flex flex-col gap-1">
                                    {changes.top.map((n) => (
                                        <button
                                            key={n.path}
                                            onClick={() => openFolder(n.path)}
                                            className="flex justify-between items-center gap-3 rounded-md px-2 py-2 -mx-2 text-body text-left hover:bg-surface-2 transition-colors duration-120"
                                        >
                                            <span className="truncate text-text" title={n.path}>
                                                {n.name}
                                            </span>
                                            <span className={cn("shrink-0 tabular-nums", deltaClass(n.delta ?? 0))}>
                                                {formatDelta(n.delta ?? 0, fmt)}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <p className="text-body text-text-muted">Scan this location again later and the biggest changes will show up here.</p>
                        )}
                    </Card>

                    <Card
                        title="Largest files"
                        action={
                            <Button variant="ghost" size="sm" onClick={() => setPage("largest")}>
                                See all
                            </Button>
                        }
                    >
                        <div className="flex flex-col gap-1">
                            {topFiles.map((f) => (
                                <button
                                    key={f.path}
                                    onClick={() => openFolder(parentDir(f.path))}
                                    className="flex justify-between items-center gap-3 rounded-md px-2 py-2 -mx-2 text-body text-left hover:bg-surface-2 transition-colors duration-120"
                                >
                                    <span className="truncate text-text" title={f.path}>
                                        {f.name}
                                    </span>
                                    <span className="shrink-0 tabular-nums text-text">{fmt(nodeSize(f, mode))}</span>
                                </button>
                            ))}
                            {topFiles.length === 0 && <p className="text-body text-text-muted">No files found.</p>}
                        </div>
                    </Card>

                    <Card
                        title="Reclaimable space"
                        className="lg:col-span-2"
                        action={
                            <Button variant="ghost" size="sm" onClick={() => setPage("cleanup")}>
                                Open Cleanup
                            </Button>
                        }
                    >
                        <div className="flex flex-wrap items-end gap-x-10 gap-y-2">
                            <Stat size="lg" label="Estimated total" value={cleanupBytes === null ? "…" : fmt(reclaimable)} />
                            <Stat label="Cleanup suggestions" value={cleanupBytes === null ? "…" : fmt(cleanupBytes)} />
                            <Stat
                                label="Duplicates"
                                value={
                                    duplicatesWasted === null ? (
                                        <span className="flex items-center gap-2 text-xl font-semibold">
                                            Not searched
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        aria-label="Search for duplicates"
                                                        onClick={() => setPage("duplicates")}
                                                    >
                                                        <Search size={16} />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>Search for duplicates</TooltipContent>
                                            </Tooltip>
                                        </span>
                                    ) : (
                                        fmt(duplicatesWasted)
                                    )
                                }
                            />
                        </div>
                    </Card>
                </div>

                <p className="text-meta text-text-subtle">
                    {scanInfo ? `${scanInfo.engine} scan · ${(scanInfo.elapsedMs / 1000).toFixed(1)} s · ${timeAgo(scanInfo.scannedAt)}` : ""}
                </p>
            </div>
        </div>
    );
}
