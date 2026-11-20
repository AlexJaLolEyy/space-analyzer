import { invoke } from "@tauri-apps/api/core";
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useFormatBytes } from "../../lib/format";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { useUiStore } from "../../stores/uiStore";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

interface InstalledApp {
    name: string;
    publisher: string;
    version: string;
    source: "steam" | "epic" | "installed";
    install_location: string;
    size: number;
    measured: boolean;
}

type Filter = "all" | "games" | "apps";

const SOURCE_LABEL: Record<InstalledApp["source"], string> = { steam: "Steam", epic: "Epic", installed: "App" };

/** Everything installed on this PC, biggest first. Launcher games come from Steam and Epic. */
export function AppsPage() {
    const fmt = useFormatBytes();
    const scanTree = useScanStore((s) => s.scanTree);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);
    const setPage = useUiStore((s) => s.setPage);
    const addToast = useToastStore((s) => s.addToast);
    const [apps, setApps] = useState<InstalledApp[] | null>(null);
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");

    const root = scanTree?.path;
    useEffect(() => {
        let cancelled = false;
        setApps(null);
        invoke<InstalledApp[]>("detect_installed_apps")
            .then((v) => !cancelled && setApps(v))
            .catch((e) => {
                if (!cancelled) {
                    setApps([]);
                    addToast("error", `Could not read installed apps: ${e}`);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [root, addToast]);

    const rows = useMemo(() => {
        const q = query.toLowerCase();
        return (apps ?? []).filter(
            (a) =>
                (filter === "all" || (filter === "games") === (a.source !== "installed")) &&
                (!q || a.name.toLowerCase().includes(q) || a.publisher.toLowerCase().includes(q))
        );
    }, [apps, filter, query]);
    const total = rows.reduce((acc, a) => acc + a.size, 0);
    const max = rows.length > 0 ? Math.max(1, ...rows.map((a) => a.size)) : 1;

    const open = async (a: InstalledApp) => {
        if (!a.install_location) return;
        if (a.measured) {
            navigateToAbsolutePath(a.install_location);
            setPage("explore");
            return;
        }
        try {
            const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
            await revealItemInDir(a.install_location);
        } catch {
            addToast("error", "That folder could not be opened");
        }
    };

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <PageHeader
                title="Apps and games"
                description={apps ? `${rows.length} installed, ${fmt(total)} in total` : "Looking for installed software…"}
            />
            <div className="flex items-center gap-3 px-6 pb-3 shrink-0">
                <SegmentedControl
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: "all", label: "All" },
                        { value: "games", label: "Games" },
                        { value: "apps", label: "Apps" },
                    ]}
                />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border w-64 focus-within:border-accent">
                    <Search size={13} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Filter by name…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-sm w-full placeholder:text-text-subtle"
                    />
                </div>
                <span className="text-xs text-text-subtle ml-auto">
                    Sizes from your scan where the folder is part of it, otherwise as reported by the installer.
                </span>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-6">
                {apps === null ? (
                    <EmptyState title="Reading installed software…" />
                ) : rows.length === 0 ? (
                    <EmptyState title="Nothing found" description="No installed apps match this filter." />
                ) : (
                    <div className="surface-card overflow-hidden">
                        {rows.map((a) => (
                            <button
                                key={`${a.source}-${a.name}`}
                                onClick={() => void open(a)}
                                disabled={!a.install_location}
                                title={a.install_location || "No install folder reported"}
                                className="relative w-full grid grid-cols-[minmax(0,1fr)_5rem_6rem] items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2 transition-colors duration-120 disabled:cursor-default"
                            >
                                <span className="min-w-0">
                                    <span className="block text-sm text-text truncate">{a.name}</span>
                                    <span className="block text-xs text-text-subtle truncate mt-0.5">
                                        {[a.publisher, a.version].filter(Boolean).join(" · ") || a.install_location || "No details"}
                                    </span>
                                </span>
                                <span>
                                    <Badge tone={a.source === "installed" ? "neutral" : "accent"}>{SOURCE_LABEL[a.source]}</Badge>
                                </span>
                                <span className="text-sm text-right tabular-nums">{a.size > 0 ? fmt(a.size) : "Unknown"}</span>
                                <span
                                    className="absolute left-0 bottom-0 h-0.5 bg-accent/40"
                                    style={{ width: `${(a.size / max) * 100}%` }}
                                />
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
