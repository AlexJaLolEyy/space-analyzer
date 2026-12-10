import { listen } from "@tauri-apps/api/event";
import { invoke } from "./ipc";
import { useInsightsStore, type DuplicateGroup, type DuplicateProgressPayload } from "../stores/insightsStore";

let running = false;

export async function runDuplicateScan(mode: "quick" | "deep", minSize: number) {
    if (running) return;
    running = true;
    const store = useInsightsStore.getState();
    store.setDupStatus("running");
    store.setDupProgress(null);
    store.setDupMode(mode);
    store.setDupMinSize(minSize);
    store.setDuplicateGroups([]);

    let unlisten: (() => void) | undefined;
    let unlistenGroups: (() => void) | undefined;
    try {
        unlisten = await listen<DuplicateProgressPayload>("duplicate-progress", (e) => {
            useInsightsStore.getState().setDupProgress(e.payload);
        });
        unlistenGroups = await listen<DuplicateGroup[]>("duplicate-groups", (e) => {
            const cur = useInsightsStore.getState().duplicateGroups ?? [];
            useInsightsStore
                .getState()
                .setDuplicateGroups([...cur, ...e.payload].sort((a, b) => b.total_wasted - a.total_wasted));
        });
        const quickScan = mode === "quick";
        const res = await invoke<DuplicateGroup[]>("find_duplicates", { quickScan, minSize });
        useInsightsStore.getState().setDuplicateGroups(res);
    } catch (err) {
        const partial = useInsightsStore.getState().duplicateGroups;
        useInsightsStore.getState().setDuplicateGroups(partial?.length ? partial : null);
        throw err;
    } finally {
        unlisten?.();
        unlistenGroups?.();
        running = false;
        useInsightsStore.getState().setDupStatus("idle");
        useInsightsStore.getState().setDupProgress(null);
    }
}

export function cancelDuplicateScan() {
    void invoke("cancel_duplicate_scan").catch(() => {});
}