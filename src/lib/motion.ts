import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Transition, Variants } from "motion/react";
import { useScanStore } from "../stores/scanStore";

/**
 * Motion tokens. Mirrored as CSS variables in index.css (--dur-*, --ease-*).
 * No loops and no springs, except the nav indicator.
 */
export const DURATION = {
    /** press, hover, list swaps */
    instant: 0.1,
    fast: 0.15,
    /** elements appearing */
    base: 0.2,
    /** large surfaces */
    slow: 0.28,
    /** page changes */
    page: 0.22,
} as const;

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN = [0.4, 0, 1, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

/** Exits run at 0.75 of the enter duration, on EASE_IN. */
export const exitTransition = (enter: number): Transition => ({ duration: enter * 0.75, ease: EASE_IN });

/** The nav indicator is the only spring in the app. */
export const SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;

export const tInstant: Transition = { duration: DURATION.instant, ease: EASE_OUT };
export const tFast: Transition = { duration: DURATION.fast, ease: EASE_OUT };
export const tBase: Transition = { duration: DURATION.base, ease: EASE_OUT };
export const tPage: Transition = { duration: DURATION.page, ease: EASE_OUT };

/** Page changes: fade only, no movement. */
export const pageVariants: Variants = {
    initial: { opacity: 0.6 },
    animate: { opacity: 1, transition: tPage },
    exit: { opacity: 0, transition: exitTransition(DURATION.page) },
};

/** Rows that animate on first render, and how. Matches .row-enter in index.css. */
export const ENTRANCE_ROWS = 8;
const ENTRANCE_STAGGER_MS = 30;
/** Longest delay plus the 200 ms animation, with a margin. */
const ENTRANCE_LIVE_MS = ENTRANCE_ROWS * ENTRANCE_STAGGER_MS + 200 + 150;

/** Which scan each list last played its entrance for, so it plays once per list and scan. */
const played = new Map<string, unknown>();

/**
 * First-render list entrance. The first 8 rows fade in with a 30 ms stagger, once per list
 * and per scan. Sort, filter, search and folder changes do not replay it, and rows that
 * scroll into view later never get it. Reduced motion is handled in CSS.
 *
 * `ready` is true once real rows are on screen, not while a skeleton is showing.
 * Spread the result of `rowEntrance(index)` onto the row element.
 */
export function useRowEntrance(id: string, ready: boolean) {
    const scanTree = useScanStore((s) => s.scanTree);
    const decided = useRef<boolean | null>(null);
    if (ready && decided.current === null) {
        decided.current = played.get(id) !== scanTree;
        played.set(id, scanTree);
    }
    const [live, setLive] = useState(true);
    const active = decided.current === true && live;
    useEffect(() => {
        if (!active) return;
        const t = window.setTimeout(() => setLive(false), ENTRANCE_LIVE_MS);
        return () => window.clearTimeout(t);
    }, [active]);

    return (index: number): { className?: string; style?: CSSProperties } =>
        active && index < ENTRANCE_ROWS
            ? { className: "row-enter", style: { animationDelay: `${index * ENTRANCE_STAGGER_MS}ms` } }
            : {};
}
