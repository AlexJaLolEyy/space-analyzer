import { X } from "lucide-react";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DrillTreemap, SelectionTreemap } from "./MiniTreemap";
import { MiniTable } from "./MiniTable";
import { Sample, Section, type LabAccent, type LabMode, type LabTone } from "./Sample";

/*
  Dev-only design lab (Ctrl+Shift+L). Every option is a scoped wrapper (tone, accent and mode
  classes, see lab.css) or a prop/token override, so a pick is a one-line change in the app.
  Record picks in DECISIONS.md before building them.
*/

const TONES: { tone: LabTone; label: string; dark: boolean }[] = [
    { tone: "warm", label: "Warm B (default)", dark: true },
    { tone: "cool", label: "Cool (brief)", dark: true },
    { tone: "neutral", label: "Neutral A", dark: true },
    { tone: "stone", label: "Stone D", dark: false },
];

const MODES: LabMode[] = ["light", "dark"];

function ToneCard() {
    return (
        <div>
            <div className="flex items-center justify-between border-b border-border bg-shell px-3 py-2">
                <span className="text-xs font-medium">Space Analyzer</span>
                <Badge variant="brand">Scanned</Badge>
            </div>
            <div className="flex gap-2 p-3">
                <Button size="sm">Delete</Button>
                <Button size="sm" variant="secondary">Export</Button>
                <Button size="sm" variant="ghost">Rescan</Button>
            </div>
            <MiniTable rows={3} selected={[0]} focused={-1} />
            <div className="flex gap-2 p-3 pt-1 text-xs">
                <Badge variant="ok">Safe</Badge>
                <Badge variant="warn">Large</Badge>
                <Badge variant="destructive">Protected</Badge>
            </div>
        </div>
    );
}

/** Title bar, sidebar stub and content, either filling the window or inset on the shell. */
function MockFrame({ inset }: { inset: boolean }) {
    const body: CSSProperties = inset
        ? {
              borderRadius: "var(--radius-xl, 14px)",
              boxShadow: "0 0 0 1px var(--border), 0 1px 3px hsl(220 14% 8% / 0.10)",
              margin: 8,
          }
        : { borderTop: "1px solid var(--border)" };
    return (
        <div className="flex h-56 flex-col" style={{ background: "var(--shell)" }}>
            <div className="flex h-7 shrink-0 items-center px-3 text-[11px] text-text-muted">Space Analyzer</div>
            <div className="flex min-h-0 flex-1">
                <div className="flex w-28 shrink-0 flex-col gap-1 p-2 text-xs text-text-muted">
                    <span className="rounded-sm bg-brand-soft px-2 py-1 text-foreground">Explore</span>
                    <span className="px-2 py-1">Overview</span>
                    <span className="px-2 py-1">Largest</span>
                </div>
                <div className="min-w-0 flex-1 overflow-hidden" style={{ background: "var(--background)", ...body }}>
                    <MiniTable rows={4} selected={[1]} focused={1} />
                </div>
            </div>
        </div>
    );
}

function InputRow({ border }: { border: string }) {
    return (
        <div className="flex flex-col gap-3 p-3">
            <input
                readOnly
                value="C:\Users\alex\Videos"
                className="h-8 rounded-md bg-card px-2.5 text-sm outline-none"
                style={{ border: `1px solid ${border}` }}
            />
            <input
                readOnly
                placeholder="Filter by name"
                className="h-8 rounded-md bg-card px-2.5 text-sm outline-none placeholder:text-text-subtle"
                style={{ border: `1px solid ${border}` }}
            />
        </div>
    );
}

function Grid({ cols, children }: { cols: number; children: ReactNode }) {
    return (
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {children}
        </div>
    );
}

export default function LabPage({ onClose }: { onClose: () => void }) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            e.stopImmediatePropagation();
            onClose();
        };
        // capture phase, so the app's own Esc handler (go up a folder) never sees it
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-[200] flex flex-col bg-background text-foreground">
            <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-5">
                <div className="flex items-baseline gap-3">
                    <h1 className="text-sm font-semibold">Design lab</h1>
                    <span className="text-xs text-muted-foreground">
                        Dev only. Ctrl+Shift+L or Esc to close. Picks go in DECISIONS.md.
                    </span>
                </div>
                <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Close lab">
                    <X size={16} />
                </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex max-w-[1400px] flex-col gap-10 px-6 py-6">
                    <Section
                        title="Light and dark tone"
                        note="Warm B is the default. Cool is the brief's blue-grey, Neutral A and Stone D are the DEFAULTS alternatives. Stone has no dark ladder and falls back to Warm."
                    >
                        <Grid cols={4}>
                            {TONES.map((t) => (
                                <Sample key={`l-${t.tone}`} tone={t.tone} accent="neutral" mode="light" label={`${t.label}, light`}>
                                    <ToneCard />
                                </Sample>
                            ))}
                            {TONES.map((t) =>
                                t.dark ? (
                                    <Sample key={`d-${t.tone}`} tone={t.tone} accent="neutral" mode="dark" label={`${t.label}, dark`}>
                                        <ToneCard />
                                    </Sample>
                                ) : (
                                    <div key={`d-${t.tone}`} className="flex items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                                        Stone is light only
                                    </div>
                                ),
                            )}
                        </Grid>
                    </Section>

                    <Section
                        title="Accent"
                        note="Neutral is the default. Check that the selected row, the focus ring and the treemap outline stay easy to see; switch to blue if they do not."
                    >
                        <Grid cols={2}>
                            {(["neutral", "blue"] as LabAccent[]).flatMap((a) =>
                                MODES.map((m) => (
                                    <Sample key={`${a}-${m}`} tone="warm" accent={a} mode={m} label={`${a === "neutral" ? "Neutral (default)" : "Blue (brief)"}, ${m}`}>
                                        <MiniTable rows={4} selected={[1, 2]} focused={2} />
                                        <SelectionTreemap />
                                    </Sample>
                                )),
                            )}
                        </Grid>
                    </Section>

                    <Section
                        title="App frame"
                        note="Flush is the default and is being tried. Inset leaves an 8 px gap of shell colour around a rounded content frame."
                    >
                        <Grid cols={2}>
                            {MODES.flatMap((m) => [
                                <Sample key={`f-${m}`} tone="warm" accent="neutral" mode={m} label={`Flush (default), ${m}`}>
                                    <MockFrame inset={false} />
                                </Sample>,
                                <Sample key={`i-${m}`} tone="warm" accent="neutral" mode={m} label={`Inset 8 px, ${m}`}>
                                    <MockFrame inset />
                                </Sample>,
                            ])}
                        </Grid>
                    </Section>

                    <Section
                        title="Treemap drill-down"
                        note="Click a folder to drill in, Up to go back. Zoom grows the clicked cell to fill the map over 180 ms; crossfade swaps the map over 150 ms."
                    >
                        <Grid cols={2}>
                            <Sample tone="warm" accent="neutral" mode="light" label="Zoom, 180 ms">
                                <DrillTreemap style="zoom" />
                            </Sample>
                            <Sample tone="warm" accent="neutral" mode="light" label="Crossfade, 150 ms">
                                <DrillTreemap style="fade" />
                            </Sample>
                        </Grid>
                    </Section>

                    <Section
                        title="Size bar in the table"
                        note="Behind the text is a soft fill across the row. Under the text is the thin 2 px bar the list has today."
                    >
                        <Grid cols={2}>
                            {MODES.flatMap((m) => [
                                <Sample key={`b-${m}`} tone="warm" accent="neutral" mode={m} label={`Behind the text, ${m}`}>
                                    <MiniTable sizeBar="behind" rows={5} />
                                </Sample>,
                                <Sample key={`u-${m}`} tone="warm" accent="neutral" mode={m} label={`Thin bar under, ${m}`}>
                                    <MiniTable sizeBar="under" rows={5} />
                                </Sample>,
                            ])}
                        </Grid>
                    </Section>

                    <Section
                        title="Input border contrast (open)"
                        note="Open question: how visible should an input's border be at rest? Compares the soft border token, the strong border token and a 40% foreground mix."
                    >
                        <Grid cols={3}>
                            {MODES.flatMap((m) => [
                                <Sample key={`ib1-${m}`} tone="warm" accent="neutral" mode={m} label={`--border, ${m}`}>
                                    <InputRow border="var(--border)" />
                                </Sample>,
                                <Sample key={`ib2-${m}`} tone="warm" accent="neutral" mode={m} label={`--border-strong, ${m}`}>
                                    <InputRow border="var(--border-strong)" />
                                </Sample>,
                                <Sample key={`ib3-${m}`} tone="warm" accent="neutral" mode={m} label={`40% foreground, ${m}`}>
                                    <InputRow border="color-mix(in srgb, var(--foreground) 40%, transparent)" />
                                </Sample>,
                            ])}
                        </Grid>
                    </Section>
                </div>
            </div>
        </div>
    );
}
