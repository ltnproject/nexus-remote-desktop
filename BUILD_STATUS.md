# Build status

Last updated: 2026-12-17 (Asia/Bangkok)

## Environment used

| Tool | Result |
| --- | --- |
| Node.js | 20.20.2 |
| npm | 10.8.2 |
| TypeScript | 5.6.3 |
| Rust / cargo | not installed |
| Xcode / xcodebuild | not installed |
| Android SDK / Gradle | not installed |
| Headless Chromium | Playwright Chromium 131 (downloaded for visual QA) |

## Verified in this environment

| Area | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | clean |
| Unit / integration tests | `npx vitest run` | 8 files, 61 tests passed |
| Production web build | `npm run build` | success, 215.71 kB JS / 28.01 kB CSS |
| Visual QA | `npm run qa:shots` | 8 screens rendered, no console or page errors |

Visual QA covered home and viewer at 1080×780 and 390×844, plus devices,
history, settings, pairing, and phone viewer. Two layout defects were found and
fixed: the toast stack covered the viewer Disconnect action on desktop and the
action tiles on mobile, and the bottom navigation was too translucent over
scrolling content.

## Not verified

| Area | Reason | Notes |
| --- | --- | --- |
| Rust crates and Tauri desktop | no Rust toolchain | `nexus-protocol`, `nexus-core`, `src-tauri` are written but never compiled |
| Rust unit tests | no Rust toolchain | tests exist in `capture`, `encode`, `input`, `session`, `transfer`, `wol` modules |
| iOS / iPadOS app | no macOS, Xcode, XcodeGen or CocoaPods | SwiftUI sources and project.yml written; WebRTC pod not resolved |
| Android app | no Android SDK or Gradle | Kotlin sources, Gradle config and JVM unit test written |
| Signaling relay | dependencies not installed | `signaling/server.mjs` has not been started |
| Live WebRTC session | no NEXUS host running | web client uses a simulated host session |
| Session recording | no muxer wired | lifecycle and path policy only; no ffmpeg/GStreamer muxing |
| Tauri icons | not generated | source is `assets/icon.svg`; build scripts run `tauri icon` |

No native build is claimed to pass. Compilation errors are likely in the Rust,
Swift and Kotlin targets because none of them has been type-checked by a
compiler.

## Platform requirements for a real build

- Windows desktop: Windows 10/11 x64, Visual Studio 2022 C++ build tools, WebView2,
  Rust `x86_64-pc-windows-msvc`, Node 20+.
- macOS desktop: macOS 12+, Xcode 15 command line tools, Rust with
  `aarch64-apple-darwin` and `x86_64-apple-darwin`, Node 20+. ScreenCaptureKit
  system audio requires the bundled entitlements and user screen-recording
  permission.
- iOS/iPadOS: macOS 14+, Xcode 15+, XcodeGen, CocoaPods, Apple developer team for
  device builds; `NSLocalNetworkUsageDescription` and `_nexus._tcp` are declared.
- Android: JDK 17, Android SDK 35, build tools 35.x, `ANDROID_HOME`.
- Signaling: Node 20+; terminate TLS 1.3 in front of the relay outside localhost.

## Next verification steps

1. Install Rust and run `cargo test --manifest-path src-tauri/Cargo.toml` and
   `cargo check` for the Tauri app, fixing compiler errors.
2. Generate icons with `npx @tauri-apps/cli@^2 icon assets/icon.svg`.
3. Run `xcodegen generate && pod install` on macOS and build the iOS scheme.
4. Run `gradle wrapper --gradle-version 8.7` then
   `./gradlew :app:testDebugUnitTest :app:assembleDebug`.
5. Implement native capture/encode/input adapters, then test a live session
   between two desktops before claiming end-to-end functionality.
