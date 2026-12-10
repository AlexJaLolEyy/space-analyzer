export type PerfSnapshot = {
    renders: Record<string, { commits: number; avg: number; max: number; last: number }>;
    ipc: Record<string, { count: number; avg: number; p95: number; max: number; last: number }>;
    navigation: { page: string; ms: number; at: number }[];
    live: {
        fps: number;
        longTaskCount10s: number;
        longTaskWorst10s: number;
        heapBytes: number | null;
        domNodes: number;
    };
};

type RenderStat = { commits: number; sum: number; max: number; last: number };
type IpcStat = { count: number; sum: number; max: number; last: number; recent: number[] };

const IPC_LOG_MAX = 500;
const NAV_MAX = 20;

const ipcLog: { cmd: string; ms: number }[] = [];
const ipcByCmd = new Map<string, IpcStat>();
const renderById = new Map<string, RenderStat>();
const navHistory: { page: string; ms: number; at: number }[] = [];
let navPending: { page: string; t0: number } | null = null;

const listeners = new Set<() => void>();

function notify() {
    for (const fn of listeners) fn();
}

function p95(samples: number[]): number {
    if (samples.length === 0) return 0;
    const sorted = [...samples].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return sorted[idx]!;
}

export function perfEnabled(): boolean {
    return import.meta.env.DEV || localStorage.getItem("perf") === "1";
}

export function recordIpc(cmd: string, ms: number) {
    ipcLog.push({ cmd, ms });
    if (ipcLog.length > IPC_LOG_MAX) ipcLog.shift();
    let stat = ipcByCmd.get(cmd);
    if (!stat) {
        stat = { count: 0, sum: 0, max: 0, last: 0, recent: [] };
        ipcByCmd.set(cmd, stat);
    }
    stat.count += 1;
    stat.sum += ms;
    stat.max = Math.max(stat.max, ms);
    stat.last = ms;
    stat.recent.push(ms);
    if (stat.recent.length > 200) stat.recent.shift();
    notify();
}

export function recordRender(
    id: string,
    phase: "mount" | "update" | "nested-update",
    actualDuration: number,
    _baseDuration: number,
    _startTime: number,
    _commitTime: number
) {
    if (phase === "nested-update") return;
    let stat = renderById.get(id);
    if (!stat) {
        stat = { commits: 0, sum: 0, max: 0, last: 0 };
        renderById.set(id, stat);
    }
    stat.commits += 1;
    stat.sum += actualDuration;
    stat.max = Math.max(stat.max, actualDuration);
    stat.last = actualDuration;
    notify();
}

export function markNav(page: string) {
    navPending = { page, t0: performance.now() };
}

export function endNav(page: string) {
    if (!navPending || navPending.page !== page) return;
    const ms = performance.now() - navPending.t0;
    navHistory.unshift({ page, ms, at: Date.now() });
    if (navHistory.length > NAV_MAX) navHistory.pop();
    navPending = null;
    notify();
}

export function subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

let liveFps = 0;
let longTaskCount10s = 0;
let longTaskWorst10s = 0;
const longTasks: { ms: number; at: number }[] = [];

if (typeof window !== "undefined") {
    let frames = 0;
    let lastFpsAt = performance.now();
    const tickFps = (now: number) => {
        frames += 1;
        if (now - lastFpsAt >= 1000) {
            liveFps = frames;
            frames = 0;
            lastFpsAt = now;
            const cutoff = now - 10_000;
            while (longTasks.length && longTasks[0]!.at < cutoff) longTasks.shift();
            longTaskCount10s = longTasks.length;
            longTaskWorst10s = longTasks.reduce((m, t) => Math.max(m, t.ms), 0);
            notify();
        }
        requestAnimationFrame(tickFps);
    };
    requestAnimationFrame(tickFps);

    try {
        const obs = new PerformanceObserver((list) => {
            const now = performance.now();
            for (const e of list.getEntries()) {
                longTasks.push({ ms: e.duration, at: now });
            }
        });
        obs.observe({ type: "longtask", buffered: true });
    } catch {
        /* longtask unsupported */
    }
}

export function getPerfSnapshot(): PerfSnapshot {
    const renders: PerfSnapshot["renders"] = {};
    for (const [id, s] of renderById) {
        renders[id] = {
            commits: s.commits,
            avg: s.commits ? s.sum / s.commits : 0,
            max: s.max,
            last: s.last,
        };
    }
    const ipc: PerfSnapshot["ipc"] = {};
    for (const [cmd, s] of ipcByCmd) {
        ipc[cmd] = {
            count: s.count,
            avg: s.count ? s.sum / s.count : 0,
            p95: p95(s.recent),
            max: s.max,
            last: s.last,
        };
    }
    const mem = performance as Performance & { memory?: { usedJSHeapSize: number } };
    return {
        renders,
        ipc,
        navigation: [...navHistory],
        live: {
            fps: liveFps,
            longTaskCount10s,
            longTaskWorst10s,
            heapBytes: mem.memory?.usedJSHeapSize ?? null,
            domNodes: document.getElementsByTagName("*").length,
        },
    };
}

export function resetPerf() {
    ipcLog.length = 0;
    ipcByCmd.clear();
    renderById.clear();
    navHistory.length = 0;
    navPending = null;
    longTasks.length = 0;
    longTaskCount10s = 0;
    longTaskWorst10s = 0;
    notify();
}

export const PERF_BUDGET = {
    navMs: 120,
    renderMs: 16,
    ipcAvgMs: 50,
    fpsMin: 55,
} as const;

export function ipcOverBudget(cmd: string, avg: number): boolean {
    if (cmd === "find_duplicates" || cmd === "start_scan") return false;
    return avg > PERF_BUDGET.ipcAvgMs;
}