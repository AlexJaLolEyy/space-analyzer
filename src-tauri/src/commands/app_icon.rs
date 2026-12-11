//! Load app/game icons as `data:` URLs (image files or embedded `.exe` icons on Windows).

use base64::{engine::general_purpose::STANDARD, Engine};
use std::collections::HashMap;
use std::path::Path;
#[cfg(windows)]
use std::os::windows::ffi::OsStrExt;
use std::sync::{LazyLock, Mutex};

static CACHE: LazyLock<Mutex<HashMap<String, Option<String>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

pub fn get_cached(path: &str) -> Option<String> {
    let key = path.to_lowercase();
    if let Ok(g) = CACHE.lock()
        && let Some(v) = g.get(&key)
    {
        return v.clone();
    }
    let value = load_icon(path);
    if let Ok(mut g) = CACHE.lock() {
        g.insert(key, value.clone());
    }
    value
}

fn load_icon(path: &str) -> Option<String> {
    let p = Path::new(path);
  if !p.exists() {
        return None;
    }
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    match ext.as_str() {
        "png" => file_data_url(p, "image/png"),
        "jpg" | "jpeg" => file_data_url(p, "image/jpeg"),
        "ico" => file_data_url(p, "image/x-icon"),
        "exe" | "dll" => {
            #[cfg(windows)]
            {
                extract_exe_icon(p)
            }
            #[cfg(not(windows))]
            {
                None
            }
        }
        _ => None,
    }
}

fn file_data_url(path: &Path, mime: &str) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

#[cfg(windows)]
fn extract_exe_icon(path: &Path) -> Option<String> {
    use std::ffi::c_void;
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, SelectObject,
        BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
    };
    use windows_sys::Win32::UI::Shell::ExtractIconExW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, ICONINFO, HICON};

    fn wide(path: &Path) -> Vec<u16> {
        use std::ffi::OsStr;
        OsStr::new(path).encode_wide().chain(std::iter::once(0)).collect()
    }

    let w = wide(path);
    let mut large: HICON = std::ptr::null_mut();
    let mut small: HICON = std::ptr::null_mut();
    let n = unsafe { ExtractIconExW(w.as_ptr(), 0, &mut large, &mut small, 1) };
    let icon = if !large.is_null() {
        large
    } else if !small.is_null() {
        small
    } else if n == 0 {
        return None;
    } else {
        std::ptr::null_mut()
    };
    if icon.is_null() {
        return None;
    }

    let mut info = ICONINFO {
        fIcon: 1,
        xHotspot: 0,
        yHotspot: 0,
        hbmMask: std::ptr::null_mut(),
        hbmColor: std::ptr::null_mut(),
    };
    if unsafe { GetIconInfo(icon, &mut info) } == 0 {
        unsafe { DestroyIcon(icon) };
        return None;
    }

    #[repr(C)]
    struct Bitmap {
        bm_type: i32,
        bm_width: i32,
        bm_height: i32,
        bm_width_bytes: i32,
        bm_planes: u16,
        bm_bits_pixel: u16,
        bm_bits: *mut c_void,
    }

    let mut bmp: Bitmap = unsafe { std::mem::zeroed() };
    if unsafe { GetObjectW(info.hbmColor, std::mem::size_of::<Bitmap>() as i32, &mut bmp as *mut _ as *mut c_void) } == 0 {
        unsafe {
            DeleteObject(info.hbmColor);
            DeleteObject(info.hbmMask);
            DestroyIcon(icon);
        }
        return None;
    }

    let width = bmp.bm_width as usize;
    let height = bmp.bm_height as usize;
    let mut bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width as i32,
            biHeight: -(height as i32),
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB,
            biSizeImage: 0,
            biXPelsPerMeter: 0,
            biYPelsPerMeter: 0,
            biClrUsed: 0,
            biClrImportant: 0,
        },
        bmiColors: [unsafe { std::mem::zeroed() }],
    };

    let mut pixels = vec![0u8; width * height * 4];
    let hdc = unsafe { GetDC(std::ptr::null_mut()) };
    let mem = unsafe { CreateCompatibleDC(hdc) };
    let old = unsafe { SelectObject(mem, info.hbmColor) };
    let _ = unsafe { BitBlt(mem, 0, 0, width as i32, height as i32, mem, 0, 0, SRCCOPY) };
    let lines = unsafe {
        GetDIBits(
            mem,
            info.hbmColor,
            0,
            height as u32,
            pixels.as_mut_ptr() as *mut _,
            &mut bmi,
            DIB_RGB_COLORS,
        )
    };
    unsafe {
        SelectObject(mem, old);
        DeleteDC(mem);
        ReleaseDC(std::ptr::null_mut(), hdc);
        DeleteObject(info.hbmColor);
        DeleteObject(info.hbmMask);
        DestroyIcon(icon);
    };
    if lines == 0 {
        return None;
    }

  // BGRA → RGBA
    for px in pixels.chunks_exact_mut(4) {
        px.swap(0, 2);
    }
    let mut buf = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut buf, width as u32, height as u32);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut writer = enc.write_header().ok()?;
        writer.write_image_data(&pixels).ok()?;
    }
    Some(format!("data:image/png;base64,{}", STANDARD.encode(buf)))
}

#[cfg(not(windows))]
fn extract_exe_icon(_path: &Path) -> Option<String> {
    None
}

#[tauri::command]
pub async fn get_app_icon(path: String) -> Option<String> {
    let p = path.trim().to_string();
    if p.is_empty() {
        return None;
    }
    tauri::async_runtime::spawn_blocking(move || get_cached(&p))
        .await
        .ok()
        .flatten()
}