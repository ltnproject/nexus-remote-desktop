//! Session state machine.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::input::{InputEvent, InputInjector, MockInjector};

static SESSION_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionState {
    Idle,
    Pairing,
    Connecting,
    Live,
    Closed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfo {
    pub session_id: String,
    pub device_id: String,
    pub target_id: Option<String>,
    pub state: SessionState,
    pub started_ms: u64,
}

#[derive(Debug, Clone)]
pub struct SessionRequest {
    pub device_id: String,
    pub target_id: Option<String>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum SessionError {
    #[error("device id is required")]
    InvalidDevice,
    #[error("another session is already active")]
    Busy,
    #[error("no active session")]
    NotConnected,
}

#[derive(Default)]
struct Inner {
    state: SessionState,
    info: Option<SessionInfo>,
    injector: MockInjector,
}

impl Default for SessionState {
    fn default() -> Self {
        SessionState::Idle
    }
}

pub struct SessionManager {
    inner: Mutex<Inner>,
}

impl Default for SessionManager {
    fn default() -> Self {
        Self { inner: Mutex::new(Inner::default()) }
    }
}

impl SessionManager {
    pub fn start(&self, request: SessionRequest) -> Result<SessionInfo, SessionError> {
        if request.device_id.trim().is_empty() {
            return Err(SessionError::InvalidDevice);
        }
        let mut inner = self.inner.lock().expect("session mutex poisoned");
        if matches!(inner.state, SessionState::Pairing | SessionState::Connecting | SessionState::Live) {
            return Err(SessionError::Busy);
        }
        let started_ms = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
        let info = SessionInfo {
            session_id: format!("s-{}", SESSION_COUNTER.fetch_add(1, Ordering::Relaxed)),
            device_id: request.device_id,
            target_id: request.target_id,
            state: SessionState::Live,
            started_ms,
        };
        inner.state = SessionState::Live;
        inner.info = Some(info.clone());
        Ok(info)
    }

    pub fn stop(&self) -> Result<(), SessionError> {
        let mut inner = self.inner.lock().expect("session mutex poisoned");
        if inner.info.is_none() {
            return Err(SessionError::NotConnected);
        }
        inner.state = SessionState::Closed;
        inner.info = None;
        Ok(())
    }

    pub fn inject(&self, event: InputEvent) -> Result<(), SessionError> {
        let mut inner = self.inner.lock().expect("session mutex poisoned");
        if inner.state != SessionState::Live || inner.info.is_none() {
            return Err(SessionError::NotConnected);
        }
        inner.injector.inject(event).map_err(|_| SessionError::NotConnected)
    }

    pub fn state(&self) -> SessionState {
        self.inner.lock().expect("session mutex poisoned").state
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::input::KeyAction;

    fn key() -> InputEvent {
        InputEvent::Key { action: KeyAction::Down, scancode: 0x1e, extended: false, modifiers: 0, repeat: false, unicode: None }
    }

    #[test]
    fn starts_live_and_rejects_a_second_session() {
        let manager = SessionManager::default();
        let info = manager.start(SessionRequest { device_id: "nxs-1".into(), target_id: Some("disp-1".into()) }).unwrap();
        assert_eq!(info.state, SessionState::Live);
        assert_eq!(manager.state(), SessionState::Live);
        assert_eq!(
            manager.start(SessionRequest { device_id: "nxs-2".into(), target_id: None }),
            Err(SessionError::Busy)
        );
    }

    #[test]
    fn requires_a_live_session_for_input_and_stops_cleanly() {
        let manager = SessionManager::default();
        assert_eq!(manager.inject(key()), Err(SessionError::NotConnected));
        manager.start(SessionRequest { device_id: "nxs-1".into(), target_id: None }).unwrap();
        assert!(manager.inject(key()).is_ok());
        manager.stop().unwrap();
        assert_eq!(manager.inject(key()), Err(SessionError::NotConnected));
        assert_eq!(manager.state(), SessionState::Closed);
    }

    #[test]
    fn rejects_blank_device_ids() {
        let manager = SessionManager::default();
        assert_eq!(
            manager.start(SessionRequest { device_id: "  ".into(), target_id: None }),
            Err(SessionError::InvalidDevice)
        );
    }
}
