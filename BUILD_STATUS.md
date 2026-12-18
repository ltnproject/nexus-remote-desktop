# Build status

Last updated: 2026-12-18 (Asia/Bangkok)

## Environment used

| Tool | Result |
| --- | --- |
| Node.js | 20.20.2 |
| npm | 10.8.2 |
| TypeScript | 5.6.3 |
| Rust / cargo | 1.100.1 (stable, installed via rustup) |
| Xcode / xcodebuild | not installed |
| Android SDK / Gradle | not installed |
| Linux GTK / WebKit dev libraries | installed for the Tauri type-check |
| Headless Chromium | Playwright Chromium 131 |

## Verified in this environment

| Area | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | clean |
| Web unit / integration tests | `npx vitest run` | 9 files, 67 tests passed |
| Production web build | `npm run build` | success, 215.71 kB JS / 28.01 kB CSS |
| Rust protocol + core | `bash scripts/verify-rust.sh` | 26 tests passed (13 protocol, 13 core) |
| Tauri desktop shell | `bash scripts/verify-tauri.sh` | `cargo check -p nexus-desktop` passed |
| Cross-language framing | `node scripts/gen-parity-fixtures.mjs` + both test suites | TS and Rust encode 5 fixtures byte-identically |
| Visual QA | `npm run qa:shots` | 8 screens rendered, no console or page errors |

Rust coverage now includes frame/decoder behaviour, message camelCase keys,
pairing PIN and lockout policy, Wake-on-LAN packet construction, Tailscale/LAN
classification, capture/encoder/input mocks, session state, transfer planning,
and out-of-order file assembly with SHA-256 verification.

Visual QA covered home and viewer at 1080×780 and 390×844, plus devices,
history, settings, pairing, and phone viewer. Two layout defects were found and
fixed: the toast stack covered the viewer Disconnect action on desktop and the
action tiles on mobile, and the bottom navigation was too translucent over
scrolling content.

## Not verified

| Area | Reason | Notes |
| --- | --- | --- |
| iOS / iPadOS app | no macOS, Xcode, XcodeGen or CocoaPods | SwiftUI sources and project.yml written; WebRTC pod not resolved |
| Android app | no Android SDK or Gradle | Kotlin sources, Gradle config and JVM unit test written |
| Signaling relay | dependencies not installed | `signaling/server.mjs` has not been started |
| Live WebRTC session | no NEXUS host running | web client uses a simulated host session |
| Native screen capture | not implemented | trait and mock only; no DXGI/ScreenCaptureKit adapter |
| Hardware encoding | not implemented | encoder selection only; no Media Foundation/NVENC/VideoToolbox |
| Native input injection | not implemented | trait and mock only; no `SendInput`/`CGEvent` |
| Audio streaming | not implemented | UI and settings only |
| Session recording | no muxer wired | lifecycle and path policy only; no ffmpeg/GStreamer muxing |
| Terminal / clipboard native bridges | not implemented | simulated in the web viewer |

The two platform-neutral Rust crates compile and pass tests, and the Tauri shell
type-checks with its commands. The shell has not been bundled or run, and iOS,
Android and the signaling relay are unbuilt, so no end-to-end native build is
claimed.

## Platform requirements for a real build

- Windows desktop: Windows 10/11 x64, Visual Studio 2022 C++ build tools, WebView2,
  Rust `x86_64-pc-windows-msvc`, Node 20+.
- macOS desktop: macOS 12+, Xcode 15 command line tools, Rust with
  `aarch64-apple-darwin` and `x86_64-apple-darwin`, Node 20+. ScreenCaptureKit
  system audio requires the bundled entitlements and user screen-recording
  permission.
- Linux development of the Tauri shell: `libgtk-3-dev`, `libwebkit2gtk-4.1-dev`,
  `libglib2.0-dev`, plus `pkg-config`.
- iOS/iPadOS: macOS 14+, Xcode 15+, XcodeGen, CocoaPods, Apple developer team for
  device builds; `NSLocalNetworkUsageDescription` and `_nexus._tcp` are declared.
- Android: JDK 17, Android SDK 35, build tools 35.x, `ANDROID_HOME`.
- Signaling: Node 20+; terminate TLS 1.3 in front of the relay outside localhost.

## Next verification steps

1. Run `cargo tauri build` on Windows and macOS to produce real bundles and
   exercise the shell at runtime.
2. Run `xcodegen generate && pod install` on macOS and build the iOS scheme.
3. Run `gradle wrapper --gradle-version 8.7` then
   `./gradlew :app:testDebugUnitTest :app:assembleDebug`.
4. Implement native capture/encode/input adapters, then test a live session
   between two desktops before claiming end-to-end functionality.
