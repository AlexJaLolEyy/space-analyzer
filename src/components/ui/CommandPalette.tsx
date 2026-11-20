import { Command } from "cmdk";
import { useEffect, useState } from "react";
import {
    BarChart3,
    Download,
    FolderOpen,
    Grid2X2,
    Keyboard,
    List,
    Monitor,
    Moon,
    PieChart,
    RotateCcw,
    Search,
    Sun,
} from "lucide-react";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import { NAV_ITEMS } from "../layout/Sidebar";
import { useTheme } from "../theme/ThemeProvider";

export interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onOpenExport: () => void;
    onFocusSearch: () => void;
    onBrowse: () => void;
    onNewScan: () => void;
}

const ITEM = "flex items-center gap-2 rounded-md px-2 py-2 text-sm cursor-pointer aria-selected:bg-surface-2 data-[disabled=true]:opacity-40";
const GROUP = "text-[11px] font-semibold text-text-subtle px-2 py-1.5";

export function CommandPalette({ open, onOpenChange, onOpenExport, onFocusSearch, onBrowse, onNewScan }: CommandPaletteProps) {
    const { theme, setTheme } = useTheme();
    const scanTree = useScanStore((s) => s.scanTree);
    const viewMode = useScanStore((s) => s.viewMode);
    const setViewMode = useScanStore((s) => s.setViewMode);
    const setPage = useUiStore((s) => s.setPage);
    const [search, setSearch] = useState("");

    useEffect(() => {
        if (!open) setSearch("");
    }, [open]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                onOpenChange(!open);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onOpenChange]);

    useEffect(() => {
        if (!open) return;
        const onEsc = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onOpenChange(false);
            }
        };
        window.addEventListener("keydown", onEsc);
        return () => window.removeEventListener("keydown", onEsc);
    }, [open, onOpenChange]);

    if (!open) return null;

    const run = (fn: () => void) => {
        fn();
        onOpenChange(false);
    };
    const showView = (mode: "list" | "pie" | "bar" | "treemap") =>
        run(() => {
            setPage("explore");
            setViewMode(mode);
        });

    return (
        <div
            className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-surface-0/70 backdrop-blur-sm"
            onClick={(e) => {
                if (e.target === e.currentTarget) onOpenChange(false);
            }}
        >
            <Command
                className="w-full max-w-lg rounded-xl frost shadow-pop text-text overflow-hidden"
                label="Command palette"
                shouldFilter
            >
                <div className="flex items-center gap-2 border-b border-border px-3">
                    <Search size={16} className="text-text-subtle shrink-0" />
                    <Command.Input
                        value={search}
                        onValueChange={setSearch}
                        placeholder="Search commands…"
                        className="flex-1 py-3 text-sm bg-transparent outline-none placeholder:text-text-subtle"
                    />
                    <kbd className="hidden sm:inline text-[10px] text-text-muted border border-border rounded px-1.5 py-0.5">Esc</kbd>
                </div>
                <Command.List className="max-h-72 overflow-y-auto p-2">
                    <Command.Empty className="py-6 text-center text-sm text-text-muted">No matches.</Command.Empty>

                    <Command.Group heading="Pages" className={GROUP}>
                        {NAV_ITEMS.map((item, i) => {
                            const Icon = item.icon;
                            return (
                                <Command.Item key={item.id} disabled={!scanTree} onSelect={() => run(() => setPage(item.id))} className={ITEM}>
                                    <Icon size={14} /> {item.label}
                                    <span className="ml-auto text-[11px] text-text-subtle">Ctrl+{i + 1}</span>
                                </Command.Item>
                            );
                        })}
                    </Command.Group>

                    <Command.Group heading="Explore views" className={GROUP}>
                        <Command.Item disabled={!scanTree} onSelect={() => showView("list")} className={ITEM}>
                            <List size={14} /> List view {viewMode === "list" && "· current"}
                        </Command.Item>
                        <Command.Item disabled={!scanTree} onSelect={() => showView("treemap")} className={ITEM}>
                            <Grid2X2 size={14} /> Treemap {viewMode === "treemap" && "· current"}
                        </Command.Item>
                        <Command.Item disabled={!scanTree} onSelect={() => showView("pie")} className={ITEM}>
                            <PieChart size={14} /> Pie chart {viewMode === "pie" && "· current"}
                        </Command.Item>
                        <Command.Item disabled={!scanTree} onSelect={() => showView("bar")} className={ITEM}>
                            <BarChart3 size={14} /> Bar chart {viewMode === "bar" && "· current"}
                        </Command.Item>
                        <Command.Item disabled={!scanTree} onSelect={() => run(onFocusSearch)} className={ITEM}>
                            <Keyboard size={14} /> Focus search
                        </Command.Item>
                    </Command.Group>

                    <Command.Group heading="Actions" className={GROUP}>
                        <Command.Item disabled={!scanTree} onSelect={() => run(onOpenExport)} className={ITEM}>
                            <Download size={14} /> Export scan…
                        </Command.Item>
                        <Command.Item onSelect={() => run(onBrowse)} className={ITEM}>
                            <FolderOpen size={14} /> Scan another folder…
                        </Command.Item>
                        <Command.Item disabled={!scanTree} onSelect={() => run(onNewScan)} className={ITEM}>
                            <RotateCcw size={14} /> Back to drives
                        </Command.Item>
                    </Command.Group>

                    <Command.Group heading="Appearance" className={GROUP}>
                        <Command.Item onSelect={() => run(() => setTheme("light"))} className={ITEM}>
                            <Sun size={14} /> Light theme {theme === "light" && "· on"}
                        </Command.Item>
                        <Command.Item onSelect={() => run(() => setTheme("dark"))} className={ITEM}>
                            <Moon size={14} /> Dark theme {theme === "dark" && "· on"}
                        </Command.Item>
                        <Command.Item onSelect={() => run(() => setTheme("system"))} className={ITEM}>
                            <Monitor size={14} /> System theme {theme === "system" && "· on"}
                        </Command.Item>
                    </Command.Group>
                </Command.List>
                <div className="border-t border-border px-3 py-2 text-[11px] text-text-subtle">Ctrl+K to toggle · Enter runs · Esc closes</div>
            </Command>
        </div>
    );
}
