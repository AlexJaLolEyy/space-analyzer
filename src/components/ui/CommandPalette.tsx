import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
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
    Sun,
} from "lucide-react";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import { NAV_ITEMS } from "../../lib/nav";
import { useTheme } from "../theme/ThemeProvider";

export interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onOpenExport: () => void;
    onFocusSearch: () => void;
    onBrowse: () => void;
    onNewScan: () => void;
}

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
        <CommandDialog
            open={open}
            onOpenChange={onOpenChange}
            title="Command palette"
            description="Search for a page, view or action"
            showCloseButton={false}
            className="top-[14vh] translate-y-0 max-w-lg sm:max-w-lg"
        >
            <CommandInput value={search} onValueChange={setSearch} placeholder="Search commands…" aria-label="Search commands" />
            <CommandList className="max-h-72">
                    <CommandEmpty className="text-text-muted">No matches.</CommandEmpty>

                    <CommandGroup heading="Pages">
                        {NAV_ITEMS.map((item, i) => {
                            const Icon = item.icon;
                            return (
                                <CommandItem key={item.id} disabled={!scanTree} onSelect={() => run(() => setPage(item.id))}>
                                    <Icon size={14} /> {item.label}
                                    <span className="ml-auto text-caption text-text-subtle">Ctrl+{i + 1}</span>
                                </CommandItem>
                            );
                        })}
                    </CommandGroup>

                    <CommandGroup heading="Explore views">
                        <CommandItem disabled={!scanTree} onSelect={() => showView("list")}>
                            <List size={14} /> List view {viewMode === "list" && "· current"}
                        </CommandItem>
                        <CommandItem disabled={!scanTree} onSelect={() => showView("treemap")}>
                            <Grid2X2 size={14} /> Treemap {viewMode === "treemap" && "· current"}
                        </CommandItem>
                        <CommandItem disabled={!scanTree} onSelect={() => showView("pie")}>
                            <PieChart size={14} /> Pie chart {viewMode === "pie" && "· current"}
                        </CommandItem>
                        <CommandItem disabled={!scanTree} onSelect={() => showView("bar")}>
                            <BarChart3 size={14} /> Bar chart {viewMode === "bar" && "· current"}
                        </CommandItem>
                        <CommandItem disabled={!scanTree} onSelect={() => run(onFocusSearch)}>
                            <Keyboard size={14} /> Focus search
                        </CommandItem>
                    </CommandGroup>

                    <CommandGroup heading="Actions">
                        <CommandItem disabled={!scanTree} onSelect={() => run(onOpenExport)}>
                            <Download size={14} /> Export scan…
                        </CommandItem>
                        <CommandItem onSelect={() => run(onBrowse)}>
                            <FolderOpen size={14} /> Scan another folder…
                        </CommandItem>
                        <CommandItem disabled={!scanTree} onSelect={() => run(onNewScan)}>
                            <RotateCcw size={14} /> Back to drives
                        </CommandItem>
                    </CommandGroup>

                    <CommandGroup heading="Appearance">
                        <CommandItem onSelect={() => run(() => setTheme("light"))}>
                            <Sun size={14} /> Light theme {theme === "light" && "· on"}
                        </CommandItem>
                        <CommandItem onSelect={() => run(() => setTheme("dark"))}>
                            <Moon size={14} /> Dark theme {theme === "dark" && "· on"}
                        </CommandItem>
                        <CommandItem onSelect={() => run(() => setTheme("system"))}>
                            <Monitor size={14} /> System theme {theme === "system" && "· on"}
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            <div className="border-t border-border px-3 py-2 text-caption text-text-subtle">Ctrl+K to toggle · Enter runs · Esc closes</div>
        </CommandDialog>
    );
}
