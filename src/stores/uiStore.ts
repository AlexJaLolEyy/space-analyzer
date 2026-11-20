import { create } from "zustand";

export type Page = "overview" | "explore" | "largest" | "duplicates" | "cleanup";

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
    changedOnDisk: { count: number; dirs: string[] } | null;
    setChangedOnDisk: (v: { count: number; dirs: string[] } | null) => void;
    /** The page shown next to the sidebar. */
    page: Page;
    setPage: (page: Page) => void;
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
    setPage: (page) => set({ page }),
    sidebarCollapsed: false,
    setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
}));
