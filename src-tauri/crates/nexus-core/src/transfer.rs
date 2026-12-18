//! Chunk planning for file transfer, mirrored with `shared-protocol/transfer.ts`.

pub const DEFAULT_CHUNK_SIZE: u64 = 256 * 1024;
pub const MAX_CHUNK_SIZE: u64 = 4 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TransferPlan {
    pub size: u64,
    pub chunk_size: u64,
    pub total_chunks: u64,
    pub last_chunk_size: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TransferError {
    InvalidChunkSize,
    ChunkIndexOutOfRange,
}

pub fn plan_transfer(size: u64, chunk_size: u64) -> Result<TransferPlan, TransferError> {
    if chunk_size == 0 || chunk_size > MAX_CHUNK_SIZE {
        return Err(TransferError::InvalidChunkSize);
    }
    if size == 0 {
        return Ok(TransferPlan { size, chunk_size, total_chunks: 1, last_chunk_size: 0 });
    }
    let total_chunks = (size + chunk_size - 1) / chunk_size;
    Ok(TransferPlan {
        size,
        chunk_size,
        total_chunks,
        last_chunk_size: size - (total_chunks - 1) * chunk_size,
    })
}

pub fn expected_chunk_length(plan: TransferPlan, index: u64) -> Result<u64, TransferError> {
    if index >= plan.total_chunks {
        return Err(TransferError::ChunkIndexOutOfRange);
    }
    if index == plan.total_chunks - 1 {
        Ok(plan.last_chunk_size)
    } else {
        Ok(plan.chunk_size)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mirrors_the_ts_plan() {
        let plan = plan_transfer(1000, 256).unwrap();
        assert_eq!(plan.total_chunks, 4);
        assert_eq!(plan.last_chunk_size, 232);
        assert_eq!(expected_chunk_length(plan, 2).unwrap(), 256);
        assert_eq!(expected_chunk_length(plan, 9), Err(TransferError::ChunkIndexOutOfRange));
    }

    #[test]
    fn handles_empty_files_and_bad_sizes() {
        let plan = plan_transfer(0, DEFAULT_CHUNK_SIZE).unwrap();
        assert_eq!(plan.total_chunks, 1);
        assert_eq!(plan.last_chunk_size, 0);
        assert_eq!(plan_transfer(10, 0), Err(TransferError::InvalidChunkSize));
        assert_eq!(plan_transfer(10, MAX_CHUNK_SIZE + 1), Err(TransferError::InvalidChunkSize));
    }
}

use std::fs::File;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ReceiveError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("chunk {0} is out of range")]
    ChunkOutOfRange(u64),
    #[error("chunk {0} has length {1}, expected {2}")]
    BadChunkLength(u64, usize, u64),
    #[error("{0} chunks are still missing")]
    MissingChunks(u64),
    #[error("sha256 mismatch: expected {expected}, got {actual}")]
    HashMismatch { expected: String, actual: String },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReceivedFile {
    pub path: PathBuf,
    pub bytes: u64,
    pub sha256: String,
}

pub struct FileReceiver {
    file: File,
    path: PathBuf,
    plan: TransferPlan,
    expected: Option<[u8; 32]>,
    written: Vec<bool>,
    remaining: u64,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn hash_file(path: &Path) -> Result<String, ReceiveError> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hex(&hasher.finalize()))
}

impl FileReceiver {
    pub fn create(
        path: impl Into<PathBuf>,
        plan: TransferPlan,
        expected_sha256: Option<[u8; 32]>,
    ) -> Result<Self, ReceiveError> {
        let path = path.into();
        let file = File::create(&path)?;
        Ok(Self {
            file,
            path,
            plan,
            expected: expected_sha256,
            written: vec![false; plan.total_chunks as usize],
            remaining: plan.total_chunks,
        })
    }

    pub fn write_chunk(&mut self, index: u64, data: &[u8]) -> Result<(), ReceiveError> {
        let expected_len = expected_chunk_length(self.plan, index)
            .map_err(|_| ReceiveError::ChunkOutOfRange(index))?;
        if data.len() as u64 != expected_len {
            return Err(ReceiveError::BadChunkLength(index, data.len(), expected_len));
        }
        if self.written[index as usize] {
            return Ok(());
        }
        self.file.seek(SeekFrom::Start(index * self.plan.chunk_size))?;
        self.file.write_all(data)?;
        self.written[index as usize] = true;
        self.remaining -= 1;
        Ok(())
    }

    pub fn finish(mut self) -> Result<ReceivedFile, ReceiveError> {
        if self.remaining != 0 {
            return Err(ReceiveError::MissingChunks(self.remaining));
        }
        self.file.flush()?;
        drop(self.file);
        let actual = hash_file(&self.path)?;
        if let Some(expected) = self.expected {
            let expected_hex = hex(&expected);
            if expected_hex != actual {
                return Err(ReceiveError::HashMismatch { expected: expected_hex, actual });
            }
        }
        Ok(ReceivedFile { path: self.path, bytes: self.plan.size, sha256: actual })
    }
}

#[cfg(test)]
mod receive_tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(1);

    fn temp_path(label: &str) -> PathBuf {
        let id = COUNTER.fetch_add(1, Ordering::Relaxed);
        std::env::temp_dir().join(format!("nexus-{label}-{}-{id}.bin", std::process::id()))
    }

    fn sample() -> Vec<u8> {
        (0..1000u32).map(|value| (value % 251) as u8).collect()
    }

    fn digest(bytes: &[u8]) -> [u8; 32] {
        let mut hasher = Sha256::new();
        hasher.update(bytes);
        hasher.finalize().into()
    }

    #[test]
    fn assembles_out_of_order_chunks_and_verifies_sha256() {
        let data = sample();
        let plan = plan_transfer(data.len() as u64, 256).unwrap();
        let path = temp_path("receive-ok");
        let mut receiver = FileReceiver::create(&path, plan, Some(digest(&data))).unwrap();

        for index in [3u64, 0, 2, 1] {
            let start = (index * plan.chunk_size) as usize;
            let end = (start as u64 + expected_chunk_length(plan, index).unwrap()) as usize;
            receiver.write_chunk(index, &data[start..end]).unwrap();
        }

        let received = receiver.finish().unwrap();
        assert_eq!(std::fs::read(&received.path).unwrap(), data);
        assert_eq!(received.bytes, 1000);
        assert_eq!(received.sha256.len(), 64);
        std::fs::remove_file(received.path).ok();
    }

    #[test]
    fn rejects_short_chunks_and_out_of_range_indexes() {
        let plan = plan_transfer(1000, 256).unwrap();
        let mut receiver = FileReceiver::create(temp_path("receive-bad"), plan, None).unwrap();
        assert!(matches!(receiver.write_chunk(0, &[0u8; 10]), Err(ReceiveError::BadChunkLength(0, 10, 256))));
        assert!(matches!(receiver.write_chunk(9, &[0u8; 1]), Err(ReceiveError::ChunkOutOfRange(9))));
    }

    #[test]
    fn reports_missing_chunks_and_hash_mismatch() {
        let data = sample();
        let plan = plan_transfer(data.len() as u64, 256).unwrap();
        let path = temp_path("receive-missing");
        let mut receiver = FileReceiver::create(&path, plan, None).unwrap();
        receiver.write_chunk(0, &data[..256]).unwrap();
        assert!(matches!(receiver.finish(), Err(ReceiveError::MissingChunks(3))));

        let mut wrong = FileReceiver::create(temp_path("receive-hash"), plan, Some([0u8; 32])).unwrap();
        for index in 0..plan.total_chunks {
            let start = (index * plan.chunk_size) as usize;
            let end = (start as u64 + expected_chunk_length(plan, index).unwrap()) as usize;
            wrong.write_chunk(index, &data[start..end]).unwrap();
        }
        assert!(matches!(wrong.finish(), Err(ReceiveError::HashMismatch { .. })));
    }
}
