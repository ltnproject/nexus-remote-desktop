//! Platform-agnostic NEXUS host core.
//!
//! Native capture/encoding/input adapters implement the traits in this crate.
//! The desktop app wires them through Tauri commands; tests use the mocks so
//! session and framing behaviour can be verified without a GPU or display.

pub mod capture;
pub mod encode;
pub mod input;
pub mod recording;
pub mod session;
pub mod transfer;
pub mod wol;

pub use capture::{CaptureBackend, CaptureError, FrameSink, MockCapture};
pub use encode::{plan_encoder, Codec, EncoderBackend, EncoderPlan, HardwareSupport};
pub use input::{InputEvent, InputInjector, KeyAction, MockInjector};
pub use session::{SessionError, SessionInfo, SessionManager, SessionRequest, SessionState};
pub use transfer::{expected_chunk_length, plan_transfer, FileReceiver, ReceiveError, ReceivedFile, TransferError, TransferPlan};
