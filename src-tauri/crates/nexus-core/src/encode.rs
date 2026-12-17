//! Hardware encoder selection.
//!
//! The plan is pure so it can be unit tested on CI without a GPU. The actual
//! encoders are wired to Media Foundation / NVENC / VideoToolbox / VAAPI in the
//! native adapter crates.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Codec {
    H264,
    H265,
    Av1,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EncoderBackend {
    Nvenc,
    VideoToolbox,
    MediaFoundation,
    Vaapi,
    Software,
}

impl EncoderBackend {
    pub fn is_hardware(self) -> bool {
        !matches!(self, EncoderBackend::Software)
    }

    pub fn label(self) -> &'static str {
        match self {
            EncoderBackend::Nvenc => "nvenc",
            EncoderBackend::VideoToolbox => "videotoolbox",
            EncoderBackend::MediaFoundation => "media-foundation",
            EncoderBackend::Vaapi => "vaapi",
            EncoderBackend::Software => "software",
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
pub struct HardwareSupport {
    pub nvenc: bool,
    pub videotoolbox: bool,
    pub media_foundation: bool,
    pub vaapi: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EncoderPlan {
    pub codec: Codec,
    pub backend: EncoderBackend,
    pub hardware: bool,
}

pub fn plan_encoder(requested: Codec, support: &HardwareSupport) -> EncoderPlan {
    let backend = if support.nvenc {
        EncoderBackend::Nvenc
    } else if support.videotoolbox {
        EncoderBackend::VideoToolbox
    } else if support.media_foundation {
        EncoderBackend::MediaFoundation
    } else if support.vaapi {
        EncoderBackend::Vaapi
    } else {
        EncoderBackend::Software
    };
    EncoderPlan { codec: requested, backend, hardware: backend.is_hardware() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefers_nvenc_then_videotoolbox() {
        let plan = plan_encoder(Codec::H265, &HardwareSupport { nvenc: true, videotoolbox: true, ..Default::default() });
        assert_eq!(plan.backend, EncoderBackend::Nvenc);
        assert!(plan.hardware);
        assert_eq!(plan.codec, Codec::H265);

        let mac = plan_encoder(Codec::H265, &HardwareSupport { videotoolbox: true, ..Default::default() });
        assert_eq!(mac.backend, EncoderBackend::VideoToolbox);
    }

    #[test]
    fn falls_back_to_software() {
        let plan = plan_encoder(Codec::Av1, &HardwareSupport::default());
        assert_eq!(plan.backend, EncoderBackend::Software);
        assert!(!plan.hardware);
    }
}
