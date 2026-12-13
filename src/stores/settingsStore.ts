import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "light" | "dark" | "system";
/** Warm is the default; Stone is light only (its dark theme uses the Warm dark ladder). */
export type BaseTone = "warm" | "cool" | "neutral" | "stone";
export type AccentColor = "neutral" | "blue" | "ocean" | "forest" | "teal" | "wine" | "pink" | "violet";
/** windows: 1024-based but labelled KB/MB/GB like Explorer. decimal: 1000-based. binary: KiB/MiB/GiB. */
export type SizeUnit = "windows" | "decimal" | "binary";
/** What the middle Explore pane draws; the folder tree and the table are always shown. */
export type ViewMode = "treemap" | "pie" | "bar";
export type SizeMode = "logical" | "disk";
export type ChartColors = "ranked" | "category";

/** Resizable columns of the file table (Name takes the remaining width). */
export type ListColumnKey = "size" | "share" | "items" | "change" | "modified" | "type";
export const LIST_COLUMN_DEFAULTS: Record<ListColumnKey, number> = {
    size: 104,
    share: 72,
    items: 72,
    change: 88,
    modified: 96,
    type: 88,
};
export const LIST_COLUMN_MIN = 48;

interface SettingsState {
    theme: Theme;
    baseTone: BaseTone;
    accentColor: AccentColor;
    reduceTransparency: boolean;
    reduceMotion: boolean;
    /** Windows 11 Mica backdrop on the window chrome. */
    mica: boolean;
    sizeUnit: SizeUnit;
    /** Show logical size or size on disk (allocated clusters). */
    sizeMode: SizeMode;
    chartColors: ChartColors;
    defaultViewMode: ViewMode;
    excludedPaths: string[];
    skipElevationPrompt: boolean;
    /** Keep a file watcher on folder scans (drive roots are off unless toggled per scan). */
    liveUpdates: boolean;
    onboardingDone: boolean;
    turboBannerDismissed: boolean;
    /** Saved widths of the file table columns, in px. */
    listColumnWidths: Record<ListColumnKey, number>;
    setListColumnWidth: (key: ListColumnKey, width: number | null) => void;
    setTheme: (theme: Theme) => void;
    setBaseTone: (tone: BaseTone) => void;
    setAccentColor: (color: AccentColor) => void;
    setReduceTransparency: (v: boolean) => void;
    setReduceMotion: (v: boolean) => void;
    setMica: (v: boolean) => void;
    setSizeUnit: (unit: SizeUnit) => void;
    setSizeMode: (mode: SizeMode) => void;
    setChartColors: (mode: ChartColors) => void;
    setDefaultViewMode: (mode: ViewMode) => void;
    addExcludedPath: (path: string) => void;
    removeExcludedPath: (path: string) => void;
    setSkipElevationPrompt: (v: boolean) => void;
    setLiveUpdates: (v: boolean) => void;
    setOnboardingDone: (v: boolean) => void;
    setTurboBannerDismissed: (v: boolean) => void;
}

const OLD_DEFAULT_EXCLUDES = ["$Recycle.Bin", "System Volume Information", "pagefile.sys", "hiberfil.sys"];
const LEGACY_THEME_KEY = "space-analyzer-theme";

function initialTheme(): Theme {
    try {
        const t = localStorage.getItem(LEGACY_THEME_KEY);
        if (t === "light" || t === "dark" || t === "system") return t;
    } catch {
        /* storage unavailable */
    }
    return "system";
}

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            theme: initialTheme(),
            baseTone: "warm",
            accentColor: "neutral",
            reduceTransparency: false,
            reduceMotion: false,
            mica: false,
            sizeUnit: "windows",
            sizeMode: "logical",
            chartColors: "ranked",
            defaultViewMode: "treemap",
            excludedPaths: [],
            skipElevationPrompt: false,
            liveUpdates: true,
            onboardingDone: false,
            turboBannerDismissed: false,
            listColumnWidths: { ...LIST_COLUMN_DEFAULTS },
            setListColumnWidth: (key, width) =>
                set((state) => ({
                    listColumnWidths: {
                        ...state.listColumnWidths,
                        [key]: width === null ? LIST_COLUMN_DEFAULTS[key] : Math.max(LIST_COLUMN_MIN, Math.round(width)),
                    },
                })),
            setTheme: (theme) => set({ theme }),
            setBaseTone: (baseTone) => set({ baseTone }),
            setAccentColor: (accentColor) => set({ accentColor }),
            setReduceTransparency: (reduceTransparency) => set({ reduceTransparency }),
            setReduceMotion: (reduceMotion) => set({ reduceMotion }),
            setMica: (mica) => set({ mica }),
            setSizeUnit: (sizeUnit) => set({ sizeUnit }),
            setSizeMode: (sizeMode) => set({ sizeMode }),
            setChartColors: (chartColors) => set({ chartColors }),
            setDefaultViewMode: (defaultViewMode) => set({ defaultViewMode }),
            addExcludedPath: (path) => set((state) => ({ excludedPaths: [...state.excludedPaths, path] })),
            removeExcludedPath: (path) => set((state) => ({ excludedPaths: state.excludedPaths.filter((p) => p !== path) })),
            setSkipElevationPrompt: (skipElevationPrompt) => set({ skipElevationPrompt }),
            setLiveUpdates: (liveUpdates) => set({ liveUpdates }),
            setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
            setTurboBannerDismissed: (turboBannerDismissed) => set({ turboBannerDismissed }),
        }),
        {
            name: "space-analyzer-settings",
            version: 5,
            // new fields (listColumnWidths) take their defaults; a stored partial map is filled in on load
            merge: (persisted, current) => {
                const p = (persisted ?? {}) as Partial<SettingsState>;
                return { ...current, ...p, listColumnWidths: { ...LIST_COLUMN_DEFAULTS, ...(p.listColumnWidths ?? {}) } };
            },
            migrate: (persisted, version) => {
                const s = (persisted ?? {}) as Record<string, unknown>;
                if (version < 1) {
                    // the old defaults hid pagefile.sys / hiberfil.sys, which are real space users
                    const ex = s.excludedPaths as string[] | undefined;
                    if (ex && ex.length === OLD_DEFAULT_EXCLUDES.length && ex.every((p, i) => p === OLD_DEFAULT_EXCLUDES[i])) {
                        s.excludedPaths = [];
                    }
                    if (s.defaultViewMode === "sunburst") s.defaultViewMode = "list";
                }
                if (version < 5 && (s.defaultViewMode === "list" || s.defaultViewMode === undefined)) {
                    // Explore always shows the table now; the middle pane defaults to the treemap
                    s.defaultViewMode = "treemap";
                }
                if (version < 2) {
                    // "binary" used to mean Explorer-style sizes (1024 with KB/MB/GB labels)
                    if (s.sizeUnit === "binary" || s.sizeUnit === undefined) s.sizeUnit = "windows";
                    const legacyAccent: Record<string, string> = {
                        blue: "steel",
                        purple: "iris",
                        emerald: "sage",
                        amber: "sand",
                        rose: "clay",
                    };
                    s.accentColor = legacyAccent[String(s.accentColor)] ?? "steel";
                    s.theme = initialTheme();
                    // existing users skip the first-run setup
                    s.onboardingDone = true;
                }
                if (version < 3) {
                    const accentMap: Record<string, string> = {
                        steel: "blue",
                        sage: "green",
                        sand: "amber",
                        clay: "amber",
                        iris: "violet",
                    };
                    const cur = String(s.accentColor ?? "");
                    const mapped = accentMap[cur];
                    if (mapped) s.accentColor = mapped;
                    else if (!["blue", "green", "amber", "violet"].includes(cur)) s.accentColor = "blue";
                    const tone = String(s.baseTone ?? "");
                    if (!["graphite", "slate", "carbon"].includes(tone)) s.baseTone = "graphite";
                }
                if (version < 4) {
                    // New tone and accent sets: everyone moves to the new defaults once, then their pick sticks.
                    s.baseTone = "warm";
                    const accentMap: Record<string, AccentColor> = {
                        blue: "neutral",
                        green: "forest",
                        amber: "neutral",
                        violet: "violet",
                    };
                    s.accentColor = accentMap[String(s.accentColor)] ?? "neutral";
                }
                return s as unknown as SettingsState;
            },
        }
    )
);
