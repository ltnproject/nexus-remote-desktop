import Foundation
import Network

/// Wake-on-LAN over UDP broadcast. Mirrors `shared-protocol/wol.ts`.
enum WakeOnLan {
    enum WakeError: Error { case invalidMac, sendFailed }

    static func magicPacket(mac: String, secureOn: String? = nil) throws -> Data {
        let cleaned = mac.replacingOccurrences(of: "-", with: ":").split(separator: ":")
        guard cleaned.count == 6 else { throw WakeError.invalidMac }
        var bytes: [UInt8] = []
        for part in cleaned {
            guard let value = UInt8(part, radix: 16) else { throw WakeError.invalidMac }
            bytes.append(value)
        }
        var packet = Data(repeating: 0xFF, count: 6)
        for _ in 0..<16 { packet.append(contentsOf: bytes) }
        if let secureOn {
            let secure = secureOn.replacingOccurrences(of: "-", with: ":").split(separator: ":")
            guard secure.count == 4 || secure.count == 6 else { throw WakeError.invalidMac }
            for part in secure {
                guard let value = UInt8(part, radix: 16) else { throw WakeError.invalidMac }
                packet.append(value)
            }
        }
        return packet
    }

    static func send(mac: String, broadcast: String, ports: [UInt16] = [9, 7]) async throws {
        let packet = try magicPacket(mac: mac)
        let connection = NWConnection(host: NWEndpoint.Host(broadcast), port: .any, using: .udp)
        connection.start(queue: .global(qos: .utility))
        defer { connection.cancel() }
        for port in ports {
            let target = NWConnection(host: NWEndpoint.Host(broadcast), port: NWEndpoint.Port(rawValue: port)!, using: .udp)
            target.start(queue: .global(qos: .utility))
            target.send(content: packet, completion: .contentProcessed { _ in target.cancel() })
        }
    }
}
