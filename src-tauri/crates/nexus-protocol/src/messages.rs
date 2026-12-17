//! JSON control-plane and shared domain types.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Windows,
    Macos,
    Ios,
    Ipados,
    Android,
    Web,
    Linux,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DeviceKind {
    Desktop,
    Laptop,
    Tablet,
    Phone,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum VideoCodec {
    H264,
    H265,
    Av1,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DeviceCapabilities {
    pub capture: bool,
    pub input: bool,
    pub audio: bool,
    pub terminal: bool,
    #[serde(default)]
    pub wake_on_lan: bool,
    #[serde(default)]
    pub codecs: Vec<VideoCodec>,
    #[serde(default)]
    pub max_width: u32,
    #[serde(default)]
    pub max_height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    pub id: String,
    pub name: String,
    pub platform: Platform,
    pub kind: DeviceKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub os: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub arch: Option<String>,
    pub address: String,
    pub online: bool,
    pub last_active: String,
    pub fingerprint: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capabilities: Option<DeviceCapabilities>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DisplayKind {
    Display,
    Window,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DisplayTarget {
    pub id: String,
    pub kind: DisplayKind,
    pub name: String,
    pub width: u32,
    pub height: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
    #[serde(default)]
    pub primary: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale_factor: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SessionTelemetry {
    pub latency_ms: u32,
    pub fps: u32,
    pub target_fps: u32,
    pub width: u32,
    pub height: u32,
    pub codec: VideoCodec,
    pub bitrate_kbps: u32,
    pub packet_loss_pct: f64,
    pub rtt_jitter_ms: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum EndpointRoute {
    Lan,
    Tailscale,
    Manual,
    Relay,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Endpoint {
    pub route: EndpointRoute,
    pub address: String,
    pub port: u16,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub latency_ms: Option<u32>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn platform_and_codec_serialize_lowercase() {
        assert_eq!(serde_json::to_string(&Platform::Macos).unwrap(), "\"macos\"");
        assert_eq!(serde_json::to_string(&VideoCodec::H265).unwrap(), "\"h265\"");
    }

    #[test]
    fn device_uses_camel_case_keys() {
        let device = Device {
            id: "nxs-1".into(),
            name: "Gaming PC".into(),
            platform: Platform::Windows,
            kind: DeviceKind::Desktop,
            os: Some("Windows 11 Pro".into()),
            arch: Some("x64".into()),
            address: "192.168.1.42".into(),
            online: true,
            last_active: "Now".into(),
            fingerprint: "AA:BB".into(),
            tags: vec!["LAN".into()],
            capabilities: None,
        };
        let json = serde_json::to_string(&device).unwrap();
        assert!(json.contains("\"lastActive\""));
        assert!(!json.contains("last_active"));
    }
}
