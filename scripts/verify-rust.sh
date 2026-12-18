#!/usr/bin/env bash
set -euo pipefail

# Verifies the platform-neutral Rust crates. This does NOT build the Tauri shell:
# that needs GTK/WebKit development libraries (Linux) or the native platform
# toolchains, which are not part of this check.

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

cargo test --manifest-path src-tauri/Cargo.toml -p nexus-protocol -p nexus-core
echo "nexus-protocol and nexus-core verified. Tauri shell is not covered by this script."
