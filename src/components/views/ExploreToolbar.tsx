import { BarChartHorizontal, ChevronLeft, ChevronRight, Grid2X2, Home, LayoutList, PieChart, RefreshCw, Search, X } from "lucide-react";
import { getCategoryColor } from "../../lib/colors";
import { smartRefresh } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useSettingsStore } from "../../stores/settingsStore";
import type { FileCategory } from "../../types/scan";
import { SegmentedControl } from "../ui/SegmentedControl";

const VIEW_OPTIONS = [
    { value: "list" as const, label: <><LayoutList size={14} /> List</>, title: "List view (1)" },
    { value: "pie" as const, label: <><PieChart size={14} /> Pie</>, title: "Pie view (2)" },
    { value: "bar" as const, label: <><BarChartHorizontal size={14} /> Bar</>, title: "Bar view (3)" },
    { value: "treemap" as const, label: <><Grid2X2 size={14} /> Map</>, title: "Treemap view (4)" },
];

const CATEGORY_CHIPS: { id: FileCategory; label: string }[] = [
    { id: "Video", label: "Videos" },
    { id: "Image", label: "Images" },
    { id: "Audio", label: "Audio" },
    { id: "Archive", label: "Archives" },
    { id: "Document", label: "Documents" },
    { id: "Code", label: "Code" },
    { id: "Executable", label: "Executables" },
    { id: "System", label: "System" },
    { id: "Database", label: "Databases" },
    { id: "Font", label: "Fonts" },
    { id: "Other", label: "Other" },
];

interface ExploreToolbarProps {
    /** Absolute path of the folder being shown, used by the refresh button. */
    folderPath: string;
}

/** Breadcrumbs, view switcher, search, shared type filter and the size mode, in one sticky bar. */
export function ExploreToolbar({ folderPath }: ExploreToolbarProps) {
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
    const sizeMode = useSettingsStore((s) => s.sizeMode);
    const setSizeMode = useSettingsStore((s) => s.setSizeMode);

    const canGoBack = currentPath.length > 1;
    const chip = (active: boolean) =>
        cn(
            "inline-flex items-center gap-1.5 h-6 px-2 rounded-[6px] text-xs font-medium whitespace-nowrap shrink-0",
            "transition-colors duration-120 ease-[cubic-bezier(0.2,0,0,1)]",
            active ? "bg-accent-soft text-accent-text" : "text-text-muted hover:bg-surface-2 hover:text-text"
        );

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

                <button
                    onClick={() => void smartRefresh(folderPath)}
                    title="Refresh this folder from disk"
                    className="p-1.5 rounded-md hover:bg-surface-2 text-text-muted hover:text-text transition-colors duration-120 shrink-0"
                >
                    <RefreshCw size={14} />
                </button>
                <SegmentedControl
                    size="sm"
                    value={sizeMode}
                    onChange={setSizeMode}
                    options={[
                        { value: "logical", label: "Size", title: "Logical file size" },
                        { value: "disk", label: "On disk", title: "Allocated size on disk (clusters)" },
                    ]}
                />
            </div>

            <div className="flex items-center gap-3 min-w-0">
                <SegmentedControl value={viewMode} onChange={setViewMode} options={VIEW_OPTIONS} />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border focus-within:border-accent w-72 shrink-0">
                    <Search size={13} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Search…  ext:mp4  >500MB  older:1y  *.log"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-sm w-full placeholder:text-text-subtle"
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery("")} className="text-text-subtle hover:text-text" aria-label="Clear search">
                            <X size={12} />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1">
                    <button onClick={() => setCategoryFilter("all")} className={chip(categoryFilter === "all")}>
                        All types
                    </button>
                    {CATEGORY_CHIPS.map((c) => (
                        <button
                            key={c.id}
                            onClick={() => setCategoryFilter(categoryFilter === c.id ? "all" : c.id)}
                            className={chip(categoryFilter === c.id)}
                        >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ background: getCategoryColor(c.id) }} />
                            {c.label}
                        </button>
                    ))}
                    {extFilter !== null && (
                        <button onClick={() => setExtFilter(null)} className={cn(chip(true), "mono")} title="Remove extension filter">
                            {extFilter ? `.${extFilter}` : "(no extension)"} <X size={11} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
