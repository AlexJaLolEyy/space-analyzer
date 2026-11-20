import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFormatBytes } from "../../lib/format";
import { pageVariants } from "../../lib/motion";
import { cn } from "../../lib/utils";
import type { ScanProgress as ProgressType } from "../../types/scan";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Popover } from "../ui/Popover";
import { Stat } from "../ui/Stat";

interface ScanProgressProps {
    progress: ProgressType | null;
    path: string;
    /** Actually stops the scan. */
    onCancel: () => void;
}

const isBuilding = (p: ProgressType | null) => !!p && /Building index/i.test(p.current_path);

function formatClock(totalSeconds: number): string {
    const s = Math.max(0, Math.round(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = (s % 60).toString().padStart(2, "0");
    return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function ScanProgress({ progress, path, onCancel }: ScanProgressProps) {
    const fmt = useFormatBytes();
    const [confirmOpen, setConfirmOpen] = useState(false);
    const rootName = path.replace(/[/\\]$/, "").split(/[/\\]/).pop() || path;

    // Esc opens the stop confirmation (Esc again closes it)
    const confirmRef = useRef(confirmOpen);
    confirmRef.current = confirmOpen;
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setConfirmOpen(!confirmRef.current);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    const building = isBuilding(progress);
    const engine = progress?.engine;
    const readLabel = engine === "Turbo" ? "Read file table" : "Scan folders";
    const steps = [readLabel, "Size folders and build index"];
    const activeStep = building ? 1 : 0;

    const pct = progress && progress.percent > 0 ? Math.min(100, progress.percent) : 0;
    const known = pct > 0 && !building;
    const elapsedSec = (progress?.elapsed_ms ?? 0) / 1000;
    const filesPerSec = progress && elapsedSec > 0 ? Math.round(progress.files_scanned / elapsedSec) : 0;
    const eta = known && pct < 100 && elapsedSec > 2 ? (elapsedSec * (100 - pct)) / pct : null;

    return (
        <motion.div
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex items-center justify-center p-8"
        >
            <div className="w-full max-w-2xl frost rounded-xl shadow-pop p-8 flex flex-col gap-6">
                <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <h2 className="text-lg font-semibold text-text truncate">Scanning {rootName}</h2>
                        <p className="text-xs text-text-subtle mono truncate mt-0.5" title={path}>
                            {path}
                        </p>
                    </div>
                    {engine && <Badge tone={engine === "Turbo" ? "accent" : "neutral"}>{engine}</Badge>}
                </div>

                <div className="flex flex-col gap-3">
                    <div className="flex items-end justify-between">
                        <span className="text-5xl font-semibold text-text tabular-nums leading-none">
                            {known ? `${Math.floor(pct)}%` : building ? "100%" : "—"}
                        </span>
                        <span className="text-xs text-text-muted">{building ? "Finishing up…" : progress ? "Reading…" : "Starting…"}</span>
                    </div>
                    <div className="relative h-1.5 rounded-full bg-surface-3 overflow-hidden">
                        {known || building ? (
                            <div
                                className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-200 ease-[cubic-bezier(0.2,0,0,1)]"
                                style={{ width: `${building ? 100 : pct}%` }}
                            />
                        ) : (
                            <motion.div
                                className="absolute inset-y-0 w-1/3 rounded-full bg-accent"
                                animate={{ left: ["-33%", "100%"] }}
                                transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
                            />
                        )}
                    </div>
                </div>

                <ol className="flex items-center gap-2 text-xs">
                    {steps.map((label, i) => {
                        const done = i < activeStep;
                        const active = i === activeStep;
                        return (
                            <li key={label} className="flex items-center gap-2">
                                <span
                                    className={cn(
                                        "w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-medium",
                                        done && "bg-accent text-accent-foreground",
                                        active && "bg-accent-soft text-accent-text",
                                        !done && !active && "bg-surface-2 text-text-subtle"
                                    )}
                                >
                                    {done ? <Check size={10} /> : i + 1}
                                </span>
                                <span className={cn(active ? "text-text font-medium" : "text-text-muted")}>{label}</span>
                                {i < steps.length - 1 && <span className="w-6 h-px bg-border mx-1" />}
                            </li>
                        );
                    })}
                </ol>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-4 border-t border-border">
                    <Stat label="Files" value={(progress?.files_scanned ?? 0).toLocaleString()} />
                    <Stat label="Size found" value={fmt(progress?.bytes_scanned ?? 0)} />
                    <Stat label="Elapsed" value={formatClock(elapsedSec)} />
                    <Stat label="Files per second" value={filesPerSec.toLocaleString()} />
                    <Stat label="Time left" value={eta !== null ? formatClock(eta) : "—"} />
                </div>

                <div className="flex items-center justify-end gap-3">
                    <span className="text-xs text-text-subtle">Press Esc to stop</span>
                    <Popover
                        open={confirmOpen}
                        onClose={() => setConfirmOpen(false)}
                        align="end"
                        side="top"
                        trigger={
                            <Button variant="ghost" onClick={() => setConfirmOpen((v) => !v)}>
                                Stop
                            </Button>
                        }
                    >
                        <div className="w-60 p-2 flex flex-col gap-2">
                            <p className="text-sm text-text">Stop this scan? Progress will be lost.</p>
                            <div className="flex justify-end gap-2">
                                <Button size="sm" variant="ghost" onClick={() => setConfirmOpen(false)}>
                                    Keep scanning
                                </Button>
                                <Button
                                    size="sm"
                                    variant="primary"
                                    onClick={() => {
                                        setConfirmOpen(false);
                                        onCancel();
                                    }}
                                >
                                    Stop scan
                                </Button>
                            </div>
                        </div>
                    </Popover>
                </div>
            </div>
        </motion.div>
    );
}
