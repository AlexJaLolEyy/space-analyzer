import { Window } from "@tauri-apps/api/window";
import { AnimatePresence } from "motion/react";
import { Copy, Minus, Settings, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { AppIcon } from "../brand/AppIcon";
import { ThemeToggle } from "../theme/ThemeToggle";
import { SettingsPanel } from "../features/SettingsPanel";
import { useUiStore } from "../../stores/uiStore";

const appWindow = new Window("main");

export function TitleBar() {
    const [isMaximized, setIsMaximized] = useState(false);
    const showSettings = useUiStore((s) => s.showSettings);
    const setShowSettings = useUiStore((s) => s.setShowSettings);

    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

    useEffect(() => {
        if (!isTauri) return;

        const updateMaximized = async () => {
            setIsMaximized(await appWindow.isMaximized());
        };

        const unlisten = appWindow.onResized(() => {
            updateMaximized();
        });

        updateMaximized();

        return () => {
            unlisten.then((f) => f());
        };
    }, [isTauri]);

    const handleMinimize = () => isTauri && appWindow.minimize();
    const handleMaximize = async () => {
        if (!isTauri) return;
        await appWindow.toggleMaximize();
        setIsMaximized(await appWindow.isMaximized());
    };
    const handleClose = () => isTauri && appWindow.close();

    return (
        <>
            <div
                data-tauri-drag-region
                className="bg-surface flex items-center justify-between h-10 border-0 border-b border-border select-none z-30"
            >
                <div className="flex items-center gap-2 px-4 pointer-events-auto">
                    <AppIcon size={16} />
                    <span className="text-meta font-semibold text-text-muted">Space Analyzer</span>
                </div>
                <div className="flex h-full items-center">
                    <ThemeToggle />
                    <button
                        type="button"
                        onClick={() => setShowSettings(!showSettings)}
                        aria-label="Settings"
                        className={`flex items-center justify-center w-10 h-full hover:bg-muted transition-colors ${showSettings ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                    >
                        <Settings className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        onClick={handleMinimize}
                        aria-label="Minimize"
                        className="flex items-center justify-center w-12 h-full hover:bg-muted transition-colors ml-1"
                    >
                        <Minus className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        onClick={handleMaximize}
                        aria-label={isMaximized ? "Restore" : "Maximize"}
                        className="flex items-center justify-center w-12 h-full hover:bg-muted transition-colors"
                    >
                        {isMaximized ? (
                            <Copy className="w-3 h-3 rotate-180" />
                        ) : (
                            <Square className="w-3 h-3" />
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Close"
                        className="flex items-center justify-center w-12 h-full hover:bg-destructive hover:text-destructive-foreground transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <AnimatePresence>
                {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
            </AnimatePresence>
        </>
    );
}
