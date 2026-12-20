#!/usr/bin/env node
// Builds x-minimal.user.js from src/ and the pinned @tw527e/liquid-glass build in vendor/.
//
//   node scripts/build.mjs          # write x-minimal.user.js
//   node scripts/build.mjs --check  # exit 1 if x-minimal.user.js is not what the sources build
//
// The output is one unminified file, as Greasy Fork requires: the userscript header, the library's IIFE with its MIT
// license header, then the script body. The body files in src/ share one function scope, in the order of PARTS.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(root + path, "utf8");

// Order matters: later parts use the bindings earlier ones declare.
export const PARTS = [
  "i18n",         // 5-language localization (en, ja, ko, zh-Hant, zh-Hans) + X language detection
  "core",         // storage keys, defaults, settings normalization, page roots
  "resilience",   // error isolation, anchor fallback chains, fail-open health checks
  "settings-ui",  // docked live-preview settings editor (left/right WordPress Customizer style)
  "video",        // video volume memory
  "background",   // background image picking and import/export
  "styles",       // apply() and the page stylesheet
  "filters",      // timeline filters, link cards and post counts
  "layout",       // marking X's layout, navigation, share menu, reading colours, refresh()
  "observe",      // theme detection, scheduling and observers
  "cursor",       // magnetic cursor
  "glass",        // Liquid Glass adapter over @tw527e/liquid-glass
  "audio",        // audio balance
  "media",        // media resolution for downloads
  "sync",         // cross-device storage sync
  "downloads",    // download history and the download buttons
  "qrcode",       // QR code encoder for screenshot footers
  "shot-tools",   // bitmap annotation tools for Screenshot Studio
  "screenshot",   // one-click post screenshots
  "reading",      // post times, image grid, t.co skip, orig-image save
  "experimental", // opt-in x.com page optimizations (exp* keys, off by default)
  "star",         // one-time GitHub star prompt for new installs
  "startup",      // interface glass, rails and start-up
];

export function build() {
  const header = read("src/header.js").trimEnd();
  const vendor = read("vendor/liquid-glass.iife.js");
  const version = vendor.match(/^\/\*!\n \* @tw527e\/liquid-glass v(\d+\.\d+\.\d+)\n/)?.[1];
  if (!version) throw new Error("vendor/liquid-glass.iife.js is not a @tw527e/liquid-glass build");
  // The source map is not shipped: on x.com its relative URL would only make DevTools request a missing file.
  const library = vendor.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, "").trimEnd();
  const body = PARTS.map((name) => {
    const part = read(`src/${name}.js`);
    if (!part.endsWith("\n")) throw new Error(`src/${name}.js must end with a newline`);
    return part;
  }).join("");
  return `${header}

// ==LiquidGlass== @tw527e/liquid-glass v${version}, inlined by scripts/vendor-liquid-glass.mjs: do not edit by hand.
${library}
// ==/LiquidGlass==

(() => {
  'use strict';
${body}})();
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = build();
  const target = root + "x-minimal.user.js";
  if (process.argv.includes("--check")) {
    if (readFileSync(target, "utf8") !== output) {
      console.error("x-minimal.user.js is out of date: run node scripts/build.mjs");
      process.exit(1);
    }
    console.log("x-minimal.user.js is up to date");
  } else {
    writeFileSync(target, output);
    console.log(`x-minimal.user.js: ${output.split("\n").length - 1} lines`);
  }
}
