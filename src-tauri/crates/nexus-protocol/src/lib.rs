//! NEXUS protocol, Rust mirror of `shared-protocol`.
//!
//! The TypeScript package is the reference for field names; every JSON struct
//! here uses camelCase so both sides decode the same payloads.

pub mod framing;
pub mod messages;
pub mod pairing;
pub mod wol;

pub use framing::{
    decode_header, encode_frame, Frame, FrameDecoder, FrameError, FrameHeader, CHANNEL_AUDIO,
    CHANNEL_CLIPBOARD, CHANNEL_CONTROL, CHANNEL_FILE, CHANNEL_INPUT, CHANNEL_TERMINAL, CHANNEL_VIDEO,
    FLAG_KEYFRAME, FLAG_LAST, FLAG_RESET, HEADER_SIZE, MAX_PAYLOAD,
};
pub use messages::*;
pub use pairing::{attempt_policy, decode_hex, derive_pairing_pin, AttemptState};
pub use wol::{build_magic_packet, is_private_lan_ipv4, is_tailscale_ipv4, parse_mac, WolError};
