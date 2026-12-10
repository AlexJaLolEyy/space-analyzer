import { useEffect, useState } from "react";
import {
    getPerfSnapshot,
    ipcOverBudget,
    PERF_BUDGET,
    perfEnabled,
    resetPerf,
    subscribe,
    type PerfSnapshot,
} from "../../lib/perf";
import { cn } from "../../lib/utils";

type Tab = "renders" | "ipc" | "navigation" | "live";

function msCls(ms: number, budget: number) {
    return ms > budget ? "text-danger" : "text-text";
}

export function PerfOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
    const [tab, setTab] = useState<Tab>("renders");
    const [snap, setSnap] = useState<PerfSnapshot>(() => getPerfSnapshot());

    useEffect(() => {
        if (!open || !perfEnabled()) return;
        const tick = () => setSnap(getPerfSnapshot());
        tick();
        const unsub = subscribe(tick);
        const id = window.setInterval(tick, 500);
        return () => {
            unsub();
            window.clearInterval(id);
        };
    }, [open]);

    if (!open || !perfEnabled()) return null;

    const copyJson = async () => {
        try {
            await navigator.clipboard.writeText(JSON.stringify(getPerfSnapshot(), null, 2));
        } catch {
            /* ignore */
        }
    };

    const renderRows = Object.entries(snap.renders).sort((a, b) => b[1].avg - a[1].avg);
    const ipcRows = Object.entries(snap.ipc).sort((a, b) => b[1].avg - a[1].avg);

    return (
        <div className="fixed bottom-3 right-3 z-[200] w-[min(420px,calc(100vw-24px))] surface-card shadow-pop text-xs flex flex-col max-h-[min(70vh,520px)]">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border shrink-0">
                <span className="font-semibold text-text text-sm">Performance</span>
                <div className="flex items-center gap-1">
                    <button type="button" className="px-2 py-1 rounded-md hover:bg-surface-2" onClick={() => resetPerf()}>
                        Reset
                    </button>
                    <button type="button" className="px-2 py-1 rounded-md hover:bg-surface-2" onClick={() => void copyJson()}>
                        Copy JSON
                    </button>
                    <button type="button" className="px-2 py-1 rounded-md hover:bg-surface-2" onClick={onClose} aria-label="Close">
                        ×
                    </button>
                </div>
            </div>
            <div className="flex gap-1 px-2 pt-2 shrink-0">
                {(
                    [
                        ["renders", "Renders"],
                        ["ipc", "IPC"],
                        ["navigation", "Navigation"],
                        ["live", "Live"],
                    ] as const
                ).map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => setTab(id)}
                        className={cn(
                            "px-2 py-1 rounded-md",
                            tab === id ? "bg-accent-soft text-accent-text" : "hover:bg-surface-2 text-text-muted"
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <div className="flex-1 overflow-auto p-3 min-h-0 mono">
                {tab === "renders" && (
                    <table className="w-full">
                        <thead>
                            <tr className="text-text-subtle text-left">
                                <th className="pb-1 font-medium">id</th>
                                <th className="pb-1 font-medium text-right">#</th>
                                <th className="pb-1 font-medium text-right">avg</th>
                                <th className="pb-1 font-medium text-right">max</th>
                                <th className="pb-1 font-medium text-right">last</th>
                            </tr>
                        </thead>
                        <tbody>
                            {renderRows.map(([id, s]) => (
                                <tr key={id}>
                                    <td className="pr-2 truncate max-w-[8rem]" title={id}>
                                        {id}
                                    </td>
                                    <td className="text-right tabular-nums">{s.commits}</td>
                                    <td className={cn("text-right tabular-nums", msCls(s.avg, PERF_BUDGET.renderMs))}>
                                        {s.avg.toFixed(1)}
                                    </td>
                                    <td className={cn("text-right tabular-nums", msCls(s.max, PERF_BUDGET.renderMs))}>
                                        {s.max.toFixed(1)}
                                    </td>
                                    <td className={cn("text-right tabular-nums", msCls(s.last, PERF_BUDGET.renderMs))}>
                                        {s.last.toFixed(1)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {tab === "ipc" && (
                    <table className="w-full">
                        <thead>
                            <tr className="text-text-subtle text-left">
                                <th className="pb-1 font-medium">command</th>
                                <th className="pb-1 font-medium text-right">#</th>
                                <th className="pb-1 font-medium text-right">avg</th>
                                <th className="pb-1 font-medium text-right">p95</th>
                                <th className="pb-1 font-medium text-right">max</th>
                            </tr>
                        </thead>
                        <tbody>
                            {ipcRows.map(([cmd, s]) => (
                                <tr key={cmd}>
                                    <td className="pr-2 truncate max-w-[10rem]" title={cmd}>
                                        {cmd}
                                    </td>
                                    <td className="text-right tabular-nums">{s.count}</td>
                                    <td
                                        className={cn(
                                            "text-right tabular-nums",
                                            ipcOverBudget(cmd, s.avg) ? "text-danger" : "text-text"
                                        )}
                                    >
                                        {s.avg.toFixed(1)}
                                    </td>
                                    <td className="text-right tabular-nums">{s.p95.toFixed(1)}</td>
                                    <td className="text-right tabular-nums">{s.max.toFixed(1)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {tab === "navigation" && (
                    <table className="w-full">
                        <thead>
                            <tr className="text-text-subtle text-left">
                                <th className="pb-1 font-medium">page</th>
                                <th className="pb-1 font-medium text-right">ms</th>
                            </tr>
                        </thead>
                        <tbody>
                            {snap.navigation.map((n, i) => (
                                <tr key={`${n.page}-${n.at}-${i}`}>
                                    <td>{n.page}</td>
                                    <td className={cn("text-right tabular-nums", msCls(n.ms, PERF_BUDGET.navMs))}>
                                        {n.ms.toFixed(0)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {tab === "live" && (
                    <dl className="space-y-2">
                        <div className="flex justify-between">
                            <dt className="text-text-muted">FPS</dt>
                            <dd className={cn("tabular-nums", snap.live.fps < PERF_BUDGET.fpsMin ? "text-danger" : "text-text")}>
                                {snap.live.fps}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-text-muted">Long tasks (10s)</dt>
                            <dd className="tabular-nums">{snap.live.longTaskCount10s}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-text-muted">Worst long task (10s)</dt>
                            <dd className="tabular-nums">{snap.live.longTaskWorst10s.toFixed(0)} ms</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-text-muted">JS heap</dt>
                            <dd className="tabular-nums">
                                {snap.live.heapBytes !== null ? `${(snap.live.heapBytes / 1024 / 1024).toFixed(1)} MB` : "n/a"}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-text-muted">DOM nodes</dt>
                            <dd className="tabular-nums">{snap.live.domNodes}</dd>
                        </div>
                    </dl>
                )}
            </div>
        </div>
    );
}