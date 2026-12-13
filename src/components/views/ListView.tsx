import { useVirtualizer } from "@tanstack/react-virtual";
import { ArchiveX, FileKey, Folder, Info, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scheduleDeferredDelete } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { invoke } from "../../lib/ipc";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { useRowEntrance } from "../../lib/motion";
import { rescanPath } from "../../lib/refresh";
import { isSyntheticNode } from "../../lib/typeFilter";
import { useScanStore, type SortKey } from "../../stores/scanStore";
import { useSettingsStore, type ListColumnKey } from "../../stores/settingsStore";
import { filterActive } from "../../lib/typeFilter";
import { Button } from "@/components/ui/button";
import { useToastStore } from "../../stores/toastStore";
import type { ScanNode } from "../../types/scan";
import { ConfirmModal } from "../ui/ConfirmModal";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { EmptyState } from "../ui/EmptyState";
import { ColumnResizeHandle } from "./ColumnResizeHandle";
import { LIST_ROW_HEIGHT, ListItem, nodeTypeLabel } from "./ListItem";
import { LIST_COLUMN_COUNT, listGridTemplate } from "./listColumns";

interface ListViewProps {
    node: ScanNode;
    /** When true, rows are global search hits — navigate by full path. */
    searchMode?: boolean;
}

/** DOM id for a row by index, used by aria-activedescendant. */
const rowDomId = (index: number) => `list-row-${index}`;

export function ListView({ node, searchMode = false }: ListViewProps) {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const parentSize = nodeSize(node, mode);
    const categoryFilter = useScanStore((s) => s.categoryFilter);
    const extFilter = useScanStore((s) => s.extFilter);
    const hasActiveFilter = searchMode || filterActive(categoryFilter, extFilter);
    const sortBy = useScanStore((s) => s.sortBy);
    const sortOrder = useScanStore((s) => s.sortOrder);
    const setSort = useScanStore((s) => s.setSort);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const currentPath = useScanStore((s) => s.currentPath);
    const selectRowClick = useScanStore((s) => s.selectRowClick);
    const selectedPaths = useScanStore((s) => s.selectedPaths);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);

    const savedWidths = useSettingsStore((s) => s.listColumnWidths);
    const setListColumnWidth = useSettingsStore((s) => s.setListColumnWidth);
    const [dragWidth, setDragWidth] = useState<{ key: ListColumnKey; width: number } | null>(null);
    const widths = dragWidth ? { ...savedWidths, [dragWidth.key]: dragWidth.width } : savedWidths;
    const gridTemplate = useMemo(() => listGridTemplate(widths), [widths]);

    const [focusedIndex, setFocusedIndex] = useState(0);
    const [menu, setMenu] = useState<{ node: ScanNode } | null>(null);
    const menuTargetRef = useRef<ScanNode | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ node: ScanNode; mode: "recycle" | "permanent" } | null>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const gridRef = useRef<HTMLDivElement>(null);

    const toast = useCallback((type: Parameters<ReturnType<typeof useToastStore.getState>["addToast"]>[0], msg: string) => {
        useToastStore.getState().addToast(type, msg);
    }, []);

    const sortedChildren = useMemo(() => {
        let sorted = [...node.children];
        sorted.sort((a, b) => {
            let comparison = 0;
            if (sortBy === "size" || sortBy === "share") {
                comparison = nodeSize(a, mode) - nodeSize(b, mode);
            } else if (sortBy === "type") {
                comparison = nodeTypeLabel(a).localeCompare(nodeTypeLabel(b));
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
    const pathToIndex = useMemo(() => {
        const m = new Map<string, number>();
        sortedChildren.forEach((c, i) => m.set(c.path, i));
        return m;
    }, [sortedChildren]);

    const rowEntrance = useRowEntrance("explore", sortedChildren.length > 0);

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

    useEffect(() => () => useScanStore.getState().setHoveredPath(null), []);

    // A hover that starts in the treemap brings its row into view, unless the pointer is in the table.
    const pointerInList = useRef(false);
    const hoveredPath = useScanStore((s) => s.hoveredPath);
    useEffect(() => {
        if (!hoveredPath || pointerInList.current) return;
        const i = pathToIndex.get(hoveredPath);
        if (i !== undefined) rowVirtualizer.scrollToIndex(i, { align: "auto" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hoveredPath, pathToIndex]);

    useEffect(() => {
        gridRef.current?.focus({ preventScroll: true });
    }, [node.path]);

    const handleRowActivate = useCallback(
        (child: ScanNode, e: React.MouseEvent) => {
            const index = pathToIndex.get(child.path) ?? 0;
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
        [pathToIndex, orderedPaths, selectRowClick, setCurrentPath, currentPath, searchMode, navigateToAbsolutePath]
    );

    const handleContextMenu = useCallback((target: ScanNode, _e: React.MouseEvent) => {
        // Row handler runs first (bubbling); the list-level handler then decides whether the menu may open.
        menuTargetRef.current = target;
        setMenu({ node: target });
    }, []);

    const onListContextMenu = useCallback((e: React.MouseEvent) => {
        if (!menuTargetRef.current) e.preventDefault();
        menuTargetRef.current = null;
    }, []);

    const handleDeleteRequest = useCallback(
        (target: ScanNode, mode: "recycle" | "permanent", e: React.MouseEvent) => {
            e.stopPropagation();
            const isSynthetic = isSyntheticNode(target);
            const isProtected = target.protected === true;
            if (isSynthetic || isProtected) {
                toast("warning", isProtected ? "System-protected file — deletion disabled." : "This aggregate entry cannot be deleted.");
                return;
            }
            setDeleteTarget({ node: target, mode });
        },
        [toast]
    );

    const handleSortToggle = (by: SortKey) => {
        if (sortBy === by) {
            setSort(by, sortOrder === "desc" ? "asc" : "desc");
        } else {
            setSort(by, by === "name" || by === "type" ? "asc" : "desc");
        }
    };

    const ariaSort = (by: SortKey) =>
        sortBy === by ? (sortOrder === "desc" ? "descending" : "ascending") : "none";

    const getSortIcon = (by: SortKey) => {
        if (sortBy !== by) return <span aria-hidden className="opacity-0 group-hover:opacity-40 ml-1">↓</span>;
        return <span aria-hidden className="ml-1 text-brand-text">{sortOrder === "desc" ? "↓" : "↑"}</span>;
    };

    /** A sortable, resizable header cell. Name has no handle: it takes the remaining width. */
    const header = (by: SortKey, label: string, col?: ListColumnKey) => (
        <div role="columnheader" aria-sort={ariaSort(by)} className="relative">
            <button
                onClick={() => handleSortToggle(by)}
                className={
                    col
                        ? "hover:text-text transition-colors flex items-center justify-end group w-full"
                        : "hover:text-text transition-colors flex items-center group text-left"
                }
            >
                {label} {getSortIcon(by)}
            </button>
            {col && (
                <ColumnResizeHandle
                    label={label}
                    width={widths[col]}
                    onResize={(width) => setDragWidth({ key: col, width })}
                    onCommit={(width) => {
                        setListColumnWidth(col, width);
                        setDragWidth(null);
                    }}
                />
            )}
        </div>
    );

    const moveFocus = (next: number, extend: boolean) => {
        const last = sortedChildren.length - 1;
        const target = Math.min(Math.max(next, 0), last);
        if (extend) {
            const cur = sortedChildren[focusedIndex];
            const dest = sortedChildren[target];
            if (cur && dest) {
                if (!useScanStore.getState().selectionAnchorPath) {
                    selectRowClick(cur.path, orderedPaths, { ctrlOrMeta: false, shift: false, isDir: false });
                }
                selectRowClick(dest.path, orderedPaths, { ctrlOrMeta: false, shift: true, isDir: dest.is_dir });
            }
        }
        setFocusedIndex(target);
    };

    const onListKeyDown = (e: React.KeyboardEvent) => {
        // Header sort buttons handle their own keys; only act when the grid itself has focus.
        if (e.target !== e.currentTarget) return;
        if (sortedChildren.length === 0) return;
        const page = Math.max(1, Math.floor((listRef.current?.clientHeight ?? LIST_ROW_HEIGHT) / LIST_ROW_HEIGHT) - 1);
        if (e.key === "ArrowDown") {
            e.preventDefault();
            moveFocus(focusedIndex + 1, e.shiftKey);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            moveFocus(focusedIndex - 1, e.shiftKey);
        } else if (e.key === "PageDown") {
            e.preventDefault();
            moveFocus(focusedIndex + page, e.shiftKey);
        } else if (e.key === "PageUp") {
            e.preventDefault();
            moveFocus(focusedIndex - page, e.shiftKey);
        } else if (e.key === "Home") {
            e.preventDefault();
            moveFocus(0, e.shiftKey);
        } else if (e.key === "End") {
            e.preventDefault();
            moveFocus(sortedChildren.length - 1, e.shiftKey);
        } else if (e.key === " ") {
            e.preventDefault();
            const ch = sortedChildren[focusedIndex];
            if (ch) selectRowClick(ch.path, orderedPaths, { ctrlOrMeta: true, shift: false, isDir: ch.is_dir });
        } else if (e.key === "Enter") {
            e.preventDefault();
            const ch = sortedChildren[focusedIndex];
            if (ch?.is_dir) {
                if (searchMode) navigateToAbsolutePath(ch.path);
                else setCurrentPath([...currentPath, ch.name]);
            }
        } else if (e.key === "Delete") {
            const ch = sortedChildren[focusedIndex];
            if (!ch || isSyntheticNode(ch) || ch.protected === true) return;
            e.preventDefault();
            scheduleDeferredDelete({ node: ch, permanent: false });
        } else if (e.key === "Escape") {
            if (currentPath.length > 1) {
                e.preventDefault();
                e.stopPropagation();
                setCurrentPath(currentPath.slice(0, -1));
            }
        }
    };

    const confirmContextDelete = () => {
        if (!deleteTarget) return;
        const { node: target, mode: delMode } = deleteTarget;
        setDeleteTarget(null);
        scheduleDeferredDelete({ node: target, permanent: delMode === "permanent" });
    };

    const menuNode = menu?.node;
    const menuSynthetic = menuNode ? isSyntheticNode(menuNode) : false;
    const menuProtected = menuNode?.protected === true;
    const menuBlocked = menuSynthetic || menuProtected;

    return (
        <div
            ref={gridRef}
            role="grid"
            aria-label={`Contents of ${node.name}`}
            aria-rowcount={sortedChildren.length + 1}
            aria-colcount={LIST_COLUMN_COUNT}
            aria-multiselectable
            aria-activedescendant={sortedChildren[focusedIndex] ? rowDomId(focusedIndex) : undefined}
            tabIndex={0}
            onKeyDown={onListKeyDown}
            className="flex-1 flex flex-col w-full overflow-hidden outline-none"
        >
            <div
                role="row"
                aria-rowindex={1}
                className="grid items-center gap-3 pl-6 pr-[30px] h-9 border-b border-border text-meta font-medium text-text-subtle select-none shrink-0"
                style={{ gridTemplateColumns: gridTemplate }}
            >
                {header("name", "Name")}
                {header("size", "Size", "size")}
                {header("share", "% of parent", "share")}
                {header("count", "Items", "items")}
                <span role="columnheader" className="relative text-right">
                    Change
                    <ColumnResizeHandle
                        label="Change"
                        width={widths.change}
                        onResize={(width) => setDragWidth({ key: "change", width })}
                        onCommit={(width) => {
                            setListColumnWidth("change", width);
                            setDragWidth(null);
                        }}
                    />
                </span>
                {header("modified", "Modified", "modified")}
                {header("type", "Type", "type")}
                <span role="columnheader" className="sr-only">Actions</span>
            </div>
            <ContextMenu>
                <ContextMenuTrigger asChild onContextMenu={onListContextMenu}>
                <div
                        ref={listRef}
                    role="rowgroup"
                    className="flex-1 overflow-y-auto w-full scrollbar-slim overscroll-contain [scrollbar-gutter:stable] px-3 py-1 outline-none"
                    onMouseEnter={() => {
                        pointerInList.current = true;
                    }}
                    onMouseLeave={() => {
                        pointerInList.current = false;
                        useScanStore.getState().setHoveredPath(null);
                    }}
                >
                    {sortedChildren.length > 0 ? (
                        <div style={{ height: rowVirtualizer.getTotalSize(), position: "relative", width: "100%" }}>
                            {rowVirtualizer.getVirtualItems().map((vr) => {
                                const child = sortedChildren[vr.index];
                                if (!child) return null;
                                const entrance = rowEntrance(vr.index);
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
                                        <div className={entrance.className} style={entrance.style}>
                                        <ListItem
                                            node={child}
                                            gridTemplate={gridTemplate}
                                            parentSize={parentSize}
                                            onActivate={handleRowActivate}
                                            onContextMenu={handleContextMenu}
                                            onDeleteRequest={handleDeleteRequest}
                                            isSelected={selectedSet.has(child.path)}
                                            isFocused={focusedIndex === vr.index}
                                            rowIndex={vr.index + 2}
                                            domId={rowDomId(vr.index)}
                                        />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <EmptyState
                            title={hasActiveFilter ? "Nothing matches" : "Nothing to show here"}
                            description={
                                hasActiveFilter
                                    ? "No items in this folder match the current search or filters."
                                    : "This folder is empty."
                            }
                            action={
                                hasActiveFilter ? (
                                    <Button
                                        variant="secondary"
                                        onClick={() => {
                                            const st = useScanStore.getState();
                                            st.setSearchQuery("");
                                            st.setCategoryFilter("all");
                                            st.setExtFilter(null);
                                        }}
                                    >
                                        Clear filters
                                    </Button>
                                ) : undefined
                            }
                        />
                    )}
                </div>
                </ContextMenuTrigger>
                {menuNode && (
                    <ContextMenuContent className="min-w-44" onCloseAutoFocus={(e) => e.preventDefault()}>
                        <ContextMenuItem
                            onSelect={async () => {
                                try {
                                    const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
                                    await revealItemInDir(menuNode.path);
                                } catch {
                                    toast("error", "Failed to open path");
                                }
                            }}
                        >
                            <Folder size={16} /> Open in Explorer
                        </ContextMenuItem>
                        <ContextMenuItem
                            onSelect={async () => {
                                try {
                                    await navigator.clipboard.writeText(menuNode.path);
                                    toast("success", "Path copied to clipboard");
                                } catch {
                                    toast("error", "Failed to copy path");
                                }
                            }}
                        >
                            <FileKey size={16} /> Copy path
                        </ContextMenuItem>
                        <ContextMenuItem disabled={menuSynthetic} onSelect={() => void rescanPath(menuNode.path)}>
                            <RefreshCw size={16} /> {menuNode.is_dir ? "Rescan folder" : "Rescan parent folder"}
                        </ContextMenuItem>
                        <ContextMenuItem
                            disabled={menuSynthetic}
                            onSelect={() => {
                                invoke("show_properties", { path: menuNode.path }).catch(() => toast("error", "Could not open properties"));
                            }}
                        >
                            <Info size={16} /> Properties
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem
                            disabled={menuBlocked}
                            onSelect={() => scheduleDeferredDelete({ node: menuNode, permanent: false })}
                        >
                            <Trash2 size={16} /> Move to Recycle Bin
                        </ContextMenuItem>
                        <ContextMenuItem
                            variant="destructive"
                            disabled={menuBlocked}
                            onSelect={() => setDeleteTarget({ node: menuNode, mode: "permanent" })}
                        >
                            <ArchiveX size={16} /> Delete Permanently
                        </ContextMenuItem>
                    </ContextMenuContent>
                )}
            </ContextMenu>

            <ConfirmModal
                isOpen={!!deleteTarget}
                title="Delete permanently?"
                message={
                    deleteTarget
                        ? `Permanently delete "${deleteTarget.node.name}" (${fmt(deleteTarget.node.size)}) from disk? This cannot be undone.`
                        : ""
                }
                confirmLabel="Delete permanently"
                variant="danger"
                onConfirm={confirmContextDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
}