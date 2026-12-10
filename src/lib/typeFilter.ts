import type { ScanNode } from "../types/scan";

export function extOf(name: string): string {
    const i = name.lastIndexOf(".");
    return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/**
 * Shared type filter used by every Explore view. Folders always pass so the user can still
 * navigate; files must match the category and the extension, when those are set.
 */
export function matchesTypeFilter(node: ScanNode, category: string, ext: string | null): boolean {
    if (node.is_dir) return true;
    if (category !== "all" && node.category !== category) return false;
    if (ext !== null && extOf(node.name) !== ext) return false;
    return true;
}

export function filterActive(category: string, ext: string | null): boolean {
    return category !== "all" || ext !== null;
}

export function isSyntheticNode(node: ScanNode): boolean {
    return node.path.includes(".space-analyzer");
}
