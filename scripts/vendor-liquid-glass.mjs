#!/usr/bin/env node
// Pins @tw527e/liquid-glass: stores the unminified IIFE build of a release in vendor/ and rebuilds x-minimal.user.js.
//
//   node scripts/vendor-liquid-glass.mjs v0.3.0             # download the tag's release asset
//   node scripts/vendor-liquid-glass.mjs v0.3.0 --file dist/liquid-glass.iife.js
//
// Greasy Fork does not accept minified code: the release asset is unminified and carries its MIT license header.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "./build.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const [tag, flag, path] = process.argv.slice(2);
if (!/^v\d+\.\d+\.\d+$/.test(tag ?? "") || (flag && flag !== "--file") || (flag && !path)) {
  console.error("usage: node scripts/vendor-liquid-glass.mjs <vX.Y.Z> [--file <liquid-glass.iife.js>]");
  process.exit(2);
}

let library;
if (path) library = readFileSync(path, "utf8");
else {
  const url = `https://github.com/TW527E/liquid-glass/releases/download/${tag}/liquid-glass.iife.js`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  library = await response.text();
}

const version = tag.slice(1);
if (!library.startsWith(`/*!\n * @tw527e/liquid-glass v${version}\n`)) throw new Error(`the build is not @tw527e/liquid-glass v${version}`);
if (!/^var LiquidGlass = \(function\(exports\) \{$/m.test(library)) throw new Error("the build does not define the LiquidGlass global");

writeFileSync(root + "vendor/liquid-glass.iife.js", library);
const output = build();
writeFileSync(root + "x-minimal.user.js", output);
console.log(`vendor/liquid-glass.iife.js: @tw527e/liquid-glass v${version}; x-minimal.user.js rebuilt`);
