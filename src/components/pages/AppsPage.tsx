import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useCachedInvoke } from "../../lib/queryCache";
import { useFormatBytes } from "../../lib/format";
import { cn } from "../../lib/utils";
import { useRowEntrance } from "../../lib/motion";
import { NAV_ITEMS } from "../../lib/nav";
import { useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { useUiStore } from "../../stores/uiStore";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { ListSkeleton } from "../ui/ListSkeleton";
import { Reveal } from "../ui/Reveal";
import { errorMessage } from "../../lib/errors";
import { InstalledAppIcon } from "../ui/InstalledAppIcon";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";

interface InstalledApp {
    name: string;
    publisher: string;
    version: string;
    source: "steam" | "epic" | "xbox" | "ubisoft" | "gog" | "installed";
    kind: "game" | "app";
    install_location: string;
    icon_path: string;
    size: number;
    measured: boolean;
}

type Filter = "all" | "games" | "apps";

const SOURCE_LABEL: Record<InstalledApp["source"], string> = {
    steam: "Steam",
    epic: "Epic",
    xbox: "Xbox",
    ubisoft: "Ubisoft",
    gog: "GOG",
    installed: "App",
};

/** Everything installed on this PC, biggest first. */
export function AppsPage() {
    const fmt = useFormatBytes();
    const scanTree = useScanStore((s) => s.scanTree);
    const navigateToAbsolutePath = useScanStore((s) => s.navigateToAbsolutePath);
    const setPage = useUiStore((s) => s.setPage);
    const addToast = useToastStore((s) => s.addToast);
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");

    const root = scanTree?.path;
    const { data: apps, error: appsError, reload: reloadApps } = useCachedInvoke<InstalledApp[]>("detect_installed_apps", undefined, {
        enabled: !!root,
    });

    const rows = useMemo(() => {
        const q = query.toLowerCase();
        return (apps ?? []).filter(
            (a) =>
                (filter === "all" || (filter === "games") === (a.kind === "game")) &&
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

    const navIcon = NAV_ITEMS.find((n) => n.id === "apps")?.icon;
    const loading = apps === null;
    const rowEntrance = useRowEntrance("apps", !loading && rows.length > 0);

    return (
        <div className="flex-1 flex flex-col min-h-0 max-w-6xl w-full mx-auto">
            <PageHeader
                icon={navIcon}
                title="Apps and games"
                description={
                    !loading ? `${rows.length} installed, ${fmt(total)} in total` : "Looking for installed software…"
                }
            />
            <div className="flex items-center gap-3 px-3 pb-3 shrink-0">
                <SegmentedControl
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: "all", label: "All" },
                        { value: "games", label: "Games" },
                        { value: "apps", label: "Apps" },
                    ]}
                />
                <div className="flex items-center gap-2 h-8 px-3 rounded-md bg-surface-2 border border-border w-64 focus-within:border-brand">
                    <Search size={16} className="text-text-subtle shrink-0" />
                    <input
                        type="text"
                        placeholder="Filter by name…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-body w-full placeholder:text-text-subtle"
                    />
                </div>
                <span className="text-meta text-text-subtle ml-auto">
                    Sizes from your scan where the folder is part of it, otherwise as reported by the installer.
                </span>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-3">
                {appsError ? (
                    <ErrorState
                        title="installed apps"
                        detail={errorMessage(appsError)}
                        onRetry={() => void reloadApps().catch(() => {})}
                    />
                ) : loading ? (
                    <ListSkeleton />
                ) : rows.length === 0 ? (
                    <EmptyState title="Nothing found" description="No installed apps match this filter." />
                ) : (
                    <Reveal className="surface-card overflow-hidden">
                        {rows.map((a, i) => (
                            <button
                                key={`${a.source}-${a.name}`}
                                onClick={() => void open(a)}
                                disabled={!a.install_location}
                                title={a.install_location || "No install folder reported"}
                                style={rowEntrance(i).style}
                                className={cn("relative w-full grid grid-cols-[1.25rem_minmax(0,1fr)_5rem_6rem] items-center gap-3 px-3 h-7 text-left hover:bg-surface-2 transition-colors duration-120 disabled:cursor-default", rowEntrance(i).className)}
                            >
                                <InstalledAppIcon iconPath={a.icon_path} kind={a.kind} className="size-5 rounded-sm" />
                                <span className="min-w-0 flex items-baseline gap-2">
                                    <span className="text-body text-text truncate shrink-0 max-w-[60%]">{a.name}</span>
                                    <span className="text-meta text-text-subtle truncate min-w-0">
                                        {[a.publisher, a.version].filter(Boolean).join(" · ") || a.install_location || "No details"}
                                    </span>
                                </span>
                                <span>
                                    <Badge variant={a.source === "installed" && a.kind === "app" ? "default" : "brand"}>
                                        {SOURCE_LABEL[a.source]}
                                    </Badge>
                                </span>
                                <span className="text-body text-right tabular-nums">{a.size > 0 ? fmt(a.size) : "Unknown"}</span>
                                <span
                                    className="absolute left-0 bottom-0 h-0.5 bg-brand/40"
                                    style={{ width: `${(a.size / max) * 100}%` }}
                                />
                            </button>
                        ))}
                    </Reveal>
                )}
            </div>
        </div>
    );
}