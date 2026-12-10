import { useVirtualizer } from "@tanstack/react-virtual";
import { ArchiveX, FileKey, Folder, Info, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scheduleDeferredDelete } from "../../lib/deferredDelete";
import { useFormatBytes } from "../../lib/format";
import { invoke } from "../../lib/ipc";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { rescanPath } from "../../lib/refresh";
import { isSyntheticNode } from "../../lib/typeFilter";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import type { ScanNode } from "../../types/scan";
import { ConfirmModal } from "../ui/ConfirmModal";
import { EmptyState } from "../ui/EmptyState";
import { LIST_COLUMNS, LIST_ROW_HEIGHT, ListItem } from "./ListItem";

interface ListViewProps {
    node: ScanNode;
    /** When true, rows are global search hits — navigate by full path. */
    searchMode?: boolean;
}

const MENU_W = 176;
const MENU_H = 230;
const MENU_ITEM =
    "flex items-center gap-2 w-full text-left px-3 py-2 hover:bg-surface-2 rounded-md transition-colors duration-120 disabled:opacity-40";

export function ListView({ node, searchMode = false }: ListViewProps) {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const parentSize = nodeSize(node, mode);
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
    const [menu, setMenu] = useState<{ node: ScanNode; x: number; y: number } | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ node: ScanNode; mode: "recycle" | "permanent" } | null>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const toast = useCallback((type: Parameters<ReturnType<typeof useToastStore.getState>["addToast"]>[0], msg: string) => {
        useToastStore.getState().addToast(type, msg);
    }, []);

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
    const pathToIndex = useMemo(() => {
        const m = new Map<string, number>();
        sortedChildren.forEach((c, i) => m.set(c.path, i));
        return m;
    }, [sortedChildren]);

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

    const handleContextMenu = useCallback((target: ScanNode, e: React.MouseEvent) => {
        e.preventDefault();
        const x = Math.min(e.clientX, window.innerWidth - MENU_W - 4);
        const y = Math.min(e.clientY, window.innerHeight - MENU_H - 4);
        setMenu({ node: target, x, y });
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
            if (!ch || isSyntheticNode(ch) || ch.protected === true) return;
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
                                        parentSize={parentSize}
                                        onActivate={handleRowActivate}
                                        onContextMenu={handleContextMenu}
                                        onDeleteRequest={handleDeleteRequest}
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

            {menu && menuNode && (
                <>
                    <div
                        className="fixed inset-0 z-40"
                        onClick={(e) => {
                            e.stopPropagation();
                            setMenu(null);
                        }}
                        onContextMenu={(e) => {
                            e.preventDefault();
                            setMenu(null);
                        }}
                    />
                    <div
                        className="fixed z-50 min-w-44 frost shadow-pop text-text rounded-lg p-1 text-sm flex flex-col"
                        style={{ top: menu.y, left: menu.x }}
                    >
                        <button
                            type="button"
                            className={MENU_ITEM}
                            onClick={async (e) => {
                                e.stopPropagation();
                                setMenu(null);
                                try {
                                    const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
                                    await revealItemInDir(menuNode.path);
                                } catch {
                                    toast("error", "Failed to open path");
                                }
                            }}
                        >
                            <Folder size={14} /> Open in Explorer
                        </button>
                        <button
                            type="button"
                            className={MENU_ITEM}
                            onClick={async (e) => {
                                e.stopPropagation();
                                setMenu(null);
                                try {
                                    await navigator.clipboard.writeText(menuNode.path);
                                    toast("success", "Path copied to clipboard");
                                } catch {
                                    toast("error", "Failed to copy path");
                                }
                            }}
                        >
                            <FileKey size={14} /> Copy Path
                        </button>
                        <button
                            type="button"
                            className={MENU_ITEM}
                            disabled={menuSynthetic}
                            onClick={(e) => {
                                e.stopPropagation();
                                setMenu(null);
                                void rescanPath(menuNode.path);
                            }}
                        >
                            <RefreshCw size={14} /> {menuNode.is_dir ? "Rescan folder" : "Rescan parent folder"}
                        </button>
                        <button
                            type="button"
                            className={MENU_ITEM}
                            disabled={menuSynthetic}
                            onClick={(e) => {
                                e.stopPropagation();
                                setMenu(null);
                                invoke("show_properties", { path: menuNode.path }).catch(() => toast("error", "Could not open properties"));
                            }}
                        >
                            <Info size={14} /> Properties
                        </button>
                        <div className="h-px bg-border my-1" />
                        <button
                            type="button"
                            disabled={menuBlocked}
                            className={MENU_ITEM}
                            onClick={(e) => {
                                e.stopPropagation();
                                setMenu(null);
                                if (menuBlocked) {
                                    toast("warning", menuProtected ? "System-protected file — deletion disabled." : "This aggregate entry cannot be deleted.");
                                    return;
                                }
                                setDeleteTarget({ node: menuNode, mode: "recycle" });
                            }}
                        >
                            <Trash2 size={14} /> Move to Recycle Bin
                        </button>
                        <button
                            type="button"
                            disabled={menuBlocked}
                            className={cn(MENU_ITEM, "text-danger")}
                            onClick={(e) => {
                                e.stopPropagation();
                                setMenu(null);
                                if (menuBlocked) {
                                    toast("warning", menuProtected ? "System-protected file — deletion disabled." : "This aggregate entry cannot be deleted.");
                                    return;
                                }
                                setDeleteTarget({ node: menuNode, mode: "permanent" });
                            }}
                        >
                            <ArchiveX size={14} /> Delete Permanently
                        </button>
                    </div>
                </>
            )}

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

            <ConfirmModal
                isOpen={!!deleteTarget}
                title={deleteTarget?.mode === "permanent" ? "Delete Permanently?" : "Move to Recycle Bin?"}
                message={
                    deleteTarget
                        ? `Are you sure you want to ${deleteTarget.mode === "permanent" ? "permanently delete" : "move"} "${deleteTarget.node.name}" (${fmt(deleteTarget.node.size)}) ${deleteTarget.mode === "permanent" ? "from disk" : "to the Recycle Bin"}? You can undo for a few seconds after confirming.`
                        : ""
                }
                confirmLabel={deleteTarget?.mode === "permanent" ? "Delete" : "Move to Bin"}
                variant={deleteTarget?.mode === "permanent" ? "danger" : "warning"}
                isLoading={false}
                onConfirm={confirmContextDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
}