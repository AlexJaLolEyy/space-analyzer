import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scheduleDeferredDelete } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";
import { ConfirmModal } from "../ui/ConfirmModal";
import { EmptyState } from "../ui/EmptyState";
import { LIST_COLUMNS, LIST_ROW_HEIGHT, ListItem } from "./ListItem";

interface ListViewProps {
    node: ScanNode;
    /** When true, rows are global search hits — navigate by full path. */
    searchMode?: boolean;
}

export function ListView({ node, searchMode = false }: ListViewProps) {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const sortBy = useScanStore((s) => s.sortBy);
    const sortOrder = useScanStore((s) => s.sortOrder);
    const setSort = useScanStore((s) => s.setSort);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const currentPath = useScanStore((s) => s.currentPath);
    const selectRowClick = useScanStore((s) => s.selectRowClick);
    const selectedPaths = useScanStore((s) => s.selectedPaths);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);

    const [focusedIndex, setFocusedIndex] = useState(0);
    const [keyDeleteTarget, setKeyDeleteTarget] = useState<ScanNode | null>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const sortedChildren = useMemo(() => {
        let sorted = [...node.children];
        sorted.sort((a, b) => {
            let comparison = 0;
            if (sortBy === "size") {
                comparison = nodeSize(a, mode) - nodeSize(b, mode);
            } else if (sortBy === "name") {
                comparison = a.name.localeCompare(b.name);
            } else if (sortBy === "count") {
                comparison = a.file_count - b.file_count;
            } else if (sortBy === "modified") {
                comparison = (a.last_modified || 0) - (b.last_modified || 0);
            }
            return sortOrder === "asc" ? comparison : -comparison;
        });
        return sorted;
    }, [node.children, sortBy, sortOrder, mode]);

    const orderedPaths = useMemo(() => sortedChildren.map((c) => c.path), [sortedChildren]);

    const selectedSet = useMemo(() => new Set(selectedPaths), [selectedPaths]);

    useEffect(() => {
        setFocusedIndex((i) => {
            if (sortedChildren.length === 0) return 0;
            return Math.min(Math.max(0, i), sortedChildren.length - 1);
        });
    }, [sortedChildren.length]);

    const rowVirtualizer = useVirtualizer({
        count: sortedChildren.length,
        getScrollElement: () => listRef.current,
        estimateSize: () => LIST_ROW_HEIGHT,
        overscan: 12,
    });

    useEffect(() => {
        if (sortedChildren.length > 0) rowVirtualizer.scrollToIndex(focusedIndex, { align: "auto" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [focusedIndex]);

    useEffect(() => {
        listRef.current?.focus({ preventScroll: true });
    }, [node.path]);

    const handleActivate = useCallback(
        (index: number, child: ScanNode, e: React.MouseEvent) => {
            setFocusedIndex(index);
            selectRowClick(child.path, orderedPaths, {
                ctrlOrMeta: e.ctrlKey || e.metaKey,
                shift: e.shiftKey,
                isDir: child.is_dir,
            });
            if (child.is_dir && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                if (searchMode) navigateToAbsolutePath(child.path);
                else setCurrentPath([...currentPath, child.name]);
            }
        },
        [orderedPaths, selectRowClick, setCurrentPath, currentPath, searchMode, navigateToAbsolutePath]
    );

    const handleSortToggle = (by: "size" | "name" | "count" | "modified") => {
        if (sortBy === by) {
            setSort(by, sortOrder === "desc" ? "asc" : "desc");
        } else {
            setSort(by, "desc");
        }
    };

    const getSortIcon = (by: string) => {
        if (sortBy !== by) return <span className="opacity-0 group-hover:opacity-40 ml-1">↓</span>;
        return <span className="ml-1 text-accent-text">{sortOrder === "desc" ? "↓" : "↑"}</span>;
    };

    const onListKeyDown = (e: React.KeyboardEvent) => {
        if (sortedChildren.length === 0) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setFocusedIndex((i) => Math.min(i + 1, sortedChildren.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setFocusedIndex((i) => Math.max(i - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            const ch = sortedChildren[focusedIndex];
            if (ch?.is_dir) {
                if (searchMode) navigateToAbsolutePath(ch.path);
                else setCurrentPath([...currentPath, ch.name]);
            }
        } else if (e.key === "Delete") {
            const ch = sortedChildren[focusedIndex];
            if (!ch || ch.path.includes(".space-analyzer") || ch.protected === true) return;
            e.preventDefault();
            setKeyDeleteTarget(ch);
        } else if (e.key === "Escape") {
            if (currentPath.length > 1) {
                e.preventDefault();
                e.stopPropagation();
                setCurrentPath(currentPath.slice(0, -1));
            }
        }
    };

    const confirmKeyboardDelete = () => {
        if (!keyDeleteTarget) return;
        const target = keyDeleteTarget;
        setKeyDeleteTarget(null);
        scheduleDeferredDelete({ node: target, permanent: false });
    };

    return (
        <div className="flex-1 flex flex-col w-full overflow-hidden">
            <div
                className="grid items-center gap-3 px-6 h-9 border-b border-border text-xs font-medium text-text-subtle select-none shrink-0"
                style={{ gridTemplateColumns: LIST_COLUMNS }}
            >
                <button onClick={() => handleSortToggle("name")} className="hover:text-text transition-colors flex items-center group text-left">
                    Name {getSortIcon("name")}
                </button>
                <span className="text-right">Share</span>
                <button onClick={() => handleSortToggle("size")} className="hover:text-text transition-colors flex items-center justify-end group">
                    Size {getSortIcon("size")}
                </button>
                <span className="text-right">Change</span>
                <button onClick={() => handleSortToggle("modified")} className="hover:text-text transition-colors flex items-center justify-end group">
                    Modified {getSortIcon("modified")}
                </button>
                <span />
            </div>
            <div
                ref={listRef}
                tabIndex={0}
                onKeyDown={onListKeyDown}
                className="flex-1 overflow-y-auto w-full no-scrollbar px-3 py-1 outline-none"
            >
                {sortedChildren.length > 0 ? (
                    <div style={{ height: rowVirtualizer.getTotalSize(), position: "relative", width: "100%" }}>
                        {rowVirtualizer.getVirtualItems().map((vr) => {
                            const child = sortedChildren[vr.index];
                            if (!child) return null;
                            return (
                                <div
                                    key={child.path}
                                    style={{
                                        position: "absolute",
                                        top: 0,
                                        left: 0,
                                        width: "100%",
                                        height: vr.size,
                                        transform: `translateY(${vr.start}px)`,
                                    }}
                                >
                                    <ListItem
                                        node={child}
                                        parentSize={nodeSize(node, mode)}
                                        onActivate={(n, ev) => handleActivate(vr.index, n, ev)}
                                        isSelected={selectedSet.has(child.path)}
                                        isFocused={focusedIndex === vr.index}
                                    />
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState title="Nothing to show here" description="This folder is empty, or nothing matches the current filter." />
                )}
            </div>

            <ConfirmModal
                isOpen={!!keyDeleteTarget}
                title="Move to Recycle Bin?"
                message={
                    keyDeleteTarget
                        ? `Move "${keyDeleteTarget.name}" (${fmt(keyDeleteTarget.size)}) to the Recycle Bin? You can undo for a few seconds after confirming.`
                        : ""
                }
                confirmLabel="Move to Bin"
                variant="warning"
                isLoading={false}
                onConfirm={confirmKeyboardDelete}
                onCancel={() => setKeyDeleteTarget(null)}
            />
        </div>
    );
}
