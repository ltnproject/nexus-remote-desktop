# NEXUS mobile (Android)

Kotlin + Jetpack Compose client following the desktop NEXUS dark theme.

## Layout

```
app/src/main/java/dev/nexus/mobile/
  MainActivity.kt          Compose entry + demo device state
  ui/HomeScreen.kt         header, greeting, Quick Connect, device cards
  ui/ViewerScreen.kt       stage, telemetry, action tiles, disconnect
  ui/theme/Theme.kt        NEXUS colour tokens
  net/NexusProtocol.kt     frame header, pairing PIN, Wake-on-LAN
  net/NexusSession.kt      org.webrtc peer + DataChannels
app/src/test/.../NexusProtocolTest.kt
```

## Build

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
gradle wrapper --gradle-version 8.7   # once, if ./gradlew is absent
./gradlew :app:testDebugUnitTest :app:assembleDebug
```

or run `scripts/build-android.sh` from the repository root.

`NexusProtocolTest` is a JVM unit test (no emulator needed) covering the frame
header layout, magic packet size and PIN stability. It has not been executed in
the current environment because the Android SDK and Gradle are not installed;
see `BUILD_STATUS.md`.

`NexusSession` creates the peer connection and ordered/unordered data channels
but does not yet run a signaling client, so live media negotiation is not
implemented on Android yet.
