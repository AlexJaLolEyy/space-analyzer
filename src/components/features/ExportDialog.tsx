import { invoke } from "../../lib/ipc";
import { save } from "@tauri-apps/plugin-dialog";
import { CheckCircle2, Download, FileText as FileCsv, FileJson, X } from "lucide-react";
import { useState } from "react";
import { useFormatBytes } from "../../lib/format";
import { findNodeByPath, useScanStore } from "../../stores/scanStore";
import { useToastStore } from "../../stores/toastStore";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SegmentedControl } from "../ui/SegmentedControl";
interface ExportDialogProps {
    onClose: () => void;
}

export function ExportDialog({ onClose }: ExportDialogProps) {
    const fmt = useFormatBytes();
    const scanTree = useScanStore((s) => s.scanTree);
    const currentNode = useScanStore((s) => findNodeByPath(s.scanTree, s.currentPath) ?? s.scanTree);
    const addToast = useToastStore((s) => s.addToast);
    const [scope, setScope] = useState<"all" | "current">("all");
    const [done, setDone] = useState<"json" | "csv" | null>(null);
    const [busy, setBusy] = useState(false);

    const labelNode = scope === "all" ? scanTree : currentNode;

    // The backend streams the export straight to disk; nothing large passes through JS.
    const runExport = async (format: "json" | "csv") => {
        if (!scanTree || !currentNode || !labelNode) return;
        setBusy(true);
        try {
            const path = scope === "all" ? scanTree.path : currentNode.path;
            const base = labelNode.name.replace(/[:\\/]/g, "-");
            const dest = await save({
                defaultPath: `space-analyzer-${base}.${format}`,
                filters: [{ name: format.toUpperCase(), extensions: [format] }],
            });
            if (dest) {
                await invoke("export_scan", { path, dest, format });
                setDone(format);
            }
        } catch (e) {
            console.error("Export failed:", e);
            addToast("error", `Export failed: ${e}`);
        } finally {
            setBusy(false);
        }
    };
    const exportJSON = () => runExport("json");
    const exportCSV = () => runExport("csv");


    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent showCloseButton={false} aria-describedby={undefined} className="surface-overlay p-4 w-full max-w-md sm:max-w-md">
                <div className="flex items-center justify-between mb-5">
                    <DialogTitle className="font-semibold text-title flex items-center gap-2">
                        <Download size={16} className="text-text-muted" />
                        Export scan results
                    </DialogTitle>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="p-2 hover:bg-surface-2 rounded-md text-text-muted hover:text-text transition-colors duration-120"
                    >
                        <X size={16} />
                    </button>
                </div>

                {done ? (
                    <div className="text-center space-y-4 py-4">
                        <CheckCircle2 size={28} className="text-ok mx-auto" />
                        <p className="text-body font-medium">{done === "json" ? "JSON" : "CSV"} saved to the path you chose.</p>
                        <Button variant="default" onClick={onClose}>
                            Done
                        </Button>
                    </div>
                ) : (
                    <div className="space-y-5">
                        <div>
                            <p className="text-meta text-text-muted font-medium mb-2">Scope</p>
                            <SegmentedControl
                                value={scope}
                                onChange={setScope}
                                options={[
                                    { value: "all", label: "Entire scan" },
                                    { value: "current", label: "Current folder" },
                                ]}
                            />
                        </div>

                        {labelNode && (
                            <div className="px-3 py-2 bg-surface-2 rounded-md text-meta text-text-muted">
                                <span className="font-medium text-text">{labelNode.name}</span>
                                {" · "}
                                {fmt(labelNode.size)}, {labelNode.file_count.toLocaleString()} files
                            </div>
                        )}

                        <div>
                            <p className="text-meta text-text-muted font-medium mb-2">Format</p>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={exportJSON}
                                    disabled={!labelNode || busy}
                                    className="flex items-center gap-3 p-3 rounded-lg border border-border hover:bg-surface-2 transition-colors duration-120 text-body font-medium disabled:opacity-50 text-left"
                                >
                                    <FileJson size={18} className="text-text-muted shrink-0" />
                                    <span>
                                        JSON
                                        <span className="block text-meta font-normal text-text-muted">Full tree</span>
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={exportCSV}
                                    disabled={!labelNode || busy}
                                    className="flex items-center gap-3 p-3 rounded-lg border border-border hover:bg-surface-2 transition-colors duration-120 text-body font-medium disabled:opacity-50 text-left"
                                >
                                    <FileCsv size={18} className="text-text-muted shrink-0" />
                                    <span>
                                        CSV
                                        <span className="block text-meta font-normal text-text-muted">Flat list for Excel</span>
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}