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

// Static fallbacks: light-theme sRGB of the --data-* slots. Categories share 8 slots (see index.css);
// the label and icon, not the colour alone, tell categories apart.
const FALLBACK_COLORS: Record<FileCategory, string> = {
    Video: "#9f66c5",
    Image: "#4b916e",
    Audio: "#8d5907",
    Document: "#1f55a6",
    Archive: "#a57c00",
    Code: "#007a89",
    System: "#7a474a",
    Executable: "#7a474a",
    Database: "#007a89",
    Font: "#1f55a6",
    Game: "#7c8186",
    DiskImage: "#a57c00",
    Other: "#7c8186",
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
    inkCache.clear();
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

/** Usage bar fill: neutral foreground at 40% below 90%, warning colour from 90%. Never red. */
export const usageFill = (pct: number) =>
    pct >= 90 ? "var(--warn-fill)" : "color-mix(in srgb, var(--foreground) 40%, transparent)";

/** Growth is bad (red), shrinking is good (green), below 1 MB is neutral. */
export function deltaClass(delta: number): string {
    if (Math.abs(delta) < 1024 * 1024) return "text-text";
    return delta > 0 ? "text-danger" : "text-ok";
}

export function usageTextClass(pct: number): string {
    const level = usageLevel(pct);
    return level === "danger" ? "text-danger" : level === "warn" ? "text-warn" : "text-ok";
}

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

const RAMP_SIZE = 8;

/** Ranked ramp from the accent: index 0 is the largest item, later items fade. */
export function getRankedColor(index: number): string {
    return readVar(`--chart-${Math.min(Math.max(index, 0), RAMP_SIZE - 1) + 1}`, "#1f55a6");
}

/** Dark neutral used to shade canvas fills (treemap depth); a token, never pure black. */
export function getShadeColor(): string {
    return readVar("--treemap-shade", "#0C0D0F");
}

/** Band drawn over a treemap folder's header strip. */
export function getHeaderColor(): string {
    return readVar("--treemap-header", "rgba(12, 13, 15, 0.28)");
}

/** Gap colour between treemap cells: the page background, so cells read as separate tiles. */
export function getGapColor(): string {
    return readVar("--background", "#F9F8F6");
}

/** Resolved --font-sans stack, for canvas text. */
export function getFontSans(): string {
    return readVar("--font-sans", "system-ui, sans-serif");
}

/** Any CSS colour token, resolved and cached. */
export function getToken(name: string, fallback: string): string {
    return readVar(name, fallback);
}

let probe: CanvasRenderingContext2D | null = null;
const inkCache = new Map<string, string>();

function srgbOf(layers: { color: string; alpha: number }[]): [number, number, number] {
    if (!probe) {
        const c = document.createElement("canvas");
        c.width = c.height = 1;
        probe = c.getContext("2d", { willReadFrequently: true });
    }
    if (!probe) return [128, 128, 128];
    probe.clearRect(0, 0, 1, 1);
    for (const l of layers) {
        probe.globalAlpha = l.alpha;
        probe.fillStyle = l.color;
        probe.fillRect(0, 0, 1, 1);
    }
    probe.globalAlpha = 1;
    const d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
}

const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = ([r, g, b]: [number, number, number]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

/**
 * Label colour for a fill built from layers (base colour, then shade or header bands on top).
 * Picks --data-paper or --data-ink, whichever has the higher contrast on the composited fill, and caches it.
 */
export function getInkFor(layers: { color: string; alpha: number }[]): string {
    if (typeof document === "undefined") return "#101214";
    const key = layers.map((l) => `${l.color}@${l.alpha}`).join("|");
    const hit = inkCache.get(key);
    if (hit) return hit;
    const paper = readVar("--data-paper", "#F5F6F8");
    const ink = readVar("--data-ink", "#101214");
    const bg = lum(srgbOf(layers));
    const contrast = (c: string) => {
        const l = lum(srgbOf([{ color: c, alpha: 1 }]));
        return (Math.max(bg, l) + 0.05) / (Math.min(bg, l) + 0.05);
    };
    const pick = contrast(paper) >= contrast(ink) ? paper : ink;
    inkCache.set(key, pick);
    return pick;
}

/** Grouped small items ("N more items"): the faint text token, never the accent ramp. */
export function getRestColor(): string {
    return "var(--faint)";
}

/**
 * Neutral folder step for pie and bar charts: a point between --default and --border-strong.
 * Index spreads neighbouring folders apart without any accent hue.
 */
export function getNeutralStep(index: number): string {
    const steps = [30, 55, 15, 70, 40, 85, 25];
    const t = steps[Math.abs(index) % steps.length];
    return `color-mix(in srgb, var(--border-strong) ${t}%, var(--default))`;
}

/**
 * Colour for a chart item. Files take their category colour; folders take a neutral step.
 * The accent ramp (--chart-*) is not used here, apart from the first bar, which the bar view sets itself.
 */
export function getItemColor(item: { is_dir: boolean; category: FileCategory }, index: number): string {
    if (item.is_dir) return getNeutralStep(index);
    return getCategoryColor(item.category);
}
