//! Wake-on-LAN and address classification.

use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum WolError {
    #[error("invalid MAC address")]
    InvalidMac,
    #[error("SecureOn password must be 4 or 6 bytes")]
    InvalidPassword,
}

pub fn parse_mac(input: &str) -> Option<[u8; 6]> {
    let cleaned: String = input
        .chars()
        .filter(|c| !matches!(c, ':' | '-' | '.' | ' '))
        .collect();
    if cleaned.len() != 12 || !cleaned.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let mut mac = [0u8; 6];
    for i in 0..6 {
        mac[i] = u8::from_str_radix(&cleaned[i * 2..i * 2 + 2], 16).ok()?;
    }
    Some(mac)
}

/// 6 × 0xFF followed by the MAC repeated 16 times, plus optional SecureOn.
pub fn build_magic_packet(mac: &[u8; 6], password: Option<&[u8]>) -> Result<Vec<u8>, WolError> {
    if let Some(bytes) = password {
        if bytes.len() != 4 && bytes.len() != 6 {
            return Err(WolError::InvalidPassword);
        }
    }
    let mut packet = Vec::with_capacity(6 + 16 * 6 + password.map_or(0, |p| p.len()));
    packet.extend_from_slice(&[0xff; 6]);
    for _ in 0..16 {
        packet.extend_from_slice(mac);
    }
    if let Some(bytes) = password {
        packet.extend_from_slice(bytes);
    }
    Ok(packet)
}

fn parse_ipv4(address: &str) -> Option<u32> {
    let mut octets = [0u8; 4];
    let mut count = 0;
    for part in address.trim().split('.') {
        if count >= 4 || part.is_empty() || part.len() > 3 || !part.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
        octets[count] = part.parse::<u8>().ok()?;
        count += 1;
    }
    if count != 4 {
        return None;
    }
    Some(u32::from_be_bytes(octets))
}

pub fn is_tailscale_ipv4(address: &str) -> bool {
    match parse_ipv4(address) {
        Some(value) => value & 0xffc0_0000 == 0x6440_0000,
        None => false,
    }
}

pub fn is_private_lan_ipv4(address: &str) -> bool {
    match parse_ipv4(address) {
        Some(value) => {
            value & 0xff00_0000 == 0x0a00_0000
                || value & 0xfff0_0000 == 0xac10_0000
                || value & 0xffff_0000 == 0xc0a8_0000
                || value & 0xffff_0000 == 0xa9fe_0000
        }
        None => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_a_102_byte_packet() {
        let mac = parse_mac("AA:BB:CC:DD:EE:FF").unwrap();
        assert_eq!(parse_mac("aa-bb-cc-dd-ee-ff"), Some(mac));
        assert_eq!(parse_mac("nope"), None);

        let packet = build_magic_packet(&mac, None).unwrap();
        assert_eq!(packet.len(), 102);
        assert_eq!(&packet[..6], &[0xff; 6]);
        assert_eq!(&packet[6..12], &mac);
    }

    #[test]
    fn appends_secureon_and_rejects_bad_lengths() {
        let mac = [0u8; 6];
        assert_eq!(build_magic_packet(&mac, Some(&[1, 2, 3, 4])).unwrap().len(), 106);
        assert_eq!(build_magic_packet(&mac, Some(&[1, 2, 3, 4, 5])), Err(WolError::InvalidPassword));
    }

    #[test]
    fn classifies_tailscale_and_lan() {
        assert!(is_tailscale_ipv4("100.64.0.1"));
        assert!(is_tailscale_ipv4("100.127.255.254"));
        assert!(!is_tailscale_ipv4("100.128.0.1"));
        assert!(is_private_lan_ipv4("192.168.1.42"));
        assert!(is_private_lan_ipv4("172.20.0.4"));
        assert!(!is_private_lan_ipv4("8.8.8.8"));
    }
}
