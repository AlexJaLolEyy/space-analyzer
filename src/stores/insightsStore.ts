import { create } from "zustand";
import { useScanStore } from "./scanStore";

export interface DuplicateFile {
    name: string;
    path: string;
}

export interface DuplicateGroup {
    content_hash: string;
    size: number;
    files: DuplicateFile[];
    total_wasted: number;
    /** Quick mode: same size and sampled content, not byte-for-byte verified. */
    likely: boolean;
}

export interface DuplicateProgressPayload {
    phase: string;
    processed: number;
    total: number;
    bytes: number;
    bytes_total: number;
}

/** Results other pages produce that the Overview summarises. Cleared with every new scan. */
interface InsightsState {
    /** Duplicate groups from the last search; null until the Duplicates page ran one. */
    duplicateGroups: DuplicateGroup[] | null;
    setDuplicateGroups: (groups: DuplicateGroup[] | null) => void;
    /** Space wasted by duplicate files, once the Duplicates page ran a search. */
    duplicatesWasted: number | null;
    dupStatus: "idle" | "running";
    dupProgress: DuplicateProgressPayload | null;
    dupMode: "quick" | "deep";
    dupMinSize: number;
    setDupStatus: (s: "idle" | "running") => void;
    setDupProgress: (p: DuplicateProgressPayload | null) => void;
    setDupMode: (m: "quick" | "deep") => void;
    setDupMinSize: (n: number) => void;
}

const wasted = (g: DuplicateGroup[] | null) => (g ? g.reduce((a, x) => a + x.total_wasted, 0) : null);

export const useInsightsStore = create<InsightsState>()((set) => ({
    duplicateGroups: null,
    duplicatesWasted: null,
    setDuplicateGroups: (duplicateGroups) => set({ duplicateGroups, duplicatesWasted: wasted(duplicateGroups) }),
    dupStatus: "idle",
    dupProgress: null,
    dupMode: "quick",
    dupMinSize: 10 * 1024 ** 2,
    setDupStatus: (dupStatus) => set({ dupStatus }),
    setDupProgress: (dupProgress) => set({ dupProgress }),
    setDupMode: (dupMode) => set({ dupMode }),
    setDupMinSize: (dupMinSize) => set({ dupMinSize }),
}));

// a new scan makes old duplicate results meaningless
useScanStore.subscribe((s, prev) => {
    if (s.scanInfo !== prev.scanInfo || (!s.scanTree && prev.scanTree)) {
        useInsightsStore.getState().setDuplicateGroups(null);
    }
});
