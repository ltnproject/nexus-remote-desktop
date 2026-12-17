//! Screen capture abstraction.
//!
//! Native adapters:
//! - Windows: `windows-capture` (DXGI Desktop Duplication + WGC fallback).
//! - macOS: `ScreenCaptureKit` via `objc2-screen-capture-kit`, or `scap`.
//!
//! Adapters are feature-gated and live behind this trait so the rest of the
//! core (encoding, session, transport) stays platform-neutral and testable.

use std::sync::Mutex;

use nexus_protocol::{DisplayTarget, DisplayKind};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CaptureError {
    #[error("capture target closed")]
    TargetClosed,
    #[error("screen recording permission denied")]
    PermissionDenied,
    #[error("capture backend unavailable: {0}")]
    Backend(String),
    #[error("no such target: {0}")]
    UnknownTarget(String),
}

pub trait FrameSink: Send + Sync {
    /// Return `false` to request that capture stops.
    fn on_frame(&self, pts_micros: u64, keyframe: bool, data: &[u8]) -> bool;
}

pub trait CaptureBackend: Send {
    fn targets(&self) -> Result<Vec<DisplayTarget>, CaptureError>;
    fn start(&mut self, target_id: &str, sink: Box<dyn FrameSink>) -> Result<(), CaptureError>;
    fn stop(&mut self) -> Result<(), CaptureError>;
    fn is_running(&self) -> bool;
}

/// Deterministic backend used by tests and by preview builds without a display.
pub struct MockCapture {
    targets: Vec<DisplayTarget>,
    running: Mutex<Option<String>>,
}

impl MockCapture {
    pub fn new(targets: Vec<DisplayTarget>) -> Self {
        Self { targets, running: Mutex::new(None) }
    }

    pub fn demo() -> Self {
        Self::new(vec![DisplayTarget {
            id: "disp-1".into(),
            kind: DisplayKind::Display,
            name: "Display 1".into(),
            width: 1920,
            height: 1080,
            app: None,
            primary: true,
            scale_factor: Some(1.0),
        }])
    }
}

impl CaptureBackend for MockCapture {
    fn targets(&self) -> Result<Vec<DisplayTarget>, CaptureError> {
        Ok(self.targets.clone())
    }

    fn start(&mut self, target_id: &str, _sink: Box<dyn FrameSink>) -> Result<(), CaptureError> {
        if !self.targets.iter().any(|target| target.id == target_id) {
            return Err(CaptureError::UnknownTarget(target_id.to_string()));
        }
        *self.running.lock().expect("capture mutex poisoned") = Some(target_id.to_string());
        Ok(())
    }

    fn stop(&mut self) -> Result<(), CaptureError> {
        *self.running.lock().expect("capture mutex poisoned") = None;
        Ok(())
    }

    fn is_running(&self) -> bool {
        self.running.lock().expect("capture mutex poisoned").is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Null;

    impl FrameSink for Null {
        fn on_frame(&self, _pts_micros: u64, _keyframe: bool, _data: &[u8]) -> bool {
            true
        }
    }

    #[test]
    fn starts_and_stops_a_known_target() {
        let mut capture = MockCapture::demo();
        assert!(!capture.is_running());
        assert!(capture.start("disp-1", Box::new(Null)).is_ok());
        assert!(capture.is_running());
        assert!(capture.start("missing", Box::new(Null)).is_err());
        capture.stop().unwrap();
        assert!(!capture.is_running());
    }
}
