import type { Transition, Variants } from "framer-motion";

/** Shared motion values. No springs that overshoot. */
export const EASE = [0.2, 0, 0, 1] as const;

export const DURATION = {
    /** hover and press */
    fast: 0.12,
    /** elements appearing */
    base: 0.2,
    /** page changes */
    page: 0.26,
    /** page exit */
    pageExit: 0.14,
} as const;

export const tFast: Transition = { duration: DURATION.fast, ease: EASE };
export const tBase: Transition = { duration: DURATION.base, ease: EASE };
export const tPage: Transition = { duration: DURATION.page, ease: EASE };

/** Fade and slide used for page changes. */
export const pageVariants: Variants = {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0, transition: tPage },
    exit: { opacity: 0, y: -4, transition: { duration: DURATION.pageExit, ease: EASE } },
};

/** Fade used for popovers, menus and modals. */
export const popVariants: Variants = {
    initial: { opacity: 0, scale: 0.98 },
    animate: { opacity: 1, scale: 1, transition: tBase },
    exit: { opacity: 0, scale: 0.98, transition: { duration: DURATION.fast, ease: EASE } },
};
