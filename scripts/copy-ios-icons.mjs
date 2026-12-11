#!/usr/bin/env node
/**
 * Cross-platform replacement for the previous `mkdir -p ... && cp ...` shell
 * one-liner. Copies the prepared iOS app icons and splash screen into the
 * Xcode asset catalog. No-op when the ios/ project has not been created yet.
 * Works in Windows PowerShell, macOS and Linux.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";

const ASSETS_ROOT = "ios/App/App/Assets.xcassets";
const SETS = [
  { src: "resources/AppIcon.appiconset", dest: `${ASSETS_ROOT}/AppIcon.appiconset`, label: "App icons" },
  { src: "resources/Splash.imageset", dest: `${ASSETS_ROOT}/Splash.imageset`, label: "Splash screen" },
];

if (!existsSync(ASSETS_ROOT)) {
  console.log(`[ios] ${ASSETS_ROOT} not found — run "npx cap add ios" first. Skipping.`);
  process.exit(0);
}

for (const { src, dest, label } of SETS) {
  if (!existsSync(src)) {
    console.error(`[ios] ${src} not found.`);
    process.exit(1);
  }
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log(`[ios] ${label} copied to ${dest}.`);
}
