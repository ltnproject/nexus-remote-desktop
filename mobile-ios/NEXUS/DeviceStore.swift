import Foundation
import CryptoKit

struct PairedDevice: Identifiable, Hashable {
    let id: String
    let name: String
    let platform: String
    let address: String
    let fingerprint: String
    var online: Bool
    var lastActive: String
}

@MainActor
final class DeviceStore: ObservableObject {
    @Published var devices: [PairedDevice] = [
        PairedDevice(id: "nxs-7F3A-21C9", name: "Gaming PC", platform: "Windows 11 Pro", address: "192.168.1.42", fingerprint: "9C:41:7A:2E:8B:05:D3:66", online: true, lastActive: "Now"),
        PairedDevice(id: "nxs-2B8D-55E1", name: "MacBook Neo", platform: "macOS 15.3", address: "100.84.12.7", fingerprint: "3D:BE:71:04:9A:22:C8:10", online: true, lastActive: "2 min ago"),
        PairedDevice(id: "nxs-9C14-8A02", name: "Studio Mini", platform: "macOS 14.7", address: "192.168.1.87", fingerprint: "77:0C:12:AB:5E:33:90:41", online: false, lastActive: "Yesterday")
    ]
    @Published var activeSession: SessionHandle?
    @Published var lastError: String?

    func device(matching query: String) -> PairedDevice? {
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !needle.isEmpty else { return nil }
        return devices.first { device in
            device.id.lowercased() == needle || device.address == needle || device.name.lowercased() == needle
        }
    }

    func connect(_ device: PairedDevice, route: TransportRoute) {
        guard device.online else {
            lastError = "\(device.name) is offline. Try Wake-on-LAN."
            return
        }
        activeSession = SessionHandle(device: device, route: route)
    }

    func disconnect() {
        activeSession = nil
    }
}

struct SessionHandle: Identifiable {
    let id = UUID()
    let device: PairedDevice
    let route: TransportRoute
}

enum TransportRoute: String, CaseIterable {
    case lan = "LAN"
    case tailscale = "Tailscale"
    case relay = "Relay"
}

enum PairingCode {
    /// Mirrors `derive_pairing_pin` in shared-protocol/pairing.ts and the Rust crate:
    /// HMAC-SHA256(secret, "nexus-pair|v1|{counter}"), first 4 bytes BE mod 10^digits.
    static func derive(secret: Data, counter: UInt64, digits: Int = 6) -> String {
        var message = Data("nexus-pair|v1|".utf8)
        message.append(contentsOf: withUnsafeBytes(of: counter.bigEndian) { Array($0) })
        let mac = HMAC<SHA256>.authenticationCode(for: message, using: SymmetricKey(data: secret))
        let prefix = Array(mac.prefix(4))
        let value = prefix.reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
        let modulus = UInt32(pow(10.0, Double(digits)))
        return String(format: "%0\(digits)d", value % modulus)
    }
}
