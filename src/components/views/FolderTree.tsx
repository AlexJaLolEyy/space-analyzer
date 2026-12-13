import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight, Folder } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "../../lib/errors";
import { useFormatBytes } from "../../lib/format";
import { invoke } from "../../lib/ipc";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { isSyntheticNode } from "../../lib/typeFilter";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";

const ROW_HEIGHT = 28;
const INDENT = 14;

interface Row {
    node: ScanNode;
    /** Names from the scan root down to this folder, the shape `currentPath` uses. */
    parts: string[];
    depth: number;
    expanded: boolean;
    /** False once children were loaded and none is a folder. */
    hasFolders: boolean;
}

function folderChildren(n: ScanNode) {
    return n.children.filter((c) => c.is_dir && !isSyntheticNode(c));
}

/** Folders-only tree of the scan. Children load lazily through `get_children` when a folder opens. */
export function FolderTree() {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const scanTree = useScanStore((s) => s.scanTree);
    const currentPath = useScanStore((s) => s.currentPath);
    const hoveredPath = useScanStore((s) => s.hoveredPath);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const mergeChildren = useScanStore((s) => s.mergeChildren);

    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [focusIdx, setFocusIdx] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const loadedRef = useRef(new Set<string>());
    const scrollRef = useRef<HTMLDivElement>(null);

    // A new scan starts from a clean tree.
    useEffect(() => {
        loadedRef.current.clear();
        setExpanded(new Set());
    }, [scanTree?.path]);

    // The current folder's ancestors stay open so it is always visible.
    const pathKey = currentPath.join("\u0000");
    useEffect(() => {
        if (!scanTree) return;
        const parts = pathKey.split("\u0000");
        const chain: string[] = [scanTree.path];
        let node: ScanNode | undefined = scanTree;
        for (let i = 1; i < parts.length && node; i++) {
            node = node.children.find((c) => c.name === parts[i]);
            if (node) chain.push(node.path);
        }
        setExpanded((prev) => {
            if (chain.every((p) => prev.has(p))) return prev;
            const next = new Set(prev);
            chain.forEach((p) => next.add(p));
            return next;
        });
    }, [pathKey, scanTree]);

    const rows = useMemo(() => {
        const out: Row[] = [];
        if (!scanTree) return out;
        const walk = (node: ScanNode, parts: string[], depth: number) => {
            const isOpen = expanded.has(node.path);
            const kids = folderChildren(node);
            const unknown = node.children.length === 0 && !loadedRef.current.has(node.path) && node.file_count > 0;
            out.push({ node, parts, depth, expanded: isOpen, hasFolders: kids.length > 0 || unknown });
            if (isOpen) for (const c of kids) walk(c, [...parts, c.name], depth + 1);
        };
        walk(scanTree, [scanTree.name], 0);
        return out;
    }, [scanTree, expanded]);

    // Fetch children for every open folder that has none yet.
    useEffect(() => {
        for (const r of rows) {
            if (!r.expanded || r.node.children.length > 0 || loadedRef.current.has(r.node.path)) continue;
            const path = r.node.path;
            loadedRef.current.add(path);
            void (async () => {
                try {
                    const ch = await invoke<ScanNode[]>("get_children", { path, childDepth: 1 });
                    mergeChildren(path, ch);
                    setError(null);
                } catch (e) {
                    loadedRef.current.delete(path);
                    console.error("get_children failed:", e);
                    setError(errorMessage(e));
                }
            })();
        }
    }, [rows, mergeChildren]);

    const currentIdx = useMemo(() => rows.findIndex((r) => r.parts.join("\u0000") === pathKey), [rows, pathKey]);

    const virt = useVirtualizer({
        count: rows.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => ROW_HEIGHT,
        overscan: 12,
    });

    // Keyboard focus follows the current folder when it changes elsewhere.
    useEffect(() => {
        if (currentIdx >= 0) {
            setFocusIdx(currentIdx);
            virt.scrollToIndex(currentIdx, { align: "auto" });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIdx]);

    const toggle = useCallback((path: string, open?: boolean) => {
        setExpanded((prev) => {
            const isOpen = prev.has(path);
            if (open === isOpen) return prev;
            const next = new Set(prev);
            if (isOpen) next.delete(path);
            else next.add(path);
            return next;
        });
    }, []);

    const moveFocus = (i: number) => {
        const idx = Math.min(rows.length - 1, Math.max(0, i));
        setFocusIdx(idx);
        virt.scrollToIndex(idx, { align: "auto" });
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        const row = rows[focusIdx];
        if (!row) return;
        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                moveFocus(focusIdx + 1);
                break;
            case "ArrowUp":
                e.preventDefault();
                moveFocus(focusIdx - 1);
                break;
            case "Home":
                e.preventDefault();
                moveFocus(0);
                break;
            case "End":
                e.preventDefault();
                moveFocus(rows.length - 1);
                break;
            case "ArrowRight":
                e.preventDefault();
                if (!row.hasFolders) break;
                if (!row.expanded) toggle(row.node.path, true);
                else moveFocus(focusIdx + 1);
                break;
            case "ArrowLeft": {
                e.preventDefault();
                if (row.expanded) {
                    toggle(row.node.path, false);
                } else if (row.depth > 0) {
                    for (let i = focusIdx - 1; i >= 0; i--) {
                        if (rows[i]!.depth < row.depth) {
                            moveFocus(i);
                            break;
                        }
                    }
                }
                break;
            }
            case "Enter":
            case " ":
                e.preventDefault();
                setCurrentPath(row.parts);
                break;
        }
    };

    if (!scanTree) return null;
    const focusedRow = rows[focusIdx];

    return (
        <div className="flex flex-col h-full min-h-0 bg-surface">
            <div className="h-9 shrink-0 flex items-center px-3 border-b border-border text-meta font-medium text-text-subtle select-none">
                Folders
            </div>
            <div
                ref={scrollRef}
                role="tree"
                aria-label="Folders"
                tabIndex={0}
                onKeyDown={onKeyDown}
                aria-activedescendant={focusedRow ? `ft-${focusIdx}` : undefined}
                className="flex-1 overflow-y-auto scrollbar-slim overscroll-contain [scrollbar-gutter:stable] py-1 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand"
            >
                <div style={{ height: virt.getTotalSize(), position: "relative", width: "100%" }}>
                    {virt.getVirtualItems().map((vr) => {
                        const r = rows[vr.index];
                        if (!r) return null;
                        const isCurrent = vr.index === currentIdx;
                        const isFocus = vr.index === focusIdx;
                        return (
                            <div
                                key={r.node.path}
                                id={`ft-${vr.index}`}
                                role="treeitem"
                                aria-level={r.depth + 1}
                                aria-expanded={r.hasFolders ? r.expanded : undefined}
                                aria-selected={isCurrent}
                                onClick={() => {
                                    setFocusIdx(vr.index);
                                    setCurrentPath(r.parts);
                                }}
                                style={{
                                    position: "absolute",
                                    top: 0,
                                    left: 0,
                                    width: "100%",
                                    height: vr.size,
                                    transform: `translateY(${vr.start}px)`,
                                    paddingLeft: 8 + r.depth * INDENT,
                                }}
                                className={cn(
                                    "flex items-center gap-1 pr-2 cursor-default text-body",
                                    isCurrent ? "bg-brand-soft text-brand-text" : "text-text hover:bg-surface-2",
                                    !isCurrent && hoveredPath === r.node.path && "bg-surface-2",
                                    isFocus && "outline outline-1 -outline-offset-1 outline-brand/60"
                                )}
                            >
                                <button
                                    type="button"
                                    tabIndex={-1}
                                    aria-hidden
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (r.hasFolders) toggle(r.node.path);
                                    }}
                                    className={cn(
                                        "size-5 shrink-0 inline-flex items-center justify-center rounded-sm text-text-subtle hover:text-text",
                                        !r.hasFolders && "invisible"
                                    )}
                                >
                                    <ChevronRight size={14} className={cn("transition-transform duration-120", r.expanded && "rotate-90")} />
                                </button>
                                <Folder size={16} className="shrink-0 text-text-subtle" aria-hidden />
                                <span className="truncate flex-1 min-w-0">{r.node.name}</span>
                                <span className="mono text-meta text-text-muted tabular-nums shrink-0">{fmt(nodeSize(r.node, mode), 1)}</span>
                            </div>
                        );
                    })}
                </div>
                {error && <p className="px-3 py-2 text-meta text-danger">{error}</p>}
            </div>
        </div>
    );
}
