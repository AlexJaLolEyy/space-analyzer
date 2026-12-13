import { AnimatePresence, motion } from "motion/react";
import { lazy, Profiler, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "../../lib/ipc";
import { exitTransition, DURATION, tBase } from "../../lib/motion";
import { recordRender } from "../../lib/perf";
import { filterActive, isSyntheticNode } from "../../lib/typeFilter";
import { findNodeByPath, useScanStore } from "../../stores/scanStore";
import { useSettingsStore } from "../../stores/settingsStore";
import type { ScanNode, SearchHit } from "../../types/scan";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { errorMessage } from "../../lib/errors";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewChartErrorBoundary } from "../ui/ViewChartErrorBoundary";
import { ExploreToolbar } from "./ExploreToolbar";
import { ListView } from "./ListView";
import { FolderTree } from "./FolderTree";
import { Splitter } from "../ui/Splitter";
import { StatusBar } from "../layout/StatusBar";
import { TREE_WIDTH_DEFAULT, useUiStore } from "../../stores/uiStore";
const PieChartView = lazy(() => import("./PieChartView").then((m) => ({ default: m.PieChartView })));
const BarChartView = lazy(() => import("./BarChartView").then((m) => ({ default: m.BarChartView })));
const TreemapView = lazy(() => import("./TreemapView").then((m) => ({ default: m.TreemapView })));

interface FilteredChild {
    path: string;
    size: number;
    alloc: number;
    count: number;
}

const TREE_MIN = 160;
const LIST_MIN = 280;
const CENTER_MIN = 280;
/** Narrowest the table content gets before its pane scrolls sideways. */
const LIST_CONTENT_MIN = 720;
const NARROW_QUERY = "(max-width: 1279px)";

function useNarrow() {
    const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_QUERY).matches);
    useEffect(() => {
        const mq = window.matchMedia(NARROW_QUERY);
        const on = () => setNarrow(mq.matches);
        mq.addEventListener("change", on);
        return () => mq.removeEventListener("change", on);
    }, []);
    return narrow;
}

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

function normPath(p: string) {
    return p.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
}

function applyFolderFilter(node: ScanNode, map: Map<string, FilteredChild>): ScanNode {
    const children = node.children
        .map((c) => {
            const m = map.get(normPath(c.path));
            if (!m) return null;
            return { ...c, size: m.size, alloc: m.alloc, file_count: m.count };
        })
        .filter((c): c is ScanNode => c !== null);
    return { ...node, children };
}

export function ViewContainer() {
    const scanTree = useScanStore((s) => s.scanTree);
    const scanVersion = useScanStore((s) => s.scanVersion);
    const currentNode = useScanStore((s) => findNodeByPath(s.scanTree, s.currentPath) ?? s.scanTree);
    const mergeChildren = useScanStore((s) => s.mergeChildren);
    const viewMode = useScanStore((s) => s.viewMode);
    const searchQuery = useScanStore((s) => s.searchQuery);
    const categoryFilter = useScanStore((s) => s.categoryFilter);
    const extFilter = useScanStore((s) => s.extFilter);
    const sizeMode = useSettingsStore((s) => s.sizeMode);
    const treeWidth = useUiStore((s) => s.treeWidth);
    const setTreeWidth = useUiStore((s) => s.setTreeWidth);
    const listWidth = useUiStore((s) => s.listWidth);
    const setListWidth = useUiStore((s) => s.setListWidth);
    const treeOpen = useUiStore((s) => s.treeOpen);
    const narrow = useNarrow();

    const rowRef = useRef<HTMLDivElement>(null);
    const [rowWidth, setRowWidth] = useState(0);
    const hasData = !!scanTree && !!currentNode;
    useLayoutEffect(() => {
        const el = rowRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setRowWidth(el.clientWidth));
        ro.observe(el);
        setRowWidth(el.clientWidth);
        return () => ro.disconnect();
    }, [hasData]);

    const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
    const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const searchSeq = useRef(0);
    const fetchedRef = useRef(new Set<string>());
    const [loadError, setLoadError] = useState<{ what: string; detail: string } | null>(null);
    const [retryTick, setRetryTick] = useState(0);
    const [filteredMap, setFilteredMap] = useState<Map<string, FilteredChild> | null>(null);

    const trimmedQuery = searchQuery.trim();
    const filtering = filterActive(categoryFilter, extFilter);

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
        setFilteredMap(null);
    }, [scanTree]);

    useEffect(() => {
        if (!scanTree || !currentNode?.is_dir) return;
        const path = currentNode.path;
        const children = currentNode.children;
        const needsRefetch =
            children.length === 0 || (children.some(isSyntheticNode) && !fetchedRef.current.has(path));
        if (!needsRefetch) return;
        let cancelled = false;
        setLoadError((e) => (e?.what === "this folder" ? null : e));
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
                if (!cancelled) setLoadError({ what: "this folder", detail: errorMessage(e) });
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [scanTree, currentNode?.path, currentNode?.is_dir, currentNode?.children, mergeChildren, retryTick]);

    useEffect(() => {
        if (!currentNode?.is_dir || !filtering || trimmedQuery) {
            setFilteredMap(null);
            return;
        }
        let cancelled = false;
        setLoadError((e) => (e?.what === "the filtered view" ? null : e));
        void (async () => {
            try {
                const rows = await invoke<FilteredChild[]>("get_filtered_children", {
                    path: currentNode.path,
                    category: categoryFilter === "all" ? null : categoryFilter,
                    ext: extFilter,
                });
                if (cancelled) return;
                setFilteredMap(new Map(rows.map((r) => [normPath(r.path), r])));
            } catch (e) {
                console.error("get_filtered_children failed:", e);
                if (!cancelled) setLoadError({ what: "the filtered view", detail: errorMessage(e) });
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [currentNode?.path, categoryFilter, extFilter, scanVersion, filtering, trimmedQuery, currentNode?.is_dir, retryTick]);

    const chartNode = useMemo(() => {
        if (!currentNode) return null;
        if (trimmedQuery) return currentNode;
        if (!filtering || !filteredMap) return currentNode;
        return applyFolderFilter(currentNode, filteredMap);
    }, [currentNode, filtering, trimmedQuery, filteredMap]);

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
        if (!filtering) return currentNode;
        if (!filteredMap) return currentNode;
        return applyFolderFilter(currentNode, filteredMap);
    }, [currentNode, scanTree, trimmedQuery, searchHits, filtering, filteredMap]);

    const filteredNode = listVirtualNode;
    const chartSuspense = <Skeleton className="m-4 flex-1 min-h-[200px]" />;

    if (!scanTree || !currentNode || !filteredNode || !chartNode) {
        return <EmptyState title="No data to display" description="Run a scan first." />;
    }

    const showTree = !narrow || treeOpen;
    const paneW = Math.max(0, rowWidth);
    const treePx = showTree ? Math.min(Math.max(TREE_MIN, treeWidth), Math.max(TREE_MIN, paneW - LIST_MIN - CENTER_MIN)) : 0;
    const listMax = Math.max(LIST_MIN, paneW - treePx - CENTER_MIN);
    const listPx = Math.min(listMax, Math.max(LIST_MIN, listWidth ?? Math.round(paneW * 0.45)));

    return (
        <div className="flex-1 flex flex-col w-full h-full overflow-hidden">
            <Profiler id="explore-toolbar" onRender={recordRender}>
                <ExploreToolbar folderPath={currentNode.path} narrow={narrow} />
            </Profiler>

            <div ref={rowRef} className="flex-1 flex min-h-0 overflow-hidden">
                {showTree && (
                    <>
                        <div className="shrink-0 min-h-0 overflow-hidden" style={{ width: treePx }}>
                            <Profiler id="explore-tree" onRender={recordRender}>
                                <FolderTree />
                            </Profiler>
                        </div>
                        <Splitter
                            label="Resize folder tree"
                            value={treePx}
                            min={TREE_MIN}
                            max={Math.max(TREE_MIN, paneW - listPx - CENTER_MIN)}
                            direction={1}
                            onChange={setTreeWidth}
                            onReset={() => setTreeWidth(TREE_WIDTH_DEFAULT)}
                        />
                    </>
                )}

                <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={viewMode}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, transition: tBase }}
                            exit={{ opacity: 0, transition: exitTransition(DURATION.base) }}
                            className="flex-1 overflow-hidden relative flex flex-col min-h-0"
                        >
                            {viewMode === "treemap" && (
                                <Profiler id="explore-treemap" onRender={recordRender}>
                                    <ViewChartErrorBoundary label="Treemap">
                                        <Suspense fallback={chartSuspense}>
                                            <TreemapView node={currentNode} />
                                        </Suspense>
                                    </ViewChartErrorBoundary>
                                </Profiler>
                            )}
                            {viewMode === "pie" && (
                                <Profiler id="explore-pie" onRender={recordRender}>
                                    <ViewChartErrorBoundary label="Pie chart">
                                        <Suspense fallback={chartSuspense}>
                                            <PieChartView node={chartNode} />
                                        </Suspense>
                                    </ViewChartErrorBoundary>
                                </Profiler>
                            )}
                            {viewMode === "bar" && (
                                <Profiler id="explore-bar" onRender={recordRender}>
                                    <ViewChartErrorBoundary label="Bar chart">
                                        <Suspense fallback={chartSuspense}>
                                            <BarChartView node={chartNode} />
                                        </Suspense>
                                    </ViewChartErrorBoundary>
                                </Profiler>
                            )}
                        </motion.div>
                    </AnimatePresence>
                </div>

                <Splitter
                    label="Resize table"
                    value={listPx}
                    min={LIST_MIN}
                    max={listMax}
                    direction={-1}
                    onChange={setListWidth}
                    onReset={() => setListWidth(null)}
                />
                <div className="shrink-0 min-h-0 overflow-x-auto overflow-y-hidden scrollbar-slim" style={{ width: listPx }}>
                    <div className="h-full flex flex-col" style={{ minWidth: LIST_CONTENT_MIN }}>
                        {loadError ? (
                            <ErrorState
                                title={loadError.what}
                                detail={loadError.detail}
                                onRetry={() => setRetryTick((t) => t + 1)}
                            />
                        ) : (
                            <Profiler id="explore-list" onRender={recordRender}>
                                <ListView node={filteredNode} searchMode={!!trimmedQuery} />
                            </Profiler>
                        )}
                    </div>
                </div>
            </div>

            <StatusBar />
        </div>
    );
}
