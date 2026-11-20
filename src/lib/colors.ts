import type { FileCategory } from "../types/scan";

// Read category colors from CSS custom properties — single source of truth.
// Falls back to hardcoded values if CSS vars aren't available (e.g. during SSR/tests).
const CSS_VAR_MAP: Record<FileCategory, string> = {
    Video: "--cat-video",
    Image: "--cat-image",
    Audio: "--cat-audio",
    Document: "--cat-document",
    Archive: "--cat-archive",
    Code: "--cat-code",
    System: "--cat-system",
    Executable: "--cat-executable",
    Database: "--cat-database",
    Font: "--cat-font",
    Other: "--cat-other",
};

// Static fallbacks (match the CSS values)
const FALLBACK_COLORS: Record<FileCategory, string> = {
    Video: "hsl(275, 30%, 52%)",
    Image: "hsl(155, 28%, 42%)",
    Audio: "hsl(28, 40%, 50%)",
    Document: "hsl(212, 36%, 50%)",
    Archive: "hsl(42, 38%, 46%)",
    Code: "hsl(185, 30%, 40%)",
    System: "hsl(0, 30%, 52%)",
    Executable: "hsl(335, 28%, 52%)",
    Database: "hsl(20, 30%, 44%)",
    Font: "hsl(250, 26%, 58%)",
    Other: "hsl(220, 6%, 56%)",
};

const colorCache = new Map<FileCategory, string>();
const cssCache = new Map<string, string>();

/** Call when the theme or accent changes so cached CSS-variable colors are re-read. */
export function resetColorCache(): void {
    colorCache.clear();
    cssCache.clear();
}

export function getCategoryColor(category: FileCategory): string {
    const hit = colorCache.get(category);
    if (hit) return hit;
    let color = FALLBACK_COLORS[category] ?? FALLBACK_COLORS.Other;
    if (typeof window !== "undefined") {
        const val = getComputedStyle(document.documentElement)
            .getPropertyValue(CSS_VAR_MAP[category])
            .trim();
        if (val) color = val;
    }
    colorCache.set(category, color);
    return color;
}
// Convenience array of all category keys in display order
export const CATEGORY_KEYS: FileCategory[] = [
    "Video", "Image", "Audio", "Document", "Archive",
    "Code", "Executable", "System", "Database", "Font", "Other",
];

const RAMP_SIZE = 8;

function readVar(name: string, fallback: string): string {
    const hit = cssCache.get(name);
    if (hit) return hit;
    let v = fallback;
    if (typeof window !== "undefined") {
        const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        if (val) v = val;
    }
    cssCache.set(name, v);
    return v;
}

/** Ranked ramp from the accent: index 0 is the largest item, later items fade. */
export function getRankedColor(index: number): string {
    return readVar(`--chart-${Math.min(Math.max(index, 0), RAMP_SIZE - 1) + 1}`, "hsl(212, 45%, 44%)");
}

/** Gray used for grouped small items. */
export function getRestColor(): string {
    return readVar("--chart-rest", "hsl(0, 0%, 62%)");
}

/**
 * Color for a chart item. "ranked" colors every item by its rank; "category" colors files by
 * their file category and keeps folders on the ranked ramp.
 */
export function getItemColor(
    item: { is_dir: boolean; category: FileCategory },
    index: number,
    mode: "ranked" | "category"
): string {
    if (mode === "category" && !item.is_dir) return getCategoryColor(item.category);
    return getRankedColor(index);
}
