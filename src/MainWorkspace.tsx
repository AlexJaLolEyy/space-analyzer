import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { AnimatePresence, motion } from "motion/react";
import { TriangleAlert } from "lucide-react";
import { lazy, Profiler, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { NavTimer } from "./components/dev/NavTimer";
import { PerfOverlay } from "./components/dev/PerfOverlay";
import { DriveSelector } from "./components/drive/DriveSelector";
import { FirstRun } from "./components/onboarding/FirstRun";
import { ExportDialog } from "./components/features/ExportDialog";
import { Sidebar } from "./components/layout/Sidebar";
import { NAV_ITEMS } from "./lib/nav";
import { Skeleton } from "@/components/ui/skeleton";
import { ScanProgress } from "./components/scan/ScanProgress";
import { SkippedNotice } from "./components/scan/SkippedNotice";
import { Button } from "@/components/ui/button";
import { CommandPalette } from "./components/ui/CommandPalette";
import { ConfirmModal } from "./components/ui/ConfirmModal";
import { SelectionActionBar } from "./components/ui/SelectionActionBar";
import { ViewContainer } from "./components/views/ViewContainer";
import { useScan } from "./hooks/useScan";
import { invoke } from "./lib/ipc";
import { pageVariants } from "./lib/motion";
import { perfEnabled, recordRender } from "./lib/perf";
import { refreshWhenVisible } from "./lib/refresh";
import { useScanStore } from "./stores/scanStore";
import { useSettingsStore } from "./stores/settingsStore";
import { useToastStore } from "./stores/toastStore";
import { useUiStore } from "./stores/uiStore";
import type { DriveInfo } from "./types/drive";

// Dev-only design lab (Ctrl+Shift+L). Tree-shaken from production builds.
const LabPage = import.meta.env.DEV ? lazy(() => import("./components/dev/lab/LabPage")) : null;

const VIEW_KEYS = ["treemap", "pie", "bar"] as const;

const OverviewPage = lazy(() => import("./components/pages/OverviewPage").then((m) => ({ default: m.OverviewPage })));
const TypesPage = lazy(() => import("./components/pages/TypesPage").then((m) => ({ default: m.TypesPage })));
const LargestPage = lazy(() => import("./components/pages/LargestPage").then((m) => ({ default: m.LargestPage })));
const DuplicatesPage = lazy(() =>
    import("./components/pages/DuplicatesPage").then((m) => ({ default: m.DuplicatesPage }))
);
const AppsPage = lazy(() => import("./components/pages/AppsPage").then((m) => ({ default: m.AppsPage })));
const CleanupPage = lazy(() => import("./components/pages/CleanupPage").then((m) => ({ default: m.CleanupPage })));

function PageSuspenseFallback() {
    return (
        <div className="flex-1 p-8">
            <Skeleton className="h-48 w-full max-w-4xl mx-auto" />
        </div>
    );
}

export function MainWorkspace() {
    const { startScan, quickOpen, cancelScan, clearError, isScanning, progress, partial, error } = useScan();
    const scanTree = useScanStore((s) => s.scanTree);
    const reset = useScanStore((s) => s.reset);
    const currentPath = useScanStore((s) => s.currentPath);
    const setSkipElevationPrompt = useSettingsStore((s) => s.setSkipElevationPrompt);
    const [dontAskAgain, setDontAskAgain] = useState(false);
    const showElevationDialog = useUiStore((s) => s.showElevationDialog);
    const setShowElevationDialog = useUiStore((s) => s.setShowElevationDialog);
    const setShowSettings = useUiStore((s) => s.setShowSettings);
    const setIsElevated = useUiStore((s) => s.setIsElevated);
    const [elevateLoading, setElevateLoading] = useState(false);
    const [targetPath, setTargetPath] = useState<string | null>(null);
    const page = useUiStore((s) => s.page);
    const setPage = useUiStore((s) => s.setPage);
    const showExport = useUiStore((s) => s.showExport);
    const setShowExport = useUiStore((s) => s.setShowExport);
    const toggleSidebar = useUiStore((s) => s.toggleSidebar);
    const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
    const [perfOpen, setPerfOpen] = useState(false);
    const [labOpen, setLabOpen] = useState(false);
    const [dragHighlight, setDragHighlight] = useState(false);
    const addToast = useToastStore((s) => s.addToast);

    useEffect(() => {
        let mounted = true;
        (async () => {
            try {
                const status = await invoke<{ is_elevated: boolean }>("get_privilege_status");
                if (!mounted) return;
                setIsElevated(status.is_elevated);
                const { skipElevationPrompt, onboardingDone } = useSettingsStore.getState();
                // first run explains Turbo itself, so do not stack the prompt on top of it
                setShowElevationDialog(!status.is_elevated && !skipElevationPrompt && onboardingDone);
            } catch {
                if (!mounted) return;
                setIsElevated(false);
            }
        })();
        return () => {
            mounted = false;
        };
    }, [setIsElevated, setShowElevationDialog]);

    // live watcher: tell the backend to watch the scanned folder and show a banner on changes
    const liveUpdates = useSettingsStore((s) => s.liveUpdates);
    const setChangedOnDisk = useUiStore((s) => s.setChangedOnDisk);
    const watchRoot = scanTree?.path;
    useEffect(() => {
        if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
        setChangedOnDisk(null);
        if (!watchRoot || isScanning) return;
        invoke("set_live_watch", { enabled: liveUpdates }).catch(() => {});
        return () => {
            invoke("set_live_watch", { enabled: false }).catch(() => {});
        };
    }, [watchRoot, liveUpdates, isScanning, setChangedOnDisk]);
    useEffect(() => {
        if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
        let unlisten: (() => void) | undefined;
        listen<{ count: number; bytes: number; dirs: string[] }>("tree-changed", (e) => setChangedOnDisk(e.payload))
            .then((u) => {
                unlisten = u;
            })
            .catch(() => {});
        return () => unlisten?.();
    }, [setChangedOnDisk]);
    // background deltas finished: refresh badges and the dashboard card
    useEffect(() => {
        if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
        let unlisten: (() => void) | undefined;
        listen("deltas-ready", () => {
            useScanStore.getState().bumpDeltasVersion();
            void refreshWhenVisible();
        })
            .then((u) => {
                unlisten = u;
            })
            .catch(() => {});
        return () => unlisten?.();
    }, []);

    useEffect(() => {
        if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
        let unlisten: (() => void) | undefined;
        getCurrentWebview()
            .onDragDropEvent((event) => {
                const t = event.payload.type;
                if (t === "enter" || t === "over") setDragHighlight(true);
                if (t === "leave") setDragHighlight(false);
                if (t === "drop") {
                    setDragHighlight(false);
                    if (isScanning) return;
                    const p = event.payload.paths[0];
                    if (p) {
                        setTargetPath(p);
                        startScan(p);
                    }
                }
            })
            .then((u) => {
                unlisten = u;
            })
            .catch(() => {});
        return () => {
            unlisten?.();
        };
    }, [startScan, isScanning]);


    // every way a scan can start lands on the Overview page
    const beginScan = (path: string) => {
        setTargetPath(path);
        setPage("overview");
        startScan(path);
    };

    const handleDriveClick = (drive: DriveInfo) => {
        useScanStore.getState().setSelectedDrive({
            total_bytes: drive.total_bytes,
            name: drive.name || drive.mount_point,
        });
        beginScan(drive.mount_point);
    };

    const handleQuickRefresh = (drive: DriveInfo) => {
        setTargetPath(drive.mount_point);
        setPage("overview");
        void quickOpen(drive.mount_point);
    };

    const scanCustomPath = (path: string) => {
        const trimmed = path.trim();
        if (!trimmed) return;
        beginScan(trimmed);
    };

    // folder handed over by Explorer ("Analyze with Space Analyzer") at launch or by a second launch
    const launchRef = useRef<(p: string) => void>(() => {});
    launchRef.current = (p: string) => {
        if (isScanning) {
            addToast("info", "A scan is already running");
            return;
        }
        scanCustomPath(p);
    };
    useEffect(() => {
        if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
        let unlisten: (() => void) | undefined;
        invoke<string | null>("take_launch_path")
            .then((p) => {
                if (p) launchRef.current(p);
            })
            .catch(() => {});
        listen<string>("launch-path", (e) => launchRef.current(e.payload))
            .then((u) => {
                unlisten = u;
            })
            .catch(() => {});
        return () => unlisten?.();
    }, []);

    const handleBrowse = async () => {
        try {
            const picked = await open({ directory: true, multiple: false });
            if (typeof picked === "string" && picked) beginScan(picked);
        } catch (err: any) {
            addToast("error", `Could not open folder picker: ${err}`);
        }
    };

    const handleReset = useCallback(() => {
        clearError();
        reset();
        setTargetPath(null);
        setShowExport(false);
        setPage("overview");
    }, [reset, clearError, setShowExport, setPage]);

    const focusSearch = () => {
        setPage("explore");
        window.setTimeout(() => {
            const el = document.querySelector('input[placeholder^="Search"]') as HTMLInputElement | null;
            el?.focus();
        }, 0);
    };

    // Global keyboard shortcuts
    useEffect(() => {
        const goUp = () => {
            if (scanTree && page === "explore" && currentPath.length > 1) {
                useScanStore.getState().setCurrentPath(currentPath.slice(0, -1));
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (commandPaletteOpen) {
                    e.preventDefault();
                    setCommandPaletteOpen(false);
                    return;
                }
                if (isScanning) return; // the scan screen handles Esc itself
                goUp();
            }

            if (import.meta.env.DEV && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l") {
                e.preventDefault();
                setLabOpen((v) => !v);
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p" && perfEnabled()) {
                e.preventDefault();
                setPerfOpen((v) => !v);
                return;
            }

            if (e.ctrlKey || e.metaKey) {
                const digit = parseInt(e.key);
                if (scanTree && digit >= 1 && digit <= NAV_ITEMS.length) {
                    e.preventDefault();
                    setPage(NAV_ITEMS[digit - 1].id);
                    return;
                }
                switch (e.key.toLowerCase()) {
                    case ",":
                        e.preventDefault();
                        setShowSettings(true);
                        break;
                    case "b":
                        e.preventDefault();
                        toggleSidebar();
                        break;
                    case "d":
                        e.preventDefault();
                        if (scanTree) setPage("overview");
                        break;
                    case "e":
                        e.preventDefault();
                        if (scanTree) setShowExport(true);
                        break;
                    case "f":
                        e.preventDefault();
                        if (scanTree) focusSearch();
                        break;
                    case "backspace":
                        e.preventDefault();
                        goUp();
                        break;
                }
            } else {
                const tag = document.activeElement?.tagName;
                if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
                if (scanTree && page === "explore") {
                    const num = parseInt(e.key);
                    if (num >= 1 && num <= VIEW_KEYS.length) {
                        e.preventDefault();
                        useScanStore.getState().setViewMode(VIEW_KEYS[num - 1]);
                    }
                }
            }
        };
        window.addEventListener("keydown", onKey);
        const onMouseUp = (e: MouseEvent) => {
            if (e.button === 3 && scanTree && page === "explore" && currentPath.length > 1) {
                useScanStore.getState().setCurrentPath(currentPath.slice(0, -1));
            }
        };
        window.addEventListener("mouseup", onMouseUp);

        return () => {
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("mouseup", onMouseUp);
        };
    }, [scanTree, currentPath, page, isScanning, commandPaletteOpen, setShowSettings, setPage, setShowExport, toggleSidebar]);

    if (error) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                role="alert"
                className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2"
            >
                <TriangleAlert size={20} className="text-text-subtle mb-1" />
                <h2 className="text-body font-medium text-text">The scan failed</h2>
                {targetPath && (
                    <p className="font-mono text-meta text-text-muted break-all max-w-xl">{targetPath}</p>
                )}
                <p className="text-body text-text-muted break-words max-w-xl">{error}</p>
                <div className="flex items-center gap-2 mt-2">
                    {targetPath && (
                        <Button variant="default" onClick={() => startScan(targetPath)}>
                            Retry
                        </Button>
                    )}
                    <Button variant="secondary" onClick={handleReset}>
                        Back to drives
                    </Button>
                </div>
            </motion.div>
        );
    }

    return (
        <div className="flex flex-col h-full w-full relative overflow-hidden">
            {dragHighlight && !isScanning && (
                <div className="fixed inset-0 z-modal pointer-events-none flex items-center justify-center border-2 border-dashed border-brand bg-brand-soft">
                    <div className="text-center space-y-1 px-6 py-4 rounded-xl surface-overlay max-w-sm">
                        <p className="text-base font-semibold text-text">Drop to scan</p>
                        <p className="text-body text-text-muted">Release the mouse to scan that folder</p>
                    </div>
                </div>
            )}

            <CommandPalette
                open={commandPaletteOpen}
                onOpenChange={setCommandPaletteOpen}
                onOpenExport={() => setShowExport(true)}
                onFocusSearch={focusSearch}
                onBrowse={handleBrowse}
                onNewScan={handleReset}
            />

            <SelectionActionBar />

            <AnimatePresence mode="wait">
                {isScanning ? (
                    <ScanProgress
                        key="scan"
                        progress={progress}
                        partial={partial}
                        path={targetPath || "Unknown Path"}
                        onCancel={() => {
                            cancelScan();
                            setTargetPath(null);
                        }}
                    />
                ) : scanTree ? (
                    <motion.div
                        key="results"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.26 }}
                        className="flex-1 flex w-full h-full min-h-0"
                    >
                        <Profiler id="Sidebar" onRender={recordRender}>
                            <Sidebar onBrowse={handleBrowse} onCustomPath={scanCustomPath} onNewScan={handleReset} />
                        </Profiler>
                        <div className="flex-1 min-w-0 flex flex-col min-h-0">
                            <SkippedNotice />
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={page}
                                    variants={pageVariants}
                                    initial="initial"
                                    animate="animate"
                                    exit="exit"
                                    className="flex-1 flex flex-col min-h-0"
                                >
                                    <NavTimer page={page} />
                                    <Suspense fallback={<PageSuspenseFallback />}>
                                        {page === "overview" && (
                                            <Profiler id="overview" onRender={recordRender}>
                                                <OverviewPage />
                                            </Profiler>
                                        )}
                                        {page === "explore" && <ViewContainer />}
                                        {page === "types" && (
                                            <Profiler id="types" onRender={recordRender}>
                                                <TypesPage />
                                            </Profiler>
                                        )}
                                        {page === "largest" && (
                                            <Profiler id="largest" onRender={recordRender}>
                                                <LargestPage />
                                            </Profiler>
                                        )}
                                        {page === "duplicates" && (
                                            <Profiler id="duplicates" onRender={recordRender}>
                                                <DuplicatesPage />
                                            </Profiler>
                                        )}
                                        {page === "apps" && (
                                            <Profiler id="apps" onRender={recordRender}>
                                                <AppsPage />
                                            </Profiler>
                                        )}
                                        {page === "cleanup" && (
                                            <Profiler id="cleanup" onRender={recordRender}>
                                                <CleanupPage />
                                            </Profiler>
                                        )}
                                    </Suspense>
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    </motion.div>
                ) : (
                    <DriveSelector
                        key="drive"
                        onDriveSelected={handleDriveClick}
                        onQuickRefresh={handleQuickRefresh}
                        onScanPath={scanCustomPath}
                        onBrowse={handleBrowse}
                        onCustomPath={scanCustomPath}
                    />
                )}
            </AnimatePresence>

            <ConfirmModal
                isOpen={showElevationDialog}
                title="Run elevated?"
                message="Elevated mode enables faster MFT scanning on Windows root drives. Run elevated now?"
                confirmLabel="Run elevated"
                cancelLabel="Continue in standard mode"
                variant="info"
                pending={elevateLoading}
                checkbox={{ label: "Don't ask again", checked: dontAskAgain, onChange: setDontAskAgain }}
                onConfirm={async () => {
                    try {
                        setElevateLoading(true);
                        await invoke("relaunch_as_admin", { path: targetPath });
                    } catch (err: any) {
                        addToast("error", `Failed to relaunch elevated: ${err}`);
                        setShowElevationDialog(false);
                    } finally {
                        setElevateLoading(false);
                    }
                }}
                onCancel={() => {
                    if (dontAskAgain) setSkipElevationPrompt(true);
                    setShowElevationDialog(false);
                }}
            />

            <FirstRun />

            <AnimatePresence>
                {showExport && <ExportDialog onClose={() => setShowExport(false)} />}
            </AnimatePresence>

            <PerfOverlay open={perfOpen} onClose={() => setPerfOpen(false)} />
            {import.meta.env.DEV && LabPage && labOpen && (
                <Suspense fallback={null}>
                    <LabPage onClose={() => setLabOpen(false)} />
                </Suspense>
            )}
        </div>
    );
}
