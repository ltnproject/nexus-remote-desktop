//! DataChannel framing. Mirrors `shared-protocol/src/framing.ts` byte for byte.

use thiserror::Error;

pub const MAGIC: u16 = 0x4e58;
pub const VERSION: u8 = 1;
pub const HEADER_SIZE: usize = 16;
pub const MAX_PAYLOAD: usize = 1024 * 1024;

pub const CHANNEL_VIDEO: u8 = 0;
pub const CHANNEL_AUDIO: u8 = 1;
pub const CHANNEL_INPUT: u8 = 2;
pub const CHANNEL_FILE: u8 = 3;
pub const CHANNEL_CLIPBOARD: u8 = 4;
pub const CHANNEL_TERMINAL: u8 = 5;
pub const CHANNEL_CONTROL: u8 = 6;

pub const FLAG_LAST: u8 = 1 << 0;
pub const FLAG_KEYFRAME: u8 = 1 << 1;
pub const FLAG_RESET: u8 = 1 << 2;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum FrameError {
    #[error("bad frame magic")]
    BadMagic,
    #[error("unsupported frame version {0}")]
    BadVersion(u8),
    #[error("payload {0} exceeds limit")]
    Oversize(usize),
    #[error("truncated frame header")]
    Truncated,
    #[error("unknown channel {0}")]
    BadChannel(u8),
    #[error("decoder buffer limit exceeded")]
    BufferOverflow,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Frame {
    pub channel: u8,
    pub opcode: u8,
    pub seq: u32,
    pub flags: u8,
    pub payload: Vec<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FrameHeader {
    pub channel: u8,
    pub opcode: u8,
    pub seq: u32,
    pub flags: u8,
    pub payload_length: usize,
}

pub fn encode_frame(frame: &Frame) -> Result<Vec<u8>, FrameError> {
    if frame.channel > CHANNEL_CONTROL {
        return Err(FrameError::BadChannel(frame.channel));
    }
    if frame.payload.len() > MAX_PAYLOAD {
        return Err(FrameError::Oversize(frame.payload.len()));
    }
    let mut out = Vec::with_capacity(HEADER_SIZE + frame.payload.len());
    out.extend_from_slice(&MAGIC.to_be_bytes());
    out.push(VERSION);
    out.push(frame.channel);
    out.push(frame.flags);
    out.push(frame.opcode);
    out.extend_from_slice(&[0, 0]);
    out.extend_from_slice(&frame.seq.to_be_bytes());
    out.extend_from_slice(&(frame.payload.len() as u32).to_be_bytes());
    out.extend_from_slice(&frame.payload);
    Ok(out)
}

pub fn decode_header(bytes: &[u8]) -> Result<FrameHeader, FrameError> {
    if bytes.len() < HEADER_SIZE {
        return Err(FrameError::Truncated);
    }
    let magic = u16::from_be_bytes([bytes[0], bytes[1]]);
    if magic != MAGIC {
        return Err(FrameError::BadMagic);
    }
    let version = bytes[2];
    if version != VERSION {
        return Err(FrameError::BadVersion(version));
    }
    let channel = bytes[3];
    if channel > CHANNEL_CONTROL {
        return Err(FrameError::BadChannel(channel));
    }
    let payload_length = u32::from_be_bytes([bytes[12], bytes[13], bytes[14], bytes[15]]) as usize;
    if payload_length > MAX_PAYLOAD {
        return Err(FrameError::Oversize(payload_length));
    }
    Ok(FrameHeader {
        channel,
        opcode: bytes[5],
        seq: u32::from_be_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]),
        flags: bytes[4],
        payload_length,
    })
}

pub struct FrameDecoder {
    buffer: Vec<u8>,
    max_buffered: usize,
}

impl FrameDecoder {
    pub fn new(max_buffered: usize) -> Self {
        Self { buffer: Vec::new(), max_buffered }
    }

    pub fn push(&mut self, chunk: &[u8]) -> Result<(), FrameError> {
        if self.buffer.len() + chunk.len() > self.max_buffered {
            return Err(FrameError::BufferOverflow);
        }
        self.buffer.extend_from_slice(chunk);
        Ok(())
    }

    pub fn read(&mut self) -> Result<Vec<Frame>, FrameError> {
        let mut frames = Vec::new();
        let mut offset = 0;
        while self.buffer.len() - offset >= HEADER_SIZE {
            let header = decode_header(&self.buffer[offset..])?;
            let total = HEADER_SIZE + header.payload_length;
            if self.buffer.len() - offset < total {
                break;
            }
            frames.push(Frame {
                channel: header.channel,
                opcode: header.opcode,
                seq: header.seq,
                flags: header.flags,
                payload: self.buffer[offset + HEADER_SIZE..offset + total].to_vec(),
            });
            offset += total;
        }
        if offset > 0 {
            self.buffer.drain(..offset);
        }
        Ok(frames)
    }

    pub fn buffered_bytes(&self) -> usize {
        self.buffer.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(payload: &[u8]) -> Frame {
        Frame { channel: CHANNEL_FILE, opcode: 0, seq: 7, flags: FLAG_LAST, payload: payload.to_vec() }
    }

    #[test]
    fn encodes_the_same_sixteen_byte_header() {
        let bytes = encode_frame(&frame(b"hello")).unwrap();
        assert_eq!(&bytes[0..2], &[0x4e, 0x58]);
        assert_eq!(bytes.len(), HEADER_SIZE + 5);
        let header = decode_header(&bytes).unwrap();
        assert_eq!(header.channel, CHANNEL_FILE);
        assert_eq!(header.seq, 7);
        assert_eq!(header.payload_length, 5);
    }

    #[test]
    fn decoder_reassembles_stream_chunks() {
        let mut stream = encode_frame(&frame(b"abc")).unwrap();
        stream.extend_from_slice(&encode_frame(&frame(b"defg")).unwrap());
        let mut decoder = FrameDecoder::new(1024);
        let mut frames = Vec::new();
        for chunk in stream.chunks(5) {
            decoder.push(chunk).unwrap();
            frames.extend(decoder.read().unwrap());
        }
        assert_eq!(frames.len(), 2);
        assert_eq!(frames[1].payload, b"defg");
        assert_eq!(decoder.buffered_bytes(), 0);
    }

    #[test]
    fn rejects_bad_magic_and_oversize_payloads() {
        let mut bytes = encode_frame(&frame(b"x")).unwrap();
        bytes[0] = 0;
        assert_eq!(decode_header(&bytes), Err(FrameError::BadMagic));
        let huge = Frame { channel: CHANNEL_FILE, opcode: 0, seq: 0, flags: 0, payload: vec![0; MAX_PAYLOAD + 1] };
        assert!(matches!(encode_frame(&huge), Err(FrameError::Oversize(_))));
    }

    #[test]
    fn guards_decoder_memory() {
        let mut decoder = FrameDecoder::new(4);
        assert_eq!(decoder.push(&[1, 2, 3, 4, 5]), Err(FrameError::BufferOverflow));
    }
}

#[cfg(test)]
mod parity {
    use super::*;

    #[derive(serde::Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Case {
        name: String,
        channel: u8,
        opcode: u8,
        seq: u32,
        flags: u8,
        payload_hex: String,
        expected_hex: String,
    }

    fn unhex(input: &str) -> Vec<u8> {
        assert!(input.len() % 2 == 0, "odd hex fixture");
        (0..input.len())
            .step_by(2)
            .map(|index| u8::from_str_radix(&input[index..index + 2], 16).expect("valid hex"))
            .collect()
    }

    fn hex(bytes: &[u8]) -> String {
        bytes.iter().map(|byte| format!("{byte:02x}")).collect()
    }

    #[test]
    fn matches_the_typescript_fixtures() {
        let cases: Vec<Case> = serde_json::from_str(include_str!(
            "../../../../tests/fixtures/frames.json"
        ))
        .expect("fixture json");
        assert!(!cases.is_empty());
        for case in cases {
            let frame = Frame {
                channel: case.channel,
                opcode: case.opcode,
                seq: case.seq,
                flags: case.flags,
                payload: unhex(&case.payload_hex),
            };
            let encoded = encode_frame(&frame).expect("encodes");
            assert_eq!(hex(&encoded), case.expected_hex.to_lowercase(), "case {}", case.name);
        }
    }
}
