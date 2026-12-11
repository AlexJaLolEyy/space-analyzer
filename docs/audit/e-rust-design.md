# Rust clippy pedantic (sample)

- [severity: low] [src/commands/app_icon.rs:1] Many `usize` to `i32` casts in GDI path; documented Windows API surface - no change unless silencing with local allows - conflicts with spec: no
- [severity: low] [src/watcher.rs:1] `notify` 9 migration applied; watcher compiles - conflicts with spec: no
- [severity: med] [src/commands/duplicates.rs:312] Edition 2024 tail-expr drop-order warning for `mon2` - wrap take in block scope to stabilize drop order - conflicts with spec: no