import { useCallback, useMemo, useRef } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { getItemColor, getRestColor } from "../../lib/colors";
import { isSyntheticNode } from "../../lib/typeFilter";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { useScanStore } from "../../stores/scanStore";
import type { ScanNode } from "../../types/scan";
import { EmptyState } from "../ui/EmptyState";

type BarRow = ScanNode & { value: number };

interface BarChartViewProps {
    node: ScanNode;
}

export function BarChartView({ node }: BarChartViewProps) {
    const fmt = useFormatBytes();
    const fmtRef = useRef(fmt);
    fmtRef.current = fmt;
    const mode = useSizeMode();
    const currentPath = useScanStore((s) => s.currentPath);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const setViewMode = useScanStore((s) => s.setViewMode);

    const tooltipRef = useRef<HTMLDivElement>(null);
    const nameRef = useRef<HTMLParagraphElement>(null);
    const valueRef = useRef<HTMLParagraphElement>(null);
    const countRef = useRef<HTMLParagraphElement>(null);
    const hoverIdxRef = useRef(-1);

    const data = useMemo(() => {
        const sorted = node.children
            .map((c) => ({ ...c, value: nodeSize(c, mode) }))
            .filter((c) => c.value > 0)
            .sort((a, b) => b.value - a.value);
        const top = sorted.slice(0, 20) as BarRow[];
        const rest = sorted.slice(20);
        if (rest.length > 0) {
            const restSize = rest.reduce((a, c) => a + c.value, 0);
            top.push({
                name: `${rest.length} more items`,
                path: "__more__",
                size: restSize,
                alloc: restSize,
                value: restSize,
                is_dir: false,
                children: [],
                file_count: rest.length,
                category: "Other",
                last_modified: null,
            });
        }
        return top;
    }, [node.children, mode]);
    const dataRef = useRef(data);
    dataRef.current = data;

    // Bar series 1 (the largest item) is the only bar on the accent ramp; the rest use category or neutral colours.
    const getColor = (entry: ScanNode, index: number) =>
        index === 0 && entry.path !== "__more__" ? "var(--chart-1)" : getItemColor(entry, index);

    const handleClick = (target: ScanNode) => {
        if (!target) return;
        if (target.path === "__more__" || isSyntheticNode(target)) {
            setViewMode("list");
            return;
        }
        if (target.is_dir) setCurrentPath([...currentPath, target.name]);
    };

    const updateTooltip = useCallback((index: number, clientX: number, clientY: number) => {
        const entry = dataRef.current[index];
        const tip = tooltipRef.current;
        if (!entry || !tip) return;
        tip.style.visibility = "visible";
        tip.style.left = `${Math.min(clientX + 14, window.innerWidth - 280)}px`;
        tip.style.top = `${Math.min(clientY + 14, window.innerHeight - 120)}px`;
        if (nameRef.current) {
            nameRef.current.textContent = entry.name;
            nameRef.current.title = entry.name;
        }
        if (valueRef.current) valueRef.current.textContent = fmtRef.current(entry.value);
        if (countRef.current) {
            if (entry.file_count > 0) {
                countRef.current.textContent = `${entry.file_count.toLocaleString()} items`;
                countRef.current.style.display = "";
            } else {
                countRef.current.style.display = "none";
            }
        }
    }, []);

    const hideTooltip = useCallback(() => {
        hoverIdxRef.current = -1;
        if (tooltipRef.current) tooltipRef.current.style.visibility = "hidden";
    }, []);

    const handleBarEnter = useCallback(
        (_item: unknown, index: number, event: React.MouseEvent<SVGPathElement>) => {
            if (index === hoverIdxRef.current) return;
            hoverIdxRef.current = index;
            updateTooltip(index, event.clientX, event.clientY);
        },
        [updateTooltip]
    );

    const formatYAxis = (tickItem: string) =>
        tickItem.length > 16 ? `${tickItem.substring(0, 16)}…` : tickItem;

    const total = nodeSize(node, mode);
    if (node.children.length === 0 || total <= 0) {
        return <EmptyState title="This folder is empty" />;
    }

    return (
        <div className="flex-1 w-full h-full p-6 pt-8 pr-12 relative">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={data} margin={{ top: 0, right: 60, bottom: 0, left: 20 }}>
                    <XAxis type="number" hide />
                    <YAxis
                        dataKey="name"
                        type="category"
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={formatYAxis}
                        width={130}
                        tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
                    />
                    <Bar
                        dataKey="value"
                        minPointSize={4}
                        radius={[0, 6, 6, 0]}
                        isAnimationActive={false}
                        onMouseEnter={handleBarEnter}
                        onMouseLeave={hideTooltip}
                        onClick={(d: { payload?: BarRow }) => handleClick(d?.payload ?? (d as unknown as BarRow))}
                    >
                        {data.map((entry, index) => (
                            <Cell
                                key={`cell-${entry.path}-${index}`}
                                style={{
                                    fill: entry.path === "__more__" ? getRestColor() : getColor(entry, index),
                                    cursor: entry.is_dir ? "pointer" : "default",
                                }}
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>

            <div
                ref={tooltipRef}
                className="fixed pointer-events-none z-50 surface-overlay p-3 rounded-lg text-body max-w-64"
                style={{ visibility: "hidden", left: 0, top: 0 }}
            >
                <p ref={nameRef} className="font-semibold truncate text-text" />
                <p ref={valueRef} className="text-text-muted" />
                <p ref={countRef} className="text-meta text-text-muted mt-1" />
            </div>
        </div>
    );
}