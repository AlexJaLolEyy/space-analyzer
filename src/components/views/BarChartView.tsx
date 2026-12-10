import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getItemColor } from "../../lib/colors";
import { useFormatBytes } from "../../lib/format";
import { nodeSize, useSizeMode } from "../../lib/nodeSize";
import { useScanStore } from "../../stores/scanStore";
import { useSettingsStore } from "../../stores/settingsStore";
import type { ScanNode } from "../../types/scan";

interface BarChartViewProps {
    node: ScanNode;
}

function BarTooltip({ active, payload, fmt }: any) {
    if (!active || !payload || payload.length === 0) return null;
    const d = payload[0].payload;
    return (
        <div className="frost shadow-pop p-3 rounded-lg border-border/50 text-sm max-w-50">
            <p className="font-semibold truncate" title={d.name}>{d.name}</p>
            <p className="text-muted-foreground">{fmt(d.value)}</p>
            {d.file_count > 0 && (
                <p className="text-xs text-muted-foreground mt-1">{d.file_count.toLocaleString()} items</p>
            )}
        </div>
    );
}

export function BarChartView({ node }: BarChartViewProps) {
    const fmt = useFormatBytes();
    const mode = useSizeMode();
    const currentPath = useScanStore((s) => s.currentPath);
    const setCurrentPath = useScanStore((s) => s.setCurrentPath);

    const data = useMemo(() => {
        const sorted = node.children.map((c) => ({ ...c, value: nodeSize(c, mode) })).filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
        return sorted.slice(0, 20);
    }, [node.children, mode]);

    const chartColors = useSettingsStore((s) => s.chartColors);
    const getColor = (entry: ScanNode, index: number) => getItemColor(entry, index, chartColors);

    const handleClick = (target: ScanNode) => {
        if (target?.is_dir) setCurrentPath([...currentPath, target.name]);
    };
    const formatYAxis = (tickItem: string) =>
        tickItem.length > 16 ? `${tickItem.substring(0, 16)}…` : tickItem;

    return (
        <div className="flex-1 w-full h-full p-6 pt-8 pr-12">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                    layout="vertical"
                    data={data}
                    margin={{ top: 0, right: 60, bottom: 0, left: 20 }}
                >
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
                    <Tooltip content={<BarTooltip fmt={fmt} />} cursor={{ fill: "var(--color-muted)", opacity: 0.3 }} />
                    <Bar dataKey="value" minPointSize={4} radius={[0, 6, 6, 0]} onClick={(d: any) => handleClick(d?.payload ?? d)}>
                        {data.map((entry, index) => (
                            <Cell
                                key={`cell-${index}`}
                                fill={getColor(entry, index)}
                                style={{ cursor: entry.is_dir ? "pointer" : "default" }}
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
