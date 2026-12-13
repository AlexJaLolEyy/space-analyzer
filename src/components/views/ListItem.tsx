import { ShieldAlert, Trash2 } from "lucide-react";
import { memo } from "react";
import { getCategoryIcon } from "../../lib/categoryIcons";
import { deltaClass, getCategoryColor } from "../../lib/colors";
import { formatDate, formatDelta, useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { isSyntheticNode } from "../../lib/typeFilter";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export const LIST_ROW_HEIGHT = 28;

const CATEGORY_LABEL: Partial<Record<ScanNode["category"], string>> = { DiskImage: "Disk image" };

/** Label shown in the Type column and used to sort by it. */
export const nodeTypeLabel = (node: ScanNode): string => (node.is_dir ? "Folder" : CATEGORY_LABEL[node.category] ?? node.category);

interface ListItemProps {
    node: ScanNode;
    /** Shared grid template from listGridTemplate, so rows line up with the header. */
    gridTemplate: string;
    parentSize: number;
    onActivate: (node: ScanNode, e: React.MouseEvent) => void;
    onContextMenu: (node: ScanNode, e: React.MouseEvent) => void;
    onDeleteRequest: (node: ScanNode, mode: "recycle" | "permanent", e: React.MouseEvent) => void;
    isSelected?: boolean;
    isFocused?: boolean;
    rowIndex?: number;
    domId?: string;
    rowRef?: React.RefCallback<HTMLDivElement | null>;
}

const getExtBadge = (name: string): string | null => {
    const dot = name.lastIndexOf(".");
    if (dot < 0) return null;
    const ext = name.slice(dot).toLowerCase();
    if (ext.length > 6) return null;
    return ext;
};

export const ListItem = memo(function ListItem({
    node,
    gridTemplate,
    parentSize,
    onActivate,
    onContextMenu,
    onDeleteRequest,
    isSelected,
    isFocused,
    rowIndex,
    domId,
    rowRef,
}: ListItemProps) {
    // Lit when the pointer is over this item's cell in the treemap.
    const linkedHover = useScanStore((st) => st.hoveredPath === node.path);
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
            id={domId}
            role="row"
            aria-rowindex={rowIndex}
            aria-selected={!!isSelected}
            onClick={(e) => onActivate(node, e)}
            onContextMenu={(e) => onContextMenu(node, e)}
            onMouseEnter={() => useScanStore.getState().setHoveredPath(node.path)}
            data-list-row="1"
            style={{ height: LIST_ROW_HEIGHT, gridTemplateColumns: gridTemplate }}
            className={cn(
                "grid items-center gap-3 px-3 cursor-pointer transition-colors duration-120 group relative outline-none rounded-sm",
                isSelected ? "bg-brand-soft" : linkedHover ? "bg-surface-2" : "hover:bg-surface-2",
                isFocused && "ring-1 ring-inset ring-brand"
            )}
        >
            <div role="gridcell" className="flex items-center gap-2 min-w-0">
                <span className="shrink-0 size-4 flex items-center justify-center" style={{ color }}>
                    {getCategoryIcon(node.category, isDir)}
                </span>
                <p className="text-body text-text truncate flex items-center gap-2 min-w-0" title={node.name}>
                    {isProtected && (
                        <span title="System-protected file — deletion disabled" className="shrink-0 inline-flex">
                            <ShieldAlert size={16} className="text-warn" aria-hidden />
                        </span>
                    )}
                    <span className="truncate">{node.name}</span>
                    {extBadge && <span className="mono text-caption text-text-muted shrink-0">{extBadge}</span>}
                </p>
            </div>

            <span role="gridcell" className="relative self-stretch flex items-center justify-end">
                <span
                    aria-hidden
                    className="absolute left-0 inset-y-1 rounded-sm"
                    style={{ width: `${Math.min(100, percentage)}%`, minWidth: percentage > 0 ? 2 : 0, background: "var(--size-ramp)" }}
                />
                <span className="relative text-body text-text tabular-nums whitespace-nowrap pr-1">{fmt(shownSize)}</span>
            </span>
            <span role="gridcell" className="text-meta text-text-muted tabular-nums text-right">{percentage < 0.1 ? "<0.1" : percentage.toFixed(1)}%</span>
            <span role="gridcell" className="text-meta text-text-muted tabular-nums text-right">
                {isDir ? node.file_count.toLocaleString() : ""}
            </span>
            <span
                role="gridcell"
                className={cn(
                    "text-meta tabular-nums text-right whitespace-nowrap",
                    hasDelta ? deltaClass(node.delta!) : "text-text-muted"
                )}
                title={hasDelta ? "Change since the previous scan" : undefined}
            >
                {hasDelta ? formatDelta(node.delta!, fmt) : ""}
            </span>
            <span role="gridcell" className="text-meta text-text-muted tabular-nums text-right">
                {node.last_modified ? formatDate(node.last_modified * 1000) : "—"}
            </span>
            <span role="gridcell" className="text-meta text-text-muted truncate text-right" title={nodeTypeLabel(node)}>
                {nodeTypeLabel(node)}
            </span>
            <div role="gridcell" className="flex justify-end">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            type="button"
                            disabled={isBlockedDelete}
                            onClick={(e) => onDeleteRequest(node, "recycle", e)}
                            aria-label={`Move ${node.name} to Recycle Bin`}
                            className="inline-flex size-6 items-center justify-center rounded-sm text-text-subtle hover:text-danger hover:bg-surface-3 transition-colors duration-120 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-0"
                        >
                            <Trash2 size={16} aria-hidden />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent>{isProtected ? "System-protected file — deletion disabled" : "Move to Recycle Bin"}</TooltipContent>
                </Tooltip>
            </div>
        </div>
    );
});