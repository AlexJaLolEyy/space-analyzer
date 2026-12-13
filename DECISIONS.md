# Design decisions

One row per choice. Execution threads read this before building anything the dev lab covers
(`src/components/dev/lab`, open it with Ctrl+Shift+L in `bun run dev`). Add a row when a pick is made,
and update the lab section if the pick changes.

## Decided

| Choice | Decided | Pick | Reason |
| --- | --- | --- | --- |
| Light palette | 2026-12-13 | Warm B is the default tone. Cool (the brief's blue-grey), Neutral A and Stone D are Settings options. | Alex compares them in Settings. |
| Accent default | 2026-12-13 | Neutral. Blue and the DEFAULTS accents (ocean, forest, teal, wine, pink, violet) are options. | Test in the lab; switch to blue if selection is hard to see. |
| Radius | 2026-12-13 | Brief scale 4 / 6 / 8 / 10, no soft setting. | Brief beats DEFAULTS here. |
| Pie view | 2026-12-13 | Keep it, animation off, colours off the accent ramp. | Overrides the brief's no-pie rule. |
| Overview stat row | 2026-12-13 | Keep the current large numbers. | Alex prefers them. |
| List entrance | 2026-12-13 | First render only: first 8 rows, 30 ms stagger. Nothing on sort, filter or folder change. Off under reduced motion. | Motion that repeats on every interaction slows a dense tool down. |
| App frame | 2026-12-13 | Flush, to be tried. Inset stays on the lab page for comparison. | Alex wants to see flush in the real app first. |

## Open (shown in the lab)

| Choice | Options | Lab section |
| --- | --- | --- |
| Input border contrast | `--border`, `--border-strong`, 40% foreground | Input border contrast |
| Treemap drill-down | Zoom 180 ms, crossfade 150 ms | Treemap drill-down |
| Size bar in the table | Behind the text, thin bar under it | Size bar in the table |
