#!/usr/bin/env bash
set -euo pipefail

# Type-checks the Tauri desktop shell. Requires GTK/WebKit development packages
# on Linux (libgtk-3-dev, libwebkit2gtk-4.1-dev, libglib2.0-dev, pkg-config).
# This does not bundle the app or run a window.

cd "$(dirname "$0")/.."

if ! command -v cargo >/dev/null; then
  if [ -f "$HOME/.cargo/env" ]; then
    # shellcheck disable=SC1091
    . "$HOME/.cargo/env"
  else
    echo "cargo not found: install Rust from https://rustup.rs"
    exit 1
  fi
fi

if ! pkg-config --exists webkit2gtk-4.1; then
  echo "webkit2gtk-4.1 not found. On Debian/Ubuntu:"
  echo "  sudo apt-get install libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf"
  exit 1
fi

if [ ! -f src-tauri/icons/icon.png ]; then
  echo "Generating app icons from assets/icon.svg"
  npx --yes @tauri-apps/cli@^2 icon assets/icon.svg
fi

cargo check --manifest-path src-tauri/Cargo.toml -p nexus-desktop
echo "Tauri shell type-checked. Bundling and runtime are not covered."
