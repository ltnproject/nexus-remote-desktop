# Progress

Snapshot saved 2026-12-18. This file is the handoff note: what exists, what is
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

### Web client (`src/`)

- NEXUS dark theme tokens matching the reference screens.
- Home: top bar with Online pill, greeting by hour, Quick Connect, device list,
  bottom navigation.
- Devices, History and Settings screens.
- Pairing modal with PIN, transport route chips, certificate pin.
- Viewer: handshake overlay, live telemetry, display/window switcher, action
  tiles, clipboard, terminal, file drag-and-drop with SHA-256, recording timer,
  secure-session status bar, red Disconnect.
- `src/lib/webrtc.ts` real RTCPeerConnection client using shared framing, next to
  the simulated host used by the preview.

### Tests and QA

- 67 Vitest tests across 9 files, all passing.
- TypeScript clean, production build succeeds.
- 26 Rust tests across `nexus-protocol` and `nexus-core`, all passing.
- Tauri shell type-checks (`cargo check -p nexus-desktop`) with GTK/WebKit
  development libraries installed; commands compile.
- 8 screens rendered in headless Chromium with no console or page errors; toast
  overlap and navigation translucency fixed after inspection.

### Rust (`src-tauri/`)

- `nexus-protocol`: messages, framing, pairing, WoL, verified by tests.
- `nexus-core`: capture/encoder/input traits and mocks, session manager, transfer
  planning, recording lifecycle, WoL send, and a `FileReceiver` that writes
  out-of-order chunks to disk and verifies SHA-256, all covered by tests.
- `FLAG_RESET` added to match the TypeScript flag set.
- Tauri commands, config, capabilities and entitlements compile via
  `cargo check`; bundling and runtime are untested.
- Icons generated into `src-tauri/icons/` from `assets/icon.svg`.

### Mobile and signaling scaffolds

- iOS SwiftUI app: theme, home, viewer, pairing, device store, PIN derivation,
  WoL, WebRTC wrapper and channel names. XcodeGen project and Podfile.
- Android Compose app: theme, home, viewer, protocol utilities, WebRTC wrapper,
  JVM unit test. Gradle Kotlin DSL config.
- Node WebSocket signaling relay with approval gating and room limits.

### Build tooling

- `scripts/verify-web.sh`, `verify-rust.sh`, `gen-parity-fixtures.mjs`,
  `build-desktop-macos.sh`, `build-desktop-windows.ps1`, `build-ios.sh`,
  `build-android.sh`, `qa-shots.mjs`.
- `assets/icon.svg` source for `tauri icon`.
- `README.md`, `BUILD_STATUS.md`, screenshots in `docs/screenshots/`.

## Partial or stubbed

- Tauri shell: type-checked only. No bundle, no window, no live command calls.
- Native capture: only the trait and `MockCapture`. No DXGI/ScreenCaptureKit
  adapter.
- Hardware encoding: only encoder selection logic. No Media Foundation, NVENC,
  VideoToolbox or AV1 encoder binding.
- Input injection: only the trait and `MockInjector`. No `SendInput` or
  `CGEvent` implementation.
- Audio streaming: modeled in the UI and settings, no WASAPI loopback or
  ScreenCaptureKit audio pipeline.
- Recording: path policy and state only, no muxer writing `.mkv`/`.mp4`.
- File transfer: planning and the Rust disk receiver are tested, but nothing is
  wired to a live DataChannel yet and there is no sender-side file reader.
- Terminal: simulated in the web viewer, no PTY/ConPTY backend.
- Clipboard: simulated in the web viewer, no native clipboard bridge.
- WebRTC: signaling/framing tested as pure logic; no end-to-end media session
  against a real host. iOS and Android negotiation are placeholders.
- Signaling relay: never started; no TLS termination included.
- Desktop UI: web client only; not yet wired to Tauri commands through an adapter
  layer.

## Next steps, in order

1. Run `cargo tauri build` on Windows and macOS, then smoke-test the shell with
   a real window.
2. Wire the React client to Tauri commands behind a capability check, keeping the
   preview simulator for browser-only use.
3. Implement Windows capture/encode/input adapters and a single-monitor live
   session; then macOS equivalents.
4. Implement native clipboard, PTY and audio pipelines.
5. Implement the WebRTC signaling client and DataChannel transport on desktop,
   then iOS and Android; connect `FileReceiver` to the file channel and verify a
   real two-device session.
6. Add muxed recording.
7. Run the four build scripts on their native hosts and update
   `BUILD_STATUS.md` with real results.
8. Add integration tests that exercise two peers over a loopback signaling relay.
