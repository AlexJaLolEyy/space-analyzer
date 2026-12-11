import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "./ipc";
import { useScanStore } from "../stores/scanStore";

type CacheEntry = { data: unknown };

const cache = new Map<string, CacheEntry>();

function cacheKey(cmd: string, args: Record<string, unknown> | undefined, scanVersion: number, deltasVersion?: number): string {
    const dv = deltasVersion !== undefined ? `:dv${deltasVersion}` : "";
    return `${cmd}:${JSON.stringify(args ?? {})}:sv${scanVersion}${dv}`;
}

export function invalidateCache(cmdPrefix?: string) {
    if (!cmdPrefix) {
        cache.clear();
        return;
    }
    for (const key of [...cache.keys()]) {
        if (key.startsWith(`${cmdPrefix}:`)) cache.delete(key);
    }
}

export function useCachedInvoke<T>(
    cmd: string,
    args?: Record<string, unknown>,
    opts?: { enabled?: boolean; deltasVersion?: number }
) {
    const scanVersion = useScanStore((s) => s.scanVersion);
    const enabled = opts?.enabled ?? true;
    const argsKey = JSON.stringify(args ?? {});
    const key = cacheKey(cmd, args, scanVersion, opts?.deltasVersion);
    const argsRef = useRef(args);
    argsRef.current = args;

    const [data, setData] = useState<T | null>(() => {
        const hit = cache.get(key);
        return hit ? (hit.data as T) : null;
    });
    const [loading, setLoading] = useState(enabled && !cache.has(key));
    const [error, setError] = useState<unknown>(null);
    const seq = useRef(0);

    const reload = useCallback(async () => {
        const mySeq = ++seq.current;
        setLoading(true);
        setError(null);
        try {
            const result = await invoke<T>(cmd, argsRef.current);
            if (mySeq !== seq.current) return result;
            cache.set(key, { data: result });
            setData(result);
            return result;
        } catch (e) {
            if (mySeq === seq.current) setError(e);
            throw e;
        } finally {
            if (mySeq === seq.current) setLoading(false);
        }
    }, [cmd, key]);

    useEffect(() => {
        if (!enabled) {
            setLoading(false);
            return;
        }
        const hit = cache.get(key);
        if (hit) {
            setData(hit.data as T);
            setLoading(false);
            setError(null);
            return;
        }
        setData(null);
        let cancelled = false;
        setLoading(true);
        const mySeq = ++seq.current;
        void invoke<T>(cmd, argsRef.current)
            .then((result) => {
                if (cancelled || mySeq !== seq.current) return;
                cache.set(key, { data: result });
                setData(result);
                setError(null);
            })
            .catch((e) => {
                if (cancelled || mySeq !== seq.current) return;
                setError(e);
            })
            .finally(() => {
                if (!cancelled && mySeq === seq.current) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [cmd, argsKey, key, enabled]);

    return { data, loading, error, reload };
}