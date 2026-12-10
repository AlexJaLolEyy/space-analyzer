import {
    AlignLeft,
    Archive,
    Code,
    Component,
    Disc,
    FileKey,
    Folder,
    Gamepad2,
    HardDrive,
    Hexagon,
    Image,
    Music,
    Shield,
    ShieldAlert,
    Trash2,
    Video,
} from "lucide-react";
import { memo } from "react";
import { CATEGORY_LABEL, deltaClass, getCategoryColor } from "../../lib/colors";
import { formatDelta, useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { isSyntheticNode } from "../../lib/typeFilter";
import { cn } from "../../lib/utils";
import type { FileCategory, ScanNode } from "../../types/scan";

export const LIST_ROW_HEIGHT = 44;

/** One grid template for the header and every row: Name, %, Size, Change, Modified, Actions. */
export const LIST_COLUMNS = "minmax(0,1fr) 56px 88px 88px 96px 32px";

interface ListItemProps {
    node: ScanNode;
    parentSize: number;
    onActivate: (node: ScanNode, e: React.MouseEvent) => void;
    onContextMenu: (node: ScanNode, e: React.MouseEvent) => void;
    onDeleteRequest: (node: ScanNode, mode: "recycle" | "permanent", e: React.MouseEvent) => void;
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
        case "Game": return <Gamepad2 {...ICON_PROPS} />;
        case "DiskImage": return <Disc {...ICON_PROPS} />;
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

export const ListItem = memo(function ListItem({
    node,
    parentSize,
    onActivate,
    onContextMenu,
    onDeleteRequest,
    isSelected,
    isFocused,
    rowRef,
}: ListItemProps) {
    const isDir = node.is_dir;
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const shownSize = nodeSize(node, mode);
    const percentage = parentSize > 0 ? (shownSize / parentSize) * 100 : 0;
    const color = isDir ? "var(--text-muted)" : getCategoryColor(node.category);
    const extBadge = !isDir ? getExtBadge(node.name) : null;

    const isSynthetic = isSyntheticNode(node);
    const isProtected = node.protected === true;
    const isBlockedDelete = isSynthetic || isProtected;

    const hasDelta = node.delta !== undefined && Math.abs(node.delta) >= 1048576;

    return (
        <div
            ref={rowRef}
            onClick={(e) => onActivate(node, e)}
            onContextMenu={(e) => onContextMenu(node, e)}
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
                        {isDir ? `${node.file_count.toLocaleString()} items` : CATEGORY_LABEL[node.category]}
                    </p>
                </div>
            </div>

            <span className="text-xs text-text-muted tabular-nums text-right">{percentage < 0.1 ? "<0.1" : percentage.toFixed(1)}%</span>
            <span className="text-sm text-text tabular-nums text-right whitespace-nowrap">{fmt(shownSize)}</span>
            <span
                className={cn(
                    "text-xs tabular-nums text-right whitespace-nowrap",
                    hasDelta ? deltaClass(node.delta!) : "text-text-muted"
                )}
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
                    onClick={(e) => onDeleteRequest(node, "recycle", e)}
                    title={isProtected ? "System-protected file — deletion disabled" : "Move to Recycle Bin"}
                    className="p-1 rounded-md text-text-subtle hover:text-danger hover:bg-surface-3 transition-colors duration-120 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-0"
                >
                    <Trash2 size={14} />
                </button>
            </div>

            <div className="absolute left-3 right-3 bottom-0 h-0.5 bg-surface-3/70 rounded-full overflow-hidden">
                <div className="h-full bg-accent/60" style={{ width: `${Math.min(100, percentage)}%` }} />
            </div>
        </div>
    );
});