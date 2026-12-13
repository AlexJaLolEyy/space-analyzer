import { invoke } from "../../lib/ipc";
import { motion } from "motion/react";
import { CalendarClock, FolderX, Info, Palette, Plus, Plug, Ruler, ScanLine, Trash2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { formatBytes } from "../../lib/format";
import { popVariants } from "../../lib/motion";
import { cn } from "../../lib/utils";
import {
    useSettingsStore,
    type AccentColor,
    type BaseTone,
    type SizeUnit,
    type Theme,
} from "../../stores/settingsStore";
import { useToastStore } from "../../stores/toastStore";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { ScheduleSection } from "./ScheduleSection";

interface SettingsPanelProps {
    onClose: () => void;
}

export const ACCENT_OPTIONS: { id: AccentColor; label: string; color: string }[] = [
    { id: "blue", label: "Blue", color: "hsl(214, 72%, 46%)" },
    { id: "green", label: "Green", color: "hsl(152, 55%, 34%)" },
    { id: "amber", label: "Amber", color: "hsl(34, 85%, 42%)" },
    { id: "violet", label: "Violet", color: "hsl(258, 55%, 54%)" },
];

export const TONE_OPTIONS: { id: BaseTone; label: string; dark: string[]; light: string[] }[] = [
    { id: "graphite", label: "Graphite", dark: ["#141416", "#1c1c1f", "#26262a"], light: ["#f4f4f5", "#ffffff", "#ececee"] },
    { id: "slate", label: "Slate", dark: ["#111418", "#181c22", "#222830"], light: ["#f1f3f6", "#ffffff", "#e8ebf0"] },
    { id: "carbon", label: "Carbon", dark: ["#0a0a0b", "#111113", "#1a1a1d"], light: ["#e2e2e5", "#efeff1", "#d9d9dd"] },
];

const UNIT_OPTIONS: { id: SizeUnit; label: string; hint: string }[] = [
    { id: "windows", label: "Windows", hint: "1 KB = 1024 B, like Explorer" },
    { id: "decimal", label: "Decimal (SI)", hint: "1 kB = 1000 B" },
    { id: "binary", label: "Binary (IEC)", hint: "1 KiB = 1024 B" },
];

const TABS = [
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "units", label: "Units and display", icon: Ruler },
    { id: "scanning", label: "Scanning", icon: ScanLine },
    { id: "exclusions", label: "Exclusions", icon: FolderX },
    { id: "integration", label: "Integration", icon: Plug },
    { id: "schedule", label: "Schedule", icon: CalendarClock },
    { id: "about", label: "About", icon: Info },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** One settings row: label and description on the left, control on the right. */
export function SettingRow({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-6 py-3 border-b border-border last:border-0">
            <div className="min-w-0">
                <p className="text-sm font-medium">{title}</p>
                {hint && <p className="text-xs text-text-muted mt-0.5 leading-relaxed">{hint}</p>}
            </div>
            <div className="shrink-0">{children}</div>
        </div>
    );
}

export function AccentPicker() {
    const accentColor = useSettingsStore((s) => s.accentColor);
    const setAccentColor = useSettingsStore((s) => s.setAccentColor);
    return (
        <div className="flex gap-3">
            {ACCENT_OPTIONS.map((o) => (
                <button
                    key={o.id}
                    onClick={() => setAccentColor(o.id)}
                    title={o.label}
                    aria-label={o.label}
                    aria-pressed={accentColor === o.id}
                    className={cn(
                        "w-7 h-7 rounded-full transition-transform duration-120",
                        accentColor === o.id ? "ring-2 ring-offset-2 ring-offset-surface-1 ring-text" : "hover:scale-110"
                    )}
                    style={{ backgroundColor: o.color }}
                />
            ))}
        </div>
    );
}

export function TonePicker() {
    const baseTone = useSettingsStore((s) => s.baseTone);
    const setBaseTone = useSettingsStore((s) => s.setBaseTone);
    const theme = useSettingsStore((s) => s.theme);
    const isLight =
        theme === "light" || (theme === "system" && !window.matchMedia("(prefers-color-scheme: dark)").matches);
    return (
        <div className="flex gap-3">
            {TONE_OPTIONS.map((t) => {
                const sw = isLight ? t.light : t.dark;
                return (
                    <button
                        key={t.id}
                        onClick={() => setBaseTone(t.id)}
                        aria-pressed={baseTone === t.id}
                        className={cn(
                            "w-32 rounded-lg border p-2 text-left transition-colors duration-120",
                            baseTone === t.id ? "border-brand" : "border-border hover:border-text-subtle"
                        )}
                    >
                        <div className="flex h-8 rounded-md overflow-hidden mb-2 border border-border">
                            {sw.map((c) => (
                                <div key={c} className="flex-1" style={{ background: c }} />
                            ))}
                        </div>
                        <span className="text-xs font-medium">{t.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

export function ThemePicker() {
    const theme = useSettingsStore((s) => s.theme);
    const setTheme = useSettingsStore((s) => s.setTheme);
    return (
        <SegmentedControl<Theme>
            value={theme}
            onChange={setTheme}
            options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "system", label: "System" },
            ]}
        />
    );
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
    const s = useSettingsStore();
    const [tab, setTab] = useState<TabId>("appearance");
    const [newPath, setNewPath] = useState("");
    const [explorerOn, setExplorerOn] = useState(false);

    useEffect(() => {
        invoke<boolean>("get_explorer_integration").then(setExplorerOn).catch(() => {});
    }, []);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const toggleExplorer = async (on: boolean) => {
        try {
            await invoke("set_explorer_integration", { enabled: on });
            setExplorerOn(on);
        } catch (e) {
            useToastStore.getState().addToast("error", String(e));
        }
    };

    const addPath = () => {
        const p = newPath.trim();
        if (p && !s.excludedPaths.includes(p)) {
            s.addExcludedPath(p);
            setNewPath("");
        }
    };

    const example = (u: SizeUnit) => formatBytes(1.5 * 1024 ** 3, 2, u);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40"
            onClick={onClose}
        >
            <motion.div
                variants={popVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="dialog"
                aria-label="Settings"
                className="surface-card shadow-pop w-full max-w-3xl h-[34rem] max-h-[88vh] overflow-hidden flex"
                onClick={(e) => e.stopPropagation()}
            >
                <nav className="w-52 shrink-0 border-r border-border p-3 flex flex-col gap-0.5 bg-surface-0/50">
                    <p className="px-3 pt-1 pb-3 text-sm font-semibold">Settings</p>
                    {TABS.map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id)}
                                className={cn(
                                    "flex items-center gap-2.5 h-8 px-3 rounded-md text-sm text-left transition-colors duration-120",
                                    tab === t.id
                                        ? "bg-brand-soft text-brand-text font-medium"
                                        : "text-text-muted hover:bg-surface-2 hover:text-text"
                                )}
                            >
                                <Icon size={15} />
                                {t.label}
                            </button>
                        );
                    })}
                </nav>

                <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-center justify-between px-6 h-12 shrink-0 border-b border-border">
                        <h2 className="text-sm font-semibold">{TABS.find((t) => t.id === tab)?.label}</h2>
                        <button
                            onClick={onClose}
                            aria-label="Close settings"
                            className="p-1.5 rounded-md text-text-muted hover:bg-surface-2 hover:text-text transition-colors duration-120"
                        >
                            <X size={15} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-6 py-2">
                        {tab === "appearance" && (
                            <>
                                <SettingRow title="Theme">
                                    <ThemePicker />
                                </SettingRow>
                                <SettingRow title="Base tone" hint="The neutral colour of surfaces and text.">
                                    <TonePicker />
                                </SettingRow>
                                <SettingRow title="Accent" hint="Used for selection, progress and primary actions.">
                                    <AccentPicker />
                                </SettingRow>
                                <SettingRow title="Reduce transparency" hint="Make sidebar, menus and the title bar opaque.">
                                    <Switch checked={s.reduceTransparency} onCheckedChange={s.setReduceTransparency} aria-label="Reduce transparency" />
                                </SettingRow>
                                <SettingRow title="Reduce motion" hint="Turn off transitions and animations.">
                                    <Switch checked={s.reduceMotion} onCheckedChange={s.setReduceMotion} aria-label="Reduce motion" />
                                </SettingRow>
                            </>
                        )}

                        {tab === "units" && (
                            <>
                                <div className="py-3 border-b border-border">
                                    <p className="text-sm font-medium">Size units</p>
                                    <p className="text-xs text-text-muted mt-0.5 mb-3">How sizes are shown across the app.</p>
                                    <div className="grid grid-cols-3 gap-3">
                                        {UNIT_OPTIONS.map((u) => (
                                            <button
                                                key={u.id}
                                                onClick={() => s.setSizeUnit(u.id)}
                                                aria-pressed={s.sizeUnit === u.id}
                                                className={cn(
                                                    "rounded-lg border p-3 text-left transition-colors duration-120",
                                                    s.sizeUnit === u.id ? "border-brand bg-brand-soft" : "border-border hover:border-text-subtle"
                                                )}
                                            >
                                                <p className="text-sm font-medium">{u.label}</p>
                                                <p className="mono text-lg tabular-nums my-1">{example(u.id)}</p>
                                                <p className="text-xs text-text-muted">{u.hint}</p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <SettingRow title="Size shown" hint="Logical size is the file length. On disk includes cluster rounding.">
                                    <SegmentedControl
                                        value={s.sizeMode}
                                        onChange={s.setSizeMode}
                                        options={[
                                            { value: "logical", label: "Logical" },
                                            { value: "disk", label: "On disk" },
                                        ]}
                                    />
                                </SettingRow>
                                <SettingRow title="Chart colours" hint="Ranked: biggest items get the first colours. By category: colour follows file type.">
                                    <SegmentedControl
                                        value={s.chartColors}
                                        onChange={s.setChartColors}
                                        options={[
                                            { value: "ranked", label: "Ranked" },
                                            { value: "category", label: "By category" },
                                        ]}
                                    />
                                </SettingRow>
                                <SettingRow title="Default view" hint="What Explore opens with after a scan.">
                                    <SegmentedControl
                                        value={s.defaultViewMode}
                                        onChange={s.setDefaultViewMode}
                                        options={[
                                            { value: "list", label: "List" },
                                            { value: "pie", label: "Pie" },
                                            { value: "bar", label: "Bar" },
                                            { value: "treemap", label: "Map" },
                                        ]}
                                    />
                                </SettingRow>
                            </>
                        )}

                        {tab === "scanning" && (
                            <>
                                <SettingRow title="Offer Turbo on start" hint="Ask to restart as administrator for fast MFT scans when running in Standard mode.">
                                    <Switch checked={!s.skipElevationPrompt} onCheckedChange={(v) => s.setSkipElevationPrompt(!v)} aria-label="Offer Turbo on start" />
                                </SettingRow>
                                <SettingRow title="Live updates" hint="Watch the scanned folder and offer a refresh when something big changes on disk.">
                                    <Switch checked={s.liveUpdates} onCheckedChange={s.setLiveUpdates} aria-label="Live updates" />
                                </SettingRow>
                            </>
                        )}

                        {tab === "exclusions" && (
                            <div className="py-3 space-y-4">
                                <p className="text-xs text-text-muted leading-relaxed">
                                    Skipped during scans. A name like <span className="mono">node_modules</span> matches anywhere; a full
                                    path excludes that folder. Case-insensitive. Applies to the next scan.
                                </p>
                                <div className="flex gap-2">
                                    <input
                                        value={newPath}
                                        onChange={(e) => setNewPath(e.target.value)}
                                        onKeyDown={(e) => e.key === "Enter" && addPath()}
                                        placeholder="e.g. node_modules"
                                        className="mono flex-1 h-8 px-3 rounded-md bg-surface-2 border border-border text-sm outline-none focus:border-brand placeholder:text-text-subtle"
                                    />
                                    <Button variant="default" onClick={addPath} aria-label="Add exclusion">
                                        <Plus size={14} /> Add
                                    </Button>
                                </div>
                                {s.excludedPaths.length === 0 && <p className="text-sm text-text-subtle">Nothing excluded.</p>}
                                <div className="space-y-1.5">
                                    {s.excludedPaths.map((p) => (
                                        <div key={p} className="flex items-center justify-between h-9 px-3 rounded-md bg-surface-2">
                                            <span className="mono text-sm truncate text-text-muted">{p}</span>
                                            <button
                                                onClick={() => s.removeExcludedPath(p)}
                                                aria-label={`Remove ${p}`}
                                                className="ml-2 text-text-subtle hover:text-danger transition-colors duration-120 shrink-0"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {tab === "integration" && (
                            <SettingRow
                                title="Explorer context menu"
                                hint={'Adds "Analyze with Space Analyzer" to the right-click menu of folders and drives (current user only).'}
                            >
                                <Switch checked={explorerOn} onCheckedChange={toggleExplorer} aria-label="Explorer context menu" />
                            </SettingRow>
                        )}

                        {tab === "schedule" && <div className="py-3"><ScheduleSection /></div>}

                        {tab === "about" && (
                            <div className="py-4 space-y-3">
                                <h3 className="text-lg font-semibold">Space Analyzer</h3>
                                <p className="text-sm text-text-muted">Version 0.1.0</p>
                                <p className="text-sm text-text-muted leading-relaxed">
                                    See where your disk space went, find duplicates and reclaim it. Built with Tauri, Rust and React.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
}
