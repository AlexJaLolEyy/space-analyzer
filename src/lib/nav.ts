import {
    ArrowUpDown,
    Copy,
    Eraser,
    LayoutGrid,
    LayoutDashboard,
    FolderSearch,
    Shapes,
    type LucideIcon,
} from "lucide-react";
import type { Page } from "../stores/uiStore";

export interface NavItem {
    id: Page;
    label: string;
    icon: LucideIcon;
}

/** Order here defines the Ctrl+1…n shortcuts. */
export const NAV_ITEMS: NavItem[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "explore", label: "Explore", icon: FolderSearch },
    { id: "types", label: "File types", icon: Shapes },
    { id: "largest", label: "Largest", icon: ArrowUpDown },
    { id: "duplicates", label: "Duplicates", icon: Copy },
    { id: "apps", label: "Apps and games", icon: LayoutGrid },
    { id: "cleanup", label: "Cleanup", icon: Eraser },
];

/** Sidebar groups. Ctrl+1…n still follows NAV_ITEMS order, which is these groups in sequence. */
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
    { label: "Analyze", items: NAV_ITEMS.slice(0, 4) },
    { label: "Clean up", items: NAV_ITEMS.slice(4) },
];
