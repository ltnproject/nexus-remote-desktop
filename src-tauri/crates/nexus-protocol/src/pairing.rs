//! Pairing PIN derivation and attempt throttle (HMAC-SHA256).

use hmac::{Hmac, Mac};
use sha2::Sha256;
use thiserror::Error;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PairingError {
    #[error("invalid hex string")]
    InvalidHex,
    #[error("digits must be between 4 and 10")]
    InvalidDigits,
}

pub fn decode_hex(input: &str) -> Result<Vec<u8>, PairingError> {
    let cleaned = input.trim();
    if cleaned.len() % 2 != 0 || !cleaned.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(PairingError::InvalidHex);
    }
    (0..cleaned.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&cleaned[i..i + 2], 16).map_err(|_| PairingError::InvalidHex))
        .collect()
}

/// Same label and truncation as the TypeScript implementation.
pub fn derive_pairing_pin(secret: &[u8], counter: u64, digits: usize) -> String {
    assert!((4..=10).contains(&digits), "digits must be 4..10");
    let mut mac = HmacSha256::new_from_slice(secret).expect("HMAC accepts keys of any size");
    mac.update(format!("nexus-pair|v1|{counter}").as_bytes());
    let digest = mac.finalize().into_bytes();
    let value = u32::from_be_bytes([digest[0], digest[1], digest[2], digest[3]]) as u64;
    let modulus = 10u64.pow(digits as u32);
    format!("{:0width$}", value % modulus, width = digits)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AttemptState {
    pub locked: bool,
    pub attempts_remaining: u32,
    pub backoff_ms: u64,
}

pub fn attempt_policy(failed_attempts: u32, max_attempts: u32, cooldown_ms: u64) -> AttemptState {
    let locked = failed_attempts >= max_attempts;
    let backoff_ms = if failed_attempts < 3 {
        0
    } else if locked {
        cooldown_ms
    } else {
        (1000u64 << (failed_attempts - 2).min(3)).min(8000)
    };
    AttemptState {
        locked,
        attempts_remaining: max_attempts.saturating_sub(failed_attempts),
        backoff_ms,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: [u8; 32] = [7u8; 32];

    #[test]
    fn pins_are_six_digits_and_stable() {
        let pin = derive_pairing_pin(&SECRET, 0, 6);
        assert_eq!(pin.len(), 6);
        assert!(pin.chars().all(|c| c.is_ascii_digit()));
        assert_eq!(pin, derive_pairing_pin(&SECRET, 0, 6));
        assert_ne!(pin, derive_pairing_pin(&SECRET, 1, 6));
    }

    #[test]
    fn decodes_hex_and_rejects_odd_input() {
        assert_eq!(decode_hex("0aff").unwrap(), vec![0x0a, 0xff]);
        assert_eq!(decode_hex("abc"), Err(PairingError::InvalidHex));
        assert_eq!(decode_hex("zz"), Err(PairingError::InvalidHex));
    }

    #[test]
    fn escalates_and_locks() {
        assert_eq!(attempt_policy(0, 5, 30_000).backoff_ms, 0);
        assert_eq!(attempt_policy(3, 5, 30_000).backoff_ms, 2000);
        assert_eq!(attempt_policy(4, 5, 30_000).attempts_remaining, 1);
        let locked = attempt_policy(5, 5, 30_000);
        assert!(locked.locked);
        assert_eq!(locked.attempts_remaining, 0);
        assert_eq!(locked.backoff_ms, 30_000);
    }
}
