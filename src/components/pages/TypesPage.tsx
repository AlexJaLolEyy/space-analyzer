import { ChevronLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { getCategoryIcon } from "../../lib/categoryIcons";
import { CATEGORY_LABEL, categoryBarBackground, getCategoryColor, sortCategoriesOtherLast } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { NAV_ITEMS } from "../../lib/nav";
import { useSizeMode } from "../../lib/nodeSize";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import type { ExtDrill, ExtStat, FileCategory } from "../../types/scan";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";

interface CategoryEntry {
    category: string;
    size: number;
}

type DrillTab = "folders" | "files";

function parentDir(p: string): string {
    const norm = p.replace(/[/\\]+$/, "");
    const i = Math.max(norm.lastIndexOf("\\"), norm.lastIndexOf("/"));
    if (i <= 0) return norm;
    return norm.slice(0, i);
}

function relPath(root: string, full: string): string {
    const r = root.replace(/[/\\]+$/, "");
    if (full.startsWith(r)) {
        const rest = full.slice(r.length).replace(/^[/\\]+/, "");
        return rest || ".";
    }
    return full;
}

/** What the scan is made of: categories on the left, extensions or drill detail on the right. */
export function TypesPage() {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const scanTree = useScanStore((s) => s.scanTree);
    const setCategoryFilter = useScanStore((s) => s.setCategoryFilter);
    const setExtFilter = useScanStore((s) => s.setExtFilter);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);
    const setPage = useUiStore((s) => s.setPage);
    const typesCategory = useUiStore((s) => s.typesCategory);
    const setTypesCategory = useUiStore((s) => s.setTypesCategory);
    const [drillExt, setDrillExt] = useState<string | null>(null);
    const [drillCategory, setDrillCategory] = useState<FileCategory>("Other");
    const [drillTab, setDrillTab] = useState<DrillTab>("folders");

    const root = scanTree?.path ?? "";

    const { data: categoriesData } = useCachedInvoke<CategoryEntry[]>(
        "get_category_breakdown",
        { path: root },
        { enabled: !!root }
    );
    const { data: extsData } = useCachedInvoke<ExtStat[]>("get_extension_stats", { n: 500 }, { enabled: !!root });
    const { data: drillData } = useCachedInvoke<ExtDrill>(
        "get_ext_drilldown",
        { ext: drillExt ?? "" },
        { enabled: !!root && drillExt !== null }
    );

    const categories = useMemo(() => sortCategoriesOtherLast(categoriesData ?? []), [categoriesData]);
    const exts = extsData ?? [];

    const catTotal = categories.reduce((a, c) => a + c.size, 0);
    const selected = typesCategory;
    const rows = useMemo(() => {
        const list = selected ? exts.filter((e) => e.category === selected) : exts;
        const key = (e: ExtStat) => (mode === "disk" ? e.alloc : e.size);
        return [...list].sort((a, b) => key(b) - key(a)).slice(0, 100);
    }, [exts, selected, mode]);
    const rowMax = rows.length > 0 ? Math.max(1, ...rows.map((e) => (mode === "disk" ? e.alloc : e.size))) : 1;

    const openInExplore = (folderPath: string) => {
        setCategoryFilter(drillCategory);
        setExtFilter(drillExt);
        navigateToAbsolutePath(folderPath);
        setPage("explore");
    };

    const startDrill = (e: ExtStat) => {
        setDrillExt(e.ext);
        setDrillCategory(e.category);
        setDrillTab("folders");
    };

    const extLabel = drillExt === "" || drillExt === null ? "(no extension)" : `.${drillExt}`;
    const drillStat = drillExt !== null ? exts.find((r) => r.ext === drillExt) : undefined;
    const extFileCount = drillStat?.count ?? 0;
    const extTotalSize = drillStat ? (mode === "disk" ? drillStat.alloc : drillStat.size) : 0;

    if (!scanTree) return null;

    const navIcon = NAV_ITEMS.find((n) => n.id === "types")?.icon;

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                icon={navIcon}
                title="File types"
                description="What your space is made of. Pick a type to see its extensions, then drill into folders and files."
            />
            <div className="flex-1 min-h-0 px-3 pb-3 grid grid-cols-[18rem_minmax(0,1fr)] gap-3">
                <div className="surface-card overflow-y-auto p-2 flex flex-col gap-1">
                    {categoriesData === undefined ? (
                        <div className="p-2 space-y-2">
                            {Array.from({ length: 8 }).map((_, i) => (
                                <Skeleton key={i} className="h-10 w-full" />
                            ))}
                        </div>
                    ) : (
                        <>
                            <button
                                onClick={() => {
                                    setTypesCategory(null);
                                    setDrillExt(null);
                                }}
                                className={cn(
                                    "flex items-center justify-between gap-3 h-9 px-3 rounded-md text-body text-left transition-colors duration-120",
                                    selected === null ? "bg-brand-soft text-brand-text" : "hover:bg-surface-2"
                                )}
                            >
                                All types
                                <span className="tabular-nums text-text-muted">{fmt(catTotal)}</span>
                            </button>
                            {categories.map((c) => (
                                <button
                                    key={c.category}
                                    onClick={() => {
                                        setTypesCategory(c.category);
                                        setDrillExt(null);
                                    }}
                                    className={cn(
                                        "flex flex-col gap-1 px-3 py-2 rounded-md text-left transition-colors duration-120",
                                        selected === c.category ? "bg-brand-soft" : "hover:bg-surface-2"
                                    )}
                                >
                                    <span className="flex items-center justify-between gap-3 text-body">
                                        <span className="flex items-center gap-2">
                                            <span
                                                className="w-2 h-2 rounded-full"
                                                style={{ background: getCategoryColor(c.category as FileCategory) }}
                                            />
                                            {CATEGORY_LABEL[c.category as FileCategory] ?? c.category}
                                        </span>
                                        <span className="tabular-nums">{fmt(c.size)}</span>
                                    </span>
                                    <span className="h-1 rounded-full bg-surface-3 overflow-hidden">
                                        <span
                                            className="block h-full rounded-full"
                                            style={{
                                                width: `${catTotal > 0 ? (c.size / catTotal) * 100 : 0}%`,
                                                background: categoryBarBackground(c.category as FileCategory),
                                            }}
                                        />
                                    </span>
                                </button>
                            ))}
                        </>
                    )}
                </div>

                <div className="surface-card overflow-y-auto min-h-0 flex flex-col">
                    {drillExt !== null ? (
                        <>
                            <div className="px-3 py-2 border-b border-border shrink-0 space-y-3">
                                <div className="flex items-start gap-2 min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => setDrillExt(null)}
                                        className="shrink-0 p-1 rounded-md hover:bg-surface-2 text-text-muted"
                                        aria-label="Back to extensions"
                                    >
                                        <ChevronLeft size={18} />
                                    </button>
                                    <div className="min-w-0">
                                        <p className="text-body font-medium truncate">
                                            <span className="mono">{extLabel}</span>
                                            {drillData != null && (
                                                <span className="text-text-muted font-normal">
                                                    {" "}
                                                    — {extFileCount.toLocaleString()} files in{" "}
                                                    {drillData.total_folders.toLocaleString()} folders — {fmt(extTotalSize)}
                                                </span>
                                            )}
                                        </p>
                                    </div>
                                </div>
                                <SegmentedControl
                                    value={drillTab}
                                    onChange={setDrillTab}
                                    options={[
                                        { value: "folders", label: "Folders" },
                                        { value: "files", label: "Largest files" },
                                    ]}
                                />
                            </div>
                            {drillData == null ? (
                                <div className="p-4 space-y-2">
                                    {Array.from({ length: 6 }).map((_, i) => (
                                        <Skeleton key={i} className="h-10 w-full" />
                                    ))}
                                </div>
                            ) : drillTab === "folders" ? (
                                drillData.folders.length === 0 ? (
                                    <EmptyState title="No folders with this extension" />
                                ) : (
                                    <>
                                        <div className="grid grid-cols-[minmax(0,1fr)_5rem_6rem] gap-3 px-4 h-9 items-center text-meta text-text-muted border-b border-border sticky top-0 bg-surface-1">
                                            <span>Folder</span>
                                            <span className="text-right">Files</span>
                                            <span className="text-right">Size</span>
                                        </div>
                                        {(() => {
                                            const fMax = Math.max(
                                                1,
                                                ...drillData.folders.map((f) => (mode === "disk" ? f.alloc : f.size))
                                            );
                                            return drillData.folders.map((f) => {
                                                const size = mode === "disk" ? f.alloc : f.size;
                                                return (
                                                    <button
                                                        key={f.path}
                                                        type="button"
                                                        onClick={() => openInExplore(f.path)}
                                                        className="relative w-full grid grid-cols-[minmax(0,1fr)_5rem_6rem] gap-3 px-4 h-10 items-center text-body text-left hover:bg-surface-2 transition-colors duration-120"
                                                    >
                                                        <span className="mono text-meta truncate" title={f.path}>
                                                            {relPath(root, f.path)}
                                                        </span>
                                                        <span className="text-right tabular-nums text-text-muted">
                                                            {f.count.toLocaleString()}
                                                        </span>
                                                        <span className="text-right tabular-nums">{fmt(size)}</span>
                                                        <span
                                                            className="absolute left-0 bottom-0 h-0.5 bg-brand/40"
                                                            style={{ width: `${(size / fMax) * 100}%` }}
                                                        />
                                                    </button>
                                                );
                                            });
                                        })()}
                                    </>
                                )
                            ) : drillData.files.length === 0 ? (
                                <EmptyState title="No files found" />
                            ) : (
                                <>
                                    <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3 px-4 h-9 items-center text-meta text-text-muted border-b border-border sticky top-0 bg-surface-1">
                                        <span>File</span>
                                        <span className="text-right">Size</span>
                                    </div>
                                    {drillData.files.map((f) => {
                                        const size = mode === "disk" ? f.alloc : f.size;
                                        const color = getCategoryColor(f.category);
                                        return (
                                            <button
                                                key={f.path}
                                                type="button"
                                                onClick={() => openInExplore(parentDir(f.path))}
                                                className="w-full grid grid-cols-[minmax(0,1fr)_6rem] gap-3 px-3 py-1 text-left hover:bg-surface-2 transition-colors duration-120 items-center"
                                            >
                                                <span className="flex items-center gap-2 min-w-0">
                                                    <span
                                                        className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-text-muted"
                                                        style={{ background: `color-mix(in srgb, ${color} 14%, transparent)` }}
                                                    >
                                                        {getCategoryIcon(f.category, false)}
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="text-body truncate block" title={f.name}>
                                                            {f.name}
                                                        </span>
                                                        <span className="text-meta text-text-subtle mono truncate block" title={f.path}>
                                                            {relPath(root, f.path)}
                                                        </span>
                                                    </span>
                                                </span>
                                                <span className="text-right tabular-nums text-body">{fmt(size)}</span>
                                            </button>
                                        );
                                    })}
                                </>
                            )}
                        </>
                    ) : extsData === undefined ? (
                        <div className="p-4 space-y-2">
                            {Array.from({ length: 10 }).map((_, i) => (
                                <Skeleton key={i} className="h-10 w-full" />
                            ))}
                        </div>
                    ) : rows.length === 0 ? (
                        <EmptyState title="No files of this type" />
                    ) : (
                        <>
                            <div className="grid grid-cols-[minmax(0,1fr)_6rem_7rem] gap-3 px-4 h-9 items-center text-meta text-text-muted border-b border-border sticky top-0 bg-surface-1">
                                <span>Extension</span>
                                <span className="text-right">Files</span>
                                <span className="text-right">Size</span>
                            </div>
                            {rows.map((e) => {
                                const size = mode === "disk" ? e.alloc : e.size;
                                return (
                                    <button
                                        key={e.ext || "(none)"}
                                        onClick={() => startDrill(e)}
                                        title="See which folders hold these files"
                                        className="relative w-full grid grid-cols-[minmax(0,1fr)_6rem_7rem] gap-3 px-4 h-10 items-center text-body text-left hover:bg-surface-2 transition-colors duration-120"
                                    >
                                        <span className="flex items-center gap-2 min-w-0">
                                            <span
                                                className="w-2 h-2 rounded-full shrink-0"
                                                style={{ background: getCategoryColor(e.category) }}
                                            />
                                            <span className="mono truncate">{e.ext ? `.${e.ext}` : "(no extension)"}</span>
                                        </span>
                                        <span className="text-right tabular-nums text-text-muted">{e.count.toLocaleString()}</span>
                                        <span className="text-right tabular-nums">{fmt(size)}</span>
                                        <span
                                            className="absolute left-0 bottom-0 h-0.5 bg-brand/40"
                                            style={{ width: `${(size / rowMax) * 100}%` }}
                                        />
                                    </button>
                                );
                            })}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}