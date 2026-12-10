//! Windows cleanup categories. Targets are resolved here from well-known locations and sized from
//! the loaded scan; the frontend never sends paths for the system categories, so it cannot talk
//! the backend into deleting something else.

use crate::errors::AppError;
use crate::models::flat_scan::ScanArena;
use crate::scan_session::ScanSession;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::State;

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "snake_case")]
pub enum Safety {
    /// Rebuilt automatically; nothing the user would miss.
    Safe,
    /// Harmless but gone for good, or slow to get back.
    Review,
    /// Large or hard to undo; read the note first.
    Careful,
}

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "snake_case")]
pub enum Action {
    /// `clean_category` deletes it.
    Clean,
    /// The user picks files from `items` (they go to the Recycle Bin).
    List,
    /// Windows has to do it.
    Manual,
}

#[derive(Serialize, Clone)]
pub struct CleanupItem {
    pub path: String,
    pub name: String,
    pub size: u64,
}

#[derive(Serialize)]
pub struct CleanupCategory {
    pub id: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    pub safety: Safety,
    pub action: Action,
    pub size: u64,
    pub count: usize,
    /// Only filled for `Action::List`.
    pub items: Vec<CleanupItem>,
    pub note: Option<&'static str>,
}

struct Spec {
    id: &'static str,
    title: &'static str,
    description: &'static str,
    safety: Safety,
    action: Action,
    note: Option<&'static str>,
}

const SPECS: &[Spec] = &[
    Spec { id: "temp", title: "Temporary files", description: "Leftovers in the user and system Temp folders.", safety: Safety::Safe, action: Action::Clean, note: Some("Files used by running programs are skipped.") },
    Spec { id: "browser", title: "Browser caches", description: "Cached pages and images from Chrome, Edge, Brave and Firefox.", safety: Safety::Safe, action: Action::Clean, note: Some("Close your browsers first. Pages load a little slower once.") },
    Spec { id: "thumbnails", title: "Thumbnail cache", description: "Explorer picture and icon previews.", safety: Safety::Safe, action: Action::Clean, note: Some("Explorer rebuilds them when you open a folder.") },
    Spec { id: "shaders", title: "Shader caches", description: "DirectX, NVIDIA and AMD compiled shaders.", safety: Safety::Safe, action: Action::Clean, note: Some("Games may stutter briefly while shaders rebuild.") },
    Spec { id: "crash", title: "Crash dumps and reports", description: "Memory dumps and Windows error reports.", safety: Safety::Safe, action: Action::Clean, note: None },
    Spec { id: "wupdate", title: "Windows Update downloads", description: "Update packages that are already installed.", safety: Safety::Review, action: Action::Clean, note: Some("Needs administrator rights. Windows downloads what it needs again.") },
    Spec { id: "recycle", title: "Recycle Bin", description: "Everything you deleted and have not emptied yet.", safety: Safety::Review, action: Action::Clean, note: Some("Empties the Recycle Bin on every drive. This cannot be undone.") },
    Spec { id: "devcache", title: "Developer caches", description: "npm, pip, Cargo, Gradle, NuGet and Yarn package caches.", safety: Safety::Review, action: Action::Clean, note: Some("Packages are downloaded again on the next build.") },
    Spec { id: "installers", title: "Old installers", description: "Setup files in Downloads that are older than 60 days.", safety: Safety::Review, action: Action::List, note: None },
    Spec { id: "windows_old", title: "Previous Windows installation", description: "Windows.old, kept after an upgrade so you can roll back.", safety: Safety::Careful, action: Action::Manual, note: Some("Remove it with Disk Cleanup (cleanmgr, Clean up system files). You can no longer roll back afterwards.") },
];

const INSTALLER_EXT: [&str; 5] = ["exe", "msi", "msix", "iso", "appx"];
const INSTALLER_AGE_SECS: u64 = 60 * 24 * 3600;

fn env(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|s| !s.is_empty())
}

fn join(base: &Option<String>, rest: &str) -> Option<String> {
    base.as_ref().map(|b| format!("{}\\{}", b.trim_end_matches('\\'), rest))
}

/// Entries to delete for one category, as (absolute path, size) pairs from the scan.
/// "Entries" are the direct children of the cleanup folders, so the folders themselves stay.
fn entries(a: &ScanArena, id: &str) -> Vec<(String, u64)> {
    let local = env("LOCALAPPDATA");
    let sysroot = env("SystemRoot");
    let sysdrive = env("SystemDrive").unwrap_or_else(|| "C:".into());
    let profile = env("USERPROFILE");
    let progdata = env("ProgramData");

    let children = |path: &str| -> Vec<(String, u64)> {
        match a.resolve_path(path) {
            Ok(dir) if a.is_dir(dir) => a.live_children(dir).map(|c| (a.full_path(c), a.size(c))).collect(),
            _ => Vec::new(),
        }
    };
    let one = |path: &str| -> Vec<(String, u64)> {
        a.resolve_path(path).map(|i| vec![(a.full_path(i), a.size(i))]).unwrap_or_default()
    };
    let child_dirs = |path: &str| -> Vec<String> {
        match a.resolve_path(path) {
            Ok(dir) => a.live_children(dir).filter(|&c| a.is_dir(c)).map(|c| a.full_path(c)).collect(),
            Err(_) => Vec::new(),
        }
    };

    let mut out: Vec<(String, u64)> = Vec::new();
    match id {
        "temp" => {
            for p in [join(&local, "Temp"), join(&sysroot, "Temp")].into_iter().flatten() {
                out.extend(children(&p));
            }
        }
        "browser" => {
            for rel in [r"Google\Chrome\User Data", r"Microsoft\Edge\User Data", r"BraveSoftware\Brave-Browser\User Data"] {
                let Some(ud) = join(&local, rel) else { continue };
                for profile_dir in child_dirs(&ud) {
                    for cache in ["Cache", "Code Cache", "GPUCache"] {
                        out.extend(children(&format!("{profile_dir}\\{cache}")));
                    }
                }
            }
            if let Some(ff) = join(&local, r"Mozilla\Firefox\Profiles") {
                for profile_dir in child_dirs(&ff) {
                    out.extend(children(&format!("{profile_dir}\\cache2")));
                }
            }
        }
        "thumbnails" => {
            if let Some(dir) = join(&local, r"Microsoft\Windows\Explorer") {
                out.extend(children(&dir).into_iter().filter(|(p, _)| {
                    let n = Path::new(p).file_name().and_then(|n| n.to_str()).unwrap_or("").to_lowercase();
                    (n.starts_with("thumbcache_") || n.starts_with("iconcache_")) && n.ends_with(".db")
                }));
            }
        }
        "shaders" => {
            for rel in ["D3DSCache", r"NVIDIA\DXCache", r"NVIDIA\GLCache", r"AMD\DxCache"] {
                if let Some(p) = join(&local, rel) {
                    out.extend(children(&p));
                }
            }
        }
        "crash" => {
            if let Some(p) = join(&local, "CrashDumps") {
                out.extend(children(&p));
            }
            if let Some(p) = join(&sysroot, "Minidump") {
                out.extend(children(&p));
            }
            if let Some(p) = join(&sysroot, "MEMORY.DMP") {
                out.extend(one(&p));
            }
            for rel in [r"Microsoft\Windows\WER\ReportArchive", r"Microsoft\Windows\WER\ReportQueue"] {
                if let Some(p) = join(&progdata, rel) {
                    out.extend(children(&p));
                }
            }
        }
        "wupdate" => {
            if let Some(p) = join(&sysroot, r"SoftwareDistribution\Download") {
                out.extend(children(&p));
            }
        }
        "recycle" => {
            // sized for the system drive only; the empty action covers every drive
            out.extend(children(&format!("{sysdrive}\\$Recycle.Bin")));
        }
        "devcache" => {
            for p in [
                join(&profile, r".npm\_cacache"),
                join(&local, "npm-cache"),
                join(&local, r"pip\Cache"),
                join(&profile, r".cargo\registry\cache"),
                join(&profile, r".gradle\caches"),
                join(&local, r"NuGet\v3-cache"),
                join(&local, r"Yarn\Cache"),
            ]
            .into_iter()
            .flatten()
            {
                out.extend(children(&p));
            }
        }
        "installers" => {
            if let Some(p) = join(&profile, "Downloads") {
                let now = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                if let Ok(dir) = a.resolve_path(&p) {
                    for c in a.live_children(dir) {
                        if a.is_dir(c) {
                            continue;
                        }
                        let ext = Path::new(a.name(c)).extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
                        let old = a.mtime(c).map_or(false, |m| now.saturating_sub(m) > INSTALLER_AGE_SECS);
                        if old && INSTALLER_EXT.contains(&ext.as_str()) {
                            out.push((a.full_path(c), a.size(c)));
                        }
                    }
                }
            }
        }
        "windows_old" => out.extend(one(&format!("{sysdrive}\\Windows.old"))),
        _ => {}
    }
    out
}

#[tauri::command]
pub async fn get_cleanup_categories(session: State<'_, ScanSession>) -> Result<Vec<CleanupCategory>, AppError> {
    session
        .read(|a| {
            let mut v = Vec::new();
            for s in SPECS {
                let e = entries(a, s.id);
                if e.is_empty() {
                    continue;
                }
                let size: u64 = e.iter().map(|(_, s)| *s).sum();
                let items = if s.action == Action::List {
                    e.iter()
                        .map(|(p, sz)| CleanupItem {
                            path: p.clone(),
                            name: Path::new(p).file_name().and_then(|n| n.to_str()).unwrap_or("").to_string(),
                            size: *sz,
                        })
                        .collect()
                } else {
                    Vec::new()
                };
                v.push(CleanupCategory {
                    id: s.id,
                    title: s.title,
                    description: s.description,
                    safety: s.safety,
                    action: s.action,
                    size,
                    count: e.len(),
                    items,
                    note: s.note,
                });
            }
            Ok(v)
        })
        .await
}

#[derive(Serialize)]
pub struct CleanResult {
    pub removed: usize,
    pub failed: usize,
    /// Folders whose contents changed, for the UI to re-read.
    pub dirs: Vec<String>,
}

fn remove_entry(path: &Path) -> bool {
    let Ok(meta) = std::fs::symlink_metadata(path) else { return true };
    if meta.file_type().is_symlink() {
        return if meta.is_dir() { std::fs::remove_dir(path).is_ok() } else { std::fs::remove_file(path).is_ok() };
    }
    if meta.is_dir() {
        std::fs::remove_dir_all(path).is_ok()
    } else {
        std::fs::remove_file(path).is_ok()
    }
}

#[cfg(windows)]
fn empty_recycle_bin() -> bool {
    use windows_sys::Win32::UI::Shell::{SHEmptyRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND};
    let rc = unsafe { SHEmptyRecycleBinW(0, std::ptr::null(), SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND) };
    // S_OK, or the "bin is already empty" result
    rc == 0 || rc == 0x8000_0001u32 as i32
}

#[cfg(not(windows))]
fn empty_recycle_bin() -> bool {
    false
}

#[tauri::command]
pub async fn clean_category(session: State<'_, ScanSession>, id: String) -> Result<CleanResult, AppError> {
    let spec = SPECS
        .iter()
        .find(|s| s.id == id)
        .ok_or_else(|| AppError::validation("Unknown cleanup category"))?;
    if spec.action != Action::Clean {
        return Err(AppError::validation("This category cannot be cleaned automatically"));
    }
    let cat_id = spec.id;
    let list = session.read(move |a| Ok(entries(a, cat_id))).await?;

    tauri::async_runtime::spawn_blocking(move || {
        if cat_id == "recycle" {
            let ok = empty_recycle_bin();
            return CleanResult {
                removed: if ok { list.len() } else { 0 },
                failed: if ok { 0 } else { list.len().max(1) },
                dirs: Vec::new(),
            };
        }
        let mut removed = 0;
        let mut failed = 0;
        let mut dirs: std::collections::HashSet<String> = std::collections::HashSet::new();
        for (p, _) in &list {
            let path = PathBuf::from(p);
            let Some(parent) = path.parent() else {
                failed += 1;
                continue;
            };
            if remove_entry(&path) {
                removed += 1;
                dirs.insert(parent.to_string_lossy().into_owned());
            } else {
                failed += 1;
            }
        }
        let dirs: Vec<String> = dirs.into_iter().collect();
        CleanResult { removed, failed, dirs }
    })
    .await
    .map_err(|e| AppError::Internal { message: e.to_string() })
}
