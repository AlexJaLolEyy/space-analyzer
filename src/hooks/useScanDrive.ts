import { useScanStore } from "../stores/scanStore";
import type { DriveInfo } from "../types/drive";
import { useDrives } from "./useDrives";

const norm = (p: string) => p.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();

/** The drive that contains the scanned path, whichever way the scan was started. */
export function useScanDrive(): DriveInfo | undefined {
    const { drives } = useDrives();
    const scanPath = useScanStore((s) => s.scanTree?.path);
    if (!scanPath) return undefined;
    const p = norm(scanPath);
    return drives
        .filter((d) => {
            const m = norm(d.mount_point);
            return p === m || p.startsWith(m + "\\");
        })
        .sort((a, b) => b.mount_point.length - a.mount_point.length)[0];
}
