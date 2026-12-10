import { invoke as tauriInvoke, type InvokeArgs } from "@tauri-apps/api/core";
import { perfEnabled, recordIpc } from "./perf";

export async function invoke<T>(cmd: string, args?: InvokeArgs): Promise<T> {
    if (!perfEnabled()) return tauriInvoke<T>(cmd, args);
    const t0 = performance.now();
    try {
        return await tauriInvoke<T>(cmd, args);
    } finally {
        recordIpc(cmd, performance.now() - t0);
    }
}