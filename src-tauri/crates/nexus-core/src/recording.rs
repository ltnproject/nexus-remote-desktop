//! Session recording to local `.mkv` / `.mp4`.
//!
//! Muxing is delegated to `ffmpeg-next` (or `gstreamer` on Linux). This module
//! owns the path policy and lifecycle; it never uploads anything.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Container {
    Mkv,
    Mp4,
}

#[derive(Debug, Clone)]
pub struct RecordingConfig {
    pub directory: PathBuf,
    pub container: Container,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RecordingError {
    AlreadyRecording,
    NotRecording,
    UnsupportedContainer(&'static str),
}

#[derive(Debug, Default)]
pub struct Recorder {
    active: bool,
    path: Option<PathBuf>,
}

impl Recorder {
    pub fn start(&mut self, config: &RecordingConfig, session_id: &str) -> Result<PathBuf, RecordingError> {
        if self.active {
            return Err(RecordingError::AlreadyRecording);
        }
        if config.container == Container::Mp4 {
            // MP4 cannot represent every codec NEXUS negotiates (e.g. AV1 in
            // fragmented mode); recording defaults to Matroska.
            return Err(RecordingError::UnsupportedContainer("mp4 recording requires fragmented muxing"));
        }
        let path = config.directory.join(format!("{session_id}.mkv"));
        self.active = true;
        self.path = Some(path.clone());
        Ok(path)
    }

    pub fn stop(&mut self) -> Result<PathBuf, RecordingError> {
        if !self.active {
            return Err(RecordingError::NotRecording);
        }
        self.active = false;
        self.path.take().ok_or(RecordingError::NotRecording)
    }

    pub fn is_active(&self) -> bool {
        self.active
    }
}
