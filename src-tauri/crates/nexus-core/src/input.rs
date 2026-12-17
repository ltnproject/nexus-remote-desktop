//! Input injection abstraction and event types shared with the web client.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum KeyAction {
    Down,
    Up,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum InputEvent {
    Key {
        action: KeyAction,
        scancode: u16,
        extended: bool,
        modifiers: u8,
        #[serde(default)]
        repeat: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        unicode: Option<u32>,
    },
    Pointer {
        action: String,
        x: u16,
        y: u16,
        button: u8,
        modifiers: u8,
    },
    Wheel {
        delta_x: i32,
        delta_y: i32,
        modifiers: u8,
    },
    Hover {
        x: u16,
        y: u16,
        pressure: f64,
        tilt_x: i32,
        tilt_y: i32,
    },
}

#[derive(Debug, Error)]
pub enum InputError {
    #[error("input injection failed: {0}")]
    Backend(String),
}

pub trait InputInjector: Send {
    fn inject(&mut self, event: InputEvent) -> Result<(), InputError>;
}

#[derive(Default)]
pub struct MockInjector {
    events: Mutex<Vec<InputEvent>>,
}

impl MockInjector {
    pub fn recorded(&self) -> Vec<InputEvent> {
        self.events.lock().expect("injector mutex poisoned").clone()
    }
}

impl InputInjector for MockInjector {
    fn inject(&mut self, event: InputEvent) -> Result<(), InputError> {
        self.events.lock().expect("injector mutex poisoned").push(event);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mock_records_events() {
        let mut injector = MockInjector::default();
        injector
            .inject(InputEvent::Key { action: KeyAction::Down, scancode: 0x1e, extended: false, modifiers: 0, repeat: false, unicode: None })
            .unwrap();
        assert_eq!(injector.recorded().len(), 1);
    }
}
