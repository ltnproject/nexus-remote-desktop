import Foundation
import WebRTC

/// Thin WebRTC wrapper. The signalling transport is intentionally injectable so
/// the app can run against the local WebSocket relay or a Tailscale peer.
final class RemoteSession {
    static let shared = RemoteSession()

    private let factory: RTCPeerConnectionFactory
    private var peer: RTCPeerConnection?
    private var inputChannel: RTCDataChannel?
    private var fileChannel: RTCDataChannel?

    private init() {
        RTCInitializeSSL()
        let encoder = RTCDefaultVideoEncoderFactory()
        let decoder = RTCDefaultVideoDecoderFactory()
        factory = RTCPeerConnectionFactory(encoderFactory: encoder, decoderFactory: decoder)
    }

    func attach(device: PairedDevice, route: TransportRoute) async {
        // Negotiation is driven by the signaling client; this stub documents the
        // channel layout that the shared protocol expects.
    }

    func stop() async {
        peer?.close()
        peer = nil
    }

    func makeConfiguration() -> RTCConfiguration {
        let config = RTCConfiguration()
        config.sdpSemantics = .unifiedPlan
        config.bundlePolicy = .maxBundle
        config.rtcpMuxPolicy = .require
        config.iceTransportPolicy = .all
        config.continualGatheringPolicy = .gatherContinually
        return config
    }
}

/// DataChannel names shared by every platform. Keep in sync with
/// shared-protocol/src/types.ts.
enum ChannelName {
    static let input = "nexus-input"
    static let file = "nexus-file"
    static let clipboard = "nexus-clipboard"
    static let terminal = "nexus-terminal"
    static let control = "nexus-control"
}

enum DataChannel {
    static func configuration(for name: String) -> RTCDataChannelConfiguration {
        let config = RTCDataChannelConfiguration()
        config.isOrdered = name != ChannelName.file
        config.isNegotiated = false
        return config
    }
}
