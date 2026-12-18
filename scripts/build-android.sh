#!/usr/bin/env bash
set -euo pipefail

# Builds the NEXUS Android client.
# Requirements: JDK 17, Android SDK 35, Android Build Tools 35.x, and
# ANDROID_HOME (or ANDROID_SDK_ROOT) exported. Gradle wrapper is generated on
# first run if it is missing.

cd "$(dirname "$0")/../mobile-android"

if [ -z "${ANDROID_HOME:-}" ] && [ -z "${ANDROID_SDK_ROOT:-}" ]; then
  echo "ANDROID_HOME or ANDROID_SDK_ROOT must point at an Android SDK with platform 35."
  exit 1
fi

if [ ! -x ./gradlew ]; then
  if command -v gradle >/dev/null; then
    gradle wrapper --gradle-version 8.7
  else
    echo "gradle not found: install Gradle 8.7 once to generate the wrapper, or open the project in Android Studio."
    exit 1
  fi
fi

./gradlew :app:testDebugUnitTest :app:assembleDebug

echo "APK: mobile-android/app/build/outputs/apk/debug/app-debug.apk"
