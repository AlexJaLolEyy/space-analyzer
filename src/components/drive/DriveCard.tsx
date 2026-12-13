import { HardDrive, Network, Server, Usb, Zap } from "lucide-react";
import { useFormatBytes, timeAgo } from "../../lib/format";
import type { DriveInfo, RecentScan } from "../../types/drive";
import { usageFill } from "../../lib/colors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface DriveCardProps {
    drive: DriveInfo;
    /** The newest saved scan of this drive, if any. */
    lastScan?: RecentScan;
    isElevated: boolean | null;
    onClick: (drive: DriveInfo) => void;
    onQuickRefresh?: (drive: DriveInfo) => void;
}

function DriveIcon({ type }: { type: DriveInfo["drive_type"] }) {
    const cls = "w-5 h-5";
    switch (type) {
        case "HDD":
            return <Server className={cls} />;
        case "Removable":
            return <Usb className={cls} />;
        case "Network":
            return <Network className={cls} />;
        default:
            return <HardDrive className={cls} />;
    }
}

export function DriveCard({ drive, lastScan, isElevated, onClick, onQuickRefresh }: DriveCardProps) {
    const fmt = useFormatBytes();
    const pct = drive.total_bytes > 0 ? (drive.used_bytes / drive.total_bytes) * 100 : 0;
    const ntfs = drive.file_system.toUpperCase() === "NTFS";
    // a journal replay needs a saved Turbo scan of the whole drive and admin rights
    const canQuick = !!onQuickRefresh && !!lastScan && lastScan.engine === "Turbo" && isElevated === true;

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => onClick(drive)}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onClick(drive);
                }
            }}
            className="surface-card p-4 flex flex-col gap-3 cursor-pointer text-left transition-colors duration-120 hover:bg-surface-2"
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="text-text-muted shrink-0">
                        <DriveIcon type={drive.drive_type} />
                    </span>
                    <div className="min-w-0">
                        <h3 className="text-body font-semibold text-text truncate">{drive.name || "Local Disk"}</h3>
                        <p className="text-meta text-text-subtle mono truncate">
                            {drive.mount_point.replace(/\\$/, "")} · {drive.file_system}
                            {drive.drive_type !== "Unknown" ? ` · ${drive.drive_type}` : ""}
                        </p>
                    </div>
                </div>
                {ntfs && (
                    <Badge variant={isElevated ? "brand" : "default"} title={isElevated ? "Fast MFT scans are on" : "Turbo needs administrator rights"}>
                        <Zap size={16} /> Turbo
                    </Badge>
                )}
            </div>

            <div className="flex flex-col gap-2">
                <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden">
                    <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: usageFill(pct) }}
                    />
                </div>
                <div className="flex justify-between text-meta text-text-muted tabular-nums">
                    <span>{Math.round(pct)}% · {fmt(drive.used_bytes)} used</span>
                    <span>{fmt(drive.free_bytes)} free</span>
                </div>
            </div>

            <div className="flex items-center justify-between gap-2 min-h-7">
                <span className="text-meta text-text-subtle">
                    {lastScan ? `Last scanned ${timeAgo(lastScan.timestamp * 1000)}` : "Not scanned yet"}
                </span>
                {canQuick && (
                    <Button
                        size="sm"
                        variant="secondary"
                        title="Open the saved scan and apply what changed since (a couple of seconds)"
                        onClick={(e) => {
                            e.stopPropagation();
                            onQuickRefresh?.(drive);
                        }}
                    >
                        <Zap size={16} /> Quick refresh
                    </Button>
                )}
            </div>
        </div>
    );
}
