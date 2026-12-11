# Audit: Vercel React best practices

**Scope:** `src/components`, `src/lib`, `src/hooks`, `src/stores`, `src/MainWorkspace.tsx` — Vite + Tauri client SPA (Next.js / RSC / `server-*` rules omitted as not applicable).

**Reference:** `.agents/skills/vercel-react-best-practices/SKILL.md` (Jan 2026).

---

- [severity: high] [src/lib/queryCache.ts:92] `useCachedInvoke` lists `args` in the effect dependency array by reference; callers pass fresh object literals each render (e.g. `{ n: 5 }`, `{ path: root }`), so the effect re-runs every parent render even when the serialized cache key is unchanged—risking redundant `setState`, effect churn, and duplicate IPC when the cache misses or races.
- suggested change: Depend only on a stable serialized args key (already computed for `key`), or require callers to `useMemo` args; normalize `args` inside the hook with `JSON.stringify` for the effect deps; avoid including the raw `args` object in `reload`'s `useCallback` deps the same way.
- conflicts with spec: no

- [severity: high] [src/MainWorkspace.tsx:10] All sidebar pages (`AppsPage`, `CleanupPage`, `DuplicatesPage`, `LargestPage`, `OverviewPage`, `TypesPage`) are statically imported, so their code (pages, `useCachedInvoke` targets, duplicate finder UI, etc.) ships in the main chunk even when the user only uses Explore + Overview (`bundle-dynamic-imports` / route-level splitting).
- suggested change: `React.lazy` each page (mirror `ViewContainer` chart splitting) and wrap the `{page === …}` block in `Suspense` with a light fallback; optionally preload the chunk on sidebar hover (`bundle-preload`).
- conflicts with spec: no

- [severity: med] [src/hooks/useScanDrive.ts:9] `useScanDrive` calls `useDrives`, which fetches drives in a local `useEffect` per hook instance; `Sidebar` and `OverviewPage` mount together after a scan, causing duplicate `list_drives` IPC and duplicate loading state (`client-swr-dedup` / shared client cache).
- suggested change: Hoist drive list into a zustand store or a module-level cached hook/SWR with deduplication and share it across `DriveSelector`, `Sidebar`, and `OverviewPage`.
- conflicts with spec: no

- [severity: med] [src/hooks/useDrives.ts:10] Drive fetch runs once per mount with no cross-component deduplication or invalidation API; leaving the drive picker and opening a scan triggers another full fetch.
- suggested change: Same shared store/cache as above; expose `refreshDrives()` for explicit invalidation after admin relaunch.
- conflicts with spec: no

- [severity: med] [src/components/drive/DriveSelector.tsx:72] `list_recent_scans` and `list_quick_folders` are awaited sequentially in separate `.then` chains though they are independent (`async-parallel`).
- suggested change: `void Promise.all([invoke(...), invoke(...)]).then(([recent, folders]) => { ... })` to halve startup latency on the empty state.
- conflicts with spec: no

- [severity: med] [src/components/features/SettingsPanel.tsx:141] `useSettingsStore()` without a selector subscribes to the entire persisted settings slice; any setting change re-renders the full panel including heavy tabs (`rerender-derived-state` / narrow subscriptions).
- suggested change: Select only fields needed per tab, or split tab bodies into child components with focused selectors; use `useShallow` when selecting multiple fields.
- conflicts with spec: no

- [severity: med] [src/components/views/ViewContainer.tsx:57] Eight separate `useScanStore` / `useSettingsStore` selectors run on every store update, and the `currentNode` selector runs `findNodeByPath` on each notification even when only unrelated fields (e.g. `selectedPaths`) change.
- suggested change: Combine related fields with `useShallow` and a single selector, or derive `currentNode` in a memo that depends on `scanTree` + `currentPath` only; avoid recomputing path walks on selection-only updates.
- conflicts with spec: no

- [severity: med] [src/components/views/ViewContainer.tsx:138] `get_children` effect depends on `currentNode?.children` (array reference); `mergeChildren` updates often retrigger the effect and can cause extra IPC while browsing.
- suggested change: Narrow deps to `currentNode?.path`, synthetic-child detection via a stable signature (e.g. child count + first synthetic flag), or gate refetch with `fetchedRef` + explicit invalidation on `scanVersion`.
- conflicts with spec: no

- [severity: med] [src/MainWorkspace.tsx:226] Global `window` `keydown` / `mouseup` listeners overlap with `CommandPalette`, `ScanProgress`, and `SettingsPanel` each registering their own `keydown` handlers (`client-event-listeners`).
- suggested change: Centralize shortcuts in one listener (or a tiny keyboard manager hook) and dispatch by priority/context; child overlays only handle keys they own when focused/open.
- conflicts with spec: no

- [severity: med] [src/components/ui/CommandPalette.tsx:46] Two separate `useEffect` hooks attach `keydown` listeners (Ctrl+K toggle and Escape while open) with overlapping concerns.
- suggested change: Merge into one listener registered for the component lifetime; branch on `open` inside the handler.
- conflicts with spec: no

- [severity: med] [src/lib/refresh.ts:116] After Turbo `quick_refresh`, folder refresh walks `currentPath` with sequential `await refreshPath(p)` (`async-parallel`).
- suggested change: Collect distinct paths and `await Promise.all(paths.map(refreshPath))` where paths are independent, or batch in a single backend command if available.
- conflicts with spec: no

- [severity: med] [src/lib/refresh.ts:143] `refreshChanged` rescans multiple directories with `for (const d of dirs) await rescanPath(d)` when not on Turbo journal path.
- suggested change: Parallelize with a concurrency limit (`Promise.all` on chunks) if the backend allows concurrent rescans; otherwise document serial requirement and dedupe `dirs`.
- conflicts with spec: no

- [severity: med] [src/MainWorkspace.tsx:373] Page switches use `setPage` inside animated `motion.div` without `startTransition`, so large unmount/mount work (e.g. `TypesPage`, `DuplicatesPage`) can block input (`rerender-transitions`).
- suggested change: Wrap `setPage` in `startTransition` for sidebar navigation; keep urgent UI (active nav highlight) in sync via `useTransition` pending state.
- conflicts with spec: no

- [severity: med] [src/components/views/ViewContainer.tsx:96] Search results apply via `setSearchHits` on every debounced IPC completion without marking updates as non-urgent; typing can compete with heavy list/chart siblings (`rerender-transitions` / `useDeferredValue`).
- suggested change: `startTransition(() => setSearchHits(hits))` or defer the virtualized list input with `useDeferredValue(trimmedQuery)`.
- conflicts with spec: no

- [severity: med] [lib/nav.ts:1] `NAV_ITEMS` imports many icons from the `lucide-react` package entry (`bundle-barrel-imports`); the module is pulled through `Sidebar`, `CommandPalette`, and `MainWorkspace` shortcuts.
- suggested change: Import per-icon paths (e.g. `lucide-react/dist/esm/icons/layout-dashboard`) or ensure the Vite `lucide-react` optimizer plugin is configured project-wide; keep icon maps in lazily loaded chunks where possible.
- conflicts with spec: no

- [severity: med] [src/components/views/ExploreToolbar.tsx:1] Twelve icons imported from `lucide-react` in the Explore toolbar chunk hot path (`bundle-barrel-imports`).
- suggested change: Direct per-icon imports or a small local icon map loaded with the explore route only (already code-split via lazy charts, but toolbar ships with `ViewContainer`).
- conflicts with spec: no

- [severity: low] [src/MainWorkspace.tsx:7] `PerfOverlay` and dev utilities are statically imported in the production workspace shell (`bundle-defer-third-party` / conditional dev).
- suggested change: `lazy(() => import(...))` gated on `perfEnabled()` or `import.meta.env.DEV` so release builds omit dev overlay code from the critical path.
- conflicts with spec: no

- [severity: low] [src/MainWorkspace.tsx:13] `ExportDialog` is always imported; export is occasional (`bundle-conditional`).
- suggested change: Lazy-load `ExportDialog` when `showExport` becomes true (already wrapped in `AnimatePresence`).
- conflicts with spec: no

- [severity: low] [src/components/views/TreemapView.tsx:36] Tooltip position uses a `requestAnimationFrame` loop for the entire hover lifetime, doing layout reads every frame (`js-request-idle-callback` / event-driven updates).
- suggested change: Position on `pointermove` (store in ref) and update transform once per move, or use CSS `position: fixed` with `clientX`/`clientY` in the event handler.
- conflicts with spec: no

- [severity: low] [src/components/ui/Tooltip.tsx:46] `scroll` listener on `window` is not marked `{ passive: true }` (`client-passive-event-listeners`).
- suggested change: `addEventListener("scroll", onScroll, { passive: true, capture: true })` since `place` does not call `preventDefault`.
- conflicts with spec: no

- [severity: low] [src/lib/perf.ts:40] `perfEnabled()` reads `localStorage` on every check when not in DEV (`js-cache-storage`).
- suggested change: Cache the flag at module init and refresh only when toggled (e.g. via storage event or explicit `setPerfEnabled`).
- conflicts with spec: no

- [severity: low] [src/MainWorkspace.tsx:66] Elevation bootstrap always awaits `get_privilege_status` before reading local `skipElevationPrompt` / `onboardingDone` from settings (`async-cheap-condition-before-await`).
- suggested change: Read cheap local flags first; skip IPC when onboarding is incomplete or user opted out; only then call `get_privilege_status`.
- conflicts with spec: no

- [severity: low] [src/components/theme/ThemeProvider.tsx:21] Six separate `useSettingsStore` subscriptions cause extra subscription bookkeeping and rerenders when unrelated settings change during onboarding/settings edits.
- suggested change: One `useShallow` selector for theme-related fields only.
- conflicts with spec: no

- [severity: low] [src/components/pages/DuplicatesPage.tsx:74] `filteredGroups` and `totalWasted` recompute on every render from potentially large `groups` arrays (`js-combine-iterations` / `rerender-derived-state`).
- suggested change: Wrap in `useMemo` keyed on `groups` and `searchQuery`.
- conflicts with spec: no

- [severity: low] [src/stores/settingsStore.ts:55] Legacy theme is read from `localStorage` at store init in addition to zustand `persist` (`client-localstorage-schema`—versioning is good, but dual keys add work).
- suggested change: One-time migration in `persist` `migrate` only; remove `LEGACY_THEME_KEY` read after v3 migration path runs.
- conflicts with spec: no

## Notes (non-findings)

- Chart views (`PieChartView`, `BarChartView`, `TreemapView`) are already lazy-loaded in `ViewContainer`; list explore uses `@tanstack/react-virtual` appropriately.
- `refresh.ts` uses `Promise.all` for paired `get_node_info` / `get_children` in `refreshPath` (good `async-parallel` pattern).
- `settingsStore` persist `version` + `migrate` aligns with `client-localstorage-schema`.