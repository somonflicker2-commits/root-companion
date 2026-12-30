#![cfg_attr(windows, windows_subsystem = "windows")]

use std::net::{SocketAddr, TcpStream};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use anyhow::{bail, Context, Result};
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoop};
use tao::window::{Icon, WindowBuilder};
use wry::{WebContext, WebViewBuilder};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const DEFAULT_PORT: u16 = 18080;
const ICON_64_RGBA: &[u8] = include_bytes!("../icon_64.rgba");

fn is_port_listening(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(120)).is_ok()
}

fn resolve_app_root() -> Result<PathBuf> {
    let exe_path = std::env::current_exe().context("Не удалось определить путь к RootCompanion.exe")?;
    let exe_dir = exe_path
        .parent()
        .context("Не удалось определить папку приложения")?;

    if exe_dir.join("dist").join("server").join("index.mjs").exists() {
        return Ok(exe_dir.to_path_buf());
    }

    // Also support launching directly from desktop/target/release/RootCompanion.exe
    if let Some(repo_root) = exe_dir.parent().and_then(Path::parent).and_then(Path::parent) {
        if repo_root.join("dist").join("server").join("index.mjs").exists() {
            return Ok(repo_root.to_path_buf());
        }
    }

    bail!(
        "Не найден собранный сервер dist/server/index.mjs рядом с RootCompanion.exe.\nПересоберите приложение командой npm run build:exe."
    );
}

fn spawn_background_lan_server(app_root: &Path, port: u16) -> Result<Option<Child>> {
    if is_port_listening(port) {
        return Ok(None);
    }

    let server_entry = app_root.join("dist").join("server").join("index.mjs");
    let child = Command::new("node")
        .arg(&server_entry)
        .current_dir(app_root)
        .env("PORT", port.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .context("Не удалось запустить встроенный LAN-сервер (проверьте наличие Node.js в PATH)")?;

    let deadline = Instant::now() + Duration::from_secs(8);
    while Instant::now() < deadline {
        if is_port_listening(port) {
            return Ok(Some(child));
        }
        std::thread::sleep(Duration::from_millis(60));
    }

    bail!("Локальный сервер Root не ответил на порту {port} за 8 секунд.");
}

fn open_external_browser(url: &str) {
    let _ = Command::new("cmd")
        .args(["/C", "start", "", url])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
}

#[cfg(windows)]
fn show_error_dialog(message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};

    let title_wide: Vec<u16> = "Root — Лесная война\0".encode_utf16().collect();
    let msg_wide: Vec<u16> = format!("{message}\0").encode_utf16().collect();
    // SAFETY: Null-terminated UTF-16 buffers live across the synchronous MessageBoxW Win32 call.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            msg_wide.as_ptr(),
            title_wide.as_ptr(),
            MB_OK | MB_ICONERROR,
        );
    }
}

fn run_desktop_app() -> Result<()> {
    let app_root = resolve_app_root()?;
    let mut server_child = spawn_background_lan_server(&app_root, DEFAULT_PORT)?;

    let event_loop = EventLoop::new();
    let window_icon = Icon::from_rgba(ICON_64_RGBA.to_vec(), 64, 64).ok();

    let window = WindowBuilder::new()
        .with_title("Root — Лесная война")
        .with_inner_size(LogicalSize::new(1440.0, 900.0))
        .with_min_inner_size(LogicalSize::new(380.0, 620.0))
        .with_window_icon(window_icon)
        .build(&event_loop)
        .context("Не удалось создать окно приложения")?;

    let webview_data_dir = app_root.join("data").join("webview2");
    let mut web_context = WebContext::new(Some(webview_data_dir));
    let app_url = format!("http://localhost:{DEFAULT_PORT}/");

    let _webview = WebViewBuilder::with_web_context(&mut web_context)
        .with_url(&app_url)
        .with_new_window_req_handler(|uri: String| {
            open_external_browser(&uri);
            false
        })
        .build(&window)
        .context("Не удалось инициализировать WebView2 (Microsoft Edge WebView2 Runtime)")?;

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                if let Some(ref mut child) = server_child {
                    let _ = child.kill();
                    let _ = child.wait();
                }
                *control_flow = ControlFlow::Exit;
            }
            Event::LoopDestroyed => {
                if let Some(ref mut child) = server_child {
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
            _ => {}
        }
    });
}

fn main() {
    if let Err(err) = run_desktop_app() {
        #[cfg(windows)]
        show_error_dialog(&format!("{err:#}"));
    }
}
