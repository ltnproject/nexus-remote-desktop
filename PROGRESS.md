# Progress

Snapshot updated 2026-12-25. This file is the handoff note: what exists, what is
stubbed, and what to do next.

## Done and verified

### Shared protocol (`shared-protocol/`)

- 16-byte frame header, channel/flag/opcode constants, encoder and parser.
- Fragment reassembler that waits for a contiguous run ending in `LAST`, ignores
  duplicates and rejects overflow.
- Input event mapping (scan codes, modifiers, pointer, wheel, hover/pressure).
- Pairing PIN derivation (HMAC-SHA256, 6 digits default).
- Pairing attempt policy: lock at 5 attempts, 30 s cooldown, 0/0/0/2/4 s delays.
- Transfer plan and chunk sizing, SHA-256 verification helpers.
- Wake-on-LAN packet builder, Tailscale CGNAT detection, LAN address checks.
- mDNS discovery record parsing and route selection.
- Signaling room state machine: join, host-only approval, relay gating,
  message-id dedupe, TTL garbage collection.
- Telemetry smoothing and quality classification.
- Cross-language fixtures (`tests/fixtures/frames.json`) generated from the
  TypeScript encoder and asserted by both TS and Rust tests.

### Live Host & Signaling (`signaling/`, `host/`)

- `signaling/server.mjs`: WebSocket relay + HTTP `/health` and `/rooms`
  discovery endpoints, `room.list`, `pair.request` / `pair.approve` /
  `pair.reject`, and host metadata advertising. `ws` dependency installed.
- `host/agent.mjs`: Real local NEXUS Host Agent speaking `@nexus/protocol`
  16-byte binary frames over `ws://127.0.0.1:8788` and registering on
  `ws://127.0.0.1:8787`:
  - Live 6-digit PIN derivation (`derivePairingPin`) + `PairingPolicy` lockout.
  - Real shell execution (`CHANNEL.TERMINAL`) with persistent `cwd`.
  - Chunked file upload (`CHANNEL.FILE`) written to `.nexus-received/` with
    real SHA-256 verification.
  - Bidirectional clipboard (`CHANNEL.CLIPBOARD`), pointer/key input tracking
    (`CHANNEL.INPUT`), and live CPU/memory/uptime telemetry (`CHANNEL.CONTROL`).
- `scripts/dev-live.mjs` (`npm run dev:live`): bundles `shared-protocol` for Node
  and launches the signaling relay, local host agent, and Vite dev server.

### Web client (`src/`)

- NEXUS dark theme tokens matching the reference screens.
- Home: top bar with Online pill, greeting by hour, Quick Connect, live host
  discovery polling, **"Share this screen"** Host Mode button, device list,
  bottom navigation.
- `src/components/HostModeModal.tsx`: Browser-to-browser WebRTC P2P host mode
  with live 6-digit PIN, Virtual Desktop canvas (`captureStream(30)`), or
  `getDisplayMedia` screen sharing via `NexusWebRtcClient`.
- `src/components/PairingModal.tsx`: Live 6-digit PIN entry (with local dev host
  PIN helper) for discovered hosts, plus preview mode for offline/demo devices.
- `src/lib/liveSession.ts`: Unified `LiveHostTransport` supporting direct live
  host WebSocket binary framing and WebRTC P2P DataChannels + `MediaStream`.
- `src/lib/webrtc.ts`: `NexusWebRtcClient` supporting both offerer and answerer
  roles (`acceptOffer`, `ondatachannel`, `sendFrame`, `FrameDecoder`).
- `src/lib/tauri.ts`: Capability-checked IPC bridge to `src-tauri/src/commands.rs`
  (`start_session`, `stop_session`, `send_input`, `wake_on_lan`, `pairing_code`).
- Viewer: live WebRTC `<video>` / live host telemetry `<canvas>`, real RTT ping,
  real terminal, chunked SHA-256 file transfers, clipboard sync, pointer/key
  input forwarding, `MediaRecorder` `.webm` recording, and simulated fallback.
- Devices, History and Settings screens.

### Tests and QA

- 67 Vitest tests across 9 files, all passing.
- TypeScript clean, production build succeeds.
- 26 Rust tests across `nexus-protocol` and `nexus-core`, all passing.
- Tauri shell type-checks (`cargo check -p nexus-desktop`) with GTK/WebKit
  development libraries installed; commands compile.
- 8 screens rendered in headless Chromium with no console or page errors.

### Rust (`src-tauri/`)

- `nexus-protocol`: messages, framing, pairing, WoL, verified by tests.
- `nexus-core`: capture/encoder/input traits and mocks, session manager, transfer
  planning, recording lifecycle, WoL send, and a `FileReceiver` that writes
  out-of-order chunks to disk and verifies SHA-256, all covered by tests.
- `FLAG_RESET` added to match the TypeScript flag set.
- Tauri commands, config, capabilities and entitlements compile via
  `cargo check`; bundling and runtime are untested.
- Icons generated into `src-tauri/icons/` from `assets/icon.svg`.

### Mobile scaffolds

- iOS SwiftUI app: theme, home, viewer, pairing, device store, PIN derivation,
  WoL, WebRTC wrapper and channel names. XcodeGen project and Podfile.
- Android Compose app: theme, home, viewer, protocol utilities, WebRTC wrapper,
  JVM unit test. Gradle Kotlin DSL config.

## Partial or stubbed

- Tauri shell: IPC bridge wired in `src/lib/tauri.ts`; shell itself is
  type-checked only (no native bundle/window tested yet).
- Native capture / hardware encoding / input injection / audio: Rust traits and
  mocks only (`DXGI`/`ScreenCaptureKit`, `NVENC`/`VideoToolbox`, `SendInput`/
  `CGEvent` not implemented yet).
- Native muxed recording: browser uses `MediaRecorder` `.webm`; Rust muxer not
  wired yet.
- Mobile WebRTC negotiation: iOS and Android signaling/WebRTC remain
  placeholders.
- Signaling TLS: `signaling/server.mjs` is plain WS for local dev; terminate
  TLS 1.3 in front of it for production.

## Next steps, in order

1. Run `npm run dev:live` and smoke-test both Local Host Agent and two-tab
   Browser WebRTC Host Mode end-to-end.
2. Run `cargo tauri build` on Windows and macOS, then smoke-test the desktop
   shell with a real window.
3. Implement Windows (`windows-capture`, Media Foundation/NVENC, `SendInput`) and
   macOS (`ScreenCaptureKit`, VideoToolbox, `CGEvent`) native adapters.
4. Wire `nexus-core::FileReceiver` to a native WebRTC DataChannel on desktop.
5. Complete WebRTC signaling on iOS and Android and verify two-device sessions.
6. Add integration tests exercising two peers over a loopback signaling relay.
