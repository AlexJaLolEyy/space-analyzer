import { invoke } from "../../lib/ipc";
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from "d3-hierarchy";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCategoryColor, getGapColor, getRankedColor, getShadeColor } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { filterActive, isSyntheticNode } from "../../lib/typeFilter";
import { useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "../ui/ErrorState";
import { Reveal } from "../ui/Reveal";
import { errorMessage } from "../../lib/errors";

interface TreemapViewProps {
    node: ScanNode;
}

type RNode = HierarchyRectangularNode<ScanNode>;

const HEADER_H = 17;

/** Six static blocks in a squarified arrangement, same box as the canvas. */
function TreemapSkeleton() {
    return (
        <div className="flex-1 min-h-0 p-4" aria-busy="true">
            <div className="h-full min-h-[200px] grid grid-cols-[3fr_2fr] grid-rows-[3fr_2fr] gap-px">
                <Skeleton className="row-span-2 rounded-sm" />
                <Skeleton className="rounded-sm" />
                <div className="grid grid-cols-2 grid-rows-2 gap-px">
                    <Skeleton className="rounded-sm" />
                    <Skeleton className="rounded-sm" />
                    <Skeleton className="rounded-sm" />
                    <Skeleton className="rounded-sm" />
                </div>
            </div>
        </div>
    );
}

function TreemapTooltip({
    hover,
    rootTotal,
    sizeMode,
    fmt,
    mouseRef,
}: {
    hover: RNode;
    rootTotal: number;
    sizeMode: ReturnType<typeof useSizeMode>;
    fmt: ReturnType<typeof useFormatBytes>;
    mouseRef: React.RefObject<{ x: number; y: number }>;
}) {
    const elRef = useRef<HTMLDivElement>(null);
    const d = hover.data;
    const synthetic = isSyntheticNode(d);
    useEffect(() => {
        let raf = 0;
        const frame = () => {
            const el = elRef.current;
            const p = mouseRef.current;
            if (el && p) {
                const x = Math.min(p.x + 14, window.innerWidth - 270);
                const y = Math.min(p.y + 14, window.innerHeight - 130);
                el.style.transform = `translate(${x}px, ${y}px)`;
            }
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
    }, [hover, mouseRef]);

    return (
        <div
            ref={elRef}
            className="fixed top-0 left-0 pointer-events-none surface-overlay p-3 rounded-lg z-50 text-body max-w-64"
            style={{ transform: "translate(0, 0)" }}
        >
            <p className="font-semibold truncate">{d.name}</p>
            <p className="text-text-muted">
                {fmt(nodeSize(d, sizeMode))}
                {rootTotal > 0 && (
                    <span className="ml-1.5 text-meta">
                        ({(((hover.value ?? nodeSize(d, sizeMode)) / rootTotal) * 100).toFixed(1)}%)
                    </span>
                )}
            </p>
            {d.file_count > 0 && (
                <p className="text-meta text-text-muted">{d.file_count.toLocaleString()} items</p>
            )}
            {(d.is_dir && !synthetic) || synthetic ? (
                <p className="text-meta text-brand-text mt-1">
                    {synthetic ? "Click to show in list" : "Click to open"}
                </p>
            ) : null}
        </div>
    );
}

export function TreemapView({ node }: TreemapViewProps) {
    const fmt = useFormatBytes();
    const sizeMode = useSizeMode();
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const overlayRef = useRef<HTMLCanvasElement>(null);
    const nodesRef = useRef<RNode[]>([]);
    const seqRef = useRef(0);

    const categoryFilter = useScanStore((s) => s.categoryFilter);
    const extFilter = useScanStore((s) => s.extFilter);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);
    const setViewMode = useScanStore((s) => s.setViewMode);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const currentPath = useScanStore((s) => s.currentPath);

    const [data, setData] = useState<ScanNode | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [retryTick, setRetryTick] = useState(0);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [hover, setHover] = useState<RNode | null>(null);
    const [pointerNav, setPointerNav] = useState(false);
    const [focusPath, setFocusPath] = useState<string | null>(null);
    const [hasFocus, setHasFocus] = useState(false);
    const mouseRef = useRef({ x: 0, y: 0 });

    const filtering = filterActive(categoryFilter, extFilter);

    useEffect(() => {
        const seq = ++seqRef.current;
        setLoadError(null);
        (async () => {
            if (import.meta.env.DEV && localStorage.getItem("failTreemap")) {
                throw new Error("failTreemap dev flag is set");
            }
            return invoke<ScanNode>("get_treemap", {
            path: node.path,
            depth: 3,
            minFraction: 0.0005,
            maxNodes: 4000,
            onDisk: sizeMode === "disk",
            category: filtering && categoryFilter !== "all" ? categoryFilter : null,
            ext: filtering ? extFilter : null,
            });
        })()
            .then((d) => {
                if (seq === seqRef.current) setData(d);
            })
            .catch((e) => {
                console.error("get_treemap failed:", e);
                if (seq === seqRef.current) setLoadError(errorMessage(e));
            });
    }, [node.path, sizeMode, node.size, node.alloc, categoryFilter, extFilter, filtering, retryTick]);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => {
            const r = el.getBoundingClientRect();
            setSize({ w: Math.floor(r.width), h: Math.floor(r.height) });
        });
        ro.observe(el);
        return () => ro.disconnect();
        // The container only exists once data has loaded, so observe again at that point.
    }, [data !== null]);

    const layout = useMemo(() => {
        if (!data || size.w < 10 || size.h < 10) return [] as RNode[];
        const root = hierarchy<ScanNode>(data, (d) => (d.children.length ? d.children : null))
            .sum((d) => (d.children.length ? 0 : nodeSize(d, sizeMode)))
            .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
        if (!root.value) return [] as RNode[];
        const laid = treemap<ScanNode>()
            .tile(treemapSquarify)
            .size([size.w, size.h])
            .paddingOuter(2)
            .paddingInner(1)
            .paddingTop((d) => (d.depth > 0 && d.children ? HEADER_H : 2))(root);
        return laid.descendants();
    }, [data, size, sizeMode]);

    nodesRef.current = layout;

    const topIndex = useMemo(() => {
        const m = new Map<ScanNode, number>();
        layout[0]?.children?.forEach((c, i) => {
            c.descendants().forEach((d) => m.set(d.data, i));
        });
        return m;
    }, [layout]);

    const topCells = useMemo(() => layout[0]?.children ?? [], [layout]);
    const focusCell = useMemo(
        () => (focusPath ? (topCells.find((c) => c.data.path === focusPath) ?? null) : null),
        [topCells, focusPath]
    );

    useEffect(() => {
        // After drilling in or out, move the keyboard focus onto the first cell of the new level.
        if (hasFocus && !focusCell && topCells[0]) setFocusPath(topCells[0].data.path);
    }, [hasFocus, focusCell, topCells]);

    const describe = (n: RNode) => {
        const parentValue = n.parent?.value ?? 0;
        const pct = parentValue > 0 ? (((n.value ?? 0) / parentValue) * 100).toFixed(1) : "0";
        return `${n.data.name}, ${fmt(nodeSize(n.data, sizeMode))}, ${pct}% of parent`;
    };

    const targetAtDepth1 = (n: RNode): RNode | null => {
        let t: RNode | null = n;
        while (t && t.depth > 1) t = t.parent;
        return t && t.depth === 1 ? t : null;
    };

    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || size.w < 10) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = size.w * dpr;
        canvas.height = size.h * dpr;
        canvas.style.width = `${size.w}px`;
        canvas.style.height = `${size.h}px`;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size.w, size.h);
        ctx.textBaseline = "middle";
        const gap = getGapColor();
        const shadeColor = getShadeColor();

        const clip = (text: string, maxW: number) => {
            if (ctx.measureText(text).width <= maxW) return text;
            let t = text;
            while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
            return t + "…";
        };

        for (const n of layout) {
            if (n.depth === 0) continue;
            const w = n.x1 - n.x0;
            const h = n.y1 - n.y0;
            if (w < 2 || h < 2) continue;
            const d = n.data;
            const hasKids = !!n.children;
            const base = d.is_dir
                ? getRankedColor(topIndex.get(d) ?? 0)
                : isSyntheticNode(d)
                  ? getCategoryColor("Other")
                  : getCategoryColor(d.category);

            ctx.globalAlpha = 1;
            ctx.fillStyle = base;
            ctx.fillRect(n.x0, n.y0, w, h);
            const shade = Math.min(0.5, (n.depth - 1) * 0.13 + (hasKids ? 0.1 : 0));
            if (shade > 0) {
                ctx.fillStyle = shadeColor;
                ctx.globalAlpha = shade;
                ctx.fillRect(n.x0, n.y0, w, h);
                ctx.globalAlpha = 1;
            }
            if (isSyntheticNode(d)) {
                ctx.fillStyle = shadeColor;
                ctx.globalAlpha = 0.25;
                ctx.fillRect(n.x0, n.y0, w, h);
                ctx.globalAlpha = 1;
            }
            if (hasKids) {
                ctx.fillStyle = shadeColor;
                ctx.globalAlpha = 0.28;
                ctx.fillRect(n.x0, n.y0, w, Math.min(HEADER_H, h));
                ctx.globalAlpha = 1;
            }
            ctx.strokeStyle = gap;
            ctx.lineWidth = 1;
            ctx.strokeRect(n.x0 + 0.5, n.y0 + 0.5, w - 1, h - 1);

            if (hasKids) {
                if (w > 36 && h > HEADER_H) {
                    ctx.font = "600 11px system-ui, sans-serif";
                    ctx.fillStyle = "rgba(255,255,255,0.95)";
                    const label = `${d.name}  ${fmt(nodeSize(d, sizeMode))}`;
                    ctx.fillText(clip(label, w - 8), n.x0 + 4, n.y0 + HEADER_H / 2 + 1);
                }
            } else if (w > 46 && h > 20) {
                ctx.font = "600 11px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255,255,255,0.92)";
                ctx.fillText(clip(d.name, w - 8), n.x0 + 4, n.y0 + 10);
                if (h > 34) {
                    ctx.font = "10px system-ui, sans-serif";
                    ctx.fillStyle = "rgba(255,255,255,0.7)";
                    ctx.fillText(clip(fmt(nodeSize(d, sizeMode)), w - 8), n.x0 + 4, n.y0 + 24);
                }
            }
        }
    }, [layout, size, topIndex, fmt, sizeMode]);

    useEffect(() => {
        draw();
    }, [draw]);

    useEffect(() => {
        const o = overlayRef.current;
        if (!o) return;
        const dpr = window.devicePixelRatio || 1;
        o.width = size.w * dpr;
        o.height = size.h * dpr;
        o.style.width = `${size.w}px`;
        o.style.height = `${size.h}px`;
        const ctx = o.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size.w, size.h);
        if (hover) {
            ctx.strokeStyle = "rgba(255,255,255,0.95)";
            ctx.lineWidth = 2;
            ctx.strokeRect(hover.x0 + 1, hover.y0 + 1, hover.x1 - hover.x0 - 2, hover.y1 - hover.y0 - 2);
        }
        if (focusCell && hasFocus) {
            const css = getComputedStyle(document.documentElement);
            const w = focusCell.x1 - focusCell.x0;
            const h = focusCell.y1 - focusCell.y0;
            // Background-coloured halo under the 2px accent ring keeps it visible on any data fill.
            ctx.lineWidth = 4;
            ctx.strokeStyle = css.getPropertyValue("--background").trim() || "#fff";
            ctx.strokeRect(focusCell.x0 + 2, focusCell.y0 + 2, w - 4, h - 4);
            ctx.lineWidth = 2;
            ctx.strokeStyle = css.getPropertyValue("--brand").trim() || "#000";
            ctx.strokeRect(focusCell.x0 + 2, focusCell.y0 + 2, w - 4, h - 4);
        }
    }, [hover, size, focusCell, hasFocus]);

    const hit = (e: React.MouseEvent): RNode | null => {
        const r = canvasRef.current?.getBoundingClientRect();
        if (!r) return null;
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const nodes = nodesRef.current;
        for (let i = nodes.length - 1; i > 0; i--) {
            const n = nodes[i];
            if (x >= n.x0 && x < n.x1 && y >= n.y0 && y < n.y1) return n;
        }
        return null;
    };

    const onMove = (e: React.MouseEvent) => {
        const n = hit(e);
        setHover((prev) => (prev === n ? prev : n));
        mouseRef.current.x = e.clientX;
        mouseRef.current.y = e.clientY;
        const t = n ? targetAtDepth1(n) : null;
        const nav =
            !!t &&
            (isSyntheticNode(t.data) || (t.data.is_dir && !isSyntheticNode(t.data)));
        setPointerNav(nav);
    };

    const activate = (n: RNode) => {
        const t = targetAtDepth1(n);
        if (!t) return;
        if (isSyntheticNode(t.data)) setViewMode("list");
        else if (t.data.is_dir) navigateToAbsolutePath(t.data.path);
    };

    const onClick = (e: React.MouseEvent) => {
        const n = hit(e);
        if (n) activate(n);
    };

    const goUp = () => setCurrentPath(currentPath.slice(0, -1));

    const moveFocus = (dir: "left" | "right" | "up" | "down") => {
        if (topCells.length === 0) return;
        if (!focusCell) {
            setFocusPath(topCells[0].data.path);
            return;
        }
        const cx = (focusCell.x0 + focusCell.x1) / 2;
        const cy = (focusCell.y0 + focusCell.y1) / 2;
        let best: RNode | null = null;
        let bestScore = Infinity;
        for (const c of topCells) {
            if (c === focusCell) continue;
            const dx = (c.x0 + c.x1) / 2 - cx;
            const dy = (c.y0 + c.y1) / 2 - cy;
            const along = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
            if (along <= 0) continue;
            const across = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
            const score = along + across * 2;
            if (score < bestScore) {
                bestScore = score;
                best = c;
            }
        }
        if (best) setFocusPath(best.data.path);
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        const dirs: Record<string, "left" | "right" | "up" | "down"> = {
            ArrowLeft: "left",
            ArrowRight: "right",
            ArrowUp: "up",
            ArrowDown: "down",
        };
        if (dirs[e.key]) {
            e.preventDefault();
            moveFocus(dirs[e.key]);
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (focusCell) activate(focusCell);
        } else if (e.key === "Backspace") {
            e.preventDefault();
            goUp();
        }
    };

    const rootTotal = layout[0]?.value ?? 0;

    if (loadError) {
        return (
            <ErrorState
                title="the treemap"
                detail={loadError}
                onRetry={() => {
                    setData(null);
                    setRetryTick((t) => t + 1);
                }}
            />
        );
    }

    if (!data) return <TreemapSkeleton />;

    return (
        <Reveal className="flex-1 flex flex-col w-full overflow-hidden min-h-0">
            <div className="flex-1 relative min-h-0" ref={containerRef}>
                <canvas
                    ref={canvasRef}
                    tabIndex={0}
                    role="application"
                    aria-label={`Treemap of ${node.name}`}
                    onKeyDown={onKeyDown}
                    onFocus={() => {
                        setHasFocus(true);
                        if (!focusPath && topCells[0]) setFocusPath(topCells[0].data.path);
                    }}
                    onBlur={() => setHasFocus(false)}
                    onMouseMove={onMove}
                    onMouseLeave={() => {
                        setHover(null);
                        setPointerNav(false);
                    }}
                    onClick={onClick}
                    onContextMenu={(e) => {
                        e.preventDefault();
                        goUp();
                    }}
                    onAuxClick={(e) => {
                        if (e.button === 3) {
                            e.preventDefault();
                            goUp();
                        }
                    }}
                    className={`absolute top-0 left-0 outline-none ${pointerNav ? "cursor-pointer" : "cursor-default"}`}
                />
                <canvas ref={overlayRef} className="absolute top-0 left-0 pointer-events-none" aria-hidden />
                <div role="status" aria-live="polite" className="sr-only">
                    {hasFocus && focusCell ? describe(focusCell) : ""}
                </div>
                {hover && (
                    <TreemapTooltip hover={hover} rootTotal={rootTotal} sizeMode={sizeMode} fmt={fmt} mouseRef={mouseRef} />
                )}
            </div>
        </Reveal>
    );
}