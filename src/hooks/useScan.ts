import { Channel } from "@tauri-apps/api/core";
import { invoke } from "../lib/ipc";
import { useCallback, useEffect, useRef, useState } from "react";
import { useScanStore } from "../stores/scanStore";
import { useSettingsStore } from "../stores/settingsStore";
import { useToastStore } from "../stores/toastStore";
import type { ScanProgress, ScanResult, ScanStreamMsg } from "../types/scan";

/** Backend errors arrive as `{ kind, message }` objects, not Error instances. */
function isCancelled(err: unknown): boolean {
    return typeof err === "object" && err !== null && (err as { kind?: string }).kind === "cancelled";
}

function errorMessage(err: unknown): string {
    if (err instanceof Error) return err.message;
    if (typeof err === "string") return err;
    if (typeof err === "object" && err !== null) {
        const e = err as { message?: unknown; kind?: unknown; path?: unknown };
        if (typeof e.message === "string" && e.message) return e.message;
        if (e.kind === "not_found" && typeof e.path === "string") return `File not found: ${e.path}`;
        if (e.kind === "permission_denied" && typeof e.path === "string") return `Permission denied: ${e.path}`;
        if (typeof e.kind === "string") return e.kind;
        try {
            return JSON.stringify(err);
        } catch {
            /* fall through */
        }
    }
    return String(err);
}

export function useScan() {
    const [isScanning, setIsScanning] = useState(false);
    const [progress, setProgress] = useState<ScanProgress | null>(null);
    const [error, setError] = useState<string | null>(null);
    const setScanTree = useScanStore((s) => s.setScanTree);
    const channelRef = useRef<Channel<ScanStreamMsg> | null>(null);

    const startScan = useCallback(
        async (path: string) => {
            try {
                if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
                    throw new Error("Tauri API is not available (run with 'bun run tauri dev')");
                }
                setIsScanning(true);
                setError(null);
                setProgress(null);
                useScanStore.getState().reset();

                const channel = new Channel<ScanStreamMsg>();
                channelRef.current = channel;
                channel.onmessage = (msg) => {
                    if (msg.type === "progress") {
                        setProgress({
                            files_scanned: Number(msg.files_scanned),
                            bytes_scanned: Number(msg.bytes_scanned),
                            current_path: msg.current_path,
                            percent: msg.percent,
                            elapsed_ms: Number(msg.elapsed_ms),
                            engine: msg.engine,
                        });
                    }
                };

                const excluded = useSettingsStore.getState().excludedPaths;
                const res = await invoke<ScanResult>("start_scan", { path, excluded, stream: channel });
                setScanTree(res.root);
                useScanStore.getState().setScanInfo({ engine: res.engine, elapsedMs: res.elapsed_ms, scannedAt: Date.now() });
            } catch (err) {
                if (isCancelled(err)) {
                    useScanStore.getState().reset();
                    useToastStore.getState().addToast("info", "Scan stopped");
                } else {
                    setError(errorMessage(err));
                }
            } finally {
                setIsScanning(false);
                setProgress(null);
                channelRef.current = null;
            }
        },
        [setScanTree]
    );

    /** Opens the saved Turbo snapshot of a drive and replays the change journal; falls back to a full scan. */
    const quickOpen = useCallback(
        async (path: string) => {
            try {
                setIsScanning(true);
                setError(null);
                setProgress(null);
                useScanStore.getState().reset();
                const started = Date.now();
                const res = await invoke<ScanResult>("quick_open_snapshot", { path });
                setScanTree(res.root);
                useScanStore.getState().setScanInfo({ engine: res.engine, elapsedMs: Date.now() - started, scannedAt: Date.now() });
                setIsScanning(false);
            } catch (err) {
                setIsScanning(false);
                useToastStore.getState().addToast("info", `Quick refresh unavailable (${errorMessage(err)}). Running a full scan.`);
                await startScan(path);
            }
        },
        [setScanTree, startScan]
    );
    const cancelScan = useCallback(async () => {
        if (isScanning) {
            try {
                await invoke("cancel_scan");
            } catch (err) {
                console.error("Failed to cancel scan:", err);
            }
        }
    }, [isScanning]);

    useEffect(() => {
        return () => {
            channelRef.current = null;
        };
    }, []);

    const clearError = useCallback(() => setError(null), []);

    return { startScan, quickOpen, cancelScan, clearError, progress, isScanning, error };
}
