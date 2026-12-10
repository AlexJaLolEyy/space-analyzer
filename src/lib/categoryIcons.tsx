import {
    AlignLeft,
    Archive,
    Code,
    Component,
    Disc,
    FileKey,
    Folder,
    Gamepad2,
    HardDrive,
    Hexagon,
    Image,
    Music,
    Shield,
    Video,
} from "lucide-react";
import type { FileCategory } from "../types/scan";

const ICON_PROPS = { size: 15, strokeWidth: 1.75 } as const;

export function getCategoryIcon(category: FileCategory, isDir: boolean) {
    if (isDir) return <Folder {...ICON_PROPS} />;
    switch (category) {
        case "Video":
            return <Video {...ICON_PROPS} />;
        case "Image":
            return <Image {...ICON_PROPS} />;
        case "Audio":
            return <Music {...ICON_PROPS} />;
        case "Document":
            return <AlignLeft {...ICON_PROPS} />;
        case "Archive":
            return <Archive {...ICON_PROPS} />;
        case "Code":
            return <Code {...ICON_PROPS} />;
        case "System":
            return <Shield {...ICON_PROPS} />;
        case "Executable":
            return <Hexagon {...ICON_PROPS} />;
        case "Database":
            return <HardDrive {...ICON_PROPS} />;
        case "Font":
            return <Component {...ICON_PROPS} />;
        case "Game":
            return <Gamepad2 {...ICON_PROPS} />;
        case "DiskImage":
            return <Disc {...ICON_PROPS} />;
        default:
            return <FileKey {...ICON_PROPS} />;
    }
}