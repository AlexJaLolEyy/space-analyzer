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
    /// steam, epic, xbox, ubisoft, gog, or installed
    pub source: String,
    /// game or app
    pub kind: String,
    pub install_location: String,
    /// Best-effort path for `get_app_icon` (.exe, .ico, .jpg, …).
    pub icon_path: String,
    /// Bytes: measured from the scan when possible, otherwise what the installer reports.
    pub size: u64,
    /// True when `size` comes from the loaded scan.
    pub measured: bool,
}

fn config_attr(text: &str, name: &str) -> Option<String> {
    let needle = format!("{name}=\"");
    let start = text.find(&needle)? + needle.len();
    let rest = &text[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

fn clean_display_icon(raw: &str) -> String {
    let s = raw.trim().trim_matches('"');
    let s = s.split(',').next().unwrap_or(s).trim();
    s.to_string()
}

fn is_launcher(name: &str) -> bool {
    const LAUNCHERS: &[&str] = &[
        "EA app",
        "Ubisoft Connect",
        "Battle.net",
        "Riot Client",
        "GOG GALAXY",
        "Epic Games Launcher",
        "Steam",
        "Rockstar Games Launcher",
        "Xbox",
    ];
    let n = name.trim();
    LAUNCHERS.iter().any(|l| n.eq_ignore_ascii_case(l))
}

fn publisher_is_game(publisher: &str) -> bool {
    const MARKERS: &[&str] = &[
        "Electronic Arts",
        "EA Games",
        "Ubisoft",
        "Blizzard",
        "Riot Games",
        "Rockstar Games",
        "Bethesda",
        "CD PROJEKT",
        "Valve",
        "Epic Games",
        "2K",
        "Activision",
        "Square Enix",
        "Bandai Namco",
        "SEGA",
        "Capcom",
        "Paradox",
        "Mojang",
        "Xbox Game Studios",
        "Warner Bros. Games",
        "FromSoftware",
    ];
    let p = publisher.to_lowercase();
    MARKERS.iter().any(|m| p.contains(&m.to_lowercase()))
}

fn path_looks_like_game(path: &str) -> bool {
    let p = path.replace('/', "\\").to_lowercase();
    [
        "\\games\\",
        "\\steamlibrary\\",
        "\\xboxgames\\",
        "\\riot games\\",
        "\\ea games\\",
        "\\gog galaxy\\games\\",
    ]
    .iter()
    .any(|m| p.contains(m))
}

fn classify_kind(name: &str, publisher: &str, install: &str, source: &str) -> &'static str {
    if matches!(source, "steam" | "epic" | "xbox" | "ubisoft" | "gog") {
        return "game";
    }
    if is_launcher(name) {
        return "app";
    }
    if publisher_is_game(publisher) || path_looks_like_game(install) {
        "game"
    } else {
        "app"
    }
}

#[cfg(windows)]
fn fixed_drive_roots() -> Vec<PathBuf> {
    use windows_sys::Win32::Storage::FileSystem::{GetDriveTypeW, GetLogicalDrives};
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    let mask = unsafe { GetLogicalDrives() };
    let mut roots = Vec::new();
    for i in 0..26u32 {
        if mask & (1 << i) == 0 {
            continue;
        }
        let letter = (b'A' + i as u8) as char;
        let root = format!("{letter}:\\");
        let ty = unsafe { GetDriveTypeW(wide(&root).as_ptr()) };
        if ty == 3 {
            roots.push(PathBuf::from(root));
        }
    }
    roots
}

#[cfg(not(windows))]
fn fixed_drive_roots() -> Vec<PathBuf> {
    Vec::new()
}

fn steam_icon_path(steam_root: &Path, appid: &str) -> String {
    let direct = steam_root
        .join("appcache")
        .join("librarycache")
        .join(format!("{appid}_icon.jpg"));
    if direct.is_file() {
        return direct.to_string_lossy().into_owned();
    }
    let dir = steam_root.join("appcache").join("librarycache").join(appid);
    let Ok(rd) = std::fs::read_dir(dir) else {
        return String::new();
    };
    let mut jpgs: Vec<(u64, PathBuf)> = rd
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            if p.extension().and_then(|x| x.to_str())? != "jpg" {
                return None;
            }
            let sz = std::fs::metadata(&p).ok()?.len();
            Some((sz, p))
        })
        .collect();
    jpgs.sort_by_key(|(sz, _)| *sz);
    jpgs.first()
        .map(|(_, p)| p.to_string_lossy().into_owned())
        .unwrap_or_default()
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
    appid: String,
    name: String,
    installdir: String,
    size_on_disk: u64,
}

fn parse_steam_manifest(acf: &str) -> SteamManifest {
    let mut m = SteamManifest::default();
    for l in acf.lines() {
        let l = l.trim();
        if let Some(v) = vdf_value(l, "appid") {
            m.appid = v;
        } else if let Some(v) = vdf_value(l, "name") {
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
            let install = steamapps.join("common").join(&m.installdir);
            let icon_path = if m.appid.is_empty() {
                String::new()
            } else {
                steam_icon_path(&root, &m.appid)
            };
            out.push(InstalledApp {
                name: m.name,
                publisher: String::new(),
                version: String::new(),
                source: "steam".into(),
                kind: "game".into(),
                install_location: install.to_string_lossy().into_owned(),
                icon_path,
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
            kind: "game".into(),
            install_location: loc.clone(),
            icon_path: loc,
            size: v["InstallSize"].as_u64().unwrap_or(0),
            measured: false,
        });
    }
    out
}

// ---------------------------------------------------------------------------------------------
// Xbox, Ubisoft, GOG
// ---------------------------------------------------------------------------------------------

fn xbox_apps() -> Vec<InstalledApp> {
    let mut out = Vec::new();
    for drive in fixed_drive_roots() {
        let xbox = drive.join("XboxGames");
        if !xbox.is_dir() {
            continue;
        }
        let Ok(rd) = std::fs::read_dir(&xbox) else { continue };
        for entry in rd.flatten() {
            let game_root = entry.path();
            if !game_root.is_dir() {
                continue;
            }
            let config = game_root.join("Content").join("MicrosoftGame.config");
            let Ok(text) = std::fs::read_to_string(&config) else { continue };
            let name = config_attr(&text, "DefaultDisplayName")
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| {
                    game_root
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("Xbox game")
                        .to_string()
                });
            let publisher = config_attr(&text, "PublisherDisplayName").unwrap_or_else(|| "Xbox Game Studios".into());
            let logo = config_attr(&text, "Square150x150Logo").unwrap_or_default();
            let icon_path = if logo.is_empty() {
                String::new()
            } else {
                game_root.join("Content").join(logo).to_string_lossy().into_owned()
            };
            let install = game_root.join("Content");
            out.push(InstalledApp {
                name,
                publisher,
                version: String::new(),
                source: "xbox".into(),
                kind: "game".into(),
                install_location: install.to_string_lossy().into_owned(),
                icon_path,
                size: 0,
                measured: false,
            });
        }
    }
    out
}

fn ubisoft_apps() -> Vec<InstalledApp> {
    const BASE: &str = r"SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs";
    let mut out = Vec::new();
    for sub in reg::subkeys(reg::HKLM, BASE) {
        let key = format!(r"{BASE}\{sub}");
        let Some(dir) = reg::read_string(reg::HKLM, &key, "InstallDir") else { continue };
        let dir = dir.trim().trim_matches('"').trim_end_matches('\\').to_string();
        if dir.is_empty() {
            continue;
        }
        let name = Path::new(&dir)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&sub)
            .to_string();
        out.push(InstalledApp {
            name,
            publisher: "Ubisoft".into(),
            version: String::new(),
            source: "ubisoft".into(),
            kind: "game".into(),
            install_location: dir.clone(),
            icon_path: dir,
            size: 0,
            measured: false,
        });
    }
    out
}

fn gog_apps() -> Vec<InstalledApp> {
    const BASE: &str = r"SOFTWARE\WOW6432Node\GOG.com\Games";
    let mut out = Vec::new();
    for sub in reg::subkeys(reg::HKLM, BASE) {
        let key = format!(r"{BASE}\{sub}");
        let Some(name) = reg::read_string(reg::HKLM, &key, "gameName") else { continue };
        let Some(path) = reg::read_string(reg::HKLM, &key, "path") else { continue };
        let exe = reg::read_string(reg::HKLM, &key, "exe").unwrap_or_default();
        let icon_path = if exe.is_empty() {
            path.clone()
        } else {
            format!("{}\\{}", path.trim_end_matches('\\'), exe.trim_start_matches('\\'))
        };
        out.push(InstalledApp {
            name: name.trim().to_string(),
            publisher: "GOG.com".into(),
            version: String::new(),
            source: "gog".into(),
            kind: "game".into(),
            install_location: path,
            icon_path,
            size: 0,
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
            let publisher = reg::read_string(root, &key, "Publisher").unwrap_or_default();
            let icon_path = reg::read_string(root, &key, "DisplayIcon")
                .map(|s| clean_display_icon(&s))
                .unwrap_or_default();
            let kind = classify_kind(&name, &publisher, &loc, "installed");
            out.push(InstalledApp {
                name: name.trim().to_string(),
                publisher,
                version: reg::read_string(root, &key, "DisplayVersion").unwrap_or_default(),
                source: "installed".into(),
                kind: kind.into(),
                install_location: loc.clone(),
                icon_path: if icon_path.is_empty() { loc } else { icon_path },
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
        all.extend(xbox_apps());
        all.extend(ubisoft_apps());
        all.extend(gog_apps());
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
            all.extend(xbox_apps());
            all.extend(ubisoft_apps());
            all.extend(gog_apps());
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
        let mut h: HKEY = std::ptr::null_mut();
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
            SteamManifest {
                appid: "440".into(),
                name: "Team Fortress 2".into(),
                installdir: "Team Fortress 2".into(),
                size_on_disk: 26_000_000_000,
            }
        );
    }
}
