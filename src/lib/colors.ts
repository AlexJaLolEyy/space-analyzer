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
    Game: "--cat-game",
    DiskImage: "--cat-diskimage",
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
    Game: "hsl(120, 26%, 46%)",
    DiskImage: "hsl(200, 30%, 46%)",
    Other: "hsl(220, 6%, 56%)",
};

export const CATEGORY_LABEL: Record<FileCategory, string> = {
    Video: "Videos",
    Image: "Images",
    Audio: "Audio",
    Document: "Documents",
    Archive: "Archives",
    Code: "Code",
    Executable: "Executables",
    System: "System",
    Database: "Databases",
    Font: "Fonts",
    Game: "Game files",
    DiskImage: "Disk images",
    Other: "Other",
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
    "Code", "Executable", "System", "Database", "Font", "Game", "DiskImage", "Other",
];

/** Keep size order but move Other to the end for bars and legends. */
export function sortCategoriesOtherLast<T extends { category: string }>(items: T[]): T[] {
    const other = items.filter((c) => c.category === "Other");
    const rest = items.filter((c) => c.category !== "Other");
    return [...rest, ...other];
}

export function categoryBarBackground(category: FileCategory): string {
    if (category === "Other") {
        return "repeating-linear-gradient(135deg, var(--cat-other) 0 4px, transparent 4px 7px)";
    }
    return getCategoryColor(category);
}

export type UsageLevel = "ok" | "warn" | "danger";

export function usageLevel(pct: number): UsageLevel {
    return pct >= 90 ? "danger" : pct >= 75 ? "warn" : "ok";
}

export const usageFill = (pct: number) => `var(--${usageLevel(pct)}-fill)`;

/** Growth is bad (red), shrinking is good (green), below 1 MB is neutral. */
export function deltaClass(delta: number): string {
    if (Math.abs(delta) < 1024 * 1024) return "text-text";
    return delta > 0 ? "text-danger" : "text-ok";
}

export function usageTextClass(pct: number): string {
    const level = usageLevel(pct);
    return level === "danger" ? "text-danger" : level === "warn" ? "text-warn" : "text-ok";
}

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
    return readVar(`--chart-${Math.min(Math.max(index, 0), RAMP_SIZE - 1) + 1}`, "#3F6EA3");
}

/** Dark neutral used to shade canvas fills (treemap depth); a token, never pure black. */
export function getShadeColor(): string {
    return readVar("--shade", "#0C0D0F");
}

/** Surface colour used as the canvas gap/outline between cells. */
export function getGapColor(): string {
    return readVar("--card", "#1C1C1C");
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
