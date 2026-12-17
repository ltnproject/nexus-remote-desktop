mod commands;

use nexus_core::SessionManager;

pub fn run() {
    tauri::Builder::default()
        .manage(SessionManager::default())
        .invoke_handler(tauri::generate_handler![
            commands::list_devices,
            commands::list_targets,
            commands::start_session,
            commands::stop_session,
            commands::send_input,
            commands::wake_on_lan,
            commands::pairing_code,
        ])
        .run(tauri::generate_context!())
        .expect("error while running NEXUS");
}
