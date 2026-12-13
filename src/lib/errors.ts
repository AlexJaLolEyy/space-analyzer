/** Turns a backend error (string, Error, or `{ kind, message, path }`) into readable text. */
export function errorMessage(err: unknown): string {
    if (err instanceof Error) return err.message;
    if (typeof err === "string") return err;
    if (typeof err === "object" && err !== null) {
        const e = err as { message?: unknown; kind?: unknown; path?: unknown };
        if (typeof e.message === "string" && e.message) return e.message;
        if (e.kind === "not_found" && typeof e.path === "string") return `File not found: ${e.path}`;
        if (e.kind === "permission_denied" && typeof e.path === "string") return `Permission denied: ${e.path}`;
        if (typeof e.kind === "string") return e.kind;
        try {
            return JSON.stringify(err);
        } catch {
            /* fall through */
        }
    }
    return String(err);
}
