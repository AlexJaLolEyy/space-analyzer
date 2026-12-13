import { MotionConfig } from "motion/react"
import { createContext, use, useEffect } from "react"
import { resetColorCache } from "../../lib/colors"
import { useSettingsStore, type Theme } from "../../stores/settingsStore"

type ThemeProviderProps = {
    children: React.ReactNode
}

type ThemeProviderState = {
    theme: Theme
    setTheme: (theme: Theme) => void
}

const ThemeProviderContext = createContext<ThemeProviderState | undefined>(undefined)

export const TONES = ["warm", "cool", "neutral", "stone"] as const
export const ACCENTS = ["neutral", "blue", "ocean", "forest", "teal", "wine", "pink", "violet"] as const

export function ThemeProvider({ children }: ThemeProviderProps) {
    const theme = useSettingsStore((s) => s.theme)
    const setTheme = useSettingsStore((s) => s.setTheme)
    const baseTone = useSettingsStore((s) => s.baseTone)
    const accentColor = useSettingsStore((s) => s.accentColor)
    const reduceTransparency = useSettingsStore((s) => s.reduceTransparency)
    const reduceMotion = useSettingsStore((s) => s.reduceMotion)

    // light / dark class (follows the system when theme is "system")
    useEffect(() => {
        const root = window.document.documentElement
        const mq = window.matchMedia("(prefers-color-scheme: dark)")
        const apply = () => {
            const resolved = theme === "system" ? (mq.matches ? "dark" : "light") : theme
            root.classList.remove("light", "dark")
            root.classList.add(resolved)
            resetColorCache()
        }
        apply()
        if (theme !== "system") return
        mq.addEventListener("change", apply)
        return () => mq.removeEventListener("change", apply)
    }, [theme])

    // base tone, accent, transparency and motion classes
    useEffect(() => {
        const root = window.document.documentElement
        TONES.forEach((t) => root.classList.remove(`tone-${t}`))
        ACCENTS.forEach((a) => root.classList.remove(`accent-${a}`))
        root.classList.add(`tone-${baseTone}`, `accent-${accentColor}`)
        root.classList.toggle("reduce-transparency", reduceTransparency)
        root.classList.toggle("reduce-motion", reduceMotion)
        resetColorCache()
    }, [baseTone, accentColor, reduceTransparency, reduceMotion])

    return (
        <ThemeProviderContext.Provider value={{ theme, setTheme }}>
            <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>{children}</MotionConfig>
        </ThemeProviderContext.Provider>
    )
}

export const useTheme = () => {
    const context = use(ThemeProviderContext)
    if (context === undefined) throw new Error("useTheme must be used within a ThemeProvider")
    return context
}
