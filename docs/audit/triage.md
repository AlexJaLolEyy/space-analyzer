# Audit triage

| Finding | Action | Reason |
|---------|--------|--------|
| queryCache args deps | **fix** | Stable `argsKey`; stops redundant IPC |
| MainWorkspace static pages | **fix** | Lazy-loaded sidebar pages + Suspense |
| ScanProgress progressbar | **fix** | ARIA on scan track |
| DriveSelector parallel IPC | **fix** | `Promise.all` for recent + quick folders |
| Tooltip passive scroll | **fix** | Performance guideline |
| duplicates.rs drop order | **fix** | Edition 2024 warning |
| refresh.ts childDepth 2 | **skip (conflicts)** | v2.1 refresh path spec |
| Overview/Cleanup reclaimable sum | **skip (conflicts)** | v2.1 overview semantics |
| protected_path drift / README | **ask user** | Doc + DRY cleanup |
| recycle removed count | **fix** | `recycle_bin_stats` item count before empty |
| cleanup safety tests | **ask user** | Scope |
| useDrives dedup / Settings selectors | **defer** | Larger refactors |
| startTransition on setPage | **defer** | Measure first with PerfOverlay |

Skills installed under `.agents/skills/` (not committed). `b-web-design-guidelines.md` committed; high-severity non-conflicting items (window/sidebar names, toast live region, confirm dialog semantics, cleanup confirms, `color-scheme`, scan status live) addressed in follow-up commit. Remaining: ListView listbox, focus traps on Settings/Export, spec-conflicting placeholder/checkbox duplicates.