//! Live change detection: watches the scanned folder and tells the UI when the disk no longer
//! matches the loaded scan. Events are debounced and filtered against the scan, so the app's own
//! deletes and excluded folders don't raise false alarms.

use crate::models::flat_scan::ScanArena;
use crate::scan::norm_path_lower;
use crate::scan_session::ScanSession;
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const FLUSH_EVERY: Duration = Duration::from_millis(2000);
const MAX_DIRS: usize = 15;
/// Smallest change worth interrupting the user for.
const MIN_THRESHOLD: u64 = 100 * 1024 * 1024;

/// Handle to the running watcher; dropping it (or `stop`) ends the watch.
pub struct Watch {
    _watcher: RecommendedWatcher,
    stop: Arc<AtomicBool>,
}

impl Drop for Watch {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

#[derive(Default)]
pub struct WatchState(pub Mutex<Option<Watch>>);

#[derive(Serialize, Clone)]
pub struct TreeChanged {
    /// Number of distinct paths that differ from the scan.
    pub count: usize,
    /// Total bytes added, removed or resized since the scan.
    pub bytes: u64,
    /// Folders to re-read; empty when there are too many (refresh everything instead).
    pub dirs: Vec<String>,
}

fn is_excluded(a: &ScanArena, path: &Path) -> bool {
    let ex = a.excluded();
    if ex.is_empty() {
        return false;
    }
    let lower = norm_path_lower(&path.to_string_lossy());
    if ex
        .abs_paths()
        .iter()
        .any(|p| lower == *p || lower.strip_prefix(p.as_str()).map_or(false, |r| r.starts_with('\\')))
    {
        return true;
    }
    path.components()
        .any(|c| c.as_os_str().to_str().map_or(false, |n| ex.matches_name(n)))
}

/// Paths that churn constantly without the user having done anything: system files, temp and
/// cache folders, logs. They never raise a change notice.
fn is_noise(path: &Path) -> bool {
    const FILES: [&str; 3] = ["pagefile.sys", "hiberfil.sys", "swapfile.sys"];
    const EXTS: [&str; 3] = ["log", "etl", "tmp"];
    const DIRS: [&str; 8] = [
        "\\$recycle.bin",
        "\\system volume information",
        "\\windows\\temp",
        "\\windows\\prefetch",
        "\\windows\\softwaredistribution",
        "\\windows\\logs",
        "\\appdata\\local\\temp",
        "\\programdata\\microsoft\\windows defender",
    ];
    const CACHES: [&str; 5] = ["\\cache\\", "\\code cache\\", "\\gpucache\\", "\\cache2\\", "\\service worker\\cachestorage\\"];
    let lower = path.to_string_lossy().to_lowercase();
    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
        if FILES.contains(&name.to_lowercase().as_str()) {
            return true;
        }
    }
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        if EXTS.contains(&ext.to_lowercase().as_str()) {
            return true;
        }
    }
    if DIRS.iter().any(|d| lower.contains(d)) {
        return true;
    }
    // browser and app caches live under AppData
    lower.contains("\\appdata\\") && CACHES.iter().any(|c| lower.contains(c))
}

/// Bytes the disk differs from the scan by for `path`, or None when they agree (or the path is
/// ignored).
fn differs(a: &ScanArena, path: &Path) -> Option<i64> {
    let s = path.to_string_lossy();
    if s.contains(".space-analyzer") || is_noise(path) || is_excluded(a, path) {
        return None;
    }
    let known = a.resolve_path(&s).ok();
    let meta = std::fs::symlink_metadata(path).ok();
    match (known, meta) {
        (None, None) => None,
        (Some(id), None) => Some(-(a.size(id) as i64)),
        (None, Some(m)) => Some(if m.is_dir() { 0 } else { m.len() as i64 }),
        (Some(id), Some(m)) => {
            if m.is_dir() || a.is_dir(id) {
                return None;
            }
            let d = m.len() as i64 - a.size(id) as i64;
            (d != 0).then_some(d)
        }
    }
}

/// Folders that have to be re-read: the parent of every changed path, minus folders that are
/// inside another listed folder.
fn collapse_dirs(paths: &[PathBuf]) -> Vec<String> {
    let mut dirs: Vec<String> = paths
        .iter()
        .filter_map(|p| p.parent().map(|d| d.to_string_lossy().to_string()))
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    dirs.sort_by_key(|d| d.len());
    let mut out: Vec<String> = Vec::new();
    for d in dirs {
        let dl = d.to_lowercase();
        if !out.iter().any(|o| {
            let ol = o.to_lowercase();
            dl == ol || dl.strip_prefix(&ol).map_or(false, |r| r.starts_with('\\'))
        }) {
            out.push(d);
        }
    }
    out
}

pub fn start(app: AppHandle, session: ScanSession, root: &str) -> Result<Watch, String> {
    let pending: Arc<Mutex<HashSet<PathBuf>>> = Arc::new(Mutex::new(HashSet::new()));
    let stop = Arc::new(AtomicBool::new(false));

    let sink = Arc::clone(&pending);
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(ev) = res else { return };
        if matches!(ev.kind, EventKind::Access(_)) {
            return;
        }
        let mut set = sink.lock().unwrap_or_else(|e| e.into_inner());
        // bound memory during bulk operations; the UI is told to refresh everything anyway
        if set.len() < 50_000 {
            set.extend(ev.paths);
        }
    })
    .map_err(|e| e.to_string())?;
    watcher
        .watch(Path::new(root), RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;

    let flag = Arc::clone(&stop);
    std::thread::spawn(move || {
        // path -> bytes it differs by
        let mut reported: HashMap<PathBuf, i64> = HashMap::new();
        let mut last_gen = 0u64;
        while !flag.load(Ordering::Relaxed) {
            std::thread::sleep(FLUSH_EVERY);
            // a refresh or rescan replaced the arena: earlier differences are resolved
            let r#gen = session.with_arena(|a| Ok(a.generation())).unwrap_or(0);
            if r#gen != last_gen {
                reported.clear();
                last_gen = r#gen;
            }
            let batch: Vec<PathBuf> = {
                let mut g = pending.lock().unwrap_or_else(|e| e.into_inner());
                g.drain().collect()
            };
            if batch.is_empty() {
                continue;
            }
            let (changed, total): (Vec<(PathBuf, i64)>, u64) = session
                .with_arena(|a| {
                    let c = batch
                        .into_iter()
                        .filter_map(|p| differs(a, &p).map(|d| (p, d)))
                        .collect::<Vec<_>>();
                    Ok((c, a.total_size()))
                })
                .unwrap_or_default();
            let mut fresh = false;
            for (p, d) in changed {
                if reported.insert(p, d) != Some(d) {
                    fresh = true;
                }
            }
            if !fresh || flag.load(Ordering::Relaxed) {
                continue;
            }
            let bytes: u64 = reported.values().map(|d| d.unsigned_abs()).sum();
            // 0.1% of the scan, but never below the floor: big drives need bigger changes
            if bytes < (total / 1000).max(MIN_THRESHOLD) {
                continue;
            }
            let dirs = collapse_dirs(&reported.keys().cloned().collect::<Vec<_>>());
            let payload = TreeChanged {
                count: reported.len(),
                bytes,
                dirs: if dirs.len() > MAX_DIRS { Vec::new() } else { dirs },
            };
            let _ = app.emit("tree-changed", payload);
        }
    });

    Ok(Watch { _watcher: watcher, stop })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ignores_system_noise() {
        assert!(is_noise(Path::new(r"C:\$Recycle.Bin\S-1\x")));
        assert!(is_noise(Path::new(r"C:\pagefile.sys")));
        assert!(is_noise(Path::new(r"C:\Users\a\AppData\Local\Temp\x.bin")));
        assert!(is_noise(Path::new(r"C:\Users\a\AppData\Local\Google\Chrome\User Data\Default\Cache\f_1")));
        assert!(is_noise(Path::new(r"D:\proj\build.log")));
        assert!(!is_noise(Path::new(r"D:\proj\cache\data.bin")));
        assert!(!is_noise(Path::new(r"C:\Users\a\Videos\clip.mp4")));
    }

    #[test]
    fn collapses_nested_dirs() {
        let paths = vec![
            PathBuf::from(r"C:\a\b\x.txt"),
            PathBuf::from(r"C:\a\b\c\y.txt"),
            PathBuf::from(r"C:\a\z.txt"),
            PathBuf::from(r"C:\q\w.txt"),
        ];
        let mut d = collapse_dirs(&paths);
        d.sort();
        assert_eq!(d, vec![r"C:\a".to_string(), r"C:\q".to_string()]);
    }
}
