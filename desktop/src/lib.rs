pub mod storage;

use serde::Serialize;
use serde_json::{Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt as _};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogResult};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::{Update, UpdaterExt};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

const MAIN_WINDOW: &str = "main";
const HIDDEN_ARG: &str = "--hidden";
const AUTOSTART_OFF_MARKER: &str = "autostart-off";
const LAST_VERSION_FILE: &str = "last-version";
const REPOSITORY: &str = "https://github.com/ttncode/notelet";
const CHECK_EVERY: Duration = Duration::from_secs(24 * 60 * 60);
// How long the page gets to write pending edits before Quit or an update goes ahead anyway.
const FLUSH_TIMEOUT: Duration = Duration::from_secs(5);

enum Pending {
    Quit,
    /// Downloaded already, so only the install runs after the page has saved.
    Update(Box<Update>, Vec<u8>),
}

impl Pending {
    fn name(&self) -> &'static str {
        match self {
            Pending::Quit => "quit",
            Pending::Update(..) => "update",
        }
    }
}

#[derive(Default)]
struct AppState {
    storage_lock: Mutex<()>,
    pending: Mutex<Option<Pending>>,
    update_item: Mutex<Option<MenuItem<Wry>>>,
    /// Downloaded by the background check; installed when the user clicks "Restart to update".
    ready_update: Mutex<Option<(Box<Update>, Vec<u8>)>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LoadResponse {
    data: Map<String, Value>,
    recovered: Option<&'static str>,
    damaged_path: Option<String>,
}

#[derive(Clone, Serialize)]
struct FlushRequest {
    then: &'static str,
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|error| error.to_string())
}

// Reading and writing the file stay off the main thread, where a slow disk would freeze the window.
#[tauri::command(async)]
fn storage_load(app: AppHandle, state: State<AppState>) -> Result<LoadResponse, String> {
    let _guard = state.storage_lock.lock().map_err(|error| error.to_string())?;
    let loaded = storage::load(&data_dir(&app)?).map_err(|error| error.to_string())?;
    Ok(LoadResponse {
        data: loaded.data,
        recovered: loaded.recovered,
        damaged_path: loaded.damaged_path.map(|path| path.display().to_string()),
    })
}

#[tauri::command(async)]
fn storage_save(app: AppHandle, state: State<AppState>, data: Map<String, Value>) -> Result<(), String> {
    let _guard = state.storage_lock.lock().map_err(|error| error.to_string())?;
    storage::save(&data_dir(&app)?, &data).map_err(|error| error.to_string())
}

#[tauri::command]
fn toggle_maximize(window: WebviewWindow) -> Result<(), String> {
    let maximized = window.is_maximized().map_err(|error| error.to_string())?;
    let result = if maximized { window.unmaximize() } else { window.maximize() };
    result.map_err(|error| error.to_string())
}

#[tauri::command]
fn after_flush(app: AppHandle, then: String) {
    run_pending(&app, &then);
}

/// Native Save dialog for a backup. `Ok(false)` when the user cancels.
#[tauri::command]
async fn save_backup(app: AppHandle, file_name: String, text: String) -> Result<bool, String> {
    let mut dialog = app.dialog().file().set_file_name(&file_name).add_filter("Notelet backup", &["json"]);
    if let Ok(downloads) = app.path().download_dir() {
        dialog = dialog.set_directory(downloads);
    }
    let Some(chosen) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    let path = chosen.into_path().map_err(|error| error.to_string())?;
    std::fs::write(path, text).map_err(|error| error.to_string())?;
    Ok(true)
}

fn window_state_flags() -> StateFlags {
    StateFlags::all() - StateFlags::VISIBLE
}

fn show_main(app: &AppHandle) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else { return };
    #[cfg(windows)]
    set_low_memory(&window, false);
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

fn hide_main(app: &AppHandle) {
    let _ = app.save_window_state(window_state_flags());
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.hide();
        #[cfg(windows)]
        set_low_memory(&window, true);
    }
}

/// Asks the page to write pending edits, then quits or updates once it answers or the timeout
/// passes, whichever comes first.
fn request_after_flush(app: &AppHandle, pending: Pending) {
    let then = pending.name();
    if let Ok(mut slot) = app.state::<AppState>().pending.lock() {
        *slot = Some(pending);
    }
    let _ = app.emit("flush-request", FlushRequest { then });
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(FLUSH_TIMEOUT);
        run_pending(&handle, then);
    });
}

/// `then` is the action the page saved for, or `"cancel"` when its save failed: the pending
/// action is dropped and the window shown, so the unsaved text stays in front of the user.
fn run_pending(app: &AppHandle, then: &str) {
    let state = app.state::<AppState>();
    let pending = {
        let Ok(mut slot) = state.pending.lock() else { return };
        if then == "cancel" {
            slot.take();
            drop(slot);
            show_main(app);
            return;
        }
        if slot.as_ref().map(Pending::name) != Some(then) {
            return;
        }
        slot.take()
    };
    // Exiting or installing ends the process, so a save still being written finishes first.
    let _guard = state.storage_lock.lock();
    match pending {
        Some(Pending::Quit) => {
            let _ = app.save_window_state(window_state_flags());
            app.exit(0);
        }
        Some(Pending::Update(update, bytes)) => {
            let _ = app.save_window_state(window_state_flags());
            match update.install(bytes) {
                Ok(()) => app.restart(),
                Err(error) => show_message(app, format!("Couldn't install the update: {error}")),
            }
        }
        None => {}
    }
}

/// The installer reopens Notelet with the arguments it was started with, so a copy started
/// hidden at login would come back hidden in the tray after an update. The first start of a
/// version shows the window whatever its arguments; the version is then remembered.
fn is_first_start_of_version(dir: &Path, version: &str) -> bool {
    let file = dir.join(LAST_VERSION_FILE);
    if std::fs::read_to_string(&file).is_ok_and(|seen| seen == version) {
        return false;
    }
    let _ = std::fs::create_dir_all(dir);
    let _ = std::fs::write(&file, version);
    true
}

fn show_message(app: &AppHandle, text: String) {
    app.dialog().message(text).title("Notelet").show(|_| {});
}

/// Checks at start and once a day without asking. A found update downloads and waits behind
/// "Restart to update to X.Y.Z"; a failed background check stays quiet until the user checks.
fn watch_for_updates(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || loop {
        tauri::async_runtime::block_on(check_in_background(&app));
        std::thread::sleep(CHECK_EVERY);
    });
}

async fn check_in_background(app: &AppHandle) {
    if app.state::<AppState>().ready_update.lock().is_ok_and(|ready| ready.is_some()) {
        return;
    }
    let Ok(Some(update)) = find_update(app).await else { return };
    let Ok(bytes) = update.download(|_, _| {}, || {}).await else { return };
    set_update_item(app, &format!("Restart to update to {}", update.version), true);
    if let Ok(mut ready) = app.state::<AppState>().ready_update.lock() {
        *ready = Some((Box::new(update), bytes));
    }
}

fn on_update_clicked(app: &AppHandle) {
    let ready = app.state::<AppState>().ready_update.lock().ok().and_then(|mut ready| ready.take());
    if let Some((update, bytes)) = ready {
        set_update_item(app, "Check for updates", true);
        request_after_flush(app, Pending::Update(update, bytes));
        return;
    }
    tauri::async_runtime::spawn(check_now(app.clone()));
}

async fn check_now(app: AppHandle) {
    set_update_item(&app, "Checking for updates…", false);
    let result = find_update(&app).await;
    set_update_item(&app, "Check for updates", true);

    match result {
        Ok(Some(update)) if !ask_to_install(&app, &update.version) => {}
        // Downloading first keeps the gap between the page's last save and the installer closing
        // the app to the install alone.
        Ok(Some(update)) => match update.download(|_, _| {}, || {}).await {
            Ok(bytes) => request_after_flush(&app, Pending::Update(Box::new(update), bytes)),
            Err(error) => show_message(&app, format!("Couldn't download the update: {error}")),
        },
        Ok(None) => show_message(&app, format!("Notelet {} is the latest version.", app.package_info().version)),
        Err(error) => show_message(&app, format!("Couldn't check for updates: {error}")),
    }
}

async fn find_update(app: &AppHandle) -> tauri_plugin_updater::Result<Option<Update>> {
    app.updater()?.check().await
}

fn ask_to_install(app: &AppHandle, version: &str) -> bool {
    let choice = app
        .dialog()
        .message(format!(
            "Notelet {version} is available (you have {}).\n\nDownload and install it now? Notelet restarts by itself.",
            app.package_info().version
        ))
        .title("Notelet")
        .buttons(MessageDialogButtons::YesNoCancelCustom(
            "Install and restart".to_string(),
            "Release notes".to_string(),
            "Later".to_string(),
        ))
        .blocking_show_with_result();
    match choice {
        MessageDialogResult::Custom(choice) if choice == "Release notes" => {
            open_url(app, &format!("{REPOSITORY}/releases/tag/v{version}"));
            false
        }
        MessageDialogResult::Custom(choice) => choice == "Install and restart",
        MessageDialogResult::Yes => true,
        _ => false,
    }
}

fn set_update_item(app: &AppHandle, text: &str, enabled: bool) {
    let state = app.state::<AppState>();
    let Ok(item) = state.update_item.lock() else { return };
    if let Some(item) = item.as_ref() {
        let _ = item.set_text(text);
        let _ = item.set_enabled(enabled);
    }
}

/// Field ids match `.github/ISSUE_TEMPLATE/bug_report.yml`.
fn bug_report_url(app: &AppHandle) -> String {
    format!(
        "{REPOSITORY}/issues/new?template=bug_report.yml&version={}&os={}",
        app.package_info().version,
        std::env::consts::OS
    )
}

fn open_url(app: &AppHandle, url: &str) {
    if let Err(error) = app.opener().open_url(url, None::<&str>) {
        show_message(app, format!("Couldn't open {url}: {error}"));
    }
}

fn autostart_marker(app: &AppHandle) -> Option<PathBuf> {
    data_dir(app).ok().map(|dir| dir.join(AUTOSTART_OFF_MARKER))
}

/// Start with Windows is on unless the user turned it off from the tray, which leaves a marker file.
fn apply_autostart_choice(app: &AppHandle) -> bool {
    let turned_off = autostart_marker(app).is_some_and(|marker| marker.exists());
    if !turned_off {
        let _ = app.autolaunch().enable();
    }
    !turned_off
}

fn set_autostart(app: &AppHandle, enabled: bool) {
    let Some(marker) = autostart_marker(app) else { return };
    if enabled {
        let _ = std::fs::remove_file(&marker);
        let _ = app.autolaunch().enable();
    } else {
        if let Some(dir) = marker.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(&marker, b"");
        let _ = app.autolaunch().disable();
    }
}

fn build_tray(app: &AppHandle, autostart_on: bool) -> tauri::Result<()> {
    let current = app.package_info().version.to_string();
    let version = MenuItem::with_id(app, "version", format!("Notelet {current}"), false, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "Open Notelet", true, None::<&str>)?;
    let check = MenuItem::with_id(app, "check-updates", "Check for updates", true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(app, "autostart", "Start with Windows", true, autostart_on, None::<&str>)?;
    let whats_new = MenuItem::with_id(app, "whats-new", format!("What's new in {current}"), true, None::<&str>)?;
    let report = MenuItem::with_id(app, "report-bug", "Report a bug", true, None::<&str>)?;
    let help = Submenu::with_items(app, "Help", true, &[&whats_new, &report])?;
    let quit = MenuItem::with_id(app, "quit", "Quit Notelet", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &version,
            &open,
            &PredefinedMenuItem::separator(app)?,
            &check,
            &autostart,
            &help,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    if let Ok(mut item) = app.state::<AppState>().update_item.lock() {
        *item = Some(check);
    }
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip(format!("Notelet {current}"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "check-updates" => on_update_clicked(app),
            "autostart" => set_autostart(app, autostart.is_checked().unwrap_or(false)),
            "whats-new" => open_url(app, &format!("{REPOSITORY}/releases/tag/v{}", app.package_info().version)),
            "report-bug" => open_url(app, &bug_report_url(app)),
            "quit" => request_after_flush(app, Pending::Quit),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// WebView2's browser keys (F5, Ctrl+P, Ctrl+F find bar, Alt+arrows, …) would otherwise act
/// before Notelet's own shortcuts. Editing keys such as Ctrl+C and Ctrl+Z are not affected.
#[cfg(windows)]
fn disable_browser_keys(window: &WebviewWindow) {
    let _ = window.with_webview(|webview| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
        use windows_core::Interface;
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let Ok(settings) = core.Settings() else { return };
        if let Ok(settings) = settings.cast::<ICoreWebView2Settings3>() {
            let _ = settings.SetAreBrowserAcceleratorKeysEnabled(false);
        }
    });
}

/// Lets WebView2 give memory back while Notelet waits in the tray. The page keeps running, which
/// Quit and updates need for its last save; suspending it would stop that.
#[cfg(windows)]
fn set_low_memory(window: &WebviewWindow, low: bool) {
    let _ = window.with_webview(move |webview| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
        };
        use windows_core::Interface;
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        // Older WebView2 runtimes do not have it.
        if let Ok(core) = core.cast::<ICoreWebView2_19>() {
            let level = if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
            let _ = core.SetMemoryUsageTargetLevel(level);
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Registered first, as the plugin requires: a second launch only brings the window forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![HIDDEN_ARG])))
        .plugin(tauri_plugin_window_state::Builder::default().with_state_flags(window_state_flags()).build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            storage_load,
            storage_save,
            toggle_maximize,
            after_flush,
            save_backup
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                hide_main(window.app_handle());
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let autostart_on = apply_autostart_choice(&handle);
            build_tray(&handle, autostart_on)?;
            watch_for_updates(&handle);
            let version = app.package_info().version.to_string();
            let follows_update = data_dir(&handle).is_ok_and(|dir| is_first_start_of_version(&dir, &version));
            let starts_hidden = !follows_update && std::env::args().any(|arg| arg == HIDDEN_ARG);
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                disable_browser_keys(&window);
                if starts_hidden {
                    set_low_memory(&window, true);
                }
            }
            if !starts_hidden {
                show_main(&handle);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Notelet");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_first_start_of_a_version_shows_the_window() {
        let dir = tempfile::tempdir().unwrap();
        let data = dir.path().join("not-created-yet");
        assert!(is_first_start_of_version(&data, "0.4.3"));
        assert!(!is_first_start_of_version(&data, "0.4.3"));
        assert!(is_first_start_of_version(&data, "0.4.4"));
        assert!(!is_first_start_of_version(&data, "0.4.4"));
    }
}
