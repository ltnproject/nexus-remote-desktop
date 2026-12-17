use nexus_core::{InputEvent, SessionManager, SessionRequest};
use nexus_protocol::{build_magic_packet, parse_mac, Device, DisplayTarget};
use tauri::State;

#[tauri::command]
pub fn list_devices() -> Vec<Device> {
    // The pairing store hydrates this cache; the UI renders local state first.
    Vec::new()
}

#[tauri::command]
pub fn list_targets() -> Vec<DisplayTarget> {
    Vec::new()
}

#[tauri::command]
pub fn start_session(
    manager: State<'_, SessionManager>,
    device_id: String,
    target_id: Option<String>,
) -> Result<nexus_core::SessionInfo, String> {
    manager
        .start(SessionRequest { device_id, target_id })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn stop_session(manager: State<'_, SessionManager>) -> Result<(), String> {
    manager.stop().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn send_input(manager: State<'_, SessionManager>, event: InputEvent) -> Result<(), String> {
    manager.inject(event).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn wake_on_lan(mac: String, broadcast: Option<String>) -> Result<usize, String> {
    let parsed = parse_mac(&mac).ok_or_else(|| "invalid MAC address".to_string())?;
    let packet = build_magic_packet(&parsed, None).map_err(|error| error.to_string())?;
    nexus_core::wol::send_magic_packet(broadcast.as_deref().unwrap_or("255.255.255.255"), &[9, 7], &packet)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn pairing_code(secret_hex: String, counter: u64) -> Result<String, String> {
    let secret = nexus_protocol::pairing::decode_hex(&secret_hex).map_err(|error| error.to_string())?;
    Ok(nexus_protocol::pairing::derive_pairing_pin(&secret, counter, 6))
}
