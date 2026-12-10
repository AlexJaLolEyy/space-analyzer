import { useLayoutEffect } from "react";
import { endNav } from "../../lib/perf";
import type { Page } from "../../stores/uiStore";

export function NavTimer({ page }: { page: Page }) {
    useLayoutEffect(() => {
        const id = requestAnimationFrame(() => {
            requestAnimationFrame(() => endNav(page));
        });
        return () => cancelAnimationFrame(id);
    }, [page]);
    return null;
}