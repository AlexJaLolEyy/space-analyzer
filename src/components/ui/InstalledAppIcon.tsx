import { AppWindow, Gamepad2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { invoke } from "../../lib/ipc";
import { cn } from "../../lib/utils";

const iconCache = new Map<string, string | null>();

interface InstalledAppIconProps {
    iconPath: string;
    kind: "game" | "app";
    className?: string;
}

/** Lazy-loads a Windows app icon via `get_app_icon`. */
export function InstalledAppIcon({ iconPath, kind, className }: InstalledAppIconProps) {
    const ref = useRef<HTMLSpanElement>(null);
    const [src, setSrc] = useState<string | null>(() => {
        const k = iconPath.trim().toLowerCase();
        return k ? iconCache.get(k) ?? null : null;
    });
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el || !iconPath.trim()) return;
        const obs = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setVisible(true);
                    obs.disconnect();
                }
            },
            { rootMargin: "80px" }
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, [iconPath]);

    useEffect(() => {
        if (!visible || !iconPath.trim()) return;
        const key = iconPath.trim().toLowerCase();
        if (iconCache.has(key)) {
            setSrc(iconCache.get(key) ?? null);
            return;
        }
        let cancelled = false;
        void invoke<string | null>("get_app_icon", { path: iconPath }).then((url) => {
            iconCache.set(key, url);
            if (!cancelled) setSrc(url);
        });
        return () => {
            cancelled = true;
        };
    }, [visible, iconPath]);

    const Fallback = kind === "game" ? Gamepad2 : AppWindow;

    return (
        <span
            ref={ref}
            className={cn(
                "shrink-0 size-7 rounded-md bg-accent-soft text-accent-text flex items-center justify-center overflow-hidden",
                className
            )}
        >
            {src ? (
                <img src={src} alt="" className="size-full object-cover" />
            ) : (
                <Fallback size={15} strokeWidth={1.75} aria-hidden />
            )}
        </span>
    );
}