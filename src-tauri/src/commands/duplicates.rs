use crate::errors::AppError;
use crate::models::duplicate::{DuplicateFile, DuplicateGroup};
use crate::scan_session::ScanSession;
use rayon::prelude::*;
use serde::Serialize;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::Duration;
use tauri::{command, AppHandle, Emitter, State};
use xxhash_rust::xxh3::Xxh3;

const DEFAULT_MIN_SIZE: u64 = 10 * 1024 * 1024;

// reading these would make OneDrive and friends download the file
const ATTR_OFFLINE: u32 = 0x0000_1000;
const ATTR_RECALL_ON_OPEN: u32 = 0x0004_0000;
const ATTR_RECALL_ON_DATA_ACCESS: u32 = 0x0040_0000;
const CLOUD_ATTRS: u32 = ATTR_OFFLINE | ATTR_RECALL_ON_OPEN | ATTR_RECALL_ON_DATA_ACCESS;

#[derive(Clone, Serialize)]
pub struct DuplicateProgress {
    pub phase: String,
    pub processed: u64,
    pub total: u64,
    /// Bytes read so far in this phase (full hashing only).
    pub bytes: u64,
    pub bytes_total: u64,
}

pub struct DuplicateScanState {
    pub cancel_flag: Arc<AtomicBool>,
}

#[derive(Clone)]
struct FileEntry {
    name: String,
    path: String,
    size: u64,
}

/// Samples the start, middle and end of the file. `chunk` is larger in quick mode.
fn partial_hash(path: &str, chunk: u64) -> Result<u128, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    let mut h = Xxh3::new();
    if len <= chunk * 3 {
        let mut buf = Vec::new();
        file.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        h.update(&buf);
    } else {
        let mut buf = vec![0u8; chunk as usize];
        for pos in [0, len / 2 - chunk / 2, len - chunk] {
            file.seek(SeekFrom::Start(pos)).map_err(|e| e.to_string())?;
            file.read_exact(&mut buf).map_err(|e| e.to_string())?;
            h.update(&buf);
        }
    }
    h.update(&len.to_le_bytes());
    Ok(h.digest128())
}

fn full_hash(path: &str, cancel: &AtomicBool, bytes: &AtomicU64) -> Result<u128, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut h = Xxh3::new();
    let mut buf = vec![0u8; 1024 * 1024];
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("cancelled".to_string());
        }
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
        bytes.fetch_add(n as u64, Ordering::Relaxed);
    }
    Ok(h.digest128())
}

/// Identity of the file on disk: two paths with the same identity are hardlinks of one file.
#[cfg(windows)]
fn file_identity(path: &str) -> Option<(u32, u64)> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION};
    let f = File::open(path).ok()?;
    let mut info: BY_HANDLE_FILE_INFORMATION = unsafe { std::mem::zeroed() };
    let ok = unsafe { GetFileInformationByHandle(f.as_raw_handle() as _, &mut info) };
    (ok != 0).then(|| (info.dwVolumeSerialNumber, ((info.nFileIndexHigh as u64) << 32) | info.nFileIndexLow as u64))
}

#[cfg(not(windows))]
fn file_identity(_path: &str) -> Option<(u32, u64)> {
    None
}

#[cfg(windows)]
fn is_cloud_placeholder(path: &str) -> bool {
    use std::os::windows::fs::MetadataExt;
    std::fs::symlink_metadata(path).map_or(false, |m| m.file_attributes() & CLOUD_ATTRS != 0)
}

#[cfg(not(windows))]
fn is_cloud_placeholder(_path: &str) -> bool {
    false
}

/// Drops cloud placeholders and collapses hardlinks, so neither is reported as a duplicate.
fn usable_files(bucket: Vec<FileEntry>) -> Vec<FileEntry> {
    let mut seen = std::collections::HashSet::new();
    bucket
        .into_iter()
        .filter(|f| !is_cloud_placeholder(&f.path))
        .filter(|f| file_identity(&f.path).map_or(true, |id| seen.insert(id)))
        .collect()
}

fn spawn_monitor(
    app: AppHandle,
    phase: &'static str,
    processed: Arc<AtomicU64>,
    bytes: Arc<AtomicU64>,
    total: u64,
    bytes_total: u64,
) -> (Arc<AtomicBool>, thread::JoinHandle<()>) {
    let stop = Arc::new(AtomicBool::new(false));
    let stop_m = Arc::clone(&stop);
    let handle = thread::spawn(move || {
        while !stop_m.load(Ordering::Relaxed) {
            thread::sleep(Duration::from_millis(200));
            let _ = app.emit(
                "duplicate-progress",
                DuplicateProgress {
                    phase: phase.to_string(),
                    processed: processed.load(Ordering::Relaxed),
                    total,
                    bytes: bytes.load(Ordering::Relaxed),
                    bytes_total,
                },
            );
        }
    });
    (stop, handle)
}

/// Same-size candidates straight from the arena (paths are only built for bucket members).
fn collect_buckets(session: &ScanSession, min_size: u64) -> Result<(Vec<Vec<FileEntry>>, String), AppError> {
    session.with_arena(|a| {
        let ids: Vec<u32> = (0..a.len() as u32)
            .into_par_iter()
            .filter(|&id| a.is_used(id) && !a.is_dir(id) && a.size(id) >= min_size && !a.is_protected(id))
            .collect();

        let mut groups: HashMap<u64, Vec<u32>> = HashMap::new();
        for id in ids {
            groups.entry(a.size(id)).or_default().push(id);
        }
        let buckets = groups
            .into_values()
            .filter(|v| v.len() >= 2)
            .map(|v| {
                v.into_iter()
                    .map(|id| FileEntry { name: a.name(id).to_string(), path: a.full_path(id), size: a.size(id) })
                    .collect()
            })
            .collect();
        Ok((buckets, a.full_path(a.root_id())))
    })
}

/// Spinning disks thrash when hashed in parallel; SSDs want every core.
fn io_threads(root: &str) -> usize {
    use sysinfo::{DiskKind, Disks};
    let lower = root.to_lowercase();
    let disks = Disks::new_with_refreshed_list()
        .or_else(|_| Disks::new())
        .expect("sysinfo disks");
    let hdd = disks
        .iter()
        .filter(|d| lower.starts_with(&d.mount_point().to_string_lossy().to_lowercase()))
        .max_by_key(|d| d.mount_point().as_os_str().len())
        .map_or(false, |d| d.kind() == DiskKind::HDD);
    if hdd {
        2
    } else {
        0 // rayon default: one per core
    }
}

fn to_group(h: u128, size: u64, files: &[&FileEntry], likely: bool) -> DuplicateGroup {
    DuplicateGroup {
        content_hash: format!("{:032x}", h),
        size,
        total_wasted: size * (files.len() as u64 - 1),
        likely,
        files: files.iter().map(|f| DuplicateFile { name: f.name.clone(), path: f.path.clone() }).collect(),
    }
}

fn hash_buckets(
    app: AppHandle,
    buckets: Vec<Vec<FileEntry>>,
    cancel: Arc<AtomicBool>,
    quick: bool,
) -> Result<Vec<DuplicateGroup>, AppError> {
    let check = |stop: &Arc<AtomicBool>, mon: &mut Option<thread::JoinHandle<()>>| -> Result<(), AppError> {
        if cancel.load(Ordering::Relaxed) {
            stop.store(true, Ordering::Relaxed);
            if let Some(m) = mon.take() {
                let _ = m.join();
            }
            return Err(AppError::Cancelled);
        }
        Ok(())
    };

    // 1. drop placeholders and hardlinks
    let buckets: Vec<Vec<FileEntry>> = buckets
        .into_par_iter()
        .map(usable_files)
        .filter(|b| b.len() >= 2)
        .collect();

    // 2. sample hashes per size bucket
    let chunk: u64 = if quick { 64 * 1024 } else { 4096 };
    let total_partial: u64 = buckets.iter().map(|b| b.len() as u64).sum();
    let processed = Arc::new(AtomicU64::new(0));
    let no_bytes = Arc::new(AtomicU64::new(0));
    let (stop, mon) = spawn_monitor(app.clone(), "partial_hash", Arc::clone(&processed), Arc::clone(&no_bytes), total_partial, 0);
    let mut mon = Some(mon);

    let mut out: Vec<DuplicateGroup> = Vec::new();
    let mut full_jobs: Vec<Vec<&FileEntry>> = Vec::new();
    for bucket in &buckets {
        check(&stop, &mut mon)?;
        let rows: Vec<(u128, &FileEntry)> = bucket
            .par_iter()
            .filter_map(|f| {
                let r = partial_hash(&f.path, chunk).ok().map(|h| (h, f));
                processed.fetch_add(1, Ordering::Relaxed);
                r
            })
            .collect();
        let mut pm: HashMap<u128, Vec<&FileEntry>> = HashMap::new();
        for (h, f) in rows {
            pm.entry(h).or_default().push(f);
        }
        let matches: Vec<(u128, Vec<&FileEntry>)> = pm.into_iter().filter(|(_, c)| c.len() >= 2).collect();
        if quick {
            // quick mode stops here and says so: these are likely, not proven, duplicates
            let batch: Vec<DuplicateGroup> = matches.iter().map(|(h, c)| to_group(*h, c[0].size, c, true)).collect();
            if !batch.is_empty() {
                let _ = app.emit("duplicate-groups", &batch);
                out.extend(batch);
            }
        } else {
            full_jobs.extend(matches.into_iter().map(|(_, c)| c));
        }
    }
    stop.store(true, Ordering::Relaxed);
    if let Some(m) = mon.take() {
        let _ = m.join();
    }

    // 3. deep mode: hash the whole file of the remaining candidates, streaming each result
    if !quick {
        let total_full: u64 = full_jobs.iter().map(|c| c.len() as u64).sum();
        let bytes_total: u64 = full_jobs.iter().map(|c| c.iter().map(|f| f.size).sum::<u64>()).sum();
        let processed_full = Arc::new(AtomicU64::new(0));
        let bytes_done = Arc::new(AtomicU64::new(0));
        let (stop2, mon2) = spawn_monitor(
            app.clone(),
            "full_hash",
            Arc::clone(&processed_full),
            Arc::clone(&bytes_done),
            total_full,
            bytes_total,
        );
        let mut mon2 = Some(mon2);

        for candidates in full_jobs {
            check(&stop2, &mut mon2)?;
            let size = candidates[0].size;
            let rows: Vec<(u128, &FileEntry)> = candidates
                .par_iter()
                .filter_map(|f| {
                    let r = full_hash(&f.path, &cancel, &bytes_done).ok().map(|h| (h, *f));
                    processed_full.fetch_add(1, Ordering::Relaxed);
                    r
                })
                .collect();
            let mut fm: HashMap<u128, Vec<&FileEntry>> = HashMap::new();
            for (h, f) in rows {
                fm.entry(h).or_default().push(f);
            }
            let batch: Vec<DuplicateGroup> = fm
                .into_iter()
                .filter(|(_, l)| l.len() > 1)
                .map(|(h, l)| to_group(h, size, &l, false))
                .collect();
            if !batch.is_empty() {
                let _ = app.emit("duplicate-groups", &batch);
                out.extend(batch);
            }
        }
        stop2.store(true, Ordering::Relaxed);
        let monitor = mon2.take();
        if let Some(m) = monitor {
            let _ = m.join();
        }
    }

    if cancel.load(Ordering::Relaxed) {
        return Err(AppError::Cancelled);
    }
    out.sort_by(|a, b| b.total_wasted.cmp(&a.total_wasted));
    Ok(out)
}

#[command]
pub async fn find_duplicates(
    app: AppHandle,
    dup_state: State<'_, Mutex<DuplicateScanState>>,
    session: State<'_, ScanSession>,
    quick_scan: bool,
    min_size: Option<u64>,
) -> Result<Vec<DuplicateGroup>, AppError> {
    let cancel_flag = {
        let mut lock = dup_state.lock().unwrap_or_else(|e| e.into_inner());
        lock.cancel_flag = Arc::new(AtomicBool::new(false));
        Arc::clone(&lock.cancel_flag)
    };
    let min = min_size.unwrap_or(DEFAULT_MIN_SIZE);

    let (buckets, root) = collect_buckets(&session, min)?;
    let threads = io_threads(&root);
    tauri::async_runtime::spawn_blocking(move || {
        let run = move || hash_buckets(app, buckets, cancel_flag, quick_scan);
        match rayon::ThreadPoolBuilder::new().num_threads(threads).build() {
            Ok(pool) => pool.install(run),
            Err(_) => run(),
        }
    })
    .await
    .map_err(|e| AppError::Internal { message: e.to_string() })?
}
#[command]
pub fn cancel_duplicate_scan(dup_state: State<'_, Mutex<DuplicateScanState>>) {
    let lock = dup_state.lock().unwrap_or_else(|e| e.into_inner());
    lock.cancel_flag.store(true, Ordering::Relaxed);
}
