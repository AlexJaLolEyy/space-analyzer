import { ReactNode } from "react";
import { TitleBar } from "./TitleBar";

interface AppShellProps {
    children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
    return (
        <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground transition-colors duration-300">
            <a
                href="#main"
                onClick={(e) => {
                    e.preventDefault();
                    document.getElementById("main")?.focus();
                }}
                className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-skip focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-body focus:font-medium focus:text-primary-foreground"
            >
                Skip to content
            </a>
            <TitleBar />
            <main id="main" tabIndex={-1} className="flex-1 relative overflow-hidden flex flex-col outline-none">
                {children}
            </main>
        </div>
    );
}
