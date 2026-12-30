use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, LogicalPosition, LogicalSize, Manager, Position, Size, WebviewWindow, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const DEFAULT_WEB_URL: &str = "https://newhomepage-desk.pages.dev";
const DEFAULT_COLLAPSED_W: f64 = 580.0;
const DEFAULT_COLLAPSED_H: f64 = 66.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SavedPosition {
    center_x: f64,
    top_y: f64,
}

fn pos_file_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_local_data_dir().ok()?;
    let _ = fs::create_dir_all(&dir);
    Some(dir.join("island-position.json"))
}

fn load_saved_position(app: &AppHandle) -> Option<SavedPosition> {
    let p = pos_file_path(app)?;
    let raw = fs::read_to_string(p).ok()?;
    serde_json::from_str(&raw).ok()
}

fn persist_window_position(app: &AppHandle, win: &WebviewWindow) {
    let Some(path) = pos_file_path(app) else {
        return;
    };
    let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
    let Ok(pos) = win.outer_position() else {
        return;
    };
    let Ok(size) = win.outer_size() else {
        return;
    };
    let saved = SavedPosition {
        center_x: (pos.x as f64 + size.width as f64 / 2.0) / scale,
        top_y: pos.y as f64 / scale,
    };
    if let Ok(json) = serde_json::to_string_pretty(&saved) {
        let _ = fs::write(path, json);
    }
}

fn monitor_bounds_logical(win: &WebviewWindow) -> (f64, f64, f64, f64) {
    let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
    let mon = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| win.primary_monitor().ok().flatten());
    if let Some(m) = mon {
        let p = m.position();
        let s = m.size();
        return (
            p.x as f64 / scale,
            p.y as f64 / scale,
            s.width as f64 / scale,
            s.height as f64 / scale,
        );
    }
    (0.0, 0.0, 1920.0, 1080.0)
}

fn place_window_clamped(win: &WebviewWindow, center_x: f64, top_y: f64, width: f64, height: f64) {
    let (mx, my, mw, mh) = monitor_bounds_logical(win);
    let safe_w = width.clamp(320.0, (mw - 16.0).max(320.0));
    let safe_h = height.clamp(56.0, (mh - 32.0).max(56.0));
    let max_x = (mx + mw - safe_w - 8.0).max(mx + 8.0);
    let max_y = (my + mh - safe_h - 12.0).max(my + 4.0);
    let x = (center_x - safe_w / 2.0).clamp(mx + 8.0, max_x);
    let y = top_y.clamp(my + 4.0, max_y);

    let _ = win.set_size(Size::Logical(LogicalSize::new(safe_w, safe_h)));
    let _ = win.set_position(Position::Logical(LogicalPosition::new(x, y)));
}

fn snap_center_top(app: &AppHandle, win: &WebviewWindow) {
    let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
    let (w, h) = win
        .outer_size()
        .map(|s| (s.width as f64 / scale, s.height as f64 / scale))
        .unwrap_or((DEFAULT_COLLAPSED_W, DEFAULT_COLLAPSED_H));
    let (mx, my, mw, _) = monitor_bounds_logical(win);
    place_window_clamped(win, mx + mw / 2.0, my + 8.0, w, h);
    persist_window_position(app, win);
}

fn toggle_main_window(app: &AppHandle) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let visible = win.is_visible().unwrap_or(false);
    if visible {
        let _ = win.hide();
    } else {
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn open_url_in_browser(url: &str) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http/https URLs are allowed".into());
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_island_expanded(app: AppHandle, expanded: bool, width: f64, height: f64) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
    let (cur_center_x, cur_top_y) = match (win.outer_position(), win.outer_size()) {
        (Ok(p), Ok(s)) => (
            (p.x as f64 + s.width as f64 / 2.0) / scale,
            p.y as f64 / scale,
        ),
        _ => {
            let (mx, my, mw, _) = monitor_bounds_logical(&win);
            (mx + mw / 2.0, my + 8.0)
        }
    };
    let target_w = if expanded { width.max(560.0) } else { width.max(460.0) };
    let target_h = if expanded { height.max(500.0) } else { height.clamp(58.0, 96.0) };
    place_window_clamped(&win, cur_center_x, cur_top_y, target_w, target_h);
    if expanded {
        // Actively grab OS focus on expand so clicking anywhere outside desktop triggers Focused(false) auto-collapse!
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn center_island_top(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        snap_center_top(&app, &win);
    }
}

#[tauri::command]
fn save_island_position(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        persist_window_position(&app, &win);
    }
}

#[tauri::command]
fn hide_island(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    open_url_in_browser(&url)
}

#[tauri::command]
fn get_autostart_enabled(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_autostart_enabled(app: AppHandle, enabled: bool) -> bool {
    let mgr = app.autolaunch();
    let res = if enabled { mgr.enable() } else { mgr.disable() };
    if res.is_ok() {
        mgr.is_enabled().unwrap_or(enabled)
    } else {
        mgr.is_enabled().unwrap_or(false)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            set_island_expanded,
            center_island_top,
            save_island_position,
            hide_island,
            open_external_url,
            get_autostart_enabled,
            set_autostart_enabled
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            // 1. Initial positioning: restore saved top-center anchor or center at top of primary monitor
            if let Some(win) = app.get_webview_window("main") {
                if let Some(saved) = load_saved_position(&handle) {
                    place_window_clamped(
                        &win,
                        saved.center_x,
                        saved.top_y,
                        DEFAULT_COLLAPSED_W,
                        DEFAULT_COLLAPSED_H,
                    );
                } else {
                    let (mx, my, mw, _) = monitor_bounds_logical(&win);
                    place_window_clamped(
                        &win,
                        mx + mw / 2.0,
                        my + 8.0,
                        DEFAULT_COLLAPSED_W,
                        DEFAULT_COLLAPSED_H,
                    );
                }

                // Hide to system tray on close, and notify WebView on OS focus loss for instant auto-collapse
                let win_clone = win.clone();
                win.on_window_event(move |event| match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                    WindowEvent::Focused(false) => {
                        let _ = win_clone.eval(
                            "window.dispatchEvent(new CustomEvent('nhp-island-blur'))",
                        );
                    }
                    _ => {}
                });
            }

            // 2. System Tray Menu (Left-click toggles show/hide, Right-click opens full menu)
            let toggle_item = MenuItem::with_id(
                app,
                "toggle",
                "显示 / 隐藏灵动岛 (Ctrl+Shift+Space)",
                true,
                None::<&str>,
            )?;
            let center_item = MenuItem::with_id(app, "center", "居中贴顶归位", true, None::<&str>)?;
            let web_item = MenuItem::with_id(app, "open_web", "打开完整网页版首页", true, None::<&str>)?;
            let autostart_initial = handle.autolaunch().is_enabled().unwrap_or(false);
            let autostart_item = CheckMenuItem::with_id(
                app,
                "autostart",
                "开机自动启动",
                true,
                autostart_initial,
                None::<&str>,
            )?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出 newHomePage 灵动岛", true, None::<&str>)?;

            let menu = Menu::with_items(
                app,
                &[
                    &toggle_item,
                    &center_item,
                    &web_item,
                    &autostart_item,
                    &sep,
                    &quit_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("newHomePage 灵动岛 (Ctrl+Shift+Space)")
                .show_menu_on_left_click(false)
                .on_menu_event({
                    let autostart_ref = autostart_item.clone();
                    move |app, event| match event.id.as_ref() {
                        "toggle" => toggle_main_window(app),
                        "center" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                snap_center_top(app, &win);
                                let _ = win.set_focus();
                            }
                        }
                        "open_web" => {
                            let _ = open_url_in_browser(DEFAULT_WEB_URL);
                        }
                        "autostart" => {
                            let mgr = app.autolaunch();
                            let cur = mgr.is_enabled().unwrap_or(false);
                            let _ = if cur { mgr.disable() } else { mgr.enable() };
                            let next = mgr.is_enabled().unwrap_or(!cur);
                            let _ = autostart_ref.set_checked(next);
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            tray_builder.build(app)?;

            // 3. Global Shortcut: Ctrl + Shift + Space to toggle/focus Dynamic Island from any Windows app
            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            let _ = app
                .global_shortcut()
                .on_shortcut(shortcut, |app_handle, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_main_window(app_handle);
                    }
                });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running newHomePage Dynamic Island");
}
