import { AnimatePresence, motion } from "framer-motion";
import { lazy, Profiler, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "../../lib/ipc";
import { tBase } from "../../lib/motion";
import { recordRender } from "../../lib/perf";
import { isSyntheticNode, matchesTypeFilter } from "../../lib/typeFilter";
import { findNodeByPath, useScanStore } from "../../stores/scanStore";
import { useSettingsStore } from "../../stores/settingsStore";
import type { ScanNode, SearchHit } from "../../types/scan";
import { EmptyState } from "../ui/EmptyState";
import { ViewChartErrorBoundary } from "../ui/ViewChartErrorBoundary";
import { ExploreToolbar } from "./ExploreToolbar";
import { ListView } from "./ListView";
const PieChartView = lazy(() => import("./PieChartView").then((m) => ({ default: m.PieChartView })));
const BarChartView = lazy(() => import("./BarChartView").then((m) => ({ default: m.BarChartView })));
const TreemapView = lazy(() => import("./TreemapView").then((m) => ({ default: m.TreemapView })));

function hitToScanNode(h: SearchHit): ScanNode {
    return {
        name: h.name,
        path: h.path,
        size: h.size,
        alloc: h.alloc,
        is_dir: h.is_dir,
        children: [],
        file_count: h.file_count,
        category: h.category,
        last_modified: h.last_modified,
        protected: h.protected,
    };
}

export function ViewContainer() {
    const scanTree = useScanStore((s) => s.scanTree);
    const currentNode = useScanStore((s) => findNodeByPath(s.scanTree, s.currentPath) ?? s.scanTree);
    const mergeChildren = useScanStore((s) => s.mergeChildren);
    const viewMode = useScanStore((s) => s.viewMode);
    const searchQuery = useScanStore((s) => s.searchQuery);
    const categoryFilter = useScanStore((s) => s.categoryFilter);
    const extFilter = useScanStore((s) => s.extFilter);
    const sizeMode = useSettingsStore((s) => s.sizeMode);

    const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
    const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const searchSeq = useRef(0);
    const fetchedRef = useRef(new Set<string>());

    const trimmedQuery = searchQuery.trim();

    useEffect(() => {
        if (!scanTree) {
            setSearchHits([]);
            return;
        }
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        if (!trimmedQuery) {
            searchSeq.current++;
            setSearchHits([]);
            return;
        }
        searchDebounceRef.current = setTimeout(() => {
            const seq = ++searchSeq.current;
            void (async () => {
                try {
                    const hits = await invoke<SearchHit[]>("search_nodes", {
                        query: trimmedQuery,
                        maxResults: 500,
                        onDisk: useSettingsStore.getState().sizeMode === "disk",
                    });
                    if (seq === searchSeq.current) setSearchHits(hits);
                } catch (e) {
                    console.error("search_nodes failed:", e);
                    if (seq === searchSeq.current) setSearchHits([]);
                }
            })();
        }, 280);
        return () => {
            if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        };
    }, [trimmedQuery, scanTree, sizeMode]);

    useEffect(() => {
        fetchedRef.current.clear();
    }, [scanTree]);

    useEffect(() => {
        if (!scanTree || !currentNode?.is_dir) return;
        const path = currentNode.path;
        const children = currentNode.children;
        const needsRefetch =
            children.length === 0 || (children.some(isSyntheticNode) && !fetchedRef.current.has(path));
        if (!needsRefetch) return;
        let cancelled = false;
        void (async () => {
            try {
                const ch = await invoke<ScanNode[]>("get_children", {
                    path,
                    childDepth: 1,
                });
                if (!cancelled) {
                    mergeChildren(path, ch);
                    fetchedRef.current.add(path);
                }
            } catch (e) {
                console.error("get_children failed:", e);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [scanTree, currentNode?.path, currentNode?.is_dir, currentNode?.children, mergeChildren]);

    const chartNode = useMemo(() => {
        if (!currentNode) return null;
        if (categoryFilter === "all" && extFilter === null) return currentNode;
        const children = currentNode.children.filter((c) => matchesTypeFilter(c, categoryFilter, extFilter));
        return { ...currentNode, children };
    }, [currentNode, categoryFilter, extFilter]);

    const listVirtualNode = useMemo((): ScanNode | null => {
        if (!currentNode || !scanTree) return null;
        if (trimmedQuery) {
            const children = searchHits.map(hitToScanNode);
            return {
                ...currentNode,
                name: "Search results",
                path: "__search__",
                children,
                size: children.reduce((a, c) => a + c.size, 0),
                is_dir: true,
                file_count: children.reduce((a, c) => a + c.file_count, 0),
                category: currentNode.category,
                last_modified: currentNode.last_modified,
                protected: false,
            };
        }
        const children =
            categoryFilter === "all" && extFilter === null
                ? currentNode.children
                : currentNode.children.filter((c) => matchesTypeFilter(c, categoryFilter, extFilter));
        return { ...currentNode, children };
    }, [currentNode, scanTree, trimmedQuery, searchHits, categoryFilter, extFilter]);


    const filteredNode = listVirtualNode;

    if (!scanTree || !currentNode || !filteredNode || !chartNode) {
        return <EmptyState title="No data to display" description="Run a scan first." />;
    }

    return (
        <div className="flex-1 flex flex-col w-full h-full overflow-hidden">
            <Profiler id="explore-toolbar" onRender={recordRender}>
                <ExploreToolbar folderPath={currentNode.path} />
            </Profiler>

            <AnimatePresence mode="wait">
                <motion.div
                    key={viewMode}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: tBase }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    className="flex-1 overflow-hidden relative surface-card m-4 flex flex-col min-h-0"
                >
                    {viewMode === "list" && (
                        <Profiler id="explore-list" onRender={recordRender}>
                            <ListView node={filteredNode} searchMode={!!trimmedQuery} />
                        </Profiler>
                    )}
                    {viewMode === "pie" && (
                        <Profiler id="explore-pie" onRender={recordRender}>
                            <ViewChartErrorBoundary label="Pie chart">
                                <Suspense fallback={null}>
                                    <PieChartView node={chartNode} />
                                </Suspense>
                            </ViewChartErrorBoundary>
                        </Profiler>
                    )}
                    {viewMode === "bar" && (
                        <Profiler id="explore-bar" onRender={recordRender}>
                            <ViewChartErrorBoundary label="Bar chart">
                                <Suspense fallback={null}>
                                    <BarChartView node={chartNode} />
                                </Suspense>
                            </ViewChartErrorBoundary>
                        </Profiler>
                    )}
                    {viewMode === "treemap" && (
                        <Profiler id="explore-treemap" onRender={recordRender}>
                            <ViewChartErrorBoundary label="Treemap">
                                <Suspense fallback={null}>
                                    <TreemapView node={currentNode} />
                                </Suspense>
                            </ViewChartErrorBoundary>
                        </Profiler>
                    )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}