const SAFE_EXT = [".tmp", ".log", ".cache", ".bak"];

export function fileMatchesSafeMode(name: string): boolean {
    const lower = name.toLowerCase();
    return SAFE_EXT.some((ext) => lower.endsWith(ext));
}

export const SAFE_EXT_LABEL = SAFE_EXT.join(", ");
