import { File, Folder, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { getCategoryIcon } from "../../lib/categoryIcons";
import { getCategoryColor } from "../../lib/colors";
import { scheduleDeferredDeleteMany } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { useRowEntrance } from "../../lib/motion";
import { NAV_ITEMS } from "../../lib/nav";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import type { ScanNode } from "../../types/scan";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "../ui/EmptyState";
import { ListSkeleton } from "../ui/ListSkeleton";
import { Reveal } from "../ui/Reveal";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

type Tab = "files" | "folders";

const CATEGORIES = [
    "Video", "Image", "Audio", "Archive", "Document", "Code", "Executable", "System", "Database", "Font", "Game",
    "DiskImage", "Other",
];
const MIN_SIZES: { label: string; bytes: number }[] = [
    { label: "Any size", bytes: 0 },
    { label: "> 10 MB", bytes: 10 * 1024 ** 2 },
    { label: "> 100 MB", bytes: 100 * 1024 ** 2 },
    { label: "> 1 GB", bytes: 1024 ** 3 },
];
const selectCls =
    "h-8 px-2 rounded-md bg-surface-2 border border-border text-body text-text outline-none focus:border-brand";

const ROW_GRID = "grid-cols-[1rem_1.75rem_minmax(0,1fr)_6rem]";

function parentDir(p: string): string {
    const norm = p.replace(/[/\\]+$/, "");
    const i = Math.max(norm.lastIndexOf("\\"), norm.lastIndexOf("/"));
    if (i <= 0) return norm;
    return norm.slice(0, i);
}

/** Largest files and folders of the whole scan. Folders are ranked by their own weight. */
export function LargestPage() {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const scanTree = useScanStore((s) => s.scanTree);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);
    const setPage = useUiStore((s) => s.setPage);
    const [tab, setTab] = useState<Tab>("files");
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("all");
    const [minSize, setMinSize] = useState(0);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const filesCmd = "get_top_files";
    const foldersCmd = "get_top_folders";
    const { data: fileRows } = useCachedInvoke<ScanNode[]>(filesCmd, { n: 100 }, { enabled: !!scanTree });
    const { data: folderRows } = useCachedInvoke<ScanNode[]>(foldersCmd, { n: 100 }, { enabled: !!scanTree });

    const loading = tab === "files" ? fileRows === null : folderRows === null;
    const current = (tab === "files" ? fileRows : folderRows) ?? [];
    const filtered = useMemo(() => {
        const q = query.toLowerCase();
        const list = current.filter(
            (f) =>
                (!q || f.name.toLowerCase().includes(q)) &&
                (category === "all" || f.is_dir || f.category === category) &&
                nodeSize(f, mode) >= minSize
        );
        return mode === "disk" ? [...list].sort((a, b) => b.alloc - a.alloc) : list;
    }, [current, query, mode, category, minSize]);

    useEffect(() => {
        setSelected((sel) => {
            const keep = new Set(current.map((n) => n.path));
            const next = new Set([...sel].filter((p) => keep.has(p)));
            return next.size === sel.size ? sel : next;
        });
    }, [current]);
    const toggle = (path: string) =>
        setSelected((sel) => {
            const next = new Set(sel);
            if (!next.delete(path)) next.add(path);
            return next;
        });
    const selectedNodes = filtered.filter((n) => selected.has(n.path));
    const selectedSize = selectedNodes.reduce((a, n) => a + nodeSize(n, mode), 0);
    const trashSelected = () => {
        scheduleDeferredDeleteMany(selectedNodes.map((n) => n.path), { nodes: selectedNodes });
        setSelected(new Set());
    };
    const rowEntrance = useRowEntrance("largest", !loading && filtered.length > 0);
    const maxSize = filtered.length > 0 ? Math.max(1, ...filtered.map((n) => nodeSize(n, mode))) : 1;

    const allVisibleSelected = filtered.length > 0 && filtered.every((n) => selected.has(n.path));
    const toggleAllVisible = () => {
        if (allVisibleSelected) {
            setSelected((sel) => {
                const next = new Set(sel);
                filtered.forEach((n) => next.delete(n.path));
                return next;
            });
        } else {
            setSelected((sel) => {
                const next = new Set(sel);
                filtered.forEach((n) => next.add(n.path));
                return next;
            });
        }
    };

    const navigateTo = (n: ScanNode) => {
        navigateToAbsolutePath(n.is_dir ? n.path : parentDir(n.path));
        setPage("explore");
    };

    const navIcon = NAV_ITEMS.find((n) => n.id === "largest")?.icon;

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                icon={navIcon}
                title="Largest"
                description={
                    tab === "files"
                        ? "The biggest files in this scan."
                        : "Folders ranked by what they hold themselves (size minus their largest subfolder)."
                }
            />
            <div className="flex items-center gap-3 px-3 pb-3 shrink-0">
                <SegmentedControl
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: "files", label: <><File size={16} /> Files</> },
                        { value: "folders", label: <><Folder size={16} /> Folders</> },
                    ]}
                />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border w-64 focus-within:border-brand">
                    <Search size={16} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Filter by name…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-body w-full placeholder:text-text-subtle"
                    />
                </div>
                {tab === "files" && (
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls} aria-label="File type">
                        <option value="all">All types</option>
                        {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>
                )}
                <select value={minSize} onChange={(e) => setMinSize(Number(e.target.value))} className={selectCls} aria-label="Minimum size">
                    {MIN_SIZES.map((m) => (
                        <option key={m.bytes} value={m.bytes}>
                            {m.label}
                        </option>
                    ))}
                </select>
                <span className="text-meta text-text-subtle ml-auto">
                    {loading ? "…" : `${filtered.length} of ${current.length}`}
                </span>
            </div>

            {selectedNodes.length > 0 && (
                <div className="mx-6 mb-3 flex items-center gap-3 h-10 px-3 rounded-lg bg-surface-2 border border-border shrink-0">
                    <span className="text-body">
                        {selectedNodes.length} selected, {fmt(selectedSize)}
                    </span>
                    <Button variant="destructive" size="sm" className="ml-auto" onClick={trashSelected}>
                        <Trash2 size={16} /> Move to Recycle Bin
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                        Clear
                    </Button>
                </div>
            )}

            <div className="flex-1 overflow-y-auto px-3 pb-3">
                {loading ? (
                    <ListSkeleton />
                ) : filtered.length === 0 ? (
                    <EmptyState title="Nothing matches" />
                ) : (
                    <Reveal className="surface-card overflow-hidden">
                        <div
                            className={cn(
                                "grid items-center gap-3 px-3 py-1 text-meta text-text-muted border-b border-border",
                                ROW_GRID
                            )}
                        >
                            <Checkbox
                                checked={allVisibleSelected}
                                onCheckedChange={toggleAllVisible}
                                aria-label="Select all visible rows"
                            />
                            <span />
                            <span>Name</span>
                            <span className="text-right">Size</span>
                        </div>
                        {filtered.map((n, i) => {
                            const size = nodeSize(n, mode);
                            const color = n.is_dir ? "var(--text-muted)" : getCategoryColor(n.category);
                            return (
                                <div
                                    key={n.path}
                                    onClick={() => navigateTo(n)}
                                    style={rowEntrance(i).style}
                                    className={cn(
                                        rowEntrance(i).className,
                                        "relative w-full grid items-center gap-3 px-3 py-1 text-left cursor-pointer hover:bg-surface-2 transition-colors duration-120",
                                        ROW_GRID,
                                        selected.has(n.path) && "bg-brand-soft hover:bg-brand-soft"
                                    )}
                                >
                                    <span onClick={(e) => e.stopPropagation()} className="z-sticky">
                                        <Checkbox
                                            checked={selected.has(n.path)}
                                            onCheckedChange={() => toggle(n.path)}
                                            aria-label={`Select ${n.name}`}
                                        />
                                    </span>
                                    <span
                                        className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-text-muted"
                                        style={{ background: `color-mix(in srgb, ${color} 14%, transparent)` }}
                                    >
                                        {getCategoryIcon(n.category, n.is_dir)}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            navigateTo(n);
                                        }}
                                        className="min-w-0 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                                    >
                                        <span className="text-body text-text truncate block" title={n.name}>
                                            {n.name}
                                        </span>
                                        <span className="block text-meta text-text-subtle truncate mono mt-1" title={n.path}>
                                            {n.path}
                                        </span>
                                    </button>
                                    <span className="text-body text-text tabular-nums text-right">{fmt(size)}</span>
                                    <span
                                        className="absolute left-0 bottom-0 h-0.5 bg-brand/40"
                                        style={{ width: `${(size / maxSize) * 100}%` }}
                                    />
                                </div>
                            );
                        })}
                    </Reveal>
                )}
            </div>
        </div>
    );
}