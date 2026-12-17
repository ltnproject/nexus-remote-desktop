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
