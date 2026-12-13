import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./lab.css";

export type LabTone = "warm" | "cool" | "neutral" | "stone";
export type LabAccent = "neutral" | "blue";
export type LabMode = "light" | "dark";

/** A scoped theme cell. Tone, accent and mode classes sit on this wrapper, not on <html>. */
export function Sample({
    tone,
    accent,
    mode,
    label,
    children,
    className,
}: {
    tone: LabTone;
    accent: LabAccent;
    mode: LabMode;
    label: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <figure className="m-0 flex min-w-0 flex-col gap-1.5">
            <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
            <div
                className={cn(
                    "lab-scope rounded-lg border border-border overflow-hidden",
                    mode === "dark" ? "dark" : "lab-light",
                    `tone-${tone}`,
                    `accent-${accent}`,
                    className,
                )}
            >
                {children}
            </div>
        </figure>
    );
}

export function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <div>
                <h2 className="text-base font-semibold">{title}</h2>
                <p className="text-sm text-muted-foreground">{note}</p>
            </div>
            {children}
        </section>
    );
}
