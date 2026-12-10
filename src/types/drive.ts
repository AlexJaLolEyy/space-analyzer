export type DriveType = "SSD" | "HDD" | "Removable" | "Network" | "Unknown";

export interface DriveInfo {
    name: string;
    mount_point: string;
    total_bytes: number;
    free_bytes: number;
    used_bytes: number;
    drive_type: DriveType;
    file_system: string;
}

/** A scan that was saved as a snapshot (home screen "Recent scans"). */
export interface RecentScan {
    path: string;
    /** Unix seconds. */
    timestamp: number;
    engine: "Turbo" | "Standard" | string;
    size: number;
    files: number;
}

export type QuickFolderIcon =
    | "download"
    | "desktop"
    | "documents"
    | "pictures"
    | "videos"
    | "music"
    | "cloud"
    | "appdata"
    | "users"
    | "programs";

export interface QuickFolder {
    label: string;
    path: string;
    icon: QuickFolderIcon;
}
