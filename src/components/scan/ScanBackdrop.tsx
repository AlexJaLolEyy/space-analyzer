import { memo, useMemo } from "react";

const COLS = 14;
const ROWS = 8;
const COUNT = COLS * ROWS;

function shuffleIndices(seed: number, n: number): number[] {
    const idx = Array.from({ length: n }, (_, i) => i);
    let s = seed;
    for (let i = n - 1; i > 0; i--) {
        s = (s * 1103515245 + 12345) >>> 0;
        const j = s % (i + 1);
        [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
}

const RANK = shuffleIndices(42, COUNT);

interface ScanBackdropProps {
    /** 0–100 when known; null while indeterminate. */
    pct: number | null;
}

export const ScanBackdrop = memo(function ScanBackdrop({ pct }: ScanBackdropProps) {
    const litCount = useMemo(() => {
        if (pct === null || pct <= 0) return 0;
        return Math.floor((pct / 100) * COUNT);
    }, [pct]);

    const blocks = useMemo(
        () =>
            Array.from({ length: COUNT }, (_, i) => ({
                key: i,
                rank: RANK[i] ?? i,
            })),
        []
    );

    return (
        <div
            className="absolute inset-0 -z-0 pointer-events-none overflow-hidden"
            style={{
                maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
                WebkitMaskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
            }}
            aria-hidden
        >
            <div
                className="scan-backdrop-grid grid h-full w-full gap-1.5 p-6"
                style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
            >
                {blocks.map(({ key, rank }) => {
                    const lit = pct !== null && rank < litCount;
                    return (
                        <div
                            key={key}
                            className="rounded-md bg-accent"
                            style={{
                                opacity: lit ? 0.14 : 0.04,
                                transition: "opacity 600ms var(--ease)",
                                animation:
                                    pct === null
                                        ? "scan-backdrop-pulse 3s ease-in-out infinite"
                                        : undefined,
                                animationDelay: pct === null ? `${(rank % 12) * 0.12}s` : undefined,
                            }}
                        />
                    );
                })}
            </div>
            <style>{`
                @keyframes scan-backdrop-pulse {
                    0%, 100% { opacity: 0.04; }
                    50% { opacity: 0.12; }
                }
                @media (prefers-reduced-motion: reduce) {
                    .scan-backdrop-grid > div { animation: none !important; }
                }
                .reduce-motion .scan-backdrop-grid > div { animation: none !important; }
            `}</style>
        </div>
    );
});