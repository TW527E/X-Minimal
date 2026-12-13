#!/usr/bin/env node
// Inlines the unminified IIFE build of @tw527e/liquid-glass into x-minimal.user.js.
//
//   node scripts/vendor-liquid-glass.mjs v0.2.0             # download the tag's release asset
//   node scripts/vendor-liquid-glass.mjs v0.2.0 --file dist/liquid-glass.iife.js
//
// The build replaces everything between the two marker lines below, so run it again to move to another tag.
// Greasy Fork does not accept minified code: the release asset is unminified and carries its MIT license header.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BEGIN = "// ==LiquidGlass==";
const END = "// ==/LiquidGlass==";
const script = fileURLToPath(new URL("../x-minimal.user.js", import.meta.url));

const [tag, flag, path] = process.argv.slice(2);
if (!/^v\d+\.\d+\.\d+$/.test(tag ?? "") || (flag && flag !== "--file") || (flag && !path)) {
  console.error("usage: node scripts/vendor-liquid-glass.mjs <vX.Y.Z> [--file <liquid-glass.iife.js>]");
  process.exit(2);
}

let build;
if (path) build = readFileSync(path, "utf8");
else {
  const url = `https://github.com/TW527E/liquid-glass/releases/download/${tag}/liquid-glass.iife.js`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  build = await response.text();
}

const version = tag.slice(1);
if (!build.startsWith(`/*!\n * @tw527e/liquid-glass v${version}\n`)) throw new Error(`the build is not @tw527e/liquid-glass v${version}`);
if (!/^var LiquidGlass = \(function\(exports\) \{$/m.test(build)) throw new Error("the build does not define the LiquidGlass global");

const source = readFileSync(script, "utf8");
const begin = source.indexOf(BEGIN), end = source.indexOf(END);
if (begin < 0 || end < begin) throw new Error(`markers ${BEGIN} / ${END} not found in x-minimal.user.js`);
// The source map is not shipped: on x.com its relative URL would only make DevTools request a missing file.
const code = build.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, "").trimEnd();
const block = `${BEGIN} @tw527e/liquid-glass v${version}, inlined by scripts/vendor-liquid-glass.mjs: do not edit by hand.\n${code}\n`;
writeFileSync(script, source.slice(0, begin) + block + source.slice(end));
console.log(`x-minimal.user.js: inlined @tw527e/liquid-glass v${version} (${build.split("\n").length} lines)`);
