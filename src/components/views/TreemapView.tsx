import { invoke } from "../../lib/ipc";
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from "d3-hierarchy";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
    getCategoryColor,
    getFontSans,
    getGapColor,
    getHeaderColor,
    pickInk,
    getShadeColor,
    getToken,
} from "../../lib/colors";
import { DURATION, EASE_OUT } from "../../lib/motion";
import { useSettingsStore } from "../../stores/settingsStore";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { filterActive, isSyntheticNode } from "../../lib/typeFilter";
import { useScanStore } from "../../stores/scanStore";
import type { FileCategory, ScanNode } from "../../types/scan";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "../ui/ErrorState";
import { Reveal } from "../ui/Reveal";
import { errorMessage } from "../../lib/errors";

interface TreemapViewProps {
    node: ScanNode;
}

type RNode = HierarchyRectangularNode<ScanNode>;

const HEADER_H = 18;
/** Cells smaller than this in either direction are not drawn. */
const MIN_CELL = 4;
/** A label needs at least this much room. */
const LABEL_MIN_W = 48;
const LABEL_MIN_H = 24;
/** Depth shading never goes past this. */
const MAX_SHADE = 0.3;
const CELL_RADIUS = 2;
const ZOOM_MS = DURATION.base * 0.9 * 1000; // 180 ms
const FADE_MS = 150;
const CSS_EASE_OUT = `cubic-bezier(${EASE_OUT.join(", ")})`;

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

    const parentValue = hover.parent?.value ?? 0;
    const own = hover.value ?? nodeSize(d, sizeMode);
    const pct = parentValue > 0 ? (own / parentValue) * 100 : rootTotal > 0 ? (own / rootTotal) * 100 : 0;

    return (
        <div
            ref={elRef}
            className="fixed top-0 left-0 pointer-events-none surface-overlay p-3 rounded-lg z-50 text-body max-w-64"
            style={{ transform: "translate(0, 0)" }}
        >
            <p className="font-semibold truncate">{d.name}</p>
            <p className="font-mono text-meta text-text-muted break-all line-clamp-2">{d.path}</p>
            <p className="text-text-muted mt-1">
                {fmt(nodeSize(d, sizeMode))}
                <span className="ml-1.5 text-meta">({pct.toFixed(1)}% of {hover.parent ? "parent" : "total"})</span>
            </p>
            {d.file_count > 0 && (
                <p className="text-meta text-text-muted">{d.file_count.toLocaleString()} items</p>
            )}
            {synthetic ? (
                <p className="text-meta text-brand-text mt-1">Click to show in list</p>
            ) : d.is_dir ? (
                <p className="text-meta text-brand-text mt-1">Click to open</p>
            ) : (
                <p className="text-meta text-brand-text mt-1">Click to select</p>
            )}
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
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const currentPath = useScanStore((s) => s.currentPath);
    const selectRowClick = useScanStore((s) => s.selectRowClick);
    const setHoveredPath = useScanStore((s) => s.setHoveredPath);
    const hoveredPath = useScanStore((s) => s.hoveredPath);
    const selectedPaths = useScanStore((s) => s.selectedPaths);
    const reduceMotion = useSettingsStore((s) => s.reduceMotion);
    const drillRef = useRef<{ path: string; rect: { x: number; y: number; w: number; h: number } } | null>(null);
    // Bumped when theme classes change so cached canvas colours are read again.
    const [themeTick, setThemeTick] = useState(0);

    const [data, setData] = useState<ScanNode | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [retryTick, setRetryTick] = useState(0);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [hover, setHover] = useState<RNode | null>(null);
    const [pointerNav, setPointerNav] = useState(false);
    const [focusPath, setFocusPath] = useState<string | null>(null);
    const [hasFocus, setHasFocus] = useState(false);
    const mouseRef = useRef({ x: 0, y: 0 });

    useEffect(() => {
        const mo = new MutationObserver(() => setThemeTick((t) => t + 1));
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        return () => mo.disconnect();
    }, []);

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

    /** Folder colour: the category holding most bytes in its returned subtree, else Other. */
    const domCat = useMemo(() => {
        const m = new Map<ScanNode, FileCategory>();
        const walk = (d: ScanNode): Map<FileCategory, number> => {
            const w = new Map<FileCategory, number>();
            if (!d.children.length) {
                if (!d.is_dir) w.set(d.category, nodeSize(d, sizeMode));
            } else {
                for (const c of d.children) {
                    if (isSyntheticNode(c)) continue;
                    for (const [k, v] of walk(c)) w.set(k, (w.get(k) ?? 0) + v);
                }
            }
            let best: FileCategory = "Other";
            let bv = 0;
            for (const [k, v] of w) if (v > bv) ((best = k), (bv = v));
            m.set(d, best);
            return w;
        };
        if (data) walk(data);
        return m;
    }, [data, sizeMode]);

    const byPath = useMemo(() => {
        const m = new Map<string, RNode>();
        for (const n of layout) m.set(n.data.path, n);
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
        const gap = getGapColor();
        ctx.fillStyle = gap;
        ctx.fillRect(0, 0, size.w, size.h);
        ctx.textBaseline = "middle";
        const shadeColor = getShadeColor();
        const headerColor = getHeaderColor();
        const sans = getFontSans();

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
            if (w < MIN_CELL || h < MIN_CELL) continue;
            const d = n.data;
            const hasKids = !!n.children;
            const base = getCategoryColor(isSyntheticNode(d) ? "Other" : (domCat.get(d) ?? d.category));
            // Depth shading, lightened step by step until the label reaches 4.5:1.
            const wanted = Math.min(MAX_SHADE, (n.depth - 1) * 0.1 + (hasKids ? 0.05 : 0));
            const headerLayer = hasKids ? [{ color: headerColor, alpha: 1 }] : [];
            let shade = wanted;
            let layers: { color: string; alpha: number }[] = [];
            for (const f of [1, 0.66, 0.33, 0]) {
                shade = wanted * f;
                layers = [{ color: base, alpha: 1 }];
                if (shade > 0) layers.push({ color: shadeColor, alpha: shade });
                if (pickInk([...layers, ...headerLayer]).ratio >= 4.5) break;
            }
            ctx.beginPath();
            ctx.roundRect(n.x0, n.y0, w, h, CELL_RADIUS);
            ctx.fillStyle = base;
            ctx.fill();
            if (shade > 0) {
                ctx.globalAlpha = shade;
                ctx.fillStyle = shadeColor;
                ctx.fill();
                ctx.globalAlpha = 1;
            }
            let headerH = 0;
            if (hasKids) {
                headerH = Math.min(HEADER_H, h);
                ctx.save();
                ctx.clip();
                ctx.fillStyle = headerColor;
                ctx.fillRect(n.x0, n.y0, w, headerH);
                ctx.restore();
                layers = [...layers, ...headerLayer];
            }

            if (w < LABEL_MIN_W || h < LABEL_MIN_H) continue;
            ctx.fillStyle = pickInk(layers).ink;
            if (hasKids) {
                if (headerH >= HEADER_H) {
                    ctx.font = `600 12px ${sans}`;
                    const label = `${d.name}  ${fmt(nodeSize(d, sizeMode))}`;
                    ctx.fillText(clip(label, w - 8), n.x0 + 4, n.y0 + headerH / 2 + 0.5);
                }
            } else {
                ctx.font = `600 12px ${sans}`;
                ctx.fillText(clip(d.name, w - 8), n.x0 + 4, n.y0 + 11);
                if (h > 38) {
                    ctx.font = `12px ${sans}`;
                    ctx.fillText(clip(fmt(nodeSize(d, sizeMode)), w - 8), n.x0 + 4, n.y0 + 27);
                }
            }
        }
    }, [layout, size, domCat, fmt, sizeMode, themeTick]);

    // Layout effect so a drill-down animation starts on the frame the new cells are drawn.
    useLayoutEffect(() => {
        draw();
    }, [draw]);

    useLayoutEffect(() => {
        const drill = drillRef.current;
        const canvas = canvasRef.current;
        if (!drill || !canvas || !data || data.path !== drill.path || size.w < 10) return;
        drillRef.current = null;
        const motionOff = reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const anim = motionOff
            ? canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: CSS_EASE_OUT })
            : canvas.animate(
                  [
                      {
                          transformOrigin: "0 0",
                          transform: `translate(${drill.rect.x}px, ${drill.rect.y}px) scale(${drill.rect.w / size.w}, ${drill.rect.h / size.h})`,
                      },
                      { transformOrigin: "0 0", transform: "translate(0px, 0px) scale(1, 1)" },
                  ],
                  { duration: ZOOM_MS, easing: CSS_EASE_OUT }
              );
        return () => anim.cancel();
    }, [data, size.w, size.h, reduceMotion]);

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
        const bg = getToken("--background");
        const ring = (c: RNode, color: string, width: number) => {
            const x = c.x0 + width / 2;
            const y = c.y0 + width / 2;
            const w = c.x1 - c.x0 - width;
            const h = c.y1 - c.y0 - width;
            if (w <= 0 || h <= 0) return;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, CELL_RADIUS);
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.stroke();
        };
        const brand = getToken("--brand");
        for (const p of selectedPaths) {
            const c = byPath.get(p);
            if (!c) continue;
            ring(c, bg, 4);
            ring(c, brand, 2);
        }
        // hoveredPath is written by this view and by the table, so either pane can drive it.
        const hovered = hoveredPath ? byPath.get(hoveredPath) : null;
        if (hovered) {
            ring(hovered, bg, 4);
            ring(hovered, getToken("--foreground"), 2);
        }
        if (focusCell && hasFocus) {
            const w = focusCell.x1 - focusCell.x0;
            const h = focusCell.y1 - focusCell.y0;
            // Background-coloured halo under the 2px accent ring keeps it visible on any data fill.
            ctx.lineWidth = 4;
            ctx.strokeStyle = bg;
            ctx.strokeRect(focusCell.x0 + 2, focusCell.y0 + 2, w - 4, h - 4);
            ctx.lineWidth = 2;
            ctx.strokeStyle = brand;
            ctx.strokeRect(focusCell.x0 + 2, focusCell.y0 + 2, w - 4, h - 4);
        }
    }, [size, focusCell, hasFocus, selectedPaths, hoveredPath, byPath, themeTick]);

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
        setHoveredPath(n ? n.data.path : null);
        mouseRef.current.x = e.clientX;
        mouseRef.current.y = e.clientY;
        setPointerNav(!!n);
    };

    const activate = (n: RNode, mods?: { ctrlOrMeta: boolean; shift: boolean }) => {
        const d = n.data;
        // synthetic "more items" cells have no folder to open; the table beside the map lists them
        if (isSyntheticNode(d)) return;
        if (d.is_dir) {
            drillRef.current = {
                path: d.path,
                rect: { x: n.x0, y: n.y0, w: n.x1 - n.x0, h: n.y1 - n.y0 },
            };
            navigateToAbsolutePath(d.path);
        } else {
            selectRowClick(d.path, [d.path], { ctrlOrMeta: !!mods?.ctrlOrMeta, shift: !!mods?.shift, isDir: false });
        }
    };

    const onClick = (e: React.MouseEvent) => {
        const n = hit(e);
        if (n) activate(n, { ctrlOrMeta: e.ctrlKey || e.metaKey, shift: e.shiftKey });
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
            if (focusCell) activate(focusCell, { ctrlOrMeta: e.ctrlKey || e.metaKey, shift: e.shiftKey });
        } else if (e.key === " ") {
            e.preventDefault();
            if (focusCell && !focusCell.data.is_dir) activate(focusCell, { ctrlOrMeta: true, shift: false });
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
                        setHoveredPath(null);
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