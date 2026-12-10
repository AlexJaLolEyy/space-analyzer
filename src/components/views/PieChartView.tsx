import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { getItemColor, getRestColor } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { useScanStore } from "../../stores/scanStore";
import { useSettingsStore } from "../../stores/settingsStore";
import type { ScanNode } from "../../types/scan";

const SMALL_ITEMS = "Small items";

interface PieChartViewProps {
    node: ScanNode;
}

function PieTooltip({ active, payload, total, fmt }: any) {
    if (!active || !payload || payload.length === 0) return null;
    const d = payload[0].payload;
    const pct = d.value > 0 && d.value / total < 0.01 ? "<1" : ((d.value / total) * 100).toFixed(1);
    return (
        <div className="frost shadow-pop p-3 rounded-lg border-border/50 text-sm max-w-50">
            <p className="font-semibold truncate" title={d.name}>{d.name}</p>
            <p className="text-muted-foreground">{fmt(d.value)}</p>
            <p className="text-primary font-medium">{pct}%</p>
            {d.is_dir && (
                <p className="text-xs text-muted-foreground mt-1 italic">Click to open</p>
            )}
        </div>
    );
}

export function PieChartView({ node }: PieChartViewProps) {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const total = nodeSize(node, mode);
    const currentPath = useScanStore((s) => s.currentPath);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);
    const setViewMode = useScanStore((s) => s.setViewMode);
    const [activeIndex, setActiveIndex] = useState<number | undefined>(undefined);
    const activeIndexRef = useRef<number | undefined>(undefined);
    const setHoverIndex = useCallback((index: number | undefined) => {
        if (activeIndexRef.current === index) return;
        activeIndexRef.current = index;
        setActiveIndex(index);
    }, []);
    // play the enter animation once; later data refreshes must not replay it
    const [animate, setAnimate] = useState(true);
    useEffect(() => {
        const id = window.setTimeout(() => setAnimate(false), 900);
        return () => window.clearTimeout(id);
    }, []);

    const data = useMemo(() => {
        const sorted = node.children
            .map((c) => ({ ...c, value: nodeSize(c, mode) }))
            .filter((c) => c.value > 0)
            .sort((a, b) => b.value - a.value);
        const minShare = total * 0.005;
        const top = sorted.filter((c, i) => i < 12 && c.value >= minShare);
        const small = sorted.filter((c) => !top.includes(c));
        if (small.length > 0) {
            const smallSize = small.reduce((acc, c) => acc + c.value, 0);
            top.push({
                name: `${SMALL_ITEMS} (${small.length})`,
                size: smallSize,
                alloc: smallSize,
                value: smallSize,
                category: "Other",
                is_dir: false,
                children: [],
                path: "",
                file_count: small.length,
                last_modified: null,
                protected: false,
            });
        }
        return top;
    }, [node.children, mode, total]);
    const isSmall = (e: { name: string }) => e.name.startsWith(SMALL_ITEMS);
    const pctLabel = (v: number) => {
        const p = total > 0 ? (v / total) * 100 : 0;
        return p > 0 && p < 1 ? "<1%" : `${p.toFixed(1)}%`;
    };    const chartColors = useSettingsStore((s) => s.chartColors);
    const getColor = (entry: ScanNode, index: number) =>
        isSmall(entry) ? getRestColor() : getItemColor(entry, index, chartColors);

    const handleClick = (entry: any) => {
        if (!entry) return;
        if (isSmall(entry)) {
            setViewMode("list");
        } else if (entry.is_dir) {
            setCurrentPath([...currentPath, entry.name]);
        }
    };

    return (
        <div className="flex-1 w-full h-full flex gap-0 overflow-hidden">
            {/* Chart */}
            <div className="flex-1 h-full p-4">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius="42%"
                            outerRadius="68%"
                            paddingAngle={2}
                            minAngle={3}
                            onClick={(_: any, index: number) => handleClick(data[index])}
                            onMouseEnter={(_, index) => setHoverIndex(index)}
                            onMouseLeave={() => setHoverIndex(undefined)}
                            isAnimationActive={animate}
                            className="cursor-pointer focus:outline-none"
                        >
                            {data.map((entry, index) => (
                                <Cell
                                    key={`cell-${index}`}
                                    fill={getColor(entry, index)}
                                    stroke="transparent"
                                    className="transition-[filter] duration-150 outline-none"
                                    style={{
                                        filter: activeIndex === index ? "brightness(1.08)" : "none",
                                    }}
                                />
                            ))}
                        </Pie>
                        <Tooltip content={<PieTooltip total={total} fmt={fmt} />} />
                    </PieChart>
                </ResponsiveContainer>
            </div>

            {/* Side Legend */}
            <div className="w-56 shrink-0 flex flex-col gap-1 py-6 pr-4 overflow-y-auto no-scrollbar">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Breakdown</p>
                {data.map((entry, index) => {
                    const pct = pctLabel(entry.value).replace("%", "");
                    const color = isSmall(entry) ? getRestColor() : getColor(entry, index);
                    return (
                        <button
                            key={`legend-${index}`}
                            onClick={() => handleClick(entry)}
                            onMouseEnter={() => setHoverIndex(index)}
                            onMouseLeave={() => setHoverIndex(undefined)}
                            className={`flex items-center gap-2 text-left px-2 py-1.5 rounded-md transition-colors ${entry.is_dir || isSmall(entry) ? "hover:bg-muted cursor-pointer" : "cursor-default"} ${activeIndex === index ? "bg-muted shadow-sm" : ""}`}
                        >
                            <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                            />
                            <span className="text-xs truncate flex-1 text-foreground" title={entry.name}>
                                {entry.name}
                            </span>
                            <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                                {pct}%
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
