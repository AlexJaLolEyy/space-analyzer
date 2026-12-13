import { motion } from "motion/react";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFormatBytes } from "../../lib/format";
import { pageVariants } from "../../lib/motion";
import { cn } from "../../lib/utils";
import type { ScanPartial, ScanProgress as ProgressType } from "../../types/scan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { Stat } from "../ui/Stat";

interface ScanProgressProps {
    progress: ProgressType | null;
    /** Largest top-level folders so far (Standard scans only). */
    partial: ScanPartial | null;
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

export function ScanProgress({ progress, partial, path, onCancel }: ScanProgressProps) {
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

    const status = building ? "Finishing up…" : known ? "Reading…" : progress ? "Counting files…" : "Starting…";
    const pctLabel = known ? `${Math.floor(pct)}%` : building ? "100%" : "—";

    return (
        <motion.div
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="relative flex-1 flex flex-col min-h-0"
        >
            <section aria-label="Scan progress" className="shrink-0 border-b border-border bg-card px-6 py-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0 flex items-baseline gap-3">
                        <h2 className="text-title font-semibold text-text shrink-0">Scanning {rootName}</h2>
                        <p className="text-meta text-text-subtle mono truncate" title={path}>
                            {path}
                        </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                        {engine && <Badge variant={engine === "Turbo" ? "brand" : "default"}>{engine}</Badge>}
                        <span className="text-meta text-text-subtle">Esc to stop</span>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
                            Stop
                        </Button>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <span className="text-h1 mono font-semibold text-text tabular-nums w-14 shrink-0">{pctLabel}</span>
                    <div
                        className="relative h-1.5 flex-1 rounded-full bg-surface-3 overflow-hidden"
                        role="progressbar"
                        aria-label="Scan progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={known || building ? (building ? 100 : Math.floor(pct)) : undefined}
                    >
                        {(known || building) && (
                            <div
                                className="absolute inset-y-0 left-0 rounded-full bg-brand transition-[width] duration-200 ease-[var(--ease-out)]"
                                style={{ width: `${building ? 100 : pct}%` }}
                            />
                        )}
                    </div>
                    <span className="text-meta text-text-muted shrink-0 w-24 text-right" aria-live="polite">
                        {status}
                    </span>
                </div>

                {!!partial && partial.skipped_count > 0 && (
                    <p className="text-meta text-text-muted">
                        {partial.skipped_count.toLocaleString()} folders skipped so far (no access)
                    </p>
                )}

                <div className="flex items-end justify-between gap-6 flex-wrap">
                    <ol className="flex items-center gap-2 text-meta">
                        {steps.map((label, i) => {
                            const done = i < activeStep;
                            const active = i === activeStep;
                            return (
                                <li key={label} className="flex items-center gap-2">
                                    <span
                                        className={cn(
                                            "w-5 h-5 rounded-full flex items-center justify-center text-caption font-medium",
                                            done && "bg-brand text-brand-foreground",
                                            active && "bg-brand-soft text-brand-text",
                                            !done && !active && "bg-surface-2 text-text-subtle"
                                        )}
                                    >
                                        {done ? <Check size={12} /> : i + 1}
                                    </span>
                                    <span className={cn(active ? "text-text font-medium" : "text-text-muted")}>{label}</span>
                                    {i < steps.length - 1 && <span className="w-6 h-px bg-border mx-1" />}
                                </li>
                            );
                        })}
                    </ol>
                    <div className="flex items-end gap-8">
                        <Stat label="Files" value={(progress?.files_scanned ?? 0).toLocaleString()} />
                        <Stat label="Size" value={fmt(progress?.bytes_scanned ?? 0)} />
                        <Stat label="Files per second" value={filesPerSec.toLocaleString()} />
                        <Stat label="Elapsed" value={formatClock(elapsedSec)} />
                        <Stat label="Time left" value={eta !== null ? formatClock(eta) : "—"} />
                    </div>
                </div>
            </section>

            {!!partial?.folders.length && <LargestFolders partial={partial} />}

            <ConfirmModal
                isOpen={confirmOpen}
                title="Stop scanning?"
                message="Progress from this scan will be lost."
                confirmLabel="Stop scan"
                cancelLabel="Keep scanning"
                variant="danger"
                onCancel={() => setConfirmOpen(false)}
                onConfirm={() => {
                    setConfirmOpen(false);
                    onCancel();
                }}
            />
        </motion.div>
    );
}

/** The biggest top-level folders found so far; reorders as sizes grow. No looping animation. */
function LargestFolders({ partial }: { partial: ScanPartial }) {
    const fmt = useFormatBytes();
    const max = Math.max(1, partial.folders[0]?.bytes ?? 0);
    return (
        <section aria-label="Largest folders so far" className="flex-1 min-h-0 overflow-auto px-6 py-4">
            <h3 className="text-meta text-text-muted mb-2">Largest folders so far</h3>
            <ul className="flex flex-col">
                {partial.folders.map((f) => (
                    <li
                        key={f.path}
                        className="grid grid-cols-[minmax(0,1fr)_minmax(80px,200px)_88px_96px_72px] items-center gap-4 py-1.5 text-body"
                    >
                        <span className="mono truncate text-text" title={f.path}>
                            {f.name}
                        </span>
                        <span className="h-1 rounded-full bg-surface-3 overflow-hidden" aria-hidden>
                            <span
                                className="block h-full rounded-full bg-brand transition-[width] duration-200 motion-reduce:transition-none"
                                style={{ width: `${(f.bytes / max) * 100}%` }}
                            />
                        </span>
                        <span className="text-right tabular-nums text-text">{fmt(f.bytes)}</span>
                        <span className="text-right tabular-nums text-text-muted">{f.files.toLocaleString()} files</span>
                        <span className="flex items-center justify-end gap-1 text-meta">
                            {f.done ? (
                                <>
                                    <Check size={12} aria-hidden className="text-text-muted" />
                                    <span className="sr-only">Done</span>
                                </>
                            ) : (
                                <span className="text-text-subtle">Scanning</span>
                            )}
                        </span>
                    </li>
                ))}
                {partial.other_count > 0 && (
                    <li className="py-1.5 text-body text-text-muted">
                        {partial.other_count.toLocaleString()} more folders · {fmt(partial.other_bytes)}
                    </li>
                )}
            </ul>
        </section>
    );
}
