import {
    ArrowUpDown,
    Copy,
    Download,
    FolderOpen,
    FolderSearch,
    LayoutGrid,
    Shapes,
    HardDrive,
    LayoutDashboard,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    RefreshCw,
    Settings,
    Sparkles,
    Zap,
    type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useScanDrive } from "../../hooks/useScanDrive";
import { useFormatBytes, timeAgo } from "../../lib/format";
import { refreshChanged, smartRefresh } from "../../lib/refresh";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore, type Page } from "../../stores/uiStore";
import { Button } from "../ui/Button";
import { Kbd } from "../ui/Kbd";
import { Popover } from "../ui/Popover";
import { Tooltip } from "../ui/Tooltip";

export interface NavItem {
    id: Page;
    label: string;
    icon: LucideIcon;
}

/** Order here defines the Ctrl+1…n shortcuts. */
export const NAV_ITEMS: NavItem[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "explore", label: "Explore", icon: FolderSearch },
    { id: "types", label: "File types", icon: Shapes },
    { id: "largest", label: "Largest", icon: ArrowUpDown },
    { id: "duplicates", label: "Duplicates", icon: Copy },
    { id: "apps", label: "Apps and games", icon: LayoutGrid },
    { id: "cleanup", label: "Cleanup", icon: Sparkles },
];

interface SidebarProps {
    onBrowse: () => void;
    onCustomPath: (path: string) => void;
    onNewScan: () => void;
}

export function Sidebar({ onBrowse, onCustomPath, onNewScan }: SidebarProps) {
    const fmt = useFormatBytes();
    const collapsed = useUiStore((s) => s.sidebarCollapsed);
    const toggleSidebar = useUiStore((s) => s.toggleSidebar);
    const page = useUiStore((s) => s.page);
    const setPage = useUiStore((s) => s.setPage);
    const setShowExport = useUiStore((s) => s.setShowExport);
    const setShowSettings = useUiStore((s) => s.setShowSettings);
    const isElevated = useUiStore((s) => s.isElevated);
    const setShowElevationDialog = useUiStore((s) => s.setShowElevationDialog);
    const changedOnDisk = useUiStore((s) => s.changedOnDisk);
    const scanTree = useScanStore((s) => s.scanTree);
    const scanInfo = useScanStore((s) => s.scanInfo);
    const drive = useScanDrive();

    const [menuOpen, setMenuOpen] = useState(false);
    const [customOpen, setCustomOpen] = useState(false);
    const [customPath, setCustomPath] = useState("");
    const [refreshing, setRefreshing] = useState(false);
    const [, tick] = useState(0);
    useEffect(() => {
        const id = window.setInterval(() => tick((n) => n + 1), 30_000);
        return () => window.clearInterval(id);
    }, []);

    if (!scanTree) return null;

    const total = drive?.total_bytes ?? 0;
    const used = drive?.used_bytes ?? scanTree.size;
    const usedPct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
    const name = drive?.name || drive?.mount_point || scanTree.name;

    const rescan = async () => {
        if (refreshing) return;
        setRefreshing(true);
        try {
            if (changedOnDisk) await refreshChanged(changedOnDisk.dirs);
            else await smartRefresh(scanTree.path);
        } finally {
            setRefreshing(false);
        }
    };

    const closeMenu = () => {
        setMenuOpen(false);
        setCustomOpen(false);
    };

    const submitCustom = (e: React.FormEvent) => {
        e.preventDefault();
        const p = customPath.trim();
        if (!p) return;
        closeMenu();
        setCustomPath("");
        onCustomPath(p);
    };

    const menuItem = "flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm text-text hover:bg-surface-2 text-left transition-colors duration-120";

    return (
        <aside
            className={cn(
                "frost shrink-0 flex flex-col border-0 border-r border-border z-20",
                "transition-[width] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
                collapsed ? "w-[60px]" : "w-[232px]"
            )}
        >
            {/* Location card */}
            <div className={cn("p-3", collapsed && "px-2")}>
                {collapsed ? (
                    <Tooltip label={`${name} · ${fmt(used)}`} side="right" className="w-full">
                        <button
                            onClick={() => setPage("overview")}
                            className="relative w-full h-10 rounded-lg flex items-center justify-center bg-surface-2 text-text-muted hover:text-text"
                        >
                            <HardDrive size={18} />
                            {changedOnDisk && <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-accent" />}
                        </button>
                    </Tooltip>
                ) : (
                    <div className="surface-card p-3 flex flex-col gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                            <HardDrive size={15} className="text-text-muted shrink-0" />
                            <span className="text-sm font-semibold text-text truncate" title={scanTree.path}>
                                {name}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden">
                                <div
                                    className="h-full rounded-full"
                                    style={{
                                        width: `${total > 0 ? usedPct : 100}%`,
                                        background: usedPct > 90 ? "var(--warn)" : "var(--text-muted)",
                                    }}
                                />
                            </div>
                            <span className="text-xs text-text-muted tabular-nums">
                                {fmt(used)}
                                {total > 0 ? ` of ${fmt(total)} used` : " scanned"}
                            </span>
                        </div>
                        <div className="text-xs text-text-subtle leading-snug">
                            {scanTree.file_count.toLocaleString()} files
                            {scanInfo && (
                                <>
                                    <br />
                                    {scanInfo.engine} · scanned {timeAgo(scanInfo.scannedAt)}
                                </>
                            )}
                        </div>
                        {changedOnDisk && (
                            <div className="flex items-center justify-between gap-2 text-xs text-text">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                                    {fmt(changedOnDisk.bytes)} changed
                                </span>
                            </div>
                        )}
                        <div className="flex items-center gap-1.5">
                            <Button size="sm" variant={changedOnDisk ? "primary" : "secondary"} className="flex-1" onClick={() => void rescan()} disabled={refreshing}>
                                <RefreshCw size={12} className={refreshing ? "animate-spin" : undefined} />
                                {changedOnDisk ? "Refresh" : "Rescan"}
                            </Button>
                            <Popover
                                open={menuOpen}
                                onClose={closeMenu}
                                align="end"
                                trigger={
                                    <Button size="sm" variant="secondary" onClick={() => setMenuOpen((v) => !v)} aria-label="New scan" title="New scan">
                                        <Plus size={13} />
                                    </Button>
                                }
                            >
                                <div className="w-56">
                                    <button className={menuItem} onClick={() => { closeMenu(); onBrowse(); }}>
                                        <FolderOpen size={14} className="text-text-muted" /> Choose folder…
                                    </button>
                                    <button className={menuItem} onClick={() => setCustomOpen((v) => !v)}>
                                        <FolderSearch size={14} className="text-text-muted" /> Custom path…
                                    </button>
                                    {customOpen && (
                                        <form onSubmit={submitCustom} className="px-1 pb-1">
                                            <input
                                                autoFocus
                                                value={customPath}
                                                onChange={(e) => setCustomPath(e.target.value)}
                                                placeholder="C:\Custom\Path"
                                                className="w-full h-8 px-2 rounded-md bg-surface-2 border border-border text-xs mono outline-none focus:border-accent"
                                            />
                                        </form>
                                    )}
                                    <div className="h-px bg-border my-1" />
                                    <button className={menuItem} onClick={() => { closeMenu(); onNewScan(); }}>
                                        <HardDrive size={14} className="text-text-muted" /> Back to drives
                                    </button>
                                </div>
                            </Popover>
                        </div>
                    </div>
                )}
            </div>

            {/* Navigation */}
            <nav className={cn("flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 py-1 flex flex-col gap-0.5", collapsed && "px-2")}>
                {NAV_ITEMS.map((item, i) => {
                    const Icon = item.icon;
                    const active = page === item.id;
                    const btn = (
                        <button
                            key={item.id}
                            onClick={() => setPage(item.id)}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                                "flex items-center gap-2.5 w-full rounded-md text-sm font-medium transition-colors duration-120",
                                collapsed ? "h-9 justify-center" : "h-8 px-2.5",
                                active ? "bg-accent-soft text-accent-text" : "text-text-muted hover:bg-surface-2 hover:text-text"
                            )}
                        >
                            <Icon size={16} className="shrink-0" />
                            {!collapsed && (
                                <>
                                    <span className="flex-1 text-left truncate">{item.label}</span>
                                    <Kbd>{`Ctrl+${i + 1}`}</Kbd>
                                </>
                            )}
                        </button>
                    );
                    return collapsed ? (
                        <Tooltip key={item.id} label={item.label} side="right" className="w-full">
                            {btn}
                        </Tooltip>
                    ) : (
                        btn
                    );
                })}
            </nav>

            {/* Footer */}
            <div className={cn("p-3 flex flex-col gap-0.5 border-t border-border", collapsed && "px-2")}>
                <FooterButton collapsed={collapsed} icon={Download} label="Export" hint="Ctrl+E" onClick={() => setShowExport(true)} />
                <FooterButton collapsed={collapsed} icon={Settings} label="Settings" hint="Ctrl+," onClick={() => setShowSettings(true)} />
                {isElevated !== null && (
                    <FooterButton
                        collapsed={collapsed}
                        icon={Zap}
                        label={isElevated ? "Turbo" : "Standard mode"}
                        hint={isElevated ? "Fast scans on" : "Enable Turbo"}
                        onClick={() => !isElevated && setShowElevationDialog(true)}
                        active={isElevated}
                    />
                )}
                <FooterButton
                    collapsed={collapsed}
                    icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                    label={collapsed ? "Expand sidebar" : "Collapse"}
                    hint="Ctrl+B"
                    onClick={toggleSidebar}
                />
            </div>
        </aside>
    );
}

function FooterButton({
    collapsed,
    icon: Icon,
    label,
    hint,
    onClick,
    active,
}: {
    collapsed: boolean;
    icon: LucideIcon;
    label: string;
    hint?: string;
    onClick: () => void;
    active?: boolean;
}) {
    const btn = (
        <button
            onClick={onClick}
            className={cn(
                "flex items-center gap-2.5 w-full rounded-md text-sm transition-colors duration-120 text-text-muted hover:bg-surface-2 hover:text-text",
                collapsed ? "h-9 justify-center" : "h-8 px-2.5",
                active && "text-text"
            )}
        >
            <Icon size={16} className={cn("shrink-0", active && "text-accent-text")} />
            {!collapsed && (
                <>
                    <span className="flex-1 text-left truncate">{label}</span>
                    {hint && <span className="text-[11px] text-text-subtle">{hint}</span>}
                </>
            )}
        </button>
    );
    return collapsed ? (
        <Tooltip label={label} side="right" className="w-full">
            {btn}
        </Tooltip>
    ) : (
        btn
    );
}
