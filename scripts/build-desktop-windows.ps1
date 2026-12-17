# Builds the NEXUS desktop app for Windows 10/11 x64.
# Requirements: Windows 10/11, Visual Studio 2022 Build Tools (C++ workload),
# WebView2 runtime, Rust 1.77+ (x86_64-pc-windows-msvc), Node.js 20+.
# Run from the repository root:  powershell -ExecutionPolicy Bypass -File scripts/build-desktop-windows.ps1

$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
  throw "cargo not found. Install Rust from https://rustup.rs and restart the shell."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw "npm not found. Install Node.js 20+."
}

rustup target add x86_64-pc-windows-msvc

npm ci --no-audit --no-fund
npm run typecheck
npm run test

if (-not (Test-Path "src-tauri/icons/icon.ico")) {
  Write-Host "Generating app icons from assets/icon.svg"
  npx --yes "@tauri-apps/cli@^2" icon assets/icon.svg
}

# MSI + NSIS bundles. The WASAPI loopback and DXGI capture paths are compiled
# behind cfg(windows) in the native adapters.
npx --yes "@tauri-apps/cli@^2" build --target x86_64-pc-windows-msvc

Write-Host "Artifacts: src-tauri\target\x86_64-pc-windows-msvc\release\bundle\"
