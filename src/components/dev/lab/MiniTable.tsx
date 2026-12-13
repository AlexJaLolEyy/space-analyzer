import { cn } from "@/lib/utils";
import { formatBytes, LAB_TREE, totalSize } from "./data";

export type SizeBarStyle = "behind" | "under";

const ROWS = LAB_TREE.children!.map((n) => ({ name: n.name, size: totalSize(n), modified: n.modified }));
const MAX = Math.max(...ROWS.map((r) => r.size));
const TOTAL = ROWS.reduce((s, r) => s + r.size, 0);

/** Seeded list rows in the shape of the real list: name, share, size, modified. */
export function MiniTable({
    sizeBar = "under",
    selected = [1],
    focused = 1,
    rows = 6,
}: {
    sizeBar?: SizeBarStyle;
    selected?: number[];
    focused?: number;
    rows?: number;
}) {
    return (
        <div className="p-1.5 text-sm">
            {[...ROWS].sort((a, b) => b.size - a.size).slice(0, rows).map((r, i) => {
                const pct = (r.size / MAX) * 100;
                const isSel = selected.includes(i);
                return (
                    <div
                        key={r.name}
                        className={cn(
                            "relative grid h-9 items-center gap-3 rounded-sm px-3 grid-cols-[1fr_52px_72px_84px]",
                            isSel ? "bg-brand-soft" : "hover:bg-surface-2",
                            i === focused && "ring-1 ring-inset ring-brand",
                        )}
                    >
                        {sizeBar === "behind" && (
                            <div
                                className="absolute inset-y-0.5 left-0 rounded-sm bg-brand/10"
                                style={{ width: `${pct}%` }}
                                aria-hidden
                            />
                        )}
                        <span className="relative truncate">{r.name}</span>
                        <span className="relative text-right text-xs text-text-muted tabular-nums">
                            {((r.size / TOTAL) * 100).toFixed(1)}%
                        </span>
                        <span className="relative text-right tabular-nums">{formatBytes(r.size)}</span>
                        <span className="relative text-right text-xs text-text-muted tabular-nums">{r.modified}</span>
                        {sizeBar === "under" && (
                            <div className="absolute bottom-0 left-3 right-3 h-0.5 overflow-hidden rounded-full bg-surface-3/70">
                                <div className="h-full bg-brand/60" style={{ width: `${pct}%` }} />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
