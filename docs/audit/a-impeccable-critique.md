# Impeccable critique (surfaces)

- [severity: med] [src/components/scan/ScanProgress.tsx:86] Progress track is visual-only with no progressbar semantics - add role=progressbar and value props - conflicts with spec: no
- [severity: med] [src/components/drive/DriveSelector.tsx:1] Drive grid lacks a single programmatic heading level skip from hero; h1 only in header is OK but quick-folder buttons need clearer accessible names when icon-only - verify aria-label on each quick folder tile - conflicts with spec: no
- [severity: low] [src/components/layout/Sidebar.tsx:1] Collapsed nav relies on tooltips for labels; ensure focus-visible ring remains visible on keyboard nav - conflicts with spec: no (no kbd badges)
- [severity: low] [src/components/views/ListView.tsx:1] Dense data table could use aria-rowcount when virtualized for screen readers - optional enhancement - conflicts with spec: no
- [severity: low] [src/components/pages/TypesPage.tsx:1] Extension drill back control should expose aria-current on active segment in SegmentedControl when drilling - conflicts with spec: no