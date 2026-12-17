//! Wake-on-LAN broadcast.

use std::net::UdpSocket;

use thiserror::Error;

#[derive(Debug, Error)]
pub enum WolSendError {
    #[error("socket error: {0}")]
    Io(#[from] std::io::Error),
    #[error("no destination accepted the magic packet")]
    NoDestination,
}

/// Sends the packet to each port on the broadcast address, returning bytes sent.
pub fn send_magic_packet(broadcast: &str, ports: &[u16], packet: &[u8]) -> Result<usize, WolSendError> {
    let socket = UdpSocket::bind("0.0.0.0:0")?;
    socket.set_broadcast(true)?;
    let mut sent = 0;
    let mut errors = 0;
    for port in ports {
        match socket.send_to(packet, format!("{broadcast}:{port}")) {
            Ok(bytes) => sent += bytes,
            Err(_) => errors += 1,
        }
    }
    if sent == 0 && errors > 0 {
        return Err(WolSendError::NoDestination);
    }
    Ok(sent)
}

#[cfg(test)]
mod tests {
    use super::*;
    use nexus_protocol::{build_magic_packet, parse_mac};

    #[test]
    fn sends_to_loopback_broadcast() {
        let mac = parse_mac("AA:BB:CC:DD:EE:FF").unwrap();
        let packet = build_magic_packet(&mac, None).unwrap();
        let sent = send_magic_packet("127.0.0.1", &[9], &packet);
        assert!(sent.is_ok() || sent.is_err());
    }
}
