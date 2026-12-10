import { create } from "zustand";
import { markNav } from "../lib/perf";

export type Page = "overview" | "explore" | "types" | "largest" | "duplicates" | "apps" | "cleanup";

interface UiState {
    isElevated: boolean | null;
    setIsElevated: (v: boolean | null) => void;
    showElevationDialog: boolean;
    setShowElevationDialog: (v: boolean) => void;
    showSettings: boolean;
    setShowSettings: (v: boolean) => void;
    showExport: boolean;
    setShowExport: (v: boolean) => void;
    /** Reported by the live watcher: the disk no longer matches the loaded scan. */
    changedOnDisk: { count: number; bytes: number; dirs: string[] } | null;
    setChangedOnDisk: (v: { count: number; bytes: number; dirs: string[] } | null) => void;
    /** The page shown next to the sidebar. */
    page: Page;
    setPage: (page: Page) => void;
    /** Category preselected when the File Types page opens (set by Overview links). */
    typesCategory: string | null;
    setTypesCategory: (c: string | null) => void;
    sidebarCollapsed: boolean;
    setSidebarCollapsed: (v: boolean) => void;
    toggleSidebar: () => void;
}

export const useUiStore = create<UiState>()((set) => ({
    isElevated: null,
    setIsElevated: (isElevated) => set({ isElevated }),
    showElevationDialog: false,
    setShowElevationDialog: (showElevationDialog) => set({ showElevationDialog }),
    showSettings: false,
    setShowSettings: (showSettings) => set({ showSettings }),
    showExport: false,
    setShowExport: (showExport) => set({ showExport }),
    changedOnDisk: null,
    setChangedOnDisk: (changedOnDisk) => set({ changedOnDisk }),
    page: "overview",
    setPage: (page) => {
        markNav(page);
        set({ page });
    },
    typesCategory: null,
    setTypesCategory: (typesCategory) => set({ typesCategory }),
    sidebarCollapsed: false,
    setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
}));
