import { invoke } from "@tauri-apps/api/core";
import { File, Folder, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getCategoryColor } from "../../lib/colors";
import { scheduleDeferredDeleteMany } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import type { ScanNode } from "../../types/scan";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

type Tab = "files" | "folders";

const CATEGORIES = ["Video", "Image", "Audio", "Archive", "Document", "Code", "Executable", "System", "Database", "Font", "Other"];
const MIN_SIZES: { label: string; bytes: number }[] = [
    { label: "Any size", bytes: 0 },
    { label: "> 10 MB", bytes: 10 * 1024 ** 2 },
    { label: "> 100 MB", bytes: 100 * 1024 ** 2 },
    { label: "> 1 GB", bytes: 1024 ** 3 },
];
const selectCls =
    "h-8 px-2 rounded-md bg-surface-2 border border-border text-sm text-text outline-none focus:border-accent";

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
    const [rows, setRows] = useState<Record<Tab, ScanNode[]>>({ files: [], folders: [] });

    useEffect(() => {
        if (!scanTree) {
            setRows({ files: [], folders: [] });
            return;
        }
        let cancelled = false;
        const cmd = tab === "files" ? "get_top_files" : "get_top_folders";
        void (async () => {
            try {
                const res = await invoke<ScanNode[]>(cmd, { n: 100 });
                if (!cancelled) setRows((r) => ({ ...r, [tab]: res }));
            } catch (e) {
                console.error(`${cmd} failed:`, e);
                if (!cancelled) setRows((r) => ({ ...r, [tab]: [] }));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [scanTree, tab]);

    const current = rows[tab];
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

    // drop selections that vanished (deleted, or the tab changed)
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
    const maxSize = filtered.length > 0 ? Math.max(1, ...filtered.map((n) => nodeSize(n, mode))) : 1;

    const navigateTo = (n: ScanNode) => {
        navigateToAbsolutePath(n.is_dir ? n.path : parentDir(n.path));
        setPage("explore");
    };

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                title="Largest"
                description={
                    tab === "files"
                        ? "The biggest files in this scan."
                        : "Folders ranked by what they hold themselves (size minus their largest subfolder)."
                }
            />
            <div className="flex items-center gap-3 px-6 pb-3 shrink-0">
                <SegmentedControl
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: "files", label: <><File size={13} /> Files</> },
                        { value: "folders", label: <><Folder size={13} /> Folders</> },
                    ]}
                />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border w-64 focus-within:border-accent">
                    <Search size={13} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Filter by name…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-sm w-full placeholder:text-text-subtle"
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
                <span className="text-xs text-text-subtle ml-auto">
                    {filtered.length} of {current.length}
                </span>
            </div>

            {selectedNodes.length > 0 && (
                <div className="mx-6 mb-3 flex items-center gap-3 h-10 px-3 rounded-lg bg-surface-2 border border-border shrink-0">
                    <span className="text-sm">
                        {selectedNodes.length} selected, {fmt(selectedSize)}
                    </span>
                    <Button variant="danger" size="sm" className="ml-auto" onClick={trashSelected}>
                        <Trash2 size={13} /> Move to Recycle Bin
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                        Clear
                    </Button>
                </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 pb-6">
                {filtered.length === 0 ? (
                    <EmptyState title="Nothing matches" />
                ) : (
                    <div className="surface-card overflow-hidden">
                        {filtered.map((n, i) => {
                            const size = nodeSize(n, mode);
                            return (
                                <div
                                    key={n.path}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => navigateTo(n)}
                                    onKeyDown={(e) => e.key === "Enter" && navigateTo(n)}
                                    className={cn(
                                        "relative w-full grid grid-cols-[1.25rem_2rem_minmax(0,1fr)_6rem] items-center gap-3 px-4 py-2.5 text-left cursor-pointer hover:bg-surface-2 transition-colors duration-120",
                                        selected.has(n.path) && "bg-accent-soft hover:bg-accent-soft"
                                    )}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selected.has(n.path)}
                                        onClick={(e) => e.stopPropagation()}
                                        onChange={() => toggle(n.path)}
                                        aria-label={`Select ${n.name}`}
                                        className="accent-[var(--accent)]"
                                    />
                                    <span className="text-xs text-text-subtle tabular-nums text-right">{i + 1}</span>
                                    <span className="min-w-0">
                                        <span className="flex items-center gap-2">
                                            <span
                                                className="w-2 h-2 rounded-full shrink-0"
                                                style={{ backgroundColor: n.is_dir ? "var(--text-subtle)" : getCategoryColor(n.category) }}
                                            />
                                            <span className="text-sm text-text truncate" title={n.name}>
                                                {n.name}
                                            </span>
                                        </span>
                                        <span className="block text-xs text-text-subtle truncate mono mt-0.5" title={n.path}>
                                            {n.path}
                                        </span>
                                    </span>
                                    <span className="text-sm text-text tabular-nums text-right">{fmt(size)}</span>
                                    <span
                                        className="absolute left-0 bottom-0 h-0.5 bg-accent/40"
                                        style={{ width: `${(size / maxSize) * 100}%` }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
