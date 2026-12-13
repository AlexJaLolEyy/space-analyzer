import { invoke } from "../../lib/ipc";
import { motion } from "motion/react";
import {
    Clock,
    Cloud,
    Download,
    Folder,
    FolderOpen,
    FolderSearch,
    HardDrive,
    Image,
    Music,
    User,
    Video,
    Zap,
    X,
    type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useDrives } from "../../hooks/useDrives";
import { timeAgo, useFormatBytes } from "../../lib/format";
import { pageVariants } from "../../lib/motion";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUiStore } from "../../stores/uiStore";
import type { DriveInfo, QuickFolder, RecentScan } from "../../types/drive";
import { Button } from "@/components/ui/button";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { AppIcon } from "../brand/AppIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { DriveCard } from "./DriveCard";
import type { QuickFolderIcon } from "../../types/drive";

const QUICK_FOLDER_ICONS: Record<QuickFolderIcon, LucideIcon> = {
    download: Download,
    desktop: Folder,
    documents: FolderOpen,
    pictures: Image,
    videos: Video,
    music: Music,
    cloud: Cloud,
    appdata: Folder,
    users: User,
    programs: HardDrive,
};

interface DriveSelectorProps {
    onDriveSelected: (drive: DriveInfo) => void;
    onQuickRefresh: (drive: DriveInfo) => void;
    onScanPath: (path: string) => void;
    onBrowse?: () => void;
    onCustomPath?: (path: string) => void;
}

const norm = (p: string) => p.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function DriveSelector({ onDriveSelected, onQuickRefresh, onScanPath, onBrowse, onCustomPath }: DriveSelectorProps) {
    const fmt = useFormatBytes();
    const { drives, isLoading, error, reload: reloadDrives } = useDrives();
    const isElevated = useUiStore((s) => s.isElevated);
    const bannerDismissed = useSettingsStore((s) => s.turboBannerDismissed);
    const dismissBanner = useSettingsStore((s) => s.setTurboBannerDismissed);
    const [showPath, setShowPath] = useState(false);
    const [pathValue, setPathValue] = useState("");
    const [recent, setRecent] = useState<RecentScan[]>([]);
    const [folders, setFolders] = useState<QuickFolder[]>([]);
    const [restarting, setRestarting] = useState(false);

    useEffect(() => {
        if (!isTauri) return;
        void Promise.all([
            invoke<RecentScan[]>("list_recent_scans"),
            invoke<QuickFolder[]>("list_quick_folders"),
        ])
            .then(([recentScans, quick]) => {
                setRecent(recentScans);
                setFolders(quick);
            })
            .catch(() => {});
    }, []);

    const restartTurbo = async () => {
        setRestarting(true);
        try {
            await invoke("relaunch_as_admin", { path: null });
        } catch {
            setRestarting(false);
        }
    };

    if (isLoading) {
        return (
            <motion.div
                variants={pageVariants}
                initial="initial"
                animate="animate"
                className="flex-1 overflow-y-auto px-6 py-6 flex flex-col items-center"
            >
                <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Skeleton className="h-36" />
                    <Skeleton className="h-36" />
                    <Skeleton className="h-36" />
                </div>
            </motion.div>
        );
    }

    if (error) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <ErrorState title="drives" detail={error} onRetry={() => void reloadDrives()} />
            </div>
        );
    }

    const lastScanOf = (d: DriveInfo) => recent.find((r) => norm(r.path) === norm(d.mount_point));
    const otherRecent = recent.filter((r) => !drives.some((d) => norm(d.mount_point) === norm(r.path)));

    return (
        <motion.div
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 overflow-y-auto px-6 py-6 flex flex-col items-center"
        >
            <div className="w-full max-w-4xl flex flex-col gap-6">
                <header className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-border">
                    <div className="flex items-start gap-3">
                        <AppIcon size={40} className="mt-1" />
                        <div>
                        <h1 className="text-h1 font-semibold text-text">Space Analyzer</h1>
                        <p className="text-body text-text-muted mt-1">Pick a drive or folder to see what is using your disk space.</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {onBrowse && (
                            <Button variant="secondary" onClick={onBrowse}>
                                <FolderOpen size={16} /> Choose folder
                            </Button>
                        )}
                        {onCustomPath && (
                            <Button variant="secondary" onClick={() => setShowPath((v) => !v)}>
                                <FolderSearch size={16} /> Enter path
                            </Button>
                        )}
                    </div>
                </header>

                {onCustomPath && showPath && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (pathValue.trim()) onCustomPath(pathValue);
                        }}
                    >
                        <input
                            autoFocus
                            value={pathValue}
                            onChange={(e) => setPathValue(e.target.value)}
                            placeholder="C:\Custom\Path  (Enter to scan)"
                            className="w-full h-9 px-3 rounded-md bg-surface-2 border border-border text-body mono outline-none focus:border-brand"
                        />
                    </form>
                )}

                {isElevated === false && !bannerDismissed && (
                    <Card className="flex-row items-center gap-4" padded>
                        <Zap size={18} className="text-brand-text shrink-0" />
                        <div className="flex-1 min-w-0">
                            <p className="text-body font-medium text-text">Turn on Turbo for much faster scans</p>
                            <p className="text-meta text-text-muted mt-1">
                                With administrator rights, NTFS drives are read straight from the file table. A full drive takes seconds instead of minutes.
                            </p>
                        </div>
                        <Button variant="default" onClick={() => void restartTurbo()} disabled={restarting}>
                            Restart in Turbo
                        </Button>
                        <Button variant="ghost" size="sm" aria-label="Dismiss" onClick={() => dismissBanner(true)}>
                            <X size={16} />
                        </Button>
                    </Card>
                )}

                <section className="flex flex-col gap-3">
                    <h2 className="text-body font-semibold text-text">Drives</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {drives.map((drive) => (
                            <DriveCard
                                key={drive.mount_point}
                                drive={drive}
                                lastScan={lastScanOf(drive)}
                                isElevated={isElevated}
                                onClick={onDriveSelected}
                                onQuickRefresh={onQuickRefresh}
                            />
                        ))}
                    </div>
                    {drives.length === 0 && (
                        <EmptyState
                            title="No accessible drives found"
                            description="Pick a folder to scan instead."
                            action={
                                onBrowse ? (
                                    <Button variant="default" onClick={onBrowse}>
                                        Choose folder
                                    </Button>
                                ) : undefined
                            }
                        />
                    )}
                </section>

                {otherRecent.length > 0 && (
                    <section className="flex flex-col gap-3">
                        <h2 className="text-body font-semibold text-text">Recent scans</h2>
                        <div className="surface-card overflow-hidden">
                            {otherRecent.map((r) => (
                                <button
                                    key={r.path}
                                    onClick={() => onScanPath(r.path)}
                                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 transition-colors duration-120"
                                >
                                    <Clock size={16} className="text-text-subtle shrink-0" />
                                    <span className="flex-1 min-w-0 text-body text-text truncate mono" title={r.path}>
                                        {r.path}
                                    </span>
                                    <span className="text-meta text-text-muted tabular-nums shrink-0">
                                        {fmt(r.size)} · {r.files.toLocaleString()} files
                                    </span>
                                    <span className="text-meta text-text-subtle shrink-0 w-20 text-right">{timeAgo(r.timestamp * 1000)}</span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                {folders.length > 0 && (
                    <section className="flex flex-col gap-3">
                        <h2 className="text-body font-semibold text-text">Quick folders</h2>
                        <div className="flex flex-wrap gap-2">
                            {folders.map((f) => {
                                const Icon = QUICK_FOLDER_ICONS[f.icon] ?? Folder;
                                return (
                                    <Button variant="secondary" key={f.path} onClick={() => onScanPath(f.path)} title={f.path}>
                                        <Icon size={16} className="text-text-muted" /> {f.label}
                                    </Button>
                                );
                            })}
                        </div>
                    </section>
                )}

            </div>
        </motion.div>
    );
}
