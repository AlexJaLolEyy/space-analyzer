# Web interface guidelines audit

Scope: files from `git diff --name-only v2...HEAD -- src`. Rules: `.agents/skills/web-design-guidelines/references/command.md`. Spec for the conflict column: `.cursor/plans/v2_1_production_polish_80cc65f0.plan.md` (v2.1 production polish).

Already in good shape, so not listed below: list and duplicate results are virtualized; `prefers-reduced-motion` is covered by `index.css` and `MotionConfig reducedMotion="user"`; `Button` inherits the global `:focus-visible` ring; destructive file deletes go through an undo toast (that toast is still inaudible — see ToastProvider).

## src/components/layout/TitleBar.tsx

- [severity: med] [src/components/layout/TitleBar.tsx:57] Settings is an icon-only button whose only name is `title`, and the hint uses a Mac shortcut (`⌘,`) in a Windows app. - Set `aria-label="Settings"` and drop the shortcut, or show the real Ctrl shortcut. - conflicts with spec: no
- [severity: high] [src/components/layout/TitleBar.tsx:64] Minimize has no accessible name (icon only, no `title` or `aria-label`). - Add `aria-label="Minimize"`. - conflicts with spec: no
- [severity: high] [src/components/layout/TitleBar.tsx:70] Maximize / restore has no accessible name. - Add `aria-label={isMaximized ? "Restore" : "Maximize"}`. - conflicts with spec: no
- [severity: high] [src/components/layout/TitleBar.tsx:80] Close has no accessible name. - Add `aria-label="Close"`. - conflicts with spec: no

## src/components/layout/Sidebar.tsx

- [severity: high] [src/components/layout/Sidebar.tsx:88] Collapsed drive button is icon-only. The tooltip is `aria-describedby` on a wrapper, not the button’s name. - Set `aria-label` to the drive name (and “changes on disk” when the dot is showing). - conflicts with spec: no (plan §3.4 asks for a tooltip, not instead of a name)
- [severity: high] [src/components/layout/Sidebar.tsx:193] Collapsed nav items are icon-only buttons with no accessible name. - Set `aria-label={item.label}` on the button (tooltip can stay). - conflicts with spec: no (plan §3.4 removes the visible shortcut badge and shows a tooltip; a name does not bring the badge back)
- [severity: high] [src/components/layout/Sidebar.tsx:258] Collapsed footer actions (Export, Settings, Turbo, Collapse) are icon-only with no accessible name. - Set `aria-label={label}` on the button. - conflicts with spec: no
- [severity: med] [src/components/layout/Sidebar.tsx:167] Custom-path field has no label, `name`, `autoComplete`, or `spellCheck={false}`, uses `autoFocus` inside a menu, and `outline-none` plus `:focus` border instead of `:focus-visible`. - Label it (“Folder path”), turn spellcheck off, `autoComplete="off"`, and use a focus-visible ring. Drop `autoFocus` or keep it only as the single desktop field. - conflicts with spec: no
- [severity: low] [src/components/layout/Sidebar.tsx:171] Placeholder `C:\Custom\Path` does not end with `…`. - Use `C:\Folder…`. - conflicts with spec: no

## src/components/ui/ConfirmModal.tsx

- [severity: high] [src/components/ui/ConfirmModal.tsx:38] Confirm dialog is a plain overlay: no `role="dialog"`, `aria-modal`, labelled title, focus move, focus trap, Escape handler, or `overscroll-behavior: contain`. Backdrop is a clickable `div`. Screen-reader and keyboard users are not taken into the confirm. - Mark the panel as a modal dialog labelled by the `h2`, focus the cancel button, trap Tab, close on Escape, and set `overscroll-behavior: contain`. - conflicts with spec: no (plan §3.3 changes the visual shell and buttons; it does not forbid dialog semantics)
- [severity: med] [src/components/ui/ConfirmModal.tsx:71] Checkbox sits in a `<label>` and also has `aria-label` equal to that same text, so the name is read twice. - Let the wrapping label name the control (`aria-labelledby`) and do not pass a duplicate `aria-label`. - conflicts with spec: yes (plan §3.3 / §3.8 require `aria-label={checkbox.label}` on this checkbox)

## src/components/ui/ToastProvider.tsx

- [severity: high] [src/components/ui/ToastProvider.tsx:9] Toasts, including the delete Undo window, are not in an `aria-live` region, so the undo never gets announced. - Put `role="status"` and `aria-live="polite"` on the toast stack (assertive for errors). - conflicts with spec: no
- [severity: high] [src/components/ui/ToastProvider.tsx:39] Toast dismiss control is icon-only with no name. - Add `aria-label="Dismiss"`. - conflicts with spec: no

## src/components/ui/Checkbox.tsx

- [severity: low] [src/components/ui/Checkbox.tsx:20] Hit target is `size-4` (16px), under a comfortable click/touch target, and the checked icon is not marked decorative. - Grow the hit area with padding (keep the 16px box if the spec look must stay) and `aria-hidden` on the check. - conflicts with spec: yes (plan §3.8 specifies `size-4` and the check icon)

## src/components/ui/Popover.tsx

- [severity: med] [src/components/ui/Popover.tsx:45] Popover does not move focus into the panel, has no dialog/menu role, and has no `overscroll-behavior`. Escape and outside click only dismiss. - Focus the first item on open, restore focus on close, and use `role="menu"` or `dialog` as appropriate. - conflicts with spec: no (plan §3.4 / §3.6 add popovers for New scan and Type)

## src/components/ui/CommandPalette.tsx

- [severity: med] [src/components/ui/CommandPalette.tsx:82] Palette overlay is not `aria-modal` and does not set `overscroll-behavior: contain`. - Add both on the dialog surface (cmdk should keep focus inside). - conflicts with spec: no
- [severity: med] [src/components/ui/CommandPalette.tsx:99] Command input uses `outline-none` with no focus-visible replacement, and has no label other than the placeholder. - Add `aria-label="Search commands"` and a focus-visible ring. - conflicts with spec: no

## src/components/ui/PageHeader.tsx

- [severity: low] [src/components/ui/PageHeader.tsx:23] Page `<h1>` has no `text-wrap: balance` (or `text-pretty`), so narrow widths can leave a widow. - Add `text-balance` on the heading. - conflicts with spec: no

## src/components/ui/Skeleton.tsx

- [severity: med] [src/components/ui/Skeleton.tsx:4] Loading placeholders are `aria-hidden` and callers do not set `aria-busy` or a live “Loading…” label. Plan §3.12 replaced visible loading text with these skeletons, so assistive tech hears nothing while data is in flight. - Keep the pulse visual, and put `aria-busy="true"` plus a visually hidden “Loading…” on the region that owns the skeletons. - conflicts with spec: no (plan §3.12 requires the skeleton look, not silence)

## src/components/ui/SelectionActionBar.tsx

- [severity: med] [src/components/ui/SelectionActionBar.tsx:93] Clear is icon-only; the name is only `title`. - Add `aria-label="Clear selection"`. - conflicts with spec: no
- [severity: low] [src/components/ui/SelectionActionBar.tsx:91] Destructive button label is “Delete” while the dialog and the action move items to the Recycle Bin. - Label it “Move to Recycle Bin”. - conflicts with spec: no

## src/components/ui/InstalledAppIcon.tsx

- [severity: low] [src/components/ui/InstalledAppIcon.tsx:67] Decorative `<img>` has `alt=""` (correct) but no `width` or `height`. - Set `width={28}` `height={28}` to match the 28px tile. - conflicts with spec: no (plan §3.10 specifies the 28px tile)

## src/components/views/ListView.tsx

- [severity: high] [src/components/views/ListView.tsx:220] The list is a generic `div`. Arrow keys only change `focusedIndex`; there is no `role="listbox"`, `role="option"`, or `aria-activedescendant`, so the focused file is never announced. - Make the scroller a listbox and point `aria-activedescendant` at the focused row. - conflicts with spec: no (plan §1.2 memoizes rows and hoists the menu; it does not forbid row semantics)
- [severity: med] [src/components/views/ListView.tsx:224] `outline-none` on the tab stop, and the row ring (`isFocused`) stays on even when focus is elsewhere, so the real focus indicator is not `:focus-visible`. - Show the ring only while the list contains focus (`:focus-within`), and do not remove the outline without that replacement. - conflicts with spec: no
- [severity: med] [src/components/views/ListView.tsx:207] Sort buttons do not expose direction (`aria-sort` on the column, or an accessible name that includes “ascending/descending”). The arrow is a visual character only. - Set `aria-sort` and include the direction in the button name. - conflicts with spec: no
- [severity: med] [src/components/views/ListView.tsx:274] Context menu is a positioned `div` of buttons with no `role="menu"`, no arrow-key roving, and no focus move. Keyboard users can Delete, but not Open, Copy path, Rescan, or Properties. - Open it as a menu from the focused row (Shift+F10 / Menu key) and focus the first item. - conflicts with spec: no (plan §1.2 hoists one menu instance; keyboard operation does not undo that)

## src/components/views/ListItem.tsx

- [severity: med] [src/components/views/ListItem.tsx:60] Each row is a clickable `div`, not a button or `option`. - Pair with the listbox role above; do not leave a naked click handler. - conflicts with spec: no
- [severity: med] [src/components/views/ListItem.tsx:110] Row delete control is icon-only; the name is only `title`. - Add `aria-label={`Move ${node.name} to the Recycle Bin`}`. - conflicts with spec: no

## src/components/views/ExploreToolbar.tsx

- [severity: med] [src/components/views/ExploreToolbar.tsx:74] Up is icon-only; the name is only `title`. - Add `aria-label="Go up"`. - conflicts with spec: no
- [severity: med] [src/components/views/ExploreToolbar.tsx:82] Root is icon-only; the name is only `title`. - Add `aria-label="Go to scan root"`. - conflicts with spec: no
- [severity: med] [src/components/views/ExploreToolbar.tsx:95] The current breadcrumb is still a `<button>` with `pointer-events-none`, so it stays in the tab order and does nothing. - Render the last segment as text, not a button. - conflicts with spec: no
- [severity: med] [src/components/views/ExploreToolbar.tsx:118] Search field has no label, `name`, or `autoComplete`, spellcheck stays on, and `outline-none` removes the focus ring (`:focus` only recolors the parent border). - `aria-label="Search files and folders"`, `name="search"`, `autoComplete="off"`, `spellCheck={false}`, and a `:focus-visible` ring. - conflicts with spec: no
- [severity: low] [src/components/views/ExploreToolbar.tsx:120] Placeholder does not end with `…`. - Use `Search files and folders…`. - conflicts with spec: yes (plan §3.6 sets the placeholder to exactly `Search files and folders`)
- [severity: med] [src/components/views/ExploreToolbar.tsx:126] Search-tips trigger is a focusable `<span>` (`tabIndex={0}`) with no role, no name (the icon is `aria-hidden`), and no key handler. - Use `<button type="button" aria-label="Search tips">`. - conflicts with spec: no (plan §3.6 asks for an Info icon in a tooltip)
- [severity: med] [src/components/views/ExploreToolbar.tsx:142] Type filter button does not expose expanded/pressed state. - Set `aria-expanded={typeOpen}` and `aria-haspopup="dialog"`. - conflicts with spec: no
- [severity: med] [src/components/views/ExploreToolbar.tsx:189] Extension chip’s accessible name is the extension (`.mp4`), not the action. Remove is only in `title`. - Name it `Remove .mp4 filter` (or “no extension”). - conflicts with spec: no

## src/components/views/TreemapView.tsx

- [severity: med] [src/components/views/TreemapView.tsx:313] Treemap is a `<canvas>` with click, context menu, and mouse-back only. No tab stop, no arrow keys, no Enter to open. - Add `tabIndex={0}`, arrow between the top-level blocks, Enter to open, Backspace to go up, and a text alternative for the hovered block. - conflicts with spec: no (plan §3.6 specifies pointer navigation; keyboard can sit beside it)

## src/components/views/PieChartView.tsx

- [severity: med] [src/components/views/PieChartView.tsx:123] Pie uses `focus:outline-none`, and slices use `outline-none`, with no `:focus-visible` replacement. The enter animation (`isAnimationActive`) is Recharts’ own timer and is not tied to `prefers-reduced-motion` (MotionConfig does not cover it). - Remove `outline-none` or replace it with `:focus-visible`, and skip the enter animation when reduced motion is on. Legend buttons already cover click-to-open. - conflicts with spec: no (plan §1.2.7 only changes the hover to `transition-[filter]`)

## src/components/views/BarChartView.tsx

- [severity: med] [src/components/views/BarChartView.tsx:130] Bars open folders or switch to List on click only. There is no focusable control for each bar. - Add a keyboard list of the same rows, or make each bar a focusable button with Enter to activate. - conflicts with spec: no (plan §3.6 defines the click behavior)

## src/components/pages/LargestPage.tsx

- [severity: high] [src/components/pages/LargestPage.tsx:216] Row is `role="button"` but contains a checkbox `<button>` (nested interactive). Key handler runs on Enter only, not Space. - Keep the row as a container; put navigation on its own button or handle Space only when the row itself is focused, not when the checkbox is. - conflicts with spec: no (plan §3.8 specifies the checkbox column and the grid, not `role="button"` on the row)
- [severity: med] [src/components/pages/LargestPage.tsx:142] Name filter has no label, `name`, `autoComplete`, or `spellCheck={false}`, and `outline-none` without a focus-visible ring. - Same treatment as the Explore search field (`aria-label="Filter by name"`). - conflicts with spec: no
- [severity: med] [src/components/pages/LargestPage.tsx:34] Native `<select>` uses `outline-none` and `:focus` border rather than `:focus-visible`. Background and text color are set, which is what Windows dark mode needs. - Replace the outline with a focus-visible ring; keep the explicit `background` and `color`. - conflicts with spec: no
- [severity: low] [src/components/pages/LargestPage.tsx:212] Up to 100 rows render with no virtualization (guideline threshold is 50). - Virtualize, or leave it if 100 stays the cap and scroll stays cheap. - conflicts with spec: no (plan §3.8 fetches `n: 100`)

## src/components/pages/CleanupPage.tsx

- [severity: high] [src/components/pages/CleanupPage.tsx:126] “Clean all safe” permanently deletes every safe category with no confirm and no undo. - Use the existing confirm dialog (state what will be removed and that it is permanent) before `cleanAllSafe`. - conflicts with spec: no (plan §3.11 says to keep the permanent-delete confirm; it does not say safe actions skip it)
- [severity: high] [src/components/pages/CleanupPage.tsx:164] A row whose `safety === "safe"` calls `clean()` immediately. Other rows confirm. Safe cleans are still permanent. - Confirm those too, or offer the same undo window as file delete. - conflicts with spec: no
- [severity: med] [src/components/pages/CleanupPage.tsx:181] Visible `<label>` wraps a checkbox that also has `aria-label={`Select ${i.name}`}`, so the name is duplicated. - One name: the label text, or `aria-labelledby`, not both. - conflicts with spec: yes (plan §3.8 requires the `aria-label` prop on `Checkbox`)
- [severity: low] [src/components/pages/CleanupPage.tsx:76] Failure toasts name the problem (“files may be in use”) but not the next step. - Say what to do, e.g. close the app that has the files open and clean again. - conflicts with spec: no

## src/components/pages/AppsPage.tsx

- [severity: med] [src/components/pages/AppsPage.tsx:107] Filter field has no label / `name` / `autoComplete` / `spellCheck={false}`, and `outline-none` without a focus-visible ring. - `aria-label="Filter by name"`, `autoComplete="off"`, `spellCheck={false}`, focus-visible ring. - conflicts with spec: no
- [severity: med] [src/components/pages/AppsPage.tsx:131] Installed-app list is an unbounded `.map()` (often well over 50) with no virtualization. - Virtualize the rows. - conflicts with spec: no
- [severity: low] [src/components/pages/AppsPage.tsx:79] “That folder could not be opened” does not say what to try next. - Add the next step (check that the install folder still exists, or open it from Explorer). - conflicts with spec: no

## src/components/pages/TypesPage.tsx

- [severity: med] [src/components/pages/TypesPage.tsx:135] Category buttons show selection by color only (`aria-pressed` / `aria-current` missing). - Set `aria-pressed={selected === c.category}` (and on “All types”). - conflicts with spec: no
- [severity: med] [src/components/pages/TypesPage.tsx:227] Drill folder list renders up to 200 rows with no virtualization. - Virtualize this list the same way as Explore. - conflicts with spec: no (plan §3.7 defaults the folder cap to 200)

## src/components/pages/DuplicatesPage.tsx

- [severity: med] [src/components/pages/DuplicatesPage.tsx:127] Name filter has no label, `name`, `autoComplete`, or `spellCheck={false}`, and `outline-none` without a focus-visible ring. - Same fix as the other name filters. - conflicts with spec: no
- [severity: med] [src/components/pages/DuplicatesPage.tsx:144] Scan progress (phase, counts, bar) is not a live region or `progressbar`, so updates are silent. - `role="progressbar"` with `aria-valuenow` when known, and `aria-live="polite"` on the phase text. - conflicts with spec: no
- [severity: low] [src/components/pages/DuplicatesPage.tsx:279] Per-file delete control shows on `:focus` (including mouse click) rather than `:focus-visible`. It does have an `aria-label`. - Use `focus-visible:opacity-100`. - conflicts with spec: no

## src/components/scan/ScanProgress.tsx

- [severity: med] [src/components/scan/ScanProgress.tsx:84] Percent and status (“Reading…”, “Finishing up…”) update with no live region, and the bar is not `role="progressbar"`. - Add `role="progressbar"`, `aria-valuenow` / `aria-valuetext` when the percent is known, and `aria-live="polite"` on the status. - conflicts with spec: no
- [severity: med] [src/components/scan/ScanProgress.tsx:93] Indeterminate bar animates `left`, not `transform` or `opacity`. - Animate `transform: translateX()` instead. - conflicts with spec: no (plan §3.3 limits the backdrop to opacity; this bar is separate)
- [severity: low] [src/components/scan/ScanProgress.tsx:135] The trigger says “Stop” while the confirm action is “Stop scan”. - Label the button “Stop scan”. - conflicts with spec: no (plan §3.3 sets the confirm label to “Stop scan”, not this button)

## src/components/drive/DriveCard.tsx

- [severity: med] [src/components/drive/DriveCard.tsx:39] The card is `role="button"` and, when quick refresh is available, contains another `<button>`. Nested interactive controls. Keyboard support on the card itself is present. - Make the card a group; put “Scan” on its own button so it is not a button inside a button. - conflicts with spec: no

## src/components/drive/DriveSelector.tsx

- [severity: med] [src/components/drive/DriveSelector.tsx:151] Path field has no label, `name`, `autoComplete`, or `spellCheck={false}`; `autoFocus` plus `outline-none` and a `:focus` border. - Label “Folder path”, `spellCheck={false}`, `autoComplete="off"`, focus-visible ring. `autoFocus` is reasonable here as the one desktop field once the form is open. - conflicts with spec: no
- [severity: low] [src/components/drive/DriveSelector.tsx:155] Placeholder does not end with `…`. - End it with `…`. - conflicts with spec: no

## src/components/features/SettingsPanel.tsx

- [severity: med] [src/components/features/SettingsPanel.tsx:175] Dialog has `role="dialog"` and a name, but no `aria-modal`, focus trap, initial focus, Escape-to-close, or `overscroll-behavior: contain`. - Add those. Backdrop click already closes. - conflicts with spec: no
- [severity: med] [src/components/features/SettingsPanel.tsx:56] Row title is a `<p>`, not a `<label>` / `aria-labelledby`, so clicking the title does not hit the switch or segmented control. The switch’s `aria-label` duplicates the visible title. - Associate the title with the control (`id` + `aria-labelledby`, or wrap a real label). - conflicts with spec: no
- [severity: med] [src/components/features/SettingsPanel.tsx:324] Exclusion field has no label, `name`, `autoComplete`, or `spellCheck={false}`, and `outline-none` with a `:focus` border. Empty and duplicate paths are ignored with no inline error. - Label “Folder name or path”, spellcheck off, `autoComplete="off"`, focus-visible ring, and an inline error when the value is empty or already listed. - conflicts with spec: no
- [severity: low] [src/components/features/SettingsPanel.tsx:328] Placeholder `e.g. node_modules` does not end with `…`. - Use `e.g. node_modules…`. - conflicts with spec: no
- [severity: low] [src/components/features/SettingsPanel.tsx:356] Integration hint uses straight quotes. - Use curly quotes around “Analyze with Space Analyzer”. - conflicts with spec: no

## src/components/features/ScheduleSection.tsx

- [severity: med] [src/components/features/ScheduleSection.tsx:93] Path, frequency, day, and time fields have no labels. Path has no `spellCheck={false}` or `autoComplete`. `outline-none` is paired with `focus:ring-2` (a ring, but on `:focus`, so it also shows after click). - Visible or `aria-label`s (“Folder”, “Frequency”, “Day”, “Time”), `spellCheck={false}` on the path, and `focus-visible:ring-2`. - conflicts with spec: no
- [severity: med] [src/components/features/ScheduleSection.tsx:94] Browse is icon-only; the name is only `title`. - Add `aria-label="Browse for folder"`. - conflicts with spec: no
- [severity: med] [src/components/features/ScheduleSection.tsx:100] Native `<select>` class sets a background but not an explicit text `color` (Windows dark-mode form controls). - Add an explicit `color` (and keep the background) on `field`. - conflicts with spec: no
- [severity: med] [src/components/features/ScheduleSection.tsx:123] “Remove” deletes the scheduled task immediately, with no confirm. - Confirm before `remove_schedule`. - conflicts with spec: no
- [severity: low] [src/components/features/ScheduleSection.tsx:93] Placeholder `C:\` does not end with `…`. - Use a sample path ending in `…`. - conflicts with spec: no

## src/components/features/ExportDialog.tsx

- [severity: med] [src/components/features/ExportDialog.tsx:60] Dialog has a role and name, but no `aria-modal`, focus trap, Escape handler, or `overscroll-behavior: contain`. - Add them; move focus to the dialog on open and back to the trigger on close. - conflicts with spec: no

## src/components/onboarding/FirstRun.tsx

- [severity: med] [src/components/onboarding/FirstRun.tsx:52] Welcome dialog has a role and name, but no `aria-modal`, focus trap, or `overscroll-behavior`. - Trap focus and mark it modal. Skip already dismisses. - conflicts with spec: no
- [severity: med] [src/components/onboarding/FirstRun.tsx:61] Step indicator’s `aria-label` is on a plain `div` (not exposed), and step changes are not announced. - Use `role="status"` `aria-live="polite"` with text “Step 1 of 3”. - conflicts with spec: no
- [severity: low] [src/components/onboarding/FirstRun.tsx:132] Primary action is “Next”, which does not say what happens. - Use “Continue” or name the next step. - conflicts with spec: no

## src/MainWorkspace.tsx

- [severity: low] [src/MainWorkspace.tsx:328] No skip link and no `<main>` landmark. The page region is a plain `div`. - Add `<main>` around the page column and a “Skip to content” control as the first focusable item. - conflicts with spec: no
- [severity: low] [src/MainWorkspace.tsx:317] Scan-failure copy states the problem and then “Go back”, without a concrete next step. - Say what failed in one sentence and label the button “Back to drives”. - conflicts with spec: no

## src/stores/uiStore.ts

- [severity: low] [src/stores/uiStore.ts:41] Page, and the related explore path, type drill, and filters, live only in memory. Nothing is reflected in the URL, so views are not deep-linkable. - For a desktop window this is a product choice; only change it if a shareable link is actually wanted. - conflicts with spec: yes (plan §3.4, §3.6, §3.7, and §3.12 keep navigation in `uiStore` / `scanStore`, not the URL)

## src/index.css

- [severity: med] [src/index.css:137] Dark theme never sets `color-scheme: dark` (and the light theme never sets `color-scheme: light`), so scrollbars and native controls can stay on the opposite scheme. - Set `color-scheme` on `.dark` and on the light root. - conflicts with spec: no (plan §2.1 defines the dark tokens and does not set `color-scheme`)

## src/lib/format.ts

- [severity: low] [src/lib/format.ts:17] Sizes are `10 MB` with a normal space, not a non-breaking space, and the number is not `Intl.NumberFormat`. - Format the number with `Intl.NumberFormat` and join the unit with `\u00a0`. - conflicts with spec: no
- [severity: low] [src/lib/format.ts:32] Relative times (“5 min ago”, “3 h ago”) are hand-built rather than `Intl.RelativeTimeFormat`. - Use `Intl.RelativeTimeFormat` for the same phrases. - conflicts with spec: no (plan §1.2.6 only moves the tick into `<TimeAgo>`)

## src/components/dev/PerfOverlay.tsx

- [severity: low] [src/components/dev/PerfOverlay.tsx:73] Overlay tabs do not use `role="tablist"` / `aria-selected`, so the selected tab is color only. - Add tab semantics, or `aria-pressed` on the selected button. - conflicts with spec: no (plan §1.1 specifies the four tabs)
