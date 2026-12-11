# Performance results

## Before (v2.1 @ 77446a0)

| Metric | Value |
|--------|-------|
| Typecheck (`bunx tsc --noEmit`) | 5.78 s |
| Frontend build (`bun run build`) | 5.15 s |
| JS assets total | 975.6 KiB (998,969 B) |
| CSS assets total | 50.6 KiB (51,821 B) |
| Main chunk `index-*.js` | 595.21 kB (gzip 181.84 kB) |
| Chart chunk | 272.13 kB (gzip 84.39 kB) |
| Release `cargo build --release` | 260.8 s (incremental after partial clean) |
| `space-analyzer.exe` size | 14.7 MiB (15,371,776 B) |
| `scan_bench` walker on `%USERPROFILE%` | 9.75 s / 3.91 s / 3.83 s (median **3.91 s**, 2.4M files, ~242 MB peak) |

### Vite chunk table (before)

```
dist/index.html                             1.00 kB │ gzip:   0.51 kB
dist/assets/index-BYD54DSy.css             51.82 kB │ gzip:   9.85 kB
dist/assets/dist-js-D4UlJN48.js             0.20 kB │ gzip:   0.17 kB
dist/assets/TreemapView-B7GgloMu.js        11.14 kB │ gzip:   4.50 kB
dist/assets/typeFilter-CK0G8hBO.js         30.01 kB │ gzip:  11.30 kB
dist/assets/BarChartView-BBJbFp22.js       43.16 kB │ gzip:  12.54 kB
dist/assets/PieChartView-BSc2ByPF.js       47.10 kB │ gzip:  13.14 kB
dist/assets/CategoricalChart-B0LOg6o7.js  272.13 kB │ gzip:  84.39 kB
dist/assets/index-Yd9TFCsg.js             595.21 kB │ gzip: 181.84 kB
```

### UI / PerfOverlay

TODO(user): Run `bun tauri dev`, toggle overlay with Ctrl+Shift+P, navigate all pages, scroll Explore list, paste Navigation/Renders/FPS summary here.

## After (v2.2 @ pending commit)

| Metric | Before | After | Delta |
|--------|--------|-------|-------|
| Typecheck | 5.78 s | ~0.62 s | faster |
| Frontend build | 5.15 s | ~1.2 s | faster |
| Main JS chunk | 595 kB | 607 kB | +12 kB (more chunks split out) |
| Total JS assets | 976 KiB | ~1.12 MiB | split across lazy page chunks |
| CSS | 51.8 KiB | 51.5 KiB | ~same |
| Release build | 260.8 s | 282.1 s | +8% (full Tauri 2.13 rebuild) |
| `space-analyzer.exe` | 14.7 MiB | 14.7 MiB | same |

Lazy route chunks now include separate bundles for Overview, Types, Largest, Duplicates, Apps, and Cleanup (see latest `bun run build` output).

### UI / PerfOverlay

TODO(user): Re-run overlay after upgrade; paste Navigation/Renders/FPS summary.

### Release profile experiment

`codegen-units = 1` / `lto = fat` not applied (left at thin LTO / 4 units).

### React Compiler

Not enabled in repo; evaluate separately if desired.