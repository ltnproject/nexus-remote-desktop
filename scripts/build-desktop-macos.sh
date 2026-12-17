#!/usr/bin/env bash
set -euo pipefail

# Builds the NEXUS desktop app for macOS (Apple Silicon + Intel universal).
# Requirements: macOS 12+, Xcode 15+ command line tools, Rust 1.77+,
# Node.js 20+, and the Tauri CLI v2.

cd "$(dirname "$0")/.."

command -v cargo >/dev/null || { echo "cargo not found: install Rust from https://rustup.rs"; exit 1; }
command -v npm >/dev/null || { echo "npm not found: install Node.js 20+"; exit 1; }

rustup target add aarch64-apple-darwin x86_64-apple-darwin

npm ci --no-audit --no-fund
npm run typecheck
npm run test

if [ ! -f src-tauri/icons/icon.icns ]; then
  echo "Generating app icons from assets/icon.svg"
  npx --yes @tauri-apps/cli@^2 icon assets/icon.svg
fi

# ScreenCaptureKit + system audio capture require the entitlements file that is
# already referenced from src-tauri/tauri.conf.json.
npx --yes @tauri-apps/cli@^2 build --target universal-apple-darwin

echo "Artifacts: src-tauri/target/universal-apple-darwin/release/bundle/"
