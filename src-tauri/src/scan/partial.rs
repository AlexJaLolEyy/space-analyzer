//! Types and helpers for streaming partial scan results. No Windows calls, so it is unit-testable.

use serde::Serialize;
use std::sync::atomic::{AtomicU32, Ordering};

/// How many top-level folders a partial message lists.
pub const TOP_N: usize = 12;
/// How many skipped paths are kept; the rest is only counted.
pub const MAX_SKIPPED: usize = 5_000;

#[derive(Clone, Debug, Serialize)]
pub struct PartialFolder {
    pub name: String,
    pub path: String,
    pub bytes: u64,
    pub files: u64,
    pub done: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct Partial {
    pub folders: Vec<PartialFolder>,
    pub other_count: u32,
    pub other_bytes: u64,
    pub skipped_count: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SkipReason {
    AccessDenied,
    InUse,
    Other,
}

#[derive(Clone, Debug, Serialize)]
pub struct SkippedPath {
    pub path: String,
    pub reason: SkipReason,
    pub code: u32,
}

pub type PartialFn<'a> = &'a (dyn Fn(Partial) + Send + Sync);

/// Maps a Windows error code to a skip reason. A folder deleted mid-scan (2, 3) is not a skip.
pub fn reason_from_code(code: u32) -> Option<SkipReason> {
    match code {
        5 | 1314 => Some(SkipReason::AccessDenied),
        32 | 33 => Some(SkipReason::InUse),
        2 | 3 => None,
        _ => Some(SkipReason::Other),
    }
}

/// Keeps the `n` largest folders (ties by name) and returns the count and bytes of the rest.
pub fn top_folders(mut v: Vec<PartialFolder>, n: usize) -> (Vec<PartialFolder>, u32, u64) {
    v.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.name.cmp(&b.name)));
    if v.len() <= n {
        return (v, 0, 0);
    }
    let rest = v.split_off(n);
    let bytes = rest.iter().map(|f| f.bytes).sum();
    (v, rest.len() as u32, bytes)
}

/// Folder-count progress: 0 when nothing is known, never above 99.
pub fn dir_percent(done: u64, found: u64) -> f32 {
    if found == 0 {
        return 0.0;
    }
    ((done as f64 / found as f64 * 100.0) as f32).min(99.0)
}

/// A progress value that never moves backwards.
pub struct Gauge(AtomicU32);

impl Gauge {
    pub fn new() -> Self {
        Gauge(AtomicU32::new(0f32.to_bits()))
    }

    /// Stores and returns `max(previous, min(pct, 99))`.
    pub fn bump(&self, pct: f32) -> f32 {
        let pct = if pct.is_nan() { 0.0 } else { pct.min(99.0) };
        let mut cur = self.0.load(Ordering::Relaxed);
        loop {
            let next = f32::from_bits(cur).max(pct);
            match self.0.compare_exchange_weak(cur, next.to_bits(), Ordering::Relaxed, Ordering::Relaxed) {
                Ok(_) => return next,
                Err(actual) => cur = actual,
            }
        }
    }
}

impl Default for Gauge {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pf(name: &str, bytes: u64) -> PartialFolder {
        PartialFolder { name: name.into(), path: format!("C:\\{name}"), bytes, files: 1, done: false }
    }

    #[test]
    fn reasons() {
        assert_eq!(reason_from_code(5), Some(SkipReason::AccessDenied));
        assert_eq!(reason_from_code(1314), Some(SkipReason::AccessDenied));
        assert_eq!(reason_from_code(32), Some(SkipReason::InUse));
        assert_eq!(reason_from_code(33), Some(SkipReason::InUse));
        assert_eq!(reason_from_code(2), None);
        assert_eq!(reason_from_code(3), None);
        assert_eq!(reason_from_code(1), Some(SkipReason::Other));
    }

    #[test]
    fn top_sorts_and_sums_rest() {
        let v = vec![pf("b", 10), pf("a", 10), pf("c", 50), pf("d", 1), pf("e", 2)];
        let (top, count, bytes) = top_folders(v, 3);
        let names: Vec<_> = top.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, ["c", "a", "b"]);
        assert_eq!((count, bytes), (2, 3));
    }

    #[test]
    fn top_keeps_all_when_short() {
        let (top, count, bytes) = top_folders(vec![pf("a", 1)], 12);
        assert_eq!((top.len(), count, bytes), (1, 0, 0));
    }

    #[test]
    fn percent() {
        assert_eq!(dir_percent(5, 0), 0.0);
        assert_eq!(dir_percent(1, 4), 25.0);
        assert_eq!(dir_percent(10, 10), 99.0);
    }

    #[test]
    fn gauge_never_goes_back() {
        let g = Gauge::new();
        assert_eq!(g.bump(10.0), 10.0);
        assert_eq!(g.bump(5.0), 10.0);
        assert_eq!(g.bump(40.0), 40.0);
        assert_eq!(g.bump(150.0), 99.0);
    }
}
