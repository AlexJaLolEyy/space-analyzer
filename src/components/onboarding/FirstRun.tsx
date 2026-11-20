import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { formatBytes } from "../../lib/format";
import { popVariants, tBase } from "../../lib/motion";
import { cn } from "../../lib/utils";
import { useSettingsStore, type SizeUnit } from "../../stores/settingsStore";
import { useToastStore } from "../../stores/toastStore";
import { useUiStore } from "../../stores/uiStore";
import { AccentPicker, ThemePicker, TonePicker } from "../features/SettingsPanel";
import { Button } from "../ui/Button";

const UNITS: { id: SizeUnit; label: string; hint: string }[] = [
    { id: "windows", label: "Windows", hint: "Same numbers as Explorer" },
    { id: "decimal", label: "Decimal", hint: "1 kB = 1000 B" },
    { id: "binary", label: "Binary", hint: "1 KiB = 1024 B" },
];

const STEPS = 3;

/** Three quick, skippable steps shown once on a fresh install. */
export function FirstRun() {
    const done = useSettingsStore((s) => s.onboardingDone);
    const setDone = useSettingsStore((s) => s.setOnboardingDone);
    const sizeUnit = useSettingsStore((s) => s.sizeUnit);
    const setSizeUnit = useSettingsStore((s) => s.setSizeUnit);
    const isElevated = useUiStore((s) => s.isElevated);
    const [step, setStep] = useState(0);
    const [busy, setBusy] = useState(false);

    const finish = () => setDone(true);
    const restartTurbo = async () => {
        setBusy(true);
        try {
            setDone(true);
            await invoke("relaunch_as_admin", { path: null });
        } catch (e) {
            useToastStore.getState().addToast("error", `Could not restart in Turbo: ${e}`);
            setBusy(false);
        }
    };

    return (
        <AnimatePresence>
            {!done && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: tBase }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-surface-0/90"
                >
                    <motion.div
                        variants={popVariants}
                        initial="initial"
                        animate="animate"
                        className="surface-card shadow-pop w-full max-w-lg p-8"
                        role="dialog"
                        aria-label="Welcome to Space Analyzer"
                    >
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex gap-1.5" aria-label={`Step ${step + 1} of ${STEPS}`}>
                                {Array.from({ length: STEPS }).map((_, i) => (
                                    <span
                                        key={i}
                                        className={cn("h-1 w-8 rounded-full transition-colors duration-180", i <= step ? "bg-accent" : "bg-surface-3")}
                                    />
                                ))}
                            </div>
                            <button onClick={finish} className="text-xs text-text-muted hover:text-text transition-colors duration-120">
                                Skip setup
                            </button>
                        </div>

                        {step === 0 && (
                            <div className="space-y-5">
                                <div>
                                    <h2 className="text-xl font-semibold">Welcome to Space Analyzer</h2>
                                    <p className="text-sm text-text-muted mt-1">Pick a look. You can change it any time in Settings.</p>
                                </div>
                                <div className="space-y-4">
                                    <ThemePicker />
                                    <TonePicker />
                                </div>
                            </div>
                        )}

                        {step === 1 && (
                            <div className="space-y-5">
                                <div>
                                    <h2 className="text-xl font-semibold">Accent and units</h2>
                                    <p className="text-sm text-text-muted mt-1">A highlight colour and how sizes are written.</p>
                                </div>
                                <AccentPicker />
                                <div className="grid grid-cols-3 gap-2">
                                    {UNITS.map((u) => (
                                        <button
                                            key={u.id}
                                            onClick={() => setSizeUnit(u.id)}
                                            aria-pressed={sizeUnit === u.id}
                                            className={cn(
                                                "rounded-lg border p-3 text-left transition-colors duration-120",
                                                sizeUnit === u.id ? "border-accent bg-accent-soft" : "border-border hover:border-text-subtle"
                                            )}
                                        >
                                            <p className="text-sm font-medium">{u.label}</p>
                                            <p className="mono text-sm tabular-nums my-1">{formatBytes(1.5 * 1024 ** 3, 2, u.id)}</p>
                                            <p className="text-xs text-text-muted">{u.hint}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {step === 2 && (
                            <div className="space-y-5">
                                <div>
                                    <h2 className="text-xl font-semibold">Turbo scanning</h2>
                                    <p className="text-sm text-text-muted mt-1 leading-relaxed">
                                        On NTFS drives, Turbo reads the file table directly and scans in seconds instead of minutes. It needs
                                        administrator rights. Without them the app still works, just slower.
                                    </p>
                                </div>
                                {isElevated && <p className="text-sm text-ok">Turbo is already available in this session.</p>}
                            </div>
                        )}

                        <div className="flex items-center justify-between mt-8">
                            <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                                Back
                            </Button>
                            {step < STEPS - 1 ? (
                                <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
                                    Next
                                </Button>
                            ) : (
                                <div className="flex gap-2">
                                    <Button variant="secondary" onClick={finish}>
                                        Continue in Standard
                                    </Button>
                                    {!isElevated && (
                                        <Button variant="primary" onClick={restartTurbo} disabled={busy}>
                                            Restart in Turbo
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
