#!/usr/bin/env node
// Stamps a single release version into every app manifest the release workflow
// builds from: the desktop shell (Tauri), the web package, the iOS/iPadOS
// project (XcodeGen) and the Android module.
//
//   node scripts/stamp-version.mjs 1.0.0
//
// The script is idempotent and only rewrites version fields, so it is safe to
// run on a clean checkout in CI.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(
    `Usage: node scripts/stamp-version.mjs <major.minor.patch>\nReceived: ${version ?? "(nothing)"}`,
  );
  process.exit(1);
}

const read = (path) => readFileSync(resolve(root, path), "utf8");
const write = (path, contents) => writeFileSync(resolve(root, path), contents);

function stampJson(path, mutate) {
  const data = JSON.parse(read(path));
  mutate(data);
  write(path, `${JSON.stringify(data, null, 2)}\n`);
  return data.version;
}

/** Replaces the first match of `pattern`, leaving the surrounding text intact. */
function stampText(path, pattern, label) {
  const source = read(path);
  if (!pattern.test(source)) {
    throw new Error(`${path}: could not find ${label} to update`);
  }
  write(path, source.replace(pattern, (_match, prefix, suffix) => `${prefix}${version}${suffix}`));
}

const applied = [];

stampJson("package.json", (pkg) => {
  pkg.version = version;
});
applied.push("package.json");

// Keep the lockfile's root version in sync so `npm ci` never sees a mismatch.
stampJson("package-lock.json", (lock) => {
  lock.version = version;
  if (lock.packages?.[""]) {
    lock.packages[""].version = version;
  }
});
applied.push("package-lock.json");

stampJson("src-tauri/tauri.conf.json", (conf) => {
  conf.version = version;
});
applied.push("src-tauri/tauri.conf.json");

stampText("mobile-ios/project.yml", /(MARKETING_VERSION:\s*")[^"]*(")/, "MARKETING_VERSION");
applied.push("mobile-ios/project.yml");

stampText(
  "mobile-android/app/build.gradle.kts",
  /(versionName\s*=\s*")[^"]*(")/,
  "versionName",
);
applied.push("mobile-android/app/build.gradle.kts");

console.log(`Stamped version ${version} into:`);
for (const file of applied) {
  console.log(`  - ${file}`);
}
