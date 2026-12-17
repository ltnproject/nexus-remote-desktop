# NEXUS mobile (iOS / iPadOS)

SwiftUI client for iPhone and iPad (ARM64). Mirrors the desktop NEXUS theme and
uses the shared DataChannel names and 16-byte frame header.

## Layout

```
NEXUS/
  NEXUSApp.swift       app entry, theme tokens, root routing
  DeviceStore.swift    paired devices, pairing PIN (CryptoKit HMAC-SHA256)
  HomeScreen.swift     header, greeting, Quick Connect, device cards
  ViewerScreen.swift   remote stage, telemetry, action tiles, disconnect
  PairingScreen.swift  6-digit PIN, route picker, certificate pin
  RemoteSession.swift  WebRTC peer + DataChannel configuration
  WakeOnLan.swift      magic packet over UDP (Network.framework)
```

## Build

```bash
brew install xcodegen cocoapods
cd mobile-ios
xcodegen generate
pod install
open NEXUS.xcworkspace
```

or run `scripts/build-ios.sh` from the repository root.

`GoogleWebRTC` is pulled through CocoaPods (`Podfile`). Until the pod is
installed, `RemoteSession.swift` will not type-check because `import WebRTC`
resolves to the pod.

## Status

The UI, pairing derivation, Wake-on-LAN packet and framing constants are
implemented. Peer negotiation is intentionally a thin placeholder: it wires the
WebRTC objects and channel names but does not yet run a signaling client, so no
live video is negotiated on iOS yet. This target has not been compiled in the
current environment (no Xcode); see `BUILD_STATUS.md`.
