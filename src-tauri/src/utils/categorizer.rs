use crate::models::file::FileCategory;

/// Allocation-free categorization from a file name (uses the text after the last '.').
pub fn categorize_name(name: &str) -> FileCategory {
    let Some(dot) = name.rfind('.') else {
        return FileCategory::Other;
    };
    let ext = &name.as_bytes()[dot + 1..];
    if ext.is_empty() || ext.len() > 8 {
        return FileCategory::Other;
    }
    let mut buf = [0u8; 8];
    for (i, b) in ext.iter().enumerate() {
        buf[i] = b.to_ascii_lowercase();
    }
    match std::str::from_utf8(&buf[..ext.len()]) {
        Ok(s) => categorize_lower(s),
        Err(_) => FileCategory::Other,
    }
}

pub fn categorize_file(extension: &str) -> FileCategory {
    categorize_lower(&extension.to_lowercase())
}

fn categorize_lower(ext: &str) -> FileCategory {
    match ext {
        "mp4" | "mkv" | "avi" | "mov" | "wmv" | "flv" | "webm" | "m4v" | "m2ts" | "mts" | "mpg"
        | "mpeg" | "3gp" | "vob" | "ogv" => FileCategory::Video,
        "jpg" | "jpeg" | "png" | "gif" | "bmp" | "webp" | "svg" | "tiff" | "ico" | "heic" | "heif"
        | "avif" | "tif" | "jfif" | "psd" | "raw" | "cr2" | "cr3" | "nef" | "arw" | "dng" | "orf"
        | "rw2" | "raf" => FileCategory::Image,
        "mp3" | "wav" | "ogg" | "flac" | "aac" | "m4a" | "wma" | "opus" | "aiff" | "aif" | "mid"
        | "midi" | "ape" => FileCategory::Audio,
        "pdf" | "doc" | "docx" | "ppt" | "pptx" | "xls" | "xlsx" | "txt" | "rtf" | "csv" | "md"
        | "odt" | "ods" | "odp" | "epub" | "mobi" | "xps" | "one" => FileCategory::Document,
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "zst" | "lz4" | "lzma" | "cab" | "tgz" => {
            FileCategory::Archive
        }
        "json" | "js" | "ts" | "jsx" | "tsx" | "html" | "css" | "py" | "java" | "c" | "cpp" | "cs"
        | "go" | "rs" | "php" | "rb" | "sh" | "xml" | "yaml" | "yml" | "h" | "hpp" | "kt" | "swift"
        | "lua" | "toml" | "vue" | "svelte" | "scss" | "less" | "ipynb" | "ps1" | "mjs" | "cjs"
        | "map" => FileCategory::Code,
        "exe" | "msi" | "bat" | "cmd" | "app" | "apk" | "dmg" | "com" | "msix" | "appx" | "jar"
        | "msp" => FileCategory::Executable,
        "dll" | "sys" | "ini" | "cfg" | "log" | "drv" | "cpl" | "ocx" | "mui" | "cat" | "inf" | "etl"
        | "evtx" | "dmp" | "efi" | "pf" => FileCategory::System,
        "db" | "sqlite" | "sql" | "mdb" | "accdb" | "mdf" | "ldf" | "edb" | "sdf" | "ibd" => {
            FileCategory::Database
        }
        "ttf" | "otf" | "woff" | "woff2" | "eot" | "fon" | "ttc" => FileCategory::Font,
        "pak" | "ucas" | "utoc" | "vpk" | "bsa" | "ba2" | "esm" | "esp" | "bundle" | "assets"
        | "resource" | "forge" | "rpf" | "wad" | "bnk" | "wem" | "pck" | "upk" | "uasset" | "umap"
        | "cpk" | "xnb" | "unity3d" => FileCategory::Game,
        "iso" | "img" | "vhd" | "vhdx" | "avhdx" | "vmdk" | "vdi" | "qcow2" | "wim" | "esd"
        | "vmem" => FileCategory::DiskImage,
        _ => FileCategory::Other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn typescript_stays_code() {
        assert_eq!(categorize_name("src/index.ts"), FileCategory::Code);
    }

    #[test]
    fn iso_is_disk_image() {
        assert_eq!(categorize_name("win.iso"), FileCategory::DiskImage);
    }

    #[test]
    fn game_pak() {
        assert_eq!(categorize_name("data.pak"), FileCategory::Game);
    }

    #[test]
    fn transport_stream_video_ext() {
        assert_eq!(categorize_name("clip.m2ts"), FileCategory::Video);
    }
}