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
    pub note: Option<String>,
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
const TEMP_MIN_AGE_SECS: u64 = 24 * 3600;
const WUPDATE_MIN_AGE_SECS: u64 = 10 * 24 * 3600;

fn norm_path(p: &str) -> String {
    p.replace('/', "\\").trim_end_matches('\\').to_lowercase()
}

fn running_browsers() -> std::collections::HashSet<&'static str> {
    let mut out = std::collections::HashSet::new();
    let Ok(mut sys) = sysinfo::System::new() else {
        return out;
    };
    let _ = sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    for p in sys.processes().values() {
        let name = p.name().to_string_lossy().to_lowercase();
        match name.as_str() {
            "chrome.exe" => {
                out.insert("chrome");
            }
            "msedge.exe" => {
                out.insert("edge");
            }
            "brave.exe" => {
                out.insert("brave");
            }
            "firefox.exe" => {
                out.insert("firefox");
            }
            _ => {}
        }
    }
    out
}

#[cfg(windows)]
fn reboot_pending() -> bool {
    use windows_sys::Win32::System::Registry::{RegCloseKey, RegOpenKeyExW, HKEY_LOCAL_MACHINE, KEY_READ};
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    let path = wide(r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired");
    let mut h: windows_sys::Win32::System::Registry::HKEY = std::ptr::null_mut();
    let rc = unsafe { RegOpenKeyExW(HKEY_LOCAL_MACHINE, path.as_ptr(), 0, KEY_READ, &mut h) };
    if rc == 0 {
        unsafe { RegCloseKey(h) };
        true
    } else {
        false
    }
}

#[cfg(not(windows))]
fn reboot_pending() -> bool {
    false
}

#[cfg(windows)]
fn recycle_bin_stats() -> (u64, u64) {
    use windows_sys::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    let mut info = SHQUERYRBINFO {
        cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
        i64Size: 0,
        i64NumItems: 0,
    };
    let rc = unsafe { SHQueryRecycleBinW(wide("").as_ptr(), &mut info) };
    if rc == 0 {
        (info.i64Size as u64, info.i64NumItems as u64)
    } else {
        (0, 0)
    }
}

#[cfg(not(windows))]
fn recycle_bin_stats() -> (u64, u64) {
    (0, 0)
}

fn allowed_roots(id: &str) -> Vec<String> {
    let local = env("LOCALAPPDATA");
    let sysroot = env("SystemRoot");
    let sysdrive = env("SystemDrive").unwrap_or_else(|| "C:".into());
    let profile = env("USERPROFILE");
    let progdata = env("ProgramData");
    let mut roots = Vec::new();
    let push = |v: &mut Vec<String>, p: Option<String>| {
        if let Some(p) = p {
            v.push(p);
        }
    };
    match id {
        "temp" => {
            push(&mut roots, join(&local, "Temp"));
            push(&mut roots, join(&sysroot, "Temp"));
        }
        "browser" => {
            for rel in [
                r"Google\Chrome\User Data",
                r"Microsoft\Edge\User Data",
                r"BraveSoftware\Brave-Browser\User Data",
                r"Mozilla\Firefox\Profiles",
            ] {
                push(&mut roots, join(&local, rel));
            }
        }
        "thumbnails" => push(&mut roots, join(&local, r"Microsoft\Windows\Explorer")),
        "shaders" => {
            for rel in ["D3DSCache", r"NVIDIA\DXCache", r"NVIDIA\GLCache", r"AMD\DxCache"] {
                push(&mut roots, join(&local, rel));
            }
        }
        "crash" => {
            push(&mut roots, join(&local, "CrashDumps"));
            push(&mut roots, join(&sysroot, "Minidump"));
            push(&mut roots, join(&sysroot, "MEMORY.DMP"));
            for rel in [r"Microsoft\Windows\WER\ReportArchive", r"Microsoft\Windows\WER\ReportQueue"] {
                push(&mut roots, join(&progdata, rel));
            }
        }
        "wupdate" => push(&mut roots, join(&sysroot, r"SoftwareDistribution\Download")),
        "recycle" => roots.push(format!("{sysdrive}\\$Recycle.Bin")),
        "devcache" => {
            for p in [
                join(&profile, r".npm\_cacache"),
                join(&local, "npm-cache"),
                join(&local, r"pip\Cache"),
                join(&profile, r".cargo\registry\cache"),
                join(&profile, r".gradle\caches"),
                join(&local, r"NuGet\v3-cache"),
                join(&local, r"Yarn\Cache"),
            ] {
                push(&mut roots, p);
            }
        }
        "installers" => push(&mut roots, join(&profile, "Downloads")),
        _ => {}
    }
    roots
}

fn path_under_allowed(path: &str, roots: &[String]) -> bool {
    let p = norm_path(path);
    roots.iter().any(|r| {
        let root = norm_path(r);
        p == root || p.starts_with(&format!("{root}\\"))
    })
}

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

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let children = |path: &str, min_age_secs: Option<u64>| -> Vec<(String, u64)> {
        match a.resolve_path(path) {
            Ok(dir) if a.is_dir(dir) => a
                .live_children(dir)
                .filter_map(|c| {
                    let full = a.full_path(c);
                    if std::fs::symlink_metadata(&full).map(|m| m.file_type().is_symlink()).unwrap_or(false) {
                        return None;
                    }
                    if let Some(min_age) = min_age_secs {
                        let fresh = a.mtime(c).map_or(false, |m| now.saturating_sub(m) < min_age);
                        if fresh {
                            return None;
                        }
                    }
                    Some((full, a.size(c)))
                })
                .collect(),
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
                out.extend(children(&p, Some(TEMP_MIN_AGE_SECS)));
            }
        }
        "browser" => {
            let running = running_browsers();
            if !running.contains("chrome") {
                if let Some(ud) = join(&local, r"Google\Chrome\User Data") {
                    for profile_dir in child_dirs(&ud) {
                        for cache in ["Cache", "Code Cache", "GPUCache"] {
                            out.extend(children(&format!("{profile_dir}\\{cache}"), None));
                        }
                    }
                }
            }
            if !running.contains("edge") {
                if let Some(ud) = join(&local, r"Microsoft\Edge\User Data") {
                    for profile_dir in child_dirs(&ud) {
                        for cache in ["Cache", "Code Cache", "GPUCache"] {
                            out.extend(children(&format!("{profile_dir}\\{cache}"), None));
                        }
                    }
                }
            }
            if !running.contains("brave") {
                if let Some(ud) = join(&local, r"BraveSoftware\Brave-Browser\User Data") {
                    for profile_dir in child_dirs(&ud) {
                        for cache in ["Cache", "Code Cache", "GPUCache"] {
                            out.extend(children(&format!("{profile_dir}\\{cache}"), None));
                        }
                    }
                }
            }
            if !running.contains("firefox") {
                if let Some(ff) = join(&local, r"Mozilla\Firefox\Profiles") {
                    for profile_dir in child_dirs(&ff) {
                        out.extend(children(&format!("{profile_dir}\\cache2"), None));
                    }
                }
            }
        }
        "thumbnails" => {
            if let Some(dir) = join(&local, r"Microsoft\Windows\Explorer") {
                out.extend(children(&dir, None).into_iter().filter(|(p, _)| {
                    let n = Path::new(p).file_name().and_then(|n| n.to_str()).unwrap_or("").to_lowercase();
                    (n.starts_with("thumbcache_") || n.starts_with("iconcache_")) && n.ends_with(".db")
                }));
            }
        }
        "shaders" => {
            for rel in ["D3DSCache", r"NVIDIA\DXCache", r"NVIDIA\GLCache", r"AMD\DxCache"] {
                if let Some(p) = join(&local, rel) {
                    out.extend(children(&p, None));
                }
            }
        }
        "crash" => {
            if let Some(p) = join(&local, "CrashDumps") {
                out.extend(children(&p, None));
            }
            if let Some(p) = join(&sysroot, "Minidump") {
                out.extend(children(&p, None));
            }
            if let Some(p) = join(&sysroot, "MEMORY.DMP") {
                out.extend(one(&p));
            }
            for rel in [r"Microsoft\Windows\WER\ReportArchive", r"Microsoft\Windows\WER\ReportQueue"] {
                if let Some(p) = join(&progdata, rel) {
                    out.extend(children(&p, None));
                }
            }
        }
        "wupdate" => {
            if let Some(p) = join(&sysroot, r"SoftwareDistribution\Download") {
                out.extend(children(&p, Some(WUPDATE_MIN_AGE_SECS)));
            }
        }
        "recycle" => {}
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
                out.extend(children(&p, None));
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

fn browser_note() -> Option<String> {
    let running = running_browsers();
    if running.contains("chrome") {
        return Some("Close Chrome to include its cache.".into());
    }
    if running.contains("edge") {
        return Some("Close Microsoft Edge to include its cache.".into());
    }
    if running.contains("brave") {
        return Some("Close Brave to include its cache.".into());
    }
    if running.contains("firefox") {
        return Some("Close Firefox to include its cache.".into());
    }
    SPECS.iter().find(|s| s.id == "browser").and_then(|s| s.note.map(|n| n.to_string()))
}

#[tauri::command]
pub async fn get_cleanup_categories(session: State<'_, ScanSession>) -> Result<Vec<CleanupCategory>, AppError> {
    session
        .read(|a| {
            let mut v = Vec::new();
            for s in SPECS {
                if s.id == "wupdate" && reboot_pending() {
                    v.push(CleanupCategory {
                        id: s.id,
                        title: s.title,
                        description: s.description,
                        safety: s.safety,
                        action: Action::Manual,
                        size: 0,
                        count: 0,
                        items: Vec::new(),
                        note: Some("Restart Windows first; an update is still being installed.".into()),
                    });
                    continue;
                }

                let (size, count, items, action, note) = if s.id == "recycle" {
                    let (bytes, n) = recycle_bin_stats();
                    if bytes == 0 && n == 0 {
                        continue;
                    }
                    (bytes, n as usize, Vec::new(), s.action, s.note.map(|n| n.to_string()))
                } else {
                    let e = entries(a, s.id);
                    if e.is_empty() {
                        continue;
                    }
                    let size: u64 = e.iter().map(|(_, sz)| *sz).sum();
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
                    let note = if s.id == "browser" {
                        browser_note()
                    } else {
                        s.note.map(|n| n.to_string())
                    };
                    (size, e.len(), items, s.action, note)
                };

                v.push(CleanupCategory {
                    id: s.id,
                    title: s.title,
                    description: s.description,
                    safety: s.safety,
                    action,
                    size,
                    count,
                    items,
                    note,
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
    let rc = unsafe {
        SHEmptyRecycleBinW(
            std::ptr::null_mut(),
            std::ptr::null(),
            SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND,
        )
    };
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
    let roots = allowed_roots(cat_id);
    let list: Vec<(String, u64)> = if roots.is_empty() {
        list
    } else {
        list.into_iter()
            .filter(|(p, _)| {
                let path = Path::new(p);
                path.file_name().is_some() && path_under_allowed(p, &roots)
            })
            .collect()
    };

    tauri::async_runtime::spawn_blocking(move || {
        if cat_id == "recycle" {
            let (_bytes, item_count) = recycle_bin_stats();
            let n = item_count as usize;
            let ok = empty_recycle_bin();
            return CleanResult {
                removed: if ok { n } else { 0 },
                failed: if ok { 0 } else { n.max(1) },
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
