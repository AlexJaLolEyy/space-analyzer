import { useMemo } from "react";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { findNodeByAbsolutePath, findNodeByPath, useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";
import { TimeAgo } from "../ui/TimeAgo";

const LOOKUP_LIMIT = 200;

/** 24 px strip under the Explore panes: what is selected on the left, what was scanned on the right. */
export function StatusBar() {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const scanTree = useScanStore((s) => s.scanTree);
    const scanInfo = useScanStore((s) => s.scanInfo);
    const selectedPaths = useScanStore((s) => s.selectedPaths);
    const currentNode = useScanStore((s) => findNodeByPath(s.scanTree, s.currentPath));

    const selectedSize = useMemo(() => {
        if (!scanTree || selectedPaths.length === 0) return 0;
        const local = new Map<string, ScanNode>();
        for (const c of currentNode?.children ?? []) local.set(c.path, c);
        let total = 0;
        for (const p of selectedPaths) {
            const n = local.get(p) ?? (selectedPaths.length <= LOOKUP_LIMIT ? findNodeByAbsolutePath(scanTree, p) : null);
            if (n) total += nodeSize(n, mode);
        }
        return total;
    }, [scanTree, currentNode, selectedPaths, mode]);

    if (!scanTree) return null;
    const n = selectedPaths.length;

    return (
        <div
            role="status"
            className="h-6 shrink-0 flex items-center justify-between gap-4 px-3 border-t border-border bg-surface text-meta text-text-muted tabular-nums select-none"
        >
            <span className="truncate">
                {n > 0 ? (
                    <>
                        {n.toLocaleString()} selected · <span className="mono text-text">{fmt(selectedSize)}</span>
                    </>
                ) : (
                    "Nothing selected"
                )}
            </span>
            <span className="truncate shrink-0">
                Scanned <span className="mono text-text">{fmt(nodeSize(scanTree, mode))}</span> · {scanTree.file_count.toLocaleString()} files
                {scanInfo && (
                    <>
                        {" "}· {scanInfo.engine} · <TimeAgo ts={scanInfo.scannedAt} />
                    </>
                )}
            </span>
        </div>
    );
}
