//! Installed apps and games: Steam, Epic and the Windows uninstall list, with their folder size
//! taken from the loaded scan when the install folder is inside it.

use crate::errors::AppError;
use crate::scan_session::ScanSession;
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::State;

#[derive(Serialize, Clone, Debug)]
pub struct InstalledApp {
    pub name: String,
    pub publisher: String,
    pub version: String,
    /// "steam", "epic" or "installed"
    pub source: String,
    pub install_location: String,
    /// Bytes: measured from the scan when possible, otherwise what the installer reports.
    pub size: u64,
    /// True when `size` comes from the loaded scan.
    pub measured: bool,
}

// ---------------------------------------------------------------------------------------------
// Steam
// ---------------------------------------------------------------------------------------------

/// Value of a `"key"   "value"` line in Valve's KeyValues text format.
fn vdf_value(line: &str, key: &str) -> Option<String> {
    let mut parts = line.split('"').filter(|s| !s.trim().is_empty());
    let k = parts.next()?;
    if !k.eq_ignore_ascii_case(key) {
        return None;
    }
    Some(parts.next()?.replace("\\\\", "\\"))
}

fn parse_library_paths(vdf: &str) -> Vec<PathBuf> {
    vdf.lines()
        .filter_map(|l| vdf_value(l.trim(), "path"))
        .map(PathBuf::from)
        .collect()
}

#[derive(Default, Debug, PartialEq)]
struct SteamManifest {
    name: String,
    installdir: String,
    size_on_disk: u64,
}

fn parse_steam_manifest(acf: &str) -> SteamManifest {
    let mut m = SteamManifest::default();
    for l in acf.lines() {
        let l = l.trim();
        if let Some(v) = vdf_value(l, "name") {
            m.name = v;
        } else if let Some(v) = vdf_value(l, "installdir") {
            m.installdir = v;
        } else if let Some(v) = vdf_value(l, "SizeOnDisk") {
            m.size_on_disk = v.parse().unwrap_or(0);
        }
    }
    m
}

fn steam_apps() -> Vec<InstalledApp> {
    let Some(root) = reg::read_string(reg::HKCU, r"Software\Valve\Steam", "SteamPath")
        .or_else(|| reg::read_string(reg::HKLM, r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"))
    else {
        return Vec::new();
    };
    let root = PathBuf::from(root.replace('/', "\\"));
    let mut libs = vec![root.clone()];
    if let Ok(vdf) = std::fs::read_to_string(root.join("steamapps").join("libraryfolders.vdf")) {
        libs.extend(parse_library_paths(&vdf));
    }
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for lib in libs {
        if !seen.insert(lib.to_string_lossy().to_lowercase()) {
            continue;
        }
        let steamapps = lib.join("steamapps");
        let Ok(rd) = std::fs::read_dir(&steamapps) else { continue };
        for e in rd.flatten() {
            let fname = e.file_name().to_string_lossy().to_string();
            if !(fname.starts_with("appmanifest_") && fname.ends_with(".acf")) {
                continue;
            }
            let Ok(text) = std::fs::read_to_string(e.path()) else { continue };
            let m = parse_steam_manifest(&text);
            if m.name.is_empty() {
                continue;
            }
            out.push(InstalledApp {
                name: m.name,
                publisher: String::new(),
                version: String::new(),
                source: "steam".into(),
                install_location: steamapps.join("common").join(&m.installdir).to_string_lossy().into_owned(),
                size: m.size_on_disk,
                measured: false,
            });
        }
    }
    out
}

// ---------------------------------------------------------------------------------------------
// Epic
// ---------------------------------------------------------------------------------------------

fn epic_apps() -> Vec<InstalledApp> {
    let base = std::env::var("ProgramData").unwrap_or_else(|_| r"C:\ProgramData".into());
    let dir = Path::new(&base).join(r"Epic\EpicGamesLauncher\Data\Manifests");
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut out = Vec::new();
    for e in rd.flatten() {
        if e.path().extension().and_then(|x| x.to_str()) != Some("item") {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(e.path()) else { continue };
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) else { continue };
        let name = v["DisplayName"].as_str().unwrap_or("").to_string();
        let loc = v["InstallLocation"].as_str().unwrap_or("").to_string();
        if name.is_empty() || loc.is_empty() {
            continue;
        }
        out.push(InstalledApp {
            name,
            publisher: "Epic Games".into(),
            version: v["AppVersionString"].as_str().unwrap_or("").to_string(),
            source: "epic".into(),
            install_location: loc,
            size: v["InstallSize"].as_u64().unwrap_or(0),
            measured: false,
        });
    }
    out
}

// ---------------------------------------------------------------------------------------------
// Windows uninstall list
// ---------------------------------------------------------------------------------------------

fn registry_apps() -> Vec<InstalledApp> {
    const PATHS: [(reg::Root, &str); 3] = [
        (reg::HKLM, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (reg::HKLM, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (reg::HKCU, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ];
    let mut out = Vec::new();
    for (root, path) in PATHS {
        for sub in reg::subkeys(root, path) {
            let key = format!(r"{path}\{sub}");
            let Some(name) = reg::read_string(root, &key, "DisplayName") else { continue };
            // updates, hotfixes and hidden components are not apps the user installed
            if reg::read_dword(root, &key, "SystemComponent") == Some(1)
                || reg::read_string(root, &key, "ParentKeyName").is_some()
                || sub.starts_with("Steam App ")
                || name.trim().is_empty()
            {
                continue;
            }
            let loc = reg::read_string(root, &key, "InstallLocation")
                .map(|s| s.trim().trim_matches('"').trim_end_matches('\\').to_string())
                .unwrap_or_default();
            out.push(InstalledApp {
                name: name.trim().to_string(),
                publisher: reg::read_string(root, &key, "Publisher").unwrap_or_default(),
                version: reg::read_string(root, &key, "DisplayVersion").unwrap_or_default(),
                source: "installed".into(),
                install_location: loc,
                size: reg::read_dword(root, &key, "EstimatedSize").unwrap_or(0) as u64 * 1024,
                measured: false,
            });
        }
    }
    out
}

#[tauri::command]
pub async fn detect_installed_apps(session: State<'_, ScanSession>) -> Result<Vec<InstalledApp>, AppError> {
    let mut apps = tauri::async_runtime::spawn_blocking(|| {
        let mut all = steam_apps();
        all.extend(epic_apps());
        all.extend(registry_apps());
        all
    })
    .await
    .map_err(|e| AppError::Internal { message: e.to_string() })?;

    // one entry per name; launchers come first, so they win over their own uninstall entries
    let mut seen = HashSet::new();
    apps.retain(|a| seen.insert(a.name.to_lowercase()));

    // measure from the scan where the install folder is part of it
    let measured = session
        .read(move |a| {
            for app in apps.iter_mut() {
                if app.install_location.is_empty() {
                    continue;
                }
                if let Ok(id) = a.resolve_path(&app.install_location) {
                    app.size = a.size(id);
                    app.measured = true;
                }
            }
            Ok(apps)
        })
        .await;
    match measured {
        Ok(v) => Ok(sorted(v)),
        // no scan loaded: fall back to installer-reported sizes
        Err(_) => {
            let mut all = steam_apps();
            all.extend(epic_apps());
            all.extend(registry_apps());
            let mut seen = HashSet::new();
            all.retain(|a| seen.insert(a.name.to_lowercase()));
            Ok(sorted(all))
        }
    }
}

fn sorted(mut v: Vec<InstalledApp>) -> Vec<InstalledApp> {
    v.sort_by(|a, b| b.size.cmp(&a.size).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    v
}

// ---------------------------------------------------------------------------------------------
// Minimal registry reader (HKLM / HKCU, strings and DWORDs)
// ---------------------------------------------------------------------------------------------

mod reg {
    use windows_sys::Win32::System::Registry::*;

    pub type Root = HKEY;
    pub const HKLM: Root = HKEY_LOCAL_MACHINE;
    pub const HKCU: Root = HKEY_CURRENT_USER;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn open(root: Root, path: &str) -> Option<HKEY> {
        let mut h: HKEY = 0;
        let rc = unsafe { RegOpenKeyExW(root, wide(path).as_ptr(), 0, KEY_READ, &mut h) };
        (rc == 0).then_some(h)
    }

    pub fn subkeys(root: Root, path: &str) -> Vec<String> {
        let Some(h) = open(root, path) else { return Vec::new() };
        let mut out = Vec::new();
        let mut i = 0u32;
        loop {
            let mut buf = [0u16; 256];
            let mut len = buf.len() as u32;
            let rc = unsafe {
                RegEnumKeyExW(h, i, buf.as_mut_ptr(), &mut len, std::ptr::null(), std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut())
            };
            if rc != 0 {
                break;
            }
            out.push(String::from_utf16_lossy(&buf[..len as usize]));
            i += 1;
        }
        unsafe { RegCloseKey(h) };
        out
    }

    fn query(root: Root, path: &str, name: &str) -> Option<(u32, Vec<u8>)> {
        let h = open(root, path)?;
        let n = wide(name);
        let mut ty = 0u32;
        let mut size = 0u32;
        let rc = unsafe { RegQueryValueExW(h, n.as_ptr(), std::ptr::null(), &mut ty, std::ptr::null_mut(), &mut size) };
        let res = if rc == 0 && size > 0 {
            let mut data = vec![0u8; size as usize];
            let rc = unsafe { RegQueryValueExW(h, n.as_ptr(), std::ptr::null(), &mut ty, data.as_mut_ptr(), &mut size) };
            (rc == 0).then(|| {
                data.truncate(size as usize);
                (ty, data)
            })
        } else {
            None
        };
        unsafe { RegCloseKey(h) };
        res
    }

    pub fn read_string(root: Root, path: &str, name: &str) -> Option<String> {
        let (ty, data) = query(root, path, name)?;
        if ty != REG_SZ && ty != REG_EXPAND_SZ {
            return None;
        }
        let w: Vec<u16> = data.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        let s = String::from_utf16_lossy(&w);
        let s = s.trim_end_matches('\0');
        (!s.is_empty()).then(|| s.to_string())
    }

    pub fn read_dword(root: Root, path: &str, name: &str) -> Option<u32> {
        let (ty, data) = query(root, path, name)?;
        (ty == REG_DWORD && data.len() >= 4).then(|| u32::from_le_bytes([data[0], data[1], data[2], data[3]]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_library_folders() {
        let vdf = "\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\Program Files (x86)\\\\Steam\"\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t}\n}";
        assert_eq!(
            parse_library_paths(vdf),
            vec![PathBuf::from(r"C:\Program Files (x86)\Steam"), PathBuf::from(r"D:\SteamLibrary")]
        );
    }

    #[test]
    fn parses_manifest() {
        let acf = "\"AppState\"\n{\n\t\"appid\"\t\t\"440\"\n\t\"name\"\t\t\"Team Fortress 2\"\n\t\"installdir\"\t\t\"Team Fortress 2\"\n\t\"SizeOnDisk\"\t\t\"26000000000\"\n}";
        assert_eq!(
            parse_steam_manifest(acf),
            SteamManifest { name: "Team Fortress 2".into(), installdir: "Team Fortress 2".into(), size_on_disk: 26_000_000_000 }
        );
    }
}
