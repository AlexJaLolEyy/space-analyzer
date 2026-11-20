import { invoke } from "@tauri-apps/api/core";
import { useEffect, useMemo, useState } from "react";
import { getCategoryColor } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { useSizeMode } from "../../lib/nodeSize";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import type { ExtStat, FileCategory } from "../../types/scan";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";

interface CategoryEntry {
    category: string;
    size: number;
}

/** What the scan is made of: categories on the left, the extensions inside the chosen one on the right. */
export function TypesPage() {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const scanTree = useScanStore((s) => s.scanTree);
    const setCategoryFilter = useScanStore((s) => s.setCategoryFilter);
    const setExtFilter = useScanStore((s) => s.setExtFilter);
    const setPage = useUiStore((s) => s.setPage);
    const typesCategory = useUiStore((s) => s.typesCategory);
    const setTypesCategory = useUiStore((s) => s.setTypesCategory);

    const [categories, setCategories] = useState<CategoryEntry[]>([]);
    const [exts, setExts] = useState<ExtStat[]>([]);

    const root = scanTree?.path;
    const totalSize = scanTree?.size ?? 0;

    useEffect(() => {
        if (!root) return;
        let cancelled = false;
        invoke<CategoryEntry[]>("get_category_breakdown", { path: root })
            .then((v) => !cancelled && setCategories(v))
            .catch(() => {});
        invoke<ExtStat[]>("get_extension_stats", { n: 500 })
            .then((v) => !cancelled && setExts(v))
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [root, totalSize]);

    const catTotal = categories.reduce((a, c) => a + c.size, 0);
    const selected = typesCategory;
    const rows = useMemo(() => {
        const list = selected ? exts.filter((e) => e.category === selected) : exts;
        const key = (e: ExtStat) => (mode === "disk" ? e.alloc : e.size);
        return [...list].sort((a, b) => key(b) - key(a)).slice(0, 100);
    }, [exts, selected, mode]);
    const rowMax = rows.length > 0 ? Math.max(1, ...rows.map((e) => (mode === "disk" ? e.alloc : e.size))) : 1;

    const open = (category: string, ext: string | null) => {
        setCategoryFilter(category as FileCategory);
        setExtFilter(ext);
        setPage("explore");
    };

    if (!scanTree) return null;

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                title="File types"
                description="What your space is made of. Pick a type to see its extensions, then open them in Explore."
            />
            <div className="flex-1 min-h-0 px-6 pb-6 grid grid-cols-[18rem_minmax(0,1fr)] gap-4">
                <div className="surface-card overflow-y-auto p-2 flex flex-col gap-0.5">
                    <button
                        onClick={() => setTypesCategory(null)}
                        className={cn(
                            "flex items-center justify-between gap-3 h-9 px-3 rounded-md text-sm text-left transition-colors duration-120",
                            selected === null ? "bg-accent-soft text-accent-text" : "hover:bg-surface-2"
                        )}
                    >
                        All types
                        <span className="tabular-nums text-text-muted">{fmt(catTotal)}</span>
                    </button>
                    {categories.map((c) => (
                        <button
                            key={c.category}
                            onClick={() => setTypesCategory(c.category)}
                            className={cn(
                                "flex flex-col gap-1 px-3 py-2 rounded-md text-left transition-colors duration-120",
                                selected === c.category ? "bg-accent-soft" : "hover:bg-surface-2"
                            )}
                        >
                            <span className="flex items-center justify-between gap-3 text-sm">
                                <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full" style={{ background: getCategoryColor(c.category as FileCategory) }} />
                                    {c.category}
                                </span>
                                <span className="tabular-nums">{fmt(c.size)}</span>
                            </span>
                            <span className="h-1 rounded-full bg-surface-3 overflow-hidden">
                                <span
                                    className="block h-full rounded-full"
                                    style={{
                                        width: `${catTotal > 0 ? (c.size / catTotal) * 100 : 0}%`,
                                        background: getCategoryColor(c.category as FileCategory),
                                    }}
                                />
                            </span>
                        </button>
                    ))}
                </div>

                <div className="surface-card overflow-y-auto min-h-0">
                    {rows.length === 0 ? (
                        <EmptyState title="No files of this type" />
                    ) : (
                        <>
                            <div className="grid grid-cols-[minmax(0,1fr)_6rem_7rem] gap-3 px-4 h-9 items-center text-xs text-text-muted border-b border-border sticky top-0 bg-surface-1">
                                <span>Extension</span>
                                <span className="text-right">Files</span>
                                <span className="text-right">Size</span>
                            </div>
                            {rows.map((e) => {
                                const size = mode === "disk" ? e.alloc : e.size;
                                return (
                                    <button
                                        key={e.ext || "(none)"}
                                        onClick={() => open(e.category, e.ext)}
                                        title="Show these files in Explore"
                                        className="relative w-full grid grid-cols-[minmax(0,1fr)_6rem_7rem] gap-3 px-4 h-10 items-center text-sm text-left hover:bg-surface-2 transition-colors duration-120"
                                    >
                                        <span className="flex items-center gap-2 min-w-0">
                                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: getCategoryColor(e.category) }} />
                                            <span className="mono truncate">{e.ext ? `.${e.ext}` : "(no extension)"}</span>
                                        </span>
                                        <span className="text-right tabular-nums text-text-muted">{e.count.toLocaleString()}</span>
                                        <span className="text-right tabular-nums">{fmt(size)}</span>
                                        <span
                                            className="absolute left-0 bottom-0 h-0.5 bg-accent/40"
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
