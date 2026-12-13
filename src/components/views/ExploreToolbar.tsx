import { BarChartHorizontal, ChevronLeft, Grid2X2, Home, Info, PanelLeft, PieChart, RefreshCw, Search, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { CATEGORY_LABEL, getCategoryColor, sortCategoriesOtherLast } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { smartRefresh } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import type { FileCategory } from "../../types/scan";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BreadcrumbSegment, CollapsedSegments } from "./BreadcrumbSegment";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const VIEW_OPTIONS = [
    { value: "treemap" as const, label: <><Grid2X2 size={16} /> Map</>, title: "Treemap (1)" },
    { value: "pie" as const, label: <><PieChart size={16} /> Pie</>, title: "Pie chart (2)" },
    { value: "bar" as const, label: <><BarChartHorizontal size={16} /> Bar</>, title: "Bar chart (3)" },
];

interface ExploreToolbarProps {
    folderPath: string;
    /** Window is under 1280 px: the folder tree sits behind a toggle. */
    narrow?: boolean;
}

interface CategoryRow {
    category: string;
    size: number;
}

export function ExploreToolbar({ folderPath, narrow = false }: ExploreToolbarProps) {
    const fmt = useFormatBytes();
    const [typeOpen, setTypeOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const currentPath = useScanStore((s) => s.currentPath);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const viewMode = useScanStore((s) => s.viewMode);
    const setViewMode = useScanStore((s) => s.setViewMode);
    const treeOpen = useUiStore((s) => s.treeOpen);
    const setTreeOpen = useUiStore((s) => s.setTreeOpen);
    const searchQuery = useScanStore((s) => s.searchQuery);
    const setSearchQuery = useScanStore((s) => s.setSearchQuery);
    const categoryFilter = useScanStore((s) => s.categoryFilter);
    const setCategoryFilter = useScanStore((s) => s.setCategoryFilter);
    const extFilter = useScanStore((s) => s.extFilter);
    const setExtFilter = useScanStore((s) => s.setExtFilter);

    const { data: breakdown } = useCachedInvoke<CategoryRow[]>(
        "get_category_breakdown",
        { path: folderPath },
        { enabled: typeOpen && !!folderPath }
    );
    const types = useMemo(() => sortCategoriesOtherLast(breakdown ?? []).filter((c) => c.size > 0), [breakdown]);

    const segments = currentPath.slice(1);
    const crumbRef = useRef<HTMLDivElement>(null);
    const [hidden, setHidden] = useState(0);
    const [crumbWidth, setCrumbWidth] = useState(0);
    const pathKey = currentPath.join("\u0000");

    useLayoutEffect(() => {
        const el = crumbRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setCrumbWidth(el.clientWidth));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    // Recompute from scratch when the path or width changes, then collapse middle segments until it fits.
    useLayoutEffect(() => {
        setHidden(0);
    }, [pathKey, crumbWidth]);
    useLayoutEffect(() => {
        const el = crumbRef.current;
        if (!el) return;
        // Fold the leftmost segments into the "…" menu; the current folder always stays visible.
        if (el.scrollWidth > el.clientWidth && hidden < segments.length - 1) setHidden((h) => h + 1);
    }, [hidden, pathKey, crumbWidth, segments.length]);

    const canGoBack = currentPath.length > 1;
    const typeLabel =
        categoryFilter === "all"
            ? "All"
            : (CATEGORY_LABEL[categoryFilter as FileCategory] ?? categoryFilter);

    const rescan = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await smartRefresh(folderPath);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="bg-surface border-0 border-b border-border shrink-0 flex flex-col gap-2 px-3 py-2 z-10">
            <div className="flex items-center gap-3 min-w-0">
                <div ref={crumbRef} className="flex items-center gap-1 text-body text-text-muted overflow-hidden flex-1 min-w-0">
                    {canGoBack && (
                        <button
                            onClick={() => setCurrentPath(currentPath.slice(0, -1))}
                            className="p-1 rounded-md hover:bg-surface-2 text-text-muted hover:text-text transition-colors duration-120 shrink-0"
                            title="Go up (Esc, Ctrl+Backspace)"
                        >
                            <ChevronLeft size={16} />
                        </button>
                    )}
                    <button
                        onClick={() => setCurrentPath([currentPath[0]])}
                        className="p-1 rounded-md hover:bg-surface-2 hover:text-text transition-colors duration-120 shrink-0"
                        title="Go to root"
                    >
                        <Home size={16} />
                    </button>
                    {segments.map((_, i) => {
                        const targetIndex = i + 1;
                        if (i < hidden) {
                            if (i > 0) return null;
                            return (
                                <CollapsedSegments
                                    key="bc-collapsed"
                                    paths={Array.from({ length: hidden }, (_, k) => currentPath.slice(0, k + 2))}
                                    onNavigate={setCurrentPath}
                                />
                            );
                        }
                        return (
                            <BreadcrumbSegment
                                key={`bc-${i}`}
                                path={currentPath.slice(0, targetIndex + 1)}
                                isLast={targetIndex === currentPath.length - 1}
                                onNavigate={setCurrentPath}
                            />
                        );
                    })}
                </div>
                <Button size="sm" variant="secondary" onClick={() => void rescan()} pending={busy} icon={<RefreshCw size={16} />}>
                    Rescan
                </Button>
            </div>

            <div className="flex items-center gap-3 min-w-0">
                {narrow && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                size="sm"
                                variant="secondary"
                                aria-label="Folder tree"
                                aria-pressed={treeOpen}
                                onClick={() => setTreeOpen(!treeOpen)}
                                icon={<PanelLeft size={16} />}
                            />
                        </TooltipTrigger>
                        <TooltipContent>{treeOpen ? "Hide folder tree" : "Show folder tree"}</TooltipContent>
                    </Tooltip>
                )}
                <SegmentedControl value={viewMode} onChange={setViewMode} options={VIEW_OPTIONS} />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border focus-within:border-brand w-72 shrink-0">
                    <Search size={16} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Search files and folders"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-body w-full placeholder:text-text-subtle"
                    />
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span className="text-text-subtle shrink-0 inline-flex" tabIndex={0}>
                                <Info size={16} aria-hidden />
                            </span>
                        </TooltipTrigger>
                        <TooltipContent>Search tips: ext:mp4, &gt;500MB, older:1y, *.log</TooltipContent>
                    </Tooltip>
                    {searchQuery && (
                        <button onClick={() => setSearchQuery("")} className="text-text-subtle hover:text-text" aria-label="Clear search">
                            <X size={16} />
                        </button>
                    )}
                </div>

                <DropdownMenu open={typeOpen} onOpenChange={setTypeOpen}>
                    <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="secondary">
                            {categoryFilter !== "all" && (
                                <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ background: getCategoryColor(categoryFilter as FileCategory) }}
                                />
                            )}
                            Type: {typeLabel}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56 max-h-72">
                        <DropdownMenuRadioGroup value={categoryFilter} onValueChange={(v) => setCategoryFilter(v as typeof categoryFilter)}>
                            <DropdownMenuRadioItem value="all">All types</DropdownMenuRadioItem>
                            {types.length === 0 && (
                                <p className="px-2 py-3 text-meta text-text-muted">{breakdown === null ? "Loading…" : "No matching files"}</p>
                            )}
                            {types.map((c) => (
                                <DropdownMenuRadioItem key={c.category} value={c.category} className="justify-between">
                                    <span className="flex items-center gap-2 min-w-0">
                                        <span
                                            className="w-1.5 h-1.5 rounded-full shrink-0"
                                            style={{ background: getCategoryColor(c.category as FileCategory) }}
                                        />
                                        <span className="truncate">{CATEGORY_LABEL[c.category as FileCategory] ?? c.category}</span>
                                    </span>
                                    <span className="text-meta text-text-muted tabular-nums shrink-0">{fmt(c.size)}</span>
                                </DropdownMenuRadioItem>
                            ))}
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>

                {extFilter !== null && (
                    <button
                        onClick={() => setExtFilter(null)}
                        className={cn(
                            "inline-flex items-center gap-1 h-6 px-2 rounded-md text-meta font-medium mono",
                            "bg-brand-soft text-brand-text"
                        )}
                        title="Remove extension filter"
                    >
                        {extFilter ? `.${extFilter}` : "(no extension)"} <X size={16} />
                    </button>
                )}
            </div>
        </div>
    );
}