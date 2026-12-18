# NEXUS

Cross-platform, low-latency remote desktop with end-to-end encrypted WebRTC
transport. Monorepo containing the Tauri 2 desktop app, the shared wire
protocol, a React web client, and native iOS/iPadOS and Android clients.

![NEXUS home screen](docs/screenshots/home.png)

## Status at a glance

This repository is a working scaffold, not a finished product. The shared
protocol, web client and test suite are implemented and verified. Native capture,
encoding and input adapters are interface-level only, and the Rust, iOS and
Android targets have not been compiled in the build environment used so far.

- Verified: TypeScript typecheck, 67 web tests, 26 Rust tests for the protocol and
  core crates, production web build, and rendered visual QA of 8 screens.
- Not verified: Tauri bundle/runtime, iOS build, Android build, signaling server
  runtime, live peer-to-peer media against a real host.

Details and exact commands are in [BUILD_STATUS.md](BUILD_STATUS.md). The
remaining work is tracked in [PROGRESS.md](PROGRESS.md).

## Screens

| Home | Remote viewer |
| --- | --- |
| ![Home](docs/screenshots/home.png) | ![Viewer](docs/screenshots/viewer.png) |

Phone layouts: [home](docs/screenshots/home-phone.png),
[viewer](docs/screenshots/viewer-phone.png).

## Repository layout

```
src/                  React + TypeScript UI (web client and Tauri frontend)
shared-protocol/      Platform-neutral wire format, framing, pairing, WoL, discovery
src-tauri/            Tauri 2 shell, Rust commands
  crates/nexus-protocol/  Rust mirror of the shared protocol
  crates/nexus-core/      Capture / encode / input traits, session, transfer, recording
mobile-ios/           SwiftUI client (XcodeGen + CocoaPods)
mobile-android/       Kotlin + Jetpack Compose client
signaling/            Development WebSocket relay (offer/answer/ICE)
tests/                Vitest suites for the shared protocol and telemetry
scripts/              Reproducible build and verification scripts
docs/screenshots/     Rendered UI captures
```

## Quickstart (web client)

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # typecheck + production bundle
npm test             # 67 tests
```

The web client renders the full NEXUS UX with a simulated host session: pairing
approval, live telemetry, target switching, clipboard, terminal, file hashing,
recording timer, and disconnect summaries. `src/lib/webrtc.ts` contains the real
`RTCPeerConnection` client using the shared framing, but it needs a running host
to negotiate media.

Demo devices include `nxs-7F3A-21C9` / `192.168.1.42` (Gaming PC) and
`nxs-2B8D-55E1` / `100.84.12.7` (MacBook Neo).

## Desktop app

Prerequisites: Rust 1.77+, Node 20+, Tauri CLI v2, plus platform toolchains
(Visual Studio C++ build tools on Windows, Xcode command line tools on macOS).

```bash
bash scripts/build-desktop-macos.sh        # universal macOS bundle
powershell -File scripts/build-desktop-windows.ps1
```

The Rust workspace currently defines the protocol crate, the core session and
transfer logic, and Tauri commands. Native capture, hardware encoding and input
injection are trait definitions plus deterministic mocks; the platform adapters
(`windows-capture`, `ScreenCaptureKit`, Media Foundation/NVENC/VideoToolbox,
`SendInput`, `CGEvent`) are not implemented yet.

## Mobile clients

```bash
bash scripts/build-ios.sh      # xcodegen + pod install + xcodebuild archive
bash scripts/build-android.sh  # gradle unit test + debug APK
```

Both clients reproduce the NEXUS theme and share the frame header, channel names,
pairing PIN derivation and Wake-on-LAN packet format. WebRTC negotiation is a
placeholder in both. See the README in each mobile directory.

## Protocol

All channels share a 16-byte big-endian frame header:

| Field | Size | Notes |
| --- | --- | --- |
| magic | 2 | `0x4E58` (`NX`) |
| version | 1 | currently `1` |
| channel | 1 | video 0, audio 1, input 2, file 3, clipboard 4, terminal 5, control 6 |
| flags | 1 | last `1`, keyframe `2`, reset `4` |
| opcode | 1 | channel-specific message id |
| reserved | 2 | zero |
| seq | 4 | fragment sequence |
| payloadLen | 4 | max 1 MiB |

Reassembly waits for a contiguous run ending in a `LAST` frame, ignores
duplicates, and rejects overflow. Default data-channel MTU is 16 KiB.

DataChannels: `nexus-input` (ordered), `nexus-file` (unordered), plus clipboard,
terminal and control. Media uses DTLS-SRTP.

Pairing PIN: HMAC-SHA256(secret, `nexus-pair|v1|{counter}`), first four bytes
big-endian modulo 10^digits (default 6). Attempts lock after 5 failures with a
30 s cooldown and escalating delay.

Wake-on-LAN: 6 × `0xFF` followed by 16 × MAC, optional 4- or 6-byte SecureOn
password. Tailscale peers are detected in `100.64.0.0/10`.

## Security model

- TLS 1.3 for signaling; DTLS-SRTP for media and data channels.
- QR / 6-digit PIN pairing with explicit approval on the host.
- Persistent device certificate fingerprint pinning after first approval.
- Host-only approval gates SDP relay; the relay never sees media, files,
  clipboard content or terminal data.
- Recordings and transferred files stay local to the receiving device.

## Tests

`tests/` covers framing and reassembly, input mapping, pairing policy, transfer
chunk planning and file receiving, Wake-on-LAN packets, discovery/routing, the
signaling room state machine, telemetry smoothing, and byte-for-byte parity
between the TypeScript and Rust encoders. Run `npm test` for 67 web tests and
`bash scripts/verify-rust.sh` for 26 Rust tests across the two crates, and
`bash scripts/verify-tauri.sh` to type-check the desktop shell. Android
unit tests exist but have not been executed in this environment.

## License

No license has been chosen yet. Treat the repository as private until one is
added.
