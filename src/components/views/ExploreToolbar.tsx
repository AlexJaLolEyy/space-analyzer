import { BarChartHorizontal, ChevronLeft, ChevronRight, Grid2X2, Home, Info, LayoutList, PieChart, RefreshCw, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { CATEGORY_LABEL, getCategoryColor, sortCategoriesOtherLast } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { smartRefresh } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import type { FileCategory } from "../../types/scan";
import { Button } from "../ui/Button";
import { Popover } from "../ui/Popover";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Tooltip } from "../ui/Tooltip";

const VIEW_OPTIONS = [
    { value: "list" as const, label: <><LayoutList size={14} /> List</>, title: "List view (1)" },
    { value: "pie" as const, label: <><PieChart size={14} /> Pie</>, title: "Pie view (2)" },
    { value: "bar" as const, label: <><BarChartHorizontal size={14} /> Bar</>, title: "Bar view (3)" },
    { value: "treemap" as const, label: <><Grid2X2 size={14} /> Map</>, title: "Treemap view (4)" },
];

interface ExploreToolbarProps {
    folderPath: string;
}

interface CategoryRow {
    category: string;
    size: number;
}

export function ExploreToolbar({ folderPath }: ExploreToolbarProps) {
    const fmt = useFormatBytes();
    const [typeOpen, setTypeOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const currentPath = useScanStore((s) => s.currentPath);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const viewMode = useScanStore((s) => s.viewMode);
    const setViewMode = useScanStore((s) => s.setViewMode);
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
        <div className="frost border-0 border-b border-border shrink-0 flex flex-col gap-2 px-4 py-2.5 z-10">
            <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-1 text-sm text-text-muted overflow-hidden flex-1 min-w-0">
                    {canGoBack && (
                        <button
                            onClick={() => setCurrentPath(currentPath.slice(0, -1))}
                            className="p-1 rounded-md hover:bg-surface-2 text-text-muted hover:text-text transition-colors duration-120 shrink-0"
                            title="Go up (Esc, Ctrl+Backspace)"
                        >
                            <ChevronLeft size={15} />
                        </button>
                    )}
                    <button
                        onClick={() => setCurrentPath([currentPath[0]])}
                        className="p-1 rounded-md hover:bg-surface-2 hover:text-text transition-colors duration-120 shrink-0"
                        title="Go to root"
                    >
                        <Home size={14} />
                    </button>
                    {currentPath.slice(1).map((segment, i) => {
                        const targetIndex = i + 1;
                        const isLast = targetIndex === currentPath.length - 1;
                        return (
                            <span key={`bc-${i}`} className="flex items-center gap-1 min-w-0">
                                <ChevronRight size={12} className="text-text-subtle shrink-0" />
                                <button
                                    onClick={() => !isLast && setCurrentPath(currentPath.slice(0, targetIndex + 1))}
                                    className={cn(
                                        "truncate max-w-36 rounded px-1 transition-colors duration-120",
                                        isLast ? "text-text font-medium pointer-events-none" : "hover:text-text hover:bg-surface-2"
                                    )}
                                    title={segment}
                                >
                                    {segment}
                                </button>
                            </span>
                        );
                    })}
                </div>
                <Button size="sm" variant="secondary" onClick={() => void rescan()} disabled={busy}>
                    <RefreshCw size={13} className={busy ? "animate-spin" : ""} /> Rescan
                </Button>
            </div>

            <div className="flex items-center gap-3 min-w-0">
                <SegmentedControl value={viewMode} onChange={setViewMode} options={VIEW_OPTIONS} />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border focus-within:border-accent w-72 shrink-0">
                    <Search size={13} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Search files and folders"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-sm w-full placeholder:text-text-subtle"
                    />
                    <Tooltip label="Search tips: ext:mp4, >500MB, older:1y, *.log">
                        <span className="text-text-subtle shrink-0 inline-flex" tabIndex={0}>
                            <Info size={13} aria-hidden />
                        </span>
                    </Tooltip>
                    {searchQuery && (
                        <button onClick={() => setSearchQuery("")} className="text-text-subtle hover:text-text" aria-label="Clear search">
                            <X size={12} />
                        </button>
                    )}
                </div>

                <Popover
                    open={typeOpen}
                    onClose={() => setTypeOpen(false)}
                    align="start"
                    trigger={
                        <Button size="sm" variant="secondary" onClick={() => setTypeOpen((v) => !v)}>
                            {categoryFilter !== "all" && (
                                <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ background: getCategoryColor(categoryFilter as FileCategory) }}
                                />
                            )}
                            Type: {typeLabel}
                        </Button>
                    }
                >
                    <div className="w-56 max-h-72 overflow-y-auto p-1">
                        <button
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2"
                            onClick={() => {
                                setCategoryFilter("all");
                                setTypeOpen(false);
                            }}
                        >
                            All types
                        </button>
                        {types.length === 0 && (
                            <p className="px-2 py-3 text-xs text-text-muted">{breakdown === null ? "Loading…" : "No matching files"}</p>
                        )}
                        {types.map((c) => (
                            <button
                                key={c.category}
                                className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2"
                                onClick={() => {
                                    setCategoryFilter(c.category);
                                    setTypeOpen(false);
                                }}
                            >
                                <span className="flex items-center gap-2 min-w-0">
                                    <span
                                        className="w-1.5 h-1.5 rounded-full shrink-0"
                                        style={{ background: getCategoryColor(c.category as FileCategory) }}
                                    />
                                    <span className="truncate">{CATEGORY_LABEL[c.category as FileCategory] ?? c.category}</span>
                                </span>
                                <span className="text-xs text-text-muted tabular-nums shrink-0">{fmt(c.size)}</span>
                            </button>
                        ))}
                    </div>
                </Popover>

                {extFilter !== null && (
                    <button
                        onClick={() => setExtFilter(null)}
                        className={cn(
                            "inline-flex items-center gap-1 h-6 px-2 rounded-[6px] text-xs font-medium mono",
                            "bg-accent-soft text-accent-text"
                        )}
                        title="Remove extension filter"
                    >
                        {extFilter ? `.${extFilter}` : "(no extension)"} <X size={11} />
                    </button>
                )}
            </div>
        </div>
    );
}