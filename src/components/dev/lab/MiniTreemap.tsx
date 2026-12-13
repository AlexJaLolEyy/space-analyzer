import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatBytes, LAB_TREE, totalSize, type LabNode } from "./data";

const W = 420;
const H = 220;

interface Cell {
    node: LabNode;
    x: number;
    y: number;
    w: number;
    h: number;
}

function layout(root: LabNode): Cell[] {
    const h = hierarchy<LabNode>(root, (d) => d.children)
        .sum((d) => (d.children ? 0 : d.size))
        .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    treemap<LabNode>().tile(treemapSquarify).size([W, H]).paddingInner(1).round(true)(h);
    return (h.children ?? []).map((c) => {
        const r = c as typeof c & { x0: number; y0: number; x1: number; y1: number };
        return { node: c.data, x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 };
    });
}

function CellView({ c, i, selected, onClick }: { c: Cell; i: number; selected: boolean; onClick?: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="absolute overflow-hidden p-1.5 text-left text-[11px] leading-tight"
            style={{
                left: c.x,
                top: c.y,
                width: c.w,
                height: c.h,
                background: `var(--chart-${Math.min(i + 1, 8)})`,
                color: i < 4 ? "var(--brand-fg)" : "var(--foreground)",
                cursor: c.node.children ? "pointer" : "default",
                // the selection outline: accent ring over a card-coloured keyline so it reads on any fill
                boxShadow: selected ? "inset 0 0 0 2px var(--card), inset 0 0 0 4px var(--brand-text, var(--brand))" : undefined,
            }}
        >
            <span className="block truncate font-medium">{c.node.name}</span>
            <span className="block truncate opacity-80 tabular-nums">{formatBytes(totalSize(c.node))}</span>
        </button>
    );
}

/** Static treemap with one cell selected, to judge the outline in each accent. */
export function SelectionTreemap() {
    const cells = useMemo(() => layout(LAB_TREE), []);
    return (
        <div className="relative m-2" style={{ width: W, height: H, background: "var(--card)", maxWidth: "calc(100% - 1rem)" }}>
            {cells.map((c, i) => (
                <CellView key={c.node.name} c={c} i={i} selected={i === 1} />
            ))}
        </div>
    );
}

export type DrillStyle = "zoom" | "fade";

/** Click a folder to drill in. Zoom grows the clicked cell to fill (180 ms); fade crossfades (150 ms). */
export function DrillTreemap({ style }: { style: DrillStyle }) {
    const [path, setPath] = useState<LabNode[]>([LAB_TREE]);
    const [from, setFrom] = useState<Cell | null>(null);
    const current = path[path.length - 1];
    const cells = useMemo(() => layout(current), [current]);

    const drill = (c: Cell) => {
        if (!c.node.children) return;
        setFrom(c);
        setPath((p) => [...p, c.node]);
    };
    const up = () => {
        setFrom(null);
        setPath((p) => (p.length > 1 ? p.slice(0, -1) : p));
    };

    const zoomIn = style === "zoom" && from !== null;
    return (
        <div className="flex flex-col gap-2 p-2">
            <div className="flex items-center gap-2 text-xs">
                <Button size="xs" variant="secondary" onClick={up} disabled={path.length === 1}>
                    Up
                </Button>
                <span className="truncate text-text-muted">{path.map((n) => n.name).join(" / ")}</span>
            </div>
            <div className="relative overflow-hidden" style={{ width: W, height: H, maxWidth: "100%", background: "var(--card)" }}>
                <motion.div
                    key={path.length + current.name}
                    className="absolute inset-0"
                    style={{ transformOrigin: "0 0" }}
                    initial={
                        zoomIn
                            ? { x: from.x, y: from.y, scaleX: from.w / W, scaleY: from.h / H, opacity: 0.4 }
                            : { opacity: 0 }
                    }
                    animate={{ x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1 }}
                    transition={
                        style === "zoom"
                            ? { duration: 0.18, ease: [0.2, 0, 0, 1] }
                            : { duration: 0.15, ease: "linear" }
                    }
                >
                    {cells.map((c, i) => (
                        <CellView key={c.node.name} c={c} i={i} selected={false} onClick={() => drill(c)} />
                    ))}
                </motion.div>
            </div>
        </div>
    );
}
