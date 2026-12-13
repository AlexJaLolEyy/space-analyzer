import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { useFormatBytes } from "../../lib/format";
import { isSyntheticNode } from "../../lib/typeFilter";
import { cn } from "../../lib/utils";
import { findNodeByPath, useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface BreadcrumbSegmentProps {
    /** Path parts up to and including this segment (length >= 2). */
    path: string[];
    isLast: boolean;
    onNavigate: (path: string[]) => void;
}

/** One non-root breadcrumb: a navigate button plus a chevron that lists sibling folders. */
export function BreadcrumbSegment({ path, isLast, onNavigate }: BreadcrumbSegmentProps) {
    const fmt = useFormatBytes();
    const [open, setOpen] = useState(false);
    const name = path[path.length - 1];
    const parentPath = path.slice(0, -1);
    const parent = useScanStore((s) => findNodeByPath(s.scanTree, parentPath));

    const { data: fetched } = useCachedInvoke<ScanNode[]>(
        "get_children",
        { path: parent?.path ?? "", childDepth: 1 },
        { enabled: open && !!parent }
    );

    const siblings = useMemo(() => {
        const src = fetched ?? parent?.children ?? [];
        return src
            .filter((n) => n.is_dir && !isSyntheticNode(n))
            .sort((a, b) => b.size - a.size);
    }, [fetched, parent]);

    return (
        <span className="flex items-center min-w-0 shrink-0 [&:last-child]:shrink">
            <button
                onClick={() => !isLast && onNavigate(path)}
                className={cn(
                    "truncate max-w-36 rounded px-1 transition-colors duration-120",
                    isLast ? "text-text font-medium pointer-events-none" : "hover:text-text hover:bg-surface-2"
                )}
                title={name}
            >
                {name}
            </button>
            <DropdownMenu open={open} onOpenChange={setOpen}>
                <DropdownMenuTrigger asChild>
                    <button
                        className="p-0.5 rounded-md text-text-subtle hover:text-text hover:bg-surface-2 data-[state=open]:bg-surface-2 data-[state=open]:text-text shrink-0 transition-colors duration-120"
                        aria-label={`Folders next to ${name}`}
                    >
                        <ChevronRight size={16} className={cn("transition-transform duration-120", open && "rotate-90")} />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64 max-h-72">
                    <DropdownMenuRadioGroup
                        value={name}
                        onValueChange={(v) => onNavigate([...parentPath, v])}
                    >
                        {siblings.length === 0 && (
                            <p className="px-2 py-3 text-meta text-text-muted">{fetched ? "No other folders" : "Loading…"}</p>
                        )}
                        {siblings.map((n) => (
                            <DropdownMenuRadioItem key={n.path} value={n.name} className="justify-between">
                                <span className="truncate">{n.name}</span>
                                <span className="mono text-meta text-text-muted tabular-nums shrink-0 text-right">{fmt(n.size)}</span>
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>
        </span>
    );
}

interface CollapsedSegmentsProps {
    /** Hidden ancestors as full path arrays. */
    paths: string[][];
    onNavigate: (path: string[]) => void;
}

/** "…" menu holding the middle segments that do not fit. */
export function CollapsedSegments({ paths, onNavigate }: CollapsedSegmentsProps) {
    return (
        <span className="flex items-center shrink-0">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        className="px-1 rounded hover:text-text hover:bg-surface-2 transition-colors duration-120"
                        aria-label="Show hidden folders in path"
                    >
                        …
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56 max-h-72">
                    {paths.map((p) => (
                        <DropdownMenuItem key={p.join("/")} onSelect={() => onNavigate(p)}>
                            <span className="truncate">{p[p.length - 1]}</span>
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
            <ChevronRight size={16} className="text-text-subtle shrink-0" />
        </span>
    );
}
