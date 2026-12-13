import { Download, FolderOpen, FolderSearch, HardDrive, Moon, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, Settings, Sun, Zap, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useScanDrive } from "../../hooks/useScanDrive";
import { useFormatBytes } from "../../lib/format";
import { TimeAgo } from "../ui/TimeAgo";
import { refreshChanged, smartRefresh } from "../../lib/refresh";
import { usageFill } from "../../lib/colors";
import { NAV_GROUPS, NAV_ITEMS } from "../../lib/nav";
import { SPRING } from "../../lib/motion";
import { useTheme } from "../theme/ThemeProvider";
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
    const { theme, setTheme } = useTheme();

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
                "bg-shell shrink-0 flex flex-col z-20",
                "transition-[width] duration-[var(--dur-slow)] ease-[var(--ease-out)]",
                collapsed ? "w-[72px]" : "w-[232px]"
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
                                `${name}, ${fmt(used)} used${total > 0 ? `, ${Math.round(usedPct)}% of capacity` : ""}${changedOnDisk ? ", changes on disk" : ""}`
                            }
                            className="relative w-full h-10 rounded-md flex items-center justify-center text-text-muted hover:bg-surface-2 hover:text-text transition-colors duration-120"
                        >
                            <HardDrive size={18} />
                            {total > 0 && (
                                <span
                                    className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
                                    style={{ background: usageFill(usedPct) }}
                                    aria-hidden
                                />
                            )}
                            {changedOnDisk && <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-brand" aria-hidden />}
                        </button>
                        </TooltipTrigger>
                        <TooltipContent side="right">{`${name} · ${fmt(used)}${total > 0 ? ` · ${Math.round(usedPct)}% used` : ""}`}</TooltipContent>
                    </Tooltip>
                ) : (
                    <div className="pb-3 border-b border-divider flex flex-col gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                            <HardDrive size={16} className="text-text-muted shrink-0" />
                            <span className="text-body font-semibold text-text truncate" title={scanTree.path}>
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
                            <span className="text-meta text-text-muted tabular-nums">
                                {fmt(used)}
                                {total > 0 ? ` of ${fmt(total)} used · ${Math.round(usedPct)}%` : " scanned"}
                            </span>
                        </div>
                        <div className="text-meta text-text-subtle leading-snug">
                            {scanTree.file_count.toLocaleString()} files
                            {scanInfo && (
                                <>
                                    <br />
                                    {scanInfo.engine} · scanned <TimeAgo ts={scanInfo.scannedAt} />
                                </>
                            )}
                        </div>
                        {changedOnDisk && (
                            <div className="flex items-center justify-between gap-2 text-meta text-text">
                                <span className="flex items-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-brand" />
                                    {fmt(changedOnDisk.bytes)} changed
                                </span>
                            </div>
                        )}
                        <div className="flex items-center gap-2">
                            <Button size="sm" variant={changedOnDisk ? "default" : "secondary"} className="flex-1" onClick={() => void rescan()} pending={refreshing} icon={<RefreshCw size={16} />}>
                                {changedOnDisk ? "Refresh" : "Rescan"}
                            </Button>
                            <DropdownMenu open={menuOpen} onOpenChange={(o) => (o ? setMenuOpen(true) : closeMenu())}>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm" variant="secondary" aria-label="New scan" title="New scan">
                                        <Plus size={16} />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuItem onSelect={() => { closeMenu(); onBrowse(); }}>
                                        <FolderOpen size={16} className="text-text-muted" /> Choose folder…
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setCustomOpen((v) => !v); }}>
                                        <FolderSearch size={16} className="text-text-muted" /> Custom path…
                                    </DropdownMenuItem>
                                    {customOpen && (
                                        <form onSubmit={submitCustom} onKeyDown={(e) => e.stopPropagation()} className="px-1 pb-1">
                                            <input
                                                autoFocus
                                                value={customPath}
                                                onChange={(e) => setCustomPath(e.target.value)}
                                                placeholder="C:\Custom\Path"
                                                className="w-full h-8 px-2 rounded-md bg-surface-2 border border-border text-meta mono outline-none focus:border-brand"
                                            />
                                        </form>
                                    )}
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={() => { closeMenu(); onNewScan(); }}>
                                        <HardDrive size={16} className="text-text-muted" /> Back to drives
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                )}
            </div>

            {/* Navigation */}
            <nav className={cn("flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 py-1 flex flex-col gap-4", collapsed && "px-3")}>
                {NAV_GROUPS.map((group, gi) => (
                    <div key={group.label} role="group" aria-label={group.label} className="flex flex-col gap-0.5">
                        {collapsed ? (
                            gi > 0 && <div className="h-px mx-3 mb-1 bg-divider" aria-hidden />
                        ) : (
                            <div className="px-3 pb-1 text-meta font-medium text-text-subtle">{group.label}</div>
                        )}
                        {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = page === item.id;
                            const i = NAV_ITEMS.indexOf(item);
                            const btn = (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setPage(item.id)}
                                    aria-label={item.label}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                        "relative flex items-center gap-3 w-full rounded-md text-body font-medium transition-colors duration-120",
                                        collapsed ? "h-10 justify-center" : "h-9 px-3",
                                        active ? "text-text" : "text-text-muted hover:bg-surface-2 hover:text-text"
                                    )}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="nav-pill"
                                            transition={SPRING}
                                            className="absolute inset-0 rounded-md bg-card shadow-[var(--shadow-frame)]"
                                            aria-hidden
                                        />
                                    )}
                                    <Icon size={16} className="relative shrink-0" />
                                    {!collapsed && <span className="relative flex-1 text-left truncate">{item.label}</span>}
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
                    </div>
                ))}
            </nav>

            {/* Footer */}
            <div className="p-3 flex flex-col gap-0.5">
                <FooterButton collapsed={collapsed} icon={Download} label="Export" onClick={() => setShowExport(true)} />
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
                    icon={theme === "dark" ? Sun : Moon}
                    label={theme === "dark" ? "Light theme" : "Dark theme"}
                    onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                />
                <FooterButton
                    collapsed={collapsed}
                    icon={collapsed ? PanelLeftOpen : PanelLeftClose}
                    label={collapsed ? "Expand sidebar" : "Collapse"}
                    onClick={toggleSidebar}
                />
                <div className="h-px my-1 bg-divider" aria-hidden />
                <FooterButton collapsed={collapsed} icon={Settings} label="Settings" onClick={() => setShowSettings(true)} />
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
                "flex items-center gap-3 w-full rounded-md text-body transition-colors duration-120 text-text-muted hover:bg-surface-2 hover:text-text",
                collapsed ? "h-10 justify-center" : "h-9 px-3",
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
