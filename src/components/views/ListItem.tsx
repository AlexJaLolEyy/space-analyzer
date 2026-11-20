import { invoke } from "@tauri-apps/api/core";
import {
    AlignLeft,
    Archive,
    ArchiveX,
    Code,
    Component,
    FileKey,
    Folder,
    HardDrive,
    Hexagon,
    Image,
    Info,
    Music,
    RefreshCw,
    Shield,
    ShieldAlert,
    Trash2,
    Video,
} from "lucide-react";
import { useState } from "react";
import { getCategoryColor } from "../../lib/colors";
import { scheduleDeferredDelete } from "../../lib/deferredDelete";
import { formatDelta, useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { rescanPath } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useToastStore } from "../../stores/toastStore";
import type { FileCategory, ScanNode } from "../../types/scan";
import { ConfirmModal } from "../ui/ConfirmModal";

export const LIST_ROW_HEIGHT = 44;

/** One grid template for the header and every row: Name, %, Size, Change, Modified, Actions. */
export const LIST_COLUMNS = "minmax(0,1fr) 56px 88px 88px 96px 32px";

interface ListItemProps {
    node: ScanNode;
    parentSize: number;
    onActivate: (node: ScanNode, e: React.MouseEvent) => void;
    isSelected?: boolean;
    isFocused?: boolean;
    rowRef?: React.RefCallback<HTMLDivElement | null>;
}

const ICON_PROPS = { size: 15, strokeWidth: 1.75 } as const;

const getCategoryIcon = (category: FileCategory, isDir: boolean) => {
    if (isDir) return <Folder {...ICON_PROPS} />;
    switch (category) {
        case "Video": return <Video {...ICON_PROPS} />;
        case "Image": return <Image {...ICON_PROPS} />;
        case "Audio": return <Music {...ICON_PROPS} />;
        case "Document": return <AlignLeft {...ICON_PROPS} />;
        case "Archive": return <Archive {...ICON_PROPS} />;
        case "Code": return <Code {...ICON_PROPS} />;
        case "System": return <Shield {...ICON_PROPS} />;
        case "Executable": return <Hexagon {...ICON_PROPS} />;
        case "Database": return <HardDrive {...ICON_PROPS} />;
        case "Font": return <Component {...ICON_PROPS} />;
        default: return <FileKey {...ICON_PROPS} />;
    }
};

const getExtBadge = (name: string): string | null => {
    const dot = name.lastIndexOf(".");
    if (dot < 0) return null;
    const ext = name.slice(dot).toLowerCase();
    if (ext.length > 6) return null;
    return ext;
};

const MENU_ITEM = "flex items-center gap-2 w-full text-left px-3 py-2 hover:bg-surface-2 rounded-md transition-colors duration-120 disabled:opacity-40";

export function ListItem({ node, parentSize, onActivate, isSelected, isFocused, rowRef }: ListItemProps) {
    const isDir = node.is_dir;
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const shownSize = nodeSize(node, mode);
    const percentage = parentSize > 0 ? (shownSize / parentSize) * 100 : 0;
    const color = isDir ? "var(--text-muted)" : getCategoryColor(node.category);
    const extBadge = !isDir ? getExtBadge(node.name) : null;

    const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
    const [deleteConfig, setDeleteConfig] = useState<{ mode: "recycle" | "permanent"; open: boolean }>({ mode: "recycle", open: false });

    const isSynthetic = node.path.includes(".space-analyzer");
    const isProtected = node.protected === true;
    const isBlockedDelete = isSynthetic || isProtected;

    const MENU_W = 176;
    const MENU_H = 230;
    const handleContextMenu = (e: React.MouseEvent) => {
        e.preventDefault();
        const x = Math.min(e.clientX, window.innerWidth - MENU_W - 4);
        const y = Math.min(e.clientY, window.innerHeight - MENU_H - 4);
        setMenuPos({ x, y });
    };

    const handleCloseMenu = () => setMenuPos(null);

    const toast = (type: Parameters<ReturnType<typeof useToastStore.getState>["addToast"]>[0], msg: string) =>
        useToastStore.getState().addToast(type, msg);

    const handleOpenInExplorer = async (e: React.MouseEvent) => {
        e.stopPropagation();
        handleCloseMenu();
        try {
            const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
            await revealItemInDir(node.path);
        } catch {
            toast("error", "Failed to open path");
        }
    };

    const handleCopyPath = async (e: React.MouseEvent) => {
        e.stopPropagation();
        handleCloseMenu();
        try {
            await navigator.clipboard.writeText(node.path);
            toast("success", "Path copied to clipboard");
        } catch {
            toast("error", "Failed to copy path");
        }
    };

    const handleDeleteClick = (mode: "recycle" | "permanent", e: React.MouseEvent) => {
        e.stopPropagation();
        handleCloseMenu();
        if (isBlockedDelete) {
            toast("warning", isProtected ? "System-protected file — deletion disabled." : "This aggregate entry cannot be deleted.");
            return;
        }
        setDeleteConfig({ mode, open: true });
    };

    const confirmDelete = () => {
        const permanent = deleteConfig.mode === "permanent";
        setDeleteConfig({ mode: deleteConfig.mode, open: false });
        scheduleDeferredDelete({ node, permanent });
    };

    const hasDelta = node.delta !== undefined && Math.abs(node.delta) >= 1048576;

    return (
        <>
            <div
                ref={rowRef}
                onClick={(e) => onActivate(node, e)}
                onContextMenu={handleContextMenu}
                data-list-row="1"
                style={{ height: LIST_ROW_HEIGHT, gridTemplateColumns: LIST_COLUMNS }}
                className={cn(
                    "grid items-center gap-3 px-3 cursor-pointer transition-colors duration-120 group relative outline-none rounded-sm",
                    isSelected ? "bg-accent-soft" : "hover:bg-surface-2",
                    isFocused && "ring-1 ring-inset ring-accent"
                )}
            >
                <div className="flex items-center gap-2.5 min-w-0">
                    <span
                        className="shrink-0 w-6 h-6 rounded-md flex items-center justify-center text-text-muted"
                        style={{ background: `color-mix(in srgb, ${color} 14%, transparent)` }}
                    >
                        {getCategoryIcon(node.category, isDir)}
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm text-text truncate flex items-center gap-1.5" title={node.name}>
                            {isProtected && (
                                <span title="System-protected file — deletion disabled" className="shrink-0 inline-flex">
                                    <ShieldAlert size={13} className="text-warn" aria-hidden />
                                </span>
                            )}
                            <span className="truncate">{node.name}</span>
                            {extBadge && <span className="mono text-[10px] text-text-subtle shrink-0">{extBadge}</span>}
                        </p>
                        <p className="text-xs text-text-subtle truncate">
                            {isDir ? `${node.file_count.toLocaleString()} items` : node.category}
                        </p>
                    </div>
                </div>

                <span className="text-xs text-text-muted tabular-nums text-right">{percentage < 0.1 ? "<0.1" : percentage.toFixed(1)}%</span>
                <span className="text-sm text-text tabular-nums text-right whitespace-nowrap">{fmt(shownSize)}</span>
                <span
                    className="text-xs text-text-muted tabular-nums text-right whitespace-nowrap"
                    title={hasDelta ? "Change since the previous scan" : undefined}
                >
                    {hasDelta ? formatDelta(node.delta!, fmt) : ""}
                </span>
                <span className="text-xs text-text-muted tabular-nums text-right">
                    {node.last_modified ? new Date(node.last_modified * 1000).toLocaleDateString() : "—"}
                </span>
                <div className="flex justify-end">
                    <button
                        type="button"
                        disabled={isBlockedDelete}
                        onClick={(e) => handleDeleteClick("recycle", e)}
                        title={isProtected ? "System-protected file — deletion disabled" : "Move to Recycle Bin"}
                        className="p-1 rounded-md text-text-subtle hover:text-danger hover:bg-surface-3 transition-colors duration-120 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-0"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>

                {/* 2px track: separator and share of the parent folder */}
                <div className="absolute left-3 right-3 bottom-0 h-0.5 bg-surface-3/70 rounded-full overflow-hidden">
                    <div className="h-full bg-accent/60" style={{ width: `${Math.min(100, percentage)}%` }} />
                </div>
            </div>

            {menuPos && (
                <>
                    <div
                        className="fixed inset-0 z-40"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleCloseMenu();
                        }}
                        onContextMenu={(e) => {
                            e.preventDefault();
                            handleCloseMenu();
                        }}
                    />
                    <div
                        className="fixed z-50 min-w-44 frost shadow-pop text-text rounded-lg p-1 text-sm flex flex-col"
                        style={{ top: menuPos.y, left: menuPos.x }}
                    >
                        <button className={MENU_ITEM} onClick={handleOpenInExplorer}>
                            <Folder size={14} /> Open in Explorer
                        </button>
                        <button className={MENU_ITEM} onClick={handleCopyPath}>
                            <FileKey size={14} /> Copy Path
                        </button>
                        <button
                            className={MENU_ITEM}
                            disabled={isSynthetic}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleCloseMenu();
                                void rescanPath(node.path);
                            }}
                        >
                            <RefreshCw size={14} /> {node.is_dir ? "Rescan folder" : "Rescan parent folder"}
                        </button>
                        <button
                            className={MENU_ITEM}
                            disabled={isSynthetic}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleCloseMenu();
                                invoke("show_properties", { path: node.path }).catch(() => toast("error", "Could not open properties"));
                            }}
                        >
                            <Info size={14} /> Properties
                        </button>
                        <div className="h-px bg-border my-1" />
                        <button type="button" disabled={isBlockedDelete} className={MENU_ITEM} onClick={(e) => handleDeleteClick("recycle", e)}>
                            <Trash2 size={14} /> Move to Recycle Bin
                        </button>
                        <button
                            type="button"
                            disabled={isBlockedDelete}
                            className={cn(MENU_ITEM, "text-danger")}
                            onClick={(e) => handleDeleteClick("permanent", e)}
                        >
                            <ArchiveX size={14} /> Delete Permanently
                        </button>
                    </div>
                </>
            )}

            <ConfirmModal
                isOpen={deleteConfig.open}
                title={deleteConfig.mode === "permanent" ? "Delete Permanently?" : "Move to Recycle Bin?"}
                message={`Are you sure you want to ${deleteConfig.mode === "permanent" ? "permanently delete" : "move"} "${node.name}" (${fmt(node.size)}) ${deleteConfig.mode === "permanent" ? "from disk" : "to the Recycle Bin"}? You can undo for a few seconds after confirming.`}
                confirmLabel={deleteConfig.mode === "permanent" ? "Delete" : "Move to Bin"}
                variant={deleteConfig.mode === "permanent" ? "danger" : "warning"}
                isLoading={false}
                onConfirm={confirmDelete}
                onCancel={() => setDeleteConfig({ ...deleteConfig, open: false })}
            />
        </>
    );
}
