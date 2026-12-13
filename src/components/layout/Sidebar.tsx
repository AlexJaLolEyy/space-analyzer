import { Download, FolderOpen, FolderSearch, HardDrive, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, Settings, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useScanDrive } from "../../hooks/useScanDrive";
import { useFormatBytes } from "../../lib/format";
import { TimeAgo } from "../ui/TimeAgo";
import { refreshChanged, smartRefresh } from "../../lib/refresh";
import { usageFill } from "../../lib/colors";
import { NAV_ITEMS } from "../../lib/nav";
import { cn } from "../../lib/utils";
import { useScanStore } from "../../stores/scanStore";
import { useUiStore } from "../../stores/uiStore";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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

    return (
        <aside
            className={cn(
                "bg-surface shrink-0 flex flex-col border-0 border-r border-border z-20",
                "transition-[width] duration-[240ms] ease-[cubic-bezier(0.2,0,0,1)]",
                collapsed ? "w-[60px]" : "w-[232px]"
            )}
        >
            {/* Location card */}
            <div className={cn("p-3", collapsed && "px-2")}>
                {collapsed ? (
                    <Tooltip>
                        <TooltipTrigger asChild>
                        <button
                            type="button"
                            onClick={() => setPage("overview")}
                            aria-label={
                                changedOnDisk ? `${name}, ${fmt(used)} used, changes on disk` : `${name}, ${fmt(used)} used`
                            }
                            className="relative w-full h-10 rounded-lg flex items-center justify-center bg-surface-2 text-text-muted hover:text-text"
                        >
                            <HardDrive size={18} />
                            {total > 0 && (
                                <span
                                    className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
                                    style={{ background: usageFill(usedPct) }}
                                    aria-hidden
                                />
                            )}
                            {changedOnDisk && <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-brand" />}
                        </button>
                        </TooltipTrigger>
                        <TooltipContent side="right">{`${name} · ${fmt(used)}`}</TooltipContent>
                    </Tooltip>
                ) : (
                    <div className="pb-3 border-b border-divider flex flex-col gap-2.5">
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
                                        background: usageFill(usedPct),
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
                                    {scanInfo.engine} · scanned <TimeAgo ts={scanInfo.scannedAt} />
                                </>
                            )}
                        </div>
                        {changedOnDisk && (
                            <div className="flex items-center justify-between gap-2 text-xs text-text">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-brand" />
                                    {fmt(changedOnDisk.bytes)} changed
                                </span>
                            </div>
                        )}
                        <div className="flex items-center gap-1.5">
                            <Button size="sm" variant={changedOnDisk ? "default" : "secondary"} className="flex-1" onClick={() => void rescan()} disabled={refreshing}>
                                <RefreshCw size={12} className={refreshing ? "animate-spin" : undefined} />
                                {changedOnDisk ? "Refresh" : "Rescan"}
                            </Button>
                            <DropdownMenu open={menuOpen} onOpenChange={(o) => (o ? setMenuOpen(true) : closeMenu())}>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm" variant="secondary" aria-label="New scan" title="New scan">
                                        <Plus size={13} />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuItem onSelect={() => { closeMenu(); onBrowse(); }}>
                                        <FolderOpen size={14} className="text-text-muted" /> Choose folder…
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setCustomOpen((v) => !v); }}>
                                        <FolderSearch size={14} className="text-text-muted" /> Custom path…
                                    </DropdownMenuItem>
                                    {customOpen && (
                                        <form onSubmit={submitCustom} onKeyDown={(e) => e.stopPropagation()} className="px-1 pb-1">
                                            <input
                                                autoFocus
                                                value={customPath}
                                                onChange={(e) => setCustomPath(e.target.value)}
                                                placeholder="C:\Custom\Path"
                                                className="w-full h-8 px-2 rounded-md bg-surface-2 border border-border text-xs mono outline-none focus:border-brand"
                                            />
                                        </form>
                                    )}
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={() => { closeMenu(); onNewScan(); }}>
                                        <HardDrive size={14} className="text-text-muted" /> Back to drives
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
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
                            type="button"
                            onClick={() => setPage(item.id)}
                            aria-label={item.label}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                                "relative flex items-center gap-2.5 w-full rounded-md text-sm font-medium transition-colors duration-120",
                                "before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-brand",
                                collapsed ? "h-9 justify-center" : "h-8 px-2.5",
                                active
                                    ? "bg-brand-soft text-brand-text before:opacity-100"
                                    : "text-text-muted hover:bg-surface-2 hover:text-text before:opacity-0"
                            )}
                        >
                            <Icon size={16} className="shrink-0" />
                            {!collapsed && <span className="flex-1 text-left truncate">{item.label}</span>}
                        </button>
                    );
                    return collapsed ? (
                        <Tooltip key={item.id}>
                            <TooltipTrigger asChild>{btn}</TooltipTrigger>
                            <TooltipContent side="right">
                                {item.label} <span className="ml-1 text-text-muted">{`Ctrl+${i + 1}`}</span>
                            </TooltipContent>
                        </Tooltip>
                    ) : (
                        btn
                    );
                })}
            </nav>

            {/* Footer */}
            <div className={cn("p-3 flex flex-col gap-0.5 border-t border-border", collapsed && "px-2")}>
                <FooterButton collapsed={collapsed} icon={Download} label="Export" onClick={() => setShowExport(true)} />
                <FooterButton collapsed={collapsed} icon={Settings} label="Settings" onClick={() => setShowSettings(true)} />
                {isElevated !== null && (
                    <FooterButton
                        collapsed={collapsed}
                        icon={Zap}
                        label={isElevated ? "Turbo" : "Standard mode"}
                        onClick={() => !isElevated && setShowElevationDialog(true)}
                        active={isElevated}
                    />
                )}
                <FooterButton
                    collapsed={collapsed}
                    icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                    label={collapsed ? "Expand sidebar" : "Collapse"}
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
    onClick,
    active,
}: {
    collapsed: boolean;
    icon: LucideIcon;
    label: string;
    onClick: () => void;
    active?: boolean;
}) {
    const btn = (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            className={cn(
                "flex items-center gap-2.5 w-full rounded-md text-sm transition-colors duration-120 text-text-muted hover:bg-surface-2 hover:text-text",
                collapsed ? "h-9 justify-center" : "h-8 px-2.5",
                active && "text-text"
            )}
        >
            <Icon size={16} className={cn("shrink-0", active && "text-brand-text")} />
            {!collapsed && <span className="flex-1 text-left truncate">{label}</span>}
        </button>
    );
    return collapsed ? (
        <Tooltip>
            <TooltipTrigger asChild>{btn}</TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
        </Tooltip>
    ) : (
        btn
    );
}
