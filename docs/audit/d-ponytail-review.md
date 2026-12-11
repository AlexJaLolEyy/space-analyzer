# Ponytail review: `v2` → `HEAD`

**Scope:** `git diff v2...HEAD` (≈30 commits, 90 files). **Assumed load:** one person on their own Windows PC running the Tauri desktop app — not a multi-user server.

## What this change does

This branch is the v2.1 production-polish work: faster Explore and list rendering, cached IPC for dashboard pages, safer Windows cleanup, richer file-type and game detection, UI theme and layout polish, and dev-only performance tooling. The Rust side gains filtered tree APIs, hardened cleanup guards, and removable drive typing; the React side gains query caching, truncated-folder refetch, and many page-level UX updates.

## Findings

### Must fix

_(none — no confirmed crash, security hole, or delete-outside-allow-list path in the reviewed code)_

### Should fix

1. - [severity: med] [src-tauri/src/commands/cleanup.rs:554-560] Emptying the Recycle Bin can succeed but `CleanResult.removed` is always `0` because `entries("recycle")` returns no paths while the special-case branch still uses `list.len()` for the success count. - On recycle clean success, set `removed` from `recycle_bin_stats()` item count (or `1` when bytes were non-zero), not `list.len()`. - conflicts with spec: no

2. - [severity: med] [src/lib/queryCache.ts:57] and [src/lib/queryCache.ts:92] `useCachedInvoke` lists the `args` object in hook dependencies; callers pass fresh `{ n: 5 }` literals every render, so the effect re-runs on each parent render and can fire overlapping `invoke` calls for the same cache key before the first finishes. - Depend only on `key` (or a stable `JSON.stringify(args)`), not the `args` reference. - conflicts with spec: no

3. - [severity: med] [src/lib/refresh.ts:12] `refreshPath` still calls `get_children` with `childDepth: 2`, which reintroduces huge child/grandchild payloads after cleanup or folder refresh — the same pattern Explore was changed to fix (`childDepth: 1` in ViewContainer). - Change `childDepth` to `1` here (and anywhere else that still uses `2`). - conflicts with spec: yes

4. - [severity: med] [src/components/pages/OverviewPage.tsx:73-76] The “Reclaimable space” / cleanup suggestion total sums every category with `action !== "manual"`, including `installers` (`action: "list"`), so the UI overstates one-click reclaimable bytes until the user manually picks installers. - Sum only categories where `action === "clean"` (match Cleanup page “Clean all safe” semantics or label list-sized bytes separately). - conflicts with spec: yes

5. - [severity: med] [src-tauri/src/commands/cleanup.rs:82-159] and [src-tauri/src/commands/cleanup.rs:530-583] New cleanup safety (temp age, running browsers, reboot gate, allow-list deletes, symlink skip) has no automated test; a regression could delete outside allowed roots or skip needed guards. - Add focused Rust tests for `path_under_allowed`, temp age filtering, and reboot-pending `wupdate` behavior. - conflicts with spec: no

### Nice to have

6. - [severity: low] [src-tauri/src/utils/protected_path.rs:28-44] `is_protected_path` still hard-codes the same name lists as `PROTECTED_NAMES` instead of reusing the shared constant (v2.1 plan asked to keep one list). - Build component/file checks from `PROTECTED_NAMES` so a future name change cannot drift. - conflicts with spec: yes

7. - [severity: low] [README.md:14] and [README.md:22] README still advertises Sunburst view and the Black Holes panel; the app no longer exposes them (`defaultViewMode` migrates away from sunburst; no Black Holes UI in `src/`). - Update README features to match the shipped UI. - conflicts with spec: yes

8. - [severity: low] [src/lib/queryCache.ts:14-22] `invalidateCache` is exported but never called; invalidation relies entirely on `scanVersion` in the cache key. - Delete the helper or call it from scan mutations that do not bump `scanVersion` (e.g. after cleanup if you stop full-tree refresh). - conflicts with spec: no

9. - [severity: low] [src-tauri/src/commands/cleanup.rs:499-500] `remove_entry` returns `true` when `symlink_metadata` fails, so already-deleted paths count as `removed` in `CleanResult`. - Return `true` only after a successful delete, or treat missing files as neither removed nor failed. - conflicts with spec: no

10. - [severity: low] [src/components/pages/CleanupPage.tsx:110] Cleanup page header total uses the same `action !== "manual"` sum as Overview, inflating “could be reclaimed” with pick-list installers. - Use `action === "clean"` for the headline total, consistent with fix 4. - conflicts with spec: yes

## Verdict

**Verdict: fix 2, 3, and 4 first** (recycle result count, refresh `childDepth`, and reclaimable totals). Then add cleanup tests (5) and align README / protected-name dedupe when convenient.

**Lean:** ~15–25 lines possible (protected_path reuse, drop unused `invalidateCache` or wire it, reclaimable filter one-liner).

**Not checked:** Full interactive pass on every page, production `bun tauri build`, and whether app icons render correctly for all `.exe` sources on Windows.