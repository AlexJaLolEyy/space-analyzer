use crate::models::drive::{DriveInfo, DriveType};
use sysinfo::Disks;

#[tauri::command]
pub fn list_drives() -> Vec<DriveInfo> {
    let disks = Disks::new_with_refreshed_list();
    let mut drives = Vec::new();

    for disk in disks.list() {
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
}

/// Well-known folders that exist on this machine, offered on the home screen.
#[tauri::command]
pub fn list_quick_folders() -> Vec<QuickFolder> {
    let mut out = Vec::new();
    let mut add = |label: &str, p: std::path::PathBuf| {
        if p.is_dir() {
            out.push(QuickFolder {
                label: label.to_string(),
                path: p.to_string_lossy().into_owned(),
            });
        }
    };
    if let Some(profile) = std::env::var_os("USERPROFILE") {
        add("Downloads", std::path::PathBuf::from(profile).join("Downloads"));
    }
    let sys = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_string());
    add("Users", std::path::PathBuf::from(format!("{sys}\\Users")));
    add("Program Files", std::path::PathBuf::from(format!("{sys}\\Program Files")));
    add("Program Files (x86)", std::path::PathBuf::from(format!("{sys}\\Program Files (x86)")));
    out
}
