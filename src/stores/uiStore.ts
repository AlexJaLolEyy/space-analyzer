import { create } from "zustand";
import { persist } from "zustand/middleware";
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
    /** Explore pane widths, in px. `listWidth` null means 45% of the pane row. */
    treeWidth: number;
    setTreeWidth: (w: number) => void;
    listWidth: number | null;
    setListWidth: (w: number | null) => void;
    /** Folder tree toggle, used when the window is narrower than 1280 px. */
    treeOpen: boolean;
    setTreeOpen: (v: boolean) => void;
}

export const TREE_WIDTH_DEFAULT = 240;

export const useUiStore = create<UiState>()(
    persist(
        (set) => ({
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
        treeWidth: TREE_WIDTH_DEFAULT,
        setTreeWidth: (treeWidth) => set({ treeWidth }),
        listWidth: null,
        setListWidth: (listWidth) => set({ listWidth }),
        treeOpen: false,
        setTreeOpen: (treeOpen) => set({ treeOpen }),
    }),
        {
            name: "space-analyzer-ui",
            partialize: (s) => ({ treeWidth: s.treeWidth, listWidth: s.listWidth }),
        }
    )
);
