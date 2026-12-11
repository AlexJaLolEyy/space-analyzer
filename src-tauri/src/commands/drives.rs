use crate::models::drive::{DriveInfo, DriveType};
use std::path::PathBuf;
use sysinfo::Disks;
use windows_sys::Win32::Foundation::S_OK;
use windows_sys::Win32::System::Com::CoTaskMemFree;
use windows_sys::Win32::UI::Shell::{
    FOLDERID_Desktop, FOLDERID_Documents, FOLDERID_Downloads, FOLDERID_Music, FOLDERID_Pictures,
    FOLDERID_Videos, KF_FLAG_DEFAULT, SHGetKnownFolderPath,
};

#[tauri::command]
pub fn list_drives() -> Vec<DriveInfo> {
    let disks = Disks::new_with_refreshed_list()
        .or_else(|_| Disks::new())
        .expect("sysinfo disks");
    let mut drives = Vec::new();

    for disk in &disks {
        let drive_type = if disk.is_removable() {
            DriveType::Removable
        } else {
            match disk.kind() {
                sysinfo::DiskKind::HDD => DriveType::HDD,
                sysinfo::DiskKind::SSD => DriveType::SSD,
                _ => DriveType::Unknown,
            }
        };

        drives.push(DriveInfo {
            name: String::from_utf8_lossy(disk.name().as_encoded_bytes()).into_owned(),
            mount_point: disk.mount_point().to_string_lossy().into_owned(),
            total_bytes: disk.total_space(),
            free_bytes: disk.available_space(),
            used_bytes: disk.total_space().saturating_sub(disk.available_space()),
            drive_type,
            file_system: String::from_utf8_lossy(disk.file_system().as_encoded_bytes())
                .into_owned(),
        });
    }

    drives
}

#[tauri::command]
pub fn list_recent_scans() -> Vec<crate::snapshot::RecentScan> {
    crate::snapshot::list_recent()
}

#[derive(serde::Serialize)]
pub struct QuickFolder {
    pub label: String,
    pub path: String,
    pub icon: String,
}

fn known_folder_path(id: &windows_sys::core::GUID) -> Option<PathBuf> {
    unsafe {
        let mut raw: *mut u16 = std::ptr::null_mut();
        let hr = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT as u32, std::ptr::null_mut(), &mut raw);
        if hr != S_OK || raw.is_null() {
            return None;
        }
        let mut len = 0usize;
        while *raw.add(len) != 0 {
            len += 1;
        }
        let path = String::from_utf16_lossy(std::slice::from_raw_parts(raw, len));
        CoTaskMemFree(raw as _);
        Some(PathBuf::from(path))
    }
}

/// Well-known folders that exist on this machine, offered on the home screen.
#[tauri::command]
pub fn list_quick_folders() -> Vec<QuickFolder> {
    let mut out = Vec::new();
    let mut add = |label: &str, icon: &str, p: PathBuf| {
        if p.is_dir() {
            out.push(QuickFolder {
                label: label.to_string(),
                path: p.to_string_lossy().into_owned(),
                icon: icon.to_string(),
            });
        }
    };

    for (label, icon, id) in [
        ("Desktop", "desktop", &FOLDERID_Desktop),
        ("Documents", "documents", &FOLDERID_Documents),
        ("Downloads", "download", &FOLDERID_Downloads),
        ("Pictures", "pictures", &FOLDERID_Pictures),
        ("Videos", "videos", &FOLDERID_Videos),
        ("Music", "music", &FOLDERID_Music),
    ] {
        if let Some(p) = known_folder_path(id) {
            add(label, icon, p);
        }
    }

    if let Ok(p) = std::env::var("OneDrive") {
        add("OneDrive", "cloud", PathBuf::from(p));
    }
    if let Ok(p) = std::env::var("LOCALAPPDATA") {
        add("AppData", "appdata", PathBuf::from(p));
    }

    let sys = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_string());
    add("Users", "users", PathBuf::from(format!("{sys}\\Users")));
    add("Program Files", "programs", PathBuf::from(format!("{sys}\\Program Files")));
    add(
        "Program Files (x86)",
        "programs",
        PathBuf::from(format!("{sys}\\Program Files (x86)")),
    );

    out
}