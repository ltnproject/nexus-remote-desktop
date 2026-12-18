# Releasing NEXUS

`.github/workflows/release.yml` builds all four clients and publishes one GitHub
release per platform. Each platform runs in its own job, so a failure on one
target does not block the others.

## Tags produced

| Platform | Release tag | Runner |
| --- | --- | --- |
| Windows desktop | `WindowsOS-v<version>` | `windows-latest` |
| macOS desktop | `macOS-v<version>` | `macos-latest` |
| iOS and iPadOS | `iOS-iPadOS-v<version>` | `macos-latest` |
| Android | `AndoidOS-v<version>` | `ubuntu-latest` |

The Android tag is spelled `AndoidOS` to match the agreed tag list. Change it in
the `Publish Android release` step if you want `AndroidOS`, before the first run:
renaming a published tag means deleting and recreating the release.

## How a run works

1. `prepare` resolves the version from the `version` input (default `1.0.0`) or
   from a pushed `v*` tag.
2. Each platform job checks out the repo, runs `scripts/stamp-version.mjs` to
   write that version into `package.json`, `package-lock.json`,
   `src-tauri/tauri.conf.json`, `mobile-ios/project.yml` and the Android
   `versionName`, then builds with the same scripts the other workflows use.
3. If a release and tag already exist for that platform and version,
   `scripts/reset-release.sh` deletes them so the publish step recreates both
   against the commit that just built. This runs after the build succeeds, so a
   failed build leaves the previous release untouched.
4. The publish step creates the release with its assets attached.

Trigger it from **Actions → Build and release apps → Run workflow**, or push a
tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Artifacts

| Platform | Assets |
| --- | --- |
| Windows | `NEXUS_<version>_x64_en-US.msi`, `NEXUS_<version>_x64-setup.exe` |
| macOS | `NEXUS_<version>_universal.dmg`, `NEXUS_<version>.app.zip` |
| iOS/iPadOS | `NEXUS_<version>_unsigned.ipa` |
| Android | release APK (signed or unsigned), `NEXUS_<version>_debug.apk`, `NEXUS_<version>.aab` |

## Signing

Windows and macOS artifacts install without extra setup. The mobile builds need
signing identities to install on real devices.

**iOS/iPadOS.** Hosted runners have no Apple identity, so the app is archived
with `CODE_SIGNING_ALLOWED=NO` and shipped as an unsigned IPA that you re-sign
with your team. To build signed in CI, add a distribution certificate (`.p12`),
its password and a provisioning profile as secrets, import them into a temporary
keychain, and switch the archive step to `CODE_SIGNING_ALLOWED=YES` plus
`-exportArchive` with an `exportOptions.plist`.

**Android.** Signing is optional and driven by four repository secrets:

| Secret | Contents |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | base64 of your `.jks` keystore |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |

When `ANDROID_KEYSTORE_BASE64` is set, the job decodes it and exports
`NEXUS_ANDROID_KEYSTORE*` variables that `mobile-android/app/build.gradle.kts`
picks up, producing a signed release APK. Without it the release APK stays
unsigned and the debug APK is the installable one.

## Caveats

- The workflow requests `contents: write` so `GITHUB_TOKEN` can create releases.
  If your organization restricts workflow permissions, allow write access under
  **Settings → Actions → General → Workflow permissions**.
- Releases are created with `make_latest: false`, because four releases share a
  version and none is the single latest build for the project.
- Tags are created against the commit that triggered the run, not the repository
  default branch.
- The macOS app is not notarized and the iOS IPA is not signed, so both need an
  extra step from the user before they run on a device.
- Recreating a release discards the previous one, so download counts and manual
  asset additions do not survive a re-run.
