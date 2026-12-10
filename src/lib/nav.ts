import {
    ArrowUpDown,
    Copy,
    LayoutGrid,
    LayoutDashboard,
    FolderSearch,
    Shapes,
    Sparkles,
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
    { id: "cleanup", label: "Cleanup", icon: Sparkles },
];