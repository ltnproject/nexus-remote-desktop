#!/usr/bin/env bash
set -euo pipefail

# Builds the NEXUS iOS / iPadOS client (ARM64).
# Requirements: macOS 14+, Xcode 15+, XcodeGen, CocoaPods, an Apple developer
# team for device builds, and a paid account for TestFlight distribution.

cd "$(dirname "$0")/../mobile-ios"

command -v xcodegen >/dev/null || { echo "xcodegen not found: brew install xcodegen"; exit 1; }
command -v pod >/dev/null || { echo "cocoapods not found: brew install cocoapods"; exit 1; }

xcodegen generate
pod install --repo-update

xcodebuild \
  -workspace NEXUS.xcworkspace \
  -scheme NEXUS \
  -configuration Release \
  -sdk iphoneos \
  -destination "generic/platform=iOS" \
  -archivePath build/NEXUS.xcarchive \
  archive \
  CODE_SIGNING_ALLOWED="${CODE_SIGNING_ALLOWED:-NO}"

echo "Archive: mobile-ios/build/NEXUS.xcarchive"
echo "Set CODE_SIGNING_ALLOWED=YES with a configured team to produce a signed .ipa."
