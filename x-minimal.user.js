// ==UserScript==
// @name         X 極簡｜新舊介面・背景圖片・毛玻璃
// @namespace    local.x-minimal
// @version      1.14.2
// @description  精簡 X 新舊介面，自訂背景與 Liquid Glass，附貼文截圖、媒體下載與紀錄、影片音量記憶與平衡、選用跨裝置同步及繁體中文設定。
// @author       TW527E
// @homepageURL  https://github.com/TW527E/X-Minimal
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://www.x.com/*
// @match        https://www.twitter.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @grant        GM_download
// @grant        GM_xmlhttpRequest
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @connect      cdn.syndication.twimg.com
// @sandbox      DOM
// @run-at       document-start
// @noframes
// @license      MIT
// ==/UserScript==

// ==LiquidGlass== @tw527e/liquid-glass v0.3.0, inlined by scripts/vendor-liquid-glass.mjs: do not edit by hand.
/*!
 * @tw527e/liquid-glass v0.3.0
 *
 * MIT License
 * 
 * Copyright (c) 2026 TW527E
 * 
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * 
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
var LiquidGlass = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// \0rolldown/runtime.js
	var __defProp = Object.defineProperty;
	var __exportAll = (all, flags) => {
		let target = Object.setPrototypeOf({}, null);
		for (var name in all) __defProp(target, name, {
			get: all[name],
			enumerable: true
		});
		if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
		return flags & 2 ? target : Object.preventExtensions(target);
	};
	// src/env.ts
	var root = document.documentElement;
	/** Classes on <html>. */
	var CLS = {
		/** Some refraction path is active. */
		liquid: "lg-liquid",
		composite: "lg-liquid--composite",
		gl: "lg-liquid--gl",
		backdrop: "lg-liquid--backdrop",
		mirror: "lg-liquid--mirror",
		/** Lite mode: frosted glass only, no refraction. */
		lite: "lg-lite",
		/** The WebGL rim fades out while the page scrolls. */
		fadeRim: "lg-fade-rim",
		/** Set while the rim is faded out for a scroll. */
		scrolling: "lg-scrolling",
		/** Set while the iPadOS pointer hides the native OS cursor. */
		cursorHidden: "lg-cursor-hidden"
	};
	/** Events dispatched on document (lite/full/background) or window (shift). */
	var EVT = {
		lite: "lg:lite",
		full: "lg:full",
		background: "lg:background",
		/** The page moved without a scroll (the overscroll bounce): redraw in this frame. */
		shift: "lg:shift"
	};
	function isChromium() {
		return !!(navigator.userAgentData?.brands)?.some((b) => b.brand === "Chromium");
	}
	function isFirefox() {
		return /\bFirefox\//.test(navigator.userAgent);
	}
	var gpu;
	var adapter;
	function checkAdapter() {
		if (gpu !== void 0 || !navigator.gpu) return;
		return adapter ??= navigator.gpu.requestAdapter().then((device) => {
			const software = device?.info?.isFallbackAdapter;
			if (typeof software === "boolean") gpu = !software;
		}).catch(() => {});
	}
	/**
	* Whether the browser draws with a real GPU: false when WebGL only exists in software
	* (SwiftShader, llvmpipe, a blocked driver). null when WebGL is off entirely, so it cannot tell.
	*/
	function hardwareGpu(probe = true) {
		if (gpu !== void 0) return gpu;
		if (!probe) return null;
		try {
			const any = document.createElement("canvas").getContext("webgl");
			if (!any) return gpu = null;
			any.getExtension("WEBGL_lose_context")?.loseContext();
			const gl = document.createElement("canvas").getContext("webgl", { failIfMajorPerformanceCaveat: true });
			if (!gl) return gpu = false;
			const info = gl.getExtension("WEBGL_debug_renderer_info");
			const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
			gl.getExtension("WEBGL_lose_context")?.loseContext();
			return gpu = !/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(renderer);
		} catch {
			return null;
		}
	}
	/** Whether this device can create a WebGL context at all. */
	function glSupported() {
		if (gpu !== void 0) return gpu !== null;
		try {
			const gl = document.createElement("canvas").getContext("webgl");
			gl?.getExtension("WEBGL_lose_context")?.loseContext();
			return !!gl;
		} catch {
			return false;
		}
	}
	/** The CSS animation running on an element (the background drift), if any. */
	function cssAnimation(el) {
		return el?.getAnimations().find((a) => a instanceof CSSAnimation);
	}
	/** Line a copy's drift animation up with the real background's. */
	function syncDrift(source, copy) {
		const a = cssAnimation(source);
		const b = cssAnimation(copy);
		if (!a || !b) return;
		if (a.startTime !== null && a.timeline === b.timeline) b.startTime = a.startTime;
		else b.currentTime = a.currentTime;
	}
	function syncScrollRoots(roots, cards, listen) {
		const needed = /* @__PURE__ */ new Set();
		for (const el of cards) {
			needed.add(window);
			let tree = el.getRootNode();
			while (tree instanceof ShadowRoot) {
				needed.add(tree);
				tree = tree.host.getRootNode();
			}
		}
		for (const root of roots) if (!needed.has(root)) {
			listen(root, false);
			roots.delete(root);
		}
		for (const root of needed) if (!roots.has(root)) {
			listen(root, true);
			roots.add(root);
		}
	}
	// src/optics.ts
	var optics_exports = /* @__PURE__ */ __exportAll({
		BAND: () => 48,
		CHROMA: () => CHROMA,
		CURVATURE: () => 3,
		EDGE: () => EDGE,
		IOR: () => IOR,
		LIGHT_ANGLE: () => LIGHT_ANGLE,
		MAP_RADII: () => MAP_RADII,
		SATURATE: () => SATURATE,
		SPECULAR: () => SPECULAR,
		SPECULAR_WIDTH: () => SPECULAR_WIDTH,
		STRENGTH: () => 64
	});
	/** Dispersion: how much more blue bends than red. */
	var CHROMA = .3;
	/** How clear the edge is: 0 = as frosted as the middle, 1 = the outermost pixel is sharp. */
	var EDGE = .7;
	/** Rim highlight strength (0–1), width of its crisp line (px) and light direction (degrees). */
	var SPECULAR = .7;
	var SPECULAR_WIDTH = 1.5;
	var LIGHT_ANGLE = -120;
	/** Index of refraction (glass ≈ 1.5). */
	var IOR = 1.5;
	/** Matches CSS saturate(180%). */
	var SATURATE = 1.8;
	/** Corner radii the SVG fallback has displacement maps for (see scripts/make-glass-maps.mjs). */
	var MAP_RADII = [28, 32];
	// src/gl.ts
	/** Highest canvas resolution multiplier. */
	var MAX_DPR$1 = 2;
	/** Frames in a row with nothing to draw before the loop goes to sleep. */
	var QUIET_FRAMES = 3;
	/** While asleep, look once in a while anyway, for changes no event announces (ms). */
	var IDLE_POLL = 500;
	/** How far beyond the viewport a card's rim canvas reaches, as a share of the viewport height. */
	var OVERDRAW = .25;
	/** Resource budgets; exceeding them falls back to CSS frosted glass. */
	var MAX_FROST_DIM = 2048;
	var MAX_FROST_PIXELS = 2097152;
	var MAX_SHARP_DIM = 2560;
	var MAX_SHARP_PIXELS = 4194304;
	var MAX_CANVAS_DIM = 4096;
	var MAX_CANVAS_PIXELS = 4194304;
	var MAX_FROST_LAYER_PIXELS = 16e6;
	var MAX_BLUR_PX$2 = 64;
	var MAX_BLUR_VARIANTS$1 = 8;
	var MAX_CARDS$2 = 64;
	var LIGHT_X$1 = Math.cos(LIGHT_ANGLE * Math.PI / 180);
	var LIGHT_Y$1 = Math.sin(LIGHT_ANGLE * Math.PI / 180);
	function fitBudget(w, h, maxDim, maxPixels) {
		let scale = 1;
		if (w > maxDim || h > maxDim) scale = Math.max(scale, w / maxDim, h / maxDim);
		if (w / scale * (h / scale) > maxPixels) scale = Math.max(scale, Math.sqrt(w * h / maxPixels));
		return [
			Math.max(1, Math.round(w / scale)),
			Math.max(1, Math.round(h / scale)),
			scale
		];
	}
	var VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;
	/** The rim. Colours arrive saturated already (baked into the blur, page and scrim done in JS); the middle is transparent. */
	var RIM = `
precision highp float;
uniform sampler2D uSharp;
uniform sampler2D uBlur;
uniform vec2 uCanvas;   // canvas pixels
uniform float uDpr;
uniform vec2 uOffset;   // the canvas's top-left inside the card (canvas pixels)
uniform vec2 uSize;     // card size (CSS px)
uniform float uRadius;
uniform vec2 uOrigin;   // card's top-left on screen
uniform vec3 uU;        // screen → background image coordinates
uniform vec3 uV;
uniform vec3 uPage;     // colour under the image before it loads
uniform vec4 uScrim;    // scrim over the background (a already × opacity)
uniform float uImgAlpha;
uniform float uOpaque;  // 1 = draw the middle too (frost layer not aligned yet)
uniform float uBand;
uniform float uStrength;
uniform float uChroma;
uniform float uEdge;
uniform float uSpec;
uniform vec2 uLight;

const float K = ${3 .toFixed(1)};
const float IOR = ${IOR.toFixed(3)};
const float SAT = ${SATURATE.toFixed(2)};

vec2 toUv(vec2 p) { vec3 h = vec3(p, 1.0); return vec2(dot(uU, h), dot(uV, h)); }

vec3 saturate(vec3 c) {
  float lum = dot(c, vec3(0.213, 0.715, 0.072));
  return lum + (c - lum) * SAT;
}

// How far light bends at t into the band (0 = outermost, 1 = inner side); 1 at the edge
float bend(float t) {
  t = clamp(t, 0.0, 0.9999);
  float a = pow(1.0 - t, K);
  float slope = pow(1.0 - t, K - 1.0) * pow(max(1.0 - a, 1e-6), 1.0 / K - 1.0);
  float theta = atan(slope);
  float b = tan(theta - asin(sin(theta) / IOR));
  float top = tan(1.5707963 - asin(1.0 / IOR));
  return clamp(b / top, 0.0, 1.0);
}

void main() {
  vec2 p = (vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) + uOffset) / uDpr;
  vec2 c = p - uSize * 0.5;
  vec2 q = abs(c) - (uSize * 0.5 - uRadius);
  vec2 o = max(q, 0.0);
  float outside = length(o);
  float depth = -(outside + min(max(q.x, q.y), 0.0) - uRadius);
  // Inside the band the frost layer draws; nothing to do here
  float alpha = max(uOpaque, 1.0 - smoothstep(uBand - 6.0, uBand, depth));
  bool whole = uOpaque > 0.5;
  if (alpha <= 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  vec2 n = outside > 0.0 ? o / outside : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  n *= vec2(c.x < 0.0 ? -1.0 : 1.0, c.y < 0.0 ? -1.0 : 1.0);

  float k = depth < uBand ? bend(depth / uBand) : 0.0;
  vec2 at = uOrigin + p;
  vec2 shift = n * k * uStrength;
  // Clearer towards the edge
  float frost = mix(1.0 - uEdge, 1.0, smoothstep(0.0, uBand, depth));
  vec3 col = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec2 uv = toUv(at - shift * (1.0 + uChroma * float(i) * 0.5));
    vec3 sharp = saturate(texture2D(uSharp, uv).rgb);
    vec3 s = whole ? mix(sharp, texture2D(uBlur, uv).rgb, frost) : sharp;
    if (i == 0) col.r = s.r; else if (i == 1) col.g = s.g; else col.b = s.b;
  }
  col = mix(uPage, col, uImgAlpha);
  col = mix(col, uScrim.rgb, uScrim.a);

  float d = max(depth, 0.0);
  float crisp = max(0.0, 1.0 - d / ${SPECULAR_WIDTH.toFixed(2)});
  float glow = max(0.0, 1.0 - d / ${(SPECULAR_WIDTH * 5).toFixed(2)});
  float rim = uSpec * (crisp * crisp + 0.3 * glow * glow);
  float facing = dot(n, uLight);
  float shade = 0.12 + 0.88 * (facing > 0.0 ? facing : -0.4 * facing);
  float light = min(1.0, rim * shade);

  if (whole) {
    col += light;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0) * alpha, alpha);
    return;
  }
  // Over the frost layer, which supplies the frost share itself (unshifted): the canvas holds the
  // sharp share only, so it fades out to nothing on the inner side. The frost layer stays on the
  // background through the compositor while the canvas waits for a frame; with no frost of its own
  // the canvas cannot leave a seam there. The highlight goes over both, towards white.
  float own = (1.0 - frost) * alpha;
  float a = 1.0 - (1.0 - light) * (1.0 - own);
  gl_FragColor = vec4((1.0 - light) * own * clamp(col, 0.0, 1.0) + light, a);
}
`;
	/** Gaussian blur in two passes (horizontal, vertical); the second also saturates. */
	var GAUSS = `
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uSize;
uniform vec2 uDir;
uniform float uSigma;
uniform float uSat;
uniform float uFlip;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  if (uFlip > 0.5) uv.y = 1.0 - uv.y;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  // uSigma is always <= 3.0 (downscaled so sigmaImg / f <= 3), so 3 * uSigma <= 9.0
  for (int i = -9; i <= 9; i++) {
    float x = float(i);
    if (abs(x) > uSigma * 3.0) continue;
    float w = exp(-x * x / (2.0 * uSigma * uSigma));
    sum += texture2D(uSrc, uv + uDir * x / uSize) * w;
    total += w;
  }
  vec3 c = sum.rgb / total;
  float lum = dot(c, vec3(0.213, 0.715, 0.072));
  gl_FragColor = vec4(lum + (c - lum) * uSat, 1.0);
}
`;
	var probe;
	var colors = /* @__PURE__ */ new Map();
	/** Any CSS colour → RGBA in 0–1. */
	function parseColor(css) {
		let hit = colors.get(css);
		if (hit) return hit;
		probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
		hit = [
			0,
			0,
			0,
			0
		];
		if (probe) {
			probe.clearRect(0, 0, 1, 1);
			probe.fillStyle = css;
			probe.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
			hit = [
				r / 255,
				g / 255,
				b / 255,
				a / 255
			];
		}
		colors.set(css, hit);
		return hit;
	}
	function saturate([r, g, b, a]) {
		const lum = .213 * r + .715 * g + .072 * b;
		const s = (x) => Math.min(1, Math.max(0, lum + (x - lum) * SATURATE));
		return [
			s(r),
			s(g),
			s(b),
			a
		];
	}
	var css$1 = ([r, g, b, a]) => `rgb(${r * 255} ${g * 255} ${b * 255} / ${a})`;
	function compile(gl, frag) {
		const program = gl.createProgram();
		for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
			const shader = gl.createShader(type);
			gl.shaderSource(shader, src);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
			gl.attachShader(program, shader);
			gl.deleteShader(shader);
		}
		gl.bindAttribLocation(program, 0, "aPos");
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
		return program;
	}
	/** One triangle covering the viewport. */
	function fullscreen(gl) {
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
			-1,
			-1,
			3,
			-1,
			-1,
			3
		]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	}
	function texture(gl, src, w = 0, h = 0) {
		const tex = gl.createTexture();
		if (!tex) throw new Error("Texture allocation failed");
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		try {
			if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
			else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			if (gl.getError() !== gl.NO_ERROR) throw new Error("Texture upload failed");
			return tex;
		} catch (error) {
			gl.deleteTexture(tex);
			throw error;
		}
	}
	var baker = null;
	var bakerIdleTimer = 0;
	function releaseBaker() {
		clearTimeout(bakerIdleTimer);
		bakerIdleTimer = 0;
		if (!baker) return;
		if (baker.gl !== shared?.gl) baker.gl.getExtension("WEBGL_lose_context")?.loseContext();
		baker = null;
	}
	function getBaker() {
		clearTimeout(bakerIdleTimer);
		if (!shared) bakerIdleTimer = window.setTimeout(releaseBaker, 2e3);
		if (baker && !baker.gl.isContextLost()) return baker;
		baker = null;
		const canvas = shared?.canvas ?? document.createElement("canvas");
		const gl = shared?.gl ?? canvas.getContext("webgl", {
			alpha: false,
			antialias: false
		});
		if (!gl) return null;
		try {
			const program = compile(gl, GAUSS);
			fullscreen(gl);
			gl.useProgram(program);
			const u = (name) => gl.getUniformLocation(program, name);
			const fbo = gl.createFramebuffer();
			const input = texture(gl, null, 1, 1);
			const tmp = texture(gl, null, 1, 1);
			const uSrc = u("uSrc");
			gl.uniform1i(uSrc, 0);
			baker = {
				canvas,
				gl,
				program,
				fbo,
				input,
				tmp,
				tmpW: 1,
				tmpH: 1,
				uSrc,
				uSize: u("uSize"),
				uDir: u("uDir"),
				uSigma: u("uSigma"),
				uSat: u("uSat"),
				uFlip: u("uFlip")
			};
			return baker;
		} catch {
			if (gl !== shared?.gl) gl.getExtension("WEBGL_lose_context")?.loseContext();
			return null;
		}
	}
	/** Blur and saturate a downscaled background into a 2D canvas, reusing one short-lived WebGL context. */
	function bake(small, sigma) {
		const w = small.width;
		const h = small.height;
		const b = getBaker();
		if (!b) return {
			ok: false,
			reason: "unavailable"
		};
		const { gl } = b;
		try {
			if (b.canvas.width !== w || b.canvas.height !== h) {
				b.canvas.width = w;
				b.canvas.height = h;
			}
			gl.useProgram(b.program);
			gl.uniform2f(b.uSize, w, h);
			gl.uniform1f(b.uSigma, sigma);
			gl.viewport(0, 0, w, h);
			gl.activeTexture(gl.TEXTURE0);
			gl.bindTexture(gl.TEXTURE_2D, b.input);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, small);
			if (b.tmpW !== w || b.tmpH !== h) {
				gl.bindTexture(gl.TEXTURE_2D, b.tmp);
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
				b.tmpW = w;
				b.tmpH = h;
			}
			gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.tmp, 0);
			gl.bindTexture(gl.TEXTURE_2D, b.input);
			gl.uniform2f(b.uDir, 1, 0);
			gl.uniform1f(b.uSat, 1);
			gl.uniform1f(b.uFlip, 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			gl.bindTexture(gl.TEXTURE_2D, b.tmp);
			gl.uniform2f(b.uDir, 0, 1);
			gl.uniform1f(b.uSat, SATURATE);
			gl.uniform1f(b.uFlip, 1);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			const out = document.createElement("canvas");
			out.width = w;
			out.height = h;
			out.getContext("2d").drawImage(b.canvas, 0, 0);
			return {
				ok: true,
				canvas: out
			};
		} catch (e) {
			const isSecurity = e instanceof DOMException && e.name === "SecurityError";
			if (!isSecurity && gl !== shared?.gl) releaseBaker();
			return {
				ok: false,
				reason: isSecurity ? "tainted" : "unavailable"
			};
		}
	}
	/** The host wallpaper is already projected into viewport coordinates. */
	function bakeWallpaper(sharp, blur, width) {
		const sigma = blur * sharp.width / width;
		const factor = Math.max(1, sigma / 3);
		const [w, h, extra] = fitBudget(sharp.width / factor, sharp.height / factor, MAX_FROST_DIM, MAX_FROST_PIXELS);
		const small = document.createElement("canvas");
		small.width = w;
		small.height = h;
		small.getContext("2d").drawImage(sharp, 0, 0, w, h);
		return bake(small, Math.max(.1, sigma / (factor * extra)));
	}
	function compositeFrost(canvas, sigma) {
		const { width: w, height: h } = canvas;
		const ctx = canvas.getContext("2d");
		const pixels = ctx.getImageData(0, 0, w, h);
		let transparent = false;
		const data = pixels.data;
		const tmp = new Uint8ClampedArray(data.length);
		const radius = Math.floor(sigma * 3);
		const weights = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)));
		const total = weights.reduce((sum, weight) => sum + weight, 0);
		for (let i = 0; i < data.length; i += 4) {
			const x = i / 4 % w;
			let r = 0, g = 0, b = 0, a = 0;
			for (let k = -radius; k <= radius; k++) {
				const j = i + 4 * Math.max(-x, Math.min(w - 1 - x, k));
				const weight = weights[k + radius] * (data[j + 3] / 255);
				a += weight;
				r += data[j] * weight;
				g += data[j + 1] * weight;
				b += data[j + 2] * weight;
			}
			tmp[i] = r / total;
			tmp[i + 1] = g / total;
			tmp[i + 2] = b / total;
			tmp[i + 3] = a * 255 / total;
		}
		for (let y = 0; y < h; y++) for (let i = y * w * 4; i < (y + 1) * w * 4; i += 4) {
			let r = 0, g = 0, b = 0, a = 0;
			for (let k = -radius; k <= radius; k++) {
				const j = i + 4 * w * Math.max(-y, Math.min(h - 1 - y, k));
				const weight = weights[k + radius];
				r += tmp[j] * weight;
				g += tmp[j + 1] * weight;
				b += tmp[j + 2] * weight;
				a += tmp[j + 3] * weight;
			}
			const lum = .213 * r + .715 * g + .072 * b;
			const divisor = a / 255 || 1;
			data[i] = (lum + (r - lum) * SATURATE) / divisor;
			data[i + 1] = (lum + (g - lum) * SATURATE) / divisor;
			data[i + 2] = (lum + (b - lum) * SATURATE) / divisor;
			data[i + 3] = a / total;
			if (data[i + 3] !== 255) transparent = true;
		}
		ctx.putImageData(pixels, 0, 0);
		return {
			ok: true,
			canvas,
			transparent
		};
	}
	/** Internal frost baker that distinguishes SecurityError (taint) from transient WebGL unavailability. */
	function bakeFrostChecked(img, blur, composite = false) {
		if (!img.naturalWidth || !img.naturalHeight || !img.offsetWidth || !img.offsetHeight) return {
			ok: false,
			reason: "unavailable"
		};
		const clamped = Math.min(Math.max(blur, 0), MAX_BLUR_PX$2);
		/** CSS px per image pixel (after object-fit: cover). */
		const cover = Math.max(img.offsetWidth / img.naturalWidth, img.offsetHeight / img.naturalHeight);
		const sigmaImg = Math.max(clamped, 1) / cover;
		const f = Math.max(1, sigmaImg / 3);
		const [sw, sh, extra] = fitBudget(img.naturalWidth / f, img.naturalHeight / f, MAX_FROST_DIM, MAX_FROST_PIXELS);
		try {
			const small = document.createElement("canvas");
			small.width = sw;
			small.height = sh;
			small.getContext("2d").drawImage(img, 0, 0, sw, sh);
			const sigma = Math.max(sigmaImg / (f * extra), .5);
			return composite ? compositeFrost(small, sigma) : bake(small, sigma);
		} catch (e) {
			return {
				ok: false,
				reason: e instanceof DOMException && e.name === "SecurityError" ? "tainted" : "unavailable"
			};
		}
	}
	/** matrix(a, b, c, d, e, f) of a CSS transform. */
	function matrixOf(value) {
		const m = value.match(/matrix\(([^)]+)\)/);
		if (!m) return [
			1,
			0,
			0,
			1,
			0,
			0
		];
		const v = m[1].split(",").map(Number);
		return [
			v[0],
			v[1],
			v[2],
			v[3],
			v[4],
			v[5]
		];
	}
	var shared = null;
	function acquireRenderer(client) {
		if (!shared) {
			releaseBaker();
			const renderer = new Renderer();
			if (!renderer.gl) return null;
			shared = renderer;
		}
		shared.clients.add(client);
		return shared;
	}
	function releaseRenderer(client) {
		if (!shared?.clients.delete(client) || shared.clients.size) return;
		releaseBaker();
		shared.destroy();
		shared = null;
	}
	function releaseSource(source) {
		shared?.forget(source);
	}
	var Renderer = class {
		clients = /* @__PURE__ */ new Set();
		canvas = document.createElement("canvas");
		gl;
		program = null;
		loc = /* @__PURE__ */ new Map();
		textures = /* @__PURE__ */ new Map();
		maxTex = MAX_CANVAS_DIM;
		lost = false;
		onLost = (event) => {
			event.preventDefault();
			this.lost = true;
			releaseBaker();
			for (const client of this.clients) client(true);
		};
		onRestored = () => {
			this.reset();
			this.lost = false;
			for (const client of this.clients) client(false);
		};
		constructor() {
			this.gl = this.canvas.getContext("webgl", { antialias: false });
			if (!this.gl) return;
			try {
				this.reset();
			} catch {
				this.destroy();
				return;
			}
			this.canvas.addEventListener("webglcontextlost", this.onLost);
			this.canvas.addEventListener("webglcontextrestored", this.onRestored);
		}
		reset() {
			const gl = this.gl;
			if (!gl) return;
			this.maxTex = Math.min(MAX_CANVAS_DIM, gl.getParameter(gl.MAX_TEXTURE_SIZE) || MAX_CANVAS_DIM);
			this.program = compile(gl, RIM);
			fullscreen(gl);
			this.loc.clear();
			this.textures.clear();
			gl.useProgram(this.program);
			gl.uniform1i(this.u("uSharp"), 0);
			gl.uniform1i(this.u("uBlur"), 1);
			gl.uniform1f(this.u("uChroma"), CHROMA);
			gl.uniform1f(this.u("uEdge"), EDGE);
			gl.uniform2f(this.u("uLight"), LIGHT_X$1, LIGHT_Y$1);
			gl.clearColor(0, 0, 0, 0);
		}
		/** Upload per-frame scene uniforms once before drawing all cards in the frame. */
		beginFrame(scene) {
			const gl = this.gl;
			if (!gl || !this.program) return;
			gl.useProgram(this.program);
			gl.uniform3f(this.u("uU"), scene.u[0], scene.u[1], scene.u[2]);
			gl.uniform3f(this.u("uV"), scene.v[0], scene.v[1], scene.v[2]);
			gl.uniform3f(this.u("uPage"), scene.page[0], scene.page[1], scene.page[2]);
			gl.uniform4f(this.u("uScrim"), scene.scrim[0], scene.scrim[1], scene.scrim[2], scene.scrim[3]);
		}
		u(name) {
			if (!this.loc.has(name)) this.loc.set(name, this.gl.getUniformLocation(this.program, name));
			return this.loc.get(name) ?? null;
		}
		/** Bind the textures for this background and blur radius, uploading them the first time. */
		bind(source, blurPx) {
			const gl = this.gl;
			if (!gl) return "webgl-unavailable";
			if (this.lost || gl.isContextLost()) return "context-lost";
			const frost = source?.frost.get(blurPx);
			if (!source || !frost) return "image-unavailable";
			try {
				let set = this.textures.get(source);
				if (!set) {
					set = {
						sharp: texture(gl, source.sharp),
						blurs: /* @__PURE__ */ new Map()
					};
					this.textures.set(source, set);
				}
				let blur = set.blurs.get(blurPx);
				if (!blur) {
					blur = texture(gl, frost.canvas);
					set.blurs.set(blurPx, blur);
				}
				gl.activeTexture(gl.TEXTURE0);
				gl.bindTexture(gl.TEXTURE_2D, set.sharp);
				gl.activeTexture(gl.TEXTURE1);
				gl.bindTexture(gl.TEXTURE_2D, blur);
				return "ok";
			} catch (error) {
				this.forget(source);
				if (error instanceof DOMException && error.name === "SecurityError") return "image-security";
				return gl.isContextLost() ? "context-lost" : "webgl-unavailable";
			}
		}
		forget(source) {
			const set = this.textures.get(source);
			if (!set) return;
			this.gl?.deleteTexture(set.sharp);
			for (const tex of set.blurs.values()) this.gl?.deleteTexture(tex);
			this.textures.delete(source);
		}
		/** Make room for w × h; grows only, so cards of different sizes do not reallocate every frame. */
		fit(w, h) {
			const c = this.canvas;
			const nw = Math.min(this.maxTex, Math.ceil(w / 256) * 256);
			const nh = Math.min(this.maxTex, Math.ceil(h / 256) * 256);
			if (c.width < w || c.height < h) {
				c.width = Math.max(c.width, nw);
				c.height = Math.max(c.height, nh);
			}
		}
		copy(ctx, rect, cw, ch, radius, scale, x, y, alpha, opaque, compact = false, highlight = true) {
			const gl = this.gl;
			const { width: w, height: h } = ctx.canvas;
			this.fit(w, h);
			gl.viewport(0, 0, w, h);
			gl.uniform2f(this.u("uCanvas"), w, h);
			gl.uniform1f(this.u("uDpr"), scale);
			gl.uniform2f(this.u("uOffset"), x, y);
			gl.uniform2f(this.u("uSize"), cw, ch);
			gl.uniform1f(this.u("uRadius"), radius);
			gl.uniform2f(this.u("uOrigin"), rect.left, rect.top);
			gl.uniform1f(this.u("uImgAlpha"), alpha);
			gl.uniform1f(this.u("uOpaque"), opaque ? 1 : 0);
			const edge = Math.min(cw, ch);
			gl.uniform1f(this.u("uBand"), compact ? Math.min(8, edge * .12) : 48);
			gl.uniform1f(this.u("uStrength"), compact ? Math.min(6, edge * .05) : 64);
			gl.uniform1f(this.u("uSpec"), highlight ? SPECULAR : 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			ctx.clearRect(0, 0, w, h);
			ctx.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h);
		}
		destroy() {
			this.canvas.removeEventListener("webglcontextlost", this.onLost);
			this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
			this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
			this.gl = null;
		}
	};
	/** One card's two layers. */
	/** Room around the frost copy for the drift to move it in, as a share of the image box. */
	var DRIFT_MARGIN = .06;
	/**
	* The background's drift keyframes for a copy on an element of another size: translate
	* percentages (of the image box, w × h) become px. Null if there is nothing to copy.
	*/
	function driftFrames(anim, w, h) {
		const effect = anim.effect;
		if (!(effect instanceof KeyframeEffect)) return null;
		const px = (v, size) => v.trim().endsWith("%") ? `${parseFloat(v) / 100 * size}px` : v.trim();
		const frames = effect.getKeyframes().map((k) => {
			const frame = {
				offset: k.offset,
				easing: k.easing
			};
			if (typeof k.transform === "string") frame.transform = k.transform.replace(/translate(3d|X|Y)?\(([^)]*)\)/g, (_m, kind, args) => {
				const parts = args.split(",");
				if (kind === "X") return `translateX(${px(parts[0], w)})`;
				if (kind === "Y") return `translateY(${px(parts[0], h)})`;
				return `translate${kind ?? ""}(${parts.map((a, i) => i === 0 ? px(a, w) : i === 1 ? px(a, h) : a.trim()).join(", ")})`;
			});
			return frame;
		});
		return frames.some((f) => f.transform) ? frames : null;
	}
	/**
	* How far the browser's own overscroll bounce has moved the page (Safari reports a scroll
	* position past either end while it bounces).
	*/
	function overscroll() {
		const el = document.documentElement;
		const past = (pos, max) => pos < 0 ? -pos : pos > max ? max - pos : 0;
		return {
			x: past(window.scrollX, Math.max(0, el.scrollWidth - el.clientWidth)),
			y: past(window.scrollY, Math.max(0, el.scrollHeight - el.clientHeight))
		};
	}
	/** Run a copy of an animation in step with it (as syncDrift, for any animation). */
	function syncAnimation(source, copy) {
		if (source.startTime !== null && source.timeline === copy.timeline) copy.startTime = source.startTime;
		else copy.currentTime = source.currentTime;
	}
	var Pane = class {
		card;
		bgImg;
		onChange;
		box;
		/**
		* The frost's window. Where it can, it is position: fixed over the card's column, so the
		* compositor keeps it on the (fixed) background on its own, even while the page's main thread
		* is busy; the box's clip-path cuts it to the card. Under a transformed ancestor fixed means
		* nothing, and the window covers the whole background and is moved with the card each frame.
		*/
		frost;
		/**
		* The one composited layer: page colour, image and scrim, drifting as the background does
		* (about the image's centre). Only the window plus a margin in size: every composited layer
		* costs its full area in memory, however much of it is clipped away.
		*/
		frostDrift;
		frostImg;
		frostFade;
		frostScrim;
		/** A 0×0 fixed element at 0, 0: it lands there only if position: fixed means the viewport. */
		fixedProbe;
		drift = null;
		driftSource = null;
		driftKey = "";
		placed = "";
		near = true;
		canvas;
		ctx;
		drawn = "";
		colorKey = "";
		/** The frost layer is not aligned yet: WebGL draws the whole card. */
		opaque = true;
		constructor(card, bgImg, onChange) {
			this.card = card;
			this.bgImg = bgImg;
			this.onChange = onChange;
			this.box = document.createElement("div");
			this.box.className = "lg-refract lg-refract--gl";
			this.box.setAttribute("aria-hidden", "true");
			this.frost = document.createElement("div");
			this.frost.className = "lg-frost";
			this.frostDrift = document.createElement("div");
			this.frostDrift.className = "lg-frost__drift";
			this.frostImg = document.createElement("img");
			this.frostImg.className = "lg-frost__still";
			this.frostImg.alt = "";
			this.frostFade = document.createElement("div");
			this.frostFade.className = "lg-frost__fade";
			this.frostFade.append(this.frostImg);
			this.frostScrim = document.createElement("div");
			this.frostScrim.className = "lg-frost__scrim";
			this.frostDrift.append(this.frostFade, this.frostScrim);
			this.frost.append(this.frostDrift);
			this.fixedProbe = document.createElement("div");
			this.fixedProbe.className = "lg-frost__probe";
			this.canvas = document.createElement("canvas");
			this.canvas.className = "lg-refract__canvas";
			this.ctx = this.canvas.getContext("2d");
			this.box.append(this.frost, this.canvas, this.fixedProbe);
			card.prepend(this.box);
		}
		/** Whether the frost image (available once its blob URL exists) has loaded. */
		frostReady(source, blurPx) {
			const url = source.frost.get(blurPx)?.url;
			if (!url) return false;
			if (this.frostImg.getAttribute("src") !== url) {
				this.frostImg.onload = () => {
					this.resync();
					this.invalidate();
					this.onChange();
				};
				this.frostImg.src = url;
			}
			return this.frostImg.complete && this.frostImg.naturalWidth > 0;
		}
		/** Redraw on the next frame no matter what. */
		invalidate() {
			this.drawn = "";
		}
		/** Pre-read layout snapshot to avoid interleaving DOM reads and writes across cards. */
		readMetrics() {
			return {
				rect: this.card.getBoundingClientRect(),
				probe: this.fixedProbe.getBoundingClientRect(),
				cw: this.card.offsetWidth,
				ch: this.card.offsetHeight,
				cl: this.card.clientLeft,
				ct: this.card.clientTop,
				clientW: this.card.clientWidth
			};
		}
		/** Keeps the frost on the background while the rim is faded out (scrolling, nothing redrawn). */
		follow(scene, m) {
			if (this.opaque) return;
			if (this.gate(m.rect)) this.place(scene, m);
		}
		/**
		* Only cards within a screen of the viewport keep their glass: a fixed frost copy is a layer
		* the size of the window even when the card is far away and nothing of it shows. Cards further
		* away are marked far and get the browser's own backdrop blur (liquid-glass.css), which needs
		* no script: one scrolled in while the main thread is busy still shows frosted glass.
		*/
		gate(rect) {
			const vh = window.innerHeight;
			const near = rect.bottom > -vh && rect.top < vh * 2;
			if (near !== this.near) {
				this.near = near;
				this.card.toggleAttribute("data-lg-far", !near);
				if (near) this.invalidate();
			}
			return near;
		}
		/** Lines the frost up with the background: fixed where possible, else moved with the card. */
		place(scene, m) {
			const { rect, probe, cl, ct, clientW } = m;
			const fixed = Math.abs(probe.left) < .5 && Math.abs(probe.top) < .5;
			const { bg, img } = scene;
			const x = fixed ? rect.left + cl - scene.over.x : bg.left;
			const w = fixed ? clientW : bg.width;
			const y = bg.top;
			const h = bg.height;
			const mx = img.width * DRIFT_MARGIN;
			const my = img.height * DRIFT_MARGIN;
			const fs = this.frost.style;
			const key = `${fixed}|${x},${y},${w},${h}|${img.left},${img.top},${img.width},${img.height}`;
			if (key !== this.placed) {
				this.placed = key;
				fs.position = fixed ? "fixed" : "";
				fs.left = fixed ? `${x}px` : "0px";
				fs.top = fixed ? `${y}px` : "0px";
				fs.width = `${w}px`;
				fs.height = `${h}px`;
				const ds = this.frostDrift.style;
				ds.left = `${-mx}px`;
				ds.top = `${-my}px`;
				ds.width = `${w + 2 * mx}px`;
				ds.height = `${h + 2 * my}px`;
				const ox = x - mx;
				const oy = y - my;
				const is = this.frostImg.style;
				is.left = `${img.left - ox}px`;
				is.top = `${img.top - oy}px`;
				is.width = `${img.width}px`;
				is.height = `${img.height}px`;
				ds.transformOrigin = `${img.left + img.width / 2 - ox}px ${img.top + img.height / 2 - oy}px`;
			}
			fs.transform = fixed ? "" : `translate(${bg.left + scene.over.x - rect.left - cl}px, ${bg.top + scene.over.y - rect.top - ct}px)`;
			this.animateDrift(img.width, img.height);
		}
		/** The background's drift on the drift layer, in px of the image box. */
		animateDrift(w, h) {
			const source = cssAnimation(this.bgImg) ?? null;
			const key = `${w}x${h}`;
			if (source === this.driftSource && key === this.driftKey) return;
			this.driftSource = source;
			this.driftKey = key;
			this.drift?.cancel();
			this.drift = null;
			const frames = source && driftFrames(source, w, h);
			if (!source || !frames) return;
			const t = source.effect.getTiming();
			this.drift = this.frostDrift.animate(frames, {
				duration: t.duration,
				iterations: t.iterations,
				direction: t.direction,
				delay: t.delay,
				fill: t.fill,
				easing: t.easing
			});
			syncAnimation(source, this.drift);
		}
		/** Returns whether anything was drawn. */
		draw(r, scene, m, vh, dpr, blurPx, radius, onBind) {
			if (r.lost || !r.gl) return false;
			const { rect, cw, ch } = m;
			this.gate(rect);
			if (rect.bottom < -vh * OVERDRAW || rect.top > vh * 1.25) return false;
			const fullW = Math.round(cw * dpr);
			const fullH = Math.round(ch * dpr);
			const scale = cw ? fullW / cw : dpr;
			const ky = rect.height ? ch / rect.height : 1;
			const margin = ch > 2 * vh ? 0 : vh * OVERDRAW;
			const from = Math.max(0, (-rect.top - margin) * ky);
			const to = Math.min(ch, (vh + margin - rect.top) * ky);
			const y0 = Math.max(0, Math.floor(from * scale));
			const y1 = Math.min(fullH, Math.ceil(to * scale));
			const w = fullW;
			const h = Math.max(0, y1 - y0);
			if (cw <= 0 || ch <= 0 || w > r.maxTex || h > r.maxTex || w * h > MAX_CANVAS_PIXELS) {
				this.lose();
				return false;
			}
			const key = `${scene.key}|${rect.left},${rect.top},${rect.width},${rect.height}|${radius}|${blurPx}|${y0},${y1}`;
			if (key === this.drawn) return false;
			this.drawn = key;
			const colorKey = `${scene.page.join()}|${scene.scrim.join()}|${scene.imgLoaded}|${radius}`;
			if (colorKey !== this.colorKey) {
				this.colorKey = colorKey;
				this.frostDrift.style.backgroundColor = css$1(scene.page);
				this.frostScrim.style.backgroundColor = css$1(scene.scrim);
				this.frostFade.classList.toggle("is-loaded", scene.imgLoaded);
				this.box.style.clipPath = `inset(0 round ${radius}px)`;
			}
			const bindState = r.bind(scene.source, blurPx);
			if (bindState !== "ok") {
				this.lose();
				onBind(this.card, bindState);
				return false;
			}
			if (!this.card.hasAttribute("data-refract-ready")) onBind(this.card);
			this.card.dataset.refractReady = "";
			const scaled = Math.abs(rect.width - cw) > .5 || Math.abs(rect.height - ch) > .5;
			const frostOverBudget = (cw + 2 * scene.img.width * DRIFT_MARGIN) * (scene.bg.height + 2 * scene.img.height * DRIFT_MARGIN) * dpr * dpr > MAX_FROST_LAYER_PIXELS;
			const opaque = !scene.source || !this.frostReady(scene.source, blurPx) || scaled || frostOverBudget;
			this.frost.style.visibility = opaque ? "hidden" : "";
			if (!opaque) this.place(scene, m);
			this.opaque = opaque;
			this.box.toggleAttribute("data-opaque", opaque);
			if (this.canvas.width !== w || this.canvas.height !== h) {
				this.canvas.width = w;
				this.canvas.height = h;
			}
			this.canvas.style.top = fullH ? `${y0 / fullH * 100}%` : "0";
			this.canvas.style.height = fullH ? `${h / fullH * 100}%` : "0";
			if (!w || !h) return true;
			r.copy(this.ctx, rect, cw, ch, radius, scale, 0, y0, scene.imgAlpha, opaque);
			return true;
		}
		/** After the background image changes, line the frost drift up again. */
		resync() {
			const source = cssAnimation(this.bgImg);
			if (source && this.drift) syncAnimation(source, this.drift);
		}
		lose() {
			delete this.card.dataset.refractReady;
			this.card.removeAttribute("data-lg-far");
			this.canvas.width = 0;
			this.canvas.height = 0;
			this.invalidate();
		}
		destroy() {
			this.drift?.cancel();
			this.frostImg.onload = null;
			this.box.remove();
			this.card.removeAttribute("data-lg-far");
			delete this.card.dataset.refractReady;
		}
	};
	function initGlass(bg, targets, wanted, options) {
		const { img, root: bgRoot, scrim: scrimEl } = bg;
		const imgStyle = getComputedStyle(img);
		const bgBefore = getComputedStyle(bgRoot, "::before");
		const scrimStyle = getComputedStyle(scrimEl);
		const panes = /* @__PURE__ */ new Map();
		let renderer = null;
		let source = null;
		let taintedKey = "";
		let destroyed = false;
		const revokeSource = () => {
			if (source) releaseSource(source);
			for (const f of source?.frost.values() ?? []) if (f.url) URL.revokeObjectURL(f.url);
			source = null;
		};
		/** A new image (or blur radius) prepares again; the sharp copy is about one image pixel per CSS px. */
		const prepare = (blurs) => {
			const src = img.currentSrc || img.src;
			if (!src || !img.complete || !img.naturalWidth || !img.offsetWidth) return null;
			const baseScale = Math.min(1, img.offsetWidth * 1.1 / img.naturalWidth);
			const [sw, sh] = fitBudget(img.naturalWidth * baseScale, img.naturalHeight * baseScale, MAX_SHARP_DIM, MAX_SHARP_PIXELS);
			const key = `${src}@${sw}x${sh}`;
			if (taintedKey === key) return null;
			const clampedBlurs = [...new Set(blurs.map((b) => Math.min(Math.max(Math.round(b), 0), MAX_BLUR_PX$2)))];
			if (source?.key === key && clampedBlurs.every((b) => source.frost.has(b) || source.frost.size >= MAX_BLUR_VARIANTS$1)) return source;
			if (source?.key !== key) {
				revokeSource();
				try {
					const sharp = document.createElement("canvas");
					sharp.width = sw;
					sharp.height = sh;
					sharp.getContext("2d").drawImage(img, 0, 0, sw, sh);
					source = {
						key,
						sharp,
						frost: /* @__PURE__ */ new Map()
					};
				} catch {
					taintedKey = key;
					return null;
				}
			}
			for (const blur of clampedBlurs) {
				if (source.frost.has(blur)) continue;
				if (source.frost.size >= MAX_BLUR_VARIANTS$1) break;
				const res = bakeFrostChecked(img, blur);
				if (!res.ok) {
					if (res.reason === "tainted") {
						taintedKey = key;
						revokeSource();
					}
					return null;
				}
				const entry = {
					canvas: res.canvas,
					url: ""
				};
				source.frost.set(blur, entry);
				const owner = source;
				res.canvas.toBlob((blob) => {
					if (!blob || destroyed || source !== owner) return;
					entry.url = URL.createObjectURL(blob);
					for (const pane of panes.values()) pane.invalidate();
					wake();
				}, "image/jpeg", .92);
			}
			return source.frost.size ? source : null;
		};
		const blurOf = /* @__PURE__ */ new Map();
		const radiusOf = /* @__PURE__ */ new Map();
		let blursDirty = true;
		let cachedBlurs = [];
		const measure = (card) => {
			const style = getComputedStyle(card);
			const rawBlur = Math.round(parseFloat(style.getPropertyValue("--lg-blur")) || 0);
			const nextBlur = Math.min(Math.max(rawBlur, 0), MAX_BLUR_PX$2);
			if (blurOf.get(card) !== nextBlur) {
				blurOf.set(card, nextBlur);
				blursDirty = true;
			}
			radiusOf.set(card, parseFloat(style.borderTopLeftRadius) || 0);
		};
		let lastScrimBg = "";
		let lastScrimOp = "";
		let cachedScrim = [
			0,
			0,
			0,
			0
		];
		let lastPageBg = "";
		let cachedPage = [
			0,
			0,
			0,
			0
		];
		const readScene = () => {
			const box = bgRoot.getBoundingClientRect();
			const over = overscroll();
			const left = img.offsetLeft + box.left;
			const top = img.offsetTop + box.top;
			const showLeft = left + over.x;
			const showTop = top + over.y;
			const bw = img.offsetWidth;
			const bh = img.offsetHeight;
			const [a, b, c, d, e, f] = matrixOf(imgStyle.transform);
			const cx = showLeft + bw / 2;
			const cy = showTop + bh / 2;
			const det = a * d - b * c || 1;
			const ia = d / det;
			const ib = -b / det;
			const ic = -c / det;
			const id = a / det;
			const nw = img.naturalWidth || 1;
			const nh = img.naturalHeight || 1;
			const s = Math.max(bw / nw, bh / nh);
			const ox = showLeft + (bw - nw * s) / 2;
			const oy = showTop + (bh - nh * s) / 2;
			const kx = 1 / (nw * s);
			const ky = 1 / (nh * s);
			const u = [
				ia * kx,
				ic * kx,
				(cx - ia * (cx + e) - ic * (cy + f) - ox) * kx
			];
			const v = [
				ib * ky,
				id * ky,
				(cy - ib * (cx + e) - id * (cy + f) - oy) * ky
			];
			const scrimBg = scrimStyle.backgroundColor;
			const scrimOp = scrimStyle.opacity;
			if (scrimBg !== lastScrimBg || scrimOp !== lastScrimOp) {
				lastScrimBg = scrimBg;
				lastScrimOp = scrimOp;
				const scrimRaw = parseColor(scrimBg);
				cachedScrim = saturate([
					scrimRaw[0],
					scrimRaw[1],
					scrimRaw[2],
					scrimRaw[3] * Number(scrimOp)
				]);
			}
			const pageBg = bgBefore.backgroundColor;
			if (pageBg !== lastPageBg) {
				lastPageBg = pageBg;
				cachedPage = saturate(parseColor(pageBg));
			}
			const imgAlpha = Number(imgStyle.opacity);
			const imgLoaded = img.classList.contains("is-loaded");
			if (blursDirty) {
				blursDirty = false;
				const seen = /* @__PURE__ */ new Set();
				for (const t of targets) seen.add(blurOf.get(t) ?? 0);
				cachedBlurs = [...seen];
			}
			const src = prepare(cachedBlurs);
			return {
				key: `${u[0]},${u[1]},${u[2]}|${v[0]},${v[1]},${v[2]}|${scrimBg},${scrimOp}|${pageBg}|${imgAlpha}|${imgLoaded}|${src?.key}|${box.left},${box.top},${box.width},${box.height}`,
				u,
				v,
				page: cachedPage,
				scrim: cachedScrim,
				imgAlpha,
				imgLoaded,
				bg: {
					left: box.left,
					top: box.top,
					width: box.width,
					height: box.height
				},
				img: {
					left,
					top,
					width: bw,
					height: bh
				},
				over,
				source: src
			};
		};
		let scrolling = 0;
		const hideRim = (ms) => {
			clearTimeout(scrolling);
			for (const pane of panes.values()) pane.box.dataset.lgMoving = "";
			scrolling = window.setTimeout(() => {
				scrolling = 0;
				for (const pane of panes.values()) delete pane.box.dataset.lgMoving;
				wake();
			}, ms);
		};
		/** Returns whether anything changed on screen. */
		const drawAll = () => {
			if (destroyed || !renderer || renderer.lost) return false;
			const scene = readScene();
			if (!scene) return false;
			if (!scene.source) {
				for (const pane of panes.values()) {
					pane.lose();
					if (taintedKey) options.failure(pane.card, "image-security");
				}
				return false;
			}
			const vh = window.innerHeight;
			const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR$1);
			const batch = [];
			for (const [card, pane] of panes) batch.push([
				card,
				pane,
				pane.readMetrics()
			]);
			renderer.beginFrame(scene);
			let drew = false;
			const onBind = (card, reason) => {
				if (reason !== "image-security") return options.failure(card, reason);
				if (scene.source) taintedKey = scene.source.key;
				revokeSource();
				for (const pane of panes.values()) {
					pane.lose();
					options.failure(pane.card, "image-security");
				}
			};
			for (const [card, pane, m] of batch) if (!scrolling || pane.opaque) {
				drew = pane.draw(renderer, scene, m, vh, dpr, blurOf.get(card) ?? 0, radiusOf.get(card) ?? 0, onBind) || drew;
				if (!source && taintedKey) break;
			} else pane.follow(scene, m);
			return drew;
		};
		let raf = 0;
		let quiet = 0;
		let poll = 0;
		let step = 0;
		const sleep = () => {
			clearTimeout(poll);
			clearTimeout(step);
			if (!wanted.matches || !panes.size) return;
			poll = window.setTimeout(() => {
				if (drawAll()) wake();
				else sleep();
			}, IDLE_POLL);
			const anim = cssAnimation(img);
			const timing = anim?.effect?.getTiming();
			const steps = typeof timing?.easing === "string" ? /^steps\((\d+)/.exec(timing.easing) : null;
			if (anim && anim.playState === "running" && steps && typeof timing?.duration === "number") {
				const interval = timing.duration / Number(steps[1]);
				const next = interval - Number(anim.currentTime ?? 0) % interval;
				step = window.setTimeout(wake, Math.max(0, next - 4));
			}
		};
		const smoothDrift = () => {
			const anim = cssAnimation(img);
			const easing = anim?.effect?.getTiming().easing;
			return !!anim && anim.playState === "running" && typeof easing === "string" && !easing.startsWith("steps(");
		};
		const frame = () => {
			raf = 0;
			if (!wanted.matches) return;
			quiet = drawAll() ? 0 : quiet + 1;
			if (quiet < QUIET_FRAMES || scrolling || smoothDrift()) raf = requestAnimationFrame(frame);
			else sleep();
		};
		function wake() {
			if (destroyed || !wanted.matches || !panes.size) return;
			quiet = 0;
			clearTimeout(poll);
			clearTimeout(step);
			if (!raf) raf = requestAnimationFrame(frame);
		}
		const onScroll = () => {
			if (!wanted.matches || !panes.size) return;
			if (options.fadeOnScroll()) hideRim(140);
			wake();
		};
		const onShift = () => {
			if (destroyed || !wanted.matches || !panes.size) return;
			if (options.fadeOnScroll()) hideRim(140);
			else drawAll();
		};
		const onBackground = () => {
			taintedKey = "";
			for (const pane of panes.values()) pane.resync();
			wake();
		};
		const onImgLoad = () => {
			taintedKey = "";
			wake();
		};
		const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
		window.addEventListener("scroll", onScroll, {
			passive: true,
			capture: true
		});
		window.addEventListener("resize", wake, { passive: true });
		window.addEventListener(EVT.shift, onShift);
		const animEvents = [
			"animationstart",
			"animationend",
			"transitionrun",
			"transitionend"
		];
		for (const type of animEvents) document.addEventListener(type, wake, {
			capture: true,
			passive: true
		});
		const themeObserver = new MutationObserver(wake);
		themeObserver.observe(root, {
			attributes: true,
			attributeFilter: [
				"class",
				"data-theme",
				"style"
			]
		});
		darkMedia.addEventListener("change", wake);
		img.addEventListener("load", onImgLoad);
		const observer = new ResizeObserver((records) => {
			for (const r of records) measure(r.target);
			wake();
		});
		document.addEventListener(EVT.background, onBackground);
		const contextChange = (lost) => {
			for (const pane of panes.values()) {
				if (lost) pane.lose();
				else pane.invalidate();
				options.failure(pane.card, lost ? "context-lost" : void 0);
			}
			if (!lost) wake();
		};
		const attach = (card) => {
			if (panes.has(card) || panes.size >= MAX_CARDS$2) return;
			measure(card);
			observer.observe(card);
			panes.set(card, new Pane(card, img, wake));
		};
		const detach = (card) => {
			panes.get(card)?.destroy();
			panes.delete(card);
			if (blurOf.delete(card)) blursDirty = true;
			radiusOf.delete(card);
			observer.unobserve(card);
		};
		const apply = () => {
			if (destroyed) return;
			if (!wanted.matches || !options.fadeOnScroll()) {
				clearTimeout(scrolling);
				scrolling = 0;
				for (const pane of panes.values()) delete pane.box.dataset.lgMoving;
			}
			if (wanted.matches) {
				if (!targets.size) return;
				renderer ??= acquireRenderer(contextChange);
				if (!renderer) {
					for (const card of targets) options.failure(card, "webgl-unavailable");
					return;
				}
				for (const card of targets) attach(card);
				wake();
			} else {
				observer.disconnect();
				for (const pane of panes.values()) pane.destroy();
				panes.clear();
				blurOf.clear();
				radiusOf.clear();
				blursDirty = true;
				revokeSource();
				releaseRenderer(contextChange);
				renderer = null;
				cancelAnimationFrame(raf);
				raf = 0;
				clearTimeout(poll);
				clearTimeout(step);
			}
		};
		return {
			apply,
			add(card) {
				if (destroyed) return;
				targets.add(card);
				blursDirty = true;
				if (wanted.matches) apply();
			},
			remove(card) {
				targets.delete(card);
				detach(card);
				if (!targets.size) {
					revokeSource();
					releaseRenderer(contextChange);
					renderer = null;
				}
			},
			invalidate() {
				if (destroyed) return;
				blursDirty = true;
				for (const card of panes.keys()) measure(card);
				for (const pane of panes.values()) pane.invalidate();
				wake();
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				window.removeEventListener("scroll", onScroll, true);
				window.removeEventListener("resize", wake);
				window.removeEventListener(EVT.shift, onShift);
				for (const type of animEvents) document.removeEventListener(type, wake, { capture: true });
				themeObserver.disconnect();
				darkMedia.removeEventListener("change", wake);
				img.removeEventListener("load", onImgLoad);
				document.removeEventListener(EVT.background, onBackground);
				observer.disconnect();
				clearTimeout(scrolling);
				scrolling = 0;
				cancelAnimationFrame(raf);
				raf = 0;
				clearTimeout(poll);
				clearTimeout(step);
				for (const pane of panes.values()) pane.destroy();
				panes.clear();
				targets.clear();
				blurOf.clear();
				radiusOf.clear();
				revokeSource();
				releaseRenderer(contextChange);
				renderer = null;
			}
		};
	}
	// src/background.ts
	var MAX_PRELOADS = 4;
	var activePreloads = 0;
	/** Resolves against document.baseURI so <base href> matches browser image loading. */
	function isCrossOrigin(src) {
		try {
			return new URL(src, document.baseURI).origin !== location.origin;
		} catch {
			return true;
		}
	}
	/** Applies consistent CORS and referrer policy to an <img> copy before assigning src. */
	function applyImagePolicy(target, source, src) {
		if (source?.referrerPolicy) target.referrerPolicy = source.referrerPolicy;
		else if (source) target.removeAttribute("referrerpolicy");
		const co = source?.getAttribute("crossorigin");
		if (co !== null && co !== void 0) target.setAttribute("crossorigin", co);
		else if (isCrossOrigin(src)) target.crossOrigin = "anonymous";
		else target.removeAttribute("crossorigin");
	}
	/** Applies consistent CORS policy and referrer policy to an SVG <image> copy before assigning href. */
	function applySvgImagePolicy(target, source, src) {
		if (source.referrerPolicy) target.setAttribute("referrerpolicy", source.referrerPolicy);
		else target.removeAttribute("referrerpolicy");
		const co = source.getAttribute("crossorigin");
		if (co !== null) target.setAttribute("crossorigin", co);
		else if (isCrossOrigin(src)) target.setAttribute("crossorigin", "anonymous");
		else target.removeAttribute("crossorigin");
	}
	function loadProbe(src, timeoutMs, configure) {
		if (activePreloads >= MAX_PRELOADS) return Promise.reject(/* @__PURE__ */ new Error("too many preloads"));
		activePreloads++;
		return new Promise((resolve, reject) => {
			const probe = new Image();
			configure(probe);
			let settled = false;
			const finish = (ok, reason) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				probe.onload = null;
				probe.onerror = null;
				activePreloads--;
				if (ok) resolve(probe);
				else reject(reason ?? /* @__PURE__ */ new Error("error"));
			};
			const timer = window.setTimeout(() => {
				probe.src = "";
				finish(false, /* @__PURE__ */ new Error("timeout"));
			}, timeoutMs);
			probe.onload = () => {
				if (typeof probe.decode === "function") probe.decode().then(() => finish(true), () => finish(true));
				else finish(true);
			};
			probe.onerror = () => finish(false, /* @__PURE__ */ new Error("error"));
			probe.src = src;
		});
	}
	/** Resolves once src has loaded with the CORS mode it will be shown with, rejects on error or timeout. */
	function preload(src, timeoutMs = 8e3, options = {}) {
		return loadProbe(src, timeoutMs, (probe) => {
			if (options.referrerPolicy) probe.referrerPolicy = options.referrerPolicy;
			if (isCrossOrigin(src)) probe.crossOrigin = "anonymous";
		}).then(() => src);
	}
	var seq$2 = 0;
	function restorePrevious(img, prevSrc, prevCo, hadLoaded) {
		if (prevCo !== null) img.setAttribute("crossorigin", prevCo);
		else img.removeAttribute("crossorigin");
		if (prevSrc !== null && img.getAttribute("src") !== prevSrc) img.setAttribute("src", prevSrc);
		if (hadLoaded && img.getAttribute("src") && img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");
	}
	/**
	* Show src on the background image: load and decode the next image first, then fade the current
	* one out, swap, fade in, and let the glass know. Resolves false if loading fails or a newer call
	* took over (leaving or restoring the previous image in place).
	*/
	async function showBackground(img, src, { fadeMs = 300, timeoutMs = 8e3 } = {}) {
		const mine = ++seq$2;
		const prevSrc = img.getAttribute("src");
		const prevCo = img.getAttribute("crossorigin");
		const hadLoaded = img.classList.contains("is-loaded") || !!prevSrc && img.complete && img.naturalWidth > 0;
		try {
			await loadProbe(src, timeoutMs, (probe) => applyImagePolicy(probe, img, src));
		} catch {
			if (mine === seq$2) restorePrevious(img, prevSrc, prevCo, hadLoaded);
			return false;
		}
		if (mine !== seq$2) return false;
		if (img.classList.contains("is-loaded") && img.getAttribute("src")) {
			img.classList.remove("is-loaded");
			await new Promise((r) => setTimeout(r, fadeMs));
			if (mine !== seq$2) return false;
		}
		if (prevCo !== null) img.setAttribute("crossorigin", prevCo);
		else if (isCrossOrigin(src)) img.crossOrigin = "anonymous";
		else img.removeAttribute("crossorigin");
		img.src = src;
		if (!img.complete) {
			const ok = await new Promise((resolve) => {
				let settled = false;
				const done = (v) => {
					if (settled) return;
					settled = true;
					clearTimeout(timer);
					img.removeEventListener("load", onLoad);
					img.removeEventListener("error", onError);
					resolve(v);
				};
				const onLoad = () => done(true);
				const onError = () => done(false);
				const timer = window.setTimeout(() => done(false), timeoutMs);
				img.addEventListener("load", onLoad, { once: true });
				img.addEventListener("error", onError, { once: true });
			});
			if (mine !== seq$2) return false;
			if (!ok) {
				restorePrevious(img, prevSrc, prevCo, hadLoaded);
				return false;
			}
		}
		if (!img.naturalWidth) {
			if (mine === seq$2) restorePrevious(img, prevSrc, prevCo, hadLoaded);
			return false;
		}
		img.classList.add("is-loaded");
		document.dispatchEvent(new CustomEvent(EVT.background));
		return true;
	}
	// src/overscroll.ts
	/** Furthest the page moves (px). */
	var MAX = 120;
	/** Wheel resistance: lower is harder to pull. */
	var WHEEL_PULL = .4;
	/** Finger resistance. */
	var TOUCH_PULL = .55;
	/** Spring back after this long without wheel events (ms); trackpads send one about every 16ms. */
	var HOLD = 80;
	/** Spring speed: share left after every 16.7ms. */
	var SPRING = .8;
	/** How far the bounce has moved the page right now (px). */
	var shift = 0;
	var currentShift = () => shift;
	/** How far the page moves for a finger pull of pull px: heavier the further, never past MAX. */
	var rubber = (pull) => MAX * (1 - 1 / (pull * TOUCH_PULL / MAX + 1));
	function initOverscroll(page) {
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
		const root = document.documentElement;
		root.classList.add("lg-overscroll");
		let offset = 0;
		let shown = 0;
		let lastInput = 0;
		let touching = false;
		let raf = 0;
		let last = 0;
		let destroyed = false;
		const edge = () => {
			const max = root.scrollHeight - window.innerHeight;
			return {
				top: window.scrollY <= 0,
				bottom: window.scrollY >= max - 1
			};
		};
		const show = () => {
			const px = Math.round(offset * 2) / 2;
			if (px === shown) return;
			shown = px;
			page.style.top = px ? `${px}px` : "";
			shift = px;
			window.dispatchEvent(new Event(EVT.shift));
		};
		const frame = (time) => {
			raf = 0;
			const dt = last ? Math.min(time - last, 50) : 16.7;
			last = time;
			if (!touching && performance.now() - lastInput > HOLD) {
				offset *= Math.pow(SPRING, dt / 16.7);
				if (Math.abs(offset) < .5) offset = 0;
			}
			show();
			if (offset || touching) raf = requestAnimationFrame(frame);
			else last = 0;
		};
		const kick = () => {
			if (!destroyed && !raf) raf = requestAnimationFrame(frame);
		};
		const onWheel = (e) => {
			if (reduce.matches || e.ctrlKey) return;
			const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
			if (!delta) return;
			const { top, bottom } = edge();
			if (top && delta < 0 || bottom && delta > 0) {
				const room = Math.max(1 - Math.abs(offset) / MAX, 0);
				offset -= delta * WHEEL_PULL * room * room;
			} else if (offset) {
				const next = offset - delta;
				offset = Math.sign(next) === Math.sign(offset) ? next : 0;
			} else return;
			lastInput = performance.now();
			kick();
		};
		window.addEventListener("wheel", onWheel, { passive: true });
		let anchor = null;
		const onTouchStart = (e) => {
			if (reduce.matches || e.touches.length > 1) return;
			touching = true;
			anchor = null;
		};
		const onTouchMove = (e) => {
			if (!touching || e.touches.length > 1) return;
			const y = e.touches[0].clientY;
			const { top, bottom } = edge();
			if (anchor === null) {
				if (top || bottom) anchor = y;
				return;
			}
			const pull = y - anchor;
			if (top && pull > 0) offset = rubber(pull);
			else if (bottom && pull < 0) offset = -rubber(-pull);
			else {
				offset = 0;
				anchor = top || bottom ? y : null;
			}
			kick();
		};
		const release = () => {
			if (!touching) return;
			touching = false;
			kick();
		};
		window.addEventListener("touchstart", onTouchStart, { passive: true });
		window.addEventListener("touchmove", onTouchMove, { passive: true });
		window.addEventListener("touchend", release, { passive: true });
		window.addEventListener("touchcancel", release, { passive: true });
		return { destroy() {
			if (destroyed) return;
			destroyed = true;
			cancelAnimationFrame(raf);
			raf = 0;
			window.removeEventListener("wheel", onWheel);
			window.removeEventListener("touchstart", onTouchStart);
			window.removeEventListener("touchmove", onTouchMove);
			window.removeEventListener("touchend", release);
			window.removeEventListener("touchcancel", release);
			page.style.top = "";
			shift = 0;
			root.classList.remove("lg-overscroll");
		} };
	}
	// src/composite.ts
	var SVG_NS$1 = "http://www.w3.org/2000/svg";
	var MAX_DPR = 2;
	/** Limits on each displacement texture before handing the pane to WebGL. */
	var MAX_CARD_DIM = 4096;
	var MAX_CARD_PIXELS = 4e6;
	/** Total physical pixel budget across all active compositor panes. */
	var MAX_TOTAL_PIXELS = 32e6;
	var MAX_BLUR_PX$1 = 64;
	var MAX_BLUR_VARIANTS = 8;
	var MAX_CARDS$1 = 64;
	var ScrollTimelineCtor = window.ScrollTimeline;
	/** Whether this browser can run the compositor path at all. */
	function compositeSupported() {
		return typeof ScrollTimelineCtor === "function" && CSS.supports("mix-blend-mode", "plus-lighter");
	}
	function compositeWindow(rect, radius) {
		const margin = Math.ceil(Math.max(radius, 48, 64 * (1 + CHROMA))) + 1;
		const w = Math.min(rect.width, innerWidth + 2 * margin);
		const h = Math.min(rect.height, innerHeight + 2 * margin);
		return {
			w,
			h,
			x: Math.max(0, Math.min(rect.width - w, -margin - rect.left)),
			y: Math.max(0, Math.min(rect.height - h, -margin - rect.top)),
			margin
		};
	}
	function el$1(tag, attrs) {
		const node = document.createElementNS(SVG_NS$1, tag);
		for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
		return node;
	}
	var seq$1 = 0;
	/**
	* The filter for one copy of width w; the element it applies to is 2w wide, with the map in
	* the right half. The sharp copy is saturated first, as CSS saturate(180%).
	*/
	function buildFilter$1(w, saturate, strength) {
		const filter = el$1("filter", {
			id: `lg-cg-${++seq$1}`,
			"color-interpolation-filters": "sRGB",
			filterUnits: "objectBoundingBox",
			x: 0,
			y: 0,
			width: 1,
			height: 1
		});
		filter.append(el$1("feOffset", {
			in: "SourceGraphic",
			dx: -w,
			dy: 0,
			result: "map"
		}));
		let src = "SourceGraphic";
		if (saturate) {
			filter.append(el$1("feColorMatrix", {
				in: src,
				type: "saturate",
				values: SATURATE,
				result: "sat"
			}));
			src = "sat";
		}
		if (!saturate) {
			const scale = strength * 2 * (1 + CHROMA * .5);
			filter.append(el$1("feDisplacementMap", {
				in: src,
				in2: "map",
				scale,
				xChannelSelector: "R",
				yChannelSelector: "G"
			}));
			return filter;
		}
		const keep = [
			"1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
			"0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
			"0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
		];
		for (let i = 0; i < 3; i++) {
			const scale = strength * 2 * (1 + CHROMA * i * .5);
			filter.append(el$1("feDisplacementMap", {
				in: src,
				in2: "map",
				scale,
				xChannelSelector: "R",
				yChannelSelector: "G",
				result: `d${i}`
			}));
			filter.append(el$1("feColorMatrix", {
				in: `d${i}`,
				type: "matrix",
				values: keep[i],
				result: `c${i}`
			}));
		}
		filter.append(el$1("feComposite", {
			in: "c0",
			in2: "c1",
			operator: "arithmetic",
			k1: 0,
			k2: 1,
			k3: 1,
			k4: 0,
			result: "rg"
		}));
		filter.append(el$1("feComposite", {
			in: "rg",
			in2: "c2",
			operator: "arithmetic",
			k1: 0,
			k2: 1,
			k3: 1,
			k4: 0
		}));
		return filter;
	}
	/** As the rim shader's bend(): how far light bends t into the band (0 = edge), 1 at the edge. */
	function bend(t) {
		t = Math.min(Math.max(t, 0), .9999);
		const a = (1 - t) ** 3;
		const slope = (1 - t) ** 2 * Math.max(1 - a, 1e-6) ** (1 / 3 - 1);
		const theta = Math.atan(slope);
		const b = Math.tan(theta - Math.asin(Math.sin(theta) / IOR));
		const top = Math.tan(Math.PI / 2 - Math.asin(1 / IOR));
		return Math.min(Math.max(b / top, 0), 1);
	}
	var BEND = Float32Array.from({ length: 513 }, (_, i) => bend(i / 512));
	var packRGBA = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1 ? (r, g, b, a) => (a << 24 | b << 16 | g << 8 | r) >>> 0 : (r, g, b, a) => (r << 24 | g << 16 | b << 8 | a) >>> 0;
	var NEUTRAL_MAP_U32 = packRGBA(128, 128, 128, 255);
	var LIGHT_X = Math.cos(LIGHT_ANGLE * Math.PI / 180);
	var LIGHT_Y = Math.sin(LIGHT_ANGLE * Math.PI / 180);
	function encodePngBlobUrl(data) {
		if (typeof OffscreenCanvas === "function") {
			const oc = new OffscreenCanvas(data.width, data.height);
			oc.getContext("2d").putImageData(data, 0, 0);
			return oc.convertToBlob({ type: "image/png" }).then((b) => b ? URL.createObjectURL(b) : "");
		}
		const canvas = document.createElement("canvas");
		canvas.width = data.width;
		canvas.height = data.height;
		canvas.getContext("2d").putImageData(data, 0, 0);
		return new Promise((resolve) => canvas.toBlob((b) => resolve(b ? URL.createObjectURL(b) : ""), "image/png"));
	}
	/**
	* Displacement map (R, G: 128 = still), band mask (alpha = share of the sharp copy) and
	* specular highlight for a w × h card. Uses Uint32Array fills for straight edges when opposite
	* bands do not overlap (exact same math as per-pixel SDF, bit-identical output across all sizes)
	* and encodes the 3 PNGs in parallel with clean partial-failure recovery.
	*/
	async function paintStatics(w, h, radius, dpr, bandWidth) {
		const W = Math.max(1, Math.round(w * dpr));
		const H = Math.max(1, Math.round(h * dpr));
		const map = new ImageData(W, H);
		const mask = new ImageData(W, H);
		const spec = new ImageData(W, H);
		const map32 = new Uint32Array(map.data.buffer);
		const mask32 = new Uint32Array(mask.data.buffer);
		const spec32 = new Uint32Array(spec.data.buffer);
		map32.fill(NEUTRAL_MAP_U32);
		const halfW = w * .5;
		const halfH = h * .5;
		const innerW = halfW - radius;
		const innerH = halfH - radius;
		const invDpr = 1 / dpr;
		const band = Math.min(Math.ceil((bandWidth + 1) * dpr), Math.ceil(Math.max(W, H) * .5));
		const cornerMargin = Math.ceil((Math.max(radius, bandWidth) + 1) * dpr);
		const invBand = 1 / bandWidth;
		const invSpecW = 1 / SPECULAR_WIDTH;
		const invSpecGlow = 1 / (SPECULAR_WIDTH * 5);
		const computePixel = (depth, nx, ny) => {
			const d = depth > 0 ? depth : 0;
			const k = BEND[Math.round(d * invBand * 512)];
			const r = Math.round(128 - nx * k * 127);
			const g = Math.round(128 - ny * k * 127);
			const t = d * invBand;
			const ss = t >= 1 ? 1 : t * t * (3 - 2 * t);
			const ma = Math.round(EDGE * (1 - ss) * 255);
			const crisp = d < 1.5 ? 1 - d * invSpecW : 0;
			const glow = d < 7.5 ? 1 - d * invSpecGlow : 0;
			const rim = SPECULAR * (crisp * crisp + .3 * glow * glow);
			const facing = nx * LIGHT_X + ny * LIGHT_Y;
			const shade = .12 + .88 * (facing > 0 ? facing : -.4 * facing);
			const sa = Math.round((rim * shade < 1 ? rim * shade : 1) * 255);
			return [
				packRGBA(r, g, 128, 255),
				packRGBA(0, 0, 0, ma),
				packRGBA(255, 255, 255, sa)
			];
		};
		const paintPoint = (py, px) => {
			const x = (px + .5) * invDpr - halfW;
			const y = (py + .5) * invDpr - halfH;
			const qx = (x < 0 ? -x : x) - innerW;
			const qy = (y < 0 ? -y : y) - innerH;
			const ox = qx > 0 ? qx : 0;
			const oy = qy > 0 ? qy : 0;
			const outside = ox > 0 || oy > 0 ? Math.sqrt(ox * ox + oy * oy) : 0;
			const m = qx > qy ? qx : qy;
			const depth = -(outside + (m < 0 ? m : 0) - radius);
			if (depth >= bandWidth) return;
			let nx = 0;
			let ny = 0;
			if (outside > 0) {
				nx = ox / outside;
				ny = oy / outside;
			} else if (qx > qy) nx = 1;
			else ny = 1;
			if (x < 0) nx = -nx;
			if (y < 0) ny = -ny;
			const idx = py * W + px;
			const d = depth > 0 ? depth : 0;
			const k = BEND[Math.round(d * invBand * 512)];
			map32[idx] = packRGBA(Math.round(128 - nx * k * 127), Math.round(128 - ny * k * 127), 128, 255);
			const t = d * invBand;
			const ss = t >= 1 ? 1 : t * t * (3 - 2 * t);
			mask32[idx] = packRGBA(0, 0, 0, Math.round(EDGE * (1 - ss) * 255));
			const crisp = d < 1.5 ? 1 - d * invSpecW : 0;
			const glow = d < 7.5 ? 1 - d * invSpecGlow : 0;
			const rim = SPECULAR * (crisp * crisp + .3 * glow * glow);
			const facing = nx * LIGHT_X + ny * LIGHT_Y;
			const shade = .12 + .88 * (facing > 0 ? facing : -.4 * facing);
			spec32[idx] = packRGBA(255, 255, 255, Math.round((rim * shade < 1 ? rim * shade : 1) * 255));
		};
		const canFastX = W > cornerMargin * 2 && W > band * 2;
		const canFastY = H > cornerMargin * 2 && H > band * 2;
		if (!canFastX && !canFastY) for (let py = 0; py < H; py++) {
			const edgeRow = py < band || py >= H - band;
			for (let px = 0; px < W; px++) {
				if (!edgeRow && px === band && W - band > band) px = W - band;
				paintPoint(py, px);
			}
		}
		else {
			const topEnd = Math.min(band, H);
			const botStart = Math.max(topEnd, H - band);
			const midXStart = cornerMargin;
			const midXEnd = W - cornerMargin;
			for (let py = 0; py < H; py++) {
				if (py === topEnd && botStart > topEnd) py = botStart;
				if (py >= H) break;
				const rowOff = py * W;
				if (canFastX && canFastY) {
					const y = (py + .5) * invDpr - halfH;
					const depth = halfH - (y < 0 ? -y : y);
					if (depth < bandWidth) {
						const [mv, mkv, sv] = computePixel(depth, 0, y < 0 ? -1 : 1);
						map32.fill(mv, rowOff + midXStart, rowOff + midXEnd);
						mask32.fill(mkv, rowOff + midXStart, rowOff + midXEnd);
						spec32.fill(sv, rowOff + midXStart, rowOff + midXEnd);
					}
					for (let px = 0; px < midXStart; px++) paintPoint(py, px);
					for (let px = midXEnd; px < W; px++) paintPoint(py, px);
				} else for (let px = 0; px < W; px++) paintPoint(py, px);
			}
			if (botStart > topEnd) {
				const leftBand = Math.min(band, W);
				const rightStart = Math.max(leftBand, W - band);
				const rightLen = W - rightStart;
				if (canFastX && canFastY && rightStart >= leftBand) {
					const straightStart = Math.max(topEnd, cornerMargin);
					const straightEnd = Math.min(botStart, H - cornerMargin);
					if (straightEnd > straightStart && leftBand > 0) {
						const lMap = new Uint32Array(leftBand).fill(NEUTRAL_MAP_U32);
						const lMask = new Uint32Array(leftBand);
						const lSpec = new Uint32Array(leftBand);
						for (let px = 0; px < leftBand; px++) {
							const depth = (px + .5) * invDpr;
							if (depth >= bandWidth) continue;
							const [mv, mkv, sv] = computePixel(depth, -1, 0);
							lMap[px] = mv;
							lMask[px] = mkv;
							lSpec[px] = sv;
						}
						const rMap = new Uint32Array(rightLen).fill(NEUTRAL_MAP_U32);
						const rMask = new Uint32Array(rightLen);
						const rSpec = new Uint32Array(rightLen);
						for (let j = 0; j < rightLen; j++) {
							const depth = w - (rightStart + j + .5) * invDpr;
							if (depth >= bandWidth) continue;
							const [mv, mkv, sv] = computePixel(depth, 1, 0);
							rMap[j] = mv;
							rMask[j] = mkv;
							rSpec[j] = sv;
						}
						for (let py = straightStart; py < straightEnd; py++) {
							const rowOff = py * W;
							map32.set(lMap, rowOff);
							mask32.set(lMask, rowOff);
							spec32.set(lSpec, rowOff);
							if (rightLen > 0) {
								map32.set(rMap, rowOff + rightStart);
								mask32.set(rMask, rowOff + rightStart);
								spec32.set(rSpec, rowOff + rightStart);
							}
						}
					}
					for (let py = topEnd; py < straightStart; py++) {
						for (let px = 0; px < leftBand; px++) paintPoint(py, px);
						for (let px = rightStart; px < W; px++) paintPoint(py, px);
					}
					for (let py = Math.max(topEnd, straightEnd); py < botStart; py++) {
						for (let px = 0; px < leftBand; px++) paintPoint(py, px);
						for (let px = rightStart; px < W; px++) paintPoint(py, px);
					}
				} else for (let py = topEnd; py < botStart; py++) {
					for (let px = 0; px < leftBand; px++) paintPoint(py, px);
					for (let px = rightStart; px < W; px++) paintPoint(py, px);
				}
			}
		}
		const urls = (await Promise.allSettled([
			encodePngBlobUrl(map),
			encodePngBlobUrl(mask),
			encodePngBlobUrl(spec)
		])).map((r) => r.status === "fulfilled" ? r.value : "");
		if (urls.some((u) => !u)) {
			for (const u of urls) if (u) URL.revokeObjectURL(u);
			return null;
		}
		return {
			map: urls[0],
			mask: urls[1],
			spec: urls[2]
		};
	}
	function overflowing(node, style, vertical) {
		const overflow = vertical ? style.overflowY : style.overflowX;
		if (overflow === "visible" || overflow === "clip") return false;
		return vertical ? node.scrollHeight > node.clientHeight : node.scrollWidth > node.clientWidth;
	}
	function stickyRange(sticky, source, scroll) {
		const style = getComputedStyle(sticky);
		const inset = parseFloat(style.top);
		const parent = sticky.parentElement;
		if (!parent || !Number.isFinite(inset)) return [0, 0];
		const start = inset + (source === document.documentElement ? 0 : source.getBoundingClientRect().top + source.clientTop);
		const bounds = sticky.getBoundingClientRect();
		let normal = bounds.top;
		if (scroll && normal <= start + 1) {
			const value = sticky.style.top;
			const priority = sticky.style.getPropertyPriority("top");
			sticky.style.setProperty("top", "auto", "important");
			normal = sticky.getBoundingClientRect().top;
			sticky.style.setProperty("top", value, priority);
		}
		const bottom = parent === source ? start - inset + source.scrollHeight - scroll : parent.getBoundingClientRect().top + parent.clientTop + parent.clientHeight;
		const first = normal + scroll - start;
		const last = bottom + scroll - start - bounds.height - parseFloat(style.marginBottom) - parseFloat(getComputedStyle(parent).paddingBottom);
		return [first, Math.max(first, last)];
	}
	function placeComposite(pane, layer, rect, box, crop, left, top) {
		const { card, frost, sharp } = pane;
		const local = layer.parentElement === card;
		const legacy = layer === pane.box;
		const { w, h, x, y, margin } = crop;
		const tracks = [frost.track, sharp.track];
		const own = getComputedStyle(card);
		const selfX = local && overflowing(card, own, false);
		const selfY = local && overflowing(card, own, true);
		const sources = [];
		let fixed = false;
		let sticky;
		let inverse = legacy || !local || selfX || selfY || w !== rect.width || h !== rect.height;
		for (let node = card; node && node !== document.documentElement;) {
			const style = getComputedStyle(node);
			if (style.transform !== "none" || style.translate !== "none" || style.scale !== "none" || style.rotate !== "none" || style.willChange.includes("transform")) inverse = true;
			if (node !== card && node !== document.body) {
				if (overflowing(node, style, false)) sources.push({
					node,
					vertical: false
				});
				if (overflowing(node, style, true)) sources.push({
					node,
					vertical: true,
					sticky
				});
				if (style.overflowY !== "visible" && style.overflowY !== "clip") sticky = void 0;
			}
			if (style.position === "fixed") {
				fixed = true;
				break;
			}
			if (style.position === "sticky" && node instanceof HTMLElement) sticky = node;
			const tree = node.getRootNode();
			node = node.assignedSlot ?? node.parentElement ?? (tree instanceof ShadowRoot ? tree.host : null);
		}
		if (!fixed) {
			const node = document.documentElement;
			if (node.scrollHeight > node.clientHeight) sources.push({
				node,
				vertical: true,
				sticky
			});
			if (node.scrollWidth > node.clientWidth) sources.push({
				node,
				vertical: false
			});
		}
		const clipX = local && own.overflowX !== "visible" && own.overflowX !== "clip";
		const clipY = local && own.overflowY !== "visible" && own.overflowY !== "clip";
		const dx = clipX ? Math.max(0, left + x) : left + x;
		const dy = clipY ? Math.max(0, top + y) : top + y;
		const width = clipX ? Math.min(w, card.clientWidth - dx) : w;
		const height = clipY ? Math.min(h, card.clientHeight - dy) : h;
		layer.style.left = `${dx}px`;
		layer.style.top = `${dy}px`;
		layer.style.width = `${width}px`;
		layer.style.height = `${height}px`;
		if (!legacy) {
			pane.box.style.left = `${left + x - dx}px`;
			pane.box.style.top = `${top + y - dy}px`;
		}
		const shift = legacy && !fixed;
		const bgX = box.left - rect.left - x;
		const bgY = box.top - rect.top - y;
		for (const track of tracks) {
			track.style.width = inverse ? `${box.width}px` : "auto";
			track.style.height = inverse ? `${box.height}px` : "auto";
			track.style.translate = !inverse ? "none" : shift ? `${bgX}px calc(${bgY + currentShift()}px - var(--lg-shift, 0px))` : `${bgX}px ${bgY}px`;
		}
		for (const anim of pane.anims) anim.cancel();
		pane.anims = [];
		if (!inverse) return false;
		const animated = /* @__PURE__ */ new Set();
		function drive(node, vertical, self, sticky) {
			const max = vertical ? node.scrollHeight - node.clientHeight : node.scrollWidth - node.clientWidth;
			if (max <= 0) return;
			const now = vertical ? node.scrollTop : node.scrollLeft;
			const [first, last] = sticky ? stickyRange(sticky, node, now) : [0, 0];
			const progress = (s) => s - Math.max(0, Math.min(last, s) - first);
			const extent = vertical ? rect.height - h : rect.width - w;
			const start = (vertical ? rect.top : rect.left) + progress(now) + margin;
			const unstick = (s) => s <= first ? s : s + last - first;
			const stops = [0, max];
			if (first < last) stops.push(first, last);
			if (extent) stops.push(unstick(start), unstick(start + extent));
			const offsets = [...new Set(stops)].filter((s) => s >= 0 && s <= max).sort((a, b) => a - b);
			const timeline = new ScrollTimelineCtor({
				source: node,
				axis: vertical ? "y" : "x"
			});
			const move = (target, distance) => {
				const values = offsets.map(distance);
				if (values.every((v) => v === 0)) return;
				const frames = offsets.map((s, i) => ({
					offset: s / max,
					transform: `translate${vertical ? "Y" : "X"}(${values[i]}px)`
				}));
				const composite = animated.has(target) ? "add" : "replace";
				pane.anims.push(target.animate(frames, {
					timeline,
					fill: "both",
					composite
				}));
				animated.add(target);
			};
			if (self) return move(layer, (s) => s);
			const delta = (s) => progress(s) - progress(now);
			const windowShift = (s) => Math.max(0, Math.min(extent, progress(s) - start)) - (vertical ? y : x);
			move(layer, (s) => windowShift(s) - (local ? 0 : delta(s)));
			for (const track of tracks) move(track, (s) => delta(s) - windowShift(s));
		}
		if (selfX) drive(card, false, true);
		if (selfY) drive(card, true, true);
		for (const { node, vertical, sticky } of sources) drive(node, vertical, false, sticky);
		return true;
	}
	function makeLayer(kind) {
		const wrap = document.createElement("div");
		wrap.className = `lg-cg__layer lg-cg__${kind}`;
		const view = document.createElement("div");
		view.className = "lg-cg__view";
		const track = document.createElement("div");
		track.className = "lg-cg__track";
		const img = document.createElement("img");
		img.className = "lg-frost__img";
		img.alt = "";
		img.decoding = "async";
		const fade = document.createElement("div");
		fade.className = "lg-frost__fade";
		fade.append(img);
		track.append(fade);
		view.append(track);
		const map = document.createElement("img");
		map.className = "lg-cg__map";
		map.alt = "";
		wrap.append(view, map);
		return {
			wrap,
			track,
			img,
			map,
			view
		};
	}
	function createCompositePool() {
		const pixels = /* @__PURE__ */ new Map();
		const staticsCache = /* @__PURE__ */ new Map();
		let destroyed = false;
		let totalPixels = 0;
		let paintChain = Promise.resolve();
		const dpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);
		const revokeStatics = (statics) => {
			for (const url of Object.values(statics)) if (url) URL.revokeObjectURL(url);
		};
		const acquireStatics = (key, w, h, radius, ratio, band) => {
			let entry = staticsCache.get(key);
			if (entry && !entry.cancelled) {
				if (entry.revokeTimer !== void 0) {
					clearTimeout(entry.revokeTimer);
					entry.revokeTimer = void 0;
				}
				entry.refs++;
				return entry.promise;
			}
			const local = {
				promise: Promise.resolve(null),
				refs: 1
			};
			local.promise = new Promise((resolve) => {
				paintChain = paintChain.then(async () => {
					if (destroyed || local.cancelled || local.refs <= 0) {
						resolve(null);
						return;
					}
					const s = await paintStatics(w, h, radius, ratio, band);
					if (!s || destroyed || local.cancelled || local.refs <= 0) {
						if (s) revokeStatics(s);
						if (staticsCache.get(key) === local) staticsCache.delete(key);
						resolve(null);
						return;
					}
					local.value = s;
					resolve(s);
				}).catch(() => {
					if (staticsCache.get(key) === local) staticsCache.delete(key);
					resolve(null);
				});
			});
			staticsCache.set(key, local);
			return local.promise;
		};
		const releaseStatics = (key, immediate = false) => {
			if (!key) return;
			const entry = staticsCache.get(key);
			if (!entry) return;
			entry.refs--;
			if (entry.refs > 0) return;
			const cleanup = () => {
				entry.cancelled = true;
				if (staticsCache.get(key) === entry) staticsCache.delete(key);
				if (entry.value) {
					revokeStatics(entry.value);
					entry.value = void 0;
				}
			};
			if (immediate || destroyed) {
				if (entry.revokeTimer !== void 0) clearTimeout(entry.revokeTimer);
				cleanup();
			} else entry.revokeTimer = window.setTimeout(cleanup, 1e3);
		};
		const clear = (pane) => {
			for (const anim of pane.anims) anim.cancel();
			pane.anims = [];
			pane.defs.replaceChildren();
			releaseStatics(pane.staticsKey);
			pane.staticsKey = void 0;
			pane.key = "";
			totalPixels -= pixels.get(pane) ?? 0;
			pixels.delete(pane);
		};
		const create = (card, box) => {
			const defs = el$1("svg", {
				width: 0,
				height: 0,
				"aria-hidden": "true",
				focusable: "false"
			});
			defs.classList.add("lg-defs");
			defs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
			const frost = makeLayer("frost");
			const sharp = makeLayer("sharp");
			const scrim = document.createElement("div");
			scrim.className = "lg-cg__scrim";
			const spec = document.createElement("div");
			spec.className = "lg-cg__spec";
			box.append(defs, frost.wrap, sharp.wrap, scrim, spec);
			return {
				card,
				box,
				defs,
				frost,
				sharp,
				scrim,
				spec,
				key: "",
				anims: [],
				radius: 0,
				alive: true
			};
		};
		const remove = (pane) => {
			pane.alive = false;
			clear(pane);
			pane.box.remove();
		};
		const shape = (pane, w, h, radius, compact, ready) => {
			const ratio = dpr();
			const W = Math.round(w * ratio);
			const H = Math.round(h * ratio);
			const area = W * H;
			const projectedTotal = totalPixels - (pixels.get(pane) ?? 0) + area;
			if (!W || !H || W > MAX_CARD_DIM || H > MAX_CARD_DIM || area > MAX_CARD_PIXELS) return "composite-unfit";
			if (!pixels.has(pane) && pixels.size >= MAX_CARDS$1 || projectedTotal > MAX_TOTAL_PIXELS) return "composite-budget";
			const edge = Math.min(w, h);
			const band = compact ? Math.min(8, edge * .12) : 48;
			const strength = compact ? Math.min(6, edge * .05) : 64;
			const key = `${w}x${h}r${radius}@${ratio}b${band}`;
			if (key === pane.key) return;
			pane.key = key;
			totalPixels = projectedTotal;
			pixels.set(pane, area);
			acquireStatics(key, w, h, radius, ratio, band).then((statics) => {
				if (!statics) {
					if (!destroyed && pane.alive && pane.key === key) ready(false);
					return;
				}
				if (destroyed || !pane.alive || pane.key !== key) {
					releaseStatics(key, true);
					return;
				}
				const oldKey = pane.staticsKey;
				pane.staticsKey = key;
				pane.defs.replaceChildren();
				for (const layer of [pane.frost, pane.sharp]) {
					const filter = buildFilter$1(w, layer === pane.sharp, strength);
					pane.defs.append(filter);
					layer.map.src = statics.map;
					layer.wrap.style.filter = `url(#${filter.id})`;
				}
				pane.sharp.wrap.style.maskImage = `url(${statics.mask})`;
				pane.spec.style.backgroundImage = `url(${statics.spec})`;
				pane.box.style.clipPath = `inset(0 round ${radius}px)`;
				ready(true);
				releaseStatics(oldKey);
			});
		};
		return {
			create,
			shape,
			remove,
			destroy() {
				destroyed = true;
				for (const entry of staticsCache.values()) {
					entry.cancelled = true;
					if (entry.revokeTimer !== void 0) clearTimeout(entry.revokeTimer);
					if (entry.value) {
						revokeStatics(entry.value);
						entry.value = void 0;
					}
				}
				staticsCache.clear();
			}
		};
	}
	function initComposite(bg, targets, wanted, failure, pool) {
		const { img: bgImg, root: bgRoot, scrim: bgScrim } = bg;
		const panes = /* @__PURE__ */ new Map();
		const frostUrls = /* @__PURE__ */ new Map();
		let frostFor = "";
		let frostGen = 0;
		let taintedFor = "";
		let destroyed = false;
		/**
		* Each card's padding box, unrounded and untransformed (from ResizeObserver). offsetWidth is
		* rounded: a filter region a fraction of a pixel short leaves a line along the edge.
		*/
		const sizes = /* @__PURE__ */ new WeakMap();
		const sizeOf = (card) => {
			const known = sizes.get(card);
			if (known) return known;
			return {
				w: card.clientWidth,
				h: card.clientHeight
			};
		};
		/** Line the copies' drift up with the background's (only possible once they are displayed). */
		const syncPane = (pane) => {
			for (const layer of [pane.frost, pane.sharp]) syncDrift(bgImg, layer.img);
		};
		const shape = (pane) => {
			const { w, h } = sizeOf(pane.card);
			if (!w || !h) return;
			const radius = parseFloat(getComputedStyle(pane.card).borderTopLeftRadius) || 0;
			pane.radius = radius;
			const crop = compositeWindow(new DOMRect(0, 0, w, h), radius);
			const reason = pool.shape(pane, crop.w, crop.h, radius, false, (ok) => {
				if (!ok) return failure(pane.card, "composite-unfit");
				if (!taintedFor || taintedFor !== frostFor) pane.card.dataset.refractReady = "";
				requestAnimationFrame(() => {
					if (!destroyed && pane.alive) syncPane(pane);
				});
			});
			if (reason) failure(pane.card, reason);
		};
		const place = (pane, box = bgRoot.getBoundingClientRect()) => {
			const { card } = pane;
			const { w, h } = sizeOf(card);
			const { left, top } = card.getBoundingClientRect();
			const rect = new DOMRect(left + card.clientLeft, top + card.clientTop, w, h);
			placeComposite(pane, pane.box, rect, box, compositeWindow(rect, pane.radius), 0, 0);
		};
		const placeAll = () => {
			const box = bgRoot.getBoundingClientRect();
			for (const pane of panes.values()) place(pane, box);
		};
		/** The copies' images: the background itself and its frost per blur radius. */
		const images = () => {
			if (destroyed) return;
			const src = bgImg.currentSrc || bgImg.src;
			if (!src || !bgImg.complete || !bgImg.naturalWidth) return;
			const key = `${src}@${bgImg.offsetWidth}x${bgImg.offsetHeight}`;
			if (key !== frostFor) {
				frostFor = key;
				frostGen++;
				taintedFor = "";
				for (const url of frostUrls.values()) if (url) URL.revokeObjectURL(url);
				frostUrls.clear();
			}
			if (taintedFor === key) {
				for (const pane of panes.values()) delete pane.card.dataset.refractReady;
				return;
			}
			const gen = frostGen;
			const loaded = bgImg.classList.contains("is-loaded");
			for (const pane of panes.values()) {
				const rawBlur = Math.round(parseFloat(getComputedStyle(pane.card).getPropertyValue("--lg-blur")) || 0);
				const blur = Math.min(Math.max(rawBlur, 0), MAX_BLUR_PX$1);
				let url = frostUrls.get(blur);
				if (url === void 0) {
					if (frostUrls.size >= MAX_BLUR_VARIANTS) {
						delete pane.card.dataset.refractReady;
						failure(pane.card, "composite-budget");
						continue;
					}
					const res = bakeFrostChecked(bgImg, blur, true);
					if (!res.ok) {
						if (res.reason === "tainted") {
							taintedFor = key;
							for (const p of panes.values()) {
								delete p.card.dataset.refractReady;
								failure(p.card, "image-security");
							}
						} else failure(pane.card, "composite-unfit");
						return;
					}
					frostUrls.set(blur, "");
					res.canvas.toBlob((blob) => {
						if (!blob || destroyed || frostGen !== gen) return;
						frostUrls.set(blur, URL.createObjectURL(blob));
						images();
					}, res.transparent ? "image/png" : "image/jpeg", .92);
					continue;
				}
				if (!url) continue;
				const pairs = [[
					pane.frost,
					url,
					false
				], [
					pane.sharp,
					src,
					true
				]];
				for (const [layer, href, isSharp] of pairs) {
					layer.img.parentElement.classList.toggle("is-loaded", loaded);
					if (isSharp) applyImagePolicy(layer.img, bgImg, href);
					else layer.img.removeAttribute("crossorigin");
					if (layer.img.getAttribute("src") === href) continue;
					layer.img.onload = () => syncDrift(bgImg, layer.img);
					layer.img.src = href;
				}
			}
		};
		/** The scrim follows the background's (its colour is a token; its opacity may change). */
		const scrims = () => {
			const opacity = getComputedStyle(bgScrim).opacity;
			for (const pane of panes.values()) pane.scrim.style.opacity = opacity;
		};
		const refresh = (pane) => {
			shape(pane);
			if (pane.alive) place(pane);
		};
		let pending = 0;
		const schedule = () => {
			if (destroyed || pending || !wanted.matches) return;
			pending = requestAnimationFrame(() => {
				pending = 0;
				if (destroyed) return;
				for (const pane of panes.values()) shape(pane);
				placeAll();
			});
		};
		const resize = new ResizeObserver((records) => {
			for (const r of records) {
				const card = r.target;
				const box = r.borderBoxSize?.[0];
				if (!box || !panes.has(card)) continue;
				const style = getComputedStyle(card);
				const bx = (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0);
				const by = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
				sizes.set(card, {
					w: box.inlineSize - bx,
					h: box.blockSize - by
				});
			}
			schedule();
		});
		resize.observe(document.documentElement);
		window.addEventListener("resize", schedule, { passive: true });
		document.fonts?.ready.then(schedule);
		const onAnimTransitionEnd = (e) => {
			const t = e.target;
			if (t === bgScrim) scrims();
			else if (t instanceof Element && !t.closest(".lg-refract")) schedule();
		};
		const animTypes = ["animationend", "transitionend"];
		for (const type of animTypes) document.addEventListener(type, onAnimTransitionEnd, {
			capture: true,
			passive: true
		});
		let shown = 0;
		const onShift = () => {
			const px = currentShift();
			if (px === shown) return;
			shown = px;
			for (const pane of panes.values()) if (px) pane.box.style.setProperty("--lg-shift", `${px}px`);
			else pane.box.style.removeProperty("--lg-shift");
		};
		const onBackground = () => {
			taintedFor = "";
			requestAnimationFrame(() => {
				if (destroyed) return;
				images();
				panes.forEach(syncPane);
			});
		};
		const onImgLoad = () => {
			taintedFor = "";
			requestAnimationFrame(images);
		};
		window.addEventListener(EVT.shift, onShift);
		document.addEventListener(EVT.background, onBackground);
		bgImg.addEventListener("load", onImgLoad);
		const imgObserver = new MutationObserver(() => {
			scrims();
			images();
		});
		imgObserver.observe(bgImg, {
			attributes: true,
			attributeFilter: ["class", "src"]
		});
		const rootObserver = new MutationObserver(scrims);
		rootObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class", "data-theme"]
		});
		bgScrim.addEventListener("transitionrun", scrims);
		const attach = (card) => {
			if (panes.has(card)) return;
			const box = document.createElement("div");
			box.className = "lg-refract lg-refract--composite";
			box.setAttribute("aria-hidden", "true");
			if (shown) box.style.setProperty("--lg-shift", `${shown}px`);
			card.prepend(box);
			const pane = pool.create(card, box);
			panes.set(card, pane);
			resize.observe(card);
		};
		const detach = (card) => {
			const pane = panes.get(card);
			if (!pane) return;
			delete card.dataset.refractReady;
			pane.frost.img.onload = pane.sharp.img.onload = null;
			pool.remove(pane);
			resize.unobserve(card);
			panes.delete(card);
		};
		return {
			apply() {
				if (destroyed) return;
				if (wanted.matches) {
					for (const card of targets) attach(card);
					for (const pane of panes.values()) shape(pane);
					placeAll();
					images();
					scrims();
				} else for (const card of [...panes.keys()]) detach(card);
			},
			add(card) {
				if (destroyed) return;
				targets.add(card);
				if (!wanted.matches) return;
				attach(card);
				const pane = panes.get(card);
				if (!pane) return;
				refresh(pane);
				images();
				scrims();
			},
			remove(card) {
				targets.delete(card);
				detach(card);
			},
			invalidate() {
				if (destroyed) return;
				for (const pane of panes.values()) pane.key = "";
				schedule();
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				cancelAnimationFrame(pending);
				pending = 0;
				resize.disconnect();
				imgObserver.disconnect();
				rootObserver.disconnect();
				window.removeEventListener("resize", schedule);
				window.removeEventListener(EVT.shift, onShift);
				for (const type of animTypes) document.removeEventListener(type, onAnimTransitionEnd, { capture: true });
				document.removeEventListener(EVT.background, onBackground);
				bgImg.removeEventListener("load", onImgLoad);
				bgScrim.removeEventListener("transitionrun", scrims);
				for (const card of [...panes.keys()]) detach(card);
				for (const url of frostUrls.values()) if (url) URL.revokeObjectURL(url);
				frostUrls.clear();
				targets.clear();
			}
		};
	}
	// src/cursor.ts
	var DEFAULT_SELECTOR = "a, button, [role='button'], summary, label, [data-lg-cursor]";
	var DEFAULT_IGNORE = "[data-lg-cursor='off']";
	var NATIVE_CONTROLS = "iframe, object, embed, select, input[type='range'], input[type='color'], [data-lg-cursor='native']";
	var TEXT_FIELD = "input:is([type='text'], [type='search'], [type='email'], [type='url'], [type='password'], [type='tel'], [type='number'], :not([type])):not(:disabled), textarea:not(:disabled), [contenteditable=''], [contenteditable='true']";
	var DEFAULT_EFFECTS = /* @__PURE__ */ new Set([
		"auto",
		"highlight",
		"lift",
		"hover"
	]);
	var VALID_ATTR_EFFECTS = /* @__PURE__ */ new Set([
		"highlight",
		"lift",
		"hover",
		"beam",
		"off",
		"native"
	]);
	var DOT_OVERLAY = 22;
	var DOT_NATIVE = 18;
	var BEAM_W = 3;
	var PAD_HIGHLIGHT = 5;
	var PAD_WIDE = 3;
	var EASE = .28;
	var TRACK_TRANSITION = "translate 0.14s cubic-bezier(0.2, 0.8, 0.2, 1), scale 0.24s cubic-bezier(0.2, 0.8, 0.2, 1)";
	var RETURN_TRANSITION = "translate 0.42s cubic-bezier(0.22, 1.24, 0.36, 1), scale 0.42s cubic-bezier(0.22, 1.24, 0.36, 1)";
	var RETURN_CLEANUP_MS = 460;
	function validateSelector(sel, name, scope = document) {
		if (typeof sel !== "string" || !sel.trim()) throw new TypeError(`Invalid cursor ${name} selector`);
		try {
			scope.querySelector(sel);
		} catch {
			throw new TypeError(`Invalid cursor ${name} selector: ${sel}`);
		}
		return sel;
	}
	function validateRoots(roots) {
		if (roots === void 0) return [];
		if (!Array.isArray(roots)) throw new TypeError("Invalid cursor roots option");
		for (const root of roots) if (root !== document && !(root instanceof ShadowRoot)) throw new TypeError("Invalid cursor roots entry");
		return roots;
	}
	function clamp(v, min, max) {
		return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
	}
	/** True when an inline link wraps across multiple lines (snapping its bounding box would cover whole lines). */
	function isMultilineInline(el) {
		if (getComputedStyle(el).display !== "inline") return false;
		return el.getClientRects().length > 1;
	}
	function isFixedPosition(el) {
		for (let cur = el; cur && cur !== document.body; cur = cur.parentElement) if (getComputedStyle(cur).position === "fixed") return true;
		return false;
	}
	function inferTone(el) {
		const rgb = getComputedStyle(el).color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
		if (!rgb || rgb.length < 3) return void 0;
		return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 > 140 ? "dark" : "light";
	}
	function isCursorGeometry(value) {
		return value !== null && !(value instanceof Element) && typeof value.getBoundingClientRect === "function";
	}
	var activeCursor = null;
	function initCursor(options = {}) {
		const selector = validateSelector(options.selector ?? DEFAULT_SELECTOR, "selector");
		const ignore = options.ignore === "" ? "" : validateSelector(options.ignore ?? DEFAULT_IGNORE, "ignore");
		const resolveFn = options.resolve;
		const variantFn = options.variant;
		const radiusFn = options.radius;
		const toneFn = options.tone;
		const extraRoots = [...validateRoots(options.roots)];
		const extraRootSet = new Set(extraRoots);
		for (const root of extraRoots) {
			const scope = root instanceof ShadowRoot ? root : root;
			validateSelector(options.selector ?? DEFAULT_SELECTOR, "selector", scope);
			if (ignore) validateSelector(ignore, "ignore", scope);
		}
		const defaultEffect = options.defaultEffect ?? "auto";
		if (!DEFAULT_EFFECTS.has(defaultEffect)) throw new TypeError(`Invalid cursor defaultEffect: ${String(defaultEffect)}`);
		activeCursor?.destroy();
		let hideNative = Boolean(options.hideNative);
		const textBeam = options.textBeam !== false;
		const magnetize = options.magnetize !== false;
		const liftScale = clamp(options.liftScale ?? 1.02, 1, 1.12);
		const wideHeight = clamp(options.wideHeight ?? 72, 16, 400);
		const parallax = clamp(options.parallax ?? .2, 0, .5);
		const maxShift = clamp(options.maxShift ?? 8, 0, 24);
		const idleHideMs = options.idleHideMs !== void 0 ? Math.max(0, options.idleHideMs) : hideNative ? 3e3 : 0;
		const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
		const forcedColors = window.matchMedia("(forced-colors: active)");
		let userEnabled = true;
		const ring = document.createElement("div");
		ring.className = "lg-cursor";
		ring.setAttribute("aria-hidden", "true");
		ring.classList.toggle("lg-cursor--native-hidden", hideNative);
		const topLayer = typeof ring.showPopover === "function";
		if (topLayer) ring.setAttribute("popover", "manual");
		let overlayTop = null;
		let snapRectOverride = null;
		let resolvedFrom = null;
		let resolvedTarget = null;
		const activeModalDialog = (hit) => hit?.closest("dialog[open]") ?? document.querySelector("dialog[open]");
		const currentTopLayer = (hit) => hit?.closest("[popover]:popover-open:not(.lg-cursor)") ?? document.querySelector("[popover]:popover-open:not(.lg-cursor)");
		const raiseTopLayer = (hit) => {
			if (!topLayer) return;
			if (!ring.isConnected) document.body.append(ring);
			const layer = currentTopLayer(hit);
			if (!ring.matches(":popover-open") || overlayTop !== layer) {
				if (ring.matches(":popover-open")) ring.hidePopover();
				ring.showPopover();
			}
			overlayTop = layer;
		};
		let topLayerRaf = 0;
		const scheduleRaiseTopLayer = (hit) => {
			cancelAnimationFrame(topLayerRaf);
			topLayerRaf = requestAnimationFrame(() => {
				topLayerRaf = 0;
				if (!visible && !idleHidden) return;
				raiseTopLayer(hit);
				repick();
			});
		};
		const ensureRingMounted = () => {
			mountRing(null);
		};
		const mountRing = (hit) => {
			const dialog = activeModalDialog(hit);
			if (dialog) {
				if (topLayer && ring.matches(":popover-open")) ring.hidePopover();
				if (ring.parentElement !== dialog) dialog.append(ring);
				overlayTop = dialog;
				return;
			}
			if (topLayer) {
				if (ring.parentElement !== document.body) document.body.append(ring);
				raiseTopLayer(hit);
				return;
			}
			const dest = document.body;
			if (ring.parentElement !== dest) dest.append(ring);
		};
		let destroyed = false;
		let visible = false;
		let idleHidden = false;
		let overNative = false;
		let px = -100;
		let py = -100;
		let down = false;
		let hovered = null;
		let target = null;
		let targetRect = null;
		let targetRectDirty = false;
		let activeEffect = null;
		let targetRadius = 8;
		let targetPad = PAD_HIGHLIGHT;
		let canMagnetizeTarget = false;
		let savedStyle = null;
		/** Elements currently playing their spring-back animation after pointer leave. */
		const returning = /* @__PURE__ */ new Map();
		let pendingPickTarget = null;
		let hasPendingPick = false;
		let beam = null;
		const dotSize = () => hideNative ? DOT_NATIVE : DOT_OVERLAY;
		const cur = {
			x: px,
			y: py,
			w: dotSize(),
			h: dotSize(),
			r: dotSize() / 2,
			s: 1
		};
		let raf = 0;
		let scrollPick = 0;
		let idleTimer = 0;
		let drawn = false;
		const radii = /* @__PURE__ */ new WeakMap();
		const enabled = () => !destroyed && userEnabled && fine.matches && !reduce.matches && !forcedColors.matches;
		const syncNativeHide = () => {
			const hasLiveRing = (ring.isConnected || topLayer && ring.matches(":popover-open")) && (visible || idleHidden);
			const shouldHide = enabled() && hideNative && hasLiveRing && !overNative;
			root.classList.toggle(CLS.cursorHidden, shouldHide);
		};
		const showRing = () => {
			if (!enabled() || overNative) return;
			ensureRingMounted();
			idleHidden = false;
			if (!visible) {
				visible = true;
				ring.classList.add("is-visible");
			}
			syncNativeHide();
		};
		const hideRing = (keepNativeHidden = false) => {
			visible = false;
			idleHidden = keepNativeHidden && (ring.isConnected || topLayer && ring.matches(":popover-open"));
			ring.classList.remove("is-visible");
			if (!keepNativeHidden && topLayer && ring.matches(":popover-open")) ring.hidePopover();
			syncNativeHide();
		};
		const clearPendingWork = () => {
			hasPendingPick = false;
			pendingPickTarget = null;
			cancelAnimationFrame(raf);
			raf = 0;
			cancelAnimationFrame(scrollPick);
			scrollPick = 0;
			clearTimeout(idleTimer);
			idleTimer = 0;
		};
		const resetIdleTimer = () => {
			clearTimeout(idleTimer);
			idleTimer = 0;
			if (!idleHideMs || !enabled() || !visible || target || down) return;
			idleTimer = window.setTimeout(() => {
				idleTimer = 0;
				if (!target && !down) hideRing(true);
			}, idleHideMs);
		};
		const finishReturn = (el) => {
			const rec = returning.get(el);
			if (!rec) return;
			clearTimeout(rec.timer);
			returning.delete(el);
			el.style.transition = rec.saved.transition;
			el.style.translate = rec.saved.translate;
			el.style.scale = rec.saved.scale;
		};
		const releaseTarget = (immediate = false) => {
			if (target && savedStyle) {
				const el = target;
				const saved = savedStyle;
				el.removeAttribute("data-lg-lifted");
				if (immediate) {
					el.style.translate = saved.translate;
					el.style.scale = saved.scale;
					el.style.transition = saved.transition;
				} else {
					el.style.transition = saved.transition ? `${saved.transition}, ${RETURN_TRANSITION}` : RETURN_TRANSITION;
					el.style.translate = saved.translate || "0px 0px";
					el.style.scale = saved.scale || "1";
					const timer = window.setTimeout(() => finishReturn(el), RETURN_CLEANUP_MS);
					returning.set(el, {
						timer,
						saved
					});
				}
			}
			savedStyle = null;
			target = null;
			targetRect = null;
			targetRectDirty = false;
			snapRectOverride = null;
			activeEffect = null;
			canMagnetizeTarget = false;
			ring.classList.remove("is-snapped", "is-wide", "is-lift");
			delete ring.dataset.lgVariant;
		};
		let lastMagX = NaN;
		let lastMagY = NaN;
		let lastMagScale = "";
		const applyTargetMagnet = (dx, dy) => {
			if (!target || !canMagnetizeTarget) return;
			const tx = Math.round(dx * 45) / 100;
			const ty = Math.round(dy * 45) / 100;
			const nextScale = activeEffect === "lift" ? String(down ? .985 : liftScale) : activeEffect === "highlight" ? down ? "0.97" : "" : "";
			if (tx !== lastMagX || ty !== lastMagY) {
				lastMagX = tx;
				lastMagY = ty;
				target.style.translate = `${tx}px ${ty}px`;
			}
			if (nextScale !== lastMagScale) {
				lastMagScale = nextScale;
				target.style.scale = nextScale;
			}
		};
		const goal = () => {
			const dot = dotSize();
			if (target && !target.isConnected) releaseTarget();
			const s = down ? target ? .96 : hideNative ? .84 : .94 : 1;
			if (!target && beam) return {
				x: px,
				y: beam.y,
				w: BEAM_W,
				h: beam.h,
				r: BEAM_W / 2,
				s
			};
			if (!target) return {
				x: px,
				y: py,
				w: dot,
				h: dot,
				r: dot / 2,
				s
			};
			if (!targetRect || targetRectDirty) {
				const r = snapRectOverride ?? target.getBoundingClientRect();
				const ox = Number.isFinite(lastMagX) ? lastMagX : 0;
				const oy = Number.isFinite(lastMagY) ? lastMagY : 0;
				targetRect = {
					left: r.left - ox,
					top: r.top - oy,
					width: r.width,
					height: r.height
				};
				targetRectDirty = false;
			}
			const cx = targetRect.left + targetRect.width / 2;
			const cy = targetRect.top + targetRect.height / 2;
			const w = targetRect.width + targetPad * 2;
			const h = targetRect.height + targetPad * 2;
			const shift = (d) => Math.max(-maxShift, Math.min(maxShift, d * parallax));
			const sx = activeEffect === "hover" ? shift(px - cx) * .35 : shift(px - cx);
			const sy = activeEffect === "hover" ? shift(py - cy) * .35 : shift(py - cy);
			applyTargetMagnet(sx, sy);
			return {
				x: cx + sx,
				y: cy + sy,
				w,
				h,
				r: Math.min(targetRadius + targetPad, h / 2, w / 2),
				s
			};
		};
		const following = () => {
			const dot = dotSize();
			return !target && Math.abs(cur.w - (beam ? BEAM_W : dot)) < .5 && Math.abs(cur.h - (beam ? beam.h : dot)) < .5;
		};
		const place = () => {
			ring.style.transform = `translate3d(${cur.x - cur.w / 2}px, ${cur.y - cur.h / 2}px, 0) scale(${cur.s})`;
		};
		const tick = () => {
			raf = 0;
			if (!enabled()) return;
			if (hasPendingPick) {
				hasPendingPick = false;
				const el = pendingPickTarget;
				pendingPickTarget = null;
				pick(el);
				if (!overNative) showRing();
			}
			const g = goal();
			let moving = false;
			if (following()) {
				cur.x = g.x;
				if (!beam) cur.y = g.y;
			}
			for (const k of [
				"x",
				"y",
				"w",
				"h",
				"r",
				"s"
			]) {
				const d = g[k] - cur[k];
				if (Math.abs(d) > (k === "s" ? .001 : .1)) {
					cur[k] += d * EASE;
					moving = true;
				} else cur[k] = g[k];
			}
			if (moving || !drawn) {
				drawn = !moving;
				ring.style.width = `${cur.w}px`;
				ring.style.height = `${cur.h}px`;
				ring.style.borderRadius = `${cur.r}px`;
				place();
			}
			if (moving) raf = requestAnimationFrame(tick);
		};
		const kick = () => {
			if (!destroyed && enabled() && !raf) raf = requestAnimationFrame(tick);
		};
		const pierceOpenShadow = (el, x, y) => {
			let cur = el;
			while (cur) {
				const open = cur.shadowRoot;
				if (open) {
					const inner = open.elementFromPoint(x, y);
					if (inner && inner !== cur) {
						cur = inner;
						continue;
					}
				}
				break;
			}
			return cur;
		};
		const hitAtPoint = (x, y) => {
			for (const raw of document.elementsFromPoint(x, y)) {
				if (!(raw instanceof Element)) continue;
				let el = raw;
				for (const root of extraRoots) if (root instanceof ShadowRoot && root.host === el) {
					const inner = root.elementFromPoint(x, y);
					if (inner) el = inner;
				}
				const pierced = pierceOpenShadow(el, x, y);
				if (pierced) return pierced;
			}
			for (const root of extraRoots) {
				if (!(root instanceof ShadowRoot)) continue;
				const rect = root.host.getBoundingClientRect();
				if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
				const inner = root.elementFromPoint(x, y);
				if (inner) {
					const pierced = pierceOpenShadow(inner, x, y);
					if (pierced) return pierced;
				}
			}
			for (const root of extraRoots) {
				if (root === document || !(root instanceof Document)) continue;
				const el = root.elementFromPoint(x, y);
				if (el instanceof Element) {
					const pierced = pierceOpenShadow(el, x, y);
					if (pierced) return pierced;
				}
			}
			return document.elementFromPoint(x, y);
		};
		const textLine = (x, y, hint) => {
			const hintRoot = hint?.getRootNode();
			const shadowRoots = hintRoot instanceof ShadowRoot ? [hintRoot, ...extraRoots.filter((r) => r instanceof ShadowRoot && r !== hintRoot)] : extraRoots.filter((r) => r instanceof ShadowRoot);
			const doc = document;
			const node = doc.caretPositionFromPoint?.(x, y, shadowRoots.length ? { shadowRoots } : void 0)?.offsetNode ?? doc.caretRangeFromPoint?.(x, y)?.startContainer;
			if (!(node instanceof Text) || !node.data.trim()) return null;
			const range = document.createRange();
			range.selectNodeContents(node);
			const lineHeight = parseFloat(getComputedStyle(node.parentElement ?? document.body).lineHeight);
			for (const rect of range.getClientRects()) {
				const gap = Number.isNaN(lineHeight) ? 2 : Math.max((lineHeight - rect.height) / 2, 0) + 1;
				if (x >= rect.left - 2 && x <= rect.right + 2 && y >= rect.top - gap && y <= rect.bottom + gap) return {
					y: rect.top + rect.height / 2,
					h: rect.height
				};
			}
			return null;
		};
		const fieldLine = (el) => {
			const field = el?.closest(TEXT_FIELD);
			if (!field) return null;
			const rect = field.getBoundingClientRect();
			const h = (parseFloat(getComputedStyle(field).fontSize) || 16) * 1.25;
			return {
				y: field instanceof HTMLTextAreaElement || field.isContentEditable ? py : rect.top + rect.height / 2,
				h
			};
		};
		const readExplicitEffect = (el) => {
			const raw = el.dataset.lgCursor;
			return raw && VALID_ATTR_EFFECTS.has(raw) ? raw : null;
		};
		const applyRingTone = (el) => {
			if (!el) {
				delete ring.dataset.theme;
				return;
			}
			const tone = toneFn?.(el) ?? inferTone(el);
			if (tone) ring.dataset.theme = tone;
			else delete ring.dataset.theme;
		};
		const pick = (el) => {
			mountRing(el);
			applyRingTone(el);
			if (el?.closest(NATIVE_CONTROLS)) {
				if (!overNative) {
					overNative = true;
					hovered = null;
					beam = null;
					releaseTarget();
					ring.classList.remove("is-text");
					hideRing(false);
				}
				return;
			}
			if (overNative) {
				overNative = false;
				showRing();
			}
			let hit = el?.closest(selector) ?? null;
			if (hit && ignore && hit.closest(ignore)) hit = null;
			if (hit) {
				const explicit = readExplicitEffect(hit);
				if (explicit === "off") hit = null;
				else if (explicit === "beam") {
					hovered = null;
					releaseTarget();
					beam = fieldLine(el) ?? textLine(px, py, el) ?? {
						y: py,
						h: (parseFloat(getComputedStyle(hit).fontSize) || 16) * 1.25
					};
					ring.classList.toggle("is-text", true);
					return;
				} else if (!explicit && isMultilineInline(hit)) hit = null;
			}
			beam = hit || !textBeam ? null : fieldLine(el) ?? textLine(px, py, el);
			ring.classList.toggle("is-text", !!beam);
			if (hit === hovered) {
				// The same hit can resolve differently from one child to the next (a quote card holding a
				// video resolves to nothing over the picture), so ask again when the element under the pointer changes.
				if (!hit || !resolveFn || el === resolvedFrom) return;
				resolvedFrom = el;
				const again = resolveFn(el);
				if ((again === null ? null : isCursorGeometry(again) ? "geometry" : again) === resolvedTarget) return;
			}
			hovered = hit;
			resolvedFrom = el;
			resolvedTarget = null;
			releaseTarget();
			if (!hit) {
				resetIdleTimer();
				return;
			}
			let snapEl = hit;
			snapRectOverride = null;
			if (resolveFn && el) {
				const resolved = resolveFn(el);
				if (resolved === null) {
					hovered = null;
					releaseTarget();
					resetIdleTimer();
					return;
				}
				resolvedTarget = isCursorGeometry(resolved) ? "geometry" : resolved;
				if (isCursorGeometry(resolved)) snapRectOverride = resolved.getBoundingClientRect();
				else {
					const snap = resolved;
					snapEl = snap instanceof HTMLElement ? snap : snap;
				}
			}
			const rect = snapRectOverride ?? snapEl.getBoundingClientRect();
			const explicit = readExplicitEffect(hit);
			let effect;
			if (explicit === "highlight" || explicit === "lift" || explicit === "hover") effect = explicit;
			else if (defaultEffect !== "auto") effect = defaultEffect;
			else effect = rect.height > wideHeight ? "hover" : "highlight";
			target = snapEl;
			targetRect = {
				left: rect.left,
				top: rect.top,
				width: rect.width,
				height: rect.height
			};
			targetRectDirty = false;
			lastMagX = NaN;
			lastMagY = NaN;
			lastMagScale = "";
			activeEffect = effect;
			const variant = variantFn?.(snapEl) ?? snapEl.dataset.lgCursorVariant;
			if (variant) ring.dataset.lgVariant = variant;
			else delete ring.dataset.lgVariant;
			const customPad = snapEl.dataset.lgCursorPad !== void 0 ? Number(snapEl.dataset.lgCursorPad) : NaN;
			targetPad = Number.isFinite(customPad) ? clamp(customPad, 0, 24) : effect === "highlight" ? PAD_HIGHLIGHT : effect === "lift" ? 0 : PAD_WIDE;
			const customRad = snapEl.dataset.lgCursorRadius !== void 0 ? Number(snapEl.dataset.lgCursorRadius) : NaN;
			if (Number.isFinite(customRad)) targetRadius = clamp(customRad, 0, 999);
			else {
				let r = radii.get(snapEl);
				if (r === void 0) {
					const custom = radiusFn?.(snapEl);
					r = Number.isFinite(custom) ? clamp(custom, 0, 999) : Math.max(parseFloat(getComputedStyle(snapEl).borderTopLeftRadius) || 0, 8);
					radii.set(snapEl, r);
				}
				targetRadius = r;
			}
			const allowMagAttr = snapEl.dataset.lgCursorMagnet !== "0" && snapEl.dataset.lgCursorMagnet !== "false";
			canMagnetizeTarget = magnetize && allowMagAttr && (effect === "highlight" || effect === "lift") && !isFixedPosition(snapEl) && rect.width < window.innerWidth * .85 && !snapRectOverride;
			if (canMagnetizeTarget) {
				const prevReturn = returning.get(snapEl);
				if (prevReturn) {
					clearTimeout(prevReturn.timer);
					returning.delete(snapEl);
					savedStyle = prevReturn.saved;
				} else savedStyle = {
					translate: snapEl.style.translate,
					scale: snapEl.style.scale,
					transition: snapEl.style.transition
				};
				snapEl.style.transition = savedStyle.transition ? `${savedStyle.transition}, ${TRACK_TRANSITION}` : TRACK_TRANSITION;
				if (effect === "lift") snapEl.setAttribute("data-lg-lifted", "");
			}
			ring.classList.add("is-snapped");
			ring.classList.toggle("is-wide", effect === "hover");
			ring.classList.toggle("is-lift", effect === "lift");
			clearTimeout(idleTimer);
			idleTimer = 0;
		};
		const onPointerMove = (e) => {
			if (!enabled()) return;
			if (e.pointerType !== "mouse") {
				clearPendingWork();
				releaseTarget();
				hideRing(false);
				return;
			}
			const firstShow = !visible || !ring.isConnected;
			px = e.clientX;
			py = e.clientY;
			if (firstShow) {
				cur.x = px;
				cur.y = py;
			}
			let pickTarget = hitAtPoint(px, py);
			if (!pickTarget) pickTarget = e.composedPath().find((n) => n instanceof Element) ?? null;
			pendingPickTarget = pickTarget;
			hasPendingPick = true;
			if (!overNative && !firstShow && following()) {
				cur.x = px;
				if (!beam) cur.y = py;
				place();
			}
			kick();
			resetIdleTimer();
		};
		const repick = () => {
			if (!enabled() || !visible || scrollPick) return;
			targetRectDirty = true;
			scrollPick = requestAnimationFrame(() => {
				scrollPick = 0;
				if (!enabled() || !visible) return;
				targetRectDirty = true;
				pick(hitAtPoint(px, py));
				kick();
			});
		};
		const onTargetMotion = () => {
			if (target) {
				targetRectDirty = true;
				kick();
			}
		};
		const onPointerDown = (e) => {
			if (!enabled() || e.pointerType !== "mouse") return;
			down = true;
			ring.classList.add("is-pressed");
			clearTimeout(idleTimer);
			idleTimer = 0;
			kick();
		};
		const onPointerUp = () => {
			if (!down) return;
			down = false;
			ring.classList.remove("is-pressed");
			kick();
			resetIdleTimer();
		};
		const onLeaveOrBlur = () => {
			clearPendingWork();
			down = false;
			hovered = null;
			beam = null;
			overNative = false;
			ring.classList.remove("is-pressed", "is-text");
			releaseTarget();
			hideRing(false);
		};
		const onKeyDown = (e) => {
			if (!hideNative || !visible) return;
			if (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") return;
			hideRing(true);
			clearTimeout(idleTimer);
			idleTimer = 0;
		};
		const onMediaChange = () => {
			if (!enabled()) {
				onLeaveOrBlur();
				if (topLayer && ring.matches(":popover-open")) ring.hidePopover();
				ring.remove();
			}
		};
		const onTopLayerChange = (event) => {
			if (event.target === ring) return;
			scheduleRaiseTopLayer(hitAtPoint(px, py));
		};
		const scrollOpts = {
			passive: true,
			capture: true
		};
		const scrollBound = /* @__PURE__ */ new Set();
		const observerOpts = {
			attributes: true,
			attributeFilter: ["open", "popover"],
			subtree: true
		};
		const topLayerObserver = new MutationObserver(onTopLayerChange);
		const bindScroll = (target) => {
			if (scrollBound.has(target)) return;
			scrollBound.add(target);
			target.addEventListener("scroll", repick, scrollOpts);
		};
		const unbindScroll = (target) => {
			if (!scrollBound.has(target)) return;
			target.removeEventListener("scroll", repick, scrollOpts);
			scrollBound.delete(target);
		};
		const bindRoot = (root) => {
			if (root instanceof ShadowRoot) {
				bindScroll(root);
				topLayerObserver.observe(root, observerOpts);
			} else {
				bindScroll(root);
				bindScroll(root.documentElement);
				topLayerObserver.observe(root.documentElement, observerOpts);
			}
		};
		const unbindRoot = (root) => {
			if (root instanceof ShadowRoot) unbindScroll(root);
			else {
				unbindScroll(root);
				unbindScroll(root.documentElement);
			}
		};
		bindScroll(window);
		bindScroll(document);
		topLayerObserver.observe(document.documentElement, observerOpts);
		for (const r of extraRoots) bindRoot(r);
		document.addEventListener("toggle", onTopLayerChange, { capture: true });
		window.addEventListener("pointermove", onPointerMove, {
			passive: true,
			capture: true
		});
		window.addEventListener("pointerdown", onPointerDown, {
			passive: true,
			capture: true
		});
		window.addEventListener("pointerup", onPointerUp, {
			passive: true,
			capture: true
		});
		window.addEventListener("pointercancel", onPointerUp, {
			passive: true,
			capture: true
		});
		window.addEventListener("scroll", repick, scrollOpts);
		window.addEventListener("resize", repick, { passive: true });
		window.addEventListener(EVT.shift, repick);
		window.addEventListener("blur", onLeaveOrBlur);
		window.addEventListener("keydown", onKeyDown, { passive: true });
		document.addEventListener("transitionrun", onTargetMotion, {
			capture: true,
			passive: true
		});
		document.addEventListener("animationstart", onTargetMotion, {
			capture: true,
			passive: true
		});
		document.documentElement.addEventListener("pointerleave", onLeaveOrBlur);
		reduce.addEventListener("change", onMediaChange);
		fine.addEventListener("change", onMediaChange);
		forcedColors.addEventListener("change", onMediaChange);
		const handle = {
			get enabled() {
				return enabled();
			},
			setEnabled(on) {
				if (destroyed) return;
				userEnabled = Boolean(on);
				if (!enabled()) onLeaveOrBlur();
				else if (userEnabled) kick();
			},
			addRoot(root) {
				if (destroyed) return;
				if (root !== document && !(root instanceof ShadowRoot)) throw new TypeError("Invalid cursor root");
				if (extraRootSet.has(root)) return;
				validateSelector(selector, "selector", root instanceof ShadowRoot ? root : root);
				if (ignore) validateSelector(ignore, "ignore", root instanceof ShadowRoot ? root : root);
				extraRoots.push(root);
				extraRootSet.add(root);
				bindRoot(root);
			},
			removeRoot(root) {
				if (!extraRootSet.has(root)) return;
				const i = extraRoots.indexOf(root);
				if (i >= 0) extraRoots.splice(i, 1);
				extraRootSet.delete(root);
				unbindRoot(root);
			},
			setHideNative(hide) {
				if (destroyed) return;
				hideNative = Boolean(hide);
				ring.classList.toggle("lg-cursor--native-hidden", hideNative);
				syncNativeHide();
				kick();
			},
			refresh() {
				if (destroyed || !enabled()) return;
				hovered = null;
				if (visible) repick();
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				if (activeCursor === handle) activeCursor = null;
				clearPendingWork();
				cancelAnimationFrame(topLayerRaf);
				topLayerRaf = 0;
				releaseTarget(true);
				for (const el of [...returning.keys()]) {
					const rec = returning.get(el);
					clearTimeout(rec.timer);
					el.style.translate = rec.saved.translate;
					el.style.scale = rec.saved.scale;
					el.style.transition = rec.saved.transition;
					returning.delete(el);
				}
				idleHidden = false;
				visible = false;
				root.classList.remove(CLS.cursorHidden);
				if (topLayer && ring.matches(":popover-open")) ring.hidePopover();
				ring.remove();
				window.removeEventListener("pointermove", onPointerMove, { capture: true });
				window.removeEventListener("pointerdown", onPointerDown, { capture: true });
				window.removeEventListener("pointerup", onPointerUp, { capture: true });
				window.removeEventListener("pointercancel", onPointerUp, { capture: true });
				window.removeEventListener("scroll", repick, scrollOpts);
				for (const target of [...scrollBound]) target.removeEventListener("scroll", repick, scrollOpts);
				scrollBound.clear();
				topLayerObserver.disconnect();
				document.removeEventListener("toggle", onTopLayerChange, { capture: true });
				window.removeEventListener("resize", repick);
				window.removeEventListener(EVT.shift, repick);
				window.removeEventListener("blur", onLeaveOrBlur);
				window.removeEventListener("keydown", onKeyDown);
				document.removeEventListener("transitionrun", onTargetMotion, { capture: true });
				document.removeEventListener("animationstart", onTargetMotion, { capture: true });
				document.documentElement.removeEventListener("pointerleave", onLeaveOrBlur);
				reduce.removeEventListener("change", onMediaChange);
				fine.removeEventListener("change", onMediaChange);
				forcedColors.removeEventListener("change", onMediaChange);
			}
		};
		activeCursor = handle;
		return handle;
	}
	// src/light.ts
	/** Reach of the light (px): the sheen is a 520px circle, transparent past 65%. */
	var REACH = 340;
	/** Updates per second while drifting: it moves slowly, every frame is not needed. */
	var IDLE_FPS = 20;
	/** Seconds per drift (one way; it goes back and forth). */
	var IDLE_SECONDS = 18;
	/** The drift's path (share of the viewport) and when it reaches each point. */
	var PATH = [
		[
			0,
			.18,
			.06
		],
		[
			.35,
			.72,
			.22
		],
		[
			.7,
			.48,
			.64
		],
		[
			1,
			.12,
			.8
		]
	];
	var smooth = (t) => t * t * (3 - 2 * t);
	/** Where the drifting light is at time ms. */
	function idlePoint(time) {
		const cycle = time / 1e3 / IDLE_SECONDS % 2;
		const t = cycle > 1 ? 2 - cycle : cycle;
		let i = 1;
		while (i < PATH.length - 1 && PATH[i][0] < t) i++;
		const [a0, ax, ay] = PATH[i - 1];
		const [a1, bx, by] = PATH[i];
		const k = smooth((t - a0) / (a1 - a0));
		return [(ax + (bx - ax) * k) * window.innerWidth, (ay + (by - ay) * k) * window.innerHeight];
	}
	function initPointerLight(cards) {
		const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
		/** Cards lit last time: once the light leaves, write one last time so the highlight clears. */
		const lit = /* @__PURE__ */ new WeakSet();
		/** Last written (mx, my) per card to avoid redundant style mutations. */
		const lastPos = /* @__PURE__ */ new WeakMap();
		let x = window.innerWidth * .3;
		let y = window.innerHeight * .12;
		let idle = true;
		let raf = 0;
		let last = 0;
		let destroyed = false;
		const paint = () => {
			const vh = window.innerHeight;
			const reachSq = REACH * REACH;
			const updates = [];
			for (const card of cards) {
				const rect = card.getBoundingClientRect();
				if (rect.bottom < 0 || rect.top > vh) continue;
				const dx = Math.max(rect.left - x, 0, x - rect.right);
				const dy = Math.max(rect.top - y, 0, y - rect.bottom);
				const near = dx * dx + dy * dy < reachSq;
				if (!near && !lit.has(card)) continue;
				const mx = Math.round(x - rect.left);
				const my = Math.round(y - rect.top);
				const prev = lastPos.get(card);
				if (!prev || prev[0] !== mx || prev[1] !== my || near !== lit.has(card)) updates.push([
					card,
					mx,
					my,
					near
				]);
			}
			for (const [card, mx, my, near] of updates) {
				card.style.setProperty("--mx", `${mx}px`);
				card.style.setProperty("--my", `${my}px`);
				lastPos.set(card, [mx, my]);
				if (near) lit.add(card);
				else lit.delete(card);
			}
		};
		const frame = (time) => {
			raf = 0;
			if (!cards.size) return;
			if (idle) {
				if (reduce.matches) return paint();
				if (time - last >= 1e3 / IDLE_FPS) {
					last = time;
					[x, y] = idlePoint(time);
					paint();
				}
				raf = requestAnimationFrame(frame);
				return;
			}
			paint();
		};
		const schedule = () => {
			if (!destroyed && !raf) raf = requestAnimationFrame(frame);
		};
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("lg:shift", schedule);
		window.addEventListener("resize", schedule, { passive: true });
		reduce.addEventListener("change", schedule);
		schedule();
		const onPointerMove = (e) => {
			if (e.pointerType !== "mouse") return;
			idle = false;
			x = e.clientX;
			y = e.clientY;
			schedule();
		};
		const onPointerLeave = () => {
			idle = true;
			schedule();
		};
		if (fine.matches) {
			window.addEventListener("pointermove", onPointerMove, { passive: true });
			document.documentElement.addEventListener("pointerleave", onPointerLeave);
		}
		return {
			add(card) {
				if (destroyed) return;
				cards.add(card);
				schedule();
			},
			remove(card) {
				cards.delete(card);
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				cancelAnimationFrame(raf);
				raf = 0;
				window.removeEventListener("scroll", schedule);
				window.removeEventListener("lg:shift", schedule);
				window.removeEventListener("resize", schedule);
				reduce.removeEventListener("change", schedule);
				window.removeEventListener("pointermove", onPointerMove);
				document.documentElement.removeEventListener("pointerleave", onPointerLeave);
				cards.clear();
			}
		};
	}
	// src/perf.ts
	/** Frames per measurement window. */
	var WINDOW = 40;
	/** A frame slower than this is dropped: under about 50fps, or 1.7× the display's own interval. */
	var SLOW_MS = 20;
	var SLOW_RATIO = 1.7;
	/** Share of dropped frames in a window that counts as not keeping up. */
	var SLOW_SHARE = .3;
	/** Consecutive bad windows before stepping down, so a busy moment after load is not a verdict. */
	var STRIKES = 2;
	/**
	* A single frame longer than this is a pause (a long task, a tab switch, a debugger), not a sign
	* of a slow device: the window is thrown away and measuring starts over.
	*/
	var STALL_MS = 250;
	/**
	* Share of frames within ±20% of the window's median for the cadence to count as steady. A steady
	* slow cadence is the browser pacing frames on purpose (Safari in Low Power Mode, a 30Hz
	* display), which lite mode would not fix.
	*/
	var STEADY_SHARE = .8;
	/** Keep measuring this long after the last scroll or mouse move (ms). */
	var ACTIVE_MS = 200;
	var prefix = "lg-perf";
	var manual = false;
	var sessions = /* @__PURE__ */ new Set();
	function read(key) {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}
	function write(key, value) {
		try {
			if (value === null) localStorage.removeItem(key);
			else localStorage.setItem(key, value);
		} catch {}
	}
	function perfChoice() {
		const value = read(`${prefix}-mode`);
		return value === "lite" || value === "full" ? value : null;
	}
	var isLite = () => root.classList.contains(CLS.lite);
	var manualLite = () => manual;
	function sync() {
		const single = sessions.size === 1 ? sessions.values().next().value : null;
		const level = single?.auto() ? single.level : 0;
		root.classList.toggle(CLS.fadeRim, !manual && level === 1);
		const lite = manual || level === 2;
		if (lite === isLite()) return;
		root.classList.toggle(CLS.lite, lite);
		document.dispatchEvent(new CustomEvent(lite ? EVT.lite : EVT.full));
	}
	function setLite(on) {
		manual = on;
		write(`${prefix}-mode`, on ? "lite" : null);
		write(`${prefix}-lite`, null);
		write(`${prefix}-fade`, null);
		for (const session of sessions) if (session.auto()) session.reset();
		sync();
		for (const session of sessions) session.change();
	}
	function initPerf(options, auto, canMove, change) {
		const config = options || {};
		const base = config.storagePrefix ?? "lg-perf";
		const key = config.key ?? base;
		const modern = config.key !== void 0 || !!config.storage;
		const remember = config.rememberMs ?? (config.rememberHours ?? 5) * 36e5;
		if (!sessions.size) {
			prefix = base;
			if (perfChoice() === "full") write(`${prefix}-mode`, null);
			manual = manual || isLite() || perfChoice() === "lite";
		}
		const recent = (at) => at > 0 && Date.now() - at < remember;
		function saved() {
			if (!options) return 0;
			if (!modern) return recent(Number(read(`${base}-lite`))) ? 2 : recent(Number(read(`${base}-fade`))) ? 1 : 0;
			try {
				const record = config.storage ? config.storage.get(key) : JSON.parse(read(key) ?? "null");
				return record && recent(record.at) && (record.level === 1 || record.level === 2) ? record.level : 0;
			} catch {
				return 0;
			}
		}
		function save(level) {
			if (!options) return;
			const value = {
				level,
				at: level ? Date.now() : 0
			};
			if (!modern) {
				write(`${base}-fade`, level === 1 ? String(value.at) : null);
				write(`${base}-lite`, level === 2 ? String(value.at) : null);
			} else if (config.storage) try {
				config.storage.set(key, value);
			} catch {}
			else write(key, level ? JSON.stringify(value) : null);
		}
		let best = 1e3 / 60;
		let frames = [];
		let strikes = 0;
		let active = 0;
		let last = 0;
		let raf = 0;
		let destroyed = false;
		function reset() {
			cancelAnimationFrame(raf);
			raf = last = strikes = session.level = 0;
			frames = [];
			best = 1e3 / 60;
			save(0);
		}
		const session = {
			level: saved(),
			auto,
			reset,
			change
		};
		sessions.add(session);
		sync();
		const measuring = () => options && auto() && !manual && session.level < 2;
		const frame = (time) => {
			raf = 0;
			if (!measuring()) return;
			if (last) {
				const d = time - last;
				if (d > STALL_MS) frames = [];
				else {
					best = Math.min(best, d);
					frames.push(d);
				}
				if (frames.length >= WINDOW) {
					const median = [...frames].sort((a, b) => a - b)[frames.length >> 1];
					const steady = frames.filter((x) => x > median * .8 && x < median * 1.25).length / frames.length >= STEADY_SHARE;
					const limit = Math.max(SLOW_MS, best * SLOW_RATIO, steady ? median * SLOW_RATIO : 0);
					const share = frames.filter((x) => x > limit).length / frames.length;
					frames = [];
					strikes = share > SLOW_SHARE ? strikes + 1 : 0;
					if (strikes >= STRIKES) {
						strikes = 0;
						session.level = session.level === 0 && canMove() ? 1 : 2;
						save(session.level);
						sync();
						change();
						if (!measuring()) return;
					}
				}
			}
			if (performance.now() - active < ACTIVE_MS) {
				last = time;
				raf = requestAnimationFrame(frame);
			} else last = 0;
		};
		const wake = () => {
			if (destroyed || !measuring()) return;
			active = performance.now();
			if (!raf) raf = requestAnimationFrame(frame);
		};
		const onPointerMove = (e) => {
			if (e.pointerType === "mouse") wake();
		};
		if (options) {
			window.addEventListener("scroll", wake, {
				passive: true,
				capture: true
			});
			window.addEventListener("pointermove", onPointerMove, { passive: true });
		}
		return {
			get level() {
				return session.level;
			},
			sync,
			wake,
			reset() {
				reset();
				sync();
				change();
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				sessions.delete(session);
				sync();
				cancelAnimationFrame(raf);
				window.removeEventListener("scroll", wake, true);
				window.removeEventListener("pointermove", onPointerMove);
			}
		};
	}
	// src/wallpaper.ts
	function wallpaperImage(image) {
		if (image instanceof HTMLImageElement) return image;
		const img = new Image();
		if (image) {
			if (!/^(data|blob):/i.test(image)) img.crossOrigin = "anonymous";
			img.src = image;
		}
		return img;
	}
	function offset(position, dx, dy) {
		if (position === "center") return [dx / 2, dy / 2];
		if (position === "top") return [dx / 2, 0];
		if (position === "bottom") return [dx / 2, dy];
		const parent = document.createElement("div");
		const child = document.createElement("div");
		parent.style.cssText = "all:initial;position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;contain:strict";
		parent.style.backgroundPosition = position;
		child.style.cssText = "all:initial;position:absolute;width:0;height:0";
		parent.append(child);
		document.body.append(parent);
		const style = getComputedStyle(parent);
		child.style.left = style.backgroundPositionX;
		child.style.top = style.backgroundPositionY;
		const origin = child.getBoundingClientRect();
		parent.style.width = parent.style.height = "1000px";
		const end = child.getBoundingClientRect();
		const box = parent.getBoundingClientRect();
		parent.remove();
		return [origin.x - box.x + (end.x - origin.x) * dx / 1e3, origin.y - box.y + (end.y - origin.y) * dy / 1e3];
	}
	function project(img, options, tint, vw, vh) {
		const { fit = "cover", position = "center", dim = 0 } = options;
		const iw = img.naturalWidth;
		const ih = img.naturalHeight;
		const scale = fit === "repeat" ? 1 : fit === "contain" ? Math.min(vw / iw, vh / ih) : Math.max(vw / iw, vh / ih);
		const w = iw * scale;
		const h = ih * scale;
		const edges = isFirefox();
		const [x, y] = offset(position, vw - (edges ? w : Math.round(w)), vh - (edges ? h : Math.round(h)));
		const sharp = document.createElement("canvas");
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		[sharp.width, sharp.height] = fitBudget(vw * dpr, vh * dpr, 4096, 4194304);
		const ctx = sharp.getContext("2d");
		ctx.scale(sharp.width / vw, sharp.height / vh);
		if (fit === "repeat") {
			ctx.save();
			ctx.translate(Math.round(x), Math.round(y));
			ctx.fillStyle = ctx.createPattern(img, "repeat");
			ctx.fillRect(-Math.round(x), -Math.round(y), vw, vh);
			ctx.restore();
		} else {
			const width = edges ? Math.round(x + w) - Math.round(x) : Math.round(w);
			const height = edges ? Math.round(y + h) - Math.round(y) : Math.round(h);
			ctx.drawImage(img, Math.round(x), Math.round(y), width, height);
		}
		ctx.globalCompositeOperation = "source-atop";
		ctx.fillStyle = `rgb(0 0 0 / ${Math.max(0, Math.min(1, dim))})`;
		ctx.fillRect(0, 0, vw, vh);
		ctx.globalCompositeOperation = "destination-over";
		ctx.fillStyle = tint;
		ctx.fillRect(0, 0, vw, vh);
		return sharp;
	}
	var byElement = /* @__PURE__ */ new WeakMap();
	var byUrl = /* @__PURE__ */ new Map();
	var Wallpaper = class {
		options;
		change;
		img;
		pool;
		used = /* @__PURE__ */ new Set();
		next = /* @__PURE__ */ new Set();
		resize;
		blocked = "";
		keys = /* @__PURE__ */ new Map();
		src = "";
		constructor(options, change) {
			this.options = options;
			this.change = change;
			this.img = wallpaperImage(options.image);
			this.pool = typeof options.image === "string" ? byUrl : byElement.get(this.img) ?? /* @__PURE__ */ new Map();
			if (typeof options.image !== "string") byElement.set(this.img, this.pool);
			if (options.box instanceof HTMLElement) {
				this.resize = new ResizeObserver(change);
				this.resize.observe(options.box);
			}
			this.img.addEventListener("load", this.change);
			this.img.addEventListener("error", this.change);
		}
		bounds() {
			const { box } = this.options;
			return typeof box === "function" ? box() : box?.getBoundingClientRect();
		}
		retain(source) {
			const projection = this.pool.get(source.key);
			if (projection && projection === source && this.used.has(projection)) this.next.add(projection);
		}
		sample(blur, tint, vw, vh) {
			const { img, options } = this;
			if (!img.complete || !img.naturalWidth || !img.naturalHeight) return "image-unavailable";
			const src = img.currentSrc || img.src;
			if (src === this.blocked) return "image-security";
			if (this.src !== src) {
				this.keys.clear();
				this.src = src;
			}
			const layout = JSON.stringify([
				options.fit,
				options.position,
				options.dim,
				tint,
				vw,
				vh,
				devicePixelRatio
			]);
			let key = this.keys.get(layout);
			if (!key) {
				if (this.keys.size >= 16) this.keys.clear();
				key = layout + src;
				this.keys.set(layout, key);
			}
			try {
				let source = this.pool.get(key);
				if (!source) {
					source = {
						key,
						sharp: project(img, options, tint, vw, vh),
						frost: /* @__PURE__ */ new Map(),
						users: 0
					};
					this.pool.set(key, source);
				}
				if (!this.used.has(source) && !this.next.has(source)) source.users++;
				this.next.add(source);
				if (blur === void 0) {
					if (!source.url) {
						let resolve;
						const url = new Promise((done) => {
							resolve = done;
						});
						source.sharp.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ""));
						source.url = url;
					}
					return source;
				}
				if (!source.frost.has(blur)) {
					const result = bakeWallpaper(source.sharp, blur, vw);
					if (!result.ok) {
						if (result.reason !== "tainted") return "webgl-unavailable";
						this.blocked = src;
						return "image-security";
					}
					if (source.frost.size >= 8) {
						releaseSource(source);
						source.frost.clear();
					}
					source.frost.set(blur, {
						canvas: result.canvas,
						url: ""
					});
				}
				return source;
			} catch (error) {
				if (error instanceof DOMException && error.name === "SecurityError") {
					this.blocked = src;
					return "image-security";
				}
				return "image-unavailable";
			}
		}
		endFrame() {
			for (const source of this.used) {
				if (this.next.has(source) || --source.users > 0) continue;
				releaseSource(source);
				source.url?.then((url) => {
					if (url) URL.revokeObjectURL(url);
				});
				this.pool.delete(source.key);
			}
			this.used = this.next;
			this.next = /* @__PURE__ */ new Set();
		}
		destroy() {
			this.resize?.disconnect();
			this.img.removeEventListener("load", this.change);
			this.img.removeEventListener("error", this.change);
			this.endFrame();
		}
	};
	// src/surfaces.ts
	function ancestors(el) {
		const parents = [];
		let node = el;
		for (;;) {
			const tree = node.getRootNode();
			const parent = node.assignedSlot ?? node.parentElement ?? (tree instanceof ShadowRoot ? tree.host : null);
			if (!parent || parent === document.body) break;
			parents.push(parent);
			node = parent;
		}
		return parents;
	}
	function measure(el, opts, vw, vh, local, extra) {
		const own = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		if (!el.isConnected || !own.width || !own.height || style.visibility === "hidden") return;
		const sx = local && el.offsetWidth ? own.width / el.offsetWidth : 1;
		const sy = local && el.offsetHeight ? own.height / el.offsetHeight : 1;
		const inset = opts.inset ?? 0;
		const rect = new DOMRect(own.left + inset, own.top + inset - extra, own.width - 2 * inset, own.height - 2 * inset + extra);
		let left = Math.max(0, rect.left);
		let top = Math.max(0, rect.top);
		let right = Math.min(vw, rect.right);
		let bottom = Math.min(vh, rect.bottom);
		if (local && style.overflowX !== "visible") {
			left = Math.max(left, own.left + el.clientLeft * sx);
			right = Math.min(right, own.left + (el.clientLeft + el.clientWidth) * sx);
		}
		if (local && style.overflowY !== "visible") {
			top = Math.max(top, own.top + el.clientTop * sy);
			bottom = Math.min(bottom, own.top + (el.clientTop + el.clientHeight) * sy);
		}
		let clipped = false;
		if (!el.matches(":modal, [popover]") && style.position !== "fixed") for (const parent of ancestors(el)) {
			const style = getComputedStyle(parent);
			if (style.overflowX !== "visible" || style.overflowY !== "visible") {
				const box = parent.getBoundingClientRect();
				if (style.overflowX !== "visible") {
					clipped ||= rect.left < box.left + parent.clientLeft || rect.right > box.left + parent.clientLeft + parent.clientWidth;
					left = Math.max(left, box.left + parent.clientLeft);
					right = Math.min(right, box.left + parent.clientLeft + parent.clientWidth);
				}
				if (style.overflowY !== "visible") {
					clipped ||= rect.top < box.top + parent.clientTop || rect.bottom > box.top + parent.clientTop + parent.clientHeight;
					top = Math.max(top, box.top + parent.clientTop);
					bottom = Math.min(bottom, box.top + parent.clientTop + parent.clientHeight);
				}
			}
			if (style.position === "fixed" || parent.matches(":modal, [popover]")) break;
		}
		if (left >= right || top >= bottom || rect.width <= 0 || rect.height <= 0) return;
		return {
			own,
			rect,
			left,
			top,
			width: right - left,
			height: bottom - top,
			sx,
			sy,
			style,
			clipped
		};
	}
	function wallpaperPane(pool, el, layer) {
		const box = document.createElement("div");
		box.style.cssText = "position:absolute;overflow:hidden;visibility:hidden;transform-origin:0 0";
		layer.append(box);
		const pane = pool.create(el, box);
		for (const { wrap, view, track, map } of [pane.frost, pane.sharp]) {
			wrap.style.cssText = "position:absolute;inset:0 auto 0 0;width:200%;mask-size:50% 100%;mask-repeat:no-repeat";
			view.style.cssText = "position:absolute;inset:0 50% 0 0;overflow:hidden";
			track.replaceChildren();
			track.style.cssText = "position:absolute;will-change:auto;background:transparent no-repeat fixed";
			map.style.cssText = "position:absolute;top:0;left:50%;width:50%;height:100%;max-width:none";
		}
		pane.scrim.style.cssText = "position:absolute;inset:0;transition:none";
		pane.spec.style.cssText = "position:absolute;inset:0;background-size:100% 100%;mix-blend-mode:plus-lighter";
		return pane;
	}
	var Surface = class {
		el;
		options;
		wake;
		pool;
		layer = document.createElement("div");
		canvas;
		pane;
		image;
		failed;
		extra = 0;
		nextExtra;
		followsScroll = true;
		projection;
		usesGl = false;
		geometry = "";
		edges = "";
		painted = "";
		source;
		timer = 0;
		restore = [];
		constructor(el, options, wake, pool) {
			this.el = el;
			this.options = options;
			this.wake = wake;
			this.pool = pool;
			const local = !!el.closest("dialog, [popover]") || (options.local ?? (el.getRootNode() instanceof ShadowRoot || el.matches(".lg-glass")));
			const style = getComputedStyle(el);
			const set = (name, value) => {
				const old = el.style.getPropertyValue(name);
				const priority = el.style.getPropertyPriority(name);
				el.style.setProperty(name, value);
				this.restore.push(() => {
					if (el.style.getPropertyValue(name) === value) el.style.setProperty(name, old, priority);
				});
			};
			if (local) {
				if (style.position === "static") set("position", "relative");
				if (style.isolation !== "isolate") set("isolation", "isolate");
			}
			this.layer.className = "lg-surface";
			this.layer.setAttribute("aria-hidden", "true");
			this.layer.style.cssText = `position:${local ? "absolute" : "fixed"};pointer-events:none;overflow:hidden;isolation:isolate;box-sizing:border-box;`;
			(local ? el : document.body).prepend(this.layer);
			el.dataset.lgSurface = "";
			this.update(options);
		}
		update(options) {
			this.options = options;
			this.failed = void 0;
			if (options.highlight === false) this.el.dataset.lgHighlight = "off";
			else delete this.el.dataset.lgHighlight;
			this.layer.style.zIndex = String(options.zIndex ?? -1);
			this.painted = "";
		}
		clear() {
			this.canvas?.remove();
			this.canvas = this.source = void 0;
			this.painted = "";
		}
		dropPane() {
			if (!this.pane) return;
			this.pool.remove(this.pane);
			this.pane = this.image = this.projection = void 0;
		}
		composite(wall, box, m, radius, blur, tint) {
			const { el, layer, options, pool } = this;
			const { own, rect } = m;
			const local = layer.parentElement === el;
			const src = wall.img.currentSrc || wall.img.src;
			if (!pool || this.failed?.wall === wall && this.failed.src === src && this.failed.dpr === devicePixelRatio) return "composite-unfit";
			this.failed = void 0;
			const crop = compositeWindow(rect, radius);
			const { w, h, x, y } = crop;
			const pane = this.pane ??= wallpaperPane(pool, el, layer);
			const show = () => {
				pane.box.style.visibility = "visible";
				layer.style.backdropFilter = "none";
				layer.style.setProperty("-webkit-backdrop-filter", "none");
			};
			const fail = () => {
				this.failed = {
					wall,
					src,
					dpr: devicePixelRatio
				};
				this.wake();
			};
			const reason = pool.shape(pane, w, h, radius, !!options.compactEdges, (ok) => {
				if (!ok) fail();
				else if (pane.frost.track.style.backgroundImage.startsWith("url(")) show();
			});
			if (reason) return reason;
			const source = wall.sample(void 0, tint, box.width, box.height);
			if (typeof source === "string") return source;
			this.projection = source;
			if (this.image !== source.url) {
				this.image = source.url;
				pane.box.style.visibility = "hidden";
				pane.frost.track.style.backgroundImage = pane.sharp.track.style.backgroundImage = "none";
				source.url.then((url) => {
					if (!pane.alive || this.image !== source.url) return;
					if (!url) return fail();
					pane.frost.track.style.backgroundImage = pane.sharp.track.style.backgroundImage = `url(${url})`;
					if (pane.staticsKey) show();
				});
			}
			const scaled = local && (Math.abs(own.width - el.offsetWidth) > .51 || Math.abs(own.height - el.offsetHeight) > .51);
			this.followsScroll = scaled || !local && m.clipped;
			const px = rect.left + x, py = rect.top + y;
			let inverse = true;
			if (!this.followsScroll) {
				inverse = placeComposite(pane, layer, rect, box, crop, local ? rect.left - own.left - el.clientLeft : rect.left, local ? rect.top - own.top - el.clientTop : rect.top);
				pane.box.style.transform = "none";
				layer.style.clipPath = `inset(0 round ${radius}px)`;
				layer.style.display = "block";
				this.geometry = "";
			} else {
				for (const anim of pane.anims) anim.cancel();
				pane.anims = [];
				pane.box.style.left = `${(px - m.left) / m.sx}px`;
				pane.box.style.top = `${(py - m.top) / m.sy}px`;
				pane.box.style.transform = `scale(${1 / m.sx},${1 / m.sy})`;
			}
			pane.box.style.width = `${w}px`;
			pane.box.style.height = `${h}px`;
			for (const copy of [pane.frost, pane.sharp]) {
				const pad = copy === pane.frost ? Math.ceil(blur * 3) : 0;
				const track = copy.track.style;
				if (this.followsScroll) {
					track.width = `${box.width}px`;
					track.height = `${box.height}px`;
					track.translate = `${box.left - px}px ${box.top - py}px`;
				}
				track.inset = inverse ? "0 auto auto 0" : `${-pad}px`;
				track.backgroundAttachment = inverse ? "scroll" : "fixed";
				track.backgroundSize = `${box.width}px ${box.height}px`;
				track.backgroundPosition = inverse ? "0 0" : `${box.left}px ${box.top}px`;
			}
			pane.frost.track.style.filter = `blur(${blur}px) saturate(180%)`;
			pane.scrim.style.backgroundColor = layer.style.backgroundColor;
			pane.spec.style.display = options.highlight === false ? "none" : "block";
		}
		affectedBy(target) {
			if (typeof this.options.extendTop === "function") return true;
			return this.followsScroll && (!(target instanceof Element) || target === this.el || ancestors(this.el).includes(target));
		}
		needsScroll() {
			const { extendTop } = this.options;
			if (this.followsScroll) return true;
			if (typeof extendTop !== "function") return false;
			const next = Math.max(0, extendTop());
			if (next === this.extra) return false;
			this.nextExtra = next;
			return true;
		}
		retain(wall) {
			const source = this.projection ?? this.source;
			if (source) wall?.retain(source);
		}
		draw(wall, getRenderer, current, vw, vh, box) {
			const { el, layer, options: opts } = this;
			const local = layer.parentElement === el;
			this.followsScroll = true;
			this.usesGl = false;
			this.extra = this.nextExtra ?? Math.max(0, typeof opts.extendTop === "function" ? opts.extendTop() : opts.extendTop ?? 0);
			this.nextExtra = void 0;
			const m = measure(el, opts, vw, vh, local, this.extra);
			if (!m) {
				this.followsScroll = !this.pool;
				this.dropPane();
				this.clear();
				layer.style.display = "none";
				this.geometry = this.edges = "";
				return {
					renderer: "off",
					reason: "not-visible"
				};
			}
			let state = current(el.dataset.lgEngine === "gl");
			const { own, rect, left, top, width, height, sx, sy, style } = m;
			const radius = Math.max(0, Math.min(rect.width / 2, rect.height / 2, (opts.radius ?? (parseFloat(style.borderTopLeftRadius) || 0)) * Math.min(sx, sy)));
			const blur = Math.max(0, Math.min(64, opts.blur ?? (parseFloat(style.getPropertyValue("--lg-blur")) || 14)));
			const tint = typeof opts.tint === "string" ? opts.tint : `rgb(${(opts.tint ?? [
				255,
				255,
				255
			]).join(" ")})`;
			const opacity = Math.max(0, Math.min(1, opts.opacity ?? .38));
			const solid = state.renderer === "solid";
			layer.style.backgroundColor = state.reason === "forced-colors" ? "Canvas" : solid ? tint : `color-mix(in srgb, ${tint} ${opacity * 100}%, transparent)`;
			if (state.renderer === "composite" && wall) {
				const reason = this.composite(wall, box, m, radius, blur, tint);
				if (reason === "composite-unfit" || reason === "composite-budget") {
					state = current(true);
					if (state.renderer === "gl") state.reason = reason;
				} else if (reason) state = {
					renderer: "blur",
					reason
				};
			}
			const ready = state.renderer === "composite" && this.pane?.box.style.visibility === "visible";
			const filter = solid || ready ? "none" : `blur(${blur}px) saturate(180%)`;
			layer.style.backdropFilter = filter;
			layer.style.setProperty("-webkit-backdrop-filter", filter);
			if (state.renderer === "composite" && !this.followsScroll) {
				this.clear();
				return state;
			}
			const x = local ? (left - own.left) / sx - el.clientLeft + el.scrollLeft : left;
			const y = local ? (top - own.top) / sy - el.clientTop + el.scrollTop : top;
			const key = [
				rect.x,
				rect.y,
				rect.width,
				rect.height,
				left,
				top,
				width,
				height,
				radius,
				sx,
				sy,
				x,
				y
			].join();
			if (key !== this.geometry) {
				this.geometry = key;
				layer.style.display = "block";
				layer.style.left = `${x}px`;
				layer.style.top = `${y}px`;
				layer.style.width = `${width / sx}px`;
				layer.style.height = `${height / sy}px`;
				layer.style.clipPath = `inset(${(rect.top - top) / sy}px ${(left + width - rect.right) / sx}px ${(top + height - rect.bottom) / sy}px ${(rect.left - left) / sx}px round ${radius / sx}px / ${radius / sy}px)`;
			}
			if (state.renderer === "composite") {
				this.clear();
				return state;
			}
			this.followsScroll = true;
			this.dropPane();
			this.usesGl = state.renderer === "gl";
			const renderer = state.renderer === "gl" ? getRenderer() : null;
			if (state.renderer === "gl" && (!renderer || renderer.lost)) state = {
				renderer: "blur",
				reason: renderer ? "context-lost" : "webgl-unavailable"
			};
			const margin = 48 + radius;
			const edges = [
				left - box.left,
				top - box.top,
				width,
				height,
				radius,
				box.width,
				box.height,
				Math.max(rect.left - left, -margin),
				Math.max(rect.top - top, -margin),
				Math.min(rect.right - left, width + margin),
				Math.min(rect.bottom - top, height + margin)
			].join();
			const moved = this.edges !== edges;
			this.edges = edges;
			if (state.fade && moved && this.canvas) {
				clearTimeout(this.timer);
				this.timer = window.setTimeout(() => {
					this.timer = 0;
					this.wake();
				}, 140);
			} else if (!state.fade && this.timer) {
				clearTimeout(this.timer);
				this.timer = 0;
			}
			if (state.renderer === "gl" && renderer && wall) {
				if (this.timer && this.canvas) {
					this.canvas.style.opacity = "0";
					if (this.source) wall.retain(this.source);
					return state;
				}
				const source = wall.sample(blur, tint, box.width, box.height);
				if (typeof source === "string") state = {
					renderer: "blur",
					reason: source
				};
				else {
					const paint = `${edges}|${blur}`;
					if (this.source !== source || this.painted !== paint) {
						const [r, g, b, a] = parseColor(tint);
						renderer.beginFrame({
							u: [
								1 / box.width,
								0,
								-box.left / box.width
							],
							v: [
								0,
								1 / box.height,
								-box.top / box.height
							],
							page: [
								0,
								0,
								0,
								1
							],
							scrim: [
								r,
								g,
								b,
								a * opacity
							]
						});
						const bound = renderer.bind(source, blur);
						if (bound === "ok") {
							if (!this.canvas) {
								this.canvas = document.createElement("canvas");
								this.canvas.className = "lg-refract__canvas";
								this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;max-width:none;pointer-events:none";
								layer.append(this.canvas);
							}
							const ratio = Math.min(devicePixelRatio || 1, 2);
							const [w, h] = fitBudget(width * ratio, height * ratio, renderer.maxTex, 4194304);
							if (this.canvas.width !== w) this.canvas.width = w;
							if (this.canvas.height !== h) this.canvas.height = h;
							const scale = w / width;
							const ctx = this.canvas.getContext("2d");
							renderer.copy(ctx, rect, rect.width, rect.height, radius, scale, (left - rect.left) * scale, (top - rect.top) * scale, 1, true, opts.compactEdges, opts.highlight);
							this.source = source;
							this.painted = paint;
						} else state = {
							renderer: "blur",
							reason: bound
						};
					}
				}
			}
			if (state.renderer !== "gl") this.clear();
			if (this.canvas) this.canvas.style.opacity = this.timer ? "0" : "1";
			return state;
		}
		destroy() {
			clearTimeout(this.timer);
			this.dropPane();
			this.layer.remove();
			delete this.el.dataset.lgSurface;
			delete this.el.dataset.lgHighlight;
			this.restore.forEach((restore) => restore());
		}
	};
	function initSurfaces(background, current, pool, emit, activity) {
		const panes = /* @__PURE__ */ new Map();
		const roots = /* @__PURE__ */ new Set();
		let renderer = null;
		let wall = background && new Wallpaper(background, wake);
		let raf = 0;
		const moving = /* @__PURE__ */ new Set();
		const resize = new ResizeObserver(wake);
		const visible = pool ? new IntersectionObserver((entries) => {
			for (const entry of entries) {
				const pane = panes.get(entry.target);
				if (pane) dirty.add(pane);
			}
			schedule();
		}) : null;
		if (pool) resize.observe(document.documentElement);
		const contextChange = () => apply();
		function apply(only) {
			const { clientWidth: vw, clientHeight: vh } = document.documentElement;
			const box = wall?.bounds() ?? new DOMRect(0, 0, vw, vh);
			const unavailable = !wall?.img.complete || !wall.img.naturalWidth || !box.width || !box.height;
			const state = (gl) => {
				const next = current(gl);
				if (unavailable && (next.renderer === "gl" || next.renderer === "composite")) return {
					renderer: "blur",
					reason: "image-unavailable"
				};
				return next;
			};
			let needsGl = false;
			const getRenderer = () => {
				needsGl = true;
				return renderer ??= acquireRenderer(contextChange);
			};
			const changes = [];
			for (const [el, pane] of panes) if (!only || only.has(pane)) changes.push([pane.draw(wall, getRenderer, state, vw, vh, box), el]);
			else {
				pane.retain(wall);
				needsGl ||= pane.usesGl;
			}
			if (!needsGl && renderer) {
				releaseRenderer(contextChange);
				renderer = null;
			}
			wall?.endFrame();
			for (const [next, el] of changes) emit(next, el);
			for (const el of moving) if (!el.isConnected || !el.getAnimations().some((a) => a.playState === "running")) moving.delete(el);
			if (moving.size) wake();
		}
		const dirty = /* @__PURE__ */ new Set();
		const scrolling = /* @__PURE__ */ new Set();
		let all = false;
		function schedule() {
			if (!panes.size || raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				const full = all;
				all = false;
				if (!full) {
					for (const pane of scrolling) if (pane.needsScroll()) dirty.add(pane);
				}
				scrolling.clear();
				if (full || dirty.size) apply(full ? void 0 : dirty);
				dirty.clear();
			});
		}
		function wake() {
			all = true;
			schedule();
		}
		function scroll(event) {
			activity();
			for (const pane of panes.values()) if (pane.affectedBy(event.target)) scrolling.add(pane);
			if (scrolling.size) schedule();
		}
		function motion(event) {
			const target = event.target;
			if (!(target instanceof Element)) return;
			for (const el of panes.keys()) if (target === el || ancestors(el).includes(target)) {
				moving.add(target);
				wake();
				return;
			}
		}
		function listen(root, active) {
			const events = ["transitionrun", "animationstart"];
			if (active) {
				root.addEventListener("scroll", scroll, {
					capture: true,
					passive: true
				});
				for (const event of events) root.addEventListener(event, motion, true);
			} else {
				root.removeEventListener("scroll", scroll, true);
				for (const event of events) root.removeEventListener(event, motion, true);
			}
		}
		const syncRoots = () => syncScrollRoots(roots, panes.keys(), listen);
		window.addEventListener("resize", wake);
		window.addEventListener(EVT.shift, scroll);
		return {
			apply,
			get hasGl() {
				return !!renderer;
			},
			add(el, options) {
				const existing = panes.get(el);
				if (existing && existing.options.local === options.local) existing.update(options);
				else {
					if (existing) scrolling.delete(existing);
					existing?.destroy();
					panes.set(el, new Surface(el, options, wake, pool));
					resize.observe(el);
					visible?.observe(el);
				}
				syncRoots();
				apply();
			},
			remove(el) {
				const pane = panes.get(el);
				if (!pane) return;
				scrolling.delete(pane);
				dirty.delete(pane);
				pane.destroy();
				panes.delete(el);
				moving.delete(el);
				if (!panes.size) moving.clear();
				resize.unobserve(el);
				visible?.unobserve(el);
				syncRoots();
				apply();
			},
			setBackground(options) {
				wall?.destroy();
				wall = new Wallpaper(options, wake);
				apply();
			},
			destroy() {
				for (const pane of panes.values()) pane.destroy();
				panes.clear();
				moving.clear();
				syncRoots();
				resize.disconnect();
				visible?.disconnect();
				cancelAnimationFrame(raf);
				dirty.clear();
				scrolling.clear();
				window.removeEventListener("resize", wake);
				window.removeEventListener(EVT.shift, scroll);
				wall?.destroy();
				releaseRenderer(contextChange);
			}
		};
	}
	// src/svg.ts
	var SVG_NS = "http://www.w3.org/2000/svg";
	/** How far the background copy reaches past the card (px); must exceed the blur radius. */
	var MIRROR_MARGIN = 40;
	/** Resource budgets; exceeding them falls back to CSS frosted glass. */
	var MAX_SVG_DIM = 2048;
	var MAX_SVG_AREA = 25e5;
	var MAX_BLUR_PX = 64;
	var MAX_CARDS = 64;
	var entries = /* @__PURE__ */ new WeakMap();
	var defs = null;
	var seq = 0;
	function ensureDefs() {
		if (defs?.isConnected) return defs;
		defs = document.createElementNS(SVG_NS, "svg");
		defs.setAttribute("width", "0");
		defs.setAttribute("height", "0");
		defs.setAttribute("aria-hidden", "true");
		defs.setAttribute("focusable", "false");
		defs.classList.add("lg-defs");
		document.body.append(defs);
		return defs;
	}
	function el(tag, attrs) {
		const node = document.createElementNS(SVG_NS, tag);
		for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
		return node;
	}
	/**
	* Assemble the pieces into one displacement filter. The filter region is the card plus inset px
	* on each side. Chromium's backdrop-filter only takes objectBoundingBox units; SVG elements take px.
	*/
	function buildFilter(maps, w, h, inset, radius, units, blur) {
		const r = MAP_RADII.reduce((a, b) => Math.abs(b - radius) < Math.abs(a - radius) ? b : a);
		const c = Math.max(r, 48);
		const boxW = w + inset * 2;
		const boxH = h + inset * 2;
		const sx = units === "box" ? 1 / boxW : 1;
		const sy = units === "box" ? 1 / boxH : 1;
		const pieces = [
			[
				"tl",
				0,
				0,
				c,
				c
			],
			[
				"tr",
				w - c,
				0,
				c,
				c
			],
			[
				"bl",
				0,
				h - c,
				c,
				c
			],
			[
				"br",
				w - c,
				h - c,
				c,
				c
			],
			[
				"t",
				c,
				0,
				w - 2 * c,
				c
			],
			[
				"b",
				c,
				h - c,
				w - 2 * c,
				c
			],
			[
				"l",
				0,
				c,
				c,
				h - 2 * c
			],
			[
				"r",
				w - c,
				c,
				c,
				h - 2 * c
			]
		];
		const filter = el("filter", {
			id: `lg-refract-${++seq}`,
			"color-interpolation-filters": "sRGB"
		});
		const region = units === "box" ? {
			x: 0,
			y: 0,
			width: "100%",
			height: "100%",
			primitiveUnits: "objectBoundingBox"
		} : {
			filterUnits: "userSpaceOnUse",
			x: 0,
			y: 0,
			width: boxW,
			height: boxH
		};
		for (const [k, v] of Object.entries(region)) filter.setAttribute(k, String(v));
		filter.append(el("feFlood", {
			"flood-color": "rgb(128,128,128)",
			result: "base",
			x: 0,
			y: 0,
			width: boxW * sx,
			height: boxH * sy
		}));
		const merge = el("feMerge", { result: "map" });
		merge.append(el("feMergeNode", { in: "base" }));
		for (const [name, x, y, pw, ph] of pieces) {
			filter.append(el("feImage", {
				href: `${maps}r${r}-${name}.png`,
				x: (x + inset) * sx,
				y: (y + inset) * sy,
				width: pw * sx,
				height: ph * sy,
				preserveAspectRatio: "none",
				result: name
			}));
			merge.append(el("feMergeNode", { in: name }));
		}
		filter.append(merge);
		const scale = units === "box" ? 128 / boxW : 128;
		let src = "SourceGraphic";
		if (units === "px" && blur > 0) {
			filter.append(el("feGaussianBlur", {
				in: src,
				stdDeviation: blur,
				edgeMode: "duplicate",
				result: "frosted"
			}));
			src = "frosted";
		}
		filter.append(el("feDisplacementMap", {
			in: src,
			in2: "map",
			scale,
			xChannelSelector: "R",
			yChannelSelector: "G"
		}));
		return filter;
	}
	function createMirror(card) {
		const box = document.createElement("div");
		box.className = "lg-refract";
		box.setAttribute("aria-hidden", "true");
		const svg = el("svg", { focusable: "false" });
		svg.classList.add("lg-refract__box");
		const layer = el("g", {});
		const view = el("g", {});
		const page = el("rect", {
			x: 0,
			y: 0
		});
		page.classList.add("lg-refract__page");
		const img = el("image", { preserveAspectRatio: "xMidYMid slice" });
		img.classList.add("lg-refract__img");
		const scrim = el("rect", {
			x: 0,
			y: 0
		});
		scrim.classList.add("lg-refract__scrim");
		view.append(page, img, scrim);
		layer.append(view);
		svg.append(layer);
		box.append(svg);
		card.prepend(box);
		return {
			svg,
			layer,
			view,
			page,
			img,
			scrim
		};
	}
	/** The copy uses the background's image, with its drift lined up. */
	function syncImage(bgImg, mirror) {
		const src = bgImg.currentSrc || bgImg.src;
		if (!src) return;
		mirror.img.classList.toggle("is-loaded", bgImg.classList.contains("is-loaded"));
		applySvgImagePolicy(mirror.img, bgImg, src);
		if (mirror.img.getAttribute("href") !== src) {
			mirror.img.addEventListener("load", () => syncDrift(bgImg, mirror.img), { once: true });
			mirror.img.setAttribute("href", src);
		}
		syncDrift(bgImg, mirror.img);
	}
	function placeMirror(card, mirror) {
		const rect = card.getBoundingClientRect();
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		for (const node of [mirror.page, mirror.scrim]) {
			node.setAttribute("width", String(vw));
			node.setAttribute("height", String(vh));
		}
		mirror.img.setAttribute("x", String(vw * -.04));
		mirror.img.setAttribute("y", String(vh * -.04));
		mirror.img.setAttribute("width", String(vw * 1.08));
		mirror.img.setAttribute("height", String(vh * 1.08));
		mirror.view.setAttribute("transform", `translate(${MIRROR_MARGIN - rect.left} ${MIRROR_MARGIN - rect.top})`);
	}
	function initSvg(bg, maps, mode, targets, wanted) {
		let destroyed = false;
		const active = /* @__PURE__ */ new Set();
		const clear = (card) => {
			delete card.dataset.refractReady;
		};
		const teardownCard = (card) => {
			const entry = entries.get(card);
			entry?.filter?.remove();
			if (defs && !defs.childElementCount) defs.remove();
			entry?.mirror?.svg.parentElement?.remove();
			card.style.removeProperty("--lg-refract");
			entries.delete(card);
			active.delete(card);
			clear(card);
		};
		const update = (card) => {
			if (destroyed || !targets.has(card)) return;
			const w = Math.round(card.offsetWidth);
			const h = Math.round(card.offsetHeight);
			if (w < 80 || h < 80 || w > MAX_SVG_DIM || h > MAX_SVG_DIM || w * h > MAX_SVG_AREA) {
				teardownCard(card);
				return;
			}
			if (!active.has(card) && active.size >= MAX_CARDS) return;
			active.add(card);
			const style = getComputedStyle(card);
			const radius = parseFloat(style.borderTopLeftRadius) || 0;
			const rawBlur = parseFloat(style.getPropertyValue("--lg-blur")) || 0;
			const blur = Math.min(Math.max(rawBlur, 0), MAX_BLUR_PX);
			let entry = entries.get(card);
			const fresh = !entry;
			if (!entry) {
				entry = { key: "" };
				if (mode === "mirror") entry.mirror = createMirror(card);
				entries.set(card, entry);
			}
			const key = `${w}x${h}r${radius}b${blur}`;
			if (entry.key !== key) {
				entry.key = key;
				const inset = mode === "mirror" ? MIRROR_MARGIN : 0;
				const filter = buildFilter(maps, w, h, inset, radius, mode === "mirror" ? "px" : "box", blur);
				ensureDefs().append(filter);
				if (entry.mirror) {
					entry.mirror.svg.setAttribute("width", String(w + inset * 2));
					entry.mirror.svg.setAttribute("height", String(h + inset * 2));
					entry.mirror.layer.setAttribute("filter", `url(#${filter.id})`);
				} else card.style.setProperty("--lg-refract", `url(#${filter.id})`);
				entry.filter?.remove();
				entry.filter = filter;
			}
			if (entry.mirror) placeMirror(card, entry.mirror);
			card.dataset.refractReady = "";
			if (fresh && entry.mirror) syncImage(bg.img, entry.mirror);
		};
		let pending = /* @__PURE__ */ new Set();
		let raf = 0;
		const flush = () => {
			raf = 0;
			if (destroyed) return;
			const vw = window.innerWidth;
			const vh = window.innerHeight;
			const items = [];
			for (const card of pending) {
				if (!targets.has(card)) continue;
				const w = Math.round(card.offsetWidth);
				const h = Math.round(card.offsetHeight);
				const style = getComputedStyle(card);
				const radius = parseFloat(style.borderTopLeftRadius) || 0;
				const rawBlur = parseFloat(style.getPropertyValue("--lg-blur")) || 0;
				items.push([
					card,
					w,
					h,
					radius,
					Math.min(Math.max(rawBlur, 0), MAX_BLUR_PX),
					card.getBoundingClientRect()
				]);
			}
			pending = /* @__PURE__ */ new Set();
			for (const [card, w, h, radius, blur, rect] of items) {
				if (w < 80 || h < 80 || w > MAX_SVG_DIM || h > MAX_SVG_DIM || w * h > MAX_SVG_AREA) {
					teardownCard(card);
					continue;
				}
				if (!active.has(card) && active.size >= MAX_CARDS) continue;
				active.add(card);
				let entry = entries.get(card);
				const fresh = !entry;
				if (!entry) {
					entry = { key: "" };
					if (mode === "mirror") entry.mirror = createMirror(card);
					entries.set(card, entry);
				}
				const key = `${w}x${h}r${radius}b${blur}`;
				if (entry.key !== key) {
					entry.key = key;
					const inset = mode === "mirror" ? MIRROR_MARGIN : 0;
					const filter = buildFilter(maps, w, h, inset, radius, mode === "mirror" ? "px" : "box", blur);
					ensureDefs().append(filter);
					if (entry.mirror) {
						entry.mirror.svg.setAttribute("width", String(w + inset * 2));
						entry.mirror.svg.setAttribute("height", String(h + inset * 2));
						entry.mirror.layer.setAttribute("filter", `url(#${filter.id})`);
					} else card.style.setProperty("--lg-refract", `url(#${filter.id})`);
					entry.filter?.remove();
					entry.filter = filter;
				}
				if (entry.mirror) {
					for (const node of [entry.mirror.page, entry.mirror.scrim]) {
						node.setAttribute("width", String(vw));
						node.setAttribute("height", String(vh));
					}
					entry.mirror.img.setAttribute("x", String(vw * -.04));
					entry.mirror.img.setAttribute("y", String(vh * -.04));
					entry.mirror.img.setAttribute("width", String(vw * 1.08));
					entry.mirror.img.setAttribute("height", String(vh * 1.08));
					entry.mirror.view.setAttribute("transform", `translate(${MIRROR_MARGIN - rect.left} ${MIRROR_MARGIN - rect.top})`);
				}
				card.dataset.refractReady = "";
				if (fresh && entry.mirror) syncImage(bg.img, entry.mirror);
			}
		};
		const schedule = (cards) => {
			if (destroyed || !wanted.matches) return;
			for (const card of cards) pending.add(card);
			if (!raf) raf = requestAnimationFrame(flush);
		};
		const observer = new ResizeObserver((records) => {
			if (destroyed || !wanted.matches) return;
			for (const r of records) update(r.target);
		});
		const onScheduleAll = () => schedule(targets);
		const onAnimEnd = (e) => {
			const card = e.target instanceof HTMLElement ? e.target : null;
			if (card && targets.has(card)) schedule([card]);
		};
		const onBackground = () => {
			for (const card of targets) {
				const mirror = entries.get(card)?.mirror;
				if (mirror) syncImage(bg.img, mirror);
			}
		};
		if (mode === "mirror") {
			window.addEventListener("scroll", onScheduleAll, { passive: true });
			window.addEventListener("lg:shift", onScheduleAll);
			window.addEventListener("resize", onScheduleAll, { passive: true });
			document.addEventListener("animationend", onAnimEnd);
			document.addEventListener("lg:background", onBackground);
		}
		return {
			apply() {
				if (destroyed) return;
				if (wanted.matches) for (const card of targets) observer.observe(card);
				else {
					observer.disconnect();
					targets.forEach(clear);
				}
			},
			add(card) {
				if (destroyed) return;
				targets.add(card);
				if (wanted.matches) observer.observe(card);
			},
			remove(card) {
				targets.delete(card);
				pending.delete(card);
				observer.unobserve(card);
				teardownCard(card);
			},
			invalidate() {
				schedule(targets);
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				cancelAnimationFrame(raf);
				raf = 0;
				pending.clear();
				observer.disconnect();
				if (mode === "mirror") {
					window.removeEventListener("scroll", onScheduleAll);
					window.removeEventListener("lg:shift", onScheduleAll);
					window.removeEventListener("resize", onScheduleAll);
					document.removeEventListener("animationend", onAnimEnd);
					document.removeEventListener("lg:background", onBackground);
				}
				for (const card of [...targets, ...active]) teardownCard(card);
				targets.clear();
			}
		};
	}
	// src/components.css?raw
	var components_default = "/*\n * @tw527e/liquid-glass/components.css — optional standard components built on .lg-glass.\n *\n * Every component follows the library's optical & pointer contracts:\n * - Uniform corner radii and no border-radius transitions on refracting cards.\n * - Small controls (buttons, pills, fields) omit data-lg-refract so the 48px refraction band\n *   does not crowd their interior.\n */\n\n:where(:root) {\n  --lg-text: #14161c;\n  --lg-text-muted: rgb(20 22 28 / 0.72);\n  --lg-inner: rgb(255 255 255 / 0.42);\n  --lg-inner-hover: rgb(255 255 255 / 0.62);\n  --lg-focus: #9c3f14;\n  --lg-card-radius: 28px;\n  --lg-tile-radius: 22px;\n  --lg-btn-radius: 14px;\n}\n\n@media (prefers-color-scheme: dark) {\n  :where(:root:not([data-theme=\"light\"])) {\n    --lg-text: #f5f2ee;\n    --lg-text-muted: rgb(245 242 238 / 0.76);\n    --lg-inner: rgb(255 255 255 / 0.08);\n    --lg-inner-hover: rgb(255 255 255 / 0.15);\n    --lg-focus: #ffb27d;\n  }\n}\n\n:where(:root[data-theme=\"dark\"]) {\n  --lg-text: #f5f2ee;\n  --lg-text-muted: rgb(245 242 238 / 0.76);\n  --lg-inner: rgb(255 255 255 / 0.08);\n  --lg-inner-hover: rgb(255 255 255 / 0.15);\n  --lg-focus: #ffb27d;\n}\n\n/* Standard content card: uniform 28px radius, safe for data-lg-refract */\n.lg-card {\n  border-radius: var(--lg-card-radius);\n  padding: 26px 28px;\n  color: var(--lg-text);\n  box-sizing: border-box;\n}\n\n/* Interactive tile: pairs with data-lg-cursor=\"lift\" (optional data-lg-refract if >= 80x80px) */\n.lg-tile {\n  display: block;\n  border-radius: var(--lg-tile-radius);\n  padding: 20px 22px;\n  color: var(--lg-text);\n  text-decoration: none;\n  box-sizing: border-box;\n  transition: box-shadow 0.25s var(--lg-ease);\n}\n\n/* Buttons and pills: keep without data-lg-refract; pairs with highlight cursor */\n.lg-btn,\n.lg-pill {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 8px;\n  border: 0;\n  color: var(--lg-text);\n  font: inherit;\n  font-weight: 600;\n  text-decoration: none;\n  cursor: pointer;\n  user-select: none;\n  box-sizing: border-box;\n  transition: background-color 0.2s var(--lg-ease);\n}\n\n.lg-btn {\n  border-radius: var(--lg-btn-radius);\n  padding: 10px 18px;\n}\n\n.lg-pill {\n  border-radius: 999px;\n  padding: 8px 18px;\n}\n\n.lg-btn:focus-visible,\n.lg-pill:focus-visible,\n.lg-tile:focus-visible,\n.lg-field:focus-visible {\n  outline: 2px solid var(--lg-focus);\n  outline-offset: 3px;\n}\n\n/* Navigation / floating toolbar */\n.lg-bar {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  padding: 10px 16px;\n  border-radius: 999px;\n  color: var(--lg-text);\n  box-sizing: border-box;\n}\n\n/* Recessed input field: pairs with text beam cursor */\n.lg-field {\n  width: 100%;\n  padding: 10px 14px;\n  border-radius: var(--lg-btn-radius);\n  border: 1px solid var(--lg-edge-dim);\n  background: var(--lg-inner);\n  color: var(--lg-text);\n  font: inherit;\n  box-sizing: border-box;\n  transition: background-color 0.2s var(--lg-ease), border-color 0.2s var(--lg-ease);\n}\n\n.lg-field::placeholder {\n  color: var(--lg-text-muted);\n}\n\n.lg-field:focus {\n  background: var(--lg-inner-hover);\n  border-color: var(--lg-edge);\n}\n";
	// src/liquid-glass.css?raw
	var liquid_glass_default = "/*\n * @tw527e/liquid-glass — the styles every path needs.\n *\n * Tokens are set on :where(:root) so a site overrides them with any selector. Light and dark\n * follow prefers-color-scheme, with <html data-theme=\"light|dark\"> forcing either.\n */\n\n/*\n * The light's position inside each card (light.ts writes it on every .lg-glass).\n * Not inherited: a change restyles the card alone, not everything inside it.\n */\n@property --mx {\n  syntax: \"<length-percentage>\";\n  inherits: false;\n  initial-value: 30%;\n}\n\n@property --my {\n  syntax: \"<length-percentage>\";\n  inherits: false;\n  initial-value: 12%;\n}\n\n:where(:root) {\n  --lg-page: #dfe7f2;\n  --lg-scrim: rgb(255 255 255 / 0.06);\n  --lg-glass: rgb(255 255 255 / 0.38);\n  --lg-glass-clear: rgb(255 255 255 / 0.24);\n  /* The glass colours above as backdrop filters (mix with white m: contrast((1-m)/(1+m))\n     brightness(1+m)), for the far cards' stand-in blur in gl.ts, which may show unpainted */\n  --lg-glass-tone: contrast(0.449) brightness(1.38);\n  --lg-glass-clear-tone: contrast(0.613) brightness(1.24);\n  --lg-glass-solid: #f5f6f9;\n  --lg-edge: rgb(255 255 255 / 0.85);\n  --lg-edge-dim: rgb(255 255 255 / 0.4);\n  --lg-rim: rgb(255 255 255 / 1);\n  --lg-sheen: rgb(255 255 255 / 0.32);\n  --lg-shadow: 0 14px 44px rgb(20 40 80 / 0.16);\n  /* Tint for .lg-glass--tint, and how much of it. Give the colour about the glass's own alpha,\n     or the tinted card turns more opaque than the rest. */\n  --lg-tint: rgb(156 63 20 / 0.4);\n  --lg-tint-amount: 30%;\n  --lg-ease: cubic-bezier(0.2, 0.8, 0.2, 1);\n  /* Magnetic pointer tokens (cursor.ts) */\n  --lg-cursor-z: 9999;\n  --lg-pointer: rgb(255 255 255 / 0.12);\n  --lg-pointer-dot: rgb(92 96 108 / 0.42);\n  --lg-pointer-dot-ring: rgb(255 255 255 / 0.65);\n  --lg-pointer-snap: rgb(20 22 28 / 0.12);\n  --lg-pointer-wide: rgb(20 22 28 / 0.05);\n  --lg-pointer-lift: rgb(255 255 255 / 0.14);\n  --lg-pointer-beam: rgb(20 22 28 / 0.62);\n  --lg-pointer-edge: rgb(255 255 255 / 0.16);\n  --lg-pointer-snap-edge: rgb(255 255 255 / 0.58);\n}\n\n@media (prefers-color-scheme: dark) {\n  :where(:root:not([data-theme=\"light\"])) {\n    --lg-page: #11131b;\n    --lg-scrim: rgb(5 6 12 / 0.3);\n    --lg-glass: rgb(18 18 26 / 0.4);\n    --lg-glass-clear: rgb(18 18 26 / 0.28);\n    --lg-glass-tone: brightness(0.62);\n    --lg-glass-clear-tone: brightness(0.74);\n    --lg-glass-solid: #1b1c24;\n    --lg-edge: rgb(255 255 255 / 0.3);\n    --lg-edge-dim: rgb(255 255 255 / 0.08);\n    --lg-rim: rgb(255 255 255 / 0.65);\n    --lg-sheen: rgb(255 255 255 / 0.1);\n    --lg-shadow: 0 14px 44px rgb(0 0 0 / 0.4);\n    --lg-pointer-dot: rgb(235 238 248 / 0.44);\n    --lg-pointer-dot-ring: rgb(12 14 20 / 0.42);\n    --lg-pointer-snap: rgb(255 255 255 / 0.18);\n    --lg-pointer-wide: rgb(255 255 255 / 0.07);\n    --lg-pointer-lift: rgb(255 255 255 / 0.1);\n    --lg-pointer-beam: rgb(245 242 238 / 0.72);\n    --lg-pointer-snap-edge: rgb(255 255 255 / 0.36);\n  }\n}\n\n:where(:root[data-theme=\"dark\"]) {\n  --lg-page: #11131b;\n  --lg-scrim: rgb(5 6 12 / 0.3);\n  --lg-glass: rgb(18 18 26 / 0.4);\n  --lg-glass-clear: rgb(18 18 26 / 0.28);\n  --lg-glass-tone: brightness(0.62);\n  --lg-glass-clear-tone: brightness(0.74);\n  --lg-glass-solid: #1b1c24;\n  --lg-edge: rgb(255 255 255 / 0.3);\n  --lg-edge-dim: rgb(255 255 255 / 0.08);\n  --lg-rim: rgb(255 255 255 / 0.65);\n  --lg-sheen: rgb(255 255 255 / 0.1);\n  --lg-shadow: 0 14px 44px rgb(0 0 0 / 0.4);\n  --lg-pointer-dot: rgb(235 238 248 / 0.44);\n  --lg-pointer-dot-ring: rgb(12 14 20 / 0.42);\n  --lg-pointer-snap: rgb(255 255 255 / 0.18);\n  --lg-pointer-wide: rgb(255 255 255 / 0.07);\n  --lg-pointer-lift: rgb(255 255 255 / 0.1);\n  --lg-pointer-beam: rgb(245 242 238 / 0.72);\n  --lg-pointer-snap-edge: rgb(255 255 255 / 0.36);\n}\n\n/* The browser's bounce is replaced by overscroll.ts, whose offset the glass can follow */\nhtml.lg-overscroll,\nhtml.lg-overscroll body {\n  overscroll-behavior-y: none;\n}\n\n/* ---------- Background ---------- */\n\n/*\n * Safari 26 draws its floating address bar over the page:\n * - a fixed element pinned with bottom: 0 sits above the bar, leaving nothing behind it, so the\n *   height is 100lvh (the bar collapsed) and the background reaches under the bar;\n * - Safari fills the bar with a pinned fixed element's own background colour, so .lg-bg stays\n *   transparent and the colour lives on ::before (which Safari ignores).\n */\n.lg-bg {\n  position: fixed;\n  top: 0;\n  left: 0;\n  right: 0;\n  height: 100vh;\n  height: 100lvh;\n  z-index: -1;\n  overflow: hidden;\n}\n\n/* What shows before the image arrives, or if every image fails */\n.lg-bg::before {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  background: var(--lg-page);\n}\n\n.lg-bg__img {\n  position: absolute;\n  inset: -4%;\n  width: 108%;\n  height: 108%;\n  object-fit: cover;\n  opacity: 0;\n  transition: opacity 0.8s var(--lg-ease);\n  /*\n   * A slow drift keeps the refraction alive. Every move re-renders the glass, so it moves three\n   * times a second (150 steps over 50s), under a pixel each time: just as smooth, a fraction of\n   * the work. The copies inside the glass use the same animation to stay aligned.\n   */\n  animation: lg-drift 50s steps(150) infinite alternate;\n  will-change: transform;\n}\n\n.lg-bg__img.is-loaded {\n  opacity: 1;\n}\n\n.lg-bg__scrim {\n  position: absolute;\n  inset: 0;\n  background: var(--lg-scrim);\n  transition: opacity 0.5s var(--lg-ease);\n}\n\n@keyframes lg-drift {\n  from {\n    transform: scale(1.02) translate3d(-1.2%, -0.6%, 0);\n  }\n  to {\n    transform: scale(1.09) translate3d(1.2%, 0.9%, 0);\n  }\n}\n\n/* ---------- Glass ---------- */\n\n.lg-glass {\n  --lg-blur: 14px;\n  position: relative;\n  isolation: isolate;\n  background-color: var(--lg-glass);\n  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(180%);\n  backdrop-filter: blur(var(--lg-blur)) saturate(180%);\n  box-shadow:\n    var(--lg-shadow),\n    inset 0 1px 0 var(--lg-edge),\n    inset 0 -1px 0 var(--lg-edge-dim);\n}\n\n/* Clear glass: a light blur, so the background and the refraction show */\n.lg-glass--clear {\n  --lg-blur: 4px;\n  background-color: var(--lg-glass-clear);\n}\n\n/* Tinted glass. It covers the refracting rim too: the rim sits under the card colour. */\n.lg-glass--tint {\n  --lg-tint-base: var(--lg-glass);\n  background-color: color-mix(in srgb, var(--lg-tint-base), var(--lg-tint) var(--lg-tint-amount));\n}\n\n.lg-glass--clear.lg-glass--tint {\n  --lg-tint-base: var(--lg-glass-clear);\n}\n\n/* The highlights live on ::before / ::after and take the light's position from the card */\n.lg-glass::before,\n.lg-glass::after {\n  --mx: inherit;\n  --my: inherit;\n}\n\n/* Rim highlight: a bright edge following the light, over a stroke lit from above */\n.lg-glass::before {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  z-index: 1;\n  border-radius: inherit;\n  padding: 1.5px;\n  pointer-events: none;\n  background:\n    radial-gradient(260px circle at var(--mx) var(--my), var(--lg-rim), transparent 70%),\n    linear-gradient(160deg, var(--lg-edge), var(--lg-edge-dim) 38%, var(--lg-edge-dim) 62%, var(--lg-edge));\n  -webkit-mask:\n    linear-gradient(#000 0 0) content-box,\n    linear-gradient(#000 0 0);\n  -webkit-mask-composite: xor;\n  mask:\n    linear-gradient(#000 0 0) content-box exclude,\n    linear-gradient(#000 0 0);\n}\n\n/* Surface sheen */\n.lg-glass::after {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  z-index: -1;\n  border-radius: inherit;\n  pointer-events: none;\n  background: radial-gradient(520px circle at var(--mx) var(--my), var(--lg-sheen), transparent 65%);\n}\n\n/* ---------- Refraction (data-refract-ready is set once a card's layers exist) ---------- */\n\n/* SVG fallback, Chromium: backdrop-filter references the filter */\n.lg-glass[data-lg-path=\"backdrop\"][data-refract-ready] {\n  -webkit-backdrop-filter: var(--lg-refract) blur(var(--lg-blur)) saturate(180%);\n  backdrop-filter: var(--lg-refract) blur(var(--lg-blur)) saturate(180%);\n}\n\n/* Every other path draws the card's own glass: no backdrop-filter */\n.lg-glass:not([data-lg-path=\"backdrop\"])[data-refract-ready] {\n  -webkit-backdrop-filter: none;\n  backdrop-filter: none;\n}\n\n.lg-refract {\n  display: none;\n  position: absolute;\n  inset: 0;\n  z-index: -2;\n  overflow: hidden;\n  border-radius: inherit;\n  pointer-events: none;\n  /* The copy covers the card's own colour, so it is laid over the copy again */\n  background-color: inherit;\n  /* A layer of its own: text, buttons and the cursor repainting never re-run the filter in Safari */\n  will-change: transform;\n}\n\n.lg-refract::after {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  background-color: inherit;\n}\n\n.lg-glass[data-refract-ready] > .lg-refract {\n  display: block;\n}\n\n/* gl.ts: a card more than a screen away has no glass layers of its own. The browser's backdrop\n   blur stands in, should the card scroll in before the script catches up (a busy main thread).\n   Then the card's own colour has often not been painted yet either, so the blur carries it. */\n.lg-glass[data-refract-ready][data-lg-far] > .lg-refract {\n  display: none;\n}\n\n.lg-glass:not([data-lg-path=\"backdrop\"])[data-refract-ready][data-lg-far] {\n  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(180%) var(--lg-glass-tone);\n  backdrop-filter: blur(var(--lg-blur)) saturate(180%) var(--lg-glass-tone);\n}\n\n.lg-glass--clear:not([data-lg-path=\"backdrop\"])[data-refract-ready][data-lg-far] {\n  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(180%) var(--lg-glass-clear-tone);\n  backdrop-filter: blur(var(--lg-blur)) saturate(180%) var(--lg-glass-clear-tone);\n}\n\n/* gl.ts puts a position: fixed frost inside; will-change: transform would pin it to this box */\n.lg-refract--gl {\n  will-change: auto;\n}\n\n\n/* WebGL rim canvas: full width; gl.ts sets top and height to the rows near the viewport */\n.lg-refract__canvas {\n  position: absolute;\n  top: 0;\n  left: 0;\n  width: 100%;\n  height: 100%;\n  transition: opacity 0.3s var(--lg-ease);\n}\n\n/* Where frames drop (or with fadeOnScroll) the rim fades out while scrolling (gl.ts) */\n.lg-refract[data-lg-moving]:not([data-opaque]) > .lg-refract__canvas {\n  opacity: 0;\n  transition-duration: 0.12s;\n}\n\n/* Pre-blurred background. gl.ts gives it the size of .lg-bg and shifts it onto the background,\n   in the same frame as the rim canvas; image and drift are exactly as .lg-bg */\n.lg-frost {\n  position: absolute;\n  top: 0;\n  left: 0;\n  overflow: hidden;\n}\n\n/* The copy fades in with the background, on a wrapper: Safari never paints a will-change image\n   layer that starts at opacity 0 when a transition then fades it in (the frost stayed dark). */\n.lg-frost__fade {\n  position: absolute;\n  inset: 0;\n  overflow: hidden;\n  opacity: 0;\n  transition: opacity 0.8s var(--lg-ease);\n}\n\n.lg-frost__fade.is-loaded {\n  opacity: 1;\n}\n\n.lg-frost__img {\n  position: absolute;\n  inset: -4%;\n  width: 108%;\n  height: 108%;\n  object-fit: cover;\n  animation: lg-drift 50s steps(150) infinite alternate;\n  will-change: transform;\n}\n\n/* gl.ts: the frost's one composited layer, sized and drifted by script (see Pane) */\n.lg-frost__drift {\n  position: absolute;\n  overflow: hidden;\n  will-change: transform;\n}\n\n/* gl.ts: the image inside it, placed by script, not animated itself */\n.lg-frost__still {\n  position: absolute;\n  max-width: none;\n  object-fit: cover;\n}\n\n/* gl.ts: tells whether position: fixed is relative to the viewport here */\n.lg-frost__probe {\n  position: fixed;\n  top: 0;\n  left: 0;\n  width: 0;\n  height: 0;\n}\n\n.lg-frost__scrim {\n  position: absolute;\n  inset: 0;\n}\n\n/* Compositor glass (composite.ts). Each layer is twice the card's width: the card on the left,\n   the displacement map on the right, where the filter's feOffset picks it up. The box clips\n   the right half away. */\n.lg-cg__layer {\n  position: absolute;\n  top: 0;\n  left: 0;\n  bottom: 0;\n  width: 200%;\n}\n\n.lg-cg__view {\n  position: absolute;\n  top: 0;\n  left: 0;\n  bottom: 0;\n  width: 50%;\n  overflow: hidden;\n}\n\n/* A copy of the background at its own size; a scroll-driven animation holds it in place */\n.lg-cg__track {\n  position: absolute;\n  top: 0;\n  left: 0;\n  overflow: hidden;\n  background-color: var(--lg-page);\n  will-change: transform;\n}\n\n.lg-cg__map {\n  position: absolute;\n  top: 0;\n  left: 50%;\n  width: 50%;\n  height: 100%;\n}\n\n.lg-cg__map:not([src]) {\n  display: none;\n}\n\n/* The sharp copy only shows in the band (mask drawn by composite.ts) */\n.lg-cg__sharp {\n  -webkit-mask-size: 50% 100%;\n  mask-size: 50% 100%;\n  -webkit-mask-repeat: no-repeat;\n  mask-repeat: no-repeat;\n}\n\n.lg-cg__scrim {\n  position: absolute;\n  inset: 0;\n  background: var(--lg-scrim);\n  transition: opacity 0.5s var(--lg-ease);\n}\n\n.lg-cg__spec {\n  position: absolute;\n  inset: 0;\n  background-size: 100% 100%;\n  mix-blend-mode: plus-lighter;\n}\n\n/* A margin larger than the card, so the blurred edge falls where it is clipped. Blur and\n   refraction happen in the SVG filter; this only saturates */\n.lg-refract__box {\n  position: absolute;\n  top: -40px;\n  left: -40px;\n  overflow: hidden;\n  filter: saturate(180%);\n}\n\n.lg-refract__page {\n  fill: var(--lg-page);\n}\n\n.lg-refract__img {\n  opacity: 0;\n  transition: opacity 0.8s var(--lg-ease);\n  /* Percentages relative to the image's own box and centre, as .lg-bg__img */\n  transform-box: fill-box;\n  transform-origin: center;\n  animation: lg-drift 50s steps(150) infinite alternate;\n}\n\n.lg-refract__img.is-loaded {\n  opacity: 1;\n}\n\n.lg-refract__scrim {\n  fill: var(--lg-scrim);\n}\n\n/* Lite mode (perf.ts): back to plain frosted glass underneath first, then fade the copy out,\n   so nothing flashes */\n.lg-glass[data-lg-lite][data-refract-ready] {\n  -webkit-backdrop-filter: blur(var(--lg-blur)) saturate(180%);\n  backdrop-filter: blur(var(--lg-blur)) saturate(180%);\n}\n\n.lg-glass[data-lg-lite] > .lg-refract {\n  opacity: 0;\n  visibility: hidden;\n  transition:\n    opacity 0.6s var(--lg-ease),\n    visibility 0s 0.6s;\n}\n\n/* Phones: frosted glass throughout */\n@media (max-width: 959px) {\n  .lg-glass--clear {\n    --lg-blur: 12px;\n    background-color: var(--lg-glass);\n  }\n\n  .lg-glass--clear.lg-glass--tint {\n    --lg-tint-base: var(--lg-glass);\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .lg-surface > .lg-refract__canvas {\n    transition: none;\n  }\n\n  .lg-bg__img,\n  .lg-frost__img,\n  .lg-refract__img {\n    animation: none;\n  }\n}\n\n/* Configured surfaces carry their own fallback inside the host or under it. */\n.lg-glass[data-lg-surface] {\n  background-color: transparent;\n  -webkit-backdrop-filter: none;\n  backdrop-filter: none;\n}\n\n.lg-glass[data-lg-highlight=\"off\"]::before,\n.lg-glass[data-lg-highlight=\"off\"]::after,\n[data-lg-moving] > .lg-refract > .lg-cg__sharp,\n[data-lg-moving] > .lg-refract > .lg-cg__spec {\n  opacity: 0;\n}\n\n@media (prefers-reduced-transparency: reduce) {\n  .lg-glass:not([data-lg-reduced=\"ignore\"]):not([data-lg-surface]) {\n    background-color: var(--lg-glass-solid);\n    -webkit-backdrop-filter: none;\n    backdrop-filter: none;\n  }\n\n  .lg-glass:not([data-lg-reduced=\"ignore\"])::after,\n  .lg-glass:not([data-lg-reduced=\"ignore\"]) > .lg-refract {\n    display: none !important;\n  }\n}\n\n@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {\n  .lg-glass:not([data-lg-surface]) {\n    background-color: var(--lg-glass-solid);\n  }\n}\n\n@media (forced-colors: active) {\n  .lg-glass:not([data-lg-surface]) {\n    background-color: Canvas;\n    -webkit-backdrop-filter: none;\n    backdrop-filter: none;\n  }\n\n  .lg-glass::after,\n  .lg-glass > .lg-refract {\n    display: none !important;\n  }\n}\n\n@media (prefers-contrast: more) {\n  .lg-glass {\n    background-color: var(--lg-glass-solid);\n  }\n}\n\n/* The <svg> holding the fallback's filters */\n.lg-defs {\n  position: absolute;\n  width: 0;\n  height: 0;\n  overflow: hidden;\n}\n\n/* ---------- iPadOS magnetic pointer (cursor.ts) ---------- */\n\nhtml.lg-cursor-hidden,\nhtml.lg-cursor-hidden * {\n  cursor: none !important;\n}\n\n/* Always restore the OS cursor over native controls that the custom pointer cannot track */\nhtml.lg-cursor-hidden iframe,\nhtml.lg-cursor-hidden object,\nhtml.lg-cursor-hidden embed,\nhtml.lg-cursor-hidden select,\nhtml.lg-cursor-hidden input[type=\"range\"],\nhtml.lg-cursor-hidden input[type=\"color\"],\nhtml.lg-cursor-hidden [data-lg-cursor=\"native\"],\nhtml.lg-cursor-hidden [data-lg-cursor=\"native\"] * {\n  cursor: auto !important;\n}\n\n.lg-cursor {\n  /* Same filter pipeline as the free dot, neutralized: prevents Safari from rebuilding the layer */\n  --lg-pointer-no-blur: blur(0) saturate(100%) brightness(1);\n  position: fixed;\n  inset: auto;\n  top: 0;\n  left: 0;\n  right: auto;\n  bottom: auto;\n  margin: 0;\n  padding: 0;\n  border: 0;\n  overflow: visible;\n  color-scheme: light dark;\n  z-index: var(--lg-cursor-z);\n  width: 22px;\n  height: 22px;\n  border-radius: 50%;\n  background: var(--lg-pointer);\n  box-shadow:\n    inset 0 0 0 1px var(--lg-pointer-edge),\n    0 2px 10px rgb(0 0 0 / 0.08);\n  -webkit-backdrop-filter: blur(3px) saturate(160%) brightness(1.05);\n  backdrop-filter: blur(3px) saturate(160%) brightness(1.05);\n  opacity: 0;\n  pointer-events: none;\n  will-change: transform;\n  transition:\n    opacity 0.22s var(--lg-ease),\n    background-color 0.22s var(--lg-ease),\n    box-shadow 0.22s var(--lg-ease);\n}\n\n/* True iPadOS mode (hideNative: true): high-contrast adaptive dot visible on light, dark, and photo backgrounds */\n.lg-cursor--native-hidden {\n  width: 18px;\n  height: 18px;\n  background: var(--lg-pointer-dot);\n  box-shadow:\n    inset 0 0 0 1px var(--lg-pointer-dot-ring),\n    0 1px 6px rgb(0 0 0 / 0.22);\n}\n\n.lg-cursor--native-hidden.is-pressed:not(.is-snapped):not(.is-text) {\n  background: var(--lg-pointer-beam);\n}\n\n.lg-cursor::backdrop {\n  display: none !important;\n  pointer-events: none !important;\n}\n\n.lg-cursor::after {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  border-radius: inherit;\n  background: linear-gradient(180deg, rgb(255 255 255 / 0.22), rgb(255 255 255 / 0) 48%);\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 0.22s var(--lg-ease);\n}\n\n/* Host-driven ring variants (initCursor variant / data-lg-variant) */\n.lg-cursor[data-lg-variant=\"nav\"].is-snapped {\n  background: transparent;\n  box-shadow:\n    inset 0 1px 0 var(--lg-pointer-snap-edge),\n    inset 0 0 0 1px var(--lg-pointer-edge);\n}\n\n.lg-cursor[data-lg-variant=\"slider\"].is-snapped {\n  border-radius: 7px;\n}\n\n.lg-cursor[data-theme=\"dark\"] {\n  --lg-pointer-snap: rgb(255 255 255 / 0.18);\n  --lg-pointer-wide: rgb(255 255 255 / 0.07);\n  --lg-pointer-beam: rgb(255 255 255 / 0.65);\n  --lg-pointer-edge: rgb(255 255 255 / 0.35);\n}\n\n.lg-cursor.is-visible {\n  opacity: 1;\n}\n\n/* Highlight mode: translucent glass platter wrapping buttons, links, and pills */\n.lg-cursor.is-snapped {\n  background: var(--lg-pointer-snap);\n  box-shadow:\n    inset 0 1px 0 var(--lg-pointer-snap-edge),\n    inset 0 -1px 1px rgb(0 0 0 / 0.06),\n    inset 1px 0 0 rgb(255 120 160 / 0.18),\n    inset -1px 0 0 rgb(110 170 255 / 0.18),\n    inset 0 0 0 1px var(--lg-pointer-edge),\n    0 6px 18px rgb(0 0 0 / 0.14);\n  -webkit-backdrop-filter: var(--lg-pointer-no-blur);\n  backdrop-filter: var(--lg-pointer-no-blur);\n}\n\n.lg-cursor.is-snapped::after {\n  opacity: 1;\n}\n\n/* Hover mode (wide cards): ultra-subtle spotlight, target stays still */\n.lg-cursor.is-snapped.is-wide {\n  background: var(--lg-pointer-wide);\n  box-shadow:\n    inset 0 1px 0 var(--lg-pointer-snap-edge),\n    inset 0 0 0 1px var(--lg-pointer-edge);\n}\n\n.lg-cursor.is-snapped.is-wide::after {\n  opacity: 0.45;\n}\n\n/* Lift mode (interactive tiles): dot dissolves into a soft specular sheen while the tile lifts */\n.lg-cursor.is-snapped.is-lift {\n  background: var(--lg-pointer-lift);\n  box-shadow:\n    inset 0 1px 0 var(--lg-pointer-snap-edge),\n    inset 0 0 0 1px var(--lg-pointer-edge);\n}\n\n.lg-cursor.is-snapped.is-lift::after {\n  opacity: 0.7;\n}\n\n[data-lg-lifted] {\n  box-shadow:\n    0 22px 54px rgb(0 0 0 / 0.24),\n    inset 0 1px 0 var(--lg-edge),\n    inset 0 -1px 0 var(--lg-edge-dim);\n}\n\n/* Text beam mode */\n.lg-cursor.is-text {\n  background: var(--lg-pointer-beam);\n  box-shadow: 0 0 0 0.5px var(--lg-pointer-dot-ring);\n  -webkit-backdrop-filter: var(--lg-pointer-no-blur);\n  backdrop-filter: var(--lg-pointer-no-blur);\n}\n\n/* Lite mode: drop backdrop-filter on the pointer so hideNative stays fast on weak GPUs */\n.lg-lite .lg-cursor {\n  -webkit-backdrop-filter: none;\n  backdrop-filter: none;\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .lg-cursor {\n    display: none !important;\n  }\n}\n";
	// src/styles.ts
	/** Combined library styles (liquid-glass + components). */
	var css = `${liquid_glass_default}\n${components_default}`;
	var injected = /* @__PURE__ */ new WeakMap();
	function styleText(options) {
		return options.components === false ? liquid_glass_default : css;
	}
	function attachToRoot(root, text) {
		if (root instanceof Document) {
			const style = root.createElement("style");
			style.setAttribute("data-lg-styles", "");
			style.textContent = text;
			root.head.append(style);
			return () => style.remove();
		}
		if ("adoptedStyleSheets" in root && typeof CSSStyleSheet !== "undefined") {
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(text);
			root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
			return () => {
				root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== sheet);
			};
		}
		const style = root.ownerDocument.createElement("style");
		style.setAttribute("data-lg-styles", "");
		style.textContent = text;
		root.append(style);
		return () => style.remove();
	}
	/**
	* Inject bundled CSS into a document or shadow root. Idempotent per `root`; returns a remover.
	*/
	function injectStyles(root, options = {}) {
		const existing = injected.get(root);
		if (existing) return existing;
		const detach = attachToRoot(root, styleText(options));
		const remove = () => {
			if (!injected.has(root)) return;
			injected.delete(root);
			detach();
		};
		injected.set(root, remove);
		return remove;
	}
	// src/index.ts
	/** Fade-out time when switching to lite (ms); matches .lg-lite in liquid-glass.css. */
	var LITE_FADE = 600;
	var ENGINES = /* @__PURE__ */ new Set([
		"auto",
		"composite",
		"gl",
		"svg"
	]);
	function pickElement(value, fallback, name) {
		if (value === null) return null;
		if (value === void 0) return fallback ? document.querySelector(fallback) : null;
		if (value instanceof HTMLElement) return value;
		if (typeof value === "string") try {
			const el = document.querySelector(value);
			return el instanceof HTMLElement ? el : null;
		} catch {
			throw new TypeError(`Invalid ${name} selector: ${value}`);
		}
		throw new TypeError(`Invalid ${name} option`);
	}
	function queryAll(selector, name) {
		if (typeof selector !== "string" || !selector.trim()) throw new TypeError(`Invalid ${name} selector`);
		try {
			return [...document.querySelectorAll(selector)].filter((el) => el instanceof HTMLElement);
		} catch {
			throw new TypeError(`Invalid ${name} selector: ${selector}`);
		}
	}
	/** Ensures maps resolves to a same-origin HTTP(S) directory URL without query or hash. */
	function resolveSameOriginMaps(maps) {
		if (typeof maps !== "string" || !maps.trim()) return null;
		if (maps.includes("?") || maps.includes("#")) return null;
		try {
			const url = new URL(maps, document.baseURI);
			if (url.protocol !== "http:" && url.protocol !== "https:" || url.origin !== location.origin) return null;
			if (url.search || url.hash) return null;
			const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
			return `${url.origin}${path}`;
		} catch {
			return null;
		}
	}
	var owners = /* @__PURE__ */ new Map();
	var handled = /* @__PURE__ */ new WeakSet();
	function createLiquidGlass(options = {}) {
		const glassSel = options.glass ?? ".lg-glass";
		const refractSel = options.refract ?? "[data-lg-refract]";
		const want = options.engine ?? "auto";
		if (!ENGINES.has(want)) throw new TypeError(`Invalid engine option: ${String(want)}`);
		const lit = new Set(queryAll(glassSel, "glass"));
		const targets = new Set(queryAll(refractSel, "refract"));
		const page = options.overscroll === null ? null : pickElement(options.overscroll, null, "overscroll");
		const input = options.background;
		let wallpaper = input && typeof input === "object" && "image" in input ? input : null;
		const bgRoot = wallpaper ? null : pickElement(input, ".lg-bg", "background");
		const imgNode = bgRoot?.querySelector(".lg-bg__img");
		const img = imgNode instanceof HTMLImageElement ? imgNode : null;
		const scrimNode = bgRoot?.querySelector(".lg-bg__scrim");
		const scrim = scrimNode instanceof HTMLElement ? scrimNode : null;
		const mapsUrl = resolveSameOriginMaps(options.maps);
		if (options.cursor !== void 0 && typeof options.cursor !== "boolean" && (typeof options.cursor !== "object" || options.cursor === null)) throw new TypeError("Invalid cursor option");
		const cursor = options.cursor ? initCursor(options.cursor === true ? {} : options.cursor) : null;
		let tier = options.tier ?? "auto";
		let reduced = options.reducedTransparency ?? "respect";
		let destroyed = false;
		let liteTimer = 0;
		let moveTimer = 0;
		let light = lit.size ? initPointerLight(lit) : null;
		const overscroll = page ? initOverscroll(page) : null;
		const reduce = window.matchMedia("(prefers-reduced-transparency: reduce)");
		const forced = window.matchMedia("(forced-colors: active)");
		const wide = window.matchMedia("(min-width: 960px)");
		let reducing = reduce.matches;
		let contrast = forced.matches;
		const backdrop = CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)");
		const canComposite = (want === "composite" || want === "auto" && (isChromium() || isFirefox())) && compositeSupported();
		const pool = canComposite ? createCompositePool() : void 0;
		const software = (probe) => want === "auto" && hardwareGpu(probe) === false;
		const canGl = want !== "svg" && (canComposite || !software(true) && glSupported());
		const primary = canComposite ? "composite" : canGl ? "gl" : "css";
		let mode = wallpaper ? primary : "css";
		const engines = [];
		const addedClasses = /* @__PURE__ */ new Set();
		const addClasses = (...names) => {
			for (const c of names) {
				if (addedClasses.has(c) || !owners.has(c) && root.classList.contains(c)) continue;
				root.classList.add(c);
				owners.set(c, (owners.get(c) ?? 0) + 1);
				addedClasses.add(c);
			}
		};
		const clearEngines = () => {
			for (const engine of engines) engine.destroy();
			engines.length = 0;
			for (const c of addedClasses) {
				const count = owners.get(c) - 1;
				if (count) owners.set(c, count);
				else {
					owners.delete(c);
					root.classList.remove(c);
				}
			}
			addedClasses.clear();
		};
		const configured = /* @__PURE__ */ new Map();
		const states = /* @__PURE__ */ new Map();
		const failures = /* @__PURE__ */ new Map();
		const fallback = /* @__PURE__ */ new WeakMap();
		const emit = (state, el) => {
			const last = states.get(el);
			if (last?.renderer === state.renderer && last.reason === state.reason && last.fade === state.fade) return;
			states.set(el, state);
			options.onState?.(state, el);
			configured.get(el)?.onState?.(state, el);
		};
		const perf = initPerf(options.perf ?? {}, () => tier === "auto", () => !!surfaces?.hasGl || [...targets].some((el) => el.dataset.lgPath === "gl"), () => apply(true));
		const lite = () => tier === "lite" || tier === "auto" && (manualLite() || perf.level === 2);
		const move = () => tier === "move" || tier === "auto" && perf.level === 1;
		const fade = () => move() || tier === "auto" && !!options.fadeOnScroll;
		const solid = () => contrast ? "forced-colors" : reducing && reduced === "respect" ? "reduced-transparency" : !backdrop ? "backdrop-unavailable" : void 0;
		const full = { get matches() {
			return !solid() && !lite() && !software(false);
		} };
		function current(path, failure) {
			const reason = solid();
			if (reason) return {
				renderer: "solid",
				reason
			};
			if (lite()) return {
				renderer: "blur",
				reason: tier === "lite" || manualLite() ? "manual-lite" : "performance-lite"
			};
			if (software(path === "gl")) return {
				renderer: "blur",
				reason: "software-gpu"
			};
			if (failure && failure !== "composite-unfit" && failure !== "composite-budget") return {
				renderer: "blur",
				reason: failure
			};
			if (path === "css") return {
				renderer: "blur",
				reason: "webgl-unavailable"
			};
			const state = {
				renderer: path,
				fade: path === "gl" ? fade() : path !== "composite" && move()
			};
			if (failure) state.reason = failure;
			else if (move() && path !== "composite") state.reason = tier === "move" ? "manual-move" : "performance-move";
			return state;
		}
		let surfaces;
		const custom = () => surfaces ??= initSurfaces(wallpaper ?? (img && { image: img }), (gl) => current(gl && canGl ? "gl" : primary), pool, emit, perf.wake);
		function configure(el, opts) {
			if (targets.delete(el)) {
				for (const engine of engines) engine.remove(el);
				visibility?.unobserve(el);
				failures.delete(el);
				fallback.delete(el);
				delete el.dataset.lgPath;
			}
			configured.set(el, opts);
			el.dataset.lgReduced = reduced;
			custom().add(el, opts);
		}
		function report(el, bounds) {
			if (!options.onState || !targets.has(el) || destroyed) return;
			const rect = bounds ?? el.getBoundingClientRect();
			if (!el.isConnected || !rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return emit({
				renderer: "off",
				reason: "not-visible"
			}, el);
			const path = el.dataset.lgPath;
			const svgNarrow = !wide.matches && (path === "mirror" || path === "backdrop");
			const failure = !img?.complete || !img.naturalWidth ? "image-unavailable" : failures.get(el) ?? fallback.get(el);
			emit(current(svgNarrow ? "css" : path, failure), el);
		}
		const visibility = options.onState ? new IntersectionObserver((entries) => {
			for (const entry of entries) report(entry.target, entry.boundingClientRect);
		}) : null;
		let retryComposite;
		let dpr = devicePixelRatio;
		const resized = () => {
			if (dpr === devicePixelRatio) return;
			dpr = devicePixelRatio;
			retryComposite?.();
		};
		const imageChanged = () => {
			failures.clear();
			if (img?.naturalWidth) retryComposite?.();
			for (const el of targets) report(el);
		};
		img?.addEventListener("load", imageChanged);
		img?.addEventListener("error", imageChanged);
		const failure = (el, reason) => {
			if (reason) failures.set(el, reason);
			else failures.delete(el);
			report(el);
		};
		let route = () => void 0;
		if (bgRoot && img && scrim) {
			const bg = {
				root: bgRoot,
				img,
				scrim
			};
			let glEngine;
			let compEngine;
			const glTargets = /* @__PURE__ */ new Set();
			const compTargets = /* @__PURE__ */ new Set();
			const startGl = () => {
				glEngine = initGlass(bg, glTargets, full, {
					fadeOnScroll: fade,
					failure
				});
				engines.push(glEngine);
				if (!canComposite) mode = "gl";
				addClasses(CLS.liquid, CLS.gl);
				return glEngine;
			};
			if (pool) {
				for (const el of targets) (el.dataset.lgEngine === "gl" ? glTargets : compTargets).add(el);
				compEngine = initComposite(bg, compTargets, full, (el, reason) => {
					if (reason === "composite-unfit" || reason === "composite-budget") {
						compEngine.remove(el);
						el.dataset.lgPath = "gl";
						fallback.set(el, reason);
						if (!software(true)) (glEngine ?? startGl()).add(el);
						return report(el);
					}
					failure(el, reason);
				}, pool);
				retryComposite = () => {
					for (const el of targets) {
						if (fallback.get(el) !== "composite-unfit") continue;
						fallback.delete(el);
						failures.delete(el);
						glEngine?.remove(el);
						el.dataset.lgPath = "composite";
						compEngine.add(el);
						report(el);
					}
				};
				window.addEventListener("resize", resized);
				engines.push(compEngine);
				mode = "composite";
				addClasses(CLS.liquid, CLS.composite);
			}
			if (canGl && (!canComposite || glTargets.size)) {
				if (!canComposite) for (const el of targets) glTargets.add(el);
				startGl();
			}
			if (compEngine || glEngine) route = (el) => {
				if (compEngine && el.dataset.lgEngine !== "gl") {
					el.dataset.lgPath = "composite";
					return compEngine;
				}
				el.dataset.lgPath = "gl";
				return glEngine ?? startGl();
			};
			else if (mapsUrl && !software(false) && want !== "gl") {
				mode = isChromium() ? "backdrop" : "mirror";
				const svg = initSvg(bg, mapsUrl, mode, new Set(targets), { get matches() {
					return wide.matches && full.matches;
				} });
				engines.push(svg);
				route = () => svg;
				addClasses(CLS.liquid, mode === "backdrop" ? CLS.backdrop : CLS.mirror);
			}
			for (const el of targets) el.dataset.lgPath = glTargets.has(el) ? "gl" : mode;
		}
		const liteSel = options.liteToggle === void 0 ? "[data-lg-lite-toggle]" : options.liteToggle;
		const liteButtons = liteSel === null ? [] : queryAll(liteSel, "liteToggle");
		const syncLiteButtons = () => {
			if (tier !== "auto") return;
			const on = lite();
			for (const btn of liteButtons) {
				btn.setAttribute("aria-pressed", String(on));
				const title = on ? btn.dataset.lgTitleOn : btn.dataset.lgTitleOff;
				if (title) {
					btn.title = title;
					btn.setAttribute("aria-label", title);
				}
			}
		};
		const onLiteClick = (event) => {
			if (tier !== "auto" || handled.has(event)) return;
			handled.add(event);
			setLite(!lite());
		};
		for (const btn of liteButtons) btn.addEventListener("click", onLiteClick);
		function apply(animate = false) {
			if (destroyed) return;
			clearTimeout(liteTimer);
			syncLiteButtons();
			for (const el of lit) if (!el.hasAttribute("data-lg-path") && !el.hasAttribute("data-lg-surface")) el.dataset.lgReduced = reduced;
			for (const el of targets) {
				el.dataset.lgReduced = reduced;
				el.toggleAttribute("data-lg-lite", lite());
				if (!move()) delete el.dataset.lgMoving;
			}
			for (const el of configured.keys()) el.dataset.lgReduced = reduced;
			surfaces?.apply();
			const draw = () => engines.forEach((engine) => engine.apply());
			if (animate && lite() && !solid()) liteTimer = window.setTimeout(draw, LITE_FADE);
			else draw();
			if (options.onState) for (const el of targets) report(el);
		}
		const preference = () => {
			reducing = reduce.matches;
			contrast = forced.matches;
			apply();
		};
		function onScroll() {
			if (!move() || !full.matches || !targets.size) return;
			for (const el of targets) if (el.dataset.lgPath !== "composite") el.dataset.lgMoving = "";
			clearTimeout(moveTimer);
			moveTimer = window.setTimeout(() => {
				for (const el of targets) delete el.dataset.lgMoving;
			}, 140);
		}
		window.addEventListener("scroll", onScroll, {
			passive: true,
			capture: true
		});
		reduce.addEventListener("change", preference);
		forced.addEventListener("change", preference);
		wide.addEventListener("change", preference);
		for (const el of [...targets]) if (wallpaper) configure(el, {});
		else visibility?.observe(el);
		if (wallpaper) custom();
		if (canComposite && want === "auto") checkAdapter()?.then(() => {
			if (software(false)) apply();
		});
		apply();
		function remove(el) {
			if (destroyed) return;
			if (!lit.has(el) && !targets.has(el) && !configured.has(el)) return;
			light?.remove(el);
			if (targets.delete(el)) for (const engine of engines) engine.remove(el);
			visibility?.unobserve(el);
			surfaces?.remove(el);
			if (states.has(el)) emit({ renderer: "off" }, el);
			configured.delete(el);
			states.delete(el);
			failures.delete(el);
			fallback.delete(el);
			delete el.dataset.lgPath;
			delete el.dataset.lgReduced;
			delete el.dataset.lgLite;
			delete el.dataset.lgMoving;
		}
		return {
			get mode() {
				return mode;
			},
			cursor,
			add(el, opts) {
				if (destroyed) return;
				if (opts || wallpaper) {
					configure(el, opts ?? {});
					return;
				}
				light ??= initPointerLight(lit);
				light.add(el);
				el.dataset.lgReduced = reduced;
				if (el.matches(refractSel)) {
					targets.add(el);
					el.dataset.lgPath = mode;
					el.toggleAttribute("data-lg-lite", lite());
					visibility?.observe(el);
					route(el)?.add(el);
					report(el);
				}
			},
			update(el, opts) {
				if (!destroyed) configure(el, {
					...configured.get(el),
					...opts
				});
			},
			remove,
			setBackground(background) {
				if (destroyed) return;
				wallpaper = background;
				window.removeEventListener("resize", resized);
				img?.removeEventListener("load", imageChanged);
				img?.removeEventListener("error", imageChanged);
				clearEngines();
				mode = primary;
				surfaces?.setBackground(background);
				for (const el of [...targets]) configure(el, {});
				custom();
			},
			setTier(value) {
				if (destroyed) return;
				tier = value;
				perf.sync();
				apply();
			},
			setReducedTransparency(value) {
				if (destroyed) return;
				reduced = value;
				apply();
			},
			resetPerformance() {
				if (!destroyed) perf.reset();
			},
			refresh() {
				if (destroyed) return;
				engines.forEach((engine) => engine.invalidate());
				surfaces?.apply();
				cursor?.refresh();
			},
			destroy() {
				if (destroyed) return;
				destroyed = true;
				for (const btn of liteButtons) btn.removeEventListener("click", onLiteClick);
				clearTimeout(liteTimer);
				clearTimeout(moveTimer);
				window.removeEventListener("scroll", onScroll, true);
				reduce.removeEventListener("change", preference);
				forced.removeEventListener("change", preference);
				wide.removeEventListener("change", preference);
				window.removeEventListener("resize", resized);
				img?.removeEventListener("load", imageChanged);
				img?.removeEventListener("error", imageChanged);
				visibility?.disconnect();
				surfaces?.destroy();
				for (const el of /* @__PURE__ */ new Set([
					...lit,
					...targets,
					...configured.keys()
				])) {
					if (!targets.has(el) && !configured.has(el) && (el.dataset.lgPath || el.hasAttribute("data-lg-surface"))) continue;
					delete el.dataset.lgPath;
					delete el.dataset.lgReduced;
					delete el.dataset.lgLite;
					delete el.dataset.lgMoving;
				}
				clearEngines();
				pool?.destroy();
				targets.clear();
				for (const el of states.keys()) emit({ renderer: "off" }, el);
				configured.clear();
				states.clear();
				failures.clear();
				cursor?.destroy();
				light?.destroy();
				overscroll?.destroy();
				perf.destroy();
			},
			setLite,
			isLite: lite
		};
	}
	exports.CLS = CLS;
	exports.EVT = EVT;
	exports.componentsCss = components_default;
	exports.createLiquidGlass = createLiquidGlass;
	exports.css = css;
	exports.initCursor = initCursor;
	exports.injectStyles = injectStyles;
	exports.isLite = isLite;
	exports.liquidGlassCss = liquid_glass_default;
	Object.defineProperty(exports, "optics", {
		enumerable: true,
		get: function() {
			return optics_exports;
		}
	});
	exports.perfChoice = perfChoice;
	exports.preload = preload;
	exports.setLite = setLite;
	exports.showBackground = showBackground;
	return exports;
})({});
// ==/LiquidGlass==

(() => {
  'use strict';
  // Five-language localization: English (en), Japanese (ja), Korean (ko),
  // Traditional Chinese (zh-Hant), and Simplified Chinese (zh-Hans).
  // Default ('auto') follows X's <html lang>; anything outside these 5 falls back to English.
  const SUPPORTED_LANGS = ['en', 'ja', 'ko', 'zh-Hant', 'zh-Hans'];

  function mapLangTag(tag) {
    if (typeof tag !== 'string') return '';
    const lower = tag.trim().toLowerCase().replace(/_/g, '-');
    if (!lower) return '';
    if (lower === 'en' || lower.startsWith('en-')) return 'en';
    if (lower === 'ja' || lower.startsWith('ja-')) return 'ja';
    if (lower === 'ko' || lower.startsWith('ko-')) return 'ko';
    if (lower === 'zh-hant' || lower.startsWith('zh-hant-') || /^zh-(tw|hk|mo)\b/.test(lower)) return 'zh-Hant';
    if (lower === 'zh-hans' || lower.startsWith('zh-hans-') || /^zh-(cn|sg)\b/.test(lower) || lower === 'zh') return 'zh-Hans';
    return '';
  }

  function detectXLanguage() {
    const htmlLang = document.documentElement?.getAttribute('lang') || '';
    const fromHtml = mapLangTag(htmlLang);
    if (fromHtml) return fromHtml;
    // If X hasn't hydrated <html lang> yet at document-start, fall back to English (never an unsupported tag).
    if (htmlLang) return 'en';
    return mapLangTag(navigator.language || '') || 'en';
  }

  function activeLang() {
    const pref = typeof settings === 'object' && settings ? settings.language : 'auto';
    if (SUPPORTED_LANGS.includes(pref)) return pref;
    return detectXLanguage();
  }

  const I18N_NAV = {
    en: {
      home: 'Home', explore: 'Explore', notifications: 'Notifications', messages: 'Messages / Chat',
      calls: 'Calls', grok: 'Grok', premium: 'Premium', history: 'History', creator: 'Creator Studio',
      lists: 'Lists', bookmarks: 'Bookmarks', jobs: 'Jobs', communities: 'Communities',
      articles: 'Articles', topics: 'Topics', verified: 'Verified Orgs', profile: 'Profile', more: 'More',
    },
    ja: {
      home: 'ホーム', explore: '話題を検索', notifications: '通知', messages: 'メッセージ／Chat',
      calls: '通話', grok: 'Grok', premium: 'プレミアム', history: '履歴', creator: 'クリエイタースタジオ',
      lists: 'リスト', bookmarks: 'ブックマーク', jobs: '求人', communities: 'コミュニティ',
      articles: '記事', topics: 'トピック', verified: '認証済み組織', profile: 'プロフィール', more: 'もっと見る',
    },
    ko: {
      home: '홈', explore: '탐색하기', notifications: '알림', messages: '쪽지 / Chat',
      calls: '통화', grok: 'Grok', premium: 'Premium', history: '기록', creator: '크리에이터 스튜디오',
      lists: '리스트', bookmarks: '북마크', jobs: '채용', communities: '커뮤니티',
      articles: '아티클', topics: '토픽', verified: '인증된 조직', profile: '프로필', more: '더 보기',
    },
    'zh-Hant': {
      home: '首頁', explore: '探索', notifications: '通知', messages: '訊息／Chat',
      calls: '通話', grok: 'Grok', premium: 'Premium／訂閱', history: '歷史紀錄', creator: '創作者工作室',
      lists: '列表', bookmarks: '書籤', jobs: '工作', communities: '社群',
      articles: '文章', topics: '主題', verified: '認證組織', profile: '個人檔案', more: '更多',
    },
    'zh-Hans': {
      home: '主页', explore: '探索', notifications: '通知', messages: '私信／Chat',
      calls: '通话', grok: 'Grok', premium: 'Premium／订阅', history: '历史记录', creator: '创作者工作室',
      lists: '列表', bookmarks: '书签', jobs: '工作', communities: '社群',
      articles: '文章', topics: '话题', verified: '认证组织', profile: '个人资料', more: '更多',
    },
  };

  const I18N = {
    en: {
      menuOpen: 'X Minimal Settings',
      menuResetExp: 'X Minimal: Disable All Experimental Features',
      launcherLabel: 'UI Settings',
      studioTitle: 'X Minimal Editor',
      tabCanvas: 'Canvas', tabClean: 'Clean', tabTools: 'Tools', tabSystem: 'System',
      zoneTimeline: 'Timeline', zoneWallpaper: 'Wallpaper', zoneNav: 'Nav', zoneSidebar: 'Sidebar', zoneCorners: 'Style',
      wfNav: 'Nav', wfTimeline: 'Timeline', wfSidebar: 'Sidebar',
      wfShown: 'Shown', wfHidden: 'Hidden', wfExpanded: 'Expanded', wfHover: 'Hover', wfIcons: 'Icons',
      pickTooltip: 'Click any X region on screen to jump to its settings',
      compareTooltip: 'Compare with original X (does not modify saved settings)',
      searchTooltip: 'Search settings (/)',
      closeTooltip: 'Close editor',
      compareBanner: 'Comparing original X (saved settings untouched)',
      compareExit: 'Restore Preview',
      pickBanner: 'Hover and click any X region to edit it',
      pickExit: 'Done',
      searchPlaceholder: 'Search any setting or keyword…',
      searchEmpty: 'No settings match "{q}".',
      collapse: 'Collapse', expand: 'Open Editor',
      powerOn: 'Enabled', powerOff: 'Paused',
      dockLeft: 'Left', dockRight: 'Right',
      dockLeftMsg: 'Editor docked to left.', dockRightMsg: 'Editor docked to right.',
      savedMsg: 'Applied live and saved',
      readyMsg: 'Changes preview live. Click the pointer icon above to pick any X region.',
      comparingMsg: 'Comparing original X (saved settings untouched).',
      restoredMsg: 'Restored X Minimal live preview.',
      alreadyOffMsg: 'X Minimal is currently disabled.',
      jumpedMsg: 'Jumped to "{label}".',
      pickLabelVideo: 'Video & Audio', pickLabelNav: 'Left Navigation', pickLabelSidebar: 'Right Sidebar & Search',
      pickLabelPost: 'Posts & Timeline', pickLabelTimeline: 'Timeline Layout & Material', pickLabelBg: 'Wallpaper Canvas',
      pickLabelOverlay: 'Floating Panels & Popups',
      secPresets: 'Style Presets',
      presetReading: 'Focused Reading', presetReadingDesc: 'Centered timeline · Hide right column',
      presetGlass: 'Liquid Glass', presetGlassDesc: 'Floating cards · Liquid refraction',
      presetLow: 'Pure Solid', presetLowDesc: 'No blur · Lightweight',
      presetNative: 'Native X Look', presetNativeDesc: 'Restore 3-column look · Keep filters',
      presetUndo: 'Undo "{name}"', presetAlready: 'Already matches "{name}".',
      presetApplied: 'Applied "{name}".', presetUndone: 'Reverted "{name}".',
      secWireframe: 'Select Page Region',
      secTimelineLayout: 'Timeline Layout', width: 'Timeline Width',
      floatingTimeline: 'Floating Timeline Card', centerTimeline: 'Center Timeline',
      stickyHeader: 'Sticky Top Header', removeBorders: 'Hide Side Borders', removePostBorders: 'Hide Post Dividers',
      secTimelineMaterial: 'Timeline Material', timelineMode: 'Background Material',
      modeSolid: 'Solid', modeGlass: 'Frosted Glass', modeLiquid: 'Liquid Glass',
      liquidTier: 'Refraction Performance', sidebarTier: 'Sidebar Refraction',
      tierAuto: 'Auto', tierAutoDesc: 'Steps down automatically if frame rate drops',
      tierFull: 'Always Full', tierFullDesc: 'Full refraction even while scrolling',
      tierMove: 'Tier 1', tierMoveDesc: 'Hide rim while moving, restore when still',
      tierLite: 'Tier 2', tierLiteDesc: 'Disable refraction, keep blur only',
      opacity: 'Opacity', blur: 'Blur Radius',
      reducedNote: 'System "Reduce transparency" is on; timeline uses solid color. Override in Style.',
      secWallpaper: 'Wallpaper Canvas', showBackground: 'Show Wallpaper',
      showBackgroundDesc: 'Restores X background color while keeping your image saved.',
      dropHint: 'Drop an image here or pick a file (max 6 MiB)',
      pickImage: 'Choose Image', clearImage: 'Remove',
      imageUrlLabel: 'Or use image URL', apply: 'Apply',
      bgFit: 'Fit', fitCover: 'Cover', fitContain: 'Contain', fitRepeat: 'Tile',
      bgPos: 'Position', posTop: 'Top', posCenter: 'Center', posBottom: 'Bottom',
      bgDim: 'Dimming',
      imgNone: 'No wallpaper set', imgLocal: 'Local wallpaper saved', imgUrl: 'URL wallpaper active',
      secNavBehavior: 'Navigation Behavior', navAlignLeft: 'Pin to Left Edge', centerNav: 'Center Vertically',
      autoCollapseNav: 'Auto-Collapse Narrow', hideLogo: 'Hide X Logo', hideUnread: 'Hide Unread Dots',
      hidePostButton: 'Hide Post Button', navLabels: 'Nav Labels',
      lblAlways: 'Always', lblHover: 'On Hover', lblHidden: 'Icons Only',
      secNavItems: 'Visible Nav Items', navAll: 'Show All', navDefault: 'Minimal',
      navMoreTip: '"More" holds the settings entry and stays visible',
      secSidebar: 'Right Sidebar & Search', hideSidebar: 'Hide Right Trends & Suggestions',
      hideSidebarDesc: 'Gives your timeline more breathing room.',
      rightAlignSidebar: 'Pin to Right Edge', hidePremiumUpsell: 'Hide Premium Upsell',
      hideGrok: 'Hide Grok Drawer', hideChatDrawer: 'Hide Chat Drawer', hideTitleCount: 'Hide Tab Unread Count',
      searchBar: 'Right Search Bar', searchDefault: 'Default', searchTransparent: 'Transparent', searchHidden: 'Hidden',
      secSidebarMat: 'Floating Rails & Popups', floatingSidebars: 'Floating Sidebar Cards',
      floatingSidebarsDesc: 'Turns left & right rails into floating rounded cards.',
      sidebarMode: 'Rail / Tab / Popup Material', sidebarOpacity: 'Surface Opacity', sidebarBlur: 'Surface Blur',
      secCorners: 'Corner Radius', cornerSquare: 'Square', cornerStd: 'Default', cornerRound: 'Rounded',
      cornersNote: 'Timeline radius applies only with "Floating Timeline Card". Double-click any value to reset.',
      rTimeline: 'Timeline (Floating only)', rNav: 'Left Navigation', rSidebar: 'Right Sidebar',
      rFloating: 'Popups & Tabs', rItem: 'Nav Items & Buttons',
      secText: 'Typography & Transparency', readingTextTone: 'Transparent Timeline Text',
      toneAuto: 'Auto', toneLight: 'Light', toneDark: 'Dark',
      systemFont: 'Use System Font', systemFontDesc: 'Replace X Chirp with your OS font.',
      ignoreReduced: 'Ignore System "Reduce Transparency"',
      ignoreReducedDesc: 'Keep frosted and liquid glass even when OS reduces transparency.',
      secCursor: 'Magnetic Glass Cursor', cursorMode: 'Cursor Mode',
      cursorOff: 'Off', cursorGlass: 'Glass Cursor', cursorOnly: 'Glass Only (Hide OS)',
      cursorHint: 'Snaps to controls & switches to I-beam on text; OS cursor returns over native controls.',
      secHideContent: 'Hide Content (Active = Hidden)',
      hideAds: 'Ads', hideSuggestions: 'Who to follow', hideTimelineModules: 'Explore modules',
      hidePaidPartnerships: 'Paid partnerships', hideAIGenerated: 'AI-generated',
      hideReposts: 'Reposts', hideQuotes: 'Quote posts', hideReplies: 'Replies',
      hideContentNote: 'Reposts / Quotes / Replies apply to Home & Lists.',
      secHideMetrics: 'Hide Counts & Home Chrome',
      hideViewCount: 'Views', hideReplyCount: 'Replies', hideRepostCount: 'Reposts',
      hideLikeCount: 'Likes', hideFollowCount: 'Followers',
      hideTopTabs: 'Home Tabs', hideComposer: 'Home Composer', zen: 'Zen Writing',
      hideMetricsNote: 'Hiding counts keeps all action buttons clickable.',
      secSorting: 'Default Tabs & Sorting',
      defaultFollowing: 'Default to Following', followingRecent: 'Following: Chronological',
      searchLatest: 'Search: Latest', repliesLatest: 'Replies: Latest',
      sortingNote: 'Manual switches on the current page are always respected.',
      secPostDisplay: 'Post Reading & Share', postTimeMode: 'Timestamp Format',
      timeRel: 'Relative', timeAbs: 'Absolute', timeMix: '24h Hybrid',
      imageGrid: 'Multi-Photo Grid', linkHeadlines: 'Show Link Headlines',
      skipTco: 'Bypass t.co Links', linkPostCounts: 'Clickable Quote/Repost Counts',
      shareCopy: 'Share Menu Copy Link', shareNative: 'Native Only', shareBoth: 'Add FixupX', shareReplace: 'FixupX Only',
      secKeywords: 'Muted Keywords & Quotes',
      keywordsTitle: 'Mute posts matching keywords (local only)',
      keywordsDesc: 'One per line, case-insensitive, or /regex/flags.',
      muteQuotes: 'Mute quotes of specific posts',
      muteQuotesDesc: 'Choose "Mute quotes of this post" from a post share menu (up to 500).',
      secDownload: 'Media Download', mediaDownloadEnabled: 'Show Download Button',
      rightClickSaveOrig: 'Alt + Right-Click Save Original',
      rightClickSaveOrigDesc: 'Hold Alt and right-click any post image to download the original full-size image directly (normal right-click unchanged).',
      tplTitle: 'Filename Template (click tokens to insert)',
      tplNote: 'Shift+click redownloads all; Alt+click picks video quality.',
      tplPreview: 'Preview: {name}',
      historyTitle: 'Download History', historyMore: 'Show More', historyClear: 'Clear History',
      secActionOrder: 'Post Action Bar Order', actionOrderReset: 'Reset Order',
      actionOrderNote: 'Drag or use arrows to reorder buttons evenly across every post action bar, or click the eye icon to hide/show buttons.',
      actionHide: 'Hide {name}', actionShow: 'Show {name}',
      actReply: 'Reply', actRepost: 'Repost', actLike: 'Like', actViews: 'Views',
      actBookmark: 'Bookmark', actShare: 'Share', actGrok: 'Grok', actScreenshot: 'Screenshot', actDownload: 'Download',
      dlNoMedia: 'No media in this post',
      secScreenshot: 'Post Screenshot', postScreenshot: 'Show Screenshot Button',
      postScreenshotDesc: 'Captures crisp PNGs. Alt+click opens the Advanced Screenshot Studio.',
      screenshotAction: 'Default Click Action', actCopy: 'Copy', actDl: 'Download PNG', actBoth: 'Copy & Download',
      screenshotThread: 'Include Parent Posts', screenshotFullText: 'Expand Full Text',
      screenshotExcerpt: 'Excerpt Selected Text', screenshotFooter: 'QR Info Footer',
      screenshotNote: 'Shift+click downloads directly; Alt+click opens the full Screenshot Studio.',
      secAudio: 'Video Volume & Loudness', rememberVideoVolume: 'Remember Video Volume',
      rememberVideoVolumeDesc: 'Keeps your chosen player volume across videos.',
      volumeLabel: 'Saved Volume', balanceVideoAudio: 'Audio Loudness Balance',
      balanceVideoAudioDesc: 'Normalizes quiet & loud videos locally with Web Audio.',
      secLanguage: 'Language', langLabel: 'Interface Language',
      langAuto: 'Auto (Follow X)',
      secBackup: 'Backup & Restore', exportBtn: 'Export JSON', importBtn: 'Import JSON', resetBtn: 'Reset Defaults',
      backupNote: 'Export includes settings, wallpaper, volume & download history. Reset keeps history & sync config.',
      secSync: 'Cross-Device Sync', syncProvider: 'Sync Service', syncUrl: 'Sync URL',
      syncKey: 'Sync Secret Key', syncUser: 'Username', syncPass: 'App Password',
      syncNow: 'Sync Now', syncTest: 'Test', syncSave: 'Save Connection', syncDiscard: 'Discard Draft',
      syncAuto: 'Auto Sync', syncAutoDesc: 'Syncs on load, after edits, and every minute.',
      secCSS: 'Advanced · Custom CSS (Live)', cssTitle: 'Stylesheet',
      cssDesc: 'Applies live while typing; saves automatically on blur.',
      cssPlaceholder: '/* Type CSS to preview live */',
      cssReview: 'View cloud CSS', cssAccept: 'Apply Cloud CSS', cssKeep: 'Keep Local CSS',
      secExp: 'Performance Lab (Local Only)',
      expCV: 'Skip offscreen post layout (content-visibility)',
      expCVDesc: 'Applies content-visibility: auto to offscreen timeline posts.',
      expAnim: 'Disable native X button & tab animations',
      expAnimDesc: 'Turns off CSS transitions/animations on X controls.',
      expContain: 'Isolate right sidebar cards (contain)',
      expContainDesc: 'Applies layout/style/paint containment to sidebar modules.',
      expDefer: 'Defer offscreen image decode & video preload',
      expDeferDesc: 'Adds decoding="async", loading="lazy", and preload="none".',
      expEmpty: 'No experimental features.',
      expNote: 'If anything breaks, use the Tampermonkey menu "Disable All Experimental Features".',
      secSupport: 'Support', starToggle: 'Show GitHub Star Prompt',
      starToggleDesc: 'Displays a corner link to the GitHub repo; never reads account data.',
      // Screenshot Studio
      shotStudioTitle: 'Screenshot Studio',
      shotMode: 'Mode', shotModeThread: 'Thread / Multi', shotModeSingle: 'Single Post', shotModeExcerpt: 'Text Excerpt',
      shotStyle: 'Theme & Canvas', styleAuto: 'X Theme', styleLight: 'Pure Light', styleDark: 'Pure Dark',
      styleGradient: 'Soft Gradient', styleSunset: 'Sunset Mesh', styleMidnight: 'Midnight',
      shotLayout: 'Layout', layoutStack: 'Vertical', layoutGrid: '2-Column', layoutFree: 'Free Canvas',
      shotPosts: 'Included Posts & Order', shotParts: 'Post Content',
      partHeader: 'Author', partText: 'Text', partMedia: 'Media', partQuote: 'Quotes/Cards', partMetrics: 'Action Bar',
      shotApplyAll: 'Apply to All', shotResetFree: 'Auto Arrange',
      shotEdge: 'Edge & Frame', shotPad: 'Outer Padding', shotGap: 'Post Gap', shotRadius: 'Card Radius',
      shotWidth: 'Card Width', shotShadow: 'Card Shadow', shotBorder: 'Frame Border', shotFooter: 'QR Footer',
      shotFullText: 'Expand Full Text', shotPreview: 'Live Preview', shotRefresh: 'Refresh',
      shotCopy: 'Copy PNG', shotDownload: 'Download PNG', shotBoth: 'Copy & Download', shotCancel: 'Cancel',
      shotMainBadge: 'Main', shotCurrentBadge: 'Current', shotDragHint: 'Drag cards freely on the canvas',
      // Runtime / dynamic strings
      copyFixup: 'Copy FixupX Link', muteQuotesMenu: 'Mute quotes of this post',
      revealHidden: 'Hidden post (matched "{rule}")',
      starTitle: 'Enjoying X Minimal?',
      starBody: 'Star the project on GitHub to help others find it and support development.',
      starGo: 'Open GitHub', starDismiss: 'Dismiss',
      starNote: 'Just a regular link — this script never reads your GitHub account.',
      dblReset: 'Double-click to reset',
      timelineRadiusHint: 'Enable "Floating Timeline Card" to adjust timeline corner radius.',
      dropBadImg: 'Please drop a PNG, JPEG, WebP, GIF, or AVIF image under 6 MiB.',
      dropReadErr: 'Failed to read the dropped image.',
      saveFailed: 'Save failed: {msg}',
      moveUp: 'Move up', moveDown: 'Move down',
      historyCount: '{n}',
      historySummary: 'Recorded {posts} posts, {media} media files.',
      historyEmpty: 'No download history yet.',
      historyRemove: 'Remove entry',
      audioIdle: 'Play a video to activate audio loudness balance.',
      glassWebgl: 'Full Refraction (WebGL)', glassComposite: 'Full Refraction (Compositor)',
      glassBlur: 'Frosted Glass', glassSolid: 'Solid', glassOff: 'Inactive',
      glassNoBg: 'Select a wallpaper image first', glassBgOff: 'Wallpaper is turned off',
      glassNotPage: 'Not active on this page', glassCurrent: 'Current: {state}',
      glassSidesNoBg: 'Sidebars: refraction activates after setting a wallpaper',
      glassFloatingLite: 'Popups / Tabs: lite mode',
      audioOff: 'Audio loudness balance is off (native player audio).',
      audioGesture: 'Click the video player to activate loudness balance.',
      audioActive: 'Audio loudness balance is active.',
      audioUnsafe: 'Native audio kept for this media; volume memory still works.',
      syncKeySaved: 'Saved; leave blank to keep current key',
      syncKeyHint: 'Paste key generated by configureSync',
      syncPassSaved: 'Saved; leave blank to keep current password',
      syncPassHint: 'WebDAV app password',
      syncDestSaved: '"Sync Now" uses saved connection: {dest}',
      syncDestNone: 'No connection saved yet.',
      syncDraftWarn: 'Unsaved connection changes. Save or discard draft before syncing.',
      syncDraftAutoNote: ' Auto sync still uses the saved connection.',
      syncLastOk: 'Last synced: {time}',
      syncNever: 'Not synced yet.',
      imgInvalidUrl: 'Use an HTTPS image URL or choose a PNG, JPEG, WebP, GIF, or AVIF image.',
      imgLoading: 'Loading image…',
      imgTimeout: 'Image load timed out. Check the URL and connection.',
      imgLoadFail: 'Failed to load image. Make sure the URL returns an image directly.',
      imgExported: 'Exported settings, wallpaper, and download history.',
      syncNeedConfig: 'Please configure a sync connection first.',
      syncRunning: 'Merging and syncing…',
      syncDone: 'Synced · {time}',
      syncFail: 'Sync failed; local data kept.',
      syncConfigSaveFail: 'Failed to save sync connection config.',
      syncSavedOk: 'Connection saved. Click "Test" or "Sync Now" to verify.',
      syncDiscarded: 'Connection draft discarded.',
      syncTargetDraft: 'unsaved draft',
      syncTargetSaved: 'saved connection',
      syncTesting: 'Testing {target}…',
      syncTestOkEmpty: 'Test passed ({target}). No cloud data yet; it will be created on first sync.',
      syncTestOkData: 'Test passed ({target}). Cloud data is readable.',
      syncTestFail: 'Test failed ({target}): {msg}',
    },
    ja: {
      menuOpen: 'X 極簡設定',
      menuResetExp: 'X 極簡：実験機能をすべてオフ',
      launcherLabel: 'UI設定',
      studioTitle: 'X 極簡エディター',
      tabCanvas: 'キャンバス', tabClean: 'クリーン', tabTools: 'ツール', tabSystem: 'システム',
      zoneTimeline: 'タイムライン', zoneWallpaper: '背景', zoneNav: '左ナビ', zoneSidebar: '右欄', zoneCorners: '質感',
      wfNav: 'ナビ', wfTimeline: 'タイムライン', wfSidebar: '右欄',
      wfShown: '表示', wfHidden: '非表示', wfExpanded: '展開', wfHover: 'ホバー', wfIcons: 'アイコン',
      pickTooltip: '画面上のX要素をクリックして設定へ移動',
      compareTooltip: '元のX画面と比較（保存設定は変更しません）',
      searchTooltip: '設定を検索（/）',
      closeTooltip: 'エディターを閉じる',
      compareBanner: '元のX画面を比較中（設定は未変更）',
      compareExit: 'プレビュー復帰',
      pickBanner: 'X画面の任意の領域をクリックして編集',
      pickExit: '終了',
      searchPlaceholder: '設定名・キーワードで検索…',
      searchEmpty: '「{q}」に一致する設定がありません。',
      collapse: '折りたたむ', expand: 'エディターを開く',
      powerOn: '有効', powerOff: '停止中',
      dockLeft: '左', dockRight: '右',
      dockLeftMsg: 'エディターを左に配置しました。', dockRightMsg: 'エディターを右に配置しました。',
      savedMsg: '即時適用して保存しました',
      readyMsg: '変更はリアルタイム反映されます。上のカーソルアイコンで画面要素を直接選択できます。',
      comparingMsg: '元のX画面を比較中（保存設定は変更されません）。',
      restoredMsg: 'X 極簡のライブプレビューに戻しました。',
      alreadyOffMsg: 'X 極簡は現在無効です。',
      jumpedMsg: '「{label}」へ移動しました。',
      pickLabelVideo: '動画・音量', pickLabelNav: '左ナビゲーション', pickLabelSidebar: '右サイドバー・検索',
      pickLabelPost: 'ポスト・タイムライン', pickLabelTimeline: 'タイムライン配置・質感', pickLabelBg: '背景キャンバス',
      pickLabelOverlay: 'フローティング・ポップアップ',
      secPresets: 'スタイルプリセット',
      presetReading: '集中リーディング', presetReadingDesc: 'タイムライン中央・右欄非表示',
      presetGlass: 'Liquid Glass', presetGlassDesc: 'フローティング・屈折ガラス',
      presetLow: 'ソリッド軽量', presetLowDesc: 'ぼかしなし・低負荷',
      presetNative: '標準X外観', presetNativeDesc: '3カラム外観に戻す・フィルタ維持',
      presetUndo: '「{name}」を戻す', presetAlready: 'すでに「{name}」と一致しています。',
      presetApplied: '「{name}」を適用しました。', presetUndone: '「{name}」を元に戻しました。',
      secWireframe: '編集する領域を選択',
      secTimelineLayout: 'タイムライン配置', width: 'タイムライン幅',
      floatingTimeline: 'フローティングカード化', centerTimeline: '中央揃え',
      stickyHeader: '上部ヘッダー固定', removeBorders: '左右枠線を隠す', removePostBorders: '区切り線を隠す',
      secTimelineMaterial: 'タイムライン質感', timelineMode: '背景マテリアル',
      modeSolid: 'ソリッド', modeGlass: 'すりガラス', modeLiquid: 'Liquid Glass',
      liquidTier: '屈折パフォーマンス', sidebarTier: 'サイドバー屈折',
      tierAuto: '自動', tierAutoDesc: '負荷が高い時に自動で段階引き下げ',
      tierFull: '常にフル', tierFullDesc: 'スクロール中も完全屈折を維持',
      tierMove: 'ティア1', tierMoveDesc: '移動時は縁を隠し静止後に復帰',
      tierLite: 'ティア2', tierLiteDesc: '屈折を無効化しぼかしのみ維持',
      opacity: '不透明度', blur: 'ぼかし強度',
      reducedNote: 'OSの「透明度を下げる」が有効です。「質感」で上書きできます。',
      secWallpaper: '背景画像', showBackground: '背景画像を表示',
      showBackgroundDesc: 'オフにしても選択済みの画像は保持されます。',
      dropHint: 'ここに画像をドロップ、または選択（最大 6 MiB）',
      pickImage: '画像を選択', clearImage: '削除',
      imageUrlLabel: 'または画像URLを指定', apply: '適用',
      bgFit: '表示方法', fitCover: '全体に表示', fitContain: '全体収める', fitRepeat: 'タイル',
      bgPos: '配置位置', posTop: '上', posCenter: '中央', posBottom: '下',
      bgDim: '暗さ調整',
      imgNone: '背景画像なし', imgLocal: 'ローカル画像を保存済み', imgUrl: 'URL背景を使用中',
      secNavBehavior: 'ナビゲーション動作', navAlignLeft: '左端に揃える', centerNav: '縦中央揃え',
      autoCollapseNav: '狭い画面で自動縮小', hideLogo: 'Xロゴ非表示', hideUnread: '未読バッジ非表示',
      hidePostButton: 'ポストボタン非表示', navLabels: 'ラベル表示',
      lblAlways: '常に表示', lblHover: 'ホバーで展開', lblHidden: 'アイコンのみ',
      secNavItems: '表示するナビ項目', navAll: 'すべて表示', navDefault: '標準に戻す',
      navMoreTip: '「もっと見る」に設定入口があるため常に表示されます',
      secSidebar: '右サイドバー・検索', hideSidebar: '右のトレンド・おすすめを非表示',
      hideSidebarDesc: 'タイムラインの表示領域を広く使えます。',
      rightAlignSidebar: '右端に揃える', hidePremiumUpsell: 'Premium案内を非表示',
      hideGrok: 'Grok浮窓非表示', hideChatDrawer: 'チャット浮窓非表示', hideTitleCount: 'タブ未読数非表示',
      searchBar: '右欄の検索バー', searchDefault: '標準表示', searchTransparent: '透過', searchHidden: '非表示',
      secSidebarMat: 'フローティングとポップアップ', floatingSidebars: 'サイドバーをカード化',
      floatingSidebarsDesc: '左右の欄を角丸フローティングカードにします。',
      sidebarMode: 'サイドバー・浮窓の質感', sidebarOpacity: 'UI不透明度', sidebarBlur: 'UIぼかし強度',
      secCorners: '角丸設定', cornerSquare: '直角', cornerStd: '標準', cornerRound: '丸み強',
      cornersNote: 'タイムライン角丸は「フローティングカード化」時のみ有効です。数値ダブルクリックで初期化。',
      rTimeline: 'タイムライン（フローティング時）', rNav: '左ナビ', rSidebar: '右サイドバー',
      rFloating: 'ポップアップ・タブ', rItem: 'ナビ項目・ボタン',
      secText: 'テキストと透過', readingTextTone: '透過タイムラインの文字色',
      toneAuto: '自動', toneLight: '明るい文字', toneDark: '暗い文字',
      systemFont: 'システムフォントを使用', systemFontDesc: 'XのChirpをOS標準フォントに置換します。',
      ignoreReduced: 'OSの「透明度を下げる」を無視',
      ignoreReducedDesc: 'OS設定に関わらずガラス表現を維持します。',
      secCursor: 'マグネットガラスカーソル', cursorMode: 'カーソルモード',
      cursorOff: 'オフ', cursorGlass: 'ガラスカーソル', cursorOnly: 'ガラスのみ（OS非表示）',
      cursorHint: 'ボタンに吸着し文字上でIビームに変化します。動画等ではOSカーソルに戻ります。',
      secHideContent: '非表示コンテンツ（点灯で非表示）',
      hideAds: '広告', hideSuggestions: 'おすすめユーザー', hideTimelineModules: 'おすすめブロック',
      hidePaidPartnerships: '有料プロモーション', hideAIGenerated: 'AI生成ラベル',
      hideReposts: 'リポスト', hideQuotes: '引用ポスト', hideReplies: '返信',
      hideContentNote: 'リポスト／引用／返信はホームとリストに適用されます。',
      secHideMetrics: '数値とホーム要素を隠す',
      hideViewCount: '表示回数', hideReplyCount: '返信数', hideRepostCount: 'リポスト数',
      hideLikeCount: 'いいね数', hideFollowCount: 'フォロー・フォロワー数',
      hideTopTabs: 'ホームタブ', hideComposer: 'ホーム投稿欄', zen: '集中執筆 (Zen)',
      hideMetricsNote: '数値を隠してもいいね・リポスト等の操作は可能です。',
      secSorting: '自動タブ・並び替え',
      defaultFollowing: 'ホーム初期タブをフォロー中', followingRecent: 'フォロー中を時系列順',
      searchLatest: '検索の初期表示を最新', repliesLatest: '返信を最新順に',
      sortingNote: 'そのページで手動切替した場合は操作を維持します。',
      secPostDisplay: 'ポスト表示・共有', postTimeMode: '時刻表示',
      timeRel: '相対', timeAbs: '絶対', timeMix: '24時間混合',
      imageGrid: '複数画像をグリッド表示', linkHeadlines: 'リンクカード見出し表示',
      skipTco: 't.coをスキップ', linkPostCounts: '引用・リポスト数をリンク化',
      shareCopy: '共有メニューのコピー', shareNative: '標準のみ', shareBoth: 'FixupXを追加', shareReplace: 'FixupXのみ',
      secKeywords: 'ミュートキーワード・引用',
      keywordsTitle: 'キーワードを含むポストを非表示（端末ローカル）',
      keywordsDesc: '1行に1つ。大文字小文字無視、/正規表現/フラグ対応。',
      muteQuotes: '特定ポストの引用を非表示',
      muteQuotesDesc: '共有メニューから追加（最大500件）。',
      secDownload: 'メディア保存', mediaDownloadEnabled: '保存ボタンを表示',
      rightClickSaveOrig: 'Alt＋右クリックで原寸保存',
      rightClickSaveOrigDesc: '投稿の画像上で Alt＋右クリックすると最高画質の原寸画像を直接保存します（通常の右クリックはそのまま）。',
      tplTitle: 'ファイル名テンプレート（クリックで挿入）',
      tplNote: 'Shift+クリックで再保存、Alt+クリックで動画画質を選択。',
      tplPreview: 'プレビュー：{name}',
      historyTitle: 'ダウンロード履歴', historyMore: 'さらに表示', historyClear: '履歴を空にする',
      secActionOrder: 'アクションバー並び替え', actionOrderReset: '標準順に戻す',
      actionOrderNote: 'ドラッグまたは矢印でボタン順を変更でき、目のアイコンで各ボタンの表示／非表示を切り替えられます。',
      actionHide: '{name}を非表示', actionShow: '{name}を表示',
      actReply: '返信', actRepost: 'リポスト', actLike: 'いいね', actViews: '表示',
      actBookmark: 'ブックマーク', actShare: '共有', actGrok: 'Grok', actScreenshot: 'スクショ', actDownload: '保存',
      dlNoMedia: 'このポストにメディアはありません',
      secScreenshot: 'ポストのスクショ', postScreenshot: 'スクショボタンを表示',
      postScreenshotDesc: 'PNG保存。Alt+クリックで高度なスクショスタジオを開きます。',
      screenshotAction: 'クリック時の動作', actCopy: 'コピー', actDl: 'PNG保存', actBoth: 'コピー＆保存',
      screenshotThread: '返信元の親ポストを含める', screenshotFullText: '全文を展開',
      screenshotExcerpt: '選択文字のみ抜粋カード化', screenshotFooter: 'QRコード情報カード',
      screenshotNote: 'Shift+クリックで直接保存、Alt+クリックで詳細編集スタジオを開きます。',
      secAudio: '動画音量・ラウドネス', rememberVideoVolume: '動画音量を記憶',
      rememberVideoVolumeDesc: 'プレイヤーで設定した音量を以降の動画にも維持します。',
      volumeLabel: '記憶音量', balanceVideoAudio: '音量バランス自動調整',
      balanceVideoAudioDesc: '大きすぎる音を抑え、小さい音を持ち上げます（ローカル処理）。',
      secLanguage: '表示言語', langLabel: 'インターフェース言語',
      langAuto: '自動（Xの言語に合わせる）',
      secBackup: 'バックアップ・復元', exportBtn: 'JSON書出', importBtn: 'JSON読込', resetBtn: '初期化',
      backupNote: '設定・背景・音量・履歴を書出します。初期化しても履歴と同期接続は残ります。',
      secSync: 'クロスデバイス同期', syncProvider: '同期サービス', syncUrl: '同期URL',
      syncKey: '同期キー', syncUser: 'ユーザー名', syncPass: 'アプリパスワード',
      syncNow: '今すぐ同期', syncTest: '接続テスト', syncSave: '接続を保存', syncDiscard: '下書き破棄',
      syncAuto: '自動同期', syncAutoDesc: '起動時・変更後・毎分で自動マージ同期します。',
      secCSS: '高度 · カスタムCSS（即時反映）', cssTitle: 'スタイルシート',
      cssDesc: '入力と同時にプレビューされ、フォーカスを外すと保存されます。',
      cssPlaceholder: '/* CSSを入力すると即時反映されます */',
      cssReview: 'クラウドCSSを確認', cssAccept: 'クラウドCSSを適用', cssKeep: 'ローカルを維持',
      secExp: 'パフォーマンス実験室（端末限定）',
      expCV: '画面外ポストのレイアウト省略（content-visibility）',
      expCVDesc: '可視範囲外の描画コストを削減します。',
      expAnim: 'X標準ボタン・タブのアニメを停止',
      expAnimDesc: '不要なCSSアニメーションをオフにします。',
      expContain: '右サイドバーカードのレイアウト隔離（contain）',
      expContainDesc: '右欄モジュールの再計算範囲を分離します。',
      expDefer: '画面外画像の非同期デコードと動画プリロード抑制',
      expDeferDesc: 'decoding="async" / loading="lazy" / preload="none" を付与します。',
      expEmpty: '実験機能はありません。',
      expNote: '不具合時はTampermonkeyメニュー「実験機能をすべてオフ」で復旧できます。',
      secSupport: 'プロジェクト応援', starToggle: 'GitHub Star案内を表示',
      starToggleDesc: '右下のリポジトリリンクを表示します。アカウント情報は読み取りません。',
      shotStudioTitle: 'スクショスタジオ',
      shotMode: 'モード', shotModeThread: 'スレッド／複数', shotModeSingle: '単一ポスト', shotModeExcerpt: '選択抜粋',
      shotStyle: 'スタイル・背景', styleAuto: 'Xテーマ', styleLight: '純白', styleDark: '純黒',
      styleGradient: 'ソフトグラデ', styleSunset: 'サンセット', styleMidnight: 'ミッドナイト',
      shotLayout: 'レイアウト', layoutStack: '縦並び', layoutGrid: '2列並列', layoutFree: '自由配置',
      shotPosts: '対象ポストと順序', shotParts: '含める内容',
      partHeader: '投稿者', partText: '本文', partMedia: '画像/動画', partQuote: '引用/カード', partMetrics: '操作バー',
      shotApplyAll: 'すべてに適用', shotResetFree: '自動整列',
      shotEdge: '余白・枠線', shotPad: '外側余白', shotGap: 'ポスト間隔', shotRadius: 'カード角丸',
      shotWidth: 'カード幅', shotShadow: '影', shotBorder: '枠線', shotFooter: 'QRフッター',
      shotFullText: '全文を展開', shotPreview: 'プレビュー', shotRefresh: '更新',
      shotCopy: 'PNGコピー', shotDownload: 'PNG保存', shotBoth: 'コピー＆保存', shotCancel: 'キャンセル',
      shotMainBadge: '元ポスト', shotCurrentBadge: '対象', shotDragHint: 'キャンバス上でカードを自由にドラッグ配置できます',
      copyFixup: 'FixupX リンクをコピー', muteQuotesMenu: 'このポストの引用を非表示',
      revealHidden: '非表示のポスト（条件：「{rule}」）',
      starTitle: 'X 極簡を気に入りましたか？',
      starBody: 'GitHubでStarを付けていただけると開発の励みになります。',
      starGo: 'GitHubへ', starDismiss: '閉じる',
      starNote: '通常のリンクのみで、GitHubアカウント情報は一切読み取りません。',
      dblReset: 'ダブルクリックで初期化',
      timelineRadiusHint: 'タイムライン角丸は「フローティングカード化」を有効にすると調整できます。',
      dropBadImg: '6 MiB 以下の PNG / JPEG / WebP / GIF / AVIF 画像をドロップしてください。',
      dropReadErr: 'ドロップされた画像の読み込みに失敗しました。',
      saveFailed: '保存に失敗しました：{msg}',
      moveUp: '上へ移動', moveDown: '下へ移動',
      historyCount: '{n} 件',
      historySummary: '{posts} 件の投稿、{media} 個のメディアを記録済み。',
      historyEmpty: 'ダウンロード履歴はまだありません。',
      historyRemove: 'この履歴を削除',
      audioIdle: '動画を再生すると音量バランスが有効になります。',
      glassWebgl: '完全屈折（WebGL）', glassComposite: '完全屈折（コンポジタ）',
      glassBlur: 'すりガラス', glassSolid: '単色背景', glassOff: '未適用',
      glassNoBg: '先に壁紙画像を選択してください', glassBgOff: '壁紙がオフです',
      glassNotPage: 'このページでは未適用', glassCurrent: '現在：{state}',
      glassSidesNoBg: '両サイド：壁紙を設定すると屈折が有効になります',
      glassFloatingLite: 'ポップアップ／タブ：軽量モード',
      audioOff: '音量バランスはオフです（プレイヤー原音を使用）。',
      audioGesture: 'プレイヤーをクリックすると音量バランスが有効になります。',
      audioActive: '音量バランスが有効です。',
      audioUnsafe: 'このメディアはネイティブ音声を維持します（音量記憶は有効）。',
      syncKeySaved: '保存済み（空欄で現在のキーを維持）',
      syncKeyHint: 'configureSync で生成したキーを貼り付け',
      syncPassSaved: '保存済み（空欄で現在のパスワードを維持）',
      syncPassHint: 'WebDAV アプリパスワード',
      syncDestSaved: '「今すぐ同期」は保存済み接続を使用：{dest}',
      syncDestNone: '接続はまだ保存されていません。',
      syncDraftWarn: '接続に未保存の変更があります。同期前に保存または破棄してください。',
      syncDraftAutoNote: ' 自動同期は保存済みの接続を使用します。',
      syncLastOk: '最終同期：{time}',
      syncNever: '未同期。',
      imgInvalidUrl: 'HTTPS 画像 URL を指定するか、PNG / JPEG / WebP / GIF / AVIF 画像を選択してください。',
      imgLoading: '画像を読み込み中…',
      imgTimeout: '画像の読み込みがタイムアウトしました。URL と接続を確認してください。',
      imgLoadFail: '画像の読み込みに失敗しました。URL が画像を直接返すか確認してください。',
      imgExported: '設定・壁紙・ダウンロード履歴をエクスポートしました。',
      syncNeedConfig: '先に同期接続を設定してください。',
      syncRunning: 'マージして同期中…',
      syncDone: '同期完了 · {time}',
      syncFail: '同期に失敗しました（ローカルデータは保持されました）。',
      syncConfigSaveFail: '同期接続設定の保存に失敗しました。',
      syncSavedOk: '接続を保存しました。「テスト」または「今すぐ同期」で確認してください。',
      syncDiscarded: '接続の下書きを破棄しました。',
      syncTargetDraft: '未保存の下書き',
      syncTargetSaved: '保存済みの接続',
      syncTesting: '{target}をテスト中…',
      syncTestOkEmpty: '{target}のテストに成功しました。クラウドにデータはまだなく、初回同期で作成されます。',
      syncTestOkData: '{target}のテストに成功しました。クラウドデータを読み取れます。',
      syncTestFail: '{target}のテストに失敗しました：{msg}',
    },
    ko: {
      menuOpen: 'X 미니멀 설정',
      menuResetExp: 'X 미니멀: 모든 실험 기능 끄기',
      launcherLabel: 'UI 설정',
      studioTitle: 'X 미니멀 편집기',
      tabCanvas: '캔버스', tabClean: '정리', tabTools: '도구', tabSystem: '시스템',
      zoneTimeline: '타임라인', zoneWallpaper: '배경', zoneNav: '좌측 메뉴', zoneSidebar: '우측 바', zoneCorners: '스타일',
      wfNav: '메뉴', wfTimeline: '타임라인', wfSidebar: '우측 바',
      wfShown: '표시', wfHidden: '숨김', wfExpanded: '펼침', wfHover: '호버', wfIcons: '아이콘',
      pickTooltip: 'X 화면의 영역을 클릭해 바로 설정으로 이동',
      compareTooltip: '원본 X 화면과 비교 (저장 설정 유지)',
      searchTooltip: '설정 검색 (/)',
      closeTooltip: '편집기 닫기',
      compareBanner: '원본 X 화면 비교 중 (저장된 설정 변경 없음)',
      compareExit: '미리보기 복구',
      pickBanner: '편집할 X 페이지 영역을 클릭하세요',
      pickExit: '종료',
      searchPlaceholder: '설정 또는 키워드 검색…',
      searchEmpty: '"{q}"에 일치하는 설정이 없습니다.',
      collapse: '접기', expand: '편집기 열기',
      powerOn: '사용 중', powerOff: '일시 중지',
      dockLeft: '왼쪽', dockRight: '오른쪽',
      dockLeftMsg: '편집기를 왼쪽에 고정했습니다.', dockRightMsg: '편집기를 오른쪽에 고정했습니다.',
      savedMsg: '실시간 적용 및 저장됨',
      readyMsg: '변경 사항이 즉시 반영됩니다. 상단 포인터 아이콘으로 X 영역을 직접 선택할 수 있습니다.',
      comparingMsg: '원본 X 화면 비교 중입니다.',
      restoredMsg: 'X 미니멀 실시간 미리보기로 복구했습니다.',
      alreadyOffMsg: 'X 미니멀이 현재 꺼져 있습니다.',
      jumpedMsg: '"{label}" 설정으로 이동했습니다.',
      pickLabelVideo: '동영상 및 오디오', pickLabelNav: '좌측 내비게이션', pickLabelSidebar: '우측 사이드바 및 검색',
      pickLabelPost: '게시물 및 타임라인', pickLabelTimeline: '타임라인 레이아웃 및 재질', pickLabelBg: '배경 캔버스',
      pickLabelOverlay: '플로팅 및 팝업',
      secPresets: '스타일 프리셋',
      presetReading: '집중 읽기', presetReadingDesc: '타임라인 중앙 · 우측 바 숨김',
      presetGlass: 'Liquid Glass', presetGlassDesc: '플로팅 카드 · 리퀴드 굴절',
      presetLow: '심플 솔리드', presetLowDesc: '블러 없음 · 저부하',
      presetNative: '기본 X 외관', presetNativeDesc: '3단 레이아웃 복원 · 필터 유지',
      presetUndo: '"{name}" 되돌리기', presetAlready: '이미 "{name}" 상태입니다.',
      presetApplied: '"{name}" 적용됨.', presetUndone: '"{name}" 되돌림.',
      secWireframe: '편집할 영역 선택',
      secTimelineLayout: '타임라인 레이아웃', width: '타임라인 너비',
      floatingTimeline: '플로팅 타임라인 카드', centerTimeline: '가운데 정렬',
      stickyHeader: '상단 헤더 고정', removeBorders: '양쪽 테두리 숨김', removePostBorders: '게시물 구분선 숨김',
      secTimelineMaterial: '타임라인 재질', timelineMode: '배경 재질',
      modeSolid: '단색', modeGlass: '블러 글래스', modeLiquid: 'Liquid Glass',
      liquidTier: '굴절 성능', sidebarTier: '사이드바 굴절',
      tierAuto: '자동', tierAutoDesc: '프레임 저하 시 자동으로 단계 하향',
      tierFull: '항상 전체', tierFullDesc: '스크롤 중에도 완전 굴절 유지',
      tierMove: '1단계', tierMoveDesc: '이동 중 테두리 숨김, 정지 시 복구',
      tierLite: '2단계', tierLiteDesc: '굴절 끄고 블러만 유지',
      opacity: '불투명도', blur: '블러 강도',
      reducedNote: 'OS "투명도 줄이기"가 켜져 있어 단색으로 표시됩니다. 스타일 탭에서 무시할 수 있습니다.',
      secWallpaper: '배경 이미지', showBackground: '배경 이미지 표시',
      showBackgroundDesc: '꺼도 저장된 이미지는 유지됩니다.',
      dropHint: '여기에 이미지를 드롭하거나 선택 (최대 6 MiB)',
      pickImage: '이미지 선택', clearImage: '제거',
      imageUrlLabel: '또는 이미지 URL 입력', apply: '적용',
      bgFit: '채우기', fitCover: '가득 채우기', fitContain: '전체 표시', fitRepeat: '바둑판식',
      bgPos: '위치', posTop: '위쪽', posCenter: '가운데', posBottom: '아래쪽',
      bgDim: '어둡게',
      imgNone: '배경 이미지 없음', imgLocal: '로컬 배경 이미지 저장됨', imgUrl: 'URL 배경 사용 중',
      secNavBehavior: '내비게이션 동작', navAlignLeft: '왼쪽 끝에 맞춤', centerNav: '세로 가운데 정렬',
      autoCollapseNav: '좁을 때 자동 접기', hideLogo: 'X 로고 숨김', hideUnread: '읽지 않음 배지 숨김',
      hidePostButton: '게시 버튼 숨김', navLabels: '메뉴 텍스트',
      lblAlways: '항상 표시', lblHover: '호버 시 표시', lblHidden: '아이콘만',
      secNavItems: '표시할 메뉴 항목', navAll: '모두 표시', navDefault: '기본 간소화',
      navMoreTip: '"더 보기"에 설정 진입점이 있어 항상 표시됩니다',
      secSidebar: '우측 사이드바 및 검색', hideSidebar: '우측 트렌드 및 추천 숨김',
      hideSidebarDesc: '타임라인 공간을 넓게 사용합니다.',
      rightAlignSidebar: '오른쪽 끝에 맞춤', hidePremiumUpsell: 'Premium 안내 숨김',
      hideGrok: 'Grok 창 숨김', hideChatDrawer: '채팅 창 숨김', hideTitleCount: '탭 미읽음 수 숨김',
      searchBar: '우측 검색창', searchDefault: '기본', searchTransparent: '투명', searchHidden: '숨김',
      secSidebarMat: '플로팅 바 및 팝업 재질', floatingSidebars: '플로팅 사이드바 카드',
      floatingSidebarsDesc: '좌우 바를 둥근 플로팅 카드로 표시합니다.',
      sidebarMode: '사이드바/팝업 재질', sidebarOpacity: 'UI 불투명도', sidebarBlur: 'UI 블러 강도',
      secCorners: '모서리 둥글기', cornerSquare: '직각', cornerStd: '기본', cornerRound: '둥글게',
      cornersNote: '타임라인 둥글기는 "플로팅 타임라인 카드"를 켜야 적용됩니다. 수치 더블클릭으로 초기화.',
      rTimeline: '타임라인 (플로팅 전용)', rNav: '좌측 메뉴', rSidebar: '우측 바',
      rFloating: '팝업 및 탭', rItem: '메뉴 항목 및 버튼',
      secText: '텍스트 및 투명도', readingTextTone: '투명 타임라인 글자색',
      toneAuto: '자동', toneLight: '밝게', toneDark: '어둡게',
      systemFont: '시스템 글꼴 사용', systemFontDesc: 'X Chirp 대신 OS 기본 글꼴을 사용합니다.',
      ignoreReduced: 'OS "투명도 줄이기" 무시',
      ignoreReducedDesc: '시스템 설정과 관계없이 투명 유리 효과를 유지합니다.',
      secCursor: '마그네틱 글래스 커서', cursorMode: '커서 모드',
      cursorOff: '끔', cursorGlass: '글래스 커서', cursorOnly: '글래스만 (OS 숨김)',
      cursorHint: '버튼에 흡착되고 텍스트에서 I-빔으로 전환됩니다.',
      secHideContent: '콘텐츠 숨김 (선택 시 숨김)',
      hideAds: '광고', hideSuggestions: '팔로우 추천', hideTimelineModules: '탐색 추천 블록',
      hidePaidPartnerships: '유료 파트너십', hideAIGenerated: 'AI 생성 게시물',
      hideReposts: '재게시', hideQuotes: '인용 게시물', hideReplies: '답글',
      hideContentNote: '재게시 / 인용 / 답글은 홈과 리스트에 적용됩니다.',
      secHideMetrics: '수치 및 홈 요소 숨김',
      hideViewCount: '조회수', hideReplyCount: '답글 수', hideRepostCount: '재게시 수',
      hideLikeCount: '마음에 들어요 수', hideFollowCount: '팔로워/팔로잉 수',
      hideTopTabs: '홈 탭 바', hideComposer: '홈 작성창', zen: '집중 작성 (Zen)',
      hideMetricsNote: '숫자를 숨겨도 모든 버튼은 정상 작동합니다.',
      secSorting: '기본 탭 및 정렬',
      defaultFollowing: '홈 기본값 "팔로잉"', followingRecent: '팔로잉 최신순 유지',
      searchLatest: '검색 기본값 "최신"', repliesLatest: '답글 기본값 "최신"',
      sortingNote: '해당 페이지에서 직접 전환한 탭/정렬은 유지됩니다.',
      secPostDisplay: '게시물 표시 및 공유', postTimeMode: '시간 형식',
      timeRel: '상대', timeAbs: '절대', timeMix: '24시간 혼합',
      imageGrid: '다중 이미지 그리드', linkHeadlines: '링크 카드 제목 표시',
      skipTco: 't.co 우회 직결', linkPostCounts: '인용/재게시 수 링크화',
      shareCopy: '공유 메뉴 링크 복사', shareNative: '기본만', shareBoth: 'FixupX 추가', shareReplace: 'FixupX만',
      secKeywords: '키워드 및 인용 차단',
      keywordsTitle: '키워드 포함 게시물 숨기기 (기기 전용)',
      keywordsDesc: '한 줄에 하나, 대소문자 무시, /정규식/플래그 지원.',
      muteQuotes: '특정 게시물 인용 숨기기',
      muteQuotesDesc: '게시물 공유 메뉴에서 추가 (최대 500개).',
      secDownload: '미디어 다운로드', mediaDownloadEnabled: '다운로드 버튼 표시',
      rightClickSaveOrig: 'Alt + 우클릭 원본 저장',
      rightClickSaveOrigDesc: '게시물 이미지 위에서 Alt + 우클릭하면 최고 화질 원본 이미지를 바로 저장합니다 (일반 우클릭은 유지).',
      tplTitle: '파일명 템플릿 (토큰 클릭으로 삽입)',
      tplNote: 'Shift+클릭 다시 저장 · Alt+클릭 화질 선택.',
      tplPreview: '미리보기: {name}',
      historyTitle: '다운로드 기록', historyMore: '더 보기', historyClear: '기록 비우기',
      secActionOrder: '작업 버튼 순서 재정렬', actionOrderReset: '기본 순서',
      actionOrderNote: '드래그하거나 화살표로 버튼 순서를 변경하고, 눈 아이콘으로 각 버튼을 숨기거나 표시할 수 있습니다.',
      actionHide: '{name} 숨기기', actionShow: '{name} 표시',
      actReply: '답글', actRepost: '재게시', actLike: '좋아요', actViews: '조회',
      actBookmark: '북마크', actShare: '공유', actGrok: 'Grok', actScreenshot: '스크린샷', actDownload: '다운로드',
      dlNoMedia: '이 게시물에 미디어가 없습니다',
      secScreenshot: '게시물 스크린샷', postScreenshot: '스크린샷 버튼 표시',
      postScreenshotDesc: 'PNG 캡처. Alt+클릭으로 고급 스크린샷 스튜디오를 엽니다.',
      screenshotAction: '기본 클릭 동작', actCopy: '복사', actDl: 'PNG 저장', actBoth: '복사 및 저장',
      screenshotThread: '상위 게시물 포함', screenshotFullText: '전체 글 펼치기',
      screenshotExcerpt: '선택 텍스트 발췌 카드', screenshotFooter: 'QR 정보 푸터',
      screenshotNote: 'Shift+클릭 바로 저장 · Alt+클릭 고급 스크린샷 스튜디오 열기.',
      secAudio: '동영상 볼륨 및 밸런스', rememberVideoVolume: '동영상 볼륨 기억',
      rememberVideoVolumeDesc: '플레이어에서 조절한 볼륨을 이후 동영상에도 적용합니다.',
      volumeLabel: '저장 볼륨', balanceVideoAudio: '자동 음량 밸런스',
      balanceVideoAudioDesc: '큰 소리는 낮추고 작은 소리는 높입니다 (로컬 처리).',
      secLanguage: '언어', langLabel: '인터페이스 언어',
      langAuto: '자동 (X 언어 따름)',
      secBackup: '백업 및 복원', exportBtn: 'JSON 내보내기', importBtn: 'JSON 가져오기', resetBtn: '초기화',
      backupNote: '설정, 배경, 볼륨, 다운로드 기록을 포함합니다. 초기화 시 기록과 동기화 연결은 유지됩니다.',
      secSync: '기기 간 동기화', syncProvider: '동기화 서비스', syncUrl: '동기화 URL',
      syncKey: '동기화 키', syncUser: '사용자 이름', syncPass: '앱 비밀번호',
      syncNow: '지금 동기화', syncTest: '연결 테스트', syncSave: '연결 저장', syncDiscard: '초안 버리기',
      syncAuto: '자동 동기화', syncAutoDesc: '열 때, 변경 후, 매분 자동 병합 동기화합니다.',
      secCSS: '고급 · 사용자 CSS (실시간)', cssTitle: '스타일시트',
      cssDesc: '입력 즉시 페이지에 미리보기되며 포커스 해제 시 저장됩니다.',
      cssPlaceholder: '/* CSS 입력 시 즉시 반영 */',
      cssReview: '클라우드 CSS 보기', cssAccept: '클라우드 CSS 적용', cssKeep: '로컬 CSS 유지',
      secExp: '성능 실험실 (기기 전용)',
      expCV: '화면 밖 게시물 레이아웃 생략 (content-visibility)',
      expCVDesc: '화면 밖 타임라인 게시물의 렌더링 비용을 줄입니다.',
      expAnim: 'X 기본 버튼/탭 애니메이션 끄기',
      expAnimDesc: '불필요한 CSS 전환 효과를 비활성화합니다.',
      expContain: '우측 사이드바 카드 격리 (contain)',
      expContainDesc: '우측 모듈의 레이아웃 재계산 범위를 제한합니다.',
      expDefer: '화면 밖 이미지 디코딩 및 동영상 프리로드 지연',
      expDeferDesc: 'decoding="async", loading="lazy", preload="none"을 적용합니다.',
      expEmpty: '실험 기능이 없습니다.',
      expNote: '문제 발생 시 Tampermonkey 메뉴에서 "모든 실험 기능 끄기"를 사용하세요.',
      secSupport: '프로젝트 응원', starToggle: 'GitHub Star 안내 표시',
      starToggleDesc: '우측 하단에 GitHub 링크를 표시하며 계정 정보를 읽지 않습니다.',
      shotStudioTitle: '스크린샷 스튜디오',
      shotMode: '모드', shotModeThread: '스레드 / 다중', shotModeSingle: '단일 게시물', shotModeExcerpt: '텍스트 발췌',
      shotStyle: '테마 및 캔버스', styleAuto: 'X 테마', styleLight: '라이트', styleDark: '다크',
      styleGradient: '소프트 그라데이션', styleSunset: '선셋 메쉬', styleMidnight: '미드나잇',
      shotLayout: '배치 모드', layoutStack: '세로 정렬', layoutGrid: '2열 나란히', layoutFree: '자유 배치',
      shotPosts: '포함할 게시물 및 순서', shotParts: '게시물 구성 요소',
      partHeader: '작성자', partText: '본문', partMedia: '미디어', partQuote: '인용/카드', partMetrics: '작업 바',
      shotApplyAll: '전체 적용', shotResetFree: '자동 정렬',
      shotEdge: '여백 및 테두리', shotPad: '바깥 여백', shotGap: '게시물 간격', shotRadius: '카드 둥글기',
      shotWidth: '카드 너비', shotShadow: '그림자', shotBorder: '테두리', shotFooter: 'QR 푸터',
      shotFullText: '전체 글 펼치기', shotPreview: '실시간 미리보기', shotRefresh: '새로고침',
      shotCopy: 'PNG 복사', shotDownload: 'PNG 저장', shotBoth: '복사 및 저장', shotCancel: '취소',
      shotMainBadge: '원본', shotCurrentBadge: '현재', shotDragHint: '캔버스에서 카드를 자유롭게 드래그해 배치하세요',
      copyFixup: 'FixupX 링크 복사', muteQuotesMenu: '이 게시물의 인용 숨기기',
      revealHidden: '숨겨진 게시물 (조건: "{rule}")',
      starTitle: 'X 미니멀이 마음에 드시나요?',
      starBody: 'GitHub에서 Star를 눌러 주시면 개발에 큰 힘이 됩니다.',
      starGo: 'GitHub 열기', starDismiss: '닫기',
      starNote: '단순 링크이며 GitHub 계정 정보는 읽지 않습니다.',
      dblReset: '더블클릭으로 기본값 복원',
      timelineRadiusHint: '타임라인 둥글기는 "플로팅 타임라인 카드"를 켜야 조절할 수 있습니다.',
      dropBadImg: '6 MiB 이하의 PNG, JPEG, WebP, GIF 또는 AVIF 이미지를 드롭하세요.',
      dropReadErr: '드롭한 이미지를 읽지 못했습니다.',
      saveFailed: '저장 실패: {msg}',
      moveUp: '위로 이동', moveDown: '아래로 이동',
      historyCount: '{n}개',
      historySummary: '게시물 {posts}개, 미디어 {media}개 기록됨.',
      historyEmpty: '아직 다운로드 기록이 없습니다.',
      historyRemove: '기록 삭제',
      audioIdle: '동영상을 재생하면 음량 균형이 활성화됩니다.',
      glassWebgl: '전체 굴절 (WebGL)', glassComposite: '전체 굴절 (컴포지터)',
      glassBlur: '반투명 유리', glassSolid: '단색 배경', glassOff: '비활성',
      glassNoBg: '먼저 배경 이미지를 선택하세요', glassBgOff: '배경 이미지가 꺼져 있음',
      glassNotPage: '이 페이지에서는 미적용', glassCurrent: '현재: {state}',
      glassSidesNoBg: '사이드바: 배경 이미지 설정 후 굴절 적용',
      glassFloatingLite: '팝업 / 탭: 경량 모드',
      audioOff: '음량 균형이 꺼져 있습니다 (기본 오디오 사용).',
      audioGesture: '플레이어를 클릭하여 음량 균형을 활성화하세요.',
      audioActive: '음량 균형이 활성화되었습니다.',
      audioUnsafe: '이 미디어는 기본 오디오를 유지하며 음량 기억은 계속 작동합니다.',
      syncKeySaved: '저장됨 (비워두면 현재 키 유지)',
      syncKeyHint: 'configureSync로 생성한 키 붙여넣기',
      syncPassSaved: '저장됨 (비워두면 현재 비밀번호 유지)',
      syncPassHint: 'WebDAV 앱 비밀번호',
      syncDestSaved: '"지금 동기화"는 저장된 연결 사용: {dest}',
      syncDestNone: '저장된 연결이 없습니다.',
      syncDraftWarn: '저장되지 않은 연결 변경사항이 있습니다. 동기화 전에 저장하거나 취소하세요.',
      syncDraftAutoNote: ' 자동 동기화는 저장된 연결을 사용합니다.',
      syncLastOk: '마지막 동기화: {time}',
      syncNever: '아직 동기화되지 않음.',
      imgInvalidUrl: 'HTTPS 이미지 URL을 사용하거나 PNG, JPEG, WebP, GIF, AVIF 이미지를 선택하세요.',
      imgLoading: '이미지 불러오는 중…',
      imgTimeout: '이미지 불러오기 시간이 초과되었습니다. URL과 연결을 확인하세요.',
      imgLoadFail: '이미지를 불러오지 못했습니다. URL이 이미지를 직접 반환하는지 확인하세요.',
      imgExported: '설정, 배경 이미지 및 다운로드 기록을 내보냈습니다.',
      syncNeedConfig: '먼저 동기화 연결을 설정하세요.',
      syncRunning: '병합 및 동기화 중…',
      syncDone: '동기화 완료 · {time}',
      syncFail: '동기화에 실패했습니다. 로컬 데이터는 유지됩니다.',
      syncConfigSaveFail: '동기화 연결 설정 저장에 실패했습니다.',
      syncSavedOk: '연결이 저장되었습니다. "테스트" 또는 "지금 동기화"로 확인하세요.',
      syncDiscarded: '연결 초안을 취소했습니다.',
      syncTargetDraft: '저장되지 않은 초안',
      syncTargetSaved: '저장된 연결',
      syncTesting: '{target} 테스트 중…',
      syncTestOkEmpty: '{target} 테스트 성공. 클라우드에 아직 데이터가 없으며 첫 동기화 시 생성됩니다.',
      syncTestOkData: '{target} 테스트 성공. 클라우드 데이터를 읽을 수 있습니다.',
      syncTestFail: '{target} 테스트 실패: {msg}',
    },
    'zh-Hant': {
      menuOpen: 'X 極簡設定',
      menuResetExp: 'X 極簡：關閉所有實驗性功能',
      launcherLabel: '介面設定',
      studioTitle: 'X 極簡編輯器',
      tabCanvas: '畫布', tabClean: '淨化', tabTools: '工具', tabSystem: '系統',
      zoneTimeline: '時間線', zoneWallpaper: '背景', zoneNav: '左導覽', zoneSidebar: '右側欄', zoneCorners: '圓角質感',
      wfNav: '導覽', wfTimeline: '時間線', wfSidebar: '右欄',
      wfShown: '顯示', wfHidden: '已隱藏', wfExpanded: '展開', wfHover: '停留', wfIcons: '圖示',
      pickTooltip: '點選畫面區塊以編輯（所見即所得）',
      compareTooltip: '對比 X 原貌（不影響已儲存設定）',
      searchTooltip: '搜尋設定（/）',
      closeTooltip: '關閉編輯器',
      compareBanner: '正在對比 X 原貌（未修改設定）',
      compareExit: '恢復預覽',
      pickBanner: '移動並點擊 X 頁面任一區塊即可編輯',
      pickExit: '結束',
      searchPlaceholder: '搜尋任何設定、關鍵字或英文…',
      searchEmpty: '找不到符合「{q}」的設定。',
      collapse: '收合', expand: '展開編輯器',
      powerOn: '啟用中', powerOff: '已停用',
      dockLeft: '置左', dockRight: '置右',
      dockLeftMsg: '編輯器已靠左停靠。', dockRightMsg: '編輯器已靠右停靠。',
      savedMsg: '已即時預覽並儲存',
      readyMsg: '任何調整皆即時套用，可點上方游標圖示「點選頁面區塊」直接編輯。',
      comparingMsg: '正在對比 X 原始介面（未更動已儲存設定）。',
      restoredMsg: '已恢復 X 極簡即時預覽。',
      alreadyOffMsg: 'X 極簡目前已是停用狀態。',
      jumpedMsg: '已跳轉至「{label}」設定。',
      pickLabelVideo: '影片與音訊', pickLabelNav: '左側導覽', pickLabelSidebar: '右側欄與搜尋',
      pickLabelPost: '貼文與時間線', pickLabelTimeline: '時間線版面與材質', pickLabelBg: '背景畫布',
      pickLabelOverlay: '浮窗與選單材質',
      secPresets: '一鍵風格變體',
      presetReading: '專注閱讀', presetReadingDesc: '置中時間線・隱藏右欄',
      presetGlass: '透視玻璃', presetGlassDesc: '懸浮卡片・Liquid 折射',
      presetLow: '純淨實色', presetLowDesc: '無毛玻璃・低耗能',
      presetNative: '原生 X 外觀', presetNativeDesc: '還原三欄與外觀・保留過濾',
      presetUndo: '復原「{name}」', presetAlready: '目前畫面已符合「{name}」。',
      presetApplied: '已切換至「{name}」。', presetUndone: '已復原「{name}」。',
      secWireframe: '選擇要調整的畫面區域',
      secTimelineLayout: '時間線版面', width: '時間線寬度',
      floatingTimeline: '懸浮時間線卡片', centerTimeline: '水平置中',
      stickyHeader: '固定頂部標頭', removeBorders: '無兩側框線', removePostBorders: '無貼文分隔線',
      secTimelineMaterial: '時間線材質', timelineMode: '背景材質',
      modeSolid: '實色', modeGlass: '毛玻璃', modeLiquid: 'Liquid Glass',
      liquidTier: '折射效能', sidebarTier: '側欄折射效能',
      tierAuto: '自動', tierAutoDesc: '流暢度不足時自動逐層降級',
      tierFull: '永不降級', tierFullDesc: '捲動與移動時皆維持完整折射',
      tierMove: '第一層', tierMoveDesc: '移動時暫隱折射邊，靜止後恢復',
      tierLite: '第二層', tierLiteDesc: '停用折射，僅保留模糊',
      opacity: '不透明度', blur: '模糊強度',
      reducedNote: '系統已開啟「減少透明度」，時間線目前為實色；可在「圓角質感」選擇忽略此系統設定。',
      secWallpaper: '背景圖片畫布', showBackground: '顯示背景圖片',
      showBackgroundDesc: '關閉後恢復 X 原本底色，已選圖片會保留。',
      dropHint: '支援拖放圖片至此，或點下方選取（上限 6 MiB）',
      pickImage: '選擇本機圖片', clearImage: '移除圖片',
      imageUrlLabel: '或貼上圖片網址', apply: '套用',
      bgFit: '排列方式', fitCover: '填滿', fitContain: '完整', fitRepeat: '平鋪',
      bgPos: '對齊位置', posTop: '靠上', posCenter: '置中', posBottom: '靠下',
      bgDim: '背景壓暗',
      imgNone: '尚未設定背景圖片', imgLocal: '已儲存本機背景圖片', imgUrl: '已設定網址背景圖片',
      secNavBehavior: '導覽行為與位置', navAlignLeft: '貼齊視窗左緣', centerNav: '垂直置中',
      autoCollapseNav: '窄窗自動收合', hideLogo: '隱藏 X 標誌', hideUnread: '隱藏未讀紅點',
      hidePostButton: '隱藏發文按鈕', navLabels: '導覽文字',
      lblAlways: '持續顯示', lblHover: '停留展開', lblHidden: '僅圖示',
      secNavItems: '顯示的導覽項目', navAll: '全顯示', navDefault: '精簡預設',
      navMoreTip: '「更多」含設定入口，固定顯示',
      secSidebar: '右側欄與搜尋列', hideSidebar: '隱藏右側趨勢與推薦欄',
      hideSidebarDesc: '隱藏後可讓時間線擁有更寬敞的空間。',
      rightAlignSidebar: '貼齊視窗右緣', hidePremiumUpsell: '隱藏 Premium 推銷',
      hideGrok: '隱藏 Grok 浮窗', hideChatDrawer: '隱藏聊天浮窗', hideTitleCount: '隱藏分頁未讀數',
      searchBar: '右欄搜尋列', searchDefault: '原生顯示', searchTransparent: '透明背景', searchHidden: '完全隱藏',
      secSidebarMat: '懸浮側欄與浮窗材質', floatingSidebars: '懸浮側欄卡片',
      floatingSidebarsDesc: '將左右兩欄變成浮在背景上的圓角卡片。',
      sidebarMode: '側欄／分頁／浮窗材質', sidebarOpacity: '介面不透明度', sidebarBlur: '介面模糊強度',
      secCorners: '元件圓角', cornerSquare: '直角', cornerStd: '標準', cornerRound: '圓潤',
      cornersNote: '時間線圓角僅在開啟「懸浮時間線卡片」時生效；雙擊數值標籤可恢復預設。',
      rTimeline: '時間線（僅懸浮模式）', rNav: '左側導覽欄', rSidebar: '右側欄',
      rFloating: '浮窗與分頁', rItem: '導覽項目與按鈕',
      secText: '文字與透明度', readingTextTone: '透明時間線文字配色',
      toneAuto: '依背景自動', toneLight: '淺色', toneDark: '深色',
      systemFont: '使用系統字體', systemFontDesc: '以作業系統預設字體取代 X 的 Chirp。',
      ignoreReduced: '忽略系統「減少透明度」',
      ignoreReducedDesc: '系統開啟減少透明度時仍維持透明玻璃效果。',
      secCursor: '玻璃游標', cursorMode: '磁吸與文字游標',
      cursorOff: '關閉', cursorGlass: '玻璃游標', cursorOnly: '僅玻璃（隱藏系統）',
      cursorHint: '吸附連結與按鈕；原生表單與影片上會自動恢復系統游標。',
      secHideContent: '隱藏內容（點亮即隱藏）',
      hideAds: '廣告貼文', hideSuggestions: '推薦追蹤與主題', hideTimelineModules: '探索更多區塊',
      hidePaidPartnerships: '付費合作', hideAIGenerated: 'AI 生成貼文',
      hideReposts: '轉發', hideQuotes: '引用貼文', hideReplies: '回覆',
      hideContentNote: '「轉發 / 引用 / 回覆」適用於首頁與列表。',
      secHideMetrics: '隱藏互動數字與首頁元素',
      hideViewCount: '瀏覽次數', hideReplyCount: '回覆數', hideRepostCount: '轉發數',
      hideLikeCount: '喜歡數', hideFollowCount: '追蹤／粉絲數',
      hideTopTabs: '首頁分頁列', hideComposer: '首頁發文框', zen: '專注寫作 (Zen)',
      hideMetricsNote: '隱藏數字仍保留所有按讚、回覆與轉發按鈕功能。',
      secSorting: '自動分頁與排序',
      defaultFollowing: '首頁預設「正在跟隨」', followingRecent: '正在跟隨依時間排序',
      searchLatest: '搜尋預設「最新」', repliesLatest: '回覆預設「最新」',
      sortingNote: '你在該頁面手動切換其他分頁或排序時會自動尊重你的操作。',
      secPostDisplay: '貼文閱讀與分享', postTimeMode: '貼文時間格式',
      timeRel: '相對', timeAbs: '絕對', timeMix: '24h 混合',
      imageGrid: '多圖格狀排列', linkHeadlines: '顯示連結文章標題',
      skipTco: '連結略過 t.co', linkPostCounts: '引用／轉發數改連結',
      shareCopy: '分享選單複製連結', shareNative: '僅原生', shareBoth: '加入 FixupX', shareReplace: '僅 FixupX',
      secKeywords: '關鍵字與引用封鎖',
      keywordsTitle: '隱藏含有這些關鍵字的貼文（本機專用）',
      keywordsDesc: '每行一則，不分大小寫，亦支援正規表示式如 /劇透|結局/i。',
      muteQuotes: '隱藏引用指定貼文的貼文',
      muteQuotesDesc: '於貼文分享選單點「不看引用這則貼文的貼文」，上限 500 則。',
      secDownload: '媒體下載', mediaDownloadEnabled: '貼文操作列顯示下載鈕',
      rightClickSaveOrig: 'Alt + 右鍵存原圖',
      rightClickSaveOrigDesc: '在推文圖片上按住 Alt 並點右鍵，可直接下載最高畫質原圖（一般右鍵選單不受影響）。',
      tplTitle: '檔名樣板（點擊膠囊插入變數）',
      tplNote: 'Shift + 點擊強制重抓；Alt + 點擊選擇影片畫質。',
      tplPreview: '預覽：{name}',
      historyTitle: '下載紀錄', historyMore: '顯示更多', historyClear: '清空下載紀錄',
      secActionOrder: '貼文操作列按鈕排序', actionOrderReset: '恢復預設順序',
      actionOrderNote: '可拖曳或點上下箭頭調整所有貼文操作按鈕順序並均分間距，或點眼睛圖示直接隱藏／顯示按鈕。',
      actionHide: '隱藏{name}', actionShow: '顯示{name}',
      actReply: '回覆', actRepost: '轉發', actLike: '喜歡', actViews: '瀏覽',
      actBookmark: '書籤', actShare: '分享', actGrok: 'Grok', actScreenshot: '截圖', actDownload: '下載',
      dlNoMedia: '這則貼文沒有媒體',
      secScreenshot: '貼文截圖', postScreenshot: '顯示截圖按鈕',
      postScreenshotDesc: '轉存高畫質 PNG；按住 Alt 點擊開啟進階截圖工作室。',
      screenshotAction: '預設點擊動作', actCopy: '複製', actDl: '下載 PNG', actBoth: '複製並下載',
      screenshotThread: '包含被回覆貼文', screenshotFullText: '先展開全文',
      screenshotExcerpt: '選字摘錄卡片', screenshotFooter: 'QR code 資訊卡',
      screenshotNote: 'Shift + 點擊直接下載；Alt + 點擊開啟進階截圖介面（多推文／自由排版／邊界樣式）。',
      secAudio: '影片音量與平衡', rememberVideoVolume: '記憶影片音量',
      rememberVideoVolumeDesc: '透過播放器音量條調整後自動套用到後續影片。',
      volumeLabel: '記憶音量', balanceVideoAudio: '自動音量平衡',
      balanceVideoAudioDesc: '壓低過大聲並適度提升過小聲（本機 Web Audio 處理）。',
      secLanguage: '介面語言', langLabel: '顯示語言',
      langAuto: '自動（跟隨 X 語言）',
      secBackup: '備份與還原', exportBtn: '匯出 JSON', importBtn: '匯入還原', resetBtn: '恢復預設',
      backupNote: '匯出檔包含設定、背景圖片、影片音量與下載紀錄；恢復預設不影響下載紀錄與同步連線。',
      secSync: '跨裝置同步', syncProvider: '同步服務', syncUrl: '同步網址',
      syncKey: '同步密鑰', syncUser: '使用者名稱', syncPass: '應用程式密碼',
      syncNow: '立即同步', syncTest: '測試連線', syncSave: '儲存連線', syncDiscard: '捨棄草稿',
      syncAuto: '自動同步', syncAutoDesc: '開頁、變更後與每分鐘自動合併同步。',
      secCSS: '進階 · 自訂 CSS（即時預覽）', cssTitle: '樣式表程式碼',
      cssDesc: '輸入當下即時套用於 X 畫面，離開輸入框自動儲存。',
      cssPlaceholder: '/* 輸入 CSS 立即預覽 */',
      cssReview: '查看雲端 CSS', cssAccept: '套用雲端 CSS', cssKeep: '保留本機 CSS',
      secExp: '效能實驗室（本機專用，不同步）',
      expCV: '略過畫面外貼文排版（content-visibility）',
      expCVDesc: '跳過可視範圍外貼文的排版與繪製，降低重排耗時。',
      expAnim: '停用 X 原生按鈕與分頁轉場動畫',
      expAnimDesc: '關閉 X 主介面互動元素的 CSS 動畫與轉場。',
      expContain: '隔離右側欄區塊排版（contain）',
      expContainDesc: '為右側欄卡片加上 layout/style/paint 隔離與延遲繪製。',
      expDefer: '延遲畫面外圖片解碼與影片預載',
      expDeferDesc: '補上 decoding="async"、loading="lazy" 與 preload="none"。',
      expEmpty: '目前沒有實驗性功能。',
      expNote: '若異常可從 Tampermonkey 選單點「X 極簡：關閉所有實驗性功能」重置。',
      secSupport: '支持專案', starToggle: '顯示 GitHub Star 提示',
      starToggleDesc: '於畫面角落顯示星星連結，不讀取任何帳號資訊。',
      shotStudioTitle: '進階截圖工作室',
      shotMode: '截圖模式', shotModeThread: '串文／多推文', shotModeSingle: '單則貼文', shotModeExcerpt: '選字摘錄',
      shotStyle: '樣式與背景', styleAuto: 'X 主題', styleLight: '純白卡片', styleDark: '純黑卡片',
      styleGradient: '柔和漸層', styleSunset: '日落彩光', styleMidnight: '午夜深藍',
      shotLayout: '排版模式', layoutStack: '垂直串列', layoutGrid: '雙欄並排', layoutFree: '自由排版',
      shotPosts: '選取推文與順序', shotParts: '本則截取內容',
      partHeader: '作者頭像', partText: '正文', partMedia: '圖片影片', partQuote: '引用/卡片', partMetrics: '底部操作列',
      shotApplyAll: '套用至全部', shotResetFree: '自動對齊',
      shotEdge: '邊界與外框排版', shotPad: '畫布外邊距', shotGap: '推文間距', shotRadius: '卡片圓角',
      shotWidth: '卡片寬度', shotShadow: '卡片陰影', shotBorder: '外框邊線', shotFooter: 'QR 資訊卡',
      shotFullText: '先展開全文', shotPreview: '即時預覽', shotRefresh: '重新預覽',
      shotCopy: '複製 PNG', shotDownload: '下載 PNG', shotBoth: '複製並下載', shotCancel: '取消',
      shotMainBadge: '主推文', shotCurrentBadge: '目前', shotDragHint: '自由排版模式：直接拖曳畫布上的推文卡片調整位置',
      copyFixup: '複製 FixupX 連結', muteQuotesMenu: '不看引用這則貼文的貼文',
      revealHidden: '已隱藏一則貼文（符合「{rule}」）',
      starTitle: '喜歡 X 極簡嗎？',
      starBody: '到 GitHub 幫專案點個 Star，讓更多人找到它，也是作者繼續維護的動力。',
      starGo: '前往 GitHub', starDismiss: '不再顯示',
      starNote: '這只是一般連結，腳本不會讀取你的 GitHub 帳號，也不會送出任何資料。',
      dblReset: '雙擊恢復預設值',
      timelineRadiusHint: '時間線圓角需先開啟「懸浮時間線卡片」才可調整。',
      dropBadImg: '請拖放 6 MiB 以下的 PNG、JPEG、WebP、GIF 或 AVIF 圖片。',
      dropReadErr: '讀取拖放的圖片失敗。',
      saveFailed: '儲存失敗：{msg}',
      moveUp: '上移', moveDown: '下移',
      historyCount: '{n} 則',
      historySummary: '已記錄 {posts} 則貼文、{media} 個媒體。',
      historyEmpty: '尚無下載紀錄。',
      historyRemove: '移除這筆紀錄',
      audioIdle: '播放影片後啟用音量平衡。',
      glassWebgl: '完整折射（WebGL）', glassComposite: '完整折射（合成器）',
      glassBlur: '毛玻璃', glassSolid: '實色背景', glassOff: '未顯示',
      glassNoBg: '請先選擇背景圖片', glassBgOff: '背景圖片已關閉',
      glassNotPage: '此頁面未套用效果', glassCurrent: '目前：{state}',
      glassSidesNoBg: '兩側：設定背景圖片後才會套用折射',
      glassFloatingLite: '浮窗／分頁：輕量模式',
      audioOff: '已關閉音量平衡，使用播放器原音。',
      audioGesture: '請點擊播放器以啟用音量平衡。',
      audioActive: '已啟用音量平衡。',
      audioUnsafe: '這段媒體保留原生音訊，音量記憶仍可使用。',
      syncKeySaved: '已儲存；留白保留目前的密鑰',
      syncKeyHint: '貼上 configureSync 產生的密鑰',
      syncPassSaved: '已儲存；留白保留目前的密碼',
      syncPassHint: 'WebDAV 應用程式密碼',
      syncDestSaved: '「立即同步」使用已儲存的連線：{dest}',
      syncDestNone: '尚未儲存連線。',
      syncDraftWarn: '連線有未儲存的變更，請先儲存或捨棄草稿，才能立即同步或開啟自動同步。',
      syncDraftAutoNote: '自動同步仍使用已儲存的連線。',
      syncLastOk: '上次同步：{time}',
      syncNever: '尚未同步。',
      imgInvalidUrl: '請使用 HTTPS 圖片網址，或選擇 PNG、JPEG、WebP、GIF、AVIF 圖片。',
      imgLoading: '正在載入圖片…',
      imgTimeout: '圖片載入逾時，請檢查網址與連線。',
      imgLoadFail: '圖片載入失敗，請確認網址可直接顯示圖片。',
      imgExported: '已匯出設定、背景與下載紀錄。',
      syncNeedConfig: '請先設定同步連線。',
      syncRunning: '正在合併並同步…',
      syncDone: '同步完成 · {time}',
      syncFail: '同步失敗，本機資料已保留。',
      syncConfigSaveFail: '同步連線設定儲存失敗。',
      syncSavedOk: '已儲存連線。按「測試連線」或「立即同步」確認設定。',
      syncDiscarded: '已捨棄連線草稿。',
      syncTargetDraft: '未儲存的草稿',
      syncTargetSaved: '已儲存的連線',
      syncTesting: '正在測試{target}…',
      syncTestOkEmpty: '{target}測試成功。雲端還沒有同步資料，第一次同步時會建立。',
      syncTestOkData: '{target}測試成功。雲端資料可以讀取。',
      syncTestFail: '{target}測試失敗：{msg}',
    },
    'zh-Hans': {
      menuOpen: 'X 极简设置',
      menuResetExp: 'X 极简：关闭所有实验性功能',
      launcherLabel: '界面设置',
      studioTitle: 'X 极简编辑器',
      tabCanvas: '画布', tabClean: '净化', tabTools: '工具', tabSystem: '系统',
      zoneTimeline: '时间线', zoneWallpaper: '背景', zoneNav: '左导航', zoneSidebar: '右侧栏', zoneCorners: '圆角质感',
      wfNav: '导航', wfTimeline: '时间线', wfSidebar: '右栏',
      wfShown: '显示', wfHidden: '已隐藏', wfExpanded: '展开', wfHover: '悬停', wfIcons: '图标',
      pickTooltip: '点选画面区域以编辑（所见即所得）',
      compareTooltip: '对比 X 原貌（不影响已保存设置）',
      searchTooltip: '搜索设置（/）',
      closeTooltip: '关闭编辑器',
      compareBanner: '正在对比 X 原貌（未修改设置）',
      compareExit: '恢复预览',
      pickBanner: '移动并点击 X 页面任意区域即可编辑',
      pickExit: '结束',
      searchPlaceholder: '搜索任意设置、关键词或英文…',
      searchEmpty: '找不到符合“{q}”的设置。',
      collapse: '收起', expand: '展开编辑器',
      powerOn: '启用中', powerOff: '已停用',
      dockLeft: '靠左', dockRight: '靠右',
      dockLeftMsg: '编辑器已靠左停靠。', dockRightMsg: '编辑器已靠右停靠。',
      savedMsg: '已实时预览并保存',
      readyMsg: '任意调整均实时生效，可点上方指针图标直接点选页面区域编辑。',
      comparingMsg: '正在对比 X 原始界面（未改动已保存设置）。',
      restoredMsg: '已恢复 X 极简实时预览。',
      alreadyOffMsg: 'X 极简当前已是停用状态。',
      jumpedMsg: '已跳转至“{label}”设置。',
      pickLabelVideo: '视频与音频', pickLabelNav: '左侧导航', pickLabelSidebar: '右侧栏与搜索',
      pickLabelPost: '帖子与时间线', pickLabelTimeline: '时间线布局与材质', pickLabelBg: '背景画布',
      pickLabelOverlay: '浮窗与菜单材质',
      secPresets: '一键风格变体',
      presetReading: '专注阅读', presetReadingDesc: '居中时间线 · 隐藏右栏',
      presetGlass: '透视玻璃', presetGlassDesc: '悬浮卡片 · Liquid 折射',
      presetLow: '纯净实色', presetLowDesc: '无毛玻璃 · 低耗能',
      presetNative: '原生 X 外观', presetNativeDesc: '还原三栏外观 · 保留过滤',
      presetUndo: '撤回“{name}”', presetAlready: '当前画面已符合“{name}”。',
      presetApplied: '已切换至“{name}”。', presetUndone: '已撤回“{name}”。',
      secWireframe: '选择要调整的画面区域',
      secTimelineLayout: '时间线布局', width: '时间线宽度',
      floatingTimeline: '悬浮时间线卡片', centerTimeline: '水平居中',
      stickyHeader: '固定顶部栏', removeBorders: '无两侧边框', removePostBorders: '无帖子分隔线',
      secTimelineMaterial: '时间线材质', timelineMode: '背景材质',
      modeSolid: '实色', modeGlass: '毛玻璃', modeLiquid: 'Liquid Glass',
      liquidTier: '折射性能', sidebarTier: '侧栏折射性能',
      tierAuto: '自动', tierAutoDesc: '流畅度不足时自动逐层降级',
      tierFull: '永不降级', tierFullDesc: '滚动与移动时保持完整折射',
      tierMove: '第一层', tierMoveDesc: '移动时暂隐折射边，静止后恢复',
      tierLite: '第二层', tierLiteDesc: '停用折射，仅保留模糊',
      opacity: '不透明度', blur: '模糊强度',
      reducedNote: '系统已开启“减少透明度”，时间线当前为实色；可在“圆角质感”中忽略此系统设置。',
      secWallpaper: '背景图片画布', showBackground: '显示背景图片',
      showBackgroundDesc: '关闭后恢复 X 原底色，已选图片仍会保留。',
      dropHint: '支持拖放图片至此，或点击下方选取（上限 6 MiB）',
      pickImage: '选择本地图片', clearImage: '移除图片',
      imageUrlLabel: '或粘贴图片网址', apply: '应用',
      bgFit: '排列方式', fitCover: '铺满', fitContain: '完整', fitRepeat: '平铺',
      bgPos: '对齐位置', posTop: '靠上', posCenter: '居中', posBottom: '靠下',
      bgDim: '背景压暗',
      imgNone: '尚未设置背景图片', imgLocal: '已保存本地背景图片', imgUrl: '已设置网址背景图片',
      secNavBehavior: '导航行为与位置', navAlignLeft: '贴齐窗口左缘', centerNav: '垂直居中',
      autoCollapseNav: '窄窗自动收起', hideLogo: '隐藏 X 标志', hideUnread: '隐藏未读红点',
      hidePostButton: '隐藏发帖按钮', navLabels: '导航文字',
      lblAlways: '持续显示', lblHover: '悬停展开', lblHidden: '仅图标',
      secNavItems: '显示的导航项目', navAll: '全部显示', navDefault: '精简默认',
      navMoreTip: '“更多”包含设置入口，固定显示',
      secSidebar: '右侧栏与搜索栏', hideSidebar: '隐藏右侧趋势与推荐栏',
      hideSidebarDesc: '隐藏后可让时间线拥有更宽敞的空间。',
      rightAlignSidebar: '贴齐窗口右缘', hidePremiumUpsell: '隐藏 Premium 推广',
      hideGrok: '隐藏 Grok 浮窗', hideChatDrawer: '隐藏聊天浮窗', hideTitleCount: '隐藏标签页未读数',
      searchBar: '右栏搜索框', searchDefault: '原生显示', searchTransparent: '透明背景', searchHidden: '完全隐藏',
      secSidebarMat: '悬浮侧栏与浮窗材质', floatingSidebars: '悬浮侧栏卡片',
      floatingSidebarsDesc: '将左右两栏变为浮在背景上的圆角卡片。',
      sidebarMode: '侧栏／分页／浮窗材质', sidebarOpacity: '界面不透明度', sidebarBlur: '界面模糊强度',
      secCorners: '组件圆角', cornerSquare: '直角', cornerStd: '标准', cornerRound: '圆润',
      cornersNote: '时间线圆角仅在开启“悬浮时间线卡片”时生效；双击数值标签可恢复默认。',
      rTimeline: '时间线（仅悬浮模式）', rNav: '左侧导航栏', rSidebar: '右侧栏',
      rFloating: '浮窗与分页', rItem: '导航项目与按钮',
      secText: '文字与透明度', readingTextTone: '透明时间线文字配色',
      toneAuto: '随背景自动', toneLight: '浅色', toneDark: '深色',
      systemFont: '使用系统字体', systemFontDesc: '以操作系统默认字体替代 X 的 Chirp。',
      ignoreReduced: '忽略系统“减少透明度”',
      ignoreReducedDesc: '系统开启减少透明度时仍维持透明玻璃效果。',
      secCursor: '玻璃光标', cursorMode: '磁吸与文字光标',
      cursorOff: '关闭', cursorGlass: '玻璃光标', cursorOnly: '仅玻璃（隐藏系统）',
      cursorHint: '吸附链接与按钮；原生控件与视频上自动恢复系统光标。',
      secHideContent: '隐藏内容（点亮即隐藏）',
      hideAds: '广告帖子', hideSuggestions: '推荐关注与话题', hideTimelineModules: '探索更多区块',
      hidePaidPartnerships: '付费合作', hideAIGenerated: 'AI 生成帖子',
      hideReposts: '转发', hideQuotes: '引用帖子', hideReplies: '回复',
      hideContentNote: '“转发 / 引用 / 回复”适用于主页与列表。',
      secHideMetrics: '隐藏互动数字与主页元素',
      hideViewCount: '浏览次数', hideReplyCount: '回复数', hideRepostCount: '转发数',
      hideLikeCount: '喜欢数', hideFollowCount: '关注／粉丝数',
      hideTopTabs: '主页分页栏', hideComposer: '主页发帖框', zen: '专注写作 (Zen)',
      hideMetricsNote: '隐藏数字仍保留所有点赞、回复与转发操作。',
      secSorting: '自动分页与排序',
      defaultFollowing: '主页默认“正在关注”', followingRecent: '正在关注按时间排序',
      searchLatest: '搜索默认“最新”', repliesLatest: '回复默认“最新”',
      sortingNote: '你在当前页面手动切换其他分页或排序时会自动保留。',
      secPostDisplay: '帖子阅读与分享', postTimeMode: '帖子时间格式',
      timeRel: '相对', timeAbs: '绝对', timeMix: '24h 混合',
      imageGrid: '多图网格排列', linkHeadlines: '显示链接文章标题',
      skipTco: '链接跳过 t.co', linkPostCounts: '引用／转发数改链接',
      shareCopy: '分享菜单复制链接', shareNative: '仅原生', shareBoth: '加入 FixupX', shareReplace: '仅 FixupX',
      secKeywords: '关键词与引用屏蔽',
      keywordsTitle: '隐藏包含这些关键词的帖子（仅本机）',
      keywordsDesc: '每行一条，不区分大小写，也支持正则表达式如 /剧透|结局/i。',
      muteQuotes: '隐藏引用指定帖子的帖子',
      muteQuotesDesc: '在帖子分享菜单中选择屏蔽引用，最多保留 500 条。',
      secDownload: '媒体下载', mediaDownloadEnabled: '帖子操作栏显示下载钮',
      rightClickSaveOrig: 'Alt + 右键存原图',
      rightClickSaveOrigDesc: '在推文图片上按住 Alt 并右键点击，可直接下载最高画质原图（普通右键菜单不受影响）。',
      tplTitle: '文件名模板（点击胶囊插入变量）',
      tplNote: 'Shift + 点击强制重下；Alt + 点击选择视频画质。',
      tplPreview: '预览：{name}',
      historyTitle: '下载记录', historyMore: '显示更多', historyClear: '清空下载记录',
      secActionOrder: '帖子操作栏按钮排序', actionOrderReset: '恢复默认顺序',
      actionOrderNote: '可拖动或点上下箭头调整操作按钮顺序并均匀分配间距，或点眼睛图标直接隐藏／显示按钮。',
      actionHide: '隐藏{name}', actionShow: '显示{name}',
      actReply: '回复', actRepost: '转发', actLike: '喜欢', actViews: '浏览',
      actBookmark: '书签', actShare: '分享', actGrok: 'Grok', actScreenshot: '截图', actDownload: '下载',
      dlNoMedia: '这条帖子没有媒体',
      secScreenshot: '帖子截图', postScreenshot: '显示截图按钮',
      postScreenshotDesc: '导出高清 PNG；按住 Alt 点击打开高级截图工作室。',
      screenshotAction: '默认点击动作', actCopy: '复制', actDl: '下载 PNG', actBoth: '复制并下载',
      screenshotThread: '包含被回复主帖', screenshotFullText: '先展开全文',
      screenshotExcerpt: '选字摘录卡片', screenshotFooter: 'QR 信息卡',
      screenshotNote: 'Shift + 点击直接下载；Alt + 点击打开高级截图界面（多推文／自由排版／边界样式）。',
      secAudio: '视频音量与平衡', rememberVideoVolume: '记忆视频音量',
      rememberVideoVolumeDesc: '通过播放器音量条调整后自动应用到后续视频。',
      volumeLabel: '记忆音量', balanceVideoAudio: '自动音量平衡',
      balanceVideoAudioDesc: '压低过大音量并适度提升过小音量（本地 Web Audio 处理）。',
      secLanguage: '界面语言', langLabel: '显示语言',
      langAuto: '自动（跟随 X 语言）',
      secBackup: '备份与还原', exportBtn: '导出 JSON', importBtn: '导入还原', resetBtn: '恢复默认',
      backupNote: '导出包含设置、背景图片、视频音量与下载记录；恢复默认保留记录与同步连接。',
      secSync: '跨设备同步', syncProvider: '同步服务', syncUrl: '同步网址',
      syncKey: '同步密钥', syncUser: '用户名', syncPass: '应用密码',
      syncNow: '立即同步', syncTest: '测试连接', syncSave: '保存连接', syncDiscard: '舍弃草稿',
      syncAuto: '自动同步', syncAutoDesc: '开页、变更后与每分钟自动合并同步。',
      secCSS: '高级 · 自定义 CSS（实时预览）', cssTitle: '样式表代码',
      cssDesc: '输入时即时作用于 X 画面，离开输入框自动保存。',
      cssPlaceholder: '/* 输入 CSS 立即预览 */',
      cssReview: '查看云端 CSS', cssAccept: '应用云端 CSS', cssKeep: '保留本地 CSS',
      secExp: '性能实验室（仅本机，不同步）',
      expCV: '跳过屏幕外帖子排版（content-visibility）',
      expCVDesc: '跳过可视范围外帖子的排版与绘制，降低重排耗时。',
      expAnim: '停用 X 原生按钮与分页过渡动画',
      expAnimDesc: '关闭 X 主界面交互元素的 CSS 动画与过渡。',
      expContain: '隔离右侧栏区块排版（contain）',
      expContainDesc: '为右侧栏卡片添加 layout/style/paint 隔离与延迟绘制。',
      expDefer: '延迟屏幕外图片解码与视频预载',
      expDeferDesc: '补上 decoding="async"、loading="lazy" 与 preload="none"。',
      expEmpty: '当前没有实验性功能。',
      expNote: '若出现异常可从 Tampermonkey 菜单点“X 极简：关闭所有实验性功能”重置。',
      secSupport: '支持项目', starToggle: '显示 GitHub Star 提示',
      starToggleDesc: '在画面角落显示星星链接，不读取任何账号信息。',
      shotStudioTitle: '高级截图工作室',
      shotMode: '截图模式', shotModeThread: '串文／多推文', shotModeSingle: '单条帖子', shotModeExcerpt: '选字摘录',
      shotStyle: '样式与背景', styleAuto: 'X 主题', styleLight: '纯白卡片', styleDark: '纯黑卡片',
      styleGradient: '柔和渐变', styleSunset: '日落彩光', styleMidnight: '午夜深蓝',
      shotLayout: '排版模式', layoutStack: '垂直串列', layoutGrid: '双栏并排', layoutFree: '自由排版',
      shotPosts: '选取推文与顺序', shotParts: '本条截取内容',
      partHeader: '作者头像', partText: '正文', partMedia: '图片视频', partQuote: '引用/卡片', partMetrics: '底部操作栏',
      shotApplyAll: '应用到全部', shotResetFree: '自动对齐',
      shotEdge: '边界与外框排版', shotPad: '画布外边距', shotGap: '推文间距', shotRadius: '卡片圆角',
      shotWidth: '卡片宽度', shotShadow: '卡片阴影', shotBorder: '外框边线', shotFooter: 'QR 信息卡',
      shotFullText: '先展开全文', shotPreview: '实时预览', shotRefresh: '刷新预览',
      shotCopy: '复制 PNG', shotDownload: '下载 PNG', shotBoth: '复制并下载', shotCancel: '取消',
      shotMainBadge: '主推文', shotCurrentBadge: '当前', shotDragHint: '自由排版模式：直接拖动画布上的推文卡片调整位置',
      copyFixup: '复制 FixupX 链接', muteQuotesMenu: '不看引用这条帖子的帖子',
      revealHidden: '已隐藏一条帖子（匹配“{rule}”）',
      starTitle: '喜欢 X 极简吗？',
      starBody: '去 GitHub 帮项目点个 Star，让更多人发现它，也是作者继续维护的动力。',
      starGo: '前往 GitHub', starDismiss: '不再显示',
      starNote: '这只是普通链接，脚本不会读取你的 GitHub 账号，也不会发送任何数据。',
      dblReset: '双击恢复默认值',
      timelineRadiusHint: '时间线圆角需先开启“悬浮时间线卡片”才可调整。',
      dropBadImg: '请拖放 6 MiB 以下的 PNG、JPEG、WebP、GIF 或 AVIF 图片。',
      dropReadErr: '读取拖放的图片失败。',
      saveFailed: '保存失败：{msg}',
      moveUp: '上移', moveDown: '下移',
      historyCount: '{n} 条',
      historySummary: '已记录 {posts} 条帖子、{media} 个媒体。',
      historyEmpty: '暂无下载记录。',
      historyRemove: '移除此记录',
      audioIdle: '播放视频后启用音量平衡。',
      glassWebgl: '完整折射（WebGL）', glassComposite: '完整折射（合成器）',
      glassBlur: '毛玻璃', glassSolid: '纯色背景', glassOff: '未显示',
      glassNoBg: '请先选择背景图片', glassBgOff: '背景图片已关闭',
      glassNotPage: '此页面未应用效果', glassCurrent: '当前：{state}',
      glassSidesNoBg: '两侧：设置背景图片后才会应用折射',
      glassFloatingLite: '浮窗／标签页：轻量模式',
      audioOff: '已关闭音量平衡，使用播放器原音。',
      audioGesture: '请点击播放器以启用音量平衡。',
      audioActive: '已启用音量平衡。',
      audioUnsafe: '该媒体保留原生音频，音量记忆仍可使用。',
      syncKeySaved: '已保存；留空保留当前密钥',
      syncKeyHint: '粘贴 configureSync 生成的密钥',
      syncPassSaved: '已保存；留空保留当前密码',
      syncPassHint: 'WebDAV 应用密码',
      syncDestSaved: '“立即同步”使用已保存的连接：{dest}',
      syncDestNone: '尚未保存连接。',
      syncDraftWarn: '连接有未保存的更改，请先保存或舍弃草稿后再同步。',
      syncDraftAutoNote: '自动同步仍使用已保存的连接。',
      syncLastOk: '上次同步：{time}',
      syncNever: '尚未同步。',
      imgInvalidUrl: '请使用 HTTPS 图片网址，或选择 PNG、JPEG、WebP、GIF、AVIF 图片。',
      imgLoading: '正在加载图片…',
      imgTimeout: '图片加载超时，请检查网址与网络连接。',
      imgLoadFail: '图片加载失败，请确认网址可直接返回图片。',
      imgExported: '已导出设置、背景与下载记录。',
      syncNeedConfig: '请先配置同步连接。',
      syncRunning: '正在合并并同步…',
      syncDone: '同步完成 · {time}',
      syncFail: '同步失败，本地数据已保留。',
      syncConfigSaveFail: '同步连接设置保存失败。',
      syncSavedOk: '已保存连接。点击“测试”或“立即同步”确认设置。',
      syncDiscarded: '已舍弃连接草稿。',
      syncTargetDraft: '未保存的草稿',
      syncTargetSaved: '已保存的连接',
      syncTesting: '正在测试{target}…',
      syncTestOkEmpty: '{target}测试成功。云端还没有同步数据，首次同步时会自动创建。',
      syncTestOkData: '{target}测试成功。云端数据可正常读取。',
      syncTestFail: '{target}测试失败：{msg}',
    },
  };

  function t(key, vars) {
    const lang = activeLang();
    let text = I18N[lang]?.[key] ?? I18N.en[key] ?? I18N['zh-Hant'][key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, () => String(v));
    }
    return text;
  }

  function navLabel(key) {
    const lang = activeLang();
    return I18N_NAV[lang]?.[key] ?? I18N_NAV.en[key] ?? key;
  }
  if (document.getElementById('xm-settings') || document.getElementById('xm-style')) return;

  const KEY = 'x-minimal-settings';
  const AUDIO_KEY = 'x-minimal-video-volume';
  const DOWNLOAD_KEY = 'x-minimal-download-history';
  const DOWNLOAD_DELETED_KEY = 'x-minimal-download-deleted';
  const SYNC_CONFIG_KEY = 'x-minimal-sync-config';
  const SYNC_META_KEY = 'x-minimal-sync-meta';
  const STAR_KEY = 'x-minimal-star-prompt';
  const MAX_BACKUP = 32 * 1024 * 1024;
  let downloadHistory=Object.create(null),downloadDeleted=Object.create(null),syncController=null;
  try{downloadDeleted=normalizeDownloadDeleted(GM_getValue(DOWNLOAD_DELETED_KEY,{}));}catch{}
  try{
    const stored=normalizeDownloadHistory(GM_getValue(DOWNLOAD_KEY,{}));
    downloadHistory=pruneDownloadHistory(stored,downloadDeleted);
    if(Object.keys(stored).length!==Object.keys(downloadHistory).length)GM_setValue(DOWNLOAD_KEY,downloadHistory);
  }catch{}
  const INTERFACE_GLASS = '[data-xm-composer],[data-xm-page-glass],[data-xm-header],[data-xm-home-tabs],[role="tablist"],[data-slot="xds-menu-content"],[data-slot="xds-popover-content"],[data-slot="xds-hover-card-content"],[data-slot="xds-hovercard-content"],[data-testid="HoverCard"],[data-base-ui-focusable][data-open][data-side],[data-rootownerid][data-open]:not(button):not([role="tab"]),[role="tooltip"],[role="menu"],[role="dialog"]';
  const MAX_IMAGE = 6 * 1024 * 1024;
  const NAV = [
    ['home', '首頁', ['/home']], ['explore', '探索', ['/explore']],
    ['notifications', '通知', ['/notifications']], ['messages', '訊息／Chat', ['/messages', '/i/chat']],
    ['calls', '通話', ['/i/calls']], ['grok', 'Grok', ['/i/grok', '/i/ai']],
    ['premium', 'Premium／訂閱', ['/i/premium', '/i/premium_sign_up', '/i/verified-choose']],
    ['history', '歷史紀錄', ['/i/history']], ['creator', '創作者工作室', ['/i/jf/creators', '/i/monetization']],
    ['lists', '列表', ['/i/lists']], ['bookmarks', '書籤', ['/i/bookmarks']],
    ['jobs', '工作', ['/jobs']], ['communities', '社群', ['/i/communities']],
    ['articles', '文章', ['/compose/articles', '/i/articles']], ['topics', '主題', ['/i/topics']],
    ['verified', '認證組織', ['/i/verified-orgs', '/i/verified-orgs-signup']],
    ['profile', '個人檔案', []], ['more', '更多', []]
  ];
  const ICONS = {
    home:'<path d="m3 10 9-7 9 7M5 9v11h14V9M9 20v-7h6v7"/>',
    explore:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    notifications:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 21h4"/>',
    messages:'<path d="M21 11a9 9 0 0 1-9 9H4l-2 2v-10a9 9 0 1 1 19-1Z"/>',
    calls:'<path d="m7 3 3 5-3 3a15 15 0 0 0 6 6l3-3 5 3-1 4C10 23 1 14 3 4z"/>',
    grok:'<ellipse cx="12" cy="12" rx="9" ry="6" transform="rotate(-38 12 12)"/><path d="M3 22 21 2"/>',
    premium:'<path d="m12 2 3 2 4 1 1 4 2 3-2 3-1 4-4 1-3 2-3-2-4-1-1-4-2-3 2-3 1-4 4-1zM8 12l3 3 5-6"/>',
    history:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    creator:'<path d="M9 15 5 19M8 10l-4 1-2 5 6-1M14 16l-1 6 5-2 1-4M8 16C9 8 14 3 22 2c-1 8-6 13-14 14Z"/><circle cx="16" cy="8" r="2"/>',
    lists:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    bookmarks:'<path d="M5 3h14v19l-7-5-7 5z"/>',
    jobs:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18M10 12v3h4v-3"/>',
    communities:'<circle cx="9" cy="7" r="3"/><circle cx="18" cy="8" r="2"/><path d="M2 21v-4a7 7 0 0 1 14 0v4zM17 14c3 0 5 2 5 5v2h-3"/>',
    articles:'<path d="M13 3H4v18h16v-9M8 8h3M8 12h2m3 4-3 1 1-3L20 5l2 2z"/>',
    topics:'<path d="M20 11a8 8 0 0 1-8 8H8l-4 3v-6A8 8 0 1 1 20 11ZM8 8h8M8 12h5"/>',
    verified:'<path d="m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6zM8 12l3 3 5-6"/>',
    profile:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3z"/>',
    more:'<circle cx="12" cy="12" r="9"/><circle cx="7.5" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="16.5" cy="12" r=".8"/>'
  };
  const DEFAULTS = {
    enabled: true, language: 'auto', width: 680, centerTimeline: false, hideSidebar: true, removeBorders: false, removePostBorders: false,
    stickyHeader: true, hideTopTabs: false, defaultFollowing: false, followingRecent: false, searchLatest: false, repliesLatest: false, hideComposer: false, zen: false,
    hideAds: true, hideSuggestions: true, hideViewCount: true, hideReplyCount: false,
    hideRepostCount: false, hideLikeCount: false, hideFollowCount: false,
    hideReposts: false, hideQuotes: false, hideReplies: false, hideTimelineModules: false,
    hidePaidPartnerships: false, hideAIGenerated: false, mutedKeywords: '', muteQuotes: false, mutedQuotes: [],
    linkHeadlines: false, linkPostCounts: false,
    navLabels: 'always', centerNav: false, hideLogo: false, hideUnread: false,
    navHidden: ['calls', 'grok', 'premium', 'history', 'creator', 'jobs', 'verified'],
    hideGrok: true, hideChatDrawer: false, hideSearch: false, hidePremiumUpsell: false, transparentSearch: false,
    hidePostButton: false, hideTitleCount: false, systemFont: false,
    background: '', backgroundFit: 'cover', backgroundPosition: 'center', backgroundDim: 12,
    timelineMode: 'solid', liquidLite: false, liquidTier: 'auto', opacity: 78, blur: 20, customCSS: '',
    rememberVideoVolume: true, balanceVideoAudio: true, mediaDownloadEnabled: true,
    downloadFilenameTemplate: '{handle}_{id}_{index}.{ext}', rightClickSaveOrig: false,
    postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download'],
    postActionHidden: [],
    postScreenshot: true, screenshotAction: 'copy', screenshotThread: false, screenshotFullText: true, screenshotExcerpt: true, screenshotFooter: false,
    fixupCopy: true, hideNativeCopyLink: false,
    postTimeMode: 'relative', imageGrid: false, skipTco: false,
    navAlignLeft: false, rightAlignSidebar: false, readingTextTone: 'auto',
    sidebarMode: 'liquid', sidebarOpacity: 42, sidebarBlur: 20, sidebarLite: false, sidebarTier: 'auto', magneticCursor: false, hideNativeCursor: false,
    ignoreReducedTransparency: false,
    showBackground: true, floatingSidebars: true, floatingTimeline: false, autoCollapseNav: true,
    navRadius: 24, sidebarRadius: 24, timelineRadius: 28, floatingRadius: 16, itemRadius: 12,
    expContentVisibility: false, expDisableAnimations: false, expDeferMedia: false, expContainOffscreen: false
  };

  function imageValue(value) {
    if (typeof value !== 'string' || value.length > MAX_IMAGE * 1.4) return '';
    if (!value) return '';
    if (/^data:image\/(png|jpeg|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  function normalize(value) {
    const result = { ...DEFAULTS, navHidden: [...DEFAULTS.navHidden], postActionOrder: [...DEFAULTS.postActionOrder], postActionHidden: [...DEFAULTS.postActionHidden], mutedQuotes: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
    for (const [key, fallback] of Object.entries(DEFAULTS)) {
      if (typeof fallback === 'boolean' && typeof value[key] === 'boolean') result[key] = value[key];
    }
    for (const [key, min, max] of [['width', 480, 1100], ['blur', 0, 60], ['opacity', 15, 100], ['backgroundDim', 0, 80], ['sidebarBlur', 0, 60], ['sidebarOpacity', 15, 100], ['navRadius', 0, 32], ['sidebarRadius', 0, 32], ['timelineRadius', 0, 40], ['floatingRadius', 0, 32], ['itemRadius', 0, 24]]) {
      if (typeof value[key] === 'number' && Number.isFinite(value[key])) result[key] = Math.min(max, Math.max(min, value[key]));
    }
    for (const [key, allowed] of Object.entries({language:['auto','en','ja','ko','zh-Hant','zh-Hans'], navLabels:['always','hover','hidden'], timelineMode:['solid','glass','liquid'], sidebarMode:['solid','glass','liquid'], backgroundFit:['cover','contain','repeat'], backgroundPosition:['center','top','bottom'],readingTextTone:['auto','light','dark'],postTimeMode:['relative','absolute','mixed'],screenshotAction:['copy','download','both']})) {
      if (allowed.includes(value[key])) result[key] = value[key];
    }
    if (Array.isArray(value.postActionOrder)) {
      const seen = new Set(), order = [];
      for (const item of value.postActionOrder) {
        if (DEFAULTS.postActionOrder.includes(item) && !seen.has(item)) { seen.add(item); order.push(item); }
      }
      for (const item of DEFAULTS.postActionOrder) {
        if (seen.has(item)) continue;
        if (item === 'grok') {
          const afterShare = order.indexOf('share');
          order.splice(afterShare >= 0 ? afterShare + 1 : order.length, 0, item);
        } else order.push(item);
      }
      result.postActionOrder = order;
    }
    if (Array.isArray(value.postActionHidden)) {
      result.postActionHidden = DEFAULTS.postActionOrder.filter(item => value.postActionHidden.includes(item));
    }
    if (typeof value.downloadFilenameTemplate === 'string') {
      const template = value.downloadFilenameTemplate.trim().slice(0, 200);
      if (template) result.downloadFilenameTemplate = template;
    }
    // 輕量模式 is the second tier; older versions only know the boolean, so a change there wins.
    for (const [tier, lite] of [['liquidTier', 'liquidLite'], ['sidebarTier', 'sidebarLite']]) {
      if (['auto','full','move','lite'].includes(value[tier])) result[tier] = value[tier];
      if (result[lite] !== (result[tier] === 'lite')) result[tier] = result[lite] ? 'lite' : result[tier] === 'lite' ? 'auto' : result[tier];
      result[lite] = result[tier] === 'lite';
    }
    if (Array.isArray(value.navHidden)) result.navHidden = NAV.map(n => n[0]).filter(key => key !== 'more' && value.navHidden.includes(key));
    result.background = imageValue(value.background);
    if (typeof value.customCSS === 'string') result.customCSS = value.customCSS.slice(0, 50000);
    if (typeof value.mutedKeywords === 'string') result.mutedKeywords = value.mutedKeywords.slice(0, 50000);
    if (Array.isArray(value.mutedQuotes)) {
      const seen = new Set();
      for (const post of value.mutedQuotes) {
        if (typeof post?.id !== 'string' || !/^\d{1,25}$/.test(post.id) || seen.has(post.id)) continue;
        seen.add(post.id);
        const author = typeof post.author === 'string' && /^[a-z0-9_]{1,15}$/i.test(post.author) ? post.author : '';
        const time = typeof post.time === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(post.time) ? post.time : '';
        result.mutedQuotes.push({id:post.id,author,time});
      }
      result.mutedQuotes = result.mutedQuotes.slice(-500);
    }
    return result;
  }

  // Only a first install shows the GitHub star prompt: anything already stored means an update.
  try {
    if (GM_getValue(STAR_KEY, null) === null) {
      const used = [KEY, AUDIO_KEY, DOWNLOAD_KEY, SYNC_CONFIG_KEY].some(key => GM_getValue(key, null) !== null);
      GM_setValue(STAR_KEY, used ? 'done' : 'pending');
    }
  } catch {}

  let settings;
  let storageError = '';
  try { settings = normalize(GM_getValue(KEY, DEFAULTS)); }
  catch { settings = normalize(DEFAULTS); storageError = '讀取 Tampermonkey storage 失敗，暫用預設值。'; }
  // Experimental options (keys starting with "exp") stay on this device and can break X's page.
  // The Tampermonkey menu turns them all off without opening the page's own settings, then reloads.
  const EXPERIMENTAL_KEYS=Object.keys(DEFAULTS).filter(key=>/^exp[A-Z]/.test(key));
  // Both menu entries are registered here, first thing, so they work even if the page fails later.
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand(typeof t==='function'?t('menuOpen'):'X 極簡設定',()=>openSettings());
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand(typeof t==='function'?t('menuResetExp'):'X 極簡：關閉所有實驗性功能',()=>{
    try{const stored=normalize(GM_getValue(KEY,DEFAULTS));for(const key of EXPERIMENTAL_KEYS)stored[key]=false;GM_setValue(KEY,stored);}catch{}
    location.reload();
  });
  const validVolume=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1;
  // The wallpaper in use: the saved image stays when it is switched off.
  const shownBackground=()=>settings.showBackground?settings.background:'';
  let videoVolume=null,audioBalance=null,mediaDownloader=null,postScreenshot=null,starPrompt=null;
  try { const value=GM_getValue(AUDIO_KEY,null);if(validVolume(value))videoVolume=value; }
  catch { storageError='讀取影片音量失敗，暫用播放器原始音量。'; }
  let syncMeta=loadSyncMeta(),syncConfig=loadSyncConfig(),syncMessage='';
  const knownVideos=new WeakSet(),videoWrites=new WeakMap();
  const root = document.documentElement;
  // The script starts at document-start: the stylesheet and wallpaper go in before X paints, the rest waits for <body>.
  let initialBackground = '', booted = false;
  let navImage=null,navImageSource='',wallpaperImage=null;
  const style = document.createElement('style');
  style.id = 'xm-style';
  const preStyle = document.createElement('style');
  preStyle.id = 'xm-pre-style';
  const customStyle = document.createElement('style');
  customStyle.id = 'xm-custom-style';
  const wallpaper = document.createElement('div');
  wallpaper.id = 'xm-wallpaper';
  wallpaper.setAttribute('aria-hidden', 'true');
  (document.head || root).append(style, preStyle, customStyle);
  if (document.body) document.body.prepend(wallpaper); else root.append(wallpaper);

  // Resilience helpers: feature error isolation, stable anchor fallback chains, and fail-open health checks.
  const reportedFeatureErrors = new Set();
  function reportFeatureError(feature, error) {
    if (reportedFeatureErrors.has(feature)) return false;
    reportedFeatureErrors.add(feature);
    try { console.error(`[X-Minimal] ${feature} failed:`, error); } catch {}
    return true;
  }
  function guard(feature, fn, fallback) {
    try { return fn(); }
    catch (error) { reportFeatureError(feature, error); return fallback; }
  }
  function resetFeatureErrors() { reportedFeatureErrors.clear(); }

  function safeQuery(rootNode, selector) {
    if (!rootNode?.querySelector) return null;
    try { return rootNode.querySelector(selector); }
    catch { return null; }
  }
  function safeQueryAll(rootNode, selector) {
    if (!rootNode?.querySelectorAll) return [];
    try { return rootNode.querySelectorAll(selector); }
    catch { return []; }
  }
  function findAnchor(rootNode, selectors, accept = Boolean) {
    for (const selector of selectors) {
      if (typeof selector === 'function') {
        const hit = selector(rootNode);
        if (hit && accept(hit)) return hit;
        continue;
      }
      const hit = safeQuery(rootNode, selector);
      if (hit && accept(hit)) return hit;
    }
    return null;
  }

  function looksLikePrimaryColumn(element, doc) {
    if (!element) return false;
    if (element.hasAttribute?.('data-testid') && element.getAttribute('data-testid') === 'primaryColumn') return true;
    // Legacy <main> wraps both the timeline column and sidebarColumn; never treat that two-column wrapper as primary.
    const sidebar = safeQuery(element, '[data-testid="sidebarColumn"]');
    if (sidebar && sidebar !== element) return false;
    if (element.tagName === 'MAIN') {
      // New XDS layout places <aside> next to <main>; avoid matching a legacy <main> whose column testids disappeared.
      if (element.parentElement?.querySelector?.(':scope > aside')) return true;
      if (safeQuery(element, 'aside[role="complementary"], [data-testid="SearchBox_Search_Input"]')) return false;
    }
    return Boolean(
      safeQuery(element, 'article, [data-testid="cellInnerDiv"], [id^="urt:"], [role="tablist"], [data-page-header], section[role="region"], [data-testid="tweetTextarea_0"], textarea[aria-multiline="true"]')
      || element.tagName === 'MAIN' && !safeQuery(doc, '[data-testid="sidebarColumn"]')
    );
  }

  function findPrimaryAnchor(doc, excluded) {
    if (excluded || !doc) return null;
    return findAnchor(doc, [
      '[data-testid="primaryColumn"]',
      // If X renames primaryColumn in the legacy two-column layout, recover the sibling column next to sidebarColumn.
      d => {
        const sidebar = safeQuery(d, '[data-testid="sidebarColumn"]');
        const row = sidebar?.parentElement;
        if (!row?.children) return null;
        for (const child of row.children) {
          if (child !== sidebar && safeQuery(child, 'article, [data-testid="cellInnerDiv"], [role="tablist"], section[role="region"], [data-testid="tweetTextarea_0"]')) return child;
        }
        return null;
      },
      'main',
    ], el => looksLikePrimaryColumn(el, doc));
  }

  function findNavAnchor(doc, ignoreRoot) {
    if (!doc) return null;
    const valid = el => el && el !== ignoreRoot && !el.closest?.('article, [role="dialog"]') && (!ignoreRoot || !ignoreRoot.contains?.(el));
    return findAnchor(doc, [
      'nav[aria-label="Primary"]',
      'header[role="banner"] nav[role="navigation"]',
      d => {
        for (const nav of safeQueryAll(d, 'nav, [role="navigation"]')) {
          if (valid(nav) && (safeQuery(nav, 'a[href="/home"], [data-testid="AppTabBar_Home_Link"]'))) return nav;
        }
        return null;
      },
    ], valid);
  }

  function findSidebarAnchor(doc, primary) {
    if (!doc) return null;
    const valid = el => el && el !== primary && (!primary || (!primary.contains?.(el) && !el.contains?.(primary)));
    return findAnchor(doc, [
      '[data-testid="sidebarColumn"]',
      'main + aside',
      () => primary?.parentElement?.querySelector?.(':scope > aside') || null,
      () => {
        const row = primary?.parentElement;
        if (!row?.children) return null;
        for (const child of row.children) {
          if (valid(child) && safeQuery(child, 'form[role="search"], [data-testid="SearchBox_Search_Input"], aside[role="complementary"]')) return child;
        }
        return null;
      },
    ], valid);
  }

  const FAIL_OPEN_PASSES = 3;
  function createHealthState() {
    return { missingPrimaryPasses: 0, failOpen: false, lastRoute: '' };
  }
  function evaluateLayoutHealth(state, { enabled, excluded, route = '', anchors = {} }) {
    const found = [];
    for (const key of ['primary', 'nav', 'sidebar', 'article', 'action-bar']) {
      if (anchors[key]) found.push(key);
    }
    if (!enabled) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      state.lastRoute = route;
      return { status: 'off', failOpen: false, missingPrimaryPasses: 0, found, attribute: 'off' };
    }
    if (route !== state.lastRoute) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      state.lastRoute = route;
    }
    if (excluded) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      return { status: 'excluded', failOpen: false, missingPrimaryPasses: 0, found, attribute: `excluded:${found.join(',') || 'none'}` };
    }
    if (anchors.primary) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      const status = anchors.nav ? 'ok' : 'degraded';
      return { status, failOpen: false, missingPrimaryPasses: 0, found, attribute: `${status}:${found.join(',')}` };
    }
    state.missingPrimaryPasses++;
    state.failOpen = state.missingPrimaryPasses >= FAIL_OPEN_PASSES;
    const status = state.failOpen ? 'fail-open' : 'degraded';
    return {
      status,
      failOpen: state.failOpen,
      missingPrimaryPasses: state.missingPrimaryPasses,
      found,
      attribute: `${status}:${found.join(',') || 'none'}`,
    };
  }
  const EDITOR_UI_KEY = 'x-minimal-editor-ui';
  const SYNC_URL_LABEL_MAP = {
    en: { drive: 'Apps Script /exec URL', webdav: 'Full WebDAV JSON file URL (folder must exist)' },
    ja: { drive: 'Apps Script の /exec URL', webdav: '同期 JSON ファイルの完全な URL（フォルダは事前に作成）' },
    ko: { drive: 'Apps Script /exec URL', webdav: '동기화 JSON 파일 전체 URL (폴더가 미리 존재해야 함)' },
    'zh-Hant': { drive: 'Apps Script 的 /exec 網址', webdav: '同步 JSON 檔案的完整網址（資料夾需已存在）' },
    'zh-Hans': { drive: 'Apps Script 的 /exec 网址', webdav: '同步 JSON 文件的完整网址（文件夹需已存在）' },
  };
  const SYNC_URL_LABEL = new Proxy({}, {
    get(_, prop) {
      const lang = typeof activeLang === 'function' ? activeLang() : 'en';
      return (SYNC_URL_LABEL_MAP[lang] || SYNC_URL_LABEL_MAP.en)[prop] || '';
    },
  });

  // Dedicated launcher host so X's nav/tabbar re-renders never detach the docked workspace.
  const launcherHost = document.createElement('div');
  launcherHost.id = 'xm-launcher';
  launcherHost.dataset.placement = 'menu';
  const launcherShadow = launcherHost.attachShadow({ mode: 'closed' });
  launcherShadow.innerHTML = `<style>
    :host{font:14px/1.5 system-ui,sans-serif;color:var(--xm-text,#0f1419);color-scheme:var(--xm-scheme,light)}
    *{box-sizing:border-box}
    #launcher{display:flex;align-items:center;gap:14px;border:0;border-radius:24px;background:transparent;color:inherit;min-height:44px;padding:10px 12px;max-width:100%;white-space:nowrap;cursor:pointer;font:inherit}
    #launcher:hover{background:var(--xm-hover,#f1f3f4)}
    #launcher:focus-visible{outline:2px solid #1d9bf0;outline-offset:2px}
    #launcher svg{width:24px;height:24px;flex:none}
    #launcher span{font-size:20px;line-height:24px}
    :host([data-placement=nav]){display:block;width:100%;align-self:stretch;flex-shrink:0}
    :host([data-placement=nav]) #launcher{color:var(--xm-nav-text,var(--xm-text));border-radius:var(--xm-item-radius,12px);height:48px;min-height:48px;padding:12px 24px;gap:20px}
    :host([data-placement=nav]) #launcher:hover{background:var(--xm-nav-hover,var(--xm-hover))}
    :host([data-placement=nav][data-labels=hidden]) #launcher-label,
    :host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher-label{display:none}
    :host([data-placement=nav][data-labels=hidden]) #launcher,
    :host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher{width:48px;max-width:48px;margin-inline:12px;justify-content:center;padding:12px}
    :host([data-placement=tabbar]){display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:center}
    :host([data-placement=tabbar]) #launcher{width:48px;height:48px;min-height:48px;padding:12px;justify-content:center;border-radius:999px}
    :host([data-placement=tabbar]) #launcher-label{display:none}
    :host([data-placement=menu]) #launcher{display:none}
  </style><button id="launcher" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="12" data-i18n-aria="menuOpen" data-i18n-title="menuOpen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/><circle cx="15" cy="17" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/></svg><span id="launcher-label" data-i18n="launcherLabel"></span></button>`;
  const launcherBtn = launcherShadow.querySelector('#launcher');

  // Docked live-preview visual editor host (closed ShadowRoot protects sync secrets from page scripts).
  const host = document.createElement('div');
  host.id = 'xm-settings';
  const shadow = host.attachShadow({ mode: 'closed' });
  const $ = selector => shadow.querySelector(selector);
  if (document.body) document.body.append(host);

  function loadEditorPrefs() {
    try {
      const raw = GM_getValue(EDITOR_UI_KEY, null);
      if (raw && typeof raw === 'object') {
        const side = raw.side === 'right' ? 'right' : 'left';
        const width = typeof raw.width === 'number' && Number.isFinite(raw.width)
          ? Math.min(480, Math.max(310, Math.round(raw.width))) : 368;
        return { side, width };
      }
    } catch {}
    return { side: 'left', width: 368 };
  }
  function saveEditorPrefs() {
    try { GM_setValue(EDITOR_UI_KEY, { side: ui.side, width: ui.width }); } catch {}
  }

  const ui = {
    ...loadEditorPrefs(),
    open: false,
    collapsed: false,
    tab: 'canvas',     // 'canvas' | 'clean' | 'tools' | 'system'
    zone: 'timeline',  // 'wallpaper' | 'timeline' | 'nav' | 'sidebar' | 'corners'
    picking: false,
    comparing: false,
    savedEnabled: true,
    searchOpen: false,
  };

  const isSettingsOpen = () => ui.open;
  function editorInsets() {
    const vw = document.documentElement.clientWidth || innerWidth || 0;
    const active = ui.open && !ui.collapsed;
    const push = active && vw >= 768;
    const width = push ? Math.min(ui.width, Math.max(310, vw - 420)) : 0;
    return {
      open: ui.open,
      collapsed: ui.collapsed,
      side: ui.side,
      width,
      push,
      leftInset: push && ui.side === 'left' ? width : 0,
      rightInset: push && ui.side === 'right' ? width : 0,
    };
  }

  const SVG = {
    canvas: 'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5Zm5-2v18M9 11h11',
    clean: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z',
    tools: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a5 5 0 0 1-6.9 6.9l-6.6 6.6a2.1 2.1 0 0 1-3-3l6.6-6.6a5 5 0 0 1 6.9-6.9l-3.1 3.1Z',
    system: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2.1a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V19a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H5a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V5a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H19a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
    pick: 'M4 4l7 16 2.5-6.5L20 11 4 4Z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.5 4.5',
    close: 'M6 6l12 12M18 6 6 18',
    dockLeft: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm5 0v14',
    dockRight: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm11 0v14',
    collapse: 'M14 6l-6 6 6 6M6 5v14',
    eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Zm9.5-2.75a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5Z',
    eyeOff: 'M3 3l18 18M10.6 10.6a2.75 2.75 0 0 0 3.8 3.8M9.9 5.3A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.3 4.2M6.2 6.8C4 8.5 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9.4 9.4 0 0 0 3.7-.7',
    power: 'M12 3v9m5.6-6.6a8 8 0 1 1-11.2 0',
    chevron: 'M9 6l6 6-6 6',
    sliders: 'M4 7h16M4 17h16M9 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm6 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    up: 'M12 19V5m-6 6 6-6 6 6',
    down: 'M12 5v14m6-6-6 6-6-6',
    grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
  };

  function icon(path, cls = '') {
    return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'attrs') { for (const [ak, av] of Object.entries(v)) if (av !== undefined && av !== null) node.setAttribute(ak, String(av)); }
      else if (k === 'hidden') node.hidden = Boolean(v);
      else node[k] = v;
    }
    for (const c of children) if (c !== undefined && c !== null && c !== false) node.append(c);
    return node;
  }

  const CSS_TEXT = `
    :host{
      all:initial;
      --bg:var(--xm-panel,#ffffff);
      --fg:var(--xm-text,#0f1419);
      --muted:var(--xm-muted,#536471);
      --accent:#1d9bf0;
      --accent-soft:rgb(29 155 240 / .13);
      --accent-mid:rgb(29 155 240 / .24);
      --live:#00ba7c;
      --warn:#f59e0b;
      --danger:var(--xm-error,#e0245e);
      --line:color-mix(in srgb,var(--fg) 10%,transparent);
      --line-strong:color-mix(in srgb,var(--fg) 18%,transparent);
      --surface:color-mix(in srgb,var(--fg) 3.5%,var(--bg));
      --surface-2:color-mix(in srgb,var(--fg) 6.5%,var(--bg));
      --chrome:color-mix(in srgb,var(--fg) 2%,var(--bg));
      --hover:color-mix(in srgb,var(--fg) 7%,transparent);
      --w:368px;
      font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Noto Sans JP","Noto Sans KR","PingFang TC",sans-serif;
      color:var(--fg);
      color-scheme:var(--xm-scheme,light);
      -webkit-font-smoothing:antialiased;
    }
    *,*::before,*::after{box-sizing:border-box}
    button,input,textarea{font:inherit;color:inherit}
    button,input[type=checkbox],input[type=radio],input[type=range],summary{cursor:pointer}
    button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    [hidden]{display:none!important}

    /* Docked WordPress-style full-height inspector */
    #studio{
      position:fixed;top:0;bottom:0;left:0;z-index:2147483050;
      width:var(--w);max-width:min(100vw,480px);
      display:flex;flex-direction:column;
      background:var(--bg);color:var(--fg);
      border-right:1px solid var(--line);
      box-shadow:8px 0 32px rgb(0 0 0 / .11);
      transform:translateX(-100%);opacity:0;pointer-events:none;visibility:hidden;
      transition:transform 240ms cubic-bezier(.22,1,.36,1),opacity 170ms ease,visibility 0s linear 240ms;
      overscroll-behavior:contain;
    }
    #studio[data-side=right]{
      left:auto;right:0;border-right:0;border-left:1px solid var(--line);
      box-shadow:-8px 0 32px rgb(0 0 0 / .11);
      transform:translateX(100%);
    }
    #studio[data-open=true]:not([data-collapsed=true]){
      transform:translateX(0);opacity:1;pointer-events:auto;visibility:visible;
      transition:transform 240ms cubic-bezier(.22,1,.36,1),opacity 160ms ease,visibility 0s;
    }
    #studio[data-resizing=true]{transition:none!important;user-select:none}
    @media(max-width:767px){#studio{width:min(100vw,390px)}}

    /* Resize edge */
    #resizer{position:absolute;top:0;bottom:0;right:-4px;width:8px;cursor:col-resize;z-index:6}
    #studio[data-side=right] #resizer{right:auto;left:-4px}
    #resizer::after{content:"";position:absolute;inset:0 auto 0 3px;width:2px;background:transparent;transition:background-color 140ms}
    #resizer:hover::after,#studio[data-resizing=true] #resizer::after{background:var(--accent)}
    @media(max-width:767px){#resizer{display:none}}

    /* Collapsed floating restore pill (offsets above corner star prompt on right) */
    #expand-pill{
      position:fixed;bottom:16px;left:16px;z-index:2147483050;
      display:none;align-items:center;gap:2px;padding:4px 6px 4px 10px;
      border:1px solid var(--line-strong);border-radius:999px;
      background:var(--bg);color:var(--fg);box-shadow:0 8px 26px rgb(0 0 0 / .18);
      font-size:12.5px;font-weight:700;
    }
    #expand-pill[data-side=right]{left:auto;right:16px;bottom:72px}
    #expand-pill[data-visible=true]{display:inline-flex}
    #expand-btn{display:inline-flex;align-items:center;gap:6px;padding:5px 8px;border:0;border-radius:999px;background:transparent}
    #expand-btn:hover{background:var(--hover)}
    #expand-btn svg{width:15px;height:15px;color:var(--accent)}
    #expand-close{width:26px;height:26px;display:grid;place-items:center;padding:0;border:0;border-radius:999px;background:transparent;color:var(--muted)}
    #expand-close:hover{background:var(--hover);color:var(--fg)}
    #expand-close svg{width:13px;height:13px}

    /* Top utility bar */
    #header{
      flex:none;height:48px;display:flex;align-items:center;gap:6px;
      padding:0 10px;background:var(--chrome);border-bottom:1px solid var(--line);
    }
    .brand{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding-left:2px}
    .brand-dot{width:8px;height:8px;border-radius:50%;background:var(--live);flex:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--live) 20%,transparent)}
    .brand-dot[data-off=true]{background:var(--muted);box-shadow:none}
    .brand h1{margin:0;font-size:14.5px;font-weight:800;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;outline:0}
    .hbtn{
      width:30px;height:30px;flex:none;display:grid;place-items:center;padding:0;
      border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);
      transition:background-color 110ms,color 110ms,border-color 110ms;
    }
    .hbtn:hover{background:var(--hover);color:var(--fg)}
    .hbtn[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent-mid);color:var(--accent)}
    .hbtn svg{width:16px;height:16px}

    /* Compare-original / inspect-mode live banners */
    .live-banner{
      flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;
      padding:7px 12px;font-size:12px;font-weight:600;
      border-bottom:1px solid var(--line);
    }
    #compare-banner{background:color-mix(in srgb,var(--warn) 14%,var(--bg));color:var(--fg)}
    #pick-banner{background:var(--accent-soft);color:var(--fg)}
    .live-banner button{
      flex:none;height:24px;padding:0 9px;border:1px solid var(--line-strong);border-radius:6px;
      background:var(--bg);font-size:11.5px;font-weight:700;
    }
    .live-banner button:hover{background:var(--hover)}

    /* Expandable quick search bar */
    #search-bar{
      flex:none;padding:8px 10px;background:var(--chrome);border-bottom:1px solid var(--line);
    }
    #search-box{
      display:flex;align-items:center;gap:7px;height:32px;padding:0 9px;
      border:1px solid var(--line-strong);border-radius:8px;background:var(--bg);color:var(--muted);
    }
    #search-box:focus-within{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft)}
    #search-box svg{width:14px;height:14px;flex:none}
    #search{flex:1;min-width:0;border:0;padding:0;background:transparent;color:var(--fg);font-size:12.5px}
    #search:focus-visible{outline:0}
    #search-clear{width:20px;height:20px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted)}
    #search-clear:hover{background:var(--hover);color:var(--fg)}
    #search-clear svg{width:12px;height:12px}

    /* 4-Workspace top tabs */
    #tabs{
      flex:none;display:grid;grid-template-columns:repeat(4,1fr);
      background:var(--chrome);border-bottom:1px solid var(--line);
    }
    .tab-btn{
      position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
      height:52px;padding:4px 2px;border:0;background:transparent;color:var(--muted);
      font-size:11.5px;font-weight:600;transition:color 120ms,background-color 120ms;
    }
    .tab-btn:hover{background:var(--hover);color:var(--fg)}
    .tab-btn svg{width:17px;height:17px}
    .tab-btn[aria-selected=true]{color:var(--accent);font-weight:700}
    .tab-btn[aria-selected=true]::after{
      content:"";position:absolute;left:12px;right:12px;bottom:0;height:2.5px;
      border-radius:2px 2px 0 0;background:var(--accent);
    }

    /* Scrollable workspace body */
    #scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin}
    form{margin:0;padding:0}
    .ws{display:none;padding:12px 12px 24px}
    .ws[data-active=true]{display:block;animation:ws-in 110ms ease-out both}
    @keyframes ws-in{from{opacity:.78;transform:translateY(2px)}to{opacity:1;transform:translateY(0)}}

    /* Search results overlay */
    #search-results-wrap{padding:8px 10px 20px}
    #search-empty{margin:0;padding:28px 12px;text-align:center;color:var(--muted)}
    .s-hit{
      width:100%;display:flex;align-items:center;gap:8px;padding:8px 10px;
      border:0;border-radius:8px;background:transparent;text-align:left;
    }
    .s-hit:hover{background:var(--hover)}
    .s-hit>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
    .s-hit strong{font-size:13px;font-weight:600}
    .s-hit small{font-size:11px;color:var(--muted)}
    .s-hit svg{width:14px;height:14px;color:var(--muted);flex:none}

    /* Section block headers */
    .block{margin-bottom:16px}
    .block:last-child{margin-bottom:0}
    .block-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 2px 7px}
    .block-title{margin:0;font-size:11.5px;font-weight:800;letter-spacing:.04em;color:var(--muted)}
    .mini-actions{display:inline-flex;gap:4px}
    .mini-btn{
      height:22px;padding:0 7px;border:1px solid var(--line);border-radius:6px;
      background:var(--surface);color:var(--muted);font-size:11px;font-weight:600;
    }
    .mini-btn:hover{background:var(--hover);color:var(--fg);border-color:var(--line-strong)}

    /* Surface panels */
    .panel{background:var(--surface);border:1px solid var(--line);border-radius:10px;overflow:hidden}
    .panel>*+*{border-top:1px solid var(--line)}
    .pad{padding:10px 12px}
    .note{margin:6px 2px 0;font-size:11.5px;line-height:16px;color:var(--muted);overflow-wrap:anywhere}
    .note:empty{display:none}
    .inote{margin:0;padding:8px 12px;font-size:11.5px;line-height:16px;color:var(--muted);overflow-wrap:anywhere}
    .inote:empty{display:none}
    .danger{color:var(--danger)}

    /* Visual Style Variation Cards */
    .style-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
    .style-card{
      display:flex;flex-direction:column;gap:6px;padding:8px;
      border:1px solid var(--line);border-radius:10px;
      background:var(--surface);text-align:left;
      transition:border-color 120ms,transform 120ms,background-color 120ms;
    }
    .style-card:hover{border-color:var(--accent);background:var(--accent-soft);transform:translateY(-1px)}
    .style-thumb{
      height:46px;border-radius:7px;border:1px solid var(--line-strong);
      background:var(--bg);padding:5px;display:flex;gap:4px;overflow:hidden;position:relative;
    }
    .st-bar{border-radius:4px;background:var(--surface-2);display:flex;flex-direction:column;gap:3px;padding:4px 3px}
    .st-bar i{display:block;height:3px;border-radius:2px;background:var(--line-strong)}
    .st-main{flex:1;border-radius:4px;background:var(--surface);border:1px solid var(--line);display:flex;flex-direction:column;gap:4px;padding:5px}
    .st-main i{display:block;height:3px;border-radius:2px;background:var(--line-strong)}
    .st-main i.hi{width:60%;background:var(--accent)}
    .style-card[data-preset=glass] .style-thumb{background:linear-gradient(135deg,#1d9bf0 0%,#7856ff 55%,#f91880 100%)}
    .style-card[data-preset=glass] .st-bar,
    .style-card[data-preset=glass] .st-main{background:rgb(255 255 255 / .34);border-color:rgb(255 255 255 / .55);border-radius:6px;backdrop-filter:blur(4px)}
    .style-card[data-preset=glass] i{background:rgb(255 255 255 / .75)}
    @media(prefers-reduced-transparency:reduce){
      .style-card[data-preset=glass] .st-bar,
      .style-card[data-preset=glass] .st-main{backdrop-filter:none;background:rgb(255 255 255 / .78)}
    }
    .style-card[data-preset=native] .style-thumb{padding:0 5px;gap:0;background:var(--bg)}
    .style-card[data-preset=native] .st-bar{border-radius:0;background:transparent;padding:6px 4px}
    .style-card[data-preset=native] .st-main{border-radius:0;border-top:0;border-bottom:0;background:transparent}
    .style-card strong{font-size:12.5px;font-weight:700;line-height:16px}
    .style-card small{font-size:11px;line-height:14px;color:var(--muted)}

    /* Interactive Mini-Wireframe Zone Selector */
    #wireframe{
      padding:10px;border:1px solid var(--line);border-radius:12px;
      background:var(--surface);display:flex;flex-direction:column;gap:8px;
    }
    #wf-stage{
      position:relative;height:94px;border-radius:8px;overflow:hidden;
      border:1px solid var(--line-strong);
      background:var(--bg) center/cover no-repeat;
      display:grid;grid-template-columns:56px 1fr 66px;gap:6px;padding:8px;
    }
    #wf-stage::before{
      content:"";position:absolute;inset:0;pointer-events:none;
      background:rgb(0 0 0 / var(--wf-dim,0));
    }
    .wf-zone{
      position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
      border:1.5px solid var(--line-strong);border-radius:7px;
      background:color-mix(in srgb,var(--bg) 84%,transparent);
      backdrop-filter:blur(6px);padding:4px;text-align:center;
      transition:border-color 120ms,background-color 120ms,opacity 120ms,transform 120ms;
    }
    .wf-zone:hover{border-color:var(--accent)}
    .wf-zone[aria-pressed=true]{
      border-color:var(--accent);
      background:color-mix(in srgb,var(--accent) 18%,var(--bg));
      box-shadow:0 0 0 2px var(--accent-soft);
    }
    .wf-zone[data-hidden-zone=true]{border-style:dashed;opacity:.55}
    .wf-zone strong{font-size:11.5px;font-weight:700;line-height:14px}
    .wf-zone small{font-size:10px;color:var(--muted);line-height:12px}
    #wf-pills{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
    .wf-pill{
      height:27px;padding:0 4px;border:1px solid var(--line);border-radius:7px;
      background:var(--bg);color:var(--muted);font-size:11.5px;font-weight:600;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    }
    .wf-pill:hover{color:var(--fg);background:var(--hover)}
    .wf-pill[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:700}

    .zone-pane{display:none}
    .zone-pane[data-active=true]{display:block;animation:ws-in 140ms ease-out}

    /* Wallpaper Dropzone */
    #dropzone{
      display:flex;align-items:center;gap:10px;padding:10px 12px;
      border:1.5px dashed transparent;transition:border-color 120ms,background-color 120ms;
    }
    #dropzone[data-drag=true]{border-color:var(--accent);background:var(--accent-soft)}
    #image-thumb{
      width:74px;height:50px;flex:none;border:1px solid var(--line-strong);border-radius:8px;
      background:var(--bg) center/cover no-repeat;
    }
    #wp-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
    #image-state{font-size:12.5px;font-weight:700}
    #wp-info small{font-size:11px;color:var(--muted)}

    /* Segmented Pills */
    .seg{margin:0;padding:10px 12px;border:0}
    .seg>legend{float:left;width:100%;padding:0 0 7px;margin:0;font-size:12px;font-weight:700;color:var(--fg)}
    .seg-bar{clear:both;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;border-radius:8px;background:var(--surface-2)}
    .seg-bar.wrap-grid{grid-auto-flow:row;grid-template-columns:repeat(3,1fr)}
    .seg-opt{
      position:relative;display:flex;align-items:center;justify-content:center;min-height:28px;padding:4px 6px;
      border-radius:6px;font-size:12px;font-weight:600;color:var(--muted);text-align:center;cursor:pointer;
    }
    .seg-opt input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .seg-opt:hover{color:var(--fg)}
    .seg-opt:has(input:checked){background:var(--bg);color:var(--fg);font-weight:700;box-shadow:0 1px 3px rgb(0 0 0 / .14),0 0 0 1px var(--line)}
    .seg-opt:has(input:focus-visible){outline:2px solid var(--accent);outline-offset:1px}
    .seg-hint{margin:6px 0 0;font-size:11px;line-height:15px;color:var(--muted)}

    /* Compact Radio List */
    .rlist{margin:0;padding:0;border:0}
    .rlist>legend{float:left;width:100%;padding:8px 12px 4px;margin:0;font-size:11.5px;font-weight:700;color:var(--muted)}
    .rlist-body{clear:both;display:flex;flex-direction:column}
    .rrow{display:flex;align-items:center;gap:10px;padding:7px 12px;cursor:pointer}
    .rrow:hover{background:var(--hover)}
    .rrow>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
    .rrow strong{font-size:12.5px;font-weight:600}
    .rrow small{font-size:11px;color:var(--muted)}
    .rrow input{
      appearance:none;width:16px;height:16px;flex:none;margin:0;
      display:grid;place-items:center;border:1.8px solid var(--muted);border-radius:50%;
    }
    .rrow input::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--accent);transform:scale(0);transition:transform 120ms}
    .rrow input:checked{border-color:var(--accent)}
    .rrow input:checked::before{transform:scale(1)}

    /* Filter / Feature Toggle Chips Wall */
    .chip-wall{display:flex;flex-wrap:wrap;gap:6px;padding:10px}
    .chip{
      position:relative;display:inline-flex;align-items:center;gap:5px;
      min-height:30px;padding:5px 10px;
      border:1px solid var(--line-strong);border-radius:999px;
      background:var(--bg);color:var(--muted);font-size:12px;font-weight:600;
      cursor:pointer;transition:background-color 110ms,border-color 110ms,color 110ms;
    }
    .chip input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .chip:hover{border-color:var(--accent);color:var(--fg)}
    .chip .dot{width:6px;height:6px;border-radius:50%;background:var(--line-strong);transition:background-color 110ms}
    .chip:has(input:checked){background:var(--accent-soft);border-color:var(--accent);color:var(--fg)}
    .chip:has(input:checked) .dot{background:var(--accent)}
    .chip[data-mode=hide]:has(input:checked){background:color-mix(in srgb,var(--danger) 12%,var(--bg));border-color:color-mix(in srgb,var(--danger) 55%,transparent);color:var(--fg)}
    .chip[data-mode=hide]:has(input:checked) .dot{background:var(--danger)}
    .chip:has(input:focus-visible){outline:2px solid var(--accent);outline-offset:1px}
    .chip:has(input:disabled){opacity:.45;cursor:default}

    /* Post Action Bar Order List */
    #action-order-list{list-style:none;margin:0;padding:6px;display:flex;flex-direction:column;gap:4px}
    .act-item{
      display:flex;align-items:center;gap:8px;padding:6px 8px;
      border:1px solid var(--line);border-radius:8px;background:var(--bg);
      cursor:grab;user-select:none;transition:border-color 110ms,background-color 110ms;
    }
    .act-item:active{cursor:grabbing}
    .act-item[data-dragging=true]{opacity:.45}
    .act-item[data-over=true]{border-color:var(--accent);background:var(--accent-soft)}
    .act-item[data-hidden=true]{border-style:dashed;background:color-mix(in srgb,var(--surface) 60%,transparent)}
    .act-item[data-hidden=true] .act-name{color:var(--muted);text-decoration:line-through}
    .act-grip{display:grid;place-items:center;color:var(--muted);width:16px;height:16px;flex:none}
    .act-grip svg{width:14px;height:14px}
    .act-name{flex:1;min-width:0;font-size:12.5px;font-weight:600}
    .act-idx{font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums;min-width:16px;text-align:center}
    .act-move,.act-vis{
      width:24px;height:24px;display:grid;place-items:center;padding:0;
      border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--muted);
    }
    .act-move:hover:not(:disabled),.act-vis:hover{border-color:var(--accent);color:var(--fg);background:var(--hover)}
    .act-vis[aria-pressed=true]{border-color:color-mix(in srgb,var(--accent) 45%,var(--line));color:var(--accent);background:var(--accent-soft)}
    .act-move:disabled{opacity:.35;cursor:default}
    .act-move svg,.act-vis svg{width:13px;height:13px}

    /* Switch rows */
    .sw-row{display:flex;align-items:center;gap:10px;min-height:40px;padding:8px 12px;cursor:pointer}
    .sw-row:hover{background:var(--hover)}
    .sw-row:has(input:disabled){opacity:.45;cursor:default}
    .sw-copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
    .sw-title{font-size:13px;font-weight:600;line-height:17px}
    .sw-desc{font-size:11px;line-height:15px;color:var(--muted)}
    input.sw{
      appearance:none;position:relative;flex:0 0 32px;width:32px;height:18px;margin:0;
      border:0;border-radius:999px;background:color-mix(in srgb,var(--fg) 24%,transparent);
      transition:background-color 150ms;
    }
    input.sw::before{
      content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;
      border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / .28);
      transition:transform 150ms cubic-bezier(.22,1,.36,1);
    }
    input.sw:checked{background:var(--accent)}
    input.sw:checked::before{transform:translateX(14px)}

    /* Sliders */
    .sl-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 8px;padding:9px 12px}
    .sl-row:has(input:disabled){opacity:.45}
    .sl-label{grid-column:1;grid-row:1;font-size:12.5px;font-weight:600}
    .sl-row input[type=range]{grid-column:1/-1;grid-row:2;width:100%;margin:0;height:18px;accent-color:var(--accent)}
    .sl-row output{
      grid-column:2;grid-row:1;padding:2px 7px;border-radius:6px;
      background:var(--bg);border:1px solid var(--line);
      font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;cursor:pointer;
    }
    .sl-row output:hover{border-color:var(--accent);color:var(--accent)}
    .quick-pills{display:flex;gap:5px;flex-wrap:wrap;padding:0 12px 10px}
    .qpill{
      height:24px;padding:0 8px;border:1px solid var(--line);border-radius:6px;
      background:var(--bg);color:var(--muted);font-size:11px;font-weight:600;
    }
    .qpill:hover{border-color:var(--accent);color:var(--fg)}
    .qpill[data-active=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}

    /* Nav items compact 3-col matrix */
    #nav-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:10px}
    .nav-tile{
      position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;
      padding:8px 4px;border:1px solid var(--line);border-radius:8px;
      background:var(--bg);color:var(--muted);text-align:center;cursor:pointer;
    }
    .nav-tile input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .nav-tile svg{width:18px;height:18px}
    .nav-tile span{font-size:11px;font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .nav-tile:hover{background:var(--hover)}
    .nav-tile:has(input:checked){border-color:var(--accent);background:var(--accent-soft);color:var(--fg)}
    .nav-tile:has(input:checked) svg{color:var(--accent)}
    .nav-tile:has(input:disabled){opacity:.55;cursor:default}

    /* Inputs, textareas, token pills */
    .field{display:flex;flex-direction:column;gap:6px;padding:10px 12px}
    .field>.field-label{font-size:12px;font-weight:700}
    .field small{font-size:11px;line-height:15px;color:var(--muted)}
    input[type=url],input[type=text],input[type=password],textarea{
      width:100%;height:34px;padding:0 10px;border:1px solid var(--line-strong);border-radius:8px;
      background:var(--bg);color:var(--fg);font-size:12.5px;
    }
    input[type=url]:focus-visible,input[type=text]:focus-visible,input[type=password]:focus-visible,textarea:focus-visible{
      outline:0;border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft);
    }
    textarea{height:auto;min-height:104px;padding:8px 10px;resize:vertical;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
    .row-inline,.url-row{display:flex;gap:6px;align-items:center}
    .row-inline input,.url-row input{flex:1;min-width:0}
    .token-bar{display:flex;flex-wrap:wrap;gap:4px}
    .token-btn{
      height:22px;padding:0 6px;border:1px solid var(--line);border-radius:5px;
      background:var(--bg);color:var(--accent);font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
    }
    .token-btn:hover{background:var(--accent-soft);border-color:var(--accent)}

    /* Buttons & collapsible accordion */
    .btn-row{display:flex;gap:6px;flex-wrap:wrap;padding:9px 12px}
    .btn-row:not(:has(button:not([hidden]))){display:none}
    .action{
      height:30px;padding:0 11px;border:1px solid var(--line-strong);border-radius:7px;
      background:var(--bg);color:var(--fg);font-size:12px;font-weight:700;white-space:nowrap;
    }
    .action:hover{background:var(--hover)}
    .action:disabled{opacity:.45;cursor:default}
    .action.primary{background:var(--accent);border-color:var(--accent);color:#fff}
    .action.danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 40%,transparent)}
    .action.danger:hover{background:color-mix(in srgb,var(--danger) 10%,transparent)}

    details.acc{border:1px solid var(--line);border-radius:10px;background:var(--surface);overflow:hidden}
    details.acc>summary{
      list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;
      padding:10px 12px;font-size:12.5px;font-weight:700;
    }
    details.acc>summary::-webkit-details-marker{display:none}
    details.acc>summary:hover{background:var(--hover)}
    details.acc>summary .badge{
      margin-left:auto;padding:1px 7px;border-radius:999px;background:var(--bg);border:1px solid var(--line);
      font-size:11px;font-weight:600;color:var(--muted);
    }
    details.acc>summary .badge:empty{display:none}
    details.acc>summary svg{width:14px;height:14px;color:var(--muted);transition:transform 140ms}
    details.acc[open]>summary svg{transform:rotate(90deg)}
    details.acc>.acc-body{border-top:1px solid var(--line)}
    details.acc>.acc-body>*+*{border-top:1px solid var(--line)}

    /* Muted quotes & download history */
    #muted-quotes:empty,#download-history:empty{display:none}
    #muted-quotes .url-row{padding:8px 12px;justify-content:space-between}
    #muted-quotes a{color:inherit;font-size:12px;overflow-wrap:anywhere;text-decoration:none}
    #muted-quotes a:hover{text-decoration:underline}
    #download-history{list-style:none;margin:0;padding:0}
    #download-history>li{display:flex;flex-direction:column;gap:4px;padding:9px 12px;overflow-wrap:anywhere}
    #download-history>li+li{border-top:1px solid var(--line)}
    #download-history a{color:inherit;font-size:12.5px;font-weight:700;text-decoration:none}
    #download-history>li>span,#download-history details{font-size:11.5px;color:var(--muted)}
    #download-history details ul{margin:4px 0 0;padding-left:16px}
    #download-history .history-remove{align-self:flex-start;padding:2px 0;border:0;background:none;font-size:11.5px;color:var(--danger);text-decoration:underline}

    /* Cloud CSS review box */
    #css-pending{margin:10px 12px;padding:10px;border:1px solid var(--danger);border-radius:8px;background:color-mix(in srgb,var(--danger) 6%,var(--bg))}
    #css-pending pre{max-height:150px;overflow:auto;margin:6px 0 0;padding:8px;border-radius:6px;background:var(--bg);border:1px solid var(--line);font:11px/1.45 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}

    /* Search jump highlight */
    @keyframes flash{0%{box-shadow:inset 0 0 0 2px var(--accent);background:var(--accent-soft)}100%{box-shadow:inset 0 0 0 2px transparent;background:transparent}}
    .flash{animation:flash 1.1s ease-out}

    /* Status & Bottom Toolbar */
    #status{flex:none;padding:6px 12px;border-top:1px solid var(--line);background:var(--surface);font-size:11.5px;color:var(--muted);overflow-wrap:anywhere}
    #status:empty{display:none}
    #footer{
      flex:none;height:44px;display:flex;align-items:center;gap:6px;
      padding:0 8px calc(env(safe-area-inset-bottom,0px));
      background:var(--chrome);border-top:1px solid var(--line);
    }
    .fbtn{
      display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;
      border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);
      font-size:11.5px;font-weight:700;white-space:nowrap;
    }
    .fbtn:hover{background:var(--hover);color:var(--fg)}
    .fbtn[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent-mid);color:var(--accent)}
    .fbtn.power[aria-pressed=true]{background:color-mix(in srgb,var(--live) 15%,transparent);border-color:color-mix(in srgb,var(--live) 35%,transparent);color:var(--live)}
    .fbtn svg{width:14px;height:14px}
    #studio[data-side=right] #collapse-btn svg{transform:scaleX(-1)}
    .fspacer{flex:1}
    #dock-group{display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:var(--surface-2)}
    #dock-group button{
      display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 7px;
      border:0;border-radius:5px;background:transparent;color:var(--muted);font-size:11px;font-weight:700;
    }
    #dock-group button svg{width:13px;height:13px}
    #dock-group button[aria-pressed=true]{background:var(--bg);color:var(--fg);box-shadow:0 1px 2px rgb(0 0 0 / .14),0 0 0 1px var(--line)}

    @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}
  `;

  shadow.innerHTML = `<style>${CSS_TEXT}</style>
    <aside id="studio" role="region" data-i18n-aria="studioTitle" data-open="false" data-collapsed="false" data-side="${ui.side}">
      <div id="resizer" data-lg-cursor="off" aria-hidden="true"></div>
      <header id="header">
        <div class="brand">
          <span class="brand-dot" id="brand-dot"></span>
          <h1 id="studio-title" tabindex="-1" data-i18n="studioTitle"></h1>
        </div>
        <button id="pick-btn" class="hbtn" type="button" aria-pressed="false" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-title="pickTooltip" data-i18n-aria="pickTooltip">${icon(SVG.pick)}</button>
        <button id="compare-btn" class="hbtn" type="button" aria-pressed="false" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-title="compareTooltip" data-i18n-aria="compareTooltip">${icon(SVG.eye)}</button>
        <button id="search-toggle" class="hbtn" type="button" aria-pressed="false" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-title="searchTooltip" data-i18n-aria="searchTooltip">${icon(SVG.search)}</button>
        <button id="close" class="hbtn" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-aria="closeTooltip" data-i18n-title="closeTooltip">${icon(SVG.close)}</button>
      </header>
      <div id="compare-banner" class="live-banner" hidden>
        <span data-i18n="compareBanner"></span>
        <button id="compare-exit" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="6" data-i18n="compareExit"></button>
      </div>
      <div id="pick-banner" class="live-banner" hidden>
        <span data-i18n="pickBanner"></span>
        <button id="pick-exit" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="6" data-i18n="pickExit"></button>
      </div>
      <div id="search-bar" hidden>
        <label id="search-box" data-lg-cursor="off">
          ${icon(SVG.search)}
          <input id="search" type="search" data-i18n-placeholder="searchPlaceholder" data-i18n-aria="searchTooltip" autocomplete="off" spellcheck="false">
          <button id="search-clear" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="999" hidden>${icon(SVG.close)}</button>
        </label>
      </div>
      <nav id="tabs" role="tablist">
        <button id="tab-canvas" class="tab-btn" role="tab" type="button" data-tab="canvas" aria-controls="ws-canvas" aria-selected="true" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.canvas)}<span data-i18n="tabCanvas"></span></button>
        <button id="tab-clean" class="tab-btn" role="tab" type="button" data-tab="clean" aria-controls="ws-clean" aria-selected="false" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.clean)}<span data-i18n="tabClean"></span></button>
        <button id="tab-tools" class="tab-btn" role="tab" type="button" data-tab="tools" aria-controls="ws-tools" aria-selected="false" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.tools)}<span data-i18n="tabTools"></span></button>
        <button id="tab-system" class="tab-btn" role="tab" type="button" data-tab="system" aria-controls="ws-system" aria-selected="false" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.system)}<span data-i18n="tabSystem"></span></button>
      </nav>
      <div id="scroll">
        <div id="search-results-wrap" hidden>
          <div id="search-results"></div>
          <p id="search-empty" hidden></p>
        </div>
        <form id="editor-form">
          <div id="ws-canvas" class="ws" role="tabpanel" aria-labelledby="tab-canvas" data-ws="canvas" data-active="true"></div>
          <div id="ws-clean" class="ws" role="tabpanel" aria-labelledby="tab-clean" data-ws="clean" data-active="false"></div>
          <div id="ws-tools" class="ws" role="tabpanel" aria-labelledby="tab-tools" data-ws="tools" data-active="false"></div>
          <div id="ws-system" class="ws" role="tabpanel" aria-labelledby="tab-system" data-ws="system" data-active="false"></div>
        </form>
      </div>
      <div id="status" role="status" aria-live="polite"></div>
      <footer id="footer">
        <button id="collapse-btn" class="fbtn" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="7">${icon(SVG.collapse)}<span data-i18n="collapse"></span></button>
        <button id="power-btn" class="fbtn power" type="button" aria-pressed="true" data-lg-cursor="highlight" data-lg-cursor-radius="7">${icon(SVG.power)}<span id="power-label"></span></button>
        <span class="fspacer"></span>
        <div id="dock-group" role="group">
          <button id="dock-left" type="button" aria-pressed="${ui.side === 'left'}" data-lg-cursor="highlight" data-lg-cursor-radius="5">${icon(SVG.dockLeft)}<span data-i18n="dockLeft"></span></button>
          <button id="dock-right" type="button" aria-pressed="${ui.side === 'right'}" data-lg-cursor="highlight" data-lg-cursor-radius="5">${icon(SVG.dockRight)}<span data-i18n="dockRight"></span></button>
        </div>
      </footer>
    </aside>
    <div id="expand-pill" data-visible="false" data-side="${ui.side}">
      <button id="expand-btn" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="999">${icon(SVG.sliders)}<span data-i18n="expand"></span></button>
      <button id="expand-close" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="999" data-i18n-aria="closeTooltip" data-i18n-title="closeTooltip">${icon(SVG.close)}</button>
    </div>`;

  const studio = $('#studio');
  const expandPill = $('#expand-pill');
  const scrollEl = $('#scroll');
  const searchInput = $('#search');
  const searchBar = $('#search-bar');
  const searchClear = $('#search-clear');
  const searchWrap = $('#search-results-wrap');
  const searchResults = $('#search-results');
  const searchEmpty = $('#search-empty');
  const editorForm = $('#editor-form');
  const wsCanvas = $('[data-ws="canvas"]');
  const wsClean = $('[data-ws="clean"]');
  const wsTools = $('[data-ws="tools"]');
  const wsSystem = $('[data-ws="system"]');

  // Prevent dropping files outside #dropzone from navigating the tab away (Claude Opus L2).
  for (const type of ['dragover', 'drop']) {
    studio.addEventListener(type, ev => {
      if (!ev.target.closest?.('#dropzone')) ev.preventDefault();
    });
  }

  // --- Reusable Localized Builders ---
  function chip(key, labelKey, opts = {}) {
    const input = el('input', { type: 'checkbox', dataset: { key }, id: opts.id });
    return el('label', {
      className: 'chip',
      dataset: {
        mode: opts.mode || 'on',
        lgCursor: 'highlight',
        lgCursorRadius: '999',
        searchKey: labelKey,
        searchExtra: `${opts.keywords || ''} ${key}`,
      },
    }, input, el('span', { className: 'dot' }), el('span', { className: 'chip-text', dataset: { i18n: labelKey } }));
  }

  function sw(key, titleKey, descKey = '', extra = {}) {
    const input = el('input', {
      type: 'checkbox',
      className: 'sw',
      id: extra.id,
      dataset: key ? { key } : undefined,
      attrs: extra.describedby ? { 'aria-describedby': extra.describedby } : undefined,
    });
    return el('label', {
      className: 'sw-row',
      id: extra.rowId,
      hidden: extra.hidden,
      dataset: {
        lgCursor: 'off',
        searchKey: titleKey,
        searchExtra: `${descKey} ${key || extra.id || ''}`,
      },
    }, el('span', { className: 'sw-copy' },
      el('span', { className: 'sw-title', dataset: { i18n: titleKey } }),
      descKey ? el('small', { className: 'sw-desc', dataset: { i18n: descKey } }) : null
    ), input);
  }

  function slider(key, labelKey, min, max, step = 1, extra = {}) {
    const input = el('input', {
      type: 'range',
      id: extra.id,
      min: String(min),
      max: String(max),
      step: String(step),
      dataset: key ? { key, lgCursor: 'off' } : { lgCursor: 'off' },
    });
    const out = el('output', {
      dataset: key ? { i18nTitle: 'dblReset', lgCursor: 'highlight', lgCursorRadius: '6' } : { lgCursor: 'off' },
    });
    if (key) {
      out.addEventListener('dblclick', ev => {
        if (!ev.isTrusted || input.disabled) return;
        ev.preventDefault();
        commit({ ...settings, [key]: DEFAULTS[key] });
      });
    }
    return el('label', {
      className: 'sl-row',
      id: extra.rowId,
      hidden: extra.hidden,
      dataset: {
        ...(extra.rowDataset || {}),
        lgCursor: 'off',
        searchKey: labelKey,
        searchExtra: key || extra.id || '',
      },
    }, el('span', { className: 'sl-label', dataset: { i18n: labelKey } }), input, out);
  }

  function seg(name, legendKey, options, opts = {}) {
    const bar = el('div', { className: `seg-bar${opts.wrapGrid ? ' wrap-grid' : ''}` });
    for (const [value, textOrKey, rawText] of options) {
      const spanProps = rawText ? { text: textOrKey } : { dataset: { i18n: textOrKey } };
      bar.append(el('label', { className: 'seg-opt', dataset: { lgCursor: 'highlight', lgCursorRadius: '6' } },
        el('input', { type: 'radio', name, value, dataset: opts.dataKey ? { key: opts.dataKey } : opts.combo ? { combo: opts.combo } : undefined }),
        el('span', spanProps)
      ));
    }
    return el('fieldset', {
      className: 'seg',
      dataset: {
        searchKey: legendKey,
        searchExtra: `${options.map(o => o[0]).join(' ')} ${opts.dataKey || opts.combo || name}`,
      },
    }, el('legend', { dataset: { i18n: legendKey } }), bar, opts.hintKey ? el('p', { className: 'seg-hint', dataset: { i18n: opts.hintKey } }) : null);
  }

  function radioList(name, legendKey, options, opts = {}) {
    const body = el('div', { className: 'rlist-body' });
    for (const [value, titleKey, descKey] of options) {
      body.append(el('label', { className: 'rrow', dataset: { lgCursor: 'off' } },
        el('span', {},
          el('strong', { dataset: { i18n: titleKey } }),
          descKey ? el('small', { dataset: { i18n: descKey } }) : null
        ),
        el('input', { type: 'radio', name, value, dataset: opts.dataKey ? { key: opts.dataKey } : undefined })
      ));
    }
    return el('fieldset', {
      className: 'rlist',
      attrs: opts.describedby ? { 'aria-describedby': opts.describedby } : undefined,
      dataset: {
        searchKey: legendKey,
        searchExtra: opts.dataKey || name,
      },
    }, el('legend', { dataset: { i18n: legendKey } }), body);
  }

  function block(titleKey, children, opts = {}) {
    const head = titleKey
      ? el('div', { className: 'block-head' }, el('h2', { className: 'block-title', dataset: { i18n: titleKey } }), opts.actions || null)
      : null;
    const body = opts.raw ? children : [el('div', { className: 'panel', id: opts.panelId }, ...children)];
    return el('section', { className: 'block', id: opts.id, hidden: opts.hidden },
      head, ...body, opts.noteKey ? el('p', { className: 'note', dataset: { i18n: opts.noteKey } }) : null
    );
  }

  const TIERS = [
    ['auto', 'tierAuto', 'tierAutoDesc'],
    ['full', 'tierFull', 'tierFullDesc'],
    ['move', 'tierMove', 'tierMoveDesc'],
    ['lite', 'tierLite', 'tierLiteDesc'],
  ];

  // =========================================================================
  // WORKSPACE 1: Canvas — Style Cards + Interactive Mini-Wireframe + Zone Inspector
  // =========================================================================
  const NATIVE_LOOK = {
    showBackground: false, floatingSidebars: false, floatingTimeline: false, autoCollapseNav: false, navLabels: 'always',
    timelineMode: 'solid', sidebarMode: 'solid', magneticCursor: false, hideNativeCursor: false,
    width: 600, centerTimeline: false, hideSidebar: false, hideSearch: false, transparentSearch: false,
    navAlignLeft: false, rightAlignSidebar: false, centerNav: false, hideLogo: false, hidePostButton: false,
    hideTopTabs: false, hideComposer: false, zen: false,
    removeBorders: false, removePostBorders: false, systemFont: false,
  };
  const STYLE_VARIATIONS = [
    {
      id: 'preset-reading', key: 'reading', titleKey: 'presetReading', descKey: 'presetReadingDesc',
      patch: { centerTimeline: true, hideSidebar: true },
      thumb: '<span class="st-bar" style="width:14px"><i></i><i></i><i></i></span><span class="st-main" style="margin-inline:10px"><i class="hi"></i><i></i><i></i></span>',
    },
    {
      id: 'preset-glass', key: 'glass', titleKey: 'presetGlass', descKey: 'presetGlassDesc',
      patch: { showBackground: true, floatingSidebars: true, floatingTimeline: false, timelineMode: 'liquid', sidebarMode: 'liquid', centerTimeline: true },
      thumb: '<span class="st-bar" style="width:18px"><i></i><i></i></span><span class="st-main"><i></i><i></i></span><span class="st-bar" style="width:18px"><i></i></span>',
    },
    {
      id: 'preset-low', key: 'low', titleKey: 'presetLow', descKey: 'presetLowDesc',
      patch: { timelineMode: 'solid', sidebarMode: 'solid', magneticCursor: false, hideNativeCursor: false },
      thumb: '<span class="st-bar" style="width:16px"><i></i><i></i></span><span class="st-main"><i></i><i></i><i></i></span>',
    },
    {
      id: 'preset-native', key: 'native', titleKey: 'presetNative', descKey: 'presetNativeDesc',
      patch: NATIVE_LOOK,
      thumb: '<span class="st-bar" style="width:18px"><i></i><i></i><i></i></span><span class="st-main"><i></i><i></i><i></i></span><span class="st-bar" style="width:22px"><i></i><i></i></span>',
    },
  ];

  const styleGrid = el('div', { className: 'style-grid' });
  const undoPresetBtn = el('button', { type: 'button', className: 'mini-btn', id: 'preset-undo', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '6' } });
  let lastPresetKeys = null;
  function clearPresetUndo() {
    lastPresetKeys = null;
    undoPresetBtn.hidden = true;
    undoPresetBtn.onclick = null;
  }
  for (const preset of STYLE_VARIATIONS) {
    const card = el('button', {
      type: 'button', className: 'style-card', id: preset.id,
      dataset: { preset: preset.key, lgCursor: 'highlight', lgCursorRadius: '10', searchKey: preset.titleKey, searchExtra: `preset style ${preset.key}` },
    },
      el('div', { className: 'style-thumb', html: preset.thumb }),
      el('strong', { dataset: { i18n: preset.titleKey } }),
      el('small', { dataset: { i18n: preset.descKey } })
    );
    card.addEventListener('click', ev => {
      if (!ev.isTrusted) return;
      const name = t(preset.titleKey);
      const changed = Object.keys(preset.patch).filter(k => settings[k] !== preset.patch[k]);
      if (!changed.length) { status(t('presetAlready', { name })); return; }
      const prev = Object.fromEntries(changed.map(k => [k, settings[k]]));
      if (!commit({ ...settings, ...preset.patch })) return;
      status(t('presetApplied', { name }));
      lastPresetKeys = new Set(changed);
      undoPresetBtn.hidden = false;
      undoPresetBtn.textContent = t('presetUndo', { name });
      undoPresetBtn.onclick = e => {
        if (!e.isTrusted) return;
        const next = { ...settings };
        for (const k of changed) if (settings[k] === preset.patch[k]) next[k] = prev[k];
        if (!commit(next)) return;
        clearPresetUndo();
        status(t('presetUndone', { name: t(preset.titleKey) }));
      };
    });
    styleGrid.append(card);
  }

  // Interactive Mini-Wireframe
  const wfStage = el('div', { id: 'wf-stage' },
    el('button', { type: 'button', className: 'wf-zone', id: 'wf-nav', dataset: { zone: 'nav', lgCursor: 'highlight', lgCursorRadius: '7' }, attrs: { 'aria-pressed': 'false' } },
      el('strong', { dataset: { i18n: 'wfNav' } }), el('small', { id: 'wf-nav-meta' })
    ),
    el('button', { type: 'button', className: 'wf-zone', id: 'wf-timeline', dataset: { zone: 'timeline', lgCursor: 'highlight', lgCursorRadius: '7' }, attrs: { 'aria-pressed': 'true' } },
      el('strong', { dataset: { i18n: 'wfTimeline' } }), el('small', { id: 'wf-tl-meta' })
    ),
    el('button', { type: 'button', className: 'wf-zone', id: 'wf-sidebar', dataset: { zone: 'sidebar', lgCursor: 'highlight', lgCursorRadius: '7' }, attrs: { 'aria-pressed': 'false' } },
      el('strong', { dataset: { i18n: 'wfSidebar' } }), el('small', { id: 'wf-side-meta' })
    )
  );
  const ZONE_TABS = [
    ['timeline', 'zoneTimeline'],
    ['wallpaper', 'zoneWallpaper'],
    ['nav', 'zoneNav'],
    ['sidebar', 'zoneSidebar'],
    ['corners', 'zoneCorners'],
  ];
  const wfPills = el('div', { id: 'wf-pills', attrs: { role: 'group' } },
    ...ZONE_TABS.map(([z, labelKey]) => el('button', {
      type: 'button', className: 'wf-pill', dataset: { zone: z, lgCursor: 'highlight', lgCursorRadius: '7', i18n: labelKey },
      attrs: { 'aria-pressed': String(z === ui.zone) },
    }))
  );
  const wireframe = el('div', { id: 'wireframe' }, wfStage, wfPills);

  // Zone Panes
  const widthPresets = el('div', { className: 'quick-pills' },
    ...[560, 680, 820, 960].map(px => {
      const b = el('button', { type: 'button', className: 'qpill', dataset: { widthPreset: String(px), lgCursor: 'highlight', lgCursorRadius: '6' }, text: `${px} px` });
      b.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, width: px }); });
      return b;
    })
  );

  const zoneTimeline = el('div', { className: 'zone-pane', dataset: { zonePane: 'timeline', active: 'true' } },
    block('secTimelineLayout', [
      slider('width', 'width', 480, 1100, 10),
      widthPresets,
      el('div', { className: 'chip-wall' },
        chip('floatingTimeline', 'floatingTimeline'),
        chip('centerTimeline', 'centerTimeline'),
        chip('stickyHeader', 'stickyHeader'),
        chip('removeBorders', 'removeBorders', { mode: 'hide' }),
        chip('removePostBorders', 'removePostBorders', { mode: 'hide' })
      ),
    ]),
    block('secTimelineMaterial', [
      seg('timelineMode', 'timelineMode', [['solid', 'modeSolid'], ['glass', 'modeGlass'], ['liquid', 'modeLiquid']], { dataKey: 'timelineMode' }),
      el('div', { id: 'liquid-options', hidden: true },
        radioList('liquidTier', 'liquidTier', TIERS, { dataKey: 'liquidTier', describedby: 'liquid-state' }),
        el('p', { className: 'inote', id: 'liquid-state', attrs: { role: 'status' } })
      ),
      slider('opacity', 'opacity', 15, 100, 1, { rowDataset: { glass: '' } }),
      slider('blur', 'blur', 0, 60, 1, { rowDataset: { glass: '' } }),
      el('p', { className: 'inote', id: 'timeline-reduced-note', hidden: true, attrs: { role: 'status' }, dataset: { i18n: 'reducedNote' } }),
    ])
  );

  const dropzone = el('div', { id: 'dropzone', dataset: { lgCursor: 'off' } },
    el('span', { id: 'image-thumb', attrs: { 'aria-hidden': 'true' } }),
    el('div', { id: 'wp-info' },
      el('span', { id: 'image-state' }),
      el('small', { dataset: { i18n: 'dropHint' } })
    )
  );
  // Drag & drop wallpaper with depth counter (Claude Opus L2) + URI drop support.
  let dropDepth = 0;
  dropzone.addEventListener('dragenter', ev => {
    ev.preventDefault();
    dropDepth++;
    dropzone.dataset.drag = 'true';
  });
  dropzone.addEventListener('dragover', ev => { ev.preventDefault(); });
  dropzone.addEventListener('dragleave', () => {
    dropDepth = Math.max(0, dropDepth - 1);
    if (!dropDepth) delete dropzone.dataset.drag;
  });
  dropzone.addEventListener('drop', ev => {
    ev.preventDefault();
    dropDepth = 0;
    delete dropzone.dataset.drag;
    if (!ev.isTrusted) return;
    const file = ev.dataTransfer?.files?.[0];
    if (file) {
      if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size > MAX_IMAGE) {
        status(t('dropBadImg'), true);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => setImage(String(reader.result || ''));
      reader.onerror = () => status(t('dropReadErr'), true);
      reader.readAsDataURL(file);
      return;
    }
    const uri = (ev.dataTransfer?.getData('text/uri-list') || '').split(/\r?\n/).find(l => l && !l.startsWith('#')) || '';
    if (uri.startsWith('https:')) setImage(uri);
  });

  const zoneWallpaper = el('div', { className: 'zone-pane', dataset: { zonePane: 'wallpaper', active: 'false' } },
    block('secWallpaper', [
      sw('showBackground', 'showBackground', 'showBackgroundDesc'),
      dropzone,
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action primary', id: 'pick-image', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'pickImage' } }),
        el('button', { type: 'button', className: 'action danger', id: 'clear-image', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'clearImage' } }),
        el('input', { type: 'file', id: 'image-file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif', hidden: true })
      ),
      el('label', { className: 'field', dataset: { searchKey: 'imageUrlLabel', searchExtra: 'background url wallpaper' } },
        el('span', { className: 'field-label', dataset: { i18n: 'imageUrlLabel' } }),
        el('span', { className: 'row-inline' },
          el('input', { type: 'url', id: 'image-url', placeholder: 'https://…', autocomplete: 'off', dataset: { lgCursor: 'off' } }),
          el('button', { type: 'button', className: 'action', id: 'apply-url', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'apply' } })
        )
      ),
      seg('backgroundFit', 'bgFit', [['cover', 'fitCover'], ['contain', 'fitContain'], ['repeat', 'fitRepeat']], { dataKey: 'backgroundFit' }),
      seg('backgroundPosition', 'bgPos', [['top', 'posTop'], ['center', 'posCenter'], ['bottom', 'posBottom']], { dataKey: 'backgroundPosition' }),
      slider('backgroundDim', 'bgDim', 0, 80, 1),
    ])
  );

  // Left Nav Zone
  const navGrid = el('div', { id: 'nav-options', attrs: { role: 'group' } });
  for (const [key] of NAV) {
    const input = el('input', { type: 'checkbox', dataset: { nav: key }, disabled: key === 'more' });
    navGrid.append(el('label', {
      className: 'nav-tile',
      dataset: { lgCursor: 'highlight', lgCursorRadius: '8', navTile: key, searchNav: key },
    },
      input,
      el('span', { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>` }).firstChild,
      el('span', { className: 'nav-tile-text', dataset: { i18nNav: key } })
    ));
  }
  const navAllBtn = el('button', { type: 'button', className: 'mini-btn', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'navAll' } });
  const navMinBtn = el('button', { type: 'button', className: 'mini-btn', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'navDefault' } });
  navAllBtn.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, navHidden: [] }); });
  navMinBtn.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, navHidden: [...DEFAULTS.navHidden] }); });

  const zoneNav = el('div', { className: 'zone-pane', dataset: { zonePane: 'nav', active: 'false' } },
    block('secNavBehavior', [
      el('div', { className: 'chip-wall' },
        chip('navAlignLeft', 'navAlignLeft'),
        chip('centerNav', 'centerNav'),
        chip('autoCollapseNav', 'autoCollapseNav'),
        chip('hideLogo', 'hideLogo', { mode: 'hide' }),
        chip('hideUnread', 'hideUnread', { mode: 'hide' }),
        chip('hidePostButton', 'hidePostButton', { mode: 'hide' })
      ),
      seg('navLabels', 'navLabels', [['always', 'lblAlways'], ['hover', 'lblHover'], ['hidden', 'lblHidden']], { dataKey: 'navLabels' }),
    ]),
    block('secNavItems', [navGrid], { actions: el('span', { className: 'mini-actions' }, navAllBtn, navMinBtn) })
  );

  // Right Sidebar & Floating Panels Zone
  const zoneSidebar = el('div', { className: 'zone-pane', dataset: { zonePane: 'sidebar', active: 'false' } },
    block('secSidebar', [
      sw('hideSidebar', 'hideSidebar', 'hideSidebarDesc'),
      el('div', { className: 'chip-wall' },
        chip('rightAlignSidebar', 'rightAlignSidebar'),
        chip('hidePremiumUpsell', 'hidePremiumUpsell', { mode: 'hide' }),
        chip('hideGrok', 'hideGrok', { mode: 'hide' }),
        chip('hideChatDrawer', 'hideChatDrawer', { mode: 'hide' }),
        chip('hideTitleCount', 'hideTitleCount', { mode: 'hide' })
      ),
      seg('combo-search', 'searchBar', [['default', 'searchDefault'], ['transparent', 'searchTransparent'], ['hidden', 'searchHidden']], { combo: 'searchBar' }),
    ]),
    block('secSidebarMat', [
      sw('floatingSidebars', 'floatingSidebars', 'floatingSidebarsDesc'),
      seg('sidebarMode', 'sidebarMode', [['liquid', 'modeLiquid'], ['glass', 'modeGlass'], ['solid', 'modeSolid']], { dataKey: 'sidebarMode' }),
      el('div', { id: 'sidebar-liquid-options' },
        radioList('sidebarTier', 'sidebarTier', TIERS, { dataKey: 'sidebarTier', describedby: 'sidebar-liquid-state' }),
        el('p', { className: 'inote', id: 'sidebar-liquid-state', attrs: { role: 'status' } })
      ),
      slider('sidebarOpacity', 'sidebarOpacity', 15, 100, 1, { rowDataset: { sidebarGlass: '' } }),
      slider('sidebarBlur', 'sidebarBlur', 0, 60, 1, { rowDataset: { sidebarGlass: '' } }),
    ])
  );

  // Corners, Typography & Cursor Zone
  const radiusPresets = el('span', { className: 'mini-actions' },
    ...[
      ['cornerSquare', { navRadius: 0, sidebarRadius: 0, timelineRadius: 0, floatingRadius: 0, itemRadius: 0 }],
      ['cornerStd', { navRadius: 24, sidebarRadius: 24, timelineRadius: 28, floatingRadius: 16, itemRadius: 12 }],
      ['cornerRound', { navRadius: 32, sidebarRadius: 32, timelineRadius: 36, floatingRadius: 24, itemRadius: 20 }],
    ].map(([labelKey, patch]) => {
      const b = el('button', { type: 'button', className: 'mini-btn', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: labelKey } });
      b.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, ...patch }); });
      return b;
    })
  );

  const zoneCorners = el('div', { className: 'zone-pane', dataset: { zonePane: 'corners', active: 'false' } },
    block('secCorners', [
      slider('timelineRadius', 'rTimeline', 0, 40, 1, { rowId: 'timeline-radius-row' }),
      slider('navRadius', 'rNav', 0, 32, 1),
      slider('sidebarRadius', 'rSidebar', 0, 32, 1),
      slider('floatingRadius', 'rFloating', 0, 32, 1),
      slider('itemRadius', 'rItem', 0, 24, 1),
    ], { actions: radiusPresets, noteKey: 'cornersNote' }),
    block('secText', [
      seg('readingTextTone', 'readingTextTone', [['auto', 'toneAuto'], ['light', 'toneLight'], ['dark', 'toneDark']], { dataKey: 'readingTextTone' }),
      sw('systemFont', 'systemFont', 'systemFontDesc'),
      sw('ignoreReducedTransparency', 'ignoreReduced', 'ignoreReducedDesc', { rowId: 'reduced-transparency-row', hidden: true }),
    ]),
    block('secCursor', [
      seg('combo-cursor', 'cursorMode', [['off', 'cursorOff'], ['glass', 'cursorGlass'], ['only', 'cursorOnly']], {
        combo: 'cursorMode',
        hintKey: 'cursorHint',
      }),
    ])
  );

  wsCanvas.append(
    block('secPresets', [styleGrid], { raw: true, actions: el('span', { className: 'mini-actions' }, undoPresetBtn) }),
    block('secWireframe', [wireframe], { raw: true }),
    zoneTimeline, zoneWallpaper, zoneNav, zoneSidebar, zoneCorners
  );

  // =========================================================================
  // WORKSPACE 2: Clean — Filter Chips + Reading Rules + Keyword / Quote Blocker
  // =========================================================================
  wsClean.append(
    block('secHideContent', [
      el('div', { className: 'chip-wall' },
        chip('hideAds', 'hideAds', { mode: 'hide' }),
        chip('hideSuggestions', 'hideSuggestions', { mode: 'hide' }),
        chip('hideTimelineModules', 'hideTimelineModules', { mode: 'hide' }),
        chip('hidePaidPartnerships', 'hidePaidPartnerships', { mode: 'hide' }),
        chip('hideAIGenerated', 'hideAIGenerated', { mode: 'hide' }),
        chip('hideReposts', 'hideReposts', { mode: 'hide' }),
        chip('hideQuotes', 'hideQuotes', { mode: 'hide' }),
        chip('hideReplies', 'hideReplies', { mode: 'hide' })
      ),
    ], { noteKey: 'hideContentNote' }),
    block('secHideMetrics', [
      el('div', { className: 'chip-wall' },
        chip('hideViewCount', 'hideViewCount', { mode: 'hide' }),
        chip('hideReplyCount', 'hideReplyCount', { mode: 'hide' }),
        chip('hideRepostCount', 'hideRepostCount', { mode: 'hide' }),
        chip('hideLikeCount', 'hideLikeCount', { mode: 'hide' }),
        chip('hideFollowCount', 'hideFollowCount', { mode: 'hide' }),
        chip('hideTopTabs', 'hideTopTabs', { mode: 'hide' }),
        chip('hideComposer', 'hideComposer', { mode: 'hide' }),
        chip('zen', 'zen')
      ),
    ], { noteKey: 'hideMetricsNote' }),
    block('secSorting', [
      el('div', { className: 'chip-wall' },
        chip('defaultFollowing', 'defaultFollowing'),
        chip('followingRecent', 'followingRecent'),
        chip('searchLatest', 'searchLatest'),
        chip('repliesLatest', 'repliesLatest')
      ),
    ], { noteKey: 'sortingNote' }),
    block('secPostDisplay', [
      seg('postTimeMode', 'postTimeMode', [['relative', 'timeRel'], ['absolute', 'timeAbs'], ['mixed', 'timeMix']], { dataKey: 'postTimeMode' }),
      el('div', { className: 'chip-wall' },
        chip('imageGrid', 'imageGrid'),
        chip('linkHeadlines', 'linkHeadlines'),
        chip('skipTco', 'skipTco'),
        chip('linkPostCounts', 'linkPostCounts')
      ),
      seg('combo-share', 'shareCopy', [['native', 'shareNative'], ['both', 'shareBoth'], ['replace', 'shareReplace']], { combo: 'shareCopy' }),
    ]),
    block('secKeywords', [
      el('label', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'keywordsTitle', searchExtra: 'mutedKeywords regex mute filter' } },
        el('span', { className: 'field-label', dataset: { i18n: 'keywordsTitle' } }),
        el('small', { dataset: { i18n: 'keywordsDesc' } }),
        el('textarea', { dataset: { key: 'mutedKeywords', lgCursor: 'off' }, maxLength: 50000, spellcheck: false, attrs: { 'aria-describedby': 'keyword-error' } }),
        el('small', { id: 'keyword-error', className: 'danger', attrs: { role: 'status' } })
      ),
      sw('muteQuotes', 'muteQuotes', 'muteQuotesDesc'),
      el('div', { id: 'muted-quotes' }),
    ])
  );

  // =========================================================================
  // WORKSPACE 3: Tools — Action Bar Order + Downloads + Screenshots + Audio
  // =========================================================================
  const ACTION_LABEL_KEY = {
    reply: 'actReply', repost: 'actRepost', like: 'actLike', views: 'actViews',
    bookmark: 'actBookmark', share: 'actShare', grok: 'actGrok', screenshot: 'actScreenshot', download: 'actDownload',
  };
  const actionOrderList = el('ol', { id: 'action-order-list', dataset: { searchKey: 'secActionOrder', searchExtra: 'postActionOrder postActionHidden reorder hide buttons' } });
  const actionOrderResetBtn = el('button', { type: 'button', className: 'mini-btn', id: 'action-order-reset', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'actionOrderReset' } });
  actionOrderResetBtn.addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    commit({ ...settings, postActionOrder: [...DEFAULTS.postActionOrder], postActionHidden: [] });
  });
  function isActionHidden(state, kind) {
    const hidden = Array.isArray(state.postActionHidden) && state.postActionHidden.includes(kind);
    if (kind === 'views') return !!state.hideViewCount || hidden;
    if (kind === 'screenshot') return !state.postScreenshot || hidden;
    if (kind === 'download') return !state.mediaDownloadEnabled || hidden;
    return hidden;
  }
  function toggleActionHidden(kind) {
    const nextHidden = !isActionHidden(settings, kind);
    const hiddenSet = new Set(Array.isArray(settings.postActionHidden) ? settings.postActionHidden : []);
    const next = { ...settings };
    if (kind === 'views') {
      next.hideViewCount = nextHidden;
      hiddenSet.delete('views');
    } else if (kind === 'screenshot') {
      next.postScreenshot = !nextHidden;
      hiddenSet.delete('screenshot');
    } else if (kind === 'download') {
      next.mediaDownloadEnabled = !nextHidden;
      hiddenSet.delete('download');
    } else {
      if (nextHidden) hiddenSet.add(kind);
      else hiddenSet.delete(kind);
    }
    next.postActionHidden = DEFAULTS.postActionOrder.filter(k => hiddenSet.has(k));
    commit(next);
  }
  let draggedActionKind = '';
  function moveActionOrder(kind, dir) {
    const order = [...(settings.postActionOrder || DEFAULTS.postActionOrder)];
    const i = order.indexOf(kind), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    commit({ ...settings, postActionOrder: order });
  }
  function renderActionOrderUI(order, state = settings) {
    const list = Array.isArray(order) && order.length ? order : DEFAULTS.postActionOrder;
    const frag = document.createDocumentFragment();
    list.forEach((kind, idx) => {
      const label = t(ACTION_LABEL_KEY[kind] || kind);
      const hidden = isActionHidden(state, kind);
      const visLabel = t(hidden ? 'actionShow' : 'actionHide', { name: label });
      const visBtn = el('button', {
        type: 'button', className: 'act-vis',
        attrs: { 'aria-pressed': String(hidden), 'aria-label': visLabel, title: visLabel },
        dataset: { lgCursor: 'highlight', lgCursorRadius: '6', actionToggle: kind },
        html: icon(hidden ? SVG.eyeOff : SVG.eye),
      });
      const upBtn = el('button', {
        type: 'button', className: 'act-move', disabled: idx === 0,
        attrs: { 'aria-label': `${t('moveUp')} ${label}` },
        dataset: { lgCursor: 'highlight', lgCursorRadius: '6' },
        html: icon(SVG.up),
      });
      const downBtn = el('button', {
        type: 'button', className: 'act-move', disabled: idx === list.length - 1,
        attrs: { 'aria-label': `${t('moveDown')} ${label}` },
        dataset: { lgCursor: 'highlight', lgCursorRadius: '6' },
        html: icon(SVG.down),
      });
      visBtn.addEventListener('click', ev => { if (ev.isTrusted) toggleActionHidden(kind); });
      upBtn.addEventListener('click', ev => { if (ev.isTrusted) moveActionOrder(kind, -1); });
      downBtn.addEventListener('click', ev => { if (ev.isTrusted) moveActionOrder(kind, 1); });
      const li = el('li', { className: 'act-item', draggable: true, dataset: { actionKind: kind, hidden: String(hidden) } },
        el('span', { className: 'act-grip', dataset: { lgCursor: 'off' }, html: icon(SVG.grip) }),
        el('span', { className: 'act-idx', text: String(idx + 1) }),
        el('span', { className: 'act-name', text: label }),
        visBtn,
        upBtn,
        downBtn
      );
      li.addEventListener('dragstart', ev => {
        draggedActionKind = kind;
        li.dataset.dragging = 'true';
        ev.dataTransfer?.setData('text/plain', kind);
      });
      li.addEventListener('dragend', () => {
        draggedActionKind = '';
        delete li.dataset.dragging;
        for (const item of actionOrderList.children) delete item.dataset.over;
      });
      li.addEventListener('dragover', ev => {
        if (!draggedActionKind || draggedActionKind === kind) return;
        ev.preventDefault();
        li.dataset.over = 'true';
      });
      li.addEventListener('dragleave', () => { delete li.dataset.over; });
      li.addEventListener('drop', ev => {
        ev.preventDefault();
        delete li.dataset.over;
        if (!ev.isTrusted || !draggedActionKind || draggedActionKind === kind) return;
        const cur = [...(settings.postActionOrder || DEFAULTS.postActionOrder)];
        const from = cur.indexOf(draggedActionKind), to = cur.indexOf(kind);
        if (from < 0 || to < 0) return;
        const [moved] = cur.splice(from, 1);
        cur.splice(to, 0, moved);
        commit({ ...settings, postActionOrder: cur });
      });
      frag.append(li);
    });
    actionOrderList.replaceChildren(frag);
  }

  const tplInput = el('input', { type: 'text', dataset: { key: 'downloadFilenameTemplate', lgCursor: 'off' }, spellcheck: false, autocomplete: 'off' });
  const tplPreview = el('p', { className: 'inote', id: 'download-template-preview', attrs: { role: 'status' } });
  tplInput.addEventListener('input', () => {
    tplPreview.textContent = t('tplPreview', { name: downloadFilenamePreview(tplInput.value) });
  });
  const tokenBar = el('div', { className: 'token-bar' },
    ...['{handle}', '{name}', '{id}', '{date}', '{time}', '{index}', '{ext}'].map(tok => {
      const b = el('button', { type: 'button', className: 'token-btn', text: tok, title: tok, dataset: { lgCursor: 'highlight', lgCursorRadius: '5' } });
      b.addEventListener('click', ev => {
        if (!ev.isTrusted) return;
        const start = tplInput.selectionStart ?? tplInput.value.length;
        const end = tplInput.selectionEnd ?? start;
        const next = tplInput.value.slice(0, start) + tok + tplInput.value.slice(end);
        tplInput.value = next;
        tplPreview.textContent = t('tplPreview', { name: downloadFilenamePreview(next) });
        commit({ ...settings, downloadFilenameTemplate: next });
        tplInput.focus();
        tplInput.setSelectionRange(start + tok.length, start + tok.length);
      });
      return b;
    })
  );

  const historyAcc = el('details', { className: 'acc', id: 'history-page' },
    el('summary', { id: 'history-open', dataset: { lgCursor: 'highlight', lgCursorRadius: '8', searchKey: 'historyTitle' } },
      el('span', { dataset: { i18n: 'historyTitle' } }),
      el('span', { className: 'badge', id: 'history-count' }),
      el('span', { html: icon(SVG.chevron) }).firstChild
    ),
    el('div', { className: 'acc-body' },
      el('p', { className: 'inote', id: 'download-summary', attrs: { role: 'status' } }),
      el('ol', { id: 'download-history' }),
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action', id: 'history-more', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'historyMore' } }),
        el('button', { type: 'button', className: 'action danger', id: 'history-clear', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'historyClear' } })
      )
    )
  );

  wsTools.append(
    block('secActionOrder', [actionOrderList], {
      actions: el('span', { className: 'mini-actions' }, actionOrderResetBtn),
      noteKey: 'actionOrderNote',
    }),
    block('secDownload', [
      el('div', { className: 'chip-wall' },
        chip('mediaDownloadEnabled', 'mediaDownloadEnabled')
      ),
      sw('rightClickSaveOrig', 'rightClickSaveOrig', 'rightClickSaveOrigDesc'),
      el('label', { className: 'field', dataset: { searchKey: 'tplTitle', searchExtra: 'downloadFilenameTemplate' } },
        el('span', { className: 'field-label', dataset: { i18n: 'tplTitle' } }),
        tokenBar,
        tplInput
      ),
      tplPreview,
    ], { noteKey: 'tplNote' }),
    block('', [historyAcc], { raw: true }),
    block('secScreenshot', [
      sw('postScreenshot', 'postScreenshot', 'postScreenshotDesc'),
      seg('screenshotAction', 'screenshotAction', [['copy', 'actCopy'], ['download', 'actDl'], ['both', 'actBoth']], { dataKey: 'screenshotAction' }),
      el('div', { className: 'chip-wall' },
        chip('screenshotThread', 'screenshotThread'),
        chip('screenshotFullText', 'screenshotFullText'),
        chip('screenshotExcerpt', 'screenshotExcerpt'),
        chip('screenshotFooter', 'screenshotFooter')
      ),
    ], { noteKey: 'screenshotNote' }),
    block('secAudio', [
      sw('rememberVideoVolume', 'rememberVideoVolume', 'rememberVideoVolumeDesc'),
      slider(null, 'volumeLabel', 0, 100, 0.1, { id: 'video-volume' }),
      sw('balanceVideoAudio', 'balanceVideoAudio', 'balanceVideoAudioDesc'),
      el('p', { className: 'inote', id: 'audio-state', attrs: { role: 'status' }, dataset: { i18n: 'audioIdle' } }),
    ])
  );

  // =========================================================================
  // WORKSPACE 4: System — Language + Backup + Sync + Live Custom CSS + Experimental Lab
  // =========================================================================
  const LANG_OPTIONS = [
    ['auto', 'langAuto', false],
    ['en', 'English', true],
    ['ja', '日本語', true],
    ['ko', '한국어', true],
    ['zh-Hant', '繁體中文', true],
    ['zh-Hans', '简体中文', true],
  ];

  wsSystem.append(
    block('secLanguage', [
      seg('language', 'langLabel', LANG_OPTIONS, { dataKey: 'language', wrapGrid: true }),
    ]),
    block('secBackup', [
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action primary', id: 'export', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'exportBtn', searchKey: 'exportBtn' } }),
        el('button', { type: 'button', className: 'action', id: 'import', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'importBtn', searchKey: 'importBtn' } }),
        el('button', { type: 'button', className: 'action danger', id: 'reset', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'resetBtn', searchKey: 'resetBtn' } }),
        el('input', { type: 'file', id: 'import-file', accept: 'application/json,.json', hidden: true })
      ),
    ], { noteKey: 'backupNote' }),
    block('secSync', [
      seg('sync-provider', 'syncProvider', [['drive', 'Google Drive', true], ['webdav', 'WebDAV', true]]),
      el('label', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'syncUrl', searchExtra: 'sync url' } },
        el('span', { className: 'field-label', id: 'sync-url-label', dataset: { i18n: 'syncUrl' } }),
        el('input', { type: 'url', id: 'sync-url', placeholder: 'https://…', autocomplete: 'off', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('label', { className: 'field', dataset: { lgCursor: 'off', syncProvider: 'drive', searchKey: 'syncKey', searchExtra: 'sync key' } },
        el('span', { className: 'field-label', dataset: { i18n: 'syncKey' } }),
        el('input', { type: 'password', id: 'sync-key', autocomplete: 'off', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('label', { className: 'field', dataset: { lgCursor: 'off', syncProvider: 'webdav', searchKey: 'syncUser', searchExtra: 'webdav username' } },
        el('span', { className: 'field-label', dataset: { i18n: 'syncUser' } }),
        el('input', { type: 'text', id: 'sync-user', autocomplete: 'off', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('label', { className: 'field', dataset: { lgCursor: 'off', syncProvider: 'webdav', searchKey: 'syncPass', searchExtra: 'webdav password' } },
        el('span', { className: 'field-label', dataset: { i18n: 'syncPass' } }),
        el('input', { type: 'password', id: 'sync-password', autocomplete: 'new-password', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('p', { className: 'inote', id: 'sync-connection', attrs: { role: 'status' } }),
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action primary', id: 'sync-now', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncNow' }, attrs: { 'aria-describedby': 'sync-connection' } }),
        el('button', { type: 'button', className: 'action', id: 'sync-test', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncTest' } }),
        el('button', { type: 'button', className: 'action', id: 'sync-save', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncSave' } }),
        el('button', { type: 'button', className: 'action', id: 'sync-discard', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncDiscard' } })
      ),
      el('p', { className: 'inote', id: 'sync-state', attrs: { role: 'status', 'aria-live': 'polite' } }),
      sw(null, 'syncAuto', 'syncAutoDesc', { id: 'sync-auto', describedby: 'sync-connection' }),
    ]),
    block('secCSS', [
      el('label', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'cssTitle', searchExtra: 'customCSS stylesheet' } },
        el('span', { className: 'field-label', dataset: { i18n: 'cssTitle' } }),
        el('small', { dataset: { i18n: 'cssDesc' } }),
        el('textarea', { dataset: { key: 'customCSS', lgCursor: 'off', i18nPlaceholder: 'cssPlaceholder' }, spellcheck: false })
      ),
      el('div', { id: 'css-pending', hidden: true },
        el('p', { className: 'inote', id: 'css-pending-state', attrs: { role: 'status' } }),
        el('details', {}, el('summary', { dataset: { i18n: 'cssReview' } }), el('pre', { id: 'css-pending-text' })),
        el('div', { className: 'btn-row' },
          el('button', { type: 'button', className: 'action primary', id: 'css-accept', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'cssAccept' } }),
          el('button', { type: 'button', className: 'action', id: 'css-keep', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'cssKeep' } })
        )
      ),
    ]),
    block('secExp', [
      el('div', { id: 'experimental-options' },
        sw('expContentVisibility', 'expCV', 'expCVDesc'),
        sw('expDisableAnimations', 'expAnim', 'expAnimDesc'),
        sw('expContainOffscreen', 'expContain', 'expContainDesc'),
        sw('expDeferMedia', 'expDefer', 'expDeferDesc')
      ),
      el('p', { className: 'inote', id: 'experimental-empty', dataset: { i18n: 'expEmpty' } }),
    ], { noteKey: 'expNote' }),
    block('secSupport', [
      sw(null, 'starToggle', 'starToggleDesc', { id: 'star-prompt' }),
    ])
  );

  // =========================================================================
  // Workspace Switching & Wireframe Zone Switching (with keyboard arrow support)
  // =========================================================================
  const TAB_ORDER = ['canvas', 'clean', 'tools', 'system'];
  function selectTab(tab) {
    if (!TAB_ORDER.includes(tab)) return;
    ui.tab = tab;
    for (const btn of shadow.querySelectorAll('.tab-btn')) {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
    }
    for (const ws of shadow.querySelectorAll('.ws')) {
      ws.dataset.active = String(ws.dataset.ws === tab);
    }
    if (searchInput.value) { searchInput.value = ''; renderSearch(); }
    scrollEl.scrollTop = 0;
  }

  function selectZone(zone) {
    if (!ZONE_TABS.some(z => z[0] === zone)) return;
    ui.zone = zone;
    for (const z of shadow.querySelectorAll('[data-zone]')) {
      z.setAttribute('aria-pressed', String(z.dataset.zone === zone));
    }
    for (const pane of shadow.querySelectorAll('[data-zone-pane]')) {
      pane.dataset.active = String(pane.dataset.zonePane === zone);
    }
  }

  const tabsNav = $('#tabs');
  tabsNav.addEventListener('keydown', ev => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    const i = TAB_ORDER.indexOf(ui.tab);
    if (i < 0) return;
    ev.preventDefault();
    const next = TAB_ORDER[(i + (ev.key === 'ArrowRight' ? 1 : -1) + TAB_ORDER.length) % TAB_ORDER.length];
    selectTab(next);
    shadow.querySelector(`.tab-btn[data-tab="${next}"]`)?.focus();
  });
  for (const btn of shadow.querySelectorAll('.tab-btn')) {
    btn.addEventListener('click', () => selectTab(btn.dataset.tab));
  }
  for (const z of shadow.querySelectorAll('[data-zone]')) {
    z.addEventListener('click', () => selectZone(z.dataset.zone));
  }

  // =========================================================================
  // Live Page Element Picker (Click-to-Edit directly on X; full event capture!)
  // =========================================================================
  let pickOverlay = null, pickLabel = null;
  function ensurePickOverlay() {
    if (pickOverlay) return;
    pickOverlay = document.createElement('div');
    pickOverlay.id = 'xm-picker-box';
    pickOverlay.style.cssText = 'position:fixed;z-index:2147483040;pointer-events:none;border:2px solid #1d9bf0;background:rgb(29 155 240 / .1);border-radius:10px;transition:all 90ms ease;display:none';
    pickLabel = document.createElement('span');
    pickLabel.style.cssText = 'position:absolute;top:-24px;left:0;padding:2px 8px;border-radius:6px;background:#1d9bf0;color:#fff;font:700 11.5px/18px system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgb(0 0 0 / .25)';
    pickOverlay.append(pickLabel);
  }

  function classifyPageTarget(target) {
    if (!(target instanceof Element)) return null;
    if (host.contains(target) || launcherHost.contains(target)) return null;
    const video = target.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"],video');
    if (video) return { el: video, label: t('pickLabelVideo'), tab: 'tools' };
    const layer = target.closest('#layers [role="dialog"],#layers [role="menu"],#layers [data-testid="Dropdown"]');
    if (layer) return { el: layer, label: t('pickLabelOverlay'), tab: 'canvas', zone: 'sidebar' };
    // Never match in-column nav[aria-label] to left navigation (Claude Opus M5).
    const nav = target.closest('[data-xm-nav-panel],header[role="banner"]');
    if (nav) return { el: nav, label: t('pickLabelNav'), tab: 'canvas', zone: 'nav' };
    const sidebar = target.closest('[data-xm-sidebar],[data-testid="sidebarColumn"]');
    if (sidebar) return { el: sidebar, label: t('pickLabelSidebar'), tab: 'canvas', zone: 'sidebar' };
    const article = target.closest('article');
    if (article) return { el: article, label: t('pickLabelPost'), tab: 'clean' };
    const primary = target.closest('[data-xm-primary],[data-testid="primaryColumn"],main');
    if (primary) return { el: primary, label: t('pickLabelTimeline'), tab: 'canvas', zone: 'timeline' };
    return { el: document.body, label: t('pickLabelBg'), tab: 'canvas', zone: 'wallpaper' };
  }

  function onPickMove(ev) {
    if (!ui.picking) return;
    const hit = classifyPageTarget(ev.target);
    if (!hit) { if (pickOverlay) pickOverlay.style.display = 'none'; return; }
    ensurePickOverlay();
    if (!pickOverlay.isConnected && document.body) document.body.append(pickOverlay);
    const r = hit.el.getBoundingClientRect();
    const { leftInset, rightInset } = editorInsets();
    const x = Math.max(leftInset + 2, r.left);
    const y = Math.max(26, r.top);
    const w = Math.max(40, Math.min((document.documentElement.clientWidth || innerWidth) - rightInset - x - 2, r.width));
    const h = Math.max(40, Math.min(innerHeight - y - 4, r.height));
    pickOverlay.style.display = 'block';
    pickOverlay.style.left = `${x}px`;
    pickOverlay.style.top = `${y}px`;
    pickOverlay.style.width = `${w}px`;
    pickOverlay.style.height = `${h}px`;
    pickLabel.textContent = hit.label;
  }

  function onPickBlock(ev) {
    if (!ui.picking) return;
    if (!(ev.target instanceof Element) || host.contains(ev.target) || launcherHost.contains(ev.target)) return;
    ev.preventDefault();
    ev.stopPropagation();
  }

  function onPickClick(ev) {
    if (!ui.picking) return;
    const hit = classifyPageTarget(ev.target);
    if (!hit) return;
    ev.preventDefault();
    ev.stopPropagation();
    setPicking(false);
    if (ui.collapsed) setCollapsed(false);
    selectTab(hit.tab);
    if (hit.zone) selectZone(hit.zone);
    status(t('jumpedMsg', { label: hit.label }));
  }

  function onPickKey(ev) {
    if (ui.picking && ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      setPicking(false);
    }
  }

  function onPickScroll() {
    if (pickOverlay) pickOverlay.style.display = 'none';
  }

  const PICK_BLOCK_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick', 'contextmenu'];
  function setPicking(on) {
    if (ui.picking === on) return;
    ui.picking = on;
    $('#pick-btn').setAttribute('aria-pressed', String(on));
    $('#pick-banner').hidden = !on;
    if (on) {
      document.addEventListener('pointermove', onPickMove, true);
      document.addEventListener('click', onPickClick, true);
      document.addEventListener('keydown', onPickKey, true);
      window.addEventListener('scroll', onPickScroll, true);
      for (const type of PICK_BLOCK_EVENTS) document.addEventListener(type, onPickBlock, true);
      status(t('pickBanner'));
    } else {
      document.removeEventListener('pointermove', onPickMove, true);
      document.removeEventListener('click', onPickClick, true);
      document.removeEventListener('keydown', onPickKey, true);
      window.removeEventListener('scroll', onPickScroll, true);
      for (const type of PICK_BLOCK_EVENTS) document.removeEventListener(type, onPickBlock, true);
      if (pickOverlay) { pickOverlay.style.display = 'none'; pickOverlay.remove(); }
    }
  }
  $('#pick-btn').addEventListener('click', () => setPicking(!ui.picking));
  $('#pick-exit').addEventListener('click', () => setPicking(false));

  // =========================================================================
  // Safe Live Original-X Comparison + Persisted Settings Protection (Claude Opus H1 & H2)
  // =========================================================================
  let previewBaseline = null, previewRaf = 0, scrubKey = '', cancelledScrubKey = '', activeScrubInput = null, scrubCancelledUntilRelease = false;

  function persistedSettings() {
    const base = previewBaseline || settings;
    return ui.comparing ? { ...base, enabled: ui.savedEnabled } : { ...base };
  }

  function leaveCompare(restore = false) {
    if (!ui.comparing) return;
    ui.comparing = false;
    $('#compare-btn').setAttribute('aria-pressed', 'false');
    $('#compare-banner').hidden = true;
    if (restore) settings = { ...settings, enabled: ui.savedEnabled };
  }

  function applyRemoteSettings(incoming) {
    const prevLang = activeLang();
    ui.savedEnabled = incoming.enabled;
    if (ui.comparing) {
      settings = { ...incoming, enabled: false };
    } else if (previewBaseline && scrubKey) {
      const scrubbed = settings[scrubKey];
      previewBaseline = { ...incoming };
      settings = { ...incoming, [scrubKey]: scrubbed };
    } else {
      previewBaseline = null;
      settings = incoming;
    }
    apply();
    if (booted) refresh();
    updateVideoAudio();
    if (activeLang() !== prevLang) relocalizeAll();
    else if (ui.open) syncUI();
  }

  function setCompareOriginal(on) {
    if (ui.comparing === on) return;
    if (on) {
      if (!settings.enabled) { status(t('alreadyOffMsg')); return; }
      ui.savedEnabled = settings.enabled;
      ui.comparing = true;
      settings = { ...settings, enabled: false };
    } else {
      ui.comparing = false;
      settings = { ...settings, enabled: ui.savedEnabled };
    }
    $('#compare-btn').setAttribute('aria-pressed', String(ui.comparing));
    $('#compare-banner').hidden = !ui.comparing;
    apply();
    if (booted) refresh();
    updateVideoAudio();
    syncUI();
    status(ui.comparing ? t('comparingMsg') : t('restoredMsg'));
  }

  $('#compare-btn').addEventListener('click', () => setCompareOriginal(!ui.comparing));
  $('#compare-exit').addEventListener('click', () => setCompareOriginal(false));

  // Master power button in footer
  $('#power-btn').addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    if (ui.comparing) leaveCompare(true);
    commit({ ...settings, enabled: !settings.enabled });
  });

  // =========================================================================
  // Instant Search across all 4 workspaces & zones (accurate titles & visibility check)
  // =========================================================================
  const ALIASES = new Map([
    ['ads', 'hideAds'], ['sync', 'secSync'], ['cursor', 'cursorMode'], ['download', 'mediaDownloadEnabled'],
    ['screenshot', 'postScreenshot'], ['glass', 'timelineMode'], ['blur', 'blur'], ['background', 'showBackground'],
    ['wallpaper', 'showBackground'], ['nav', 'navLabels'], ['font', 'systemFont'], ['time', 'postTimeMode'],
    ['volume', 'rememberVideoVolume'], ['mute', 'keywordsTitle'], ['backup', 'exportBtn'], ['css', 'cssTitle'],
    ['grok', 'hideGrok'], ['radius', 'rTimeline'], ['star', 'starToggle'], ['width', 'width'],
    ['center', 'centerTimeline'], ['liquid', 'timelineMode'], ['floating', 'floatingTimeline'],
    ['language', 'langLabel'], ['lang', 'langLabel'], ['order', 'secActionOrder'],
  ]);

  let searchIndex = [];
  function isNodeCurrentlyAvailable(node) {
    let cur = node;
    while (cur && cur !== editorForm) {
      if (cur.hidden && !cur.classList.contains('ws') && !cur.hasAttribute('data-zone-pane')) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function rebuildSearchIndex() {
    searchIndex = [];
    const frag = document.createDocumentFragment();
    const wsNames = { canvas: t('tabCanvas'), clean: t('tabClean'), tools: t('tabTools'), system: t('tabSystem') };
    const zoneNames = Object.fromEntries(ZONE_TABS.map(([z, k]) => [z, t(k)]));
    for (const node of editorForm.querySelectorAll('[data-search-key],[data-search-nav]')) {
      const ws = node.closest('.ws')?.dataset.ws || 'canvas';
      const zone = node.closest('[data-zone-pane]')?.dataset.zonePane || '';
      const key = node.dataset.searchKey || '';
      const navKey = node.dataset.searchNav || '';
      const title = navKey ? navLabel(navKey) : (key ? t(key) : '');
      if (!title) continue;
      const breadcrumb = [wsNames[ws], zone ? zoneNames[zone] : ''].filter(Boolean).join(' › ');
      const enTitle = navKey ? (I18N_NAV.en[navKey] || navKey) : (I18N.en[key] || '');
      const text = [title, enTitle, breadcrumb, node.dataset.searchExtra || '', key, navKey, node.id].join(' ').toLowerCase();
      const hit = el('button', { type: 'button', className: 's-hit', dataset: { lgCursor: 'highlight', lgCursorRadius: '8' } },
        el('span', {}, el('strong', { text: title }), el('small', { text: breadcrumb })),
        el('span', { html: icon(SVG.chevron) }).firstChild
      );
      hit.addEventListener('click', () => {
        searchInput.value = '';
        renderSearch();
        selectTab(ws);
        if (zone) selectZone(zone);
        const acc = node.closest('details.acc');
        if (acc) acc.open = true;
        node.scrollIntoView?.({ block: 'center', behavior: 'instant' });
        node.classList.remove('flash');
        void node.offsetWidth;
        node.classList.add('flash');
        const focusable = node.matches('button,input,textarea') ? node : node.querySelector('input,button,textarea');
        focusable?.focus?.({ preventScroll: true });
      });
      frag.append(hit);
      searchIndex.push({ hit, node, text, key });
    }
    searchResults.replaceChildren(frag);
  }

  function renderSearch() {
    const raw = searchInput.value.trim();
    const q = raw.toLowerCase();
    searchClear.hidden = !searchInput.value;
    const searching = !!q;
    searchWrap.hidden = !searching;
    editorForm.hidden = searching;
    if (!searching) return;
    const aliasKey = ALIASES.get(q);
    let count = 0;
    for (const item of searchIndex) {
      const visible = isNodeCurrentlyAvailable(item.node);
      const ok = visible && (item.text.includes(q) || (aliasKey && item.key === aliasKey));
      item.hit.hidden = !ok;
      if (ok) count++;
    }
    searchEmpty.hidden = count > 0;
    searchEmpty.textContent = t('searchEmpty', { q: raw });
  }

  function toggleSearch(force) {
    ui.searchOpen = force !== undefined ? force : !ui.searchOpen;
    searchBar.hidden = !ui.searchOpen;
    $('#search-toggle').setAttribute('aria-pressed', String(ui.searchOpen));
    if (ui.searchOpen) { searchInput.focus(); }
    else { searchInput.value = ''; renderSearch(); }
  }
  $('#search-toggle').addEventListener('click', () => toggleSearch());
  searchInput.addEventListener('input', renderSearch);
  searchClear.addEventListener('click', () => { searchInput.value = ''; renderSearch(); searchInput.focus(); });
  searchInput.addEventListener('keydown', ev => {
    if (ev.isComposing || !searchInput.value.trim()) return;
    const first = searchResults.querySelector('.s-hit:not([hidden])');
    if (ev.key === 'Enter') { ev.preventDefault(); first?.click(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); first?.focus(); }
  });

  // =========================================================================
  // Dock Side, Collapse, Resize & Live Viewport Integration
  // =========================================================================
  let animTimer = 0;
  function syncEditorViewport(animate = false) {
    const info = editorInsets();
    studio.dataset.open = String(ui.open);
    studio.dataset.collapsed = String(ui.collapsed);
    studio.dataset.side = ui.side;
    // Match clamped push width at 768-900px so editor never overlaps page content (Claude Opus M4).
    studio.style.setProperty('--w', `${info.push ? info.width : ui.width}px`);

    expandPill.dataset.visible = String(ui.open && ui.collapsed);
    expandPill.dataset.side = ui.side;
    $('#dock-left').setAttribute('aria-pressed', String(ui.side === 'left'));
    $('#dock-right').setAttribute('aria-pressed', String(ui.side === 'right'));

    root.dataset.xmEditorOpen = String(info.push);
    root.dataset.xmEditorSide = ui.side;
    root.style.setProperty('--xm-editor-left', `${info.leftInset}px`);
    root.style.setProperty('--xm-editor-right', `${info.rightInset}px`);
    root.style.setProperty('--xm-editor-width', `${info.width}px`);

    if (animate) {
      clearTimeout(animTimer);
      root.dataset.xmEditorAnimate = 'true';
      animTimer = setTimeout(() => {
        delete root.dataset.xmEditorAnimate;
        if (booted) { refresh(); starPrompt?.update(); }
      }, 270);
    } else if (animTimer || root.dataset.xmEditorAnimate) {
      clearTimeout(animTimer);
      animTimer = 0;
      delete root.dataset.xmEditorAnimate;
    }
    if (booted) { refresh(); starPrompt?.update(); }
  }

  function setDockSide(side) {
    if ((side !== 'left' && side !== 'right') || ui.side === side) return;
    ui.side = side;
    saveEditorPrefs();
    // #studio switches edges immediately; snap body padding and floating search in the same frame.
    syncEditorViewport(false);
    status(side === 'left' ? t('dockLeftMsg') : t('dockRightMsg'));
  }
  $('#dock-left').addEventListener('click', () => setDockSide('left'));
  $('#dock-right').addEventListener('click', () => setDockSide('right'));

  function setCollapsed(collapsed) {
    if (!ui.open || ui.collapsed === collapsed) return;
    ui.collapsed = collapsed;
    syncEditorViewport(true);
  }
  $('#collapse-btn').addEventListener('click', () => setCollapsed(true));
  $('#expand-btn').addEventListener('click', () => setCollapsed(false));

  // Inner-edge drag resize
  {
    const resizer = $('#resizer');
    let dragging = false, startX = 0, startW = 368, raf = 0;
    resizer.addEventListener('pointerdown', ev => {
      if (ev.button !== 0 || !ui.open || ui.collapsed) return;
      ev.preventDefault();
      dragging = true; startX = ev.clientX; startW = ui.width;
      studio.dataset.resizing = 'true';
      resizer.setPointerCapture?.(ev.pointerId);
    });
    resizer.addEventListener('pointermove', ev => {
      if (!dragging) return;
      const delta = ui.side === 'left' ? ev.clientX - startX : startX - ev.clientX;
      const vw = document.documentElement.clientWidth || innerWidth || 1280;
      const maxW = Math.min(480, Math.max(310, vw - 420));
      const next = Math.min(maxW, Math.max(310, Math.round(startW + delta)));
      if (next === ui.width) return;
      ui.width = next;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; syncEditorViewport(false); });
    });
    const finish = () => {
      if (!dragging) return;
      dragging = false;
      delete studio.dataset.resizing;
      saveEditorPrefs();
      syncEditorViewport(false);
    };
    resizer.addEventListener('pointerup', finish);
    resizer.addEventListener('pointercancel', finish);
  }

  // =========================================================================
  // Localization Engine (live switching across en / ja / ko / zh-Hant / zh-Hans)
  // =========================================================================
  function localizeRoot(container) {
    for (const node of container.querySelectorAll('[data-i18n]')) {
      node.textContent = t(node.dataset.i18n);
    }
    for (const node of container.querySelectorAll('[data-i18n-nav]')) {
      const k = node.dataset.i18nNav;
      node.textContent = navLabel(k);
    }
    for (const node of container.querySelectorAll('[data-nav-tile]')) {
      const k = node.dataset.navTile;
      node.title = k === 'more' ? t('navMoreTip') : navLabel(k);
      const input = node.querySelector('input');
      if (input) input.setAttribute('aria-label', navLabel(k));
    }
    for (const node of container.querySelectorAll('[data-i18n-title]')) {
      node.title = t(node.dataset.i18nTitle);
    }
    for (const node of container.querySelectorAll('[data-i18n-aria]')) {
      node.setAttribute('aria-label', t(node.dataset.i18nAria));
    }
    for (const node of container.querySelectorAll('[data-i18n-placeholder]')) {
      node.placeholder = t(node.dataset.i18nPlaceholder);
    }
  }

  function relocalizeAll() {
    localizeRoot(launcherShadow);
    localizeRoot(shadow);
    rebuildSearchIndex();
    starPrompt?.relocalize?.();
    mediaDownloader?.relocalize?.();
    postScreenshot?.relocalize?.();
    if (typeof syncTimelineLiquidUI === 'function') syncTimelineLiquidUI();
    if (typeof syncSidebarLiquidUI === 'function') syncSidebarLiquidUI();
    if (typeof syncAudioStateUI === 'function') syncAudioStateUI();
    if (ui.open) syncUI();
    if (booted) refresh();
  }

  // =========================================================================
  // Sync UI State <-> Settings + Live Preview Scrubbing + Commit
  // =========================================================================
  const systemReducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  systemReducedTransparency.addEventListener?.('change', () => { refresh(); if (ui.open) syncUI(); });

  const PX_KEYS = ['blur', 'sidebarBlur', 'width', 'navRadius', 'sidebarRadius', 'timelineRadius', 'floatingRadius', 'itemRadius'];

  function status(message, error = false) {
    const node = $('#status');
    node.textContent = message;
    node.style.color = error ? 'var(--danger)' : '';
  }

  function syncUI() {
    const effective = ui.comparing ? { ...settings, enabled: ui.savedEnabled } : settings;
    for (const input of shadow.querySelectorAll('[data-key]')) {
      const key = input.dataset.key;
      const val = effective[key];
      if (input.type === 'checkbox') input.checked = val;
      else if (input.type === 'radio') input.checked = String(val) === input.value;
      else if (input !== shadow.activeElement) input.value = val;
      if (input.type === 'range') {
        input.nextElementSibling.textContent = `${val}${PX_KEYS.includes(key) ? ' px' : '%'}`;
      }
    }
    for (const input of shadow.querySelectorAll('[data-nav]')) {
      input.checked = !effective.navHidden.includes(input.dataset.nav);
    }

    // Sync integrated multi-state combo controls
    const searchMode = effective.hideSearch ? 'hidden' : effective.transparentSearch ? 'transparent' : 'default';
    for (const r of shadow.querySelectorAll('[data-combo="searchBar"]')) r.checked = r.value === searchMode;
    const cursorMode = !effective.magneticCursor ? 'off' : effective.hideNativeCursor ? 'only' : 'glass';
    for (const r of shadow.querySelectorAll('[data-combo="cursorMode"]')) r.checked = r.value === cursorMode;
    const shareMode = !effective.fixupCopy ? 'native' : effective.hideNativeCopyLink ? 'replace' : 'both';
    for (const r of shadow.querySelectorAll('[data-combo="shareCopy"]')) r.checked = r.value === shareMode;

    // Power button & live dot
    $('#power-btn').setAttribute('aria-pressed', String(effective.enabled));
    $('#power-label').textContent = effective.enabled ? t('powerOn') : t('powerOff');
    $('#brand-dot').dataset.off = String(!effective.enabled || ui.comparing);

    // Update live mini-wireframe summary
    wfStage.style.backgroundImage = effective.showBackground && effective.background ? `url(${JSON.stringify(effective.background)})` : 'none';
    wfStage.style.setProperty('--wf-dim', String(effective.showBackground && effective.background ? effective.backgroundDim / 100 : 0));
    $('#wf-tl-meta').textContent = `${effective.width} px`;
    $('#wf-nav-meta').textContent = effective.navLabels === 'hidden' ? t('wfIcons') : effective.navLabels === 'hover' ? t('wfHover') : t('wfExpanded');
    $('#wf-side-meta').textContent = effective.hideSidebar ? t('wfHidden') : t('wfShown');
    $('#wf-sidebar').dataset.hiddenZone = String(effective.hideSidebar);

    for (const b of shadow.querySelectorAll('[data-width-preset]')) {
      b.dataset.active = String(Number(b.dataset.widthPreset) === effective.width);
    }

    renderActionOrderUI(effective.postActionOrder, effective);
    syncFilterUI();
    $('#experimental-empty').hidden = !!$('#experimental-options').children.length;
    $('#star-prompt').checked = !!starPrompt?.visible();
    syncVideoVolume();
    syncDownloadHistoryUI();
    syncConnectionUI();

    if ($('#image-url') !== shadow.activeElement) {
      $('#image-url').value = effective.background.startsWith('https:') ? effective.background : '';
    }
    $('#image-state').textContent = !effective.background
      ? t('imgNone')
      : effective.background.startsWith('data:') ? t('imgLocal') : t('imgUrl');
    $('#image-thumb').style.backgroundImage = effective.background ? `url(${JSON.stringify(effective.background)})` : 'none';
    $('#clear-image').disabled = !effective.background;

    const glass = effective.timelineMode === 'glass' || !!effective.background;
    for (const row of shadow.querySelectorAll('[data-glass]')) row.hidden = !glass;
    $('#liquid-options').hidden = effective.timelineMode !== 'liquid';
    $('#sidebar-liquid-options').hidden = effective.sidebarMode !== 'liquid';
    for (const row of shadow.querySelectorAll('[data-sidebar-glass]')) row.hidden = effective.sidebarMode === 'solid';

    const tlRadiusInput = $('[data-key="timelineRadius"]');
    tlRadiusInput.disabled = !effective.floatingTimeline;
    $('#timeline-radius-row').title = effective.floatingTimeline ? '' : t('timelineRadiusHint');

    syncPendingCSSUI();

    const reduced = systemReducedTransparency.matches;
    const honorReduced = reduced && !effective.ignoreReducedTransparency;
    $('#reduced-transparency-row').hidden = !reduced;
    $('#timeline-reduced-note').hidden = !honorReduced || effective.timelineMode === 'solid' || !effective.background;

    if ($('#download-template-preview')) {
      $('#download-template-preview').textContent = t('tplPreview', { name: downloadFilenamePreview(effective.downloadFilenameTemplate) });
    }
    if (typeof syncTimelineLiquidUI === 'function') syncTimelineLiquidUI();
    if (typeof syncSidebarLiquidUI === 'function') syncSidebarLiquidUI();
    if (searchInput.value.trim()) renderSearch();
  }

  function scheduleLivePreview() {
    if (previewRaf) return;
    previewRaf = requestAnimationFrame(() => {
      previewRaf = 0;
      apply();
      if (booted) refresh();
    });
  }

  function commit(next, retryEffect = '', track = true) {
    if (ui.comparing) {
      const prevCompareEnabled = settings.enabled;
      leaveCompare(true);
      if (track && next.enabled === prevCompareEnabled) {
        next = { ...next, enabled: ui.savedEnabled };
      }
    }
    const clean = normalize(next);
    const baseline = previewBaseline || settings;
    previewBaseline = null;
    scrubKey = '';
    activeScrubInput = null;
    scrubCancelledUntilRelease = false;
    if (lastPresetKeys) {
      for (const k of lastPresetKeys) {
        if (clean[k] !== baseline[k]) { clearPresetUndo(); break; }
      }
    }
    try { GM_setValue(KEY, clean); }
    catch (error) {
      settings = baseline;
      status(t('saveFailed', { msg: error.message || 'Storage quota' }), true);
      apply(); if (booted) refresh(); syncUI();
      return false;
    }
    if (track) markSyncFields(baseline, clean);
    const langChanged = clean.language !== baseline.language;
    const resetLiquid = retryEffect === 'timeline' || clean.liquidTier !== baseline.liquidTier || (clean.timelineMode === 'liquid' && baseline.timelineMode !== 'liquid');
    const resetSidebar = retryEffect === 'sidebar' || clean.sidebarTier !== baseline.sidebarTier || (clean.sidebarMode === 'liquid' && baseline.sidebarMode !== 'liquid');
    settings = clean;
    storageError = '';
    if (resetLiquid) liquid?.resetPerformance();
    if (resetSidebar) {
      for (const effect of sidebarLiquids) effect.controller.resetPerformance();
      for (const record of interfaceGlass.values()) record.controller.resetPerformance();
    }
    apply();
    refresh();
    updateVideoAudio();
    if (langChanged) relocalizeAll();
    else syncUI();
    if (track) syncController?.changed();
    status(t('savedMsg'));
    return true;
  }

  function cancelActiveScrub() {
    if (!previewBaseline) return false;
    const key = scrubKey;
    const input = activeScrubInput;
    settings = previewBaseline;
    previewBaseline = null;
    cancelledScrubKey = key;
    scrubKey = '';
    scrubCancelledUntilRelease = true;
    if (input && key) {
      input.value = String(settings[key]);
      if (input.nextElementSibling) {
        input.nextElementSibling.textContent = `${settings[key]}${PX_KEYS.includes(key) ? ' px' : '%'}`;
      }
    }
    const release = () => {
      scrubCancelledUntilRelease = false;
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
    };
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    apply();
    if (booted) refresh();
    syncUI();
    return true;
  }

  function closeSettings() {
    if (!ui.open) return;
    if (ui.picking) setPicking(false);
    if (ui.comparing) setCompareOriginal(false);
    cancelActiveScrub();
    clearPresetUndo();
    // Restore committed customCSS if user closed while typing without blur (Claude Opus L4).
    const cssInput = $('[data-key="customCSS"]');
    if (cssInput && cssInput.value !== settings.customCSS) {
      cssInput.value = settings.customCSS;
      customStyle.textContent = settings.enabled ? settings.customCSS : '';
    }
    $('#sync-key').value = '';
    $('#sync-password').value = '';
    syncConnectionUI();
    ui.open = false;
    ui.collapsed = false;
    syncEditorViewport(true);
  }

  function openSettings() {
    if (!host.isConnected && document.body) document.body.append(host);
    if (ui.open && ui.collapsed) { setCollapsed(false); syncUI(); return; }
    ui.open = true;
    ui.collapsed = false;
    syncUI();
    syncEditorViewport(true);
    status(storageError || t('readyMsg'), !!storageError);
    $('#studio-title').focus({ preventScroll: true });
  }

  function toggleSettings() {
    if (ui.open && !ui.collapsed) closeSettings();
    else openSettings();
  }

  launcherBtn.addEventListener('click', toggleSettings);
  $('#close').addEventListener('click', closeSettings);
  $('#expand-close').addEventListener('click', closeSettings);
  expandPill.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); closeSettings(); } });
  editorForm.addEventListener('submit', ev => ev.preventDefault());

  studio.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      if (cancelActiveScrub()) return;
      if (ui.picking) { setPicking(false); return; }
      if (ui.searchOpen) { toggleSearch(false); return; }
      closeSettings();
      return;
    }
    if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const active = shadow.activeElement;
      const isText = active && (
        active.tagName === 'TEXTAREA' ||
        (active.tagName === 'INPUT' && /^(text|search|url|password|email|tel|number)$/i.test(active.type))
      );
      if (!isText) {
        ev.preventDefault();
        toggleSearch(true);
      }
    }
  });

  shadow.addEventListener('pointerdown', ev => {
    if (ev.target?.type === 'range' && ev.target.dataset?.key) {
      cancelledScrubKey = '';
      scrubCancelledUntilRelease = false;
    }
  });
  shadow.addEventListener('keydown', ev => {
    if (ev.target?.type === 'range' && ev.target.dataset?.key && ev.key !== 'Escape') {
      cancelledScrubKey = '';
      scrubCancelledUntilRelease = false;
    }
  });

  // Real-time scrubbing for sliders & live customCSS typing
  shadow.addEventListener('input', ev => {
    const target = ev.target;
    if (target.type === 'range' && target.dataset.key) {
      const key = target.dataset.key;
      if (scrubCancelledUntilRelease && cancelledScrubKey === key) {
        target.value = String(settings[key]);
        target.nextElementSibling.textContent = `${settings[key]}${PX_KEYS.includes(key) ? ' px' : '%'}`;
        return;
      }
      const val = Number(target.value);
      target.nextElementSibling.textContent = `${val}${PX_KEYS.includes(key) ? ' px' : '%'}`;
      if (ev.isTrusted && Number.isFinite(val)) {
        if (ui.comparing) setCompareOriginal(false);
        if (!previewBaseline) previewBaseline = { ...settings };
        scrubKey = key;
        activeScrubInput = target;
        cancelledScrubKey = '';
        settings = { ...settings, [key]: val };
        if (key === 'width') $('#wf-tl-meta').textContent = `${val} px`;
        scheduleLivePreview();
      }
      return;
    }
    if (target.type === 'range') {
      target.nextElementSibling.textContent = `${Number(target.value)}%`;
      return;
    }
    if (target.dataset?.key === 'customCSS' && ev.isTrusted) {
      customStyle.textContent = settings.enabled ? target.value : '';
    }
  });

  // Commit user edits (direct keys, nav matrix, and integrated combo controls)
  shadow.addEventListener('change', ev => {
    if (!ev.isTrusted) return;
    const input = ev.target;
    if (input.id === 'star-prompt') {
      starPrompt?.setVisible(input.checked);
      status(t('savedMsg'));
      return;
    }
    if (input.dataset.combo) {
      const combo = input.dataset.combo, v = input.value;
      if (combo === 'searchBar') {
        commit({ ...settings, hideSearch: v === 'hidden', transparentSearch: v === 'transparent' });
      } else if (combo === 'cursorMode') {
        commit({ ...settings, magneticCursor: v !== 'off', hideNativeCursor: v === 'only' });
      } else if (combo === 'shareCopy') {
        commit({ ...settings, fixupCopy: v !== 'native', hideNativeCopyLink: v === 'replace' });
      }
      return;
    }
    if (input.dataset.key) {
      const key = input.dataset.key;
      if (input.type === 'range' && cancelledScrubKey === key) {
        cancelledScrubKey = '';
        scrubCancelledUntilRelease = false;
        activeScrubInput = null;
        input.value = String(settings[key]);
        syncUI();
        return;
      }
      scrubKey = '';
      activeScrubInput = null;
      const val = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
      const extra = key === 'liquidTier' ? { liquidLite: val === 'lite' }
        : key === 'sidebarTier' ? { sidebarLite: val === 'lite' } : {};
      commit({ ...settings, [key]: val, ...extra });
      return;
    }
    if (input.dataset.nav) {
      commit({
        ...settings,
        navHidden: [...shadow.querySelectorAll('[data-nav]:not(:checked)')].map(node => node.dataset.nav),
      });
    }
  });

  window.addEventListener('resize', () => {
    if (ui.open) syncEditorViewport(false);
  });

  // Initial localization pass on load
  localizeRoot(launcherShadow);
  localizeRoot(shadow);
  rebuildSearchIndex();
  function syncVideoVolume(force=false){
    const input=$('#video-volume'),percent=Math.cbrt(videoVolume??document.querySelector('video')?.volume??1)*100;
    if(force||input!==shadow.activeElement)input.value=percent;
    input.disabled=!settings.enabled||!settings.rememberVideoVolume;
    input.nextElementSibling.textContent=`${Number(percent.toFixed(1))}%`;
  }
  // X sets each player to its own stored volume (on load, and again when you unmute). The remembered volume wins,
  // but if X keeps rewriting one video several times a second the script stops for a moment instead of fighting it.
  const VOLUME_GESTURE_MS=1500,volumeGuards=new WeakMap();
  function restoreVideoVolume(video){
    if(!settings.enabled||!settings.rememberVideoVolume||videoVolume===null)return;
    if(Math.abs(video.volume-videoVolume)<0.001||Date.now()-volumeGesture<VOLUME_GESTURE_MS)return;
    const now=Date.now();let guard=volumeGuards.get(video);
    if(!guard||now-guard.at>1000){guard={at:now,count:0};volumeGuards.set(video,guard);}
    if(++guard.count>4)return;
    videoWrites.set(video,videoVolume);video.volume=videoVolume;
  }
  function saveVideoVolume(value,track=true){
    if(value!==null&&!validVolume(value))return false;
    try { GM_setValue(AUDIO_KEY,value); }
    catch(error){status(`影片音量儲存失敗：${error.message||'請檢查 Tampermonkey storage。'}`,true);syncVideoVolume(true);return false;}
    if(track)markSyncFields({videoVolume},{videoVolume:value});
    videoVolume=value;if(track)syncController?.changed();
    for(const video of document.querySelectorAll('video'))restoreVideoVolume(video);
    syncVideoVolume();return true;
  }
  function scanVideos(scope=document){
    const videos=scope.querySelectorAll('video');
    for(const video of videos){
      mark(video.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"]')||video.parentElement,'video-frame');
      audioBalance?.attach(video);
      if(knownVideos.has(video))continue;
      knownVideos.add(video);restoreVideoVolume(video);
      for(const name of ['loadedmetadata','play'])video.addEventListener(name,()=>restoreVideoVolume(video));
      video.addEventListener('volumechange',()=>{
        if(!settings.enabled||!settings.rememberVideoVolume)return;
        const written=videoWrites.get(video);
        if(written!==undefined&&Math.abs(written-video.volume)<0.001){videoWrites.delete(video);return;}
        // Muting and unmuting keep the level; only the level itself is remembered.
        if(videoVolume!==null&&Math.abs(video.volume-videoVolume)<0.001)return;
        // Only a change made on a volume control counts as the user's choice. Clicks elsewhere on the player
        // (unmute, play) let X apply its own stored level, which is put back to the remembered one.
        if(Date.now()-volumeGesture<VOLUME_GESTURE_MS){if(!saveVideoVolume(video.volume))restoreVideoVolume(video);}
        else restoreVideoVolume(video);
      });
    }
    if(videos.length||scope===document)audioBalance?.update();
  }
  function updateVideoAudio(){
    for(const video of document.querySelectorAll('video'))restoreVideoVolume(video);
    audioBalance?.update();
  }
  // X can render its volume slider in a deep tree or a separate popup outside the player.
  let draggingVolume=false,volumeGesture=0;
  function isVolumeControl(element){
    if(!element.matches('[role="slider"],input[type="range"],[data-testid*="volume" i]'))return false;
    // A slider inside a player counts even when X leaves it unlabelled. The other one there is the seek bar,
    // and treating that as a volume gesture only lets X's own writes through while it is dragged.
    if(element.closest('[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]'))return true;
    const labelled=(element.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
    return /volume|音量|ボリューム|볼륨/i.test([element.getAttribute('aria-label'),element.title,element.id,element.getAttribute('data-testid'),labelled].join(' '));
  }
  for(const name of ['pointerdown','keydown','wheel'])document.addEventListener(name,event=>{
    if(!event.isTrusted)return;
    if(name!=='wheel'&&document.querySelector('video'))audioBalance?.resume();
    const path=event.composedPath().filter(element=>element instanceof Element);
    if(path.includes(host)||path.includes(launcherHost))return;
    if(name==='pointerdown')draggingVolume=false;
    if(path.some(isVolumeControl)){volumeGesture=Date.now();if(name==='pointerdown')draggingVolume=true;}
  },{capture:true,passive:true});
  document.addEventListener('pointermove',event=>{if(event.isTrusted&&event.buttons&&draggingVolume)volumeGesture=Date.now();},{capture:true,passive:true});
  for(const name of ['pointerup','pointercancel'])document.addEventListener(name,event=>{
    if(event.isTrusted&&draggingVolume){volumeGesture=Date.now();draggingVolume=false;}
  },{capture:true,passive:true});
  $('#video-volume').addEventListener('input',event=>{
    if(saveVideoVolume((Number(event.target.value)/100)**3))status('影片音量已儲存至 Tampermonkey');
  });
  let imageRequest = 0;
  async function setImage(value) {
    const request = ++imageRequest;
    const valid = imageValue(value.trim());
    if (value && !valid) { status(t('imgInvalidUrl'),true); return; }
    if (!valid) { commit({...settings,background:''}); return; }
    status(t('imgLoading'));
    try {
      await new Promise((resolve,reject) => {
        const image = new Image();
        image.referrerPolicy='no-referrer';
        const timeout=setTimeout(()=>{image.src='';reject(new Error(t('imgTimeout')));},15000);
        image.onload=()=>{clearTimeout(timeout);resolve();};
        image.onerror=()=>{clearTimeout(timeout);reject(new Error(t('imgLoadFail')));};
        image.src=valid;
      });
      if(request===imageRequest) commit({...settings,background:valid,showBackground:true});
    } catch(error) { if(request===imageRequest) status(error.message,true); }
  }
  $('#apply-url').addEventListener('click',()=>setImage($('#image-url').value));
  $('#image-url').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();setImage(event.target.value);}});
  $('#pick-image').addEventListener('click',()=>$('#image-file').click());
  $('#clear-image').addEventListener('click',()=>{imageRequest++;commit({...settings,background:''});});
  $('#image-file').addEventListener('change',async event=>{
    const file=event.target.files[0]; event.target.value=''; if(!file)return;
    if(!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)||file.size>MAX_IMAGE){status(t('dropBadImg'),true);return;}
    try { const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error(t('dropReadErr')));reader.readAsDataURL(file);});await setImage(data); }
    catch(error){status(error.message,true);}
  });
  $('#history-more').addEventListener('click',()=>{historyLimit+=50;syncDownloadHistoryUI();});
  $('#export').addEventListener('click',()=>{
    const saved=typeof persistedSettings==='function'?persistedSettings():settings;
    const blob=new Blob([JSON.stringify({format:'x-minimal',version:1,settings:saved,videoVolume,downloadHistory},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='x-minimal-settings.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(t('imgExported'));
  });
  $('#import').addEventListener('click',()=>$('#import-file').click());
  $('#import-file').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    try {
      if(file.size>MAX_BACKUP)throw new Error('設定檔過大，請使用 X 極簡匯出的 JSON。');
      const data=JSON.parse(await file.text());
      if(data.format!=='x-minimal'||data.version!==1||!data.settings||typeof data.settings!=='object'||Array.isArray(data.settings))throw new Error('設定檔格式錯誤，請使用 X 極簡匯出的 JSON。');
      if(data.settings.background&&!imageValue(data.settings.background))throw new Error('設定檔的背景圖片格式無效。');
      if(data.videoVolume!==undefined&&data.videoVolume!==null&&!validVolume(data.videoVolume))throw new Error('設定檔的影片音量無效。');
      const history=data.downloadHistory===undefined?null:normalizeDownloadHistory(data.downloadHistory,true);
      const incoming=normalize(data.settings),warnings=[];
      if(incoming.customCSS.trim()&&incoming.customCSS!==settings.customCSS)warnings.push(`包含 ${incoming.customCSS.length} 字元的自訂 CSS。自訂 CSS 會直接套用到 X 頁面，可以改變按鈕和文字，也可能把頁面內容送到外部網站。`);
      if(incoming.background.startsWith('https:')&&incoming.background!==settings.background)warnings.push(`背景圖片來自 ${new URL(incoming.background).host}，該網站會看到你的 IP 位址與瀏覽時間。`);
      if(syncConfig.auto)warnings.push('已開啟自動同步，匯入的設定也會套用到其他裝置。');
      if(warnings.length&&!confirm(`匯入這份設定前請確認：\n\n${warnings.map(text=>`• ${text}`).join('\n')}\n\n只匯入你信任的檔案。要繼續嗎？`)){status('已取消匯入。');return;}
      imageRequest++;if(typeof leaveCompare==='function')leaveCompare(true);if(commit(data.settings)){if(data.videoVolume!==undefined)saveVideoVolume(data.videoVolume);if(history)saveDownloadHistory(restoredDownloadHistory(history));}
    }catch(error){status(`匯入失敗：${error.message}`,true);}
  });
  $('#reset').addEventListener('click',()=>{if(confirm(`將所有 X 極簡設定恢復預設，並移除已儲存的背景圖片與影片音量？${syncConfig.auto?'\n\n已開啟自動同步，其他裝置也會一併恢復預設。':''}\n\n下載紀錄與同步連線不受影響。`)){imageRequest++;if(typeof leaveCompare==='function')leaveCompare(true);if(commit(DEFAULTS))saveVideoVolume(null);}});

  function apply() {
    const wasFloatingRail=root.dataset.xmEnabled==='true'&&root.getAttribute('data-xm-floating-sidebars')==='true';
    const nextFloatingRail=settings.enabled&&settings.floatingSidebars;
    if(wasFloatingRail&&!nextFloatingRail&&typeof snapNavInstant==='function')snapNavInstant(true);
    compileKeywords(settings.mutedKeywords);
    root.dataset.xmEnabled=String(settings.enabled);
    root.dataset.xmHome=String(location.pathname==='/home'||location.pathname==='/');
    for(const [key,value] of Object.entries(settings)) if(typeof value==='boolean') root.setAttribute(`data-xm-${key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}`,String(value));
    root.dataset.xmLabels=settings.navLabels;
    launcherHost.dataset.labels=settings.enabled?settings.navLabels:'always';
    root.dataset.xmMode=settings.timelineMode;
    root.dataset.xmSidebarMode=settings.sidebarMode;
    root.dataset.xmPostTime=settings.postTimeMode;
    root.dataset.xmImage=String(!!shownBackground());
    root.style.setProperty('--xm-width',`${settings.width}px`);
    root.style.setProperty('--xm-opacity',settings.opacity/100);
    root.style.setProperty('--xm-blur',`${settings.blur}px`);
    root.style.setProperty('--xm-sidebar-blur',`${settings.sidebarBlur}px`);
    root.style.setProperty('--xm-sidebar-opacity',settings.sidebarOpacity/100);
    for(const key of ['navRadius','sidebarRadius','timelineRadius','floatingRadius','itemRadius'])root.style.setProperty(`--xm-${key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}`,`${settings[key]}px`);
    if(Array.isArray(settings.postActionOrder))settings.postActionOrder.forEach((kind,idx)=>root.style.setProperty(`--xm-act-${kind}`,String(idx)));
    const hiddenActs=new Set(Array.isArray(settings.postActionHidden)?settings.postActionHidden:[]);
    for(const kind of (typeof DEFAULTS!=='undefined'?DEFAULTS.postActionOrder:['reply','repost','like','views','bookmark','share','grok','screenshot','download']))root.toggleAttribute?.(`data-xm-hide-act-${kind}`,hiddenActs.has(kind));
    wallpaper.style.backgroundImage=shownBackground()?`url(${JSON.stringify(shownBackground())})`:'none';
    wallpaper.style.filter=`brightness(${1-settings.backgroundDim/100})`;
    wallpaper.style.backgroundSize=settings.backgroundFit==='repeat'?'auto':settings.backgroundFit;
    wallpaper.style.backgroundRepeat=settings.backgroundFit==='repeat'?'repeat':'no-repeat';
    wallpaper.style.backgroundPosition=settings.backgroundPosition;
    if(navImageSource!==shownBackground()){
      navImageSource=shownBackground();navImage=null;wallpaperImage=null;
      if(navImageSource){
        const source=navImageSource,image=new Image();wallpaperImage=image;
        if(source.startsWith('https:'))image.crossOrigin='anonymous';
        image.referrerPolicy='no-referrer';
        image.onload=()=>{if(source===navImageSource){navImage=image;schedule();}};
        image.onerror=()=>{if(source===navImageSource)schedule();};
        image.src=source;
      }
    }
    const liveCSS=typeof shadow!=='undefined'&&shadow?.activeElement?.dataset?.key==='customCSS'?shadow.activeElement.value:settings.customCSS;
    customStyle.textContent=settings.enabled?liveCSS:'';
    if(typeof updatePreStyle==='function')updatePreStyle();
  }

  const ENABLED='html[data-xm-enabled="true"]';
  const NATIVE_FIT='html[data-xm-enabled="false"][data-xm-editor-open="true"][data-xm-native-fit="true"]';
  // The system asks for less transparency; the user can still keep the glass they picked (ignoreReducedTransparency).
  // The floating rails: the glass cards around the side navigation and the right column, and the navigation's own sizing.
  const RAIL=`${ENABLED}[data-xm-floating-sidebars="true"]`;
  const EXPANDING_NAV=`${RAIL}[data-xm-nav-compact="true"][data-xm-nav-align-left="false"]`;
  const REDUCED=`${ENABLED}:not([data-xm-ignore-reduced-transparency="true"])`;
  // Direct X-markup selectors live in a removable pre-paint stylesheet so Blink drops their :has() invalidation once JS marks data-xm-*.
  const prePrimary=(extra='')=>`${ENABLED}[data-xm-image="true"][data-xm-home="true"]${extra} :is([data-testid="primaryColumn"],main)`;
  const PRE_COMPOSER=`${ENABLED}[data-xm-image="true"][data-xm-home="true"]`;
  const HOME_COMPOSER_PRE='[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]),[data-testid="primaryColumn"] > div[aria-label] > div:has(> div:empty + div > div[dir]):has(button[disabled][tabindex="-1"]):not(:has(article,[role="dialog"],[role="tablist"],[data-testid="cellInnerDiv"]))';
  const HOME_COMPOSER_NEW_PRE='main :is(.bg-primary,[class~="bg-primary/80"]):has(:is([data-testid="tweetTextarea_0"],textarea[aria-multiline="true"]))';
  const COMPOSER_TOOLBAR_PRE='[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>[data-testid="toolBar"]),[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>div>[data-testid="toolBar"]),[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>div>div>[data-testid="toolBar"])';
  const PRE_STYLE_BASE=`
    ${ENABLED}[data-xm-home="true"] :is([data-testid="primaryColumn"],main){max-width:var(--xm-width)!important;--x-timeline-max-width:var(--xm-width)}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-sidebar="true"] :is([data-testid="sidebarColumn"],main + aside){display:none!important}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-sidebar="true"] :has(> main + aside){grid-template-columns:minmax(0,1fr)!important}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-top-tabs="true"] :is([data-testid="primaryColumn"],main) [role="tablist"]{display:none!important}
    ${prePrimary()}{background-color:rgb(var(--xm-rgb))!important}
    ${prePrimary(':is([data-xm-mode="glass"],[data-xm-mode="liquid"])')}{background-color:rgb(var(--xm-rgb) / var(--xm-opacity))!important;backdrop-filter:blur(var(--xm-blur));-webkit-backdrop-filter:blur(var(--xm-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"][data-xm-home="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is([data-testid="primaryColumn"],main){background-color:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${prePrimary(':is([data-xm-mode="glass"],[data-xm-mode="liquid"])')}{background-color:rgb(var(--xm-rgb))!important}}
    ${prePrimary('[data-xm-mode="liquid"]:is([data-xm-liquid="webgl"],[data-xm-liquid="blur"],[data-xm-liquid="solid"])')}{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${PRE_COMPOSER}:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is(${HOME_COMPOSER_PRE},${HOME_COMPOSER_NEW_PRE},${COMPOSER_TOOLBAR_PRE}){background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED} [data-testid="primaryColumn"] div:has(>[data-testid="inlinePrompt"]){background-color:transparent!important}
  `;
  let lastPreNavKey='';
  function updatePreStyle(){
    const navKey=(settings.navHidden||[]).join(',');
    if(preStyle.textContent&&navKey===lastPreNavKey)return;
    lastPreNavKey=navKey;
    const parts=[];
    if(typeof NAV!=='undefined'&&Array.isArray(settings.navHidden))for(const [key,,paths] of NAV){
      if(!settings.navHidden.includes(key)||!paths.length)continue;
      for(const path of paths)parts.push(`a[href="${path}"]`,`a[href^="${path}/"]`);
    }
    preStyle.textContent=PRE_STYLE_BASE+(parts.length?`\n    ${ENABLED} nav :is(${parts.join(',')}){display:none!important}\n`:'');
  }
  updatePreStyle();
  const splitSelectors=selector=>{
    const out=[];let depth=0,quote='',start=0;
    for(let i=0;i<selector.length;i++){
      const ch=selector[i];
      if(quote){if(ch===quote&&selector[i-1]!=='\\')quote='';continue;}
      if(ch==='"'||ch==="'"){quote=ch;continue;}
      if(ch==='('||ch==='[')depth++;
      else if(ch===')'||ch===']')depth=Math.max(0,depth-1);
      else if(ch===','&&depth===0){out.push(selector.slice(start,i).trim());start=i+1;}
    }
    out.push(selector.slice(start).trim());
    return out.filter(Boolean);
  };
  const rules=(key,selector,body='display:none!important')=>`${splitSelectors(selector).map(part=>`${ENABLED}[data-xm-${key}="true"] ${part}`).join(',')}{${body}}`;
  style.textContent=`
    :root{--lg-cursor-z:2147483100}
    .lg-cursor{contain:layout style!important}
    .lg-cursor[data-xm-nav-anim="true"]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    [data-xm-menu-launcher]{cursor:pointer}[data-xm-menu-launcher]:is(:hover,:focus-visible,[data-highlighted]){background-color:color-mix(in srgb,currentColor 10%,transparent)}[data-xm-menu-launcher]:focus-visible{outline:2px solid #1d9bf0;outline-offset:-2px}
    .xm-media-download{position:relative;display:inline-flex;align-items:center;justify-content:center;align-self:center;flex:none;min-width:36px;height:36px;padding:0;margin:0!important;border:0;border-radius:999px;background:transparent;font:inherit;cursor:pointer;vertical-align:middle}
    ${ENABLED} [data-xm-spread-actions]{justify-content:space-between!important;align-items:center!important;gap:0!important}
    ${ENABLED} [data-xm-spread-actions] > *,${ENABLED} [data-xm-spread-actions] > [data-xm-actions-tail] > *{flex:0 0 auto!important;margin-inline:0!important;align-self:center!important}
    ${ENABLED} [data-xm-spread-actions] > [data-xm-actions-tail]{display:contents!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="reply"]{order:var(--xm-act-reply,0)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="repost"]{order:var(--xm-act-repost,1)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="like"]{order:var(--xm-act-like,2)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="views"]{order:var(--xm-act-views,3)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="bookmark"]{order:var(--xm-act-bookmark,4)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="share"]{order:var(--xm-act-share,5)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="grok"]{order:var(--xm-act-grok,6)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="screenshot"]{order:var(--xm-act-screenshot,7)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="download"]{order:var(--xm-act-download,8)!important}
    ${ENABLED} [data-xm-spread-actions] > :not([data-xm-actions-tail],[data-xm-action-kind]),${ENABLED} [data-xm-spread-actions] > [data-xm-actions-tail] > :not([data-xm-action-kind]){order:99!important}
    ${['reply','repost','like','views','bookmark','share','grok','screenshot','download'].map(kind=>`${ENABLED}[data-xm-hide-act-${kind}] [data-xm-spread-actions] [data-xm-action-kind="${kind}"]{display:none!important}`).join('\n    ')}
    ${ENABLED}[data-xm-hide-act-grok] :is([data-xm-grok-action],article :is(button,[role="button"]):is([data-testid="GrokButton"],[data-testid="grokButton"],[data-engagement-action*="grok" i],[aria-label="Explain this post"],[aria-label="解釋這則貼文"],[aria-label="解释这条帖子"],[aria-label="このポストを説明"],[aria-label="이 게시물 설명"],:has([data-icon*="grok" i],use[href*="grok" i],path[d^="M12.745 20.54"]))){display:none!important}
    .xm-media-download:not([data-xm-native-action]){color:var(--xm-action-muted,var(--xm-reading-muted,var(--xm-muted,#536471)))}.xm-media-download:not([data-xm-native-action],[data-xm-download-empty]):hover{background:rgb(29 155 240 / .1);color:#1d9bf0}.xm-media-download:not([data-xm-native-action]):focus-visible{outline:2px solid currentColor;outline-offset:2px}.xm-media-download:disabled:not([data-xm-download-empty]){cursor:progress;opacity:.65}.xm-media-download[data-xm-download-empty]{opacity:.35;cursor:default}.xm-media-download[data-xm-download-empty] .x-engagement-pill::before{display:none!important}.xm-media-download svg{width:18.75px;height:18.75px;flex:none}.xm-media-result{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    .xm-media-download[aria-busy] .xm-media-result,.xm-media-download[data-xm-download-error] .xm-media-result,.xm-media-download[data-xm-download-partial] .xm-media-result{width:auto;height:15px;min-width:15px;clip-path:none;overflow:visible;top:0;right:-4px;padding:0 4px;border-radius:999px;background:#1d9bf0;color:#fff;font:600 10px/15px system-ui,sans-serif;text-align:center;pointer-events:none;font-variant-numeric:tabular-nums}
    .xm-media-download[data-xm-download-error]{color:#f4212e!important}.xm-media-download[data-xm-download-error] .xm-media-result{background:#f4212e}
    .xm-media-download[data-xm-downloaded]:not([data-xm-native-action]){color:#00ba7c}
    .xm-quality-menu{display:flex;flex-direction:column;gap:2px;min-width:140px;padding:6px;border-radius:12px;background:rgb(var(--xm-rgb));border:1px solid var(--xm-line);box-shadow:0 8px 24px rgb(0 0 0 / .18)}
    .xm-quality-menu button{padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--xm-text);font:600 13px/16px system-ui,sans-serif;text-align:left;cursor:pointer}
    .xm-shot-menu{min-width:200px}.xm-shot-menu label{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;color:var(--xm-text);font:13px/16px system-ui,sans-serif;cursor:pointer}.xm-shot-menu label:hover{background:var(--xm-hover)}.xm-shot-menu label:has(input:disabled){opacity:.5;cursor:default}.xm-shot-menu input{margin:0;accent-color:#1d9bf0}
    .xm-shot-menu .xm-shot-actions{display:flex;gap:6px;margin-top:4px;padding-top:6px;border-top:1px solid var(--xm-line)}.xm-shot-menu .xm-shot-actions button{flex:1;text-align:center}.xm-shot-menu .xm-shot-actions button[data-action="copy"]{background:#1d9bf0;color:#fff}
    .xm-quality-menu button:hover,.xm-quality-menu button:focus-visible{background:var(--xm-hover);outline:none}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid]{position:relative;padding-bottom:0!important;height:auto!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :has(:is([data-testid="ScrollSnap-List"],[role="slider"])){position:relative!important;inset:auto!important;width:100%!important;height:auto!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-prevButtonWrapper"],[data-testid="ScrollSnap-nextButtonWrapper"]){display:none!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"]){display:grid!important;gap:2px!important;overflow:hidden!important;transform:none!important;width:100%!important;height:auto!important;max-height:none!important;margin:0!important;padding:0!important;aspect-ratio:16/9;border-radius:16px}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>*{position:relative!important;width:auto!important;min-width:0!important;min-height:0!important;height:100%!important;inset:auto!important;margin:0!important;padding:0!important;transform:none!important;opacity:1!important;overflow:hidden}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>* *:has(img){width:100%!important;height:100%!important;max-width:none!important;margin:0!important;border-radius:0!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>* [style*="padding-bottom"]{padding-bottom:0!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="2"] :is([data-testid="ScrollSnap-List"],[role="slider"]){grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr)}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="3"] :is([data-testid="ScrollSnap-List"],[role="slider"]){grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="3"] :is([data-testid="ScrollSnap-List"],[role="slider"])>:first-child{grid-row:span 2}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="4"] :is([data-testid="ScrollSnap-List"],[role="slider"]){grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>:nth-child(n+5){display:none!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] img{width:100%!important;height:100%!important;object-fit:cover!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] [data-xm-grid-more]{position:absolute;right:8px;bottom:8px;z-index:2;padding:2px 8px;border-radius:999px;background:rgb(15 20 25 / .72);color:#fff;font:700 13px/18px system-ui,sans-serif;pointer-events:none}
    #xm-wallpaper{display:none;position:fixed;inset:0;z-index:-2;pointer-events:none;contain:strict;will-change:transform}
    html[data-xm-editor-open="true"] body{box-sizing:border-box!important;padding-left:var(--xm-editor-left,0px)!important;padding-right:var(--xm-editor-right,0px)!important}
    html[data-xm-editor-animate="true"] body{transition:padding-left 240ms cubic-bezier(.22,1,.36,1),padding-right 240ms cubic-bezier(.22,1,.36,1)}
    html[data-xm-editor-animate="true"][data-xm-floating-search="true"] [data-xm-sidebar]{transition:right 240ms cubic-bezier(.22,1,.36,1),width 240ms cubic-bezier(.22,1,.36,1)!important}
    @media(prefers-reduced-motion:reduce){html[data-xm-editor-animate="true"] body,html[data-xm-editor-animate="true"][data-xm-floating-search="true"] [data-xm-sidebar]{transition:none!important}}
    html[data-xm-editor-open="true"] #xm-wallpaper{left:var(--xm-editor-left,0px)!important;right:var(--xm-editor-right,0px)!important}
    /* When the docked editor narrows a disabled/compared native X preview below its desktop breakpoint, keep native columns inside the remaining width. */
    ${NATIVE_FIT} [data-xm-old-header]{flex:0 0 auto!important;min-width:0!important}
    ${NATIVE_FIT} [data-xm-old-header]>div,${NATIVE_FIT} [data-xm-old-header] [data-xm-nav-rail]{margin-inline:0!important}
    ${NATIVE_FIT} [data-xm-layout="old-main"]{flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:100%!important;align-items:stretch!important}
    ${NATIVE_FIT} [data-xm-layout="old-main"] [data-xm-path]{width:100%!important;min-width:0!important;max-width:100%!important}
    ${NATIVE_FIT} [data-xm-old-columns]{column-gap:20px!important;justify-content:flex-start!important}
    ${NATIVE_FIT} [data-xm-old-columns]>[data-xm-primary]{flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:600px!important}
    ${NATIVE_FIT} [data-xm-old-columns]>[data-xm-sidebar]{flex:0 0 var(--xm-native-preview-side,350px)!important;width:var(--xm-native-preview-side,350px)!important;min-width:0!important;max-width:var(--xm-native-preview-side,350px)!important;margin-inline:0!important}
    ${NATIVE_FIT} [data-xm-old-columns] :is([data-xm-sidebar-surface],[data-xm-search-host],[data-xm-search]){min-width:0!important;max-width:var(--xm-native-preview-side,350px)!important;box-sizing:border-box!important}
    ${NATIVE_FIT} [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr) clamp(288px,calc(100% - 600px),380px)!important}
    ${NATIVE_FIT} [data-xm-layout="new-grid"]>[data-xm-primary]{max-width:100%!important;min-width:0!important}
    ${NATIVE_FIT} [data-xm-layout="new-grid"]>[data-xm-sidebar]{min-width:0!important}
    ${ENABLED}[data-xm-image="true"] body{isolation:isolate;background:transparent!important}
    ${ENABLED}[data-xm-image="true"] #xm-wallpaper{display:block}
    ${ENABLED}[data-xm-image="true"] [data-xm-path]{background-color:transparent!important}
    ${ENABLED} [data-xm-primary]{width:100%!important;min-width:0!important;max-width:var(--xm-width)!important}
    ${ENABLED} [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr) 380px!important}
    ${ENABLED} [data-xm-layout="new-grid"] > [data-xm-primary]{--x-timeline-max-width:var(--xm-width)}
    ${ENABLED} [class~="group/app-frame"]:has(> [data-xm-shell] > [data-xm-layout="new-grid"]){max-width:none!important}
    @media(min-width:700px){${ENABLED} [data-xm-shell]{grid-template-columns:auto minmax(0,calc(var(--xm-width) + var(--xm-grid-side,380px)))!important;justify-content:center!important}}
    ${ENABLED}[data-xm-hide-sidebar="true"] [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr)!important}
    ${ENABLED}[data-xm-hide-sidebar="true"] [data-xm-shell]{--xm-grid-side:0px}
    ${ENABLED}[data-xm-hide-sidebar="true"]:not([data-xm-center-timeline="true"]) [data-xm-layout="old-main"]{flex:1 1 var(--xm-width)!important;max-width:none!important}
    ${ENABLED}[data-xm-hide-sidebar="true"]:not([data-xm-center-timeline="true"]) [data-xm-layout="old-main"] [data-xm-path]{width:var(--xm-width)!important;min-width:0!important;max-width:100%!important}
    ${ENABLED}[data-xm-hide-sidebar="false"] [data-xm-layout="old-main"]{max-width:calc(var(--xm-width) + 400px)!important}
    /* Balance outside the rails so fixed panels and their account switchers follow the nav track. */
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-shell],[data-xm-old-shell]){box-sizing:border-box!important;width:100%!important;max-width:var(--xm-center-max)!important;margin-inline:auto!important;padding-inline:var(--xm-center-pad-start) var(--xm-center-pad-end)!important;column-gap:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-old-header]>:has([data-xm-nav]),[data-xm-shell]>[data-app-frame-nav],[data-xm-nav-rail]:not([data-xm-shell],[data-xm-old-shell])){margin-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-shell],[data-xm-old-shell]) [data-xm-nav-panel]{inset-inline:auto!important}
    ${RAIL}[data-xm-center-timeline="true"] :is([data-xm-old-header],[data-xm-nav-rail]:not([data-xm-shell]),[data-app-frame-nav]):has([data-xm-nav-panel]){box-sizing:border-box!important;width:var(--xm-nav-width)!important;padding-inline:0!important}
    @media(min-width:700px){
      ${ENABLED}[data-xm-center-timeline="true"] [data-xm-shell]{grid-template-columns:var(--xm-nav-track,auto) minmax(0,1fr)!important}
      ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="new-grid"]{grid-column:2!important}
    }
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-layout="new-grid"],[data-xm-layout="old-main"]){box-sizing:border-box!important;padding-inline:0!important;column-gap:0!important}
    ${ENABLED}:where([data-xm-center-timeline="true"]) [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr) var(--xm-side-width)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-header]{flex:0 0 var(--xm-nav-track,auto)!important;min-width:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="old-main"]{flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:none!important;align-items:stretch!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="old-main"] [data-xm-path]:not([data-xm-old-columns]){box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:none!important}
    ${ENABLED} [data-xm-column-wrap]{width:100%!important;max-width:var(--xm-width)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]{display:flex!important;width:100%!important;min-width:0!important;max-width:none!important;column-gap:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]>[data-xm-primary]{box-sizing:border-box!important;flex:1 1 0!important;width:0!important;margin-inline:0!important}
    /* Native cards start at the floating search inset (8px frame + 16px content). */
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-floating-sidebars="false"]{--xm-sidebar-gutter:24px;--xm-sidebar-gutter-end:12px}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-hide-sidebar="false"] [data-xm-layout="new-grid"]>[data-xm-sidebar]{box-sizing:border-box!important;width:100%!important;max-width:none!important;min-width:0!important;margin-inline:0!important;padding-inline:var(--xm-sidebar-gutter,0px) var(--xm-sidebar-gutter-end,0px)!important}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-floating-sidebars="false"] [data-xm-layout="new-grid"] :is([data-xm-sidebar-surface],[data-xm-sidebar] :has([data-xm-sidebar-surface]),[data-xm-sidebar-surface] :has([data-xm-search]):not([data-xm-search],[data-xm-search] *),[data-xm-sidebar-surface] [data-xm-search]:has(form)){box-sizing:border-box!important;min-width:0!important;max-width:100%!important;padding-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-hide-sidebar="false"] [data-xm-old-columns]>[data-xm-sidebar]{flex-shrink:0!important;margin-inline:var(--xm-sidebar-gutter,0px) 0!important;padding-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-floating-sidebars="false"][data-xm-hide-sidebar="false"] [data-xm-old-columns] :is([data-xm-sidebar],[data-xm-sidebar-surface],[data-xm-search-host]){max-width:var(--xm-native-side-limit,none)!important}
    ${ENABLED}[data-xm-image="true"] [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important}
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary]{background-color:rgb(var(--xm-rgb) / var(--xm-opacity))!important;backdrop-filter:blur(var(--xm-blur));-webkit-backdrop-filter:blur(var(--xm-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important}}
    ${ENABLED}[data-xm-image="true"][data-xm-mode="liquid"]:is([data-xm-liquid="webgl"],[data-xm-liquid="blur"],[data-xm-liquid="solid"]) [data-xm-primary]{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED}[data-xm-floating-timeline="true"] [data-xm-primary]{position:relative!important;isolation:isolate!important;margin-block:8px!important;border-radius:var(--xm-timeline-radius,28px)!important;overflow:clip!important;border:1px solid color-mix(in srgb,var(--xm-reading-text,var(--xm-text)) 18%,transparent)!important;box-shadow:0 8px 28px rgb(0 0 0 / .18)!important}
    ${ENABLED}[data-xm-floating-timeline="true"] [data-xm-primary]::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;border-radius:inherit;box-shadow:inset 0 1px 0 rgb(255 255 255 / .24)}
    ${ENABLED}[data-xm-floating-timeline="false"] [data-xm-primary]{border-radius:0!important}
    ${ENABLED}[data-xm-floating-timeline="true"] [data-xm-primary] :is([data-xm-header],[data-xm-home-tabs],[data-xm-composer]){border-top-left-radius:var(--xm-timeline-radius,28px);border-top-right-radius:var(--xm-timeline-radius,28px)}
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary] :is([data-xm-composer],[data-xm-header],[data-xm-home-tabs],[role="tablist"]),
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary] :is([data-xm-composer],[data-xm-header],[data-xm-home-tabs]) :is([class*="backdrop-blur"],[class~="bg-primary"],[class*="bg-primary/"],[data-xm-ui-clear]){background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    /* The new X header paints its opaque backdrop on .x-page-header-surface::before, not on the header itself. */
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary] [data-xm-header]::before{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED}[data-xm-image="true"][data-xm-mode="glass"][data-xm-sticky-header="true"][data-xm-scrolled="true"] [data-xm-primary] :is([data-xm-header],[data-xm-home-tabs]){background-color:rgb(var(--xm-rgb) / .28)!important;backdrop-filter:blur(16px) saturate(1.3)!important;-webkit-backdrop-filter:blur(16px) saturate(1.3)!important}
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is([data-xm-surface],[data-xm-composer-toolbar]){background-color:transparent!important}
    ${ENABLED} [data-xm-primary] :is([data-xm-prompt-root],[data-testid="inlinePrompt"]){background-color:transparent!important}
    ${ENABLED} [data-xm-primary] [data-testid="inlinePrompt"] :is([role="heading"],[role="heading"] span){color:var(--xm-reading-text,var(--xm-text))!important}
    ${ENABLED} [data-xm-primary] [data-testid="inlinePrompt"] :is(div,span):not([role="heading"],[role="heading"] *,[data-testid="inlinePrompt-primaryAction"],[data-testid="inlinePrompt-primaryAction"] *,[data-testid="inlinePrompt-secondaryAction"],[data-testid="inlinePrompt-secondaryAction"] *,button,button *,[role="button"],[role="button"] *,a,a *){color:var(--xm-reading-muted,var(--xm-muted))!important}
    ${ENABLED} [data-xm-primary] [data-xm-prompt-box]>:not([data-testid="inlinePrompt"]) :is(button,[role="button"]) svg{color:var(--xm-reading-muted,var(--xm-muted))!important}
    ${ENABLED}:not([data-xm-sidebar-mode="solid"]) :is([data-slot="xds-menu-content"],[data-slot="xds-popover-content"],[data-slot="xds-hover-card-content"],[data-slot="xds-hovercard-content"],[data-base-ui-focusable][data-open][data-side],[role="menu"]):not([data-xm-ui-glass]){background:rgb(var(--xm-rgb) / max(.8,var(--xm-sidebar-opacity)))!important;backdrop-filter:blur(var(--xm-sidebar-blur));-webkit-backdrop-filter:blur(var(--xm-sidebar-blur))}
    :where(${ENABLED} [data-xm-ui-glass]){position:relative}
    ${ENABLED} [data-xm-ui-glass]{isolation:isolate;background:rgb(var(--xm-rgb) / var(--xm-sidebar-opacity))!important;backdrop-filter:blur(var(--xm-sidebar-blur));-webkit-backdrop-filter:blur(var(--xm-sidebar-blur))}
    /* Menus and popovers carry text over arbitrary media, so keep them opaque enough to read (about 4.5:1 over white or black). */
    ${ENABLED} [data-xm-ui-glass][data-xm-ui-floating]{background:rgb(var(--xm-rgb) / max(.8,var(--xm-sidebar-opacity)))!important}
    ${ENABLED} [data-xm-ui-glass]:is([data-xm-glass-renderer="webgl"],[data-xm-glass-renderer="blur"],[data-xm-glass-renderer="solid"]){background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED} [data-xm-ui-glass][data-xm-glass-merged]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}${ENABLED} [data-xm-glass-merged]>.lg-surface{display:none!important}
    ${ENABLED} [data-xm-ui-floating]{border-color:transparent!important;border-radius:var(--xm-floating-radius,16px)!important}
    ${ENABLED} [data-xm-ui-clear],${ENABLED}[data-xm-image="true"] [data-xm-utility-path]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED} [data-xm-generated-nav-label]{margin-inline-start:0;white-space:nowrap;font-size:20px;line-height:24px}
    ${ENABLED} [data-xm-generated-nav-wrap]{column-gap:20px!important}
    ${ENABLED} [data-xm-timeline-menu]{translate:0 0!important}
    ${ENABLED}[data-xm-hide-native-copy-link="true"] [data-xm-share-native]{display:none!important}
    ${ENABLED} :is([data-xm-fixup-row],[data-xm-mute-row]):not([data-slot]):is(:hover,:focus){background-color:color-mix(in srgb,currentColor 8%,transparent);outline:none}
    ${ENABLED} [data-xm-ui-glass]>[class~="pointer-events-none"][class~="absolute"][class*="backdrop-blur"]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    @media(prefers-reduced-transparency:reduce){${REDUCED} [data-xm-ui-glass][data-xm-glass-renderer="off"]{background:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @media(forced-colors:active){${ENABLED} [data-xm-ui-glass]{background:Canvas!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    ${ENABLED}[data-xm-reading] [data-xm-primary]{color:var(--xm-reading-text);--x-fg-primary:var(--xm-reading-text);--x-fg-secondary:var(--xm-reading-muted);--x-fg-tertiary:var(--xm-reading-tertiary)}
    :where(${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-preserve]){color:var(--xm-native-fg-primary);--x-fg-primary:var(--xm-native-fg-primary);--x-fg-secondary:var(--xm-native-fg-secondary);--x-fg-tertiary:var(--xm-native-fg-tertiary)}
    ${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-color="primary"]{color:var(--xm-reading-text)!important}
    ${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-color="secondary"]{color:var(--xm-reading-muted)!important}
    ${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-color="tertiary"]{color:var(--xm-reading-tertiary)!important}
    ${ENABLED}[data-xm-reading] [data-xm-composer] :is([data-testid="toolBar"],[data-testid="ScrollSnap-List"]) :is(button,[role="button"],[role="tab"]) svg:not([data-testid^="ScrollSnap-"][data-testid$="ButtonWrapper"] *,[data-testid="tweetButtonInline"] *,[role="dialog"] *,[role="menu"] *){color:var(--xm-reading-muted)!important}
    :where(${RAIL} [data-xm-nav-panel],${RAIL} [data-xm-sidebar-surface]){position:relative}
    ${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface]){isolation:isolate;background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} [data-xm-nav-panel]{--xm-rail-radius:var(--xm-nav-radius,24px)}
    ${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{content:"";position:absolute;inset:8px;z-index:-1;pointer-events:none;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);border-radius:var(--xm-rail-radius,24px);background:linear-gradient(145deg,rgb(255 255 255 / .12),transparent 45%,rgb(0 0 0 / .025)),rgb(var(--xm-rail-rgb) / var(--xm-rail-opacity));backdrop-filter:blur(var(--xm-sidebar-blur)) saturate(1.2);-webkit-backdrop-filter:blur(var(--xm-sidebar-blur)) saturate(1.2);box-shadow:0 8px 24px rgb(0 0 0 / .1),inset 0 1px 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-sidebar-mode="solid"] :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:rgb(var(--xm-rail-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} :is([data-xm-nav-panel]:not([data-xm-nav-dual="true"]:not([data-xm-nav-dual-ready="true"])),[data-xm-sidebar-surface]):is([data-xm-rail-renderer="webgl"],[data-xm-rail-renderer="blur"],[data-xm-rail-renderer="solid"])::before{background:linear-gradient(145deg,rgb(255 255 255 / .12),transparent 45%,rgb(0 0 0 / .025))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} [data-xm-nav-panel]{--xm-rail-rgb:var(--xm-nav-rgb);--xm-rail-text:var(--xm-nav-text);--xm-rail-opacity:var(--xm-nav-opacity);color:var(--xm-nav-text)!important;--x-fg-primary:var(--xm-nav-text);--x-fg-secondary:var(--xm-nav-muted);--x-fg-tertiary:var(--xm-nav-muted);--x-btn-ghost-hover:var(--xm-nav-hover)}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]),${RAIL} [data-xm-nav] svg,${RAIL} [data-xm-nav-label],${RAIL} [data-xm-nav-label] *,${RAIL} [data-xm-nav-panel] [data-xm-logo] svg{color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo]{box-sizing:border-box;display:flex;align-items:center;justify-content:center;align-self:flex-start;flex:0 0 40px;width:40px!important;height:40px!important;min-width:40px;min-height:40px;margin-inline:16px 0!important;margin-block:16px!important;padding:8px!important;border:0!important;border-radius:var(--xm-item-radius,12px)!important;background:transparent!important;color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo] svg{display:block;width:24px!important;height:24px!important;flex:none}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo]:hover{background:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav-panel] div:has(>h1>[data-xm-logo]){align-self:flex-start!important;padding-block:0!important}
    ${RAIL} [data-xm-nav-panel]>:has([data-xm-logo]){background:transparent!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]),${RAIL} [data-xm-nav] :is(a,button,[role="button"]):is(:hover,:focus-visible,[aria-current="page"]){background:transparent!important;border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-nav]{padding-inline:0!important}
    ${RAIL} [data-xm-nav]:not([data-xm-nav-panel]){width:256px!important;min-width:256px!important;align-self:flex-start!important}
    ${RAIL} [data-xm-nav-panel]{overflow-x:clip!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]){box-sizing:border-box!important;flex-grow:0!important;flex-shrink:0!important;width:100%!important;align-items:flex-start!important;padding-inline:12px!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child{box-sizing:border-box!important;padding:12px!important;min-height:48px;height:48px;align-items:center;flex-shrink:0!important;min-width:max-content!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]) svg{width:24px!important;height:24px!important;flex-shrink:0}
    ${RAIL} [data-xm-nav] .outline-focus>[aria-hidden="true"]:has(svg){width:24px!important;height:24px!important;flex:none!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child{border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]):is(:hover,:focus-visible,[aria-current="page"])>:is(span,div):first-child{background-color:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]):not(:has(>span,>div)):is(:hover,:focus-visible,[aria-current="page"]){background-color:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav-account] :is(span,div,svg){color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-sidebar]{color:var(--xm-rail-text);--x-fg-primary:var(--xm-rail-text);--x-fg-secondary:var(--xm-rail-muted);--x-fg-tertiary:var(--xm-rail-muted)}
    ${RAIL} [data-xm-sidebar]{padding:0!important}
    ${RAIL} [data-xm-sidebar-surface]{box-sizing:border-box;position:sticky!important;top:8px!important;width:calc(100% - 16px)!important;max-width:calc(100% - 16px)!important;margin:8px!important;padding:16px 0!important;--xm-rail-radius:var(--xm-sidebar-radius,24px);border-radius:var(--xm-sidebar-radius,24px);row-gap:0!important;max-height:calc(100dvh - 16px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
    ${RAIL} [data-xm-sidebar-surface]::before{inset:0}
    ${RAIL} [data-xm-search-path]{width:100%!important;min-width:0!important;max-width:100%!important}
    ${RAIL} [data-xm-search-list]{padding-block:0!important}
    ${RAIL} [data-xm-search-spacer]{display:none!important}
    ${RAIL} [data-xm-search-host]{box-sizing:border-box!important;position:sticky!important;z-index:2;width:100%!important;max-width:100%!important;top:0!important;padding:0!important;margin:0!important;background:transparent!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-card]{margin:0!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;overflow:visible!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-module]{padding:0!important}
    ${RAIL} [data-xm-sidebar-surface] aside[data-xm-sidebar-card][role="complementary"]:not(:has(h2,h3)){padding:16px!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-card]:has(>h2,>h3){padding:16px!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-card]+[data-xm-sidebar-card]{border-top:1px solid color-mix(in srgb,var(--xm-rail-text) 10%,transparent)!important}
    ${RAIL} [data-xm-sidebar-surface] [class~="before:bg-primary"]{margin-block:0!important;padding-block:0!important;background:none!important}
    ${RAIL} [data-xm-sidebar-surface] [class~="before:bg-primary"]::before{content:none!important}
    ${RAIL} [data-xm-sidebar-surface] :has(>[data-xm-search]){background:transparent!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-search]{box-sizing:border-box!important;width:calc(100% - 32px)!important;min-width:0!important;max-width:calc(100% - 32px)!important;margin-inline:16px!important;margin-bottom:8px!important}
    ${RAIL} [data-xm-sidebar-surface]>footer{margin:0!important;padding:16px 16px 0!important}
    ${RAIL} [data-xm-sidebar] [data-xm-search]{border-color:transparent!important}
    ${RAIL} [data-xm-sidebar] [data-xm-rail-color="primary"]{color:var(--xm-rail-text)!important}
    ${RAIL} [data-xm-sidebar] [data-xm-rail-color="secondary"]{color:var(--xm-rail-muted)!important}
    ${RAIL} [data-xm-sidebar] [data-xm-search] input{color:var(--xm-rail-text)}
    ${RAIL} [data-xm-sidebar] [data-xm-search] input::placeholder{color:var(--xm-rail-muted)}
    ${RAIL} [data-xm-sidebar] :is([role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]){color:var(--xm-text);--x-fg-primary:var(--xm-text);--x-fg-secondary:var(--xm-muted);--x-fg-tertiary:var(--xm-muted);--xm-rail-text:var(--xm-text);--xm-rail-muted:var(--xm-muted)}
    ${ENABLED}[data-xm-nav-align-left="true"] [data-xm-edge-nav]{translate:var(--xm-edge-x,0px) 0}
    ${ENABLED}[data-xm-right-align-sidebar="true"] [data-xm-edge-sidebar]{position:relative!important;left:var(--xm-edge-x,0px)!important;right:auto!important}
    ${ENABLED}[data-xm-nav-align-left="true"] header[role="banner"]:has([data-xm-edge-nav]),${EXPANDING_NAV} header[role="banner"]:has([data-xm-nav-panel]){overflow:visible!important}
    ${ENABLED}[data-xm-nav-align-left="true"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){overflow-x:visible!important}
    ${ENABLED}:is([data-xm-nav-align-left="true"],[data-xm-right-align-sidebar="true"]) [data-xm-shell]{overflow-x:visible!important}
    ${EXPANDING_NAV} :is([data-xm-shell],[data-xm-old-shell],[class~="overflow-x-clip"]:has([data-xm-nav-panel])){overflow-x:visible!important}
    ${ENABLED} [data-xm-primary] [id^="urt:"]{max-width:100%!important;--x-timeline-max-width:var(--xm-width)}
    ${rules('hide-sidebar','[data-xm-sidebar]')}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar]{display:block!important;position:fixed!important;inset:0 calc(24px + var(--xm-editor-right,0px)) auto auto!important;z-index:3!important;width:var(--xm-floating-search-width,350px)!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;translate:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :not([data-xm-search-box],[data-xm-search-box] *,[data-xm-search-ancestor]){display:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search-ancestor],[data-xm-search-box]){width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;translate:none!important;overflow:visible!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search-ancestor]{position:static!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search-ancestor],[data-xm-search-box])::before{display:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search-box]{position:relative!important;inset:auto!important;padding-block:8px!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search]{width:100%!important;max-width:none!important;margin:0!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search][data-xm-ui-glass] :is([data-xm-search-fill],[data-slot="xds-combobox-input-group"]),[data-xm-search-fill][data-xm-ui-glass]){background-color:transparent!important}
    ${ENABLED}[data-xm-remove-borders="true"]:not([data-xm-floating-timeline="true"]) [data-xm-primary]{border-left:0!important;border-right:0!important}
    ${rules('remove-post-borders','[data-xm-post-divider]','border-block-color:transparent!important')}
    /* X keeps stale virtual-row offsets at zero height; one invisible pixel triggers its native measurement. */
    ${ENABLED}[data-xm-hide-ads="true"] [data-xm-ad],${ENABLED} [data-xm-filtered]{visibility:hidden!important;pointer-events:none!important;max-height:1px!important;min-height:1px!important;height:1px!important;overflow:hidden!important;margin:0!important;padding:0!important;border:0!important}
    ${ENABLED} [data-xm-collapsed]>:not([data-xm-reveal]){display:none!important}
    ${ENABLED} [data-xm-reveal]{display:block;width:100%;padding:12px 16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:start;font:14px/20px system-ui,sans-serif;color:var(--xm-reading-muted,var(--xm-muted));background:transparent;border:0;border-block-end:1px solid var(--xm-line);cursor:pointer}
    ${ENABLED} [data-xm-reveal]:is(:hover,:focus-visible){background:var(--xm-hover);color:var(--xm-text)}
    ${ENABLED}[data-xm-link-headlines="true"] [data-xm-headline]::after{content:attr(data-xm-headline);display:block;padding:10px 12px;white-space:normal;overflow-wrap:anywhere;font:15px/20px TwitterChirp,system-ui,sans-serif;color:var(--xm-reading-text,var(--xm-text))}
    ${rules('link-headlines','[data-xm-overlay-title]')}
    ${rules('link-post-counts','[data-xm-plain-count]')}
    ${ENABLED} [data-xm-count-link]{color:inherit;text-decoration:none}
    ${ENABLED} [data-xm-count-link]:hover{text-decoration:underline}
    ${rules('hide-premium-upsell','[data-xm-premium-upsell]')}
    ${rules('hide-suggestions','[data-xm-suggestion]')}
    ${rules('hide-suggestions','li[data-index][data-xm-suggestion],[data-testid="cellInnerDiv"][data-xm-suggestion]','display:block!important;visibility:hidden!important;pointer-events:none!important;max-height:1px!important;min-height:1px!important;height:1px!important;overflow:hidden!important;margin:0!important;padding:0!important;border:0!important')}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-top-tabs="true"] [data-xm-home-tabs]{display:none!important}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-composer="true"] [data-xm-composer]{display:none!important}
    ${rules('hide-view-count','[data-xm-primary] a[href$="/analytics"],a[href*="/status/"][href$="/analytics"],[data-engagement-action="views"],[data-xm-spread-actions] [data-xm-action-kind="views"]')}
    ${rules('hide-reply-count','[data-engagement-action="reply"] .x-animated-count-visual,[data-testid="reply"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-repost-count','[data-engagement-action="retweet"] .x-animated-count-visual,[data-testid="retweet"] [data-testid="app-text-transition-container"],[data-testid="unretweet"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-like-count','[data-engagement-action="like"] .x-animated-count-visual,[data-testid="like"] [data-testid="app-text-transition-container"],[data-testid="unlike"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-follow-count','[data-xm-follow-count]')}
    ${rules('hide-logo','[data-xm-logo]')}
    ${rules('hide-unread','[data-xm-nav] [aria-live],[data-xm-nav] [data-testid="icon-badge"],[data-xm-nav] [aria-hidden="true"]>[class~="pointer-events-none"][class~="absolute"]')}
    ${rules('hide-grok','[data-testid="GrokDrawer"]:not(:has(textarea,[role="textbox"])),[data-testid="grokImgGen"],[data-slot="xds-dock-window"]:not([data-open]):has([data-slot="xds-dock-launcher"]:is([aria-label*="Grok" i],:has([data-icon*="grok" i],use[href*="grok" i]))),[data-xm-grok-dock]:not([data-open]),[data-xm-grok]')}
    ${ENABLED}[data-xm-hide-grok="true"][data-xm-hide-act-grok] :is([data-testid="GrokDrawer"],[data-testid="GrokDrawerHeader"],[data-xm-grok-dock],[data-slot="xds-dock-window"]:has([data-slot="xds-dock-launcher"]:is([aria-label*="Grok" i],:has([data-icon*="grok" i],use[href*="grok" i])))){display:none!important}
    ${rules('hide-chat-drawer','[data-testid="DMDrawer"],[data-testid="chat-drawer-root"],[data-testid="xchatEmbedDrawer"],[data-slot="xds-dock-window"]:has([data-slot="xds-dock-launcher"]:is([aria-label="Chat"],[aria-label="聊天"],[aria-label="訊息"],[aria-label="消息"],[aria-label="チャット"],[aria-label="채팅"],:has([data-icon^="icon-chat"],use[href^="#icon-chat"]))),[data-xm-chat-dock]')}
    ${rules('hide-search','[data-xm-sidebar] [data-xm-search],[data-xm-sidebar] [data-xm-search-host]')}
    ${rules('transparent-search','[data-xm-search], [data-xm-search-fill], [data-xm-search] [data-slot="xds-combobox-input-group"]','background-color:transparent!important')}
    ${rules('hide-post-button','[data-testid="SideNav_NewTweet_Button"],#sidebar-compose-post,[data-compose-fab],[data-xm-post-button],[data-xm-post-host]')}
    html[data-xm-auto-sort="true"] :is([data-base-ui-portal]:has([role="menu"],[data-slot="xds-menu-content"]),[data-slot="xds-menu-content"],[role="menu"],[data-testid="Dropdown"]){opacity:0!important;pointer-events:none!important;transition:none!important;animation:none!important}
    ${RAIL} [data-xm-post-host]{box-sizing:border-box!important;width:256px!important;min-width:0!important;margin:12px 0!important;padding:0!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]{--xm-post-icon:url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linejoin="round"><path d="m14 5 5 5M4 20l4-1L21 6a2.12 2.12 0 0 0-3-3L5 16z"/></svg>')}");box-sizing:border-box!important;display:flex;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:20px;width:232px!important;min-width:0!important;height:48px!important;min-height:48px!important;margin-inline:12px!important;padding:12px!important;border-radius:calc(var(--xm-item-radius,12px)*2)!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]::before{content:"";display:block;width:24px;height:24px;flex:0 0 24px;background:var(--xm-post-ink,currentColor);mask:var(--xm-post-icon) center/contain no-repeat;-webkit-mask:var(--xm-post-icon) center/contain no-repeat}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]>:is(div,span){flex:none!important;min-width:0!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;justify-content:flex-start!important;text-align:start!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button] svg{display:none!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-icon-only="true"]::after{content:attr(aria-label);color:var(--xm-post-ink,currentColor);font-size:20px;line-height:24px;white-space:nowrap}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-post-button]{width:48px!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-post-button]>*{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-post-button]::after{display:none}
    ${rules('system-font','body,body button,body input,body textarea','font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important')}
    ${ENABLED} [data-xm-nav-hidden="true"]{display:none!important}
    ${ENABLED} [data-xm-tabbar]>:has([data-xm-nav-hidden="true"]):not(:has([data-xm-nav-hidden="false"])){display:none!important}
    ${ENABLED} [data-xm-tabbar] [data-xm-nav-label]{display:none!important}
    :where(${RAIL} [data-xm-nav-rail]){position:relative}
    ${RAIL} [data-xm-nav-rail],html[data-xm-nav-instant="true"] :is([data-xm-nav-rail],[data-xm-nav-snap]){transition:none!important}
    /* Dual-half zero-resize Liquid Glass driven purely by GPU transform: translate3d (zero clip-path animation, zero resize, zero PNG rebuilds). */
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-nav-dual-ready="true"][data-xm-rail-renderer="webgl"]::before{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-shadow{position:absolute;top:8px;bottom:8px;width:var(--xm-nav-shadow-w,240px);z-index:-3;pointer-events:none;border-radius:var(--xm-rail-radius,24px);background:transparent;box-shadow:0 8px 24px rgb(0 0 0 / .12);will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="right"]>.xm-nav-shadow{right:8px;left:auto;transform-origin:right center}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="left"]>.xm-nav-shadow{left:8px;right:auto;transform-origin:left center}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-shadow{transform:scaleX(var(--xm-nav-shadow-scale,.233333))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"])>.xm-nav-shadow{transform:scaleX(1)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport{position:absolute;top:8px;bottom:8px;width:var(--xm-nav-shadow-w,240px);z-index:-2;pointer-events:none;overflow:clip;border-radius:var(--xm-nav-open-r,var(--xm-rail-radius,24px))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport{border-radius:var(--xm-nav-card-r,var(--xm-rail-radius,24px))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="right"]>.xm-nav-viewport{right:8px;left:auto}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="left"]>.xm-nav-viewport{left:8px;right:auto}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport>.xm-nav-mask{position:absolute;inset:0;overflow:clip;pointer-events:none;will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="right"]>.xm-nav-viewport>.xm-nav-mask{border-radius:var(--xm-nav-card-r,24px) 0 0 var(--xm-nav-card-r,24px)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="left"]>.xm-nav-viewport>.xm-nav-mask{border-radius:0 var(--xm-nav-card-r,24px) var(--xm-nav-card-r,24px) 0}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask{transform:translate3d(var(--xm-nav-edge-x,184px),0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask{transform:translate3d(0,0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport>.xm-nav-mask>.xm-nav-body{position:absolute;inset:0;pointer-events:none;overflow:visible;will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask>.xm-nav-body{transform:translate3d(var(--xm-nav-body-x,-184px),0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask>.xm-nav-body{transform:translate3d(0,0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel] .xm-nav-glass-anchor,${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel] .xm-nav-glass-edge{position:absolute;inset:-8px;pointer-events:none;overflow:visible}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport>.xm-nav-glass-edge{z-index:1}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"]:not([data-xm-nav-dual-ready="true"]) :is(.xm-nav-glass-anchor,.xm-nav-glass-edge){opacity:0}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"] :is(.xm-nav-glass-anchor,.xm-nav-glass-edge)>.lg-surface{will-change:transform;backface-visibility:hidden}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-anchor="right"] .xm-nav-glass-edge>.lg-surface{clip-path:inset(0 calc(100% - 32px) 0 0 round var(--xm-nav-card-r,24px) 0 0 var(--xm-nav-card-r,24px))!important;-webkit-mask-image:linear-gradient(to right,#000 24px,transparent 32px);mask-image:linear-gradient(to right,#000 24px,transparent 32px)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-anchor="left"] .xm-nav-glass-edge>.lg-surface{clip-path:inset(0 0 0 calc(100% - 32px) round 0 var(--xm-nav-card-r,24px) var(--xm-nav-card-r,24px) 0)!important;-webkit-mask-image:linear-gradient(to left,#000 24px,transparent 32px);mask-image:linear-gradient(to left,#000 24px,transparent 32px)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) .xm-nav-glass-edge>.lg-surface{transform:translate3d(var(--xm-nav-edge-x,184px),0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"]) .xm-nav-glass-edge>.lg-surface{transform:translate3d(0,0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"] :is(.xm-nav-glass-anchor,.xm-nav-glass-edge)>.lg-surface::after{content:"";box-sizing:border-box;position:absolute;inset:0;z-index:2;pointer-events:none;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);border-radius:var(--xm-nav-open-r,var(--xm-rail-radius,24px));background:linear-gradient(180deg,rgb(255 255 255 / .11),transparent 42%,rgb(0 0 0 / .025));box-shadow:inset 0 1px 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) :is(.xm-nav-glass-anchor,.xm-nav-glass-edge)>.lg-surface::after{border-radius:var(--xm-nav-card-r,var(--xm-rail-radius,24px))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]{contain:layout style!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]:not([data-xm-nav-dual="true"]){clip-path:inset(0 8px)!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>:not(.lg-surface,.xm-nav-slide,.xm-nav-shadow,.xm-nav-viewport){will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>.lg-surface{overflow:clip!important;border-radius:var(--xm-rail-radius,24px)!important;background-color:transparent!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>.lg-surface>div{will-change:translate}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>.lg-surface>div::after{content:"";box-sizing:border-box;position:absolute;inset:0;z-index:2;pointer-events:none;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);border-radius:var(--xm-rail-radius,24px);background:linear-gradient(180deg,rgb(255 255 255 / .11),transparent 42%,rgb(0 0 0 / .025));box-shadow:inset 0 1px 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="right"]>.lg-surface::after,${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="right"]>.xm-nav-slide::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;border-right:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);box-shadow:inset -1px 0 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="left"]>.lg-surface::after,${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="left"]>.xm-nav-slide::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;border-left:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);box-shadow:inset 1px 0 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]::before{display:none!important}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide{position:absolute;inset:8px;z-index:-2;pointer-events:none;overflow:clip;border-radius:var(--xm-rail-radius,24px);contain:layout paint}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card{position:absolute;inset:0;isolation:isolate;overflow:clip;border-radius:inherit;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);background:transparent;box-shadow:inset 0 1px 0 rgb(255 255 255 / .22);will-change:transform}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card>.xm-nav-slide-bg{position:absolute;top:0;left:0;display:block;pointer-events:none;z-index:0;will-change:transform}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;border-radius:inherit;background:linear-gradient(180deg,rgb(255 255 255 / .11),transparent 42%,rgb(0 0 0 / .025)),rgb(var(--xm-rail-rgb) / var(--xm-rail-opacity))}
    ${RAIL}[data-xm-sidebar-mode="solid"] [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{background:rgb(var(--xm-rail-rgb))}
    ${RAIL}[data-xm-sidebar-mode="solid"] [data-xm-nav-panel]>.xm-nav-slide .xm-nav-slide-bg{display:none!important}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-floating-sidebars="true"] [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{background:rgb(var(--xm-rail-rgb))!important}${REDUCED}[data-xm-floating-sidebars="true"] [data-xm-nav-panel]>.xm-nav-slide .xm-nav-slide-bg{display:none!important}}
    @media(forced-colors:active){${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{background:Canvas!important}${RAIL} [data-xm-nav-panel]>.xm-nav-slide .xm-nav-slide-bg{display:none!important}}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"] :is([data-xm-post-button],[data-xm-nav-account],[data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child){will-change:clip-path}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel] :is([data-xm-post-button],[data-xm-nav-account]){overflow:hidden!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-nav-account]{width:224px!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child:has([data-xm-nav-label]){min-width:0!important;max-width:232px!important;overflow:hidden!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child:has([data-xm-nav-label]){max-width:48px!important}
    /* Anchor the panel to its timeline-facing edge so width alone reveals outward without dual-property skew. */
    ${EXPANDING_NAV} [data-xm-nav-rail]:not([data-xm-shell]){display:flex!important;flex-direction:column!important;align-items:flex-end!important}
    ${EXPANDING_NAV} [data-xm-shell][data-xm-nav-rail]>[data-xm-nav-panel]{justify-self:end!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]{inset-inline:auto!important;align-self:flex-end!important;flex-shrink:0}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){z-index:30}
    ${EXPANDING_NAV}[data-xm-nav-inward] [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){margin-inline-end:calc(72px - var(--xm-nav-expand-w,256px))!important}
    ${RAIL}[data-xm-nav-compact="true"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){--x-nav-open:0!important}
    ${RAIL}[data-xm-nav-compact="false"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){--x-nav-open:1!important}
    ${RAIL} [data-xm-nav-panel]>div:has([data-xm-nav]){box-sizing:border-box!important;width:256px!important;min-width:256px!important;max-width:256px!important;overflow-x:clip!important;padding-inline:0!important}
    ${RAIL} [data-xm-account-host]{width:100%!important;min-width:0!important;margin:0!important;flex-shrink:0}
    ${RAIL} [data-xm-account-wrap]{box-sizing:border-box;width:100%;margin-top:auto;padding:8px 16px 16px!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-account]{box-sizing:border-box;display:flex!important;align-items:center!important;width:100%;height:48px!important;min-height:0!important;padding:4px!important;border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-account-avatar]{width:32px!important;height:32px!important;flex-shrink:0}
    ${RAIL} [data-xm-account-avatar] img{width:100%;height:100%}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav-account]{height:48px!important;width:40px!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-account-detail]{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-rail]:not([data-xm-shell]){box-sizing:border-box!important;width:72px!important;min-width:72px!important;flex:0 0 72px!important;overflow:visible!important}
    @media(min-width:700px){
      ${RAIL}[data-xm-nav-compact="true"][data-xm-center-timeline="false"] [data-xm-shell][data-xm-nav-rail]{max-width:calc(72px + var(--xm-width) + var(--xm-grid-side,380px))!important;margin-inline:auto!important;grid-template-columns:72px minmax(0,1fr)!important}
      ${RAIL}[data-xm-nav-compact="true"] [data-xm-shell][data-xm-nav-rail]>[data-xm-layout="new-grid"]{grid-column:2!important}
    }
    ${RAIL}[data-xm-nav-compact="false"] [data-xm-nav-panel]{width:256px!important;--x-sidebar-expanded:1!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]{width:72px!important;min-width:0!important;--x-sidebar-expanded:0!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){width:256px!important;--x-sidebar-expanded:1!important}
    /* Grow only into the space outside the rail, including the controls' hit areas. */
    ${EXPANDING_NAV} :is([data-xm-nav-panel]>div:has([data-xm-nav]),[data-xm-nav]:not([data-xm-nav-panel]),[data-xm-post-host]){width:var(--xm-nav-expand-w,256px)!important;min-width:0!important;max-width:min(100%,var(--xm-nav-expand-w,256px))!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){width:var(--xm-nav-expand-w,256px)!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-post-button]{width:calc(var(--xm-nav-expand-w,256px) - 24px)!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-nav-account]{width:calc(var(--xm-nav-expand-w,256px) - 32px)!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child:has([data-xm-nav-label]){max-width:calc(var(--xm-nav-expand-w,256px) - 24px)!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-rail][data-xm-rail-open="true"]{z-index:30}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav-label]{display:none!important}
    ${ENABLED}[data-xm-labels="hidden"] [data-xm-nav-label]{opacity:0!important;display:none!important}
    ${ENABLED}[data-xm-labels="hover"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav-label]{opacity:0!important;display:none!important}
    ${ENABLED}[data-xm-labels="hover"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"]) [data-xm-nav-label]{opacity:1!important}
    ${ENABLED}[data-xm-labels="hover"] [data-xm-nav-panel][data-xm-panel-anim="true"] [data-xm-nav-label]{opacity:1}
    ${ENABLED}[data-xm-center-nav="true"] [data-xm-nav]{justify-content:center!important;flex-grow:1}
    ${ENABLED}[data-xm-center-nav="true"] [data-xm-nav] > :is(a,button,[role="button"]){flex-grow:0!important}
    ${ENABLED}[data-xm-center-nav="true"] [data-xm-nav-stack]{flex-grow:1!important;min-height:0!important}
    ${ENABLED}[data-xm-sticky-header="false"] [data-xm-header]{position:relative!important;top:auto!important}
    ${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-feed],${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-home-tabs],${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-sidebar]{display:none!important}
    ${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-composer]{display:block!important}
    ${ENABLED}[data-xm-exp-content-visibility="true"] [data-xm-primary] :is([data-testid="cellInnerDiv"],li[data-index]):not([data-xm-filtered],[data-xm-ad],[data-xm-suggestion]){content-visibility:auto!important;contain-intrinsic-block-size:auto 320px!important}
    ${ENABLED}[data-xm-exp-disable-animations="true"] :is([data-xm-primary],[data-xm-sidebar],[data-xm-nav]) :is(button,a,[role="button"],[role="tab"],[role="progressbar"],[role="menuitem"]){animation:none!important;transition:none!important}
    ${ENABLED}[data-xm-exp-disable-animations="true"]{scroll-behavior:auto!important}
    ${ENABLED}[data-xm-exp-contain-offscreen="true"] [data-xm-sidebar] :is(section,aside,footer):not([data-xm-search-box],[data-xm-search-box] *){content-visibility:auto!important;contain-intrinsic-block-size:auto 320px!important;contain:layout style paint!important}
    @media(max-width:1023px){${ENABLED} [data-xm-shell]{--xm-grid-side:0px}${ENABLED} [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr)!important}}
    ${ENABLED}[data-xm-narrow-preview="true"] [data-xm-shell]{--xm-grid-side:0px}
    ${ENABLED}[data-xm-narrow-preview="true"] [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr)!important}
    ${ENABLED}[data-xm-narrow-preview="true"] [data-xm-sidebar]:not([data-xm-floating-search="true"] *){display:none!important}
    @media(max-width:699px){${ENABLED} [data-xm-primary]{max-width:100%!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:rgb(var(--xm-rail-rgb))!important}}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-floating-sidebars="true"] :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:rgb(var(--xm-rail-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}${REDUCED}[data-xm-floating-sidebars="true"] :is([data-xm-nav-panel],[data-xm-sidebar-surface])[data-xm-rail-renderer="solid"]::before{background:none!important}}
    @media(forced-colors:active){${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:Canvas!important;border-color:CanvasText;box-shadow:none;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])[data-xm-rail-renderer="solid"]::before{background:none!important}}
  `;

  const POST_TEXT='[data-testid="tweetText"],[data-slot="tweet-text"],[data-slot="xds-tweet-text"]';
  const POST_NAME='[data-testid="User-Name"],[data-slot="user-name"],[data-slot="xds-user-name"]';
  const QUOTE_FRAME='[data-slot="embedded-tweet-frame"],[data-slot="xds-embedded-tweet-frame"],[data-testid="quoteTweet"]';
  const QUOTE=`${QUOTE_FRAME},div[role="link"]:has([data-testid="User-Name"] time[datetime]),article[data-testid="tweet"]`;
  const POST_PATH=/^\/(?:[a-z0-9_]+|i\/web)\/status\/(\d+)$/i;
  let keywordSource,keywordRules=[],keywordErrors=[],keywordCache=new WeakMap();
  function compileKeywords(source){
    if(source===keywordSource)return;
    keywordSource=source;keywordRules=[];keywordErrors=[];keywordCache=new WeakMap();
    source.split('\n').forEach((line,i)=>{
      const label=line.trim();if(!label)return;
      const pattern=label.match(/^\/(.*)\/([^/]*)$/);
      try{
        keywordRules.push(pattern?{label,regex:new RegExp(pattern[1],pattern[2])}:{label,word:label.toLowerCase()});
      }catch{keywordErrors.push(i+1);}
    });
  }
  let renderedQuotes;
  function syncFilterUI(){
    const error=$('#keyword-error');
    error.textContent=keywordErrors.length?`第 ${keywordErrors.join('、')} 行的正規表示式無效，已略過。`:'';
    $('[data-key="mutedKeywords"]').setAttribute('aria-invalid',String(!!keywordErrors.length));
    if(renderedQuotes===settings.mutedQuotes)return;
    renderedQuotes=settings.mutedQuotes;
    const list=$('#muted-quotes'),fragment=document.createDocumentFragment();
    for(const {id,author} of [...renderedQuotes].reverse()){
      const row=document.createElement('div'),link=document.createElement('a'),remove=document.createElement('button');
      row.className='url-row';link.href=`/${author||'i'}/status/${id}`;
      link.target='_blank';link.rel='noopener noreferrer';link.textContent=author?`@${author} · ${id}`:id;
      remove.type='button';remove.className='action';remove.textContent='移除';
      remove.setAttribute('aria-label',`移除貼文 ${id} 的引用過濾`);
      remove.addEventListener('click',event=>{
        if(event.isTrusted)commit({...settings,mutedQuotes:settings.mutedQuotes.filter(post=>post.id!==id)});
      });
      row.append(link,remove);fragment.append(row);
    }
    list.replaceChildren(fragment);
  }

  function postPath(article){
    for(const time of article.querySelectorAll('time[datetime]')){
      const link=time.closest('a[href*="/status/"]');
      if(!link||!ownsPostContent(article,link))continue;
      const path=xPath(link);
      if(POST_PATH.test(path))return path;
    }
    const path=article.closest('[data-href*="/status/"]')?.dataset.href;
    return POST_PATH.test(path)?path:'';
  }
  function mutedQuote(quote){
    const link=quote.matches('a[href]')?quote:quote.querySelector(`a[href*="/status/"]:not(:is(${POST_TEXT}) *)`);
    const path=quote.dataset.href||(link&&xPath(link))||quote.querySelector('[data-href*="/status/"]')?.dataset.href;
    const id=path?.match(POST_PATH)?.[1]||quote.dataset.tweetId;
    if(id)return settings.mutedQuotes.some(post=>post.id===id);
    // Legacy quote frames expose only the original handle and timestamp.
    const name=quote.querySelector(POST_NAME),time=name?.querySelector('time')?.dateTime;
    const author=name?.querySelector('[tabindex="-1"]')?.textContent.match(/^@(\w+)$/)?.[1]||name?.textContent.match(/@(\w+)(?=·|$)/)?.[1];
    return author&&time&&settings.mutedQuotes.some(post=>post.time===time&&post.author.toLowerCase()===author.toLowerCase());
  }
  function keywordMatch(article,path){
    const cached=keywordCache.get(article);
    if(path&&cached?.path===path&&cached.revealed)return cached;
    const parts=[];
    for(const node of article.querySelectorAll(`${POST_TEXT},${POST_NAME}`)){
      if(node.matches(POST_TEXT)){parts.push(node.textContent);continue;}
      const time=node.querySelector('time')?.textContent;
      let name=node.textContent;
      if(time&&name.endsWith(time))name=name.slice(0,-time.length).replace(/\s*·\s*$/,'');
      parts.push(...name.split(/(?=@\w+$)/));
    }
    const text=parts.join('\n');
    if(cached?.path===path&&cached.text.length===text.length&&cached.text===text)return cached;
    const lower=parts.map(part=>part.toLowerCase());
    const rule=keywordRules.find(({regex,word})=>{
      if(!regex)return lower.some(part=>part.includes(word));
      return parts.some(part=>{regex.lastIndex=0;return regex.test(part);});
    });
    const result={path,text,label:rule?.label};
    keywordCache.set(article,result);
    return result;
  }
  function showKeywordRow(row,article,match){
    let button=row.querySelector(':scope > [data-xm-reveal]');
    if(!match?.label||match.revealed){
      if(button)button.remove();
      unmark(row,'collapsed');return;
    }
    if(!button){
      button=document.createElement('button');button.type='button';mark(button,'reveal');
      row.append(button);
    }
    const label=typeof t==='function'?t('revealHidden',{rule:match.label}):`已隱藏一則貼文（符合「${match.label}」）`;
    if(button.textContent!==label){
      button.textContent=label;button.setAttribute('aria-label',`${label}，點擊展開`);
    }
    button.onclick=event=>{
      event.stopPropagation();event.preventDefault();
      match.revealed=true;button.remove();unmark(row,'collapsed');article.focus({preventScroll:true});
    };
    mark(row,'collapsed');
  }

  const REPOST_ICON='[data-icon*="retweet"],[data-icon*="repost"],use[href*="icon-retweet"],use[href*="icon-repost"],path[d^="M4.75 3.79"],path[d^="M4.5 3.88"]';
  function isRepost(article){
    const context=article.querySelector('[data-testid="socialContext"],[data-slot="social-context"],[data-slot="xds-social-context"]');
    if(!context)return false;
    const icon=article.querySelector(REPOST_ICON);
    return icon&&(context.contains(icon)||!!(icon.compareDocumentPosition(context)&Node.DOCUMENT_POSITION_FOLLOWING));
  }
  const REPLY_PREFIX=/^(?:replying to|回覆|回復|回复|正在回复)\s*@|^@[\w]+(?:さん)?への返信/i;
  function isReply(article){
    if(article.querySelector('[data-testid="replyingTo"],[data-slot="replying-to"],[data-slot="xds-replying-to"]'))return true;
    // The connector above the avatar distinguishes a reply in a thread from its parent.
    const line=article.querySelector(':scope > div > div > div:first-child > div:first-child > div:first-child > div:first-child:empty');
    if(line&&getComputedStyle(line).width==='2px')return true;
    for(const node of article.querySelectorAll('div[dir]')){
      const text=node.textContent.trim();
      if(!text||text.length>80||!REPLY_PREFIX.test(text))continue;
      if(!node.closest(POST_TEXT)&&node.querySelector('a[href^="/"]'))return true;
    }
    return false;
  }
  const PAID=/^(?:paid partnership|付費合作(?:夥伴)?|付费合作(?:伙伴)?|有料パートナーシップ|タイアップ投稿)$/i;
  const AI=/^(?:AI[- ]generated(?: (?:content|media))?|(?:由\s*)?AI\s*生成(?:的?(?:內容|内容|媒體|媒体))?|AI\s*生成(?:コンテンツ)?|AI\s*によって生成(?:されました)?)$/i;
  function filteredLabel(article,quote){
    const paid=settings.hidePaidPartnerships&&article.querySelector('[data-testid^="paidPartnership" i],[data-slot="paid-partnership"],[data-slot="xds-paid-partnership"]');
    const ai=settings.hideAIGenerated&&article.querySelector('[data-testid^="aiGenerated" i],[data-slot="ai-generated"],[data-slot="xds-ai-generated"]');
    if(paid&&!quote?.contains(paid)||ai&&!quote?.contains(ai))return true;
    for(const label of article.querySelectorAll('span,div[dir],[data-slot*="badge"]')){
      if(label.childElementCount&&!label.hasAttribute('data-slot'))continue;
      const text=label.textContent.trim();
      if(!text||text.length>40)continue;
      if(!(settings.hidePaidPartnerships&&PAID.test(text)||settings.hideAIGenerated&&AI.test(text)))continue;
      if(!quote?.contains(label)&&!label.closest(`${POST_TEXT},${POST_NAME},[data-testid="card.wrapper"]`))return true;
    }
    return false;
  }
  const MODULE_HEADING=':is(h2,h3,[role="heading"],[data-testid="inlinePrompt"]):not(article *)';
  function isTimelineModule(row,article){
    if(row.querySelector(MODULE_HEADING))return true;
    if(article||row.querySelector('[role="progressbar"]'))return false;
    // A headed recommendation can span several non-post cells.
    for(let prev=row.previousElementSibling;prev?.matches(CELL)&&!prev.querySelector('article');prev=prev.previousElementSibling){
      if(prev.querySelector(MODULE_HEADING))return true;
    }
    return false;
  }

  let hasHeadlines=false,hasCountLinks=false;
  const filterCache=new WeakMap();
  const CARD_LINK='[data-testid="card.layoutLarge.media"] > a[rel][aria-label],[data-slot="xds-link-card"] a[rel][aria-label]';
  function updateHeadlines(row,enabled){
    const query=enabled||hasHeadlines?`${CARD_LINK},[data-xm-headline]`:'';
    if(!query)return;
    for(const link of row.querySelectorAll(query)){
      const title=enabled&&link.matches(CARD_LINK)&&link.getAttribute('aria-label').trim().match(/^\S+\.\S+\s+(.+)$/s)?.[1];
      if(title){mark(link,'headline',title);hasHeadlines=true;}else unmark(link,'headline');
      for(const overlay of link.children){
        if(title&&overlay.textContent.trim()===title&&!overlay.querySelector('img,video'))mark(overlay,'overlay-title');
        else unmark(overlay,'overlay-title');
      }
    }
  }
  const COUNT_LABEL=/^\d[\d.,\s]*[KMB萬万億亿]?\s*(quotes?|quote posts?|引用(?:貼文|帖子|ポスト)?|reposts?|retweets?|轉發|转发|转帖|リポスト|リツイート)$/i;
  const QUOTE_COUNT='[data-testid="quoteCount"],[data-slot="xds-quote-count"],[data-engagement-action="quote"]';
  const REPOST_COUNT='[data-testid="retweetCount"],[data-testid="repostCount"],[data-slot="xds-repost-count"]';
  const COUNT_NODES=`span,div[dir],div:has(>span + span),${QUOTE_COUNT},${REPOST_COUNT}`;
  function countRoute(node){
    const text=node.textContent.trim();
    if(!/^\d/.test(text)||node.closest(`a,button,[role="button"],[role="link"],${POST_TEXT},${POST_NAME},${QUOTE_FRAME},[data-testid="card.wrapper"]`))return '';
    const label=text.match(COUNT_LABEL)?.[1];
    if(label)return /^(?:quote|引用)/i.test(label)?'quotes':'retweets';
    if(node.matches(QUOTE_COUNT))return 'quotes';
    if(node.matches(REPOST_COUNT))return 'retweets';
    return '';
  }
  function hasQuotes(article,path){
    if([...article.querySelectorAll('a[href$="/quotes"]')].some(link=>xPath(link)===path+'/quotes'))return true;
    for(const node of article.querySelectorAll(COUNT_NODES)){
      if((node.matches(QUOTE_COUNT)||countRoute(node)==='quotes')&&/[1-9]/.test(node.textContent))return true;
    }
    return false;
  }
  function updateCountLinks(row,article,path){
    const stale=new Set(row.querySelectorAll('[data-xm-count-link]'));
    if(path)for(const node of article.querySelectorAll(COUNT_NODES)){
      const route=countRoute(node);
      if(!route||[...node.children].some(child=>countRoute(child)))continue;
      let link=node.nextElementSibling;
      if(!link?.hasAttribute('data-xm-count-link')){
        link=document.createElement('a');mark(link,'count-link');node.after(link);hasCountLinks=true;
      }
      const href=`${path}/${route}`;
      if(link.getAttribute('href')!==href)link.setAttribute('href',href);
      if(link.textContent!==node.textContent)link.textContent=node.textContent;
      mark(node,'plain-count');stale.delete(link);
    }
    for(const link of stale){unmark(link.previousElementSibling,'plain-count');link.remove();}
  }

  let filtering=false;
  function filterTimeline(primary,cells){
    const feed=location.pathname==='/'||/^\/(?:home|i\/lists\/\d+)\/?$/.test(location.pathname);
    const focus=location.pathname.match(/\/status\/(\d+)(?:\/|$)/)?.[1];
    const types=settings.enabled&&feed&&(settings.hideReposts||settings.hideReplies||settings.hideQuotes||settings.hideTimelineModules||settings.hidePaidPartnerships||settings.hideAIGenerated);
    const keywords=settings.enabled&&keywordRules.length,muted=settings.enabled&&settings.muteQuotes&&settings.mutedQuotes.length;
    const headlines=settings.enabled&&settings.linkHeadlines,counts=settings.enabled&&settings.linkPostCounts&&focus;
    const active=!!(types||keywords||muted||headlines||counts);
    if(!active&&!filtering)return;
    if(!cells){
      filtering=active;
      cells=primary.querySelectorAll(`${CELL},li[data-index]:not(:has(${CELL}),${CELL} *,article *),article:not(${CELL} *,li[data-index] *,article *)`);
    }
    const configKey=`${types?1:0}${settings.hideQuotes?1:0}${settings.hideReposts?1:0}${settings.hideReplies?1:0}${settings.hidePaidPartnerships?1:0}${settings.hideAIGenerated?1:0}|${muted?settings.mutedQuotes.length:0}|${focus||''}`;
    const changes=[];
    for(const row of cells){
      const article=row.matches('article')?row:row.querySelector('article');
      const needPath=article&&(keywords||muted||counts||types);
      const path=needPath?postPath(article):'';
      const focused=focus&&(!path||path.endsWith('/'+focus));
      let hidden=false;
      if(types&&settings.hideTimelineModules&&isTimelineModule(row,article)){
        hidden=true;
      }else if(article&&(muted||types)){
        const textLen=article.textContent.length;
        const cached=path?filterCache.get(article):null;
        if(cached&&cached.path===path&&cached.config===configKey&&cached.textLen===textLen&&cached.mutedQuotes===settings.mutedQuotes){
          hidden=cached.hidden;
        }else{
          const quote=(muted||types&&(settings.hideQuotes||settings.hidePaidPartnerships||settings.hideAIGenerated))?article.querySelector(QUOTE):null;
          hidden=!!(muted&&!focused&&quote&&mutedQuote(quote)||types&&(
            settings.hideQuotes&&quote||settings.hideReposts&&isRepost(article)||settings.hideReplies&&isReply(article)||
            (settings.hidePaidPartnerships||settings.hideAIGenerated)&&filteredLabel(article,quote)
          ));
          if(path)filterCache.set(article,{path,config:configKey,textLen,mutedQuotes:settings.mutedQuotes,hidden});
        }
      }
      const match=keywords&&article&&!focused&&!hidden?keywordMatch(article,path):null;
      changes.push({row,article,hidden,match,countPath:counts&&focused&&path});
    }
    for(const {row,article,hidden,match,countPath} of changes){
      if(hidden)mark(row,'filtered');else unmark(row,'filtered');
      if(match||row.hasAttribute('data-xm-collapsed'))showKeywordRow(row,article,match);
      if(headlines||hasHeadlines)updateHeadlines(row,headlines);
      if(countPath||hasCountLinks&&row.querySelector('[data-xm-count-link]'))updateCountLinks(row,article,countPath);
    }
    if(!headlines&&!cells)hasHeadlines=false;
    if(!counts&&!cells)hasCountLinks=false;
  }
  function mark(element,name,value='') { if(element&&element.getAttribute(`data-xm-${name}`)!==value)element.setAttribute(`data-xm-${name}`,value); }
  function unmark(element,name) { if(element?.hasAttribute(`data-xm-${name}`))element.removeAttribute(`data-xm-${name}`); }
  function syncMarks(previous,next,name){
    for(const element of previous)if(!next.has(element))unmark(element,name);
    for(const element of next)mark(element,name);
    return next;
  }
  function setSingleMark(previous,next,name){
    if(previous&&previous!==next)unmark(previous,name);
    if(next)mark(next,name);
    return next||null;
  }
  let paths=new Set(),surfaces=new Set(),dividers=new Set(),postRows=new Set(),adRows=new Set(),headers=new Set(),homeTabs=new Set(),composers=new Set(),composerToolbars=new Set(),feeds=new Set(),columnWraps=new Set(),promptRoots=new Set(),promptBoxes=new Set();
  let suggestions=new Set(),groks=new Set(),grokDocks=new Set(),grokActions=new Set(),chatDocks=new Set(),premiumUpsells=new Set(),navStacks=new Set();
  let searchHosts=new Set(),searchPaths=new Set(),searchLists=new Set(),searchSpacers=new Set(),searchBoxes=new Set(),searchAncestors=new Set(),searchFillSet=new Set(),searchMarkSet=new Set();
  let pageGlasses=new Set(),utilityPaths=new Set();
  let markedPrimary=null,markedNav=null,markedSidebar=null,markedTabbar=null,markedNavPanel=null,markedSidebarSurface=null,markedGrid=null,markedShell=null,markedOldMain=null,markedOldShell=null,markedOldHeader=null,markedOldColumns=null,hasEdgeAlign=false;
  const healthState=createHealthState();
  let stickyCache=new WeakMap(),postRowCache=new WeakMap(),sidebarPanels=new WeakMap(),navPanels=new WeakMap(),postInkCache=new WeakMap(),columnWrapCache=new WeakMap();
  function invalidateLayoutCaches(){stickyCache=new WeakMap();navPanels=new WeakMap();columnWrapCache=new WeakMap();}
  let wallpaperSampleCache=null;
  let chatRoot=null,chatObserver=null,chatStyle=null,chatProbe=0;
  let lastRoute='',lastFullRefresh=0;
  let originalTitle='',cleanTitle='';
  let activeNav=null,activeNavPanel=null,navPointerInside=false,navHoverReady=false,navHoverTimer=0,navHeldByMenu=false;
  let navInstantFrame=0,navSnapRail=null;
  /* Motion Prompt #050 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#050 */
  const NAV_EXPAND_EASE='cubic-bezier(.333333,1,.666667,1)';
  const NAV_COLLAPSE_EASE='linear(0.000000,0.000122,0.000977,0.003296,0.007812,0.015259,0.026367,0.041870,0.062500,0.088989,0.122070,0.162476,0.210938,0.268188,0.334961,0.411987,0.500000,0.588013,0.665039,0.731812,0.789062,0.837524,0.877930,0.911011,0.937500,0.958130,0.973633,0.984741,0.992188,0.996704,0.999023,0.999878,1.000000)';
  let navAnim=null,navAnimId=0;
  let navSlideEl=null,navSlideCard=null,navSlideBg=null,navSlideKey='',navSlideBgTainted=false;
  let navShadowEl=null,navViewportEl=null,navMaskEl=null,navBodyEl=null,navGlassAnchor=null,navGlassEdge=null,navEdgeRestAnims=[],navEdgeRestKey='';
  const NAV_OWN_CLS=el=>el===navSlideEl||el===navShadowEl||el===navViewportEl||el.classList?.contains('lg-surface');
  function finiteRadius(value,fallback){const n=Number(value);return Number.isFinite(n)?Math.max(0,n):fallback;}
  function navExpandedWidth(){return settings.navAlignLeft?256:(parseFloat(root.style.getPropertyValue('--xm-nav-expand-w'))||256);}
  function navSlideGeometry(){
    const expandingW=navExpandedWidth();
    const cardW=Math.max(56,expandingW-16);
    const delta=Math.max(0,expandingW-72);
    const rtl=getComputedStyle(root).direction==='rtl';
    const outward=!settings.navAlignLeft&&!root.hasAttribute('data-xm-nav-inward');
    const slideSign=(rtl===outward)?-1:1;
    const collapsedX=slideSign*delta;
    const anchor=slideSign>0?'right':'left';
    const navR=finiteRadius(settings.navRadius,24);
    const cardR=Math.min(28,navR);
    return {expandingW,cardW,delta,rtl,outward,slideSign,collapsedX,anchor,navR,cardR};
  }
  function clearNavEdgeRestTrack(){
    if(navEdgeRestAnims.length){for(const a of navEdgeRestAnims)a.cancel();navEdgeRestAnims=[];}
    navEdgeRestKey='';
  }
  function syncNavEdgeRestTrack(panel){
    if(navAnim)return;
    if(!panel?.isConnected||panel.getAttribute('data-xm-nav-dual')!=='true'||!navGlassEdge?.isConnected){clearNavEdgeRestTrack();return;}
    const expanded=panel.getAttribute('data-xm-panel-open')==='true';
    if(expanded){clearNavEdgeRestTrack();return;}
    const tracks=[...navGlassEdge.querySelectorAll('.lg-cg__track')];
    if(!tracks.length){clearNavEdgeRestTrack();return;}
    const {collapsedX}=navSlideGeometry();
    const tx=-collapsedX;
    const key=`${tx}|${tracks.length}`;
    if(key===navEdgeRestKey&&navEdgeRestAnims.length===tracks.length&&navEdgeRestAnims.every((a,i)=>a.effect?.target===tracks[i]))return;
    clearNavEdgeRestTrack();
    if(typeof tracks[0].animate!=='function')return;
    const opts={duration:1,fill:'both',composite:'add'};
    for(const track of tracks)navEdgeRestAnims.push(track.animate([{transform:`translate3d(${tx}px,0,0)`}],opts));
    navEdgeRestKey=key;
  }
  function removeNavDualHosts(panel){
    clearNavEdgeRestTrack();
    if(navShadowEl?.isConnected)navShadowEl.remove();
    if(navViewportEl?.isConnected)navViewportEl.remove();
    if(panel){
      unmark(panel,'nav-dual');
      unmark(panel,'nav-dual-ready');
      for(const prop of ['--xm-nav-shadow-w','--xm-nav-shadow-scale','--xm-nav-edge-x','--xm-nav-body-x','--xm-nav-card-r','--xm-nav-open-r']){
        if(panel.style?.getPropertyValue?.(prop))panel.style.removeProperty(prop);
      }
    }
  }
  function navDualEligible(panel){
    if(!settings.enabled||!settings.floatingSidebars||settings.sidebarMode!=='liquid'||!shownBackground()||!panel?.isConnected||!compactNavigation())return false;
    if(navExpandedWidth()-72<1)return false;
    const state=typeof sidebarStates!=='undefined'?sidebarStates.get('nav'):null;
    return !state||state.renderer==='off'||(state.renderer==='webgl'&&state.engine==='composite');
  }
  function syncNavDualHosts(panel){
    if(!panel?.isConnected||!settings.enabled||!settings.floatingSidebars||!compactNavigation()){
      removeNavDualHosts(panel);
      return null;
    }
    const geo=navSlideGeometry();
    mark(panel,'panel-anchor',geo.anchor);
    if(!navDualEligible(panel)){
      removeNavDualHosts(panel);
      return null;
    }
    if(!navShadowEl){navShadowEl=document.createElement('div');navShadowEl.className='xm-nav-shadow';navShadowEl.setAttribute('aria-hidden','true');}
    if(!navViewportEl){
      navViewportEl=document.createElement('div');navViewportEl.className='xm-nav-viewport';navViewportEl.setAttribute('aria-hidden','true');
      navMaskEl=document.createElement('div');navMaskEl.className='xm-nav-mask';
      navBodyEl=document.createElement('div');navBodyEl.className='xm-nav-body';
      navGlassAnchor=document.createElement('div');navGlassAnchor.className='xm-nav-glass-anchor';
      navGlassEdge=document.createElement('div');navGlassEdge.className='xm-nav-glass-edge';
      navBodyEl.append(navGlassAnchor);navMaskEl.append(navBodyEl);navViewportEl.append(navMaskEl,navGlassEdge);
    }
    for(const hostEl of [navShadowEl,navViewportEl])if(hostEl.parentElement!==panel)panel.append(hostEl);
    mark(panel,'nav-dual','true');
    const vars={
      '--xm-nav-shadow-w':`${geo.cardW}px`,
      '--xm-nav-shadow-scale':String(56/geo.cardW),
      '--xm-nav-edge-x':`${geo.collapsedX}px`,
      '--xm-nav-body-x':`${-geo.collapsedX}px`,
      '--xm-nav-card-r':`${geo.cardR}px`,
      '--xm-nav-open-r':`${geo.navR}px`,
    };
    for(const [k,v] of Object.entries(vars))if(panel.style.getPropertyValue(k)!==v)panel.style.setProperty(k,v);
    syncNavEdgeRestTrack(panel);
    return {anchor:navGlassAnchor,edge:navGlassEdge};
  }
  // Menus opened from the sidebar (More, the account switcher) render outside it, in X's layers.
  const NAV_MENU='#layers :is([role="menu"],[data-testid="Dropdown"],[data-testid="sheetDialog"],[data-testid="HoverCard"]:has([role="menuitem"])),[data-slot="xds-menu-content"]';
  const boundNavs=new WeakSet();
  // Without the floating rail, X lays the navigation out itself: it folds below 1265px and never opens on hover.
  function previewViewportWidth(){
    const {leftInset,rightInset}=editorInsets();
    return Math.max(0,(document.documentElement.clientWidth||innerWidth)-leftInset-rightInset);
  }
  function compactNavigation(){
    if(!settings.enabled)return false;
    const width=previewViewportWidth();
    if(!settings.floatingSidebars)return width<1265;
    return settings.navLabels!=='always'||settings.autoCollapseNav&&width<Math.max(1280,settings.width+256+(settings.hideSidebar?0:380));
  }
  function liveNavGlassBox(panel){
    if(settings.sidebarMode!=='liquid'||sidebarStates.get('nav')?.renderer!=='webgl')return null;
    const surf=panel?.querySelector(':scope > .lg-surface');
    if(!surf)return null;
    const box=[...surf.children].find(c=>c.tagName==='DIV'&&c.querySelector(':scope > svg.lg-defs'))||null;
    if(box&&box.style.visibility!=='hidden')return box;
    const canvas=surf.querySelector(':scope > canvas.lg-refract__canvas');
    return canvas&&canvas.style.opacity!=='0'?canvas:null;
  }
  function ensureNavSlide(){
    if(!navSlideEl){
      navSlideEl=document.createElement('div');navSlideEl.className='xm-nav-slide';navSlideEl.setAttribute('aria-hidden','true');
      navSlideCard=document.createElement('div');navSlideCard.className='xm-nav-slide-card';
      navSlideBg=document.createElement('canvas');navSlideBg.className='xm-nav-slide-bg';
      navSlideCard.append(navSlideBg);navSlideEl.append(navSlideCard);
    }
    return navSlideEl;
  }
  function paintNavSlideBg(cardLeft,cardTop,cardW,cardH,wpRect){
    const reduced=typeof matchMedia==='function'&&((!settings.ignoreReducedTransparency&&matchMedia('(prefers-reduced-transparency: reduce)').matches)||matchMedia('(forced-colors: active)').matches);
    if(reduced||settings.sidebarMode==='solid'||!shownBackground()||!navImage?.complete||!(navImage.naturalWidth>0)||!(cardW>0)||!(cardH>0)||!(wpRect.width>0)||!(wpRect.height>0)){
      navSlideBg.style.display='none';return false;
    }
    const blur=finiteRadius(settings.sidebarBlur,0);
    const key=[navImageSource,Math.round(wpRect.left),Math.round(wpRect.top),Math.round(wpRect.width),Math.round(wpRect.height),Math.round(cardLeft),Math.round(cardTop),Math.round(cardW),Math.round(cardH),settings.backgroundFit,settings.backgroundPosition,settings.backgroundDim,blur,themeRGB.join(',')].join('|');
    if(key!==navSlideKey){
      navSlideKey=key;navSlideBgTainted=false;
      const scale=blur>0?0.25:0.5,cw=Math.max(1,Math.round(cardW*scale)),ch=Math.max(1,Math.round(cardH*scale));
      const pad=blur>0?Math.ceil(blur*scale*2):0;
      try{
        navSlideBg.width=cw;navSlideBg.height=ch;
        const ctx=navSlideBg.getContext('2d');
        const tmp=document.createElement('canvas');tmp.width=cw+pad*2;tmp.height=ch+pad*2;
        const tctx=tmp.getContext('2d');
        const wpW=wpRect.width,wpH=wpRect.height;
        const size=settings.backgroundFit==='repeat'?1:settings.backgroundFit==='contain'?Math.min(wpW/navImage.naturalWidth,wpH/navImage.naturalHeight):Math.max(wpW/navImage.naturalWidth,wpH/navImage.naturalHeight);
        const iw=navImage.naturalWidth*size,ih=navImage.naturalHeight*size;
        const ix=(wpW-iw)/2,iy=settings.backgroundPosition==='top'?0:settings.backgroundPosition==='bottom'?wpH-ih:(wpH-ih)/2;
        const dx=cardLeft-wpRect.left,dy=cardTop-wpRect.top,dim=1-settings.backgroundDim/100;
        tctx.fillStyle=`rgb(${themeRGB.join(' ')})`;tctx.fillRect(0,0,tmp.width,tmp.height);
        tctx.filter=blur>0?`brightness(${dim}) blur(${blur*scale}px) saturate(1.2)`:`brightness(${dim}) saturate(1.2)`;
        tctx.save();tctx.translate(pad-dx*scale,pad-dy*scale);
        if(settings.backgroundFit==='repeat'){
          tctx.scale(scale,scale);tctx.translate(ix,iy);
          tctx.fillStyle=tctx.createPattern(navImage,'repeat');
          tctx.fillRect(-ix-wpW,-iy-wpH,wpW*3,wpH*3);
        }else tctx.drawImage(navImage,ix*scale,iy*scale,iw*scale,ih*scale);
        tctx.restore();
        ctx.clearRect(0,0,cw,ch);ctx.drawImage(tmp,pad,pad,cw,ch,0,0,cw,ch);
      }catch{navSlideBgTainted=true;}
    }
    navSlideBg.style.width=`${cardW}px`;navSlideBg.style.height=`${cardH}px`;
    navSlideBg.style.display=navSlideBgTainted?'none':'block';
    return !navSlideBgTainted;
  }
  function liveNavOpen(anim){
    const p=anim?.mainAnim?.effect?.getComputedTiming?.().progress;
    return Number.isFinite(p)?Math.max(0,Math.min(1,anim.fromOpen+(anim.toOpen-anim.fromOpen)*p)):anim.toOpen;
  }
  function removeNavSlide(){
    if(!navSlideEl)return;
    navSlideCard.style.transform='';navSlideBg.style.transform='';
    if(navSlideEl.isConnected)navSlideEl.remove();
  }
  function setNavAnimState(panel,on,anchor=''){
    if(panel){
      if(on){mark(panel,'panel-anim','true');if(anchor)mark(panel,'panel-anchor',anchor);}
      else{unmark(panel,'panel-anim');if(panel.getAttribute('data-xm-nav-dual')!=='true')unmark(panel,'panel-anchor');}
      const rail=panel.parentElement;
      if(rail?.hasAttribute('data-xm-nav-rail'))mark(rail,'rail-open',String(on||root.dataset.xmNavExpanded==='true'));
    }
    if(on)root.dataset.xmNavAnimating='true';else delete root.dataset.xmNavAnimating;
    const cursor=document.querySelector('.lg-cursor');
    if(cursor){if(on)cursor.setAttribute('data-xm-nav-anim','true');else cursor.removeAttribute('data-xm-nav-anim');}
  }
  function stopNavAnimation(){
    navAnimId++;
    const prevPanel=navAnim?.panel||activeNavPanel||markedNavPanel;
    if(navAnim){for(const a of navAnim.anims)a.cancel();navAnim=null;}
    setNavAnimState(prevPanel,false);
    removeNavSlide();
    syncNavEdgeRestTrack(prevPanel);
  }
  function animateNavPanel(panel,expanding){
    const geo=navSlideGeometry();
    const {expandingW,cardW,delta,rtl,outward,slideSign,collapsedX,anchor,navR}=geo;
    if(delta<1){stopNavAnimation();magneticCursor?.update();return;}
    const fromOpen=navAnim&&navAnim.panel===panel?liveNavOpen(navAnim):(expanding?0:1);
    const toOpen=expanding?1:0;
    const dualActive=panel.getAttribute('data-xm-nav-dual')==='true';
    const anchorSurf=dualActive?navGlassAnchor?.querySelector(':scope > .lg-surface'):null;
    const edgeSurf=dualActive?navGlassEdge?.querySelector(':scope > .lg-surface'):null;
    const glassBox=dualActive?null:liveNavGlassBox(panel);
    const id=++navAnimId;
    if(navAnim){for(const a of navAnim.anims)a.cancel();navAnim=null;}
    const dist=Math.abs(toOpen-fromOpen);
    const duration=Math.max(90,Math.round((expanding?380:350)*(dist||1)));
    const opts={duration,easing:expanding?NAV_EXPAND_EASE:NAV_COLLAPSE_EASE,fill:'both'};
    const x0=collapsedX*(1-fromOpen),x1=collapsedX*(1-toOpen);
    const anims=[];
    let mainAnim=null;
    if(anchorSurf&&edgeSurf&&navMaskEl&&navBodyEl){
      // Pure GPU transform-only dual-half Liquid Glass: mask + edge cap slide together on the exact same compositor tick, zero clip-path animation, zero gap.
      clearNavEdgeRestTrack();
      removeNavSlide();
      setNavAnimState(panel,true,anchor);
      mainAnim=navMaskEl.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts);
      anims.push(mainAnim);
      anims.push(navBodyEl.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],opts));
      anims.push(edgeSurf.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts));
      const trackOpts={...opts,composite:'add'};
      for(const track of edgeSurf.querySelectorAll('.lg-cg__track')){
        anims.push(track.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],trackOpts));
      }
      if(navShadowEl?.isConnected){
        const s0=(56+delta*fromOpen)/cardW,s1=(56+delta*toOpen)/cardW;
        anims.push(navShadowEl.animate([{transform:`scaleX(${s0})`},{transform:`scaleX(${s1})`}],opts));
      }
      // The collapsed card caps its radius at 28px; ease the rim and clip toward it instead of snapping when the slide ends.
      if(geo.cardR!==navR){
        const r0=`${geo.cardR+(navR-geo.cardR)*fromOpen}px`,r1=`${geo.cardR+(navR-geo.cardR)*toOpen}px`;
        if(navViewportEl?.isConnected)anims.push(navViewportEl.animate([{borderRadius:r0},{borderRadius:r1}],opts));
        for(const surf of [anchorSurf,edgeSurf]){
          try{anims.push(surf.animate([{borderRadius:r0},{borderRadius:r1}],{...opts,pseudoElement:'::after'}));}catch{}
        }
      }
    }else if(glassBox){
      removeNavSlide();
      setNavAnimState(panel,true,anchor);
      mainAnim=glassBox.animate([{translate:`${x0}px 0`},{translate:`${x1}px 0`}],opts);
      anims.push(mainAnim);
      const trackOpts={...opts,composite:'add'};
      for(const track of glassBox.querySelectorAll('.lg-cg__track')){
        anims.push(track.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],trackOpts));
      }
    }else{
      const panelRect=panel.getBoundingClientRect(),wpRect=wallpaper.getBoundingClientRect();
      const expandedLeft=(navAnim||!expanding)?panelRect.left:(slideSign>0?panelRect.right-expandingW:panelRect.left);
      const slideCardH=Math.max(1,panelRect.height-16);
      const cardLeft=expandedLeft+8,cardTop=panelRect.top+8;
      ensureNavSlide();
      navSlideCard.style.transform='';navSlideBg.style.transform='';
      const hasBg=paintNavSlideBg(cardLeft,cardTop,cardW,slideCardH,wpRect);
      if(navSlideEl.parentElement!==panel)panel.append(navSlideEl);
      setNavAnimState(panel,true,anchor);
      mainAnim=navSlideCard.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts);
      anims.push(mainAnim);
      if(hasBg)anims.push(navSlideBg.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],opts));
    }
    const clipAt=o=>{const c=Math.max(0,delta*(1-o));return rtl?`inset(0 0 0 ${c}px)`:`inset(0 ${c}px 0 0)`;};
    for(const child of panel.children){
      if(NAV_OWN_CLS(child))continue;
      if(outward)anims.push(child.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts));
      else anims.push(child.animate([{clipPath:clipAt(fromOpen)},{clipPath:clipAt(toOpen)}],opts));
    }
    const labelOp=o=>Math.max(0,Math.min(1,(o-0.15)/0.85));
    const op0=labelOp(fromOpen),op1=labelOp(toOpen);
    for(const el of panel.querySelectorAll('[data-xm-nav-label],[data-xm-account-detail],[data-xm-post-button]>*')){
      anims.push(el.animate([{opacity:op0},{opacity:op1}],opts));
    }
    const itemR=finiteRadius(settings.itemRadius,12);
    const pillClip=(d,o,r)=>{const c=Math.max(0,d*(1-o));return rtl?`inset(0 0 0 ${c}px round ${r}px)`:`inset(0 ${c}px 0 0 round ${r}px)`;};
    for(const [sel,rad] of [['[data-xm-post-button]',Math.min(24,itemR*2)],['[data-xm-nav-account]',itemR]]){
      const btn=panel.querySelector(sel);
      if(!btn)continue;
      anims.push(btn.animate([{clipPath:pillClip(delta,fromOpen,rad)},{clipPath:pillClip(delta,toOpen,rad)}],opts));
      if(sel==='[data-xm-post-button]'&&btn.getAttribute('data-xm-post-icon-only')==='true'){
        try{anims.push(btn.animate([{opacity:op0},{opacity:op1}],{...opts,pseudoElement:'::after'}));}catch{}
      }
    }
    // Smoothly expand/collapse highlighted nav item pills (active/hovered) with rounded corners instead of flat edge slicing.
    const itemPills=[...panel.querySelectorAll('[data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child')];
    const itemDeltas=itemPills.map(el=>Math.max(0,(el.offsetWidth||0)-48));
    for(let i=0;i<itemPills.length;i++){
      if(itemDeltas[i]>1)anims.push(itemPills[i].animate([{clipPath:pillClip(itemDeltas[i],fromOpen,itemR)},{clipPath:pillClip(itemDeltas[i],toOpen,itemR)}],opts));
    }
    magneticCursor?.update();
    navAnim={id,panel,fromOpen,toOpen,mainAnim,anims};
    mainAnim.onfinish=()=>{
      if(id!==navAnimId)return;
      for(const a of anims)a.cancel();
      navAnim=null;
      setNavAnimState(panel,false);
      removeNavSlide();
      syncNavEdgeRestTrack(panel);
      magneticCursor?.update();
    };
  }
  function clearNavInstant(){
    cancelAnimationFrame(navInstantFrame);navInstantFrame=0;
    delete root.dataset.xmNavInstant;
    unmark(navSnapRail,'nav-snap');navSnapRail=null;
  }
  function snapNavInstant(exiting=false){
    if(!exiting&&(!settings.enabled||!settings.floatingSidebars))return;
    if(navAnim||navSlideEl?.isConnected)stopNavAnimation();
    root.dataset.xmNavInstant='true';
    if(exiting){
      const rail=document.querySelector('[data-xm-nav-rail]');
      if(navSnapRail&&navSnapRail!==rail)unmark(navSnapRail,'nav-snap');
      navSnapRail=rail;mark(navSnapRail,'nav-snap');
    }
    cancelAnimationFrame(navInstantFrame);
    navInstantFrame=requestAnimationFrame(()=>{navInstantFrame=requestAnimationFrame(clearNavInstant);});
  }
  function updateLauncherState(nav){
    // The sidebar stays expanded while a menu it opened is showing, and folds once that menu closes.
    if(navHeldByMenu&&!document.querySelector(NAV_MENU)){navHeldByMenu=false;navHoverReady=navPointerInside;}
    const compact=compactNavigation(),previous=root.dataset.xmNavCompact,prevExpanded=root.dataset.xmNavExpanded;
    if(previous!==String(compact)){
      clearTimeout(navHoverTimer);navHoverTimer=0;navHoverReady=navHeldByMenu=false;
      stopNavAnimation();
      snapNavInstant();
    }
    const keyboard=!!nav?.querySelector(':focus-visible')||(launcherShadow.activeElement===launcherBtn&&launcherBtn.matches(':focus-visible'));
    const expanded=!compact||settings.floatingSidebars&&settings.navLabels!=='hidden'&&(navHoverReady||keyboard);
    root.dataset.xmNavCompact=String(compact);root.dataset.xmNavExpanded=String(expanded);
    launcherHost.dataset.labels=settings.enabled?(compact?(settings.navLabels==='hidden'?'hidden':'hover'):settings.navLabels):'always';
    launcherHost.toggleAttribute('data-nav-expanded',expanded);
    const panel=activeNavPanel||markedNavPanel;
    if(panel){
      mark(panel,'panel-open',String(expanded));
      if(panel.parentElement?.hasAttribute('data-xm-nav-rail'))mark(panel.parentElement,'rail-open',String(expanded||!!navAnim));
    }
    if(!compact||!settings.floatingSidebars){
      if(navAnim||navSlideEl?.isConnected)stopNavAnimation();
    }else if(previous==='true'&&prevExpanded!==undefined&&prevExpanded!==String(expanded)){
      const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(root.dataset.xmNavInstant==='true'||reduced||!panel?.isConnected||typeof panel.animate!=='function'){
        stopNavAnimation();
        magneticCursor?.update();
      }else animateNavPanel(panel,expanded);
    }else syncNavEdgeRestTrack(panel);
  }
  function navigationPointer(inside){
    if(inside===navPointerInside)return;
    navPointerInside=inside;clearTimeout(navHoverTimer);navHoverTimer=0;
    if(!inside){
      if(navHoverReady&&document.querySelector(NAV_MENU)){navHeldByMenu=true;return;}
      navHoverReady=false;updateLauncherState(activeNav);return;
    }
    navHeldByMenu=false;
    if((root.dataset.xmNavExpanded==='true'||navAnim)&&settings.navLabels!=='hidden'){navHoverReady=true;updateLauncherState(activeNav);return;}
    navHoverTimer=setTimeout(()=>{navHoverTimer=0;if(navPointerInside&&settings.navLabels!=='hidden'){navHoverReady=true;updateLauncherState(activeNav);}},240);
  }
  function bindNavigation(nav){
    const panel=document.querySelector('[data-xm-nav-panel]')||nav;
    if(activeNavPanel!==panel){clearTimeout(navHoverTimer);navHoverTimer=0;navPointerInside=navHoverReady=false;stopNavAnimation();}
    activeNav=nav;activeNavPanel=panel;
    for(const previous of document.querySelectorAll('[data-xm-nav-rail]'))if(previous!==panel?.parentElement){unmark(previous,'nav-rail');unmark(previous,'rail-open');}
    mark(panel?.parentElement,'nav-rail');
    for(const target of new Set([panel,nav]))if(target&&!boundNavs.has(target)){
      boundNavs.add(target);
      target.addEventListener('mouseenter',()=>navigationPointer(true));
      target.addEventListener('mouseleave',event=>{if(event.relatedTarget instanceof Node&&activeNavPanel?.contains(event.relatedTarget))return;navigationPointer(false);});
      for(const event of ['focusin','focusout'])target.addEventListener(event,()=>queueMicrotask(()=>{updateLauncherState(activeNav);}));
    }
    updateLauncherState(nav);
  }
  for(const event of ['focus','blur'])launcherBtn.addEventListener(event,()=>queueMicrotask(()=>updateLauncherState(activeNav)));
  function xPath(element){
    const href=element.getAttribute('href');if(!href)return '';
    if(href.charCodeAt(0)===47&&href.charCodeAt(1)!==47){
      const cut=href.search(/[?#]/);
      const path=cut<0?href:href.slice(0,cut);
      return path.length>1?path.replace(/\/+$/,'')||'/':'/';
    }
    try{const url=new URL(href,location.origin);return url.origin===location.origin||['x.com','www.x.com','twitter.com','www.twitter.com'].includes(url.hostname)?url.pathname.replace(/\/+$/,'')||'/':'';}catch{return '';}
  }
  function ownsPostContent(article,element){
    if(element.closest('article')!==article)return false;
    const quote=element.closest(QUOTE_FRAME);
    return !quote||!article.contains(quote);
  }
  const ACTION_BAR_MARKER='[data-engagement-action],[data-testid="reply"],[data-testid="retweet"],[data-testid="unretweet"],[data-testid="like"],[data-testid="unlike"]';
  const ACTION_BAR_FALLBACK='[data-testid="bookmark"],[data-testid="removeBookmark"],[data-testid="share"],a[href$="/analytics"]';
  function findPostActionBar(article){
    if(!article)return null;
    const hasOwn=(root,sel)=>[...root.querySelectorAll(sel)].some(el=>ownsPostContent(article,el));
    const groups=[...article.querySelectorAll('[role="group"]')].filter(group=>ownsPostContent(article,group)&&!group.querySelector('[role="slider"]'));
    const marked=groups.find(group=>hasOwn(group,ACTION_BAR_MARKER));
    if(marked)return marked;
    // XDS omits role="group" on zero-engagement action bars (0 replies/reposts/likes).
    const anchor=[...article.querySelectorAll(ACTION_BAR_MARKER)].find(el=>ownsPostContent(article,el));
    if(anchor){
      for(let bar=anchor.parentElement;bar&&bar!==article;bar=bar.parentElement){
        if(!ownsPostContent(article,bar)||bar.querySelector('[role="slider"]')||bar.querySelector(POST_TEXT))continue;
        if(bar.children.length>=2&&[...bar.querySelectorAll('button,[role="button"],a')].filter(el=>ownsPostContent(article,el)).length>=2)return bar;
      }
    }
    return groups.find(group=>hasOwn(group,ACTION_BAR_FALLBACK))||null;
  }
  const SHARE_MENU='[role="menu"],[data-slot="xds-menu-content"]';
  const LOGO_ICON='svg[data-icon="icon-logo-x"],use[href$="icon-logo-x"]';
  const COPY_LINK=/^(copy (?:post )?link|copy link to (?:post|tweet)|複製(?:貼文)?連[結接]|复制(?:帖子)?链接|リンクをコピー|ポストのリンクをコピー)$/i;
  const SHARE_TRIGGER='[data-testid="share"],[data-engagement-action="share"]';
  let shareCopy=null;
  function updateShareMenu(){
    const trigger=settings.enabled&&(settings.fixupCopy||settings.muteQuotes)?[...document.querySelectorAll('article [aria-expanded="true"][aria-haspopup="menu"]')].find(button=>
      button.closest(SHARE_TRIGGER)||button.querySelector(SHARE_TRIGGER)||/^(share(?: post| tweet)?|分享(?:貼文|推文|帖子)?|(?:ポスト|ツイート)を共有)$/i.test(button.getAttribute('aria-label')||'')
    ):null;
    const article=trigger?.closest('article');
    const own=article&&ownsPostContent(article,trigger);
    const path=own&&postPath(article);
    const id=path&&path.split('/').pop();
    const mute=id&&settings.muteQuotes&&!settings.mutedQuotes.some(post=>post.id===id)&&hasQuotes(article,path);
    const copyPath=own&&settings.fixupCopy&&(path||[...article.querySelectorAll('a[href*="/status/"]')].find(link=>ownsPostContent(article,link)&&POST_PATH.test(xPath(link)))?.pathname);
    const url=copyPath&&`https://fixupx.com${copyPath.replace(/^\/i\/web\//i,'/i/')}`;
    const controlled=trigger&&document.getElementById(trigger.getAttribute('aria-controls'));
    const native=(url||mute)&&[...(controlled||document).querySelectorAll('[role="menuitem"]')].find(item=>{
      if(item.matches('[data-xm-fixup-row],[data-xm-mute-row]')||!item.closest(SHARE_MENU)?.getClientRects().length)return false;
      if(item!==shareCopy?.native&&!item.getClientRects().length)return false;
      return item.matches('[data-testid="copyLink"]')||COPY_LINK.test(item.getAttribute('aria-label')||'')||COPY_LINK.test(item.textContent.trim());
    });
    if(shareCopy&&shareCopy.native===native&&shareCopy.url===url&&shareCopy.muteId===(mute&&id)&&shareCopy.rows.every(row=>row.isConnected))return;
    if(shareCopy){
      unmark(shareCopy.native,'share-native');
      shareCopy.menu.removeEventListener('keydown',shareArrow,true);
      for(const row of shareCopy.rows)row.remove();
      shareCopy=null;
    }
    if(!native)return;
    const rows=[],menu=native.closest(SHARE_MENU);
    if(url){
      const {row,label}=shareRow(native,'fixup-row',typeof t==='function'?t('copyFixup'):'複製 FixupX 連結',async()=>{
        try{
          await navigator.clipboard.writeText(url);
          label.textContent='已複製連結';
          setTimeout(()=>closeShareMenu(row,trigger),450);
        }catch{
          label.textContent='複製失敗，點擊重試';
          unmark(native,'share-native');
        }
      });
      rows.push(row);mark(native,'share-native');
    }
    if(mute){
      const {row,label}=shareRow(native,'mute-row',typeof t==='function'?t('muteQuotesMenu'):'不看引用這則貼文的貼文',()=>{
        if(!settings.enabled||!settings.muteQuotes||path!==postPath(article))return;
        const author=path.split('/')[1],time=[...article.querySelectorAll('time[datetime]')].find(t=>t.closest('a')&&xPath(t.closest('a'))===path)?.dateTime||'';
        if(commit({...settings,mutedQuotes:[...settings.mutedQuotes,{id,author,time}]}))closeShareMenu(native,trigger);
        else label.textContent='儲存失敗，請重試';
      });
      const svg=row.querySelector('svg');
      if(svg){svg.setAttribute('viewBox','0 0 24 24');svg.innerHTML='<path d="M3 3l18 18M5 10H3v4h3l5 4v-4m0-6V6L9 8m7 0q3 3 2 6m1-9q5 5 2 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';}
      rows.push(row);
    }
    native.after(...rows);
    menu.addEventListener('keydown',shareArrow,true);
    shareCopy={rows,native,menu,url,muteId:mute&&id};
  }
  function shareRow(native,name,title,action){
    const row=native.cloneNode(true);
    for(const element of [row,...row.querySelectorAll('[id]')])element.removeAttribute('id');
    for(const attribute of ['data-testid','href','aria-label','aria-labelledby','data-highlighted'])row.removeAttribute(attribute);
    row.tabIndex=-1;
    mark(row,name);
    const label=[...row.querySelectorAll('span,div')].find(element=>!element.childElementCount&&element.textContent.trim()===native.textContent.trim())||row;
    label.textContent=title;
    label.setAttribute('aria-live','polite');
    const select=event=>{
      if(!event.isTrusted)return;
      event.preventDefault();
      event.stopPropagation();
      action();
    };
    row.addEventListener('click',select);
    row.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')select(event);});
    row.addEventListener('pointermove',()=>{if(row.isConnected&&document.activeElement!==row)row.focus({preventScroll:true});});
    // The new UI paints the hover/keyboard highlight from data-highlighted, which X only sets on its own items.
    row.addEventListener('focus',()=>row.setAttribute('data-highlighted',''));
    row.addEventListener('blur',()=>row.removeAttribute('data-highlighted'));
    return {row,label};
  }
  // X only registers its own menu items. Handle the steps into or out of our rows.
  function shareArrow(event){
    if(!event.isTrusted||!shareCopy||!['ArrowDown','ArrowUp'].includes(event.key))return;
    const list=[...shareCopy.menu.querySelectorAll('[role="menuitem"]')].filter(item=>item.getClientRects().length);
    const index=list.indexOf(event.target.closest('[role="menuitem"]'));if(index<0)return;
    const next=list[(index+(event.key==='ArrowDown'?1:-1)+list.length)%list.length];
    if(shareCopy.rows.includes(list[index])||shareCopy.rows.includes(next)){event.preventDefault();event.stopPropagation();next.focus();}
  }
  function closeShareMenu(row,trigger){
    if(!row.isConnected)return;
    const options={key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true,cancelable:true,composed:true};
    // The new UI closes on keydown; the old React Native Web dropdown closes on keyup.
    const escape=target=>{for(const type of ['keydown','keyup'])target.dispatchEvent(new KeyboardEvent(type,options));};
    escape(row);
    setTimeout(()=>{
      if(!row.isConnected||!row.getClientRects().length)return;
      escape(document);
      if(row.isConnected&&trigger?.getAttribute('aria-expanded')==='true')trigger.focus();
    },60);
  }
  function markControl(control,name,into=null){
    const dock=control.closest('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]');
    const target=control.closest('[data-slot="xds-dock-panel"]')?control:dock||control;
    if(into)into.add(target);else mark(target,name);
  }
  function isReadingSurface(element){
    // Liquid Glass layers paint the theme colour themselves when solid; clearing them would let the page show through.
    if(element.closest('.lg-surface,button,a,[role="button"],[role="slider"],[role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"],[data-slot="xds-popover-content"],[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="card.wrapper"]'))return false;
    const kids=element.children;
    if(kids.length===1&&(kids[0].tagName==='BUTTON'||kids[0].getAttribute('role')==='button'))return false;
    for(let i=0;i<kids.length;i++){const tag=kids[i].tagName;if(tag==='IMG'||tag==='VIDEO')return false;}
    return true;
  }
  function sampleWallpaper(rect){
    if(!settings.enabled||!shownBackground()||!navImage?.naturalWidth||!rect)return themeRGB;
    const {leftInset,rightInset}=editorInsets();
    const w=Math.max(0,innerWidth-leftInset-rightInset),h=innerHeight;
    if(!w||!h)return themeRGB;
    let cache=wallpaperSampleCache;
    if(!cache||cache.image!==navImage||cache.source!==navImageSource||cache.w!==w||cache.h!==h||cache.fit!==settings.backgroundFit||cache.pos!==settings.backgroundPosition){
      const scale=96/w,cw=96,ch=Math.max(1,Math.round(h*scale));
      cache={image:navImage,source:navImageSource,w,h,fit:settings.backgroundFit,pos:settings.backgroundPosition,scale,cw,ch,data:null,tainted:false};
      try{
        const canvas=document.createElement('canvas');
        canvas.width=cw;canvas.height=ch;
        const context=canvas.getContext('2d',{willReadFrequently:true});
        const size=settings.backgroundFit==='repeat'?1:settings.backgroundFit==='contain'?Math.min(w/navImage.naturalWidth,h/navImage.naturalHeight):Math.max(w/navImage.naturalWidth,h/navImage.naturalHeight);
        const width=navImage.naturalWidth*size,height=navImage.naturalHeight*size;
        const x=(w-width)/2,y=settings.backgroundPosition==='top'?0:settings.backgroundPosition==='bottom'?h-height:(h-height)/2;
        if(settings.backgroundFit==='repeat'){
          context.save();context.scale(scale,scale);context.translate(x,y);
          context.fillStyle=context.createPattern(navImage,'repeat');context.fillRect(-x,-y,w,h);context.restore();
        }else context.drawImage(navImage,x*scale,y*scale,width*scale,height*scale);
        cache.data=context.getImageData(0,0,cw,ch).data;
      }catch{cache.tainted=true;}
      wallpaperSampleCache=cache;
    }
    if(cache.tainted||!cache.data)return themeRGB;
    const {scale,cw,ch,data}=cache;
    const left=Math.max(0,Math.min(cw-1,Math.floor((rect.left-leftInset)*scale))),top=Math.max(0,Math.min(ch-1,Math.floor(rect.top*scale)));
    const sw=Math.max(1,Math.min(cw-left,Math.ceil(rect.width*scale))),sh=Math.max(1,Math.min(ch-top,Math.ceil(rect.height*scale)));
    const dim=1-settings.backgroundDim/100,t0=themeRGB[0],t1=themeRGB[1],t2=themeRGB[2];
    let r=0,g=0,b=0,count=0;
    for(let py=top,yEnd=top+sh;py<yEnd;py++){
      let idx=(py*cw+left)*4;
      for(let px=0;px<sw;px++,idx+=4){
        const a=data[idx+3]/255,inv=1-a,f=dim*a;
        r+=data[idx]*f+t0*inv;g+=data[idx+1]*f+t1*inv;b+=data[idx+2]*f+t2*inv;count++;
      }
    }
    return count?[r/count,g/count,b/count]:themeRGB;
  }
  function colorRGB(value){
    if(typeof value!=='string')return null;
    value=value.trim();
    if(/^#[\da-f]{3}$/i.test(value))value='#'+[...value.slice(1)].map(c=>c+c).join('');
    if(/^#[\da-f]{6}$/i.test(value))return [1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
    if(/^rgba?\(/.test(value)){
      const channels=value.match(/[\d.]+/g)?.map(Number);
      return channels?.length>=3&&channels[3]!==0?channels.slice(0,3):null;
    }
    return null;
  }
  function luminance(rgb){return rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);}
  function contrastRatio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
  let readingColors=new Set(),readingPreserves=new Set();
  const readingRoles=new WeakMap();
  const READING_KNOWN={'0 0 0':'primary','15 20 25':'primary','20 23 26':'primary','255 255 255':'primary','239 243 244':'primary','231 233 234':'primary','83 100 113':'secondary','101 119 134':'secondary','102 102 102':'secondary','113 118 123':'secondary','139 152 165':'secondary','153 153 153':'secondary','160 166 172':'secondary','110 118 125':'tertiary','178 178 178':'tertiary'};
  const PRESERVE_FIXED='.bg-primary,[class~="bg-primary/80"],[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="card.wrapper"],[role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"],[data-slot="xds-popover-content"]';
  const PRESERVE_QUERY=`${PRESERVE_FIXED},[style*="background-color"]`;
  let readingContext=null;
  function hasDirectText(element){
    for(let node=element.firstChild;node;node=node.nextSibling){
      if(node.nodeType===3&&node.data.trim())return true;
    }
    return false;
  }
  // Marks the text colours and the media to keep inside one subtree: the whole timeline on a full pass, or a few new cells.
  function scanReading(scope,nextColors=readingColors,nextPreserves=readingPreserves,stalePreserves=null){
    if(!readingContext)return;
    const {primaryKey,secondaryKey,legacy,themeKey}=readingContext,known=READING_KNOWN;
    const toPreserve=[];
    for(const element of scope.querySelectorAll(PRESERVE_QUERY)){
      const inlineBg=element.style.backgroundColor;
      if(inlineBg&&!element.matches(PRESERVE_FIXED)){
        const bg=inlineBg.includes('var(')?getComputedStyle(element).backgroundColor:inlineBg;
        if(!colorRGB(bg))continue;
      }
      if(!isReadingSurface(element))toPreserve.push(element);
    }
    for(const element of toPreserve){nextPreserves.add(element);mark(element,'reading-preserve');}
    if(stalePreserves)for(const previous of stalePreserves)if(!nextPreserves.has(previous))unmark(previous,'reading-preserve');
    const uncached=[];
    const startPreserved=scope.closest?.('[data-xm-reading-preserve],[data-xm-download],[data-xm-screenshot]');
    if(!startPreserved){
      const startControl=scope.closest?.('button,[role="button"],a')||null;
      const visit=(element,control)=>{
        if(element.hasAttribute('data-xm-reading-preserve')||element.hasAttribute('data-xm-download')||element.hasAttribute('data-xm-screenshot')||element.classList.contains('lg-surface'))return;
        const tag=element.tagName;
        const isBtn=tag==='BUTTON'||element.getAttribute('role')==='button';
        const nextControl=isBtn||tag==='A'?element:control;
        let check=false;
        if(legacy){
          if(tag==='SPAN'||tag==='A'||tag==='DIV'||tag==='SVG'||isBtn){
            check=!!element.style.color||tag==='SVG'||isBtn||element.classList.contains('text-primary')||element.classList.contains('text-secondary')||element.classList.contains('text-tertiary')||hasDirectText(element);
          }
        }else{
          check=!!element.style.color||element.classList.contains('text-primary')||element.classList.contains('text-secondary')||element.classList.contains('text-tertiary');
        }
        if(check){
          const signature=themeKey+element.getAttribute('class')+element.getAttribute('style')+nextControl?.getAttribute('class')+nextControl?.getAttribute('style')+nextControl?.getAttribute('aria-pressed')+nextControl?.getAttribute('aria-selected');
          const cached=readingRoles.get(element);
          if(cached&&cached.signature===signature){
            if(cached.role){nextColors.add(element);mark(element,'reading-color',cached.role);}
          }else uncached.push([element,signature,'']);
        }
        if(tag==='SVG')return;
        for(let child=element.firstElementChild;child;child=child.nextElementSibling)visit(child,nextControl);
      };
      for(let child=scope.firstElementChild;child;child=child.nextElementSibling)visit(child,startControl);
    }
    if(uncached.length){
      for(const item of uncached)unmark(item[0],'reading-color');
      for(const item of uncached){
        const element=item[0];
        const rgb=colorRGB(element.style.color||getComputedStyle(element).color);
        const key=rgb?`${Math.round(rgb[0])} ${Math.round(rgb[1])} ${Math.round(rgb[2])}`:'';
        const role=key===primaryKey?'primary':key===secondaryKey?'secondary':known[key];
        readingRoles.set(element,{signature:item[1],role});
        item[2]=role;
      }
      for(const item of uncached)if(item[2]){nextColors.add(item[0]);mark(item[0],'reading-color',item[2]);}
    }
  }
  const backdropSupported=CSS.supports('backdrop-filter','blur(1px)')||CSS.supports('-webkit-backdrop-filter','blur(1px)');
  const forcedColors=matchMedia('(forced-colors: active)');
  forcedColors.addEventListener?.('change',refresh);
  function wallpaperVisible(mode,opacity,renderer){
    return settings.enabled&&!!shownBackground()&&mode!=='solid'&&opacity<100&&backdropSupported&&!forcedColors.matches&&
      (!systemReducedTransparency.matches||settings.ignoreReducedTransparency)&&(mode!=='liquid'||renderer!=='solid');
  }
  function updateReadingTheme(primary){
    const nextColors=new Set(),nextPreserves=new Set();
    const transparent=primary&&wallpaperVisible(settings.timelineMode,settings.opacity,root.dataset.xmLiquid);
    let tone='';readingContext=null;
    if(transparent){
      const nativeDark=luminance(themeRGB)<.179;
      const body=getComputedStyle(document.body);
      const nativePrimary=body.getPropertyValue('--x-fg-primary').trim()||(nativeDark?'#eff3f4':'#0f1419');
      const nativeSecondary=body.getPropertyValue('--x-fg-secondary').trim()||(nativeDark?'#71767b':'#536471');
      const nativeTertiary=body.getPropertyValue('--x-fg-tertiary').trim()||nativeSecondary;
      const primaryRGB=colorRGB(nativePrimary)||[...themeRGB].map(()=>nativeDark?255:0);
      const legacy=primary.tagName!=='MAIN';
      const secondaryRGB=colorRGB(legacy?(nativeDark?'#71767b':'#536471'):nativeSecondary)||primaryRGB;
      const background=sampleWallpaper(primary.getBoundingClientRect()).map((c,i)=>c*(1-settings.opacity/100)+themeRGB[i]*settings.opacity/100);
      if(settings.readingTextTone!=='auto'||contrastRatio(primaryRGB,background)<4.5||contrastRatio(secondaryRGB,background)<7){
        tone=settings.readingTextTone==='auto'?(luminance(background)<.179?'light':'dark'):settings.readingTextTone;
        const light=tone==='light';
        const ink=light?'#fff':'#000',readable=color=>contrastRatio(colorRGB(color),background)<4.5?ink:color;
        const vars={'--xm-reading-text':ink,'--xm-reading-muted':readable(light?'#e6edf2':'#1b242c'),'--xm-reading-tertiary':readable(light?'#d4dfe7':'#202830'),'--xm-native-fg-primary':nativePrimary,'--xm-native-fg-secondary':nativeSecondary,'--xm-native-fg-tertiary':nativeTertiary};
        for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
        readingContext={primaryKey:`${Math.round(primaryRGB[0])} ${Math.round(primaryRGB[1])} ${Math.round(primaryRGB[2])}`,secondaryKey:`${Math.round(secondaryRGB[0])} ${Math.round(secondaryRGB[1])} ${Math.round(secondaryRGB[2])}`,legacy,themeKey:themeRGB.join(' ')+nativePrimary+nativeSecondary};
        scanReading(primary,nextColors,nextPreserves,readingPreserves);
      }
    }
    for(const previous of readingColors)if(!nextColors.has(previous))unmark(previous,'reading-color');
    for(const previous of readingPreserves)if(!nextPreserves.has(previous))unmark(previous,'reading-preserve');
    readingColors=nextColors;readingPreserves=nextPreserves;
    if(tone){if(root.dataset.xmReading!==tone)root.dataset.xmReading=tone;}
    else {
      if(root.hasAttribute('data-xm-reading'))root.removeAttribute('data-xm-reading');
      for(const key of ['--xm-reading-text','--xm-reading-muted','--xm-reading-tertiary'])if(root.style.getPropertyValue(key))root.style.removeProperty(key);
    }
    // Our post buttons copy the colour of X's last action; that colour only settles here.
    if(primary)guard('retint',()=>retintPostActions(primary));
  }
  function updateNavTheme(nav){
    // The bottom tab bar keeps X's own background; the glass rail is only for the side navigation.
    let panel=null;
    if(nav&&!nav.hasAttribute('data-xm-tabbar')){
      const cached=navPanels.get(nav);
      if(cached&&cached.parent===nav.parentElement&&cached.panel?.isConnected&&cached.panel.contains(nav))panel=cached.panel;
      else{
        panel=nav.closest('header[role="banner"]')?.firstElementChild||nav;
        for(let parent=panel&&nav.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
          if(parent.matches('header[role="banner"]'))break;
          if(['sticky','fixed'].includes(getComputedStyle(parent).position)){panel=parent;break;}
        }
        navPanels.set(nav,{parent:nav.parentElement,panel});
      }
    }
    if(panel&&panel!==markedNavPanel&&settings.floatingSidebars&&compactNavigation())snapNavInstant();
    markedNavPanel=setSingleMark(markedNavPanel,panel,'nav-panel');
    for(const account of panel?.querySelectorAll('[data-testid="SideNav_AccountSwitcher_Button"],button[aria-label="Account menu"]')||[]){
      mark(account,'nav-account');mark(account.parentElement,'account-wrap');
      const accountHost=account.parentElement.parentElement;
      if(accountHost!==panel&&panel.contains(accountHost)&&!accountHost.contains(nav))mark(accountHost,'account-host');
      const image=account.querySelector('img'),avatar=image?.closest('.x-avatar,[data-testid^="UserAvatar-Container"]')||image?.parentElement;
      mark(avatar,'account-avatar');
      for(let branch=avatar;branch&&branch!==account;branch=branch.parentElement){
        for(const sibling of branch.parentElement.children)if(sibling!==branch&&(sibling.textContent.trim()||sibling.querySelector('svg')))mark(sibling,'account-detail');
      }
    }
    const nextStacks=new Set();
    for(let parent=panel&&nav?.parentElement;parent&&parent!==panel&&!parent.querySelector('[data-xm-nav-account]');parent=parent.parentElement)nextStacks.add(parent);
    navStacks=syncMarks(navStacks,nextStacks,'nav-stack');
    const dark=darkRail(panel,'nav');
    const fill=dark?'15 20 25':'255 255 255';
    const vars={'--xm-nav-rgb':fill,'--xm-nav-fill':`rgb(${fill})`,'--xm-nav-text':dark?'#eff3f4':'#0f1419','--xm-nav-muted':dark?'#b1b8bd':'#4e5962','--xm-nav-hover':dark?'rgb(255 255 255 / .12)':'rgb(0 0 0 / .08)','--xm-nav-opacity':String(settings.sidebarOpacity/100)};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
  }
  function navMoreButton(nav){
    return nav.querySelector('[data-testid="AppTabBar_More_Menu"]')||[...nav.querySelectorAll('button[aria-haspopup="menu"],[role="button"][aria-haspopup="menu"]')].find(button=>!button.closest('[data-testid="SideNav_AccountSwitcher_Button"]')&&!button.querySelector('img'));
  }
  const MENU_LAUNCHER_ICON='<path d="M4 7h2M12 7h8M4 17h8M18 17h2"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>';
  // Adds 「介面設定」 under X's own "Settings and privacy" item by cloning it, so the entry inherits X's menu styling in both UIs.
  function injectMenuLauncher(){
    for(const menu of document.querySelectorAll('[role="menu"]')){
      if(menu.querySelector('[data-xm-menu-launcher]'))continue;
      const link=menu.querySelector('a[href="/settings"],a[href^="/settings/"]');
      const source=link?.closest('[role="menuitem"]')||link;
      if(!source||!menu.contains(source))continue;
      // The old UI wraps the link in its own row; copy that wrapper so the entry becomes a new row instead of sitting beside it.
      let anchor=source;
      while(anchor.parentElement&&anchor.parentElement!==menu&&anchor.parentElement.querySelectorAll('a[href],[role="menuitem"]').length===1)anchor=anchor.parentElement;
      const copy=anchor.cloneNode(true);
      const item=anchor===source?copy:copy.querySelector('a[href="/settings"],a[href^="/settings/"]')?.closest('[role="menuitem"]')||copy.querySelector('a[href="/settings"],a[href^="/settings/"]');
      if(!item)continue;
      for(const element of [copy,...copy.querySelectorAll('*')])for(const name of ['href','id','data-testid','data-highlighted','aria-current','aria-selected'])element.removeAttribute(name);
      item.setAttribute('role','menuitem');item.tabIndex=-1;item.dataset.xmMenuLauncher='';
      const svg=item.querySelector('svg');
      if(svg){
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
        for(const name of ['class','style','width','height'])if(svg.hasAttribute(name))icon.setAttribute(name,svg.getAttribute(name));
        for(const [name,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','aria-hidden':'true'}))icon.setAttribute(name,value);
        icon.innerHTML=MENU_LAUNCHER_ICON;svg.replaceWith(icon);
      }
      const texts=[];const walker=document.createTreeWalker(item,NodeFilter.SHOW_TEXT);
      while(walker.nextNode())if(walker.currentNode.data.trim())texts.push(walker.currentNode);
      if(!texts.length)continue;
      texts[0].data=typeof t==='function'?t('launcherLabel'):'介面設定';for(const text of texts.slice(1))text.data='';
      const highlight=on=>{if(on){for(const other of menu.querySelectorAll('[data-highlighted]'))other.removeAttribute('data-highlighted');item.setAttribute('data-highlighted','');}else item.removeAttribute('data-highlighted');};
      const activate=event=>{
        event.preventDefault();event.stopPropagation();
        menu.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,bubbles:true,cancelable:true}));
        // The new UI closes on Escape; the old UI's dropdown ignores synthetic keys but closes when its trigger is pressed again.
        setTimeout(()=>{if(menu.isConnected)document.querySelector('[aria-haspopup="menu"][aria-expanded="true"]')?.click();openSettings();});
      };
      item.addEventListener('click',activate);
      item.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' ')activate(event);
        else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
          event.preventDefault();event.stopPropagation();
          const items=[...menu.querySelectorAll('[role="menuitem"]')];
          (event.key==='ArrowUp'?source:items[0])?.focus();
        }
      });
      item.addEventListener('pointerenter',()=>highlight(true));item.addEventListener('pointerleave',()=>highlight(false));
      item.addEventListener('focus',()=>highlight(true));item.addEventListener('blur',()=>highlight(false));
      menu.addEventListener('keydown',event=>{
        if(event.key==='ArrowDown'&&event.target===source&&item.isConnected){event.preventDefault();event.stopPropagation();item.focus();}
      },true);
      anchor.after(copy);
    }
  }
  function moveSettings(target,placement){
    target.append(launcherHost);launcherHost.dataset.placement=placement;
  }
  function sidebarModule(heading,sidebar){
    for(let parent=heading.parentElement;parent&&parent!==sidebar;parent=parent.parentElement){
      if(parent.hasAttribute('data-xm-sidebar-module'))return parent;
      const css=getComputedStyle(parent);
      if(parseFloat(css.borderRadius)>=8&&colorRGB(css.backgroundColor)){mark(parent,'sidebar-module');return parent;}
    }
    return null;
  }
  function darkRail(panel,kind){
    const transparent=wallpaperVisible(settings.sidebarMode,settings.sidebarOpacity,sidebarStates.get(kind)?.renderer);
    return luminance(transparent?sampleWallpaper(panel?.getBoundingClientRect()):themeRGB)<.179;
  }
  const SIDEBAR_MODULES='h2,h3,aside[role="complementary"][aria-label],section:has(h2,h3)';
  function commonAncestorWithin(nodes,boundary){
    if(!nodes.length)return null;
    let anc=nodes[0];
    while(anc&&anc!==boundary&&!nodes.every(n=>anc.contains(n)))anc=anc.parentElement;
    return anc&&anc!==boundary?anc:null;
  }
  function updateSidebarTheme(sidebar){
    const prevSurface=markedSidebarSurface;
    const sidebarHidden=settings.enabled&&settings.hideSidebar;
    let panel=null;
    if(sidebar&&!sidebarHidden){
      const modules=[...sidebar.querySelectorAll(SIDEBAR_MODULES)].filter(e=>!e.closest('button,a,[role="dialog"],[role="menu"],[role="listbox"],.lg-surface'));
      const coversModules=el=>!modules.length||modules.every(m=>el.contains(m));
      const cached=sidebarPanels.get(sidebar);
      if(cached&&cached.isConnected&&sidebar.contains(cached)&&!cached.closest('.lg-surface')&&coversModules(cached)){
        panel=cached;
      }else{
        sidebarPanels.delete(sidebar);
        const native=[...sidebar.querySelectorAll('div,section')].filter(e=>!e.closest('.lg-surface')&&coversModules(e));
        const anchor=commonAncestorWithin(modules,sidebar);
        panel=native.find(e=>['sticky','fixed'].includes(getComputedStyle(e).position))
          ||(anchor&&!anchor.matches('h2,h3')?anchor:null)
          ||native.find(e=>e.parentElement===sidebar)
          ||sidebar.firstElementChild||null;
        if(panel&&!panel.closest('.lg-surface'))sidebarPanels.set(sidebar,panel);
      }
    }
    if(prevSurface&&prevSurface!==panel)unmark(prevSurface,'rail-renderer');
    markedSidebarSurface=setSingleMark(markedSidebarSurface,panel,'sidebar-surface');
    if(!sidebar)return;
    const dark=darkRail(sidebar,'right');
    const vars={'--xm-rail-rgb':dark?'15 20 25':'255 255 255','--xm-rail-text':dark?'#eff3f4':'#0f1419','--xm-rail-muted':dark?'#b1b8bd':'#4e5962','--xm-rail-opacity':String(settings.sidebarOpacity/100)};
    for(const [key,value] of Object.entries(vars))if(sidebar.style.getPropertyValue(key)!==value)sidebar.style.setProperty(key,value);
    if(sidebarHidden)return;
    const cards=new Set(sidebar.querySelectorAll('section,aside,[style*="background-color"],[data-xm-sidebar-card]'));
    for(const heading of sidebar.querySelectorAll('h2,h3,aside[role="complementary"][aria-label]')){const module=sidebarModule(heading,sidebar);if(module)cards.add(module);}
    for(const element of cards){
      if(!element.closest('button,a,[role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]')&&(element.matches('aside[role="complementary"][aria-label]')||element.querySelector('h2,h3,aside[role="complementary"][aria-label]')))mark(element,'sidebar-card');else unmark(element,'sidebar-card');
    }
    for(const element of sidebar.querySelectorAll('[style*="color"],[data-xm-rail-color]')){
      if(element.closest('button,[role="button"],[role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]')){unmark(element,'rail-color');continue;}
      const rgb=colorRGB(element.style.color),key=rgb?.map(Math.round).join(' ');
      const role=['0 0 0','15 20 25','20 23 26','255 255 255','239 243 244','231 233 234'].includes(key)?'primary':['83 100 113','101 119 134','102 102 102','113 118 123','139 152 165','153 153 153','160 166 172','110 118 125','178 178 178'].includes(key)?'secondary':'';
      if(role)mark(element,'rail-color',role);else unmark(element,'rail-color');
    }
  }
  function clearNavExpansion(){
    root.style.removeProperty('--xm-nav-expand-w');
    root.removeAttribute('data-xm-nav-inward');
  }
  function updateNavExpansion(panel){
    if(!settings.enabled||!settings.floatingSidebars||settings.navAlignLeft||root.dataset.xmNavCompact!=='true'||!panel?.getClientRects().length){
      clearNavExpansion();return;
    }
    // An outward panel keeps its timeline-facing edge, an inward one its outer edge; read the collapsed box from whichever stays put.
    const rect=panel.getBoundingClientRect();
    const {leftInset,rightInset}=editorInsets(),rtl=getComputedStyle(root).direction==='rtl';
    const wasInward=root.hasAttribute('data-xm-nav-inward');
    const outerEdge=rtl?(wasInward?rect.right:rect.left+72):(wasInward?rect.left:rect.right-72);
    const room=rtl?(root.clientWidth||innerWidth)-rightInset-outerEdge:outerEdge-leftInset;
    // Without room for the full width outside, the panel opens over the timeline instead of truncating its labels.
    root.toggleAttribute('data-xm-nav-inward',room<256-72);
    if(root.style.getPropertyValue('--xm-nav-expand-w')!=='256px')root.style.setProperty('--xm-nav-expand-w','256px');
  }
  function alignSidebarEdges(primary,nav){
    updateNavExpansion(markedNavPanel);
    const wantsAlign=settings.enabled&&(settings.navAlignLeft||settings.rightAlignSidebar);
    if(!wantsAlign&&!hasEdgeAlign)return false;
    const panel=nav?.closest('[data-xm-nav-panel]')||markedNavPanel||document.querySelector('[data-xm-nav-panel]');
    const sidebar=findSidebarAnchor(document,primary);
    let moved=false,anyActive=false;
    const rightAlignActive=settings.enabled&&settings.rightAlignSidebar&&!settings.hideSidebar&&root.getAttribute('data-xm-floating-search')!=='true';
    for(const [element,name,active,direction] of [[panel,'edge-nav',settings.enabled&&settings.navAlignLeft&&nav?.getClientRects().length,'left'],[sidebar,'edge-sidebar',rightAlignActive,'right']]){
      for(const previous of document.querySelectorAll(`[data-xm-${name}]`))if(previous!==element){unmark(previous,name);previous.style.removeProperty('--xm-edge-x');}
      if(!element)continue;
      const previous=parseFloat(element.style.getPropertyValue('--xm-edge-x'))||0;
      if(!active||!element.getClientRects().length){
        if(previous)moved=true;
        unmark(element,name);element.style.removeProperty('--xm-edge-x');continue;
      }
      anyActive=true;
      mark(element,name);
      const rect=element.getBoundingClientRect();
      const {leftInset,rightInset}=editorInsets();
      const shift=direction==='left'?Math.min(0,previous+leftInset-rect.left):Math.max(0,((document.documentElement.clientWidth||innerWidth)-rightInset)-rect.right+previous);
      const value=Math.round(shift*1000)/1000;
      if(value!==previous){element.style.setProperty('--xm-edge-x',`${value}px`);moved=true;}
    }
    hasEdgeAlign=anyActive;
    return moved;
  }
  // X can keep animating its native rail after the last window resize event.
  let observedNavBox=null;
  const navBoxObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
    if(!entries.some(entry=>entry.target===observedNavBox))return;
    guard('centering',()=>measureCentering(markedPrimary,markedNav));
    guard('edgeAlign',()=>alignSidebarEdges(markedPrimary,markedNav));
  }):null;
  function observeNativeNav(box){
    if(observedNavBox===box)return;
    navBoxObserver?.disconnect();
    observedNavBox=box;
    if(box)navBoxObserver?.observe(box,{box:'border-box'});
  }
  function measureCentering(primary,nav){
    if(!primary||!settings.enabled||!settings.centerTimeline){observeNativeNav(null);return;}
    const legacy=primary.tagName!=='MAIN';
    const header=legacy?markedOldHeader:null;
    const sidebar=findSidebarAnchor(document,primary);
    const navBox=legacy?header&&([...header.children].find(child=>child.contains(nav))||header.firstElementChild):primary.parentElement?.parentElement?.firstElementChild;
    // Let native in-flow rails size themselves before measuring, including after a floating-to-native switch.
    const floatingNav=settings.floatingSidebars&&nav&&!nav.hasAttribute('data-xm-tabbar')&&nav.getClientRects().length;
    const navCSS=navBox&&getComputedStyle(navBox);
    const outOfFlow=navCSS&&['fixed','absolute'].includes(navCSS.position);
    observeNativeNav(!settings.floatingSidebars&&!outOfFlow?navBox:null);
    const navTrack=floatingNav||outOfFlow?'var(--xm-nav-width)':'auto';
    if(root.style.getPropertyValue('--xm-nav-track')!==navTrack)root.style.setProperty('--xm-nav-track',navTrack);
    // Signed-out XDS still reserves the navigation track even without a primary <nav>.
    let navWidth=!legacy&&navBox?.hasAttribute('data-app-frame-nav')?navBox.getBoundingClientRect().width:
      nav?.getClientRects().length?navBox?.getBoundingClientRect().width||nav.getBoundingClientRect().width:0;
    if(floatingNav)navWidth=compactNavigation()?72:256;
    else if(navWidth){
      if(navCSS&&!outOfFlow)navWidth+=(parseFloat(navCSS.marginInlineStart)||0)+(parseFloat(navCSS.marginInlineEnd)||0);
      if(header){const css=getComputedStyle(header);navWidth+=['paddingInlineStart','paddingInlineEnd','borderInlineStartWidth','borderInlineEndWidth'].reduce((sum,key)=>sum+(parseFloat(css[key])||0),0);}
    }
    const available=previewViewportWidth(),sideRoom=(available-settings.width)/2;
    // Leave room for the full timeline when native cards can still fit a 240px search field.
    const fitNative=!settings.floatingSidebars&&!settings.hideSidebar&&sideRoom>=240+(legacy?24:36);
    const limit=legacy&&fitNative?`${sideRoom-24}px`:'';
    if(root.style.getPropertyValue('--xm-native-side-limit')!==limit)root.style.setProperty('--xm-native-side-limit',limit);
    let sideWidth=0;
    if(sidebar&&!settings.hideSidebar&&getComputedStyle(sidebar).display!=='none'){
      const css=getComputedStyle(sidebar);
      sideWidth=legacy?sidebar.getBoundingClientRect().width+(parseFloat(css.marginInlineStart)||0)+(parseFloat(css.marginInlineEnd)||0)+(parseFloat(getComputedStyle(sidebar.parentElement).columnGap)||0):fitNative?Math.min(380,sideRoom):380;
    }
    const rail=Math.max(navWidth,sideWidth);
    const balanced=available>=settings.width+2*rail||rail===0;
    const vars={'--xm-nav-width':navWidth,'--xm-side-width':sideWidth,'--xm-center-max':settings.width+(balanced?2*rail:navWidth+sideWidth),'--xm-center-pad-start':balanced?Math.max(0,sideWidth-navWidth):0,'--xm-center-pad-end':balanced?Math.max(0,navWidth-sideWidth):0};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==`${value}px`)root.style.setProperty(key,`${value}px`);
  }
  const SURFACE='[data-testid="cellInnerDiv"], [data-testid="tweet"], [data-testid="primaryColumn"] > div, .bg-primary, [class~="bg-primary/80"]';
  function collectSurfaces(scope,into){
    if(!settings.enabled||!shownBackground()||settings.timelineMode==='solid')return;
    const themeBg=`rgb(${themeRGB.join(',')})`;
    if(scope.matches(SURFACE)&&isReadingSurface(scope))into.add(scope);
    for(const element of scope.querySelectorAll(SURFACE))if(isReadingSurface(element))into.add(element);
    // Legacy React Native wrappers paint the page background inline; media and cards keep theirs.
    for(const element of scope.querySelectorAll('div[style*="background-color"]')){
      if(!isReadingSurface(element))continue;
      // The inline colour, not the computed one: once marked, the surface computes as transparent and would flip back.
      const inline=element.style.backgroundColor,bg=inline&&!inline.includes('var(')?inline:getComputedStyle(element).backgroundColor;
      if(bg.replace(/\s/g,'')===themeBg)into.add(element);
    }
  }
  function postRow(article,primary){
    const row=article.closest('[data-testid="cellInnerDiv"]')||article.closest('[data-href]')||article;
    let divider;
    const cached=postRowCache.get(article);
    if(cached&&cached.primary===primary&&cached.row===row&&cached.row.isConnected&&(!cached.divider||(cached.divider.isConnected&&cached.divider.contains(article)))){
      divider=cached.divider;
    }else{
      if(cached?.row&&cached.row!==row&&cached.row.isConnected&&!cached.row.querySelector('article')){
        unmark(cached.row,'post');unmark(cached.row,'ad');postRows.delete(cached.row);adRows.delete(cached.row);
      }
      divider=null;
      for(let edge=article;edge&&edge!==primary;edge=edge.parentElement){
        if(edge!==article&&edge.matches('article'))break;
        const css=getComputedStyle(edge);
        if(parseFloat(css.borderRadius)===0&&(parseFloat(css.borderBottomWidth)>0||parseFloat(css.borderTopWidth)>0)){divider=edge;break;}
        if(edge!==article){
          let count=0;
          for(const child of edge.children){if(child.matches('article')||child.querySelector('article')){if(++count>1)break;}}
          if(count>1)break;
        }
      }
      postRowCache.set(article,{primary,row,divider});
    }
    const ad=!!(article.closest('[data-testid="placementTracking"]')||article.querySelector('[data-ad-disclosure],[class*="data-ad-disclosure"],a[href*="twclid="]'));
    return [row,divider,ad];
  }
  // Hides follow and topic suggestions in the whole page, or only inside new timeline cells.
  function markSuggestions(scope,{home,peoplePage,primary,sidebar},into=null){
    if(!settings.enabled||!settings.hideSuggestions)return;
    const add=el=>{
      if(!el)return;
      const item=el.closest?.('li[data-index]');
      const targets=item&&item!==el?[el,item]:[el];
      for(const t of targets){if(into)into.add(t);else{suggestions.add(t);mark(t,'suggestion');}}
    };
    const checkSidebar=sidebar&&!settings.hideSidebar;
    const searchRoot=scope===document&&!checkSidebar?primary:scope;
    if(!searchRoot)return;
    for(const suggestion of searchRoot.querySelectorAll('[data-testid="topicsToFollow"],a[href^="/i/connect_people"],a[href^="/i/topics/suggested"],a[href*="/i/flow/topics_selector"],a[href*="/i/topics/picker/home"]')){
      if(suggestion.closest('article'))continue;
      const cell=suggestion.closest('[data-testid="cellInnerDiv"]');
      const module=checkSidebar?suggestion.closest('aside section,aside [class*="rounded"], [data-testid="sidebarColumn"] aside'):null;
      if(module||home&&!peoplePage)add(cell||module||suggestion.closest('li[data-index]')||suggestion);
    }
    if(home&&primary)for(const user of (scope===document?primary:scope).querySelectorAll('[data-testid="UserCell"]')){
      if(!user.closest('article'))add(user.closest('[data-testid="cellInnerDiv"]')||user);
    }
    for(const heading of searchRoot.querySelectorAll('h2,h3')){
      if(!/^(who to follow|topics to follow|you might like|推薦跟隨|推薦追蹤|你可能喜歡|你可能會喜歡|你可能感興趣|推荐关注|感兴趣的话题|おすすめユーザー|おすすめトピック)$/i.test(heading.textContent.trim()))continue;
      const inSide=checkSidebar&&sidebar.contains(heading);
      const module=inSide?sidebarModule(heading,sidebar)||heading.closest('[data-testid="cellInnerDiv"],aside section,aside [class*="rounded"],li[data-index]'):heading.closest('[data-testid="cellInnerDiv"],aside section,aside [class*="rounded"],li[data-index]');
      if(module&&(home||inSide))add(module);
    }
  }
  function markPrompts(scope,rootsInto=null,boxesInto=null){
    if(!scope)return;
    const prompts=scope.matches?.('[data-testid="inlinePrompt"]')?[scope]:scope.querySelectorAll('[data-testid="inlinePrompt"]');
    for(const prompt of prompts){
      const box=prompt.parentElement;
      if(box){
        if(boxesInto)boxesInto.add(box);else{promptBoxes.add(box);mark(box,'prompt-box');}
        if(rootsInto)rootsInto.add(box);else{promptRoots.add(box);mark(box,'prompt-root');}
      }
      const cell=prompt.closest('[data-testid="cellInnerDiv"]');
      for(let p=box?.parentElement;p&&p!==cell&&p!==markedPrimary&&p!==document.body;p=p.parentElement){
        if(rootsInto)rootsInto.add(p);else{promptRoots.add(p);mark(p,'prompt-root');}
      }
    }
  }
  const GROK_ICON_SEL='[data-icon*="grok" i],use[href*="grok" i],use[*|href*="grok" i],path[d^="M12.745 20.54"]';
  const GROK_CTRL_SEL='[data-testid="GrokButton"],[data-testid="grokButton"],[data-testid="grokImgGen"],[data-engagement-action*="grok" i],:is(button,[role="button"])[aria-label="Explain this post"],:is(button,[role="button"])[aria-label="解釋這則貼文"],:is(button,[role="button"])[aria-label="解释这条帖子"],:is(button,[role="button"])[aria-label="このポストを説明"],:is(button,[role="button"])[aria-label="이 게시물 설명"]';
  const GROK_ARIA_QUERY=':is(button,[role="button"])[aria-label*="grok" i]';
  const GROK_NON_ACTION_ARIA=/(?:^|\s)@[\w-]*grok|^(?:(?:follow|following|unfollow|subscribe|subscribed|unsubscribe|notify|notifications|mute|unmute|block|unblock|more actions|profile)\b|跟隨|追蹤|取消跟隨|取消追蹤|訂閱|通知|靜音|封鎖|关注|取消关注|订阅|静音|屏蔽|フォロー|팔로우)/i;
  const GROK_LINKS='a[href^="/i/grok"],a[href^="/i/ai"],a[href^="https://x.com/i/grok"],a[href^="https://x.com/i/ai"],a[href^="https://twitter.com/i/grok"],a[href^="https://twitter.com/i/ai"]';
  const GROK_CELL_QUERY=`${GROK_ICON_SEL},${GROK_CTRL_SEL},${GROK_ARIA_QUERY},${GROK_LINKS}`;
  const GROK_DOC_QUERY=`${GROK_ICON_SEL},${GROK_CTRL_SEL},${GROK_ARIA_QUERY},:is(article,[data-testid="tweet"]) :is(${GROK_LINKS})`;
  function isGrokLink(node){return node?.tagName==='A'&&['/i/grok','/i/ai'].includes(xPath(node));}
  function isGrokAriaControl(node){
    if(!node?.matches?.(GROK_ARIA_QUERY))return false;
    const tid=node.getAttribute('data-testid')||'';
    if(/-(?:follow|unfollow)$/i.test(tid))return false;
    const label=(node.getAttribute('aria-label')||'').trim();
    return /\bgrok\b/i.test(label)&&!GROK_NON_ACTION_ARIA.test(label);
  }
  function isGrokElement(node){
    if(!node)return false;
    if(node.matches?.(GROK_ICON_SEL)||node.querySelector?.(GROK_ICON_SEL))return true;
    if(node.matches?.(GROK_CTRL_SEL)||node.querySelector?.(GROK_CTRL_SEL))return true;
    if(isGrokAriaControl(node)||[...(node.querySelectorAll?.(GROK_ARIA_QUERY)||[])].some(isGrokAriaControl))return true;
    if(isGrokLink(node)||[...(node.querySelectorAll?.(GROK_LINKS)||[])].some(isGrokLink))return true;
    return false;
  }
  function grokTarget(control){
    const article=control.closest('article');
    const bar=article&&findPostActionBar(article);
    if(bar&&bar.contains(control)){
      let slot=control;
      while(slot.parentElement&&slot.parentElement!==bar&&!slot.parentElement.hasAttribute('data-xm-actions-tail'))slot=slot.parentElement;
      if(slot.parentElement&&slot.querySelectorAll('button,[role="button"],a').length===1)return slot;
    }
    return control;
  }
  function isPostActionGrok(control){
    const article=control?.closest?.('article');
    const bar=article&&findPostActionBar(article);
    return !!(bar&&bar.contains(control));
  }
  function markGrok(scope,nav,into=null,actionInto=null,dockInto=null){
    const hidePostGrok=Array.isArray(settings.postActionHidden)&&settings.postActionHidden.includes('grok');
    if(!settings.enabled||(!settings.hideGrok&&!hidePostGrok))return;
    const record=control=>{
      if(control.closest?.('[data-slot="xds-dock-panel"]'))return;
      if(isPostActionGrok(control)){
        if(!hidePostGrok)return;
        const node=grokTarget(control);
        if(actionInto){actionInto.add(node);}
        else{grokActions.add(node);mark(node,'grok-action');}
        return;
      }
      if(!settings.hideGrok)return;
      const node=grokTarget(control);
      const dock=node.closest?.('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]');
      if(dock){
        if(dockInto)dockInto.add(dock);
        else{grokDocks.add(dock);mark(dock,'grok-dock');}
        return;
      }
      if(into){markControl(node,'grok',into);}
      else{groks.add(node);mark(node,'grok');}
    };
    for(const node of scope.querySelectorAll(scope===document?GROK_DOC_QUERY:GROK_CELL_QUERY)){
      if(node.tagName==='A'){if(isGrokLink(node)&&!nav?.contains(node))record(node);continue;}
      if(node.matches(GROK_CTRL_SEL)){if(!nav?.contains(node))record(node);continue;}
      if(node.matches(GROK_ARIA_QUERY)){if(isGrokAriaControl(node)&&!nav?.contains(node))record(node);continue;}
      const control=node.closest('button,a,[role="button"]');if(control&&!nav?.contains(control))record(control);
    }
  }
  let pendingCells=new Set(),cellQueued=false;
  // New timeline cells only need their own markers; run in a microtask before the browser paints the newly committed rows.
  function queueCells(cells){
    for(const cell of cells)pendingCells.add(cell);
    if(cellQueued||!pendingCells.size)return;
    cellQueued=true;
    queueMicrotask(()=>{
      cellQueued=false;const batch=[...pendingCells];pendingCells.clear();
      if(location.pathname!==lastRoute){refresh();return;}
      guard('cells:flush',()=>refreshCells(batch));
    });
  }
  function refreshCells(cells){
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');
    cells=primary?cells.filter(cell=>cell.isConnected&&primary.contains(cell)):[];
    if(!cells.length)return;
    const route=location.pathname,home=root.dataset.xmHome==='true',peoplePage=isPeoplePage(route);
    const sidebar=markedSidebar?.isConnected?markedSidebar:document.querySelector('[data-xm-sidebar]');
    const nav=markedNav?.isConnected?markedNav:document.querySelector('[data-xm-nav]');
    // Read every computed style first and write the markers afterwards, as the full pass does.
    const found=new Set(),posts=[];
    guard('cells:surfaces',()=>{for(const cell of cells)collectSurfaces(cell,found);});
    guard('cells:posts',()=>{
      for(const cell of cells){
        if(cell.hasAttribute('data-xm-post')&&!cell.querySelector('article')){unmark(cell,'post');unmark(cell,'ad');postRows.delete(cell);adRows.delete(cell);}
        for(const article of cell.querySelectorAll('article'))posts.push(postRow(article,primary));
      }
    });
    guard('cells:filters',()=>filterTimeline(primary,cells));
    for(const element of found){surfaces.add(element);mark(element,'surface');}
    for(const [row,divider,ad] of posts){
      postRows.add(row);mark(row,'post');if(divider){dividers.add(divider);mark(divider,'post-divider');}
      if(ad){adRows.add(row);mark(row,'ad');}else{adRows.delete(row);unmark(row,'ad');}
    }
    for(const cell of cells){
      guard('cells:prompts',()=>markPrompts(cell));
      guard('cells:suggestions',()=>markSuggestions(cell,{home,peoplePage,primary,sidebar}));
      guard('cells:grok',()=>{
        const next=new Set(),nextActions=new Set();
        markGrok(cell,nav,next,nextActions);
        for(const el of cell.querySelectorAll('[data-xm-grok]'))if(!next.has(el)){unmark(el,'grok');groks.delete(el);}
        for(const el of next){groks.add(el);mark(el,'grok');}
        for(const el of cell.querySelectorAll('[data-xm-grok-action]'))if(!nextActions.has(el)){unmark(el,'grok-action');grokActions.delete(el);}
        for(const el of nextActions){grokActions.add(el);mark(el,'grok-action');}
      });
      guard('cells:reading',()=>scanReading(cell));
      guard('cells:videos',()=>scanVideos(cell));
      guard('cells:postTimes',()=>scanPostTimes(cell));
      guard('cells:mediaGrid',()=>scanMediaGrid(cell));
      guard('cells:downloads',()=>mediaDownloader?.update(cell));
      guard('cells:screenshot',()=>postScreenshot?.update(cell));
      guard('cells:expDeferMedia',()=>updateExperimentalMedia(cell));
    }
  }
  // Home, Following sort, search and reply order. Remembered choices last for this document only.
  // A trusted pointerdown, click or Enter/Space is the user's choice; clicks this script fires are not.
  // A missing control is left alone, and a switch that does not take is not retried in a loop.
  let preferClick=false;
  const prefer={home:null,sort:null,search:new Map(),reply:new Map()};
  const replyDone=new Set();
  let sortPhase=null,sortDeadline=0,sortVerified=null,replyPhase=null,replyDeadline=0,autoSortTimer=0;
  const preferTries={home:{key:'',n:0,until:0},search:{key:'',n:0,until:0}};
  let sortOpens=[];
  const onHome=()=>location.pathname==='/home'||location.pathname==='/';
  const primaryColumn=()=>findPrimaryAnchor(document,false);
  function currentAccountId(){
    try{
      const m=(document.cookie||'').match(/(?:^|;\s*)twid=([^;]+)/);
      if(!m)return '';
      const raw=decodeURIComponent(m[1]).match(/^u=(\d+)$/);
      return raw?raw[1]:'';
    }catch{return '';}
  }
  function xdsFollowingAlreadyRecent(tab){
    if(!tab?.hasAttribute?.('data-pinned-timeline'))return false;
    const uid=currentAccountId();
    if(!uid)return false;
    try{
      return localStorage.getItem(`home.followingSortInUse.${uid}`)==='recent'&&localStorage.getItem(`home.followingSort.${uid}`)==='recent';
    }catch{return false;}
  }
  function setAutoSort(on){
    if(autoSortTimer){clearTimeout(autoSortTimer);autoSortTimer=0;}
    if(on){
      root.dataset.xmAutoSort='true';
      autoSortTimer=setTimeout(()=>{autoSortTimer=0;if(!sortPhase&&!replyPhase)delete root.dataset.xmAutoSort;},1800);
    }else delete root.dataset.xmAutoSort;
  }
  function syncAutoSortState(){
    if(root.dataset.xmAutoSort!=='true')return;
    if(sortPhase||replyPhase)return;
    const busy=openMenus().length>0||followingTab()?.getAttribute('aria-expanded')==='true'||replySortButton()?.getAttribute('aria-expanded')==='true';
    if(!busy){setAutoSort(false);return;}
    if(autoSortTimer)clearTimeout(autoSortTimer);
    autoSortTimer=setTimeout(()=>{autoSortTimer=0;if(!sortPhase&&!replyPhase)delete root.dataset.xmAutoSort;},400);
  }
  function controlText(el){
    if(!el)return '';
    const span=[...el.querySelectorAll('span')].find(node=>!node.closest('svg')&&node.textContent.trim()&&!node.querySelector('span'));
    return (span?.textContent||el.textContent||el.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim();
  }
  const isRecent=text=>/^(recent|most recent|latest|最新|最近|新しい順|最新順)$/i.test(text);
  const isPopular=text=>/^(popular|熱門|最熱門|热门|最热门|人気|人氣)$/i.test(text);
  const isRelevant=text=>/^(relevant|most relevant|相關|最相關|相关|最相关|関連|関連性が高い)$/i.test(text);
  const isLikes=text=>/^(likes|喜歡|喜欢|いいね|喜歡的內容)$/i.test(text);
  const isSortByTitle=text=>/^(sort by|排序方式|排序|並べ替え|並び替え)$/i.test(text);
  const isSortRepliesTitle=text=>/^(sort replies|將回覆排序|對回覆排序|对回复排序|返信を並べ替え|返信の並べ替え)$/i.test(text);
  function homeTabKind(tab){
    const pin=(tab.getAttribute('data-pinned-timeline')||'').toLowerCase();
    if(pin==='following')return 'following';
    if(pin==='for-you'||pin==='foryou'||pin==='for_you')return 'foryou';
    const href=tab.getAttribute('href')||'';
    if(/\/home\/following\/?$/.test(href))return 'following';
    if(/\/home\/for-you\/?$/.test(href))return 'foryou';
    const text=controlText(tab);
    if(/^(following|正在跟隨|跟隨中|关注|正在关注|フォロー中|フォロー)$/i.test(text))return 'following';
    if(/^(for you|為你推薦|为你推荐|推薦|推荐|おすすめ)$/i.test(text))return 'foryou';
    return '';
  }
  function homeTablist(){
    if(!onHome())return null;
    const primary=primaryColumn();
    if(!primary)return null;
    return [...primary.querySelectorAll('[role="tablist"]')].find(list=>[...list.querySelectorAll('[role="tab"]')].some(homeTabKind))||null;
  }
  function followingTab(){
    const list=homeTablist();
    return list?[...list.querySelectorAll('[role="tab"]')].find(tab=>homeTabKind(tab)==='following')||null:null;
  }
  function searchTabKind(tab){
    const href=tab.getAttribute('href')||'';
    if(href){
      try{
        const url=new URL(href,location.origin);
        if(!url.pathname.startsWith('/search'))return '';
        const filter=url.searchParams.get('f');
        if(filter==='live')return 'latest';
        if(filter===null||filter===''||filter==='top')return 'top';
        return '';
      }catch{return '';}
    }
    if(location.pathname!=='/search')return '';
    const text=controlText(tab);
    if(/^(latest|最新|最新帖子|最新のポスト|最新ポスト)$/i.test(text))return 'latest';
    if(/^(top|熱門|热门|トップ|話題)$/i.test(text))return 'top';
    return '';
  }
  // Legacy X sort menus use plain menuitems (Popular, Recent); the new XDS menus use menuitemradio (Recent, Popular) with aria-checked.
  const SORT_ITEM='[role="menuitem"],[role="menuitemradio"]';
  const sortItems=menu=>[...menu.querySelectorAll(SORT_ITEM)];
  const legacyOrder=items=>items.length>0&&items.every(item=>item.getAttribute('role')==='menuitem');
  function menuTitle(menu){
    const span=[...menu.querySelectorAll('span')].find(node=>!node.closest(SORT_ITEM)&&node.textContent.trim());
    return (span?.textContent||'').replace(/\s+/g,' ').trim();
  }
  function menuKind(menu){
    if(!menu)return '';
    const title=menuTitle(menu);
    if(isSortByTitle(title))return 'following';
    if(isSortRepliesTitle(title))return 'reply';
    const labels=sortItems(menu).map(controlText);
    const recent=labels.some(isRecent),popular=labels.some(isPopular),relevant=labels.some(isRelevant),likes=labels.some(isLikes);
    if(recent&&popular&&!relevant&&!likes)return 'following';
    if(recent&&(relevant||likes))return 'reply';
    return '';
  }
  function openMenus(){
    return [...document.querySelectorAll(SHARE_MENU)].filter(menu=>menu.querySelector(SORT_ITEM)&&menu.getClientRects().length);
  }
  function itemChecked(item){
    if(!item)return false;
    if(item.hasAttribute('aria-checked'))return item.getAttribute('aria-checked')==='true';
    return !!item.lastElementChild?.querySelector('svg');
  }
  function menuChoice(menu,kind,family){
    const items=sortItems(menu);
    const test=kind==='recent'?isRecent:isPopular;
    const found=items.find(item=>test(controlText(item)));
    if(found)return found;
    if(menuKind(menu)!==family||!legacyOrder(items))return null;
    if(family==='following'&&items.length>=2)return kind==='recent'?items[1]:items[0];
    if(family==='reply'&&kind==='recent'&&items.length>=2)return items[1];
    return null;
  }
  function replySortButton(){
    const primary=primaryColumn();
    if(!primary)return null;
    return [...primary.querySelectorAll('button[aria-haspopup="menu"],[role="button"][aria-haspopup="menu"]')].find(btn=>{
      if(btn.getAttribute('data-testid')==='caret'||btn.closest('[data-testid="caret"],[data-testid="retweet"],[role="menu"]'))return false;
      const text=controlText(btn);
      return isRecent(text)||isRelevant(text)||isLikes(text);
    })||null;
  }
  function activate(el){
    if(!el?.isConnected)return false;
    preferClick=true;
    try{el.click();return true;}catch{return false;}finally{preferClick=false;}
  }
  function attempt(slot,key){
    const row=preferTries[slot],now=performance.now();
    if(row.key!==key){row.key=key;row.n=0;}
    if(row.until>now||row.n>=2)return false;
    row.n++;row.until=now+1000;return true;
  }
  function settle(slot){const row=preferTries[slot];row.key='';row.n=0;row.until=0;}
  function closeExpanded(el){if(el?.getAttribute('aria-expanded')==='true')activate(el);}
  function abortSort(){if(!sortPhase){syncAutoSortState();return;}closeExpanded(followingTab());sortPhase=null;syncAutoSortState();}
  function abortReply(){if(!replyPhase){syncAutoSortState();return;}closeExpanded(replySortButton());replyPhase=null;syncAutoSortState();}
  function intentMenuKind(menu){
    const kind=menuKind(menu);
    if(kind)return kind;
    if(replySortButton()?.getAttribute('aria-expanded')==='true')return 'reply';
    if(followingTab()?.getAttribute('aria-expanded')==='true')return 'following';
    return '';
  }
  function preferIntent(event){
    if(!event.isTrusted||preferClick)return;
    if(event.type==='pointerdown'&&event.button!==0)return;
    if(event.type==='keydown'&&event.key!=='Enter'&&event.key!==' '&&event.key!=='Spacebar')return;
    if(root.dataset.xmAutoSort==='true'){sortPhase=null;replyPhase=null;setAutoSort(false);}
    const node=event.target instanceof Element?event.target:event.target?.parentElement;
    if(!node)return;
    const item=node.closest(SORT_ITEM);
    if(item){
      const menu=item.closest(SHARE_MENU);
      const kind=intentMenuKind(menu);
      const label=controlText(item);
      if(kind==='following'){
        const items=sortItems(menu);
        const index=legacyOrder(items)?items.indexOf(item):-1;
        const choice=isRecent(label)?'recent':isPopular(label)?'popular':index===0?'popular':index===1?'recent':'';
        if(choice){prefer.sort=choice;sortVerified=choice==='recent'?homeTablist():null;sortPhase=null;}
      }else if(kind==='reply'){
        const id=location.pathname.match(/\/status\/(\d+)/)?.[1];
        if(id){
          const items=sortItems(menu);
          const recent=isRecent(label)||(!isRelevant(label)&&!isLikes(label)&&legacyOrder(items)&&items.indexOf(item)===1);
          prefer.reply.set(id,recent?'recent':'other');replyDone.add(id);replyPhase=null;
        }
      }
      return;
    }
    const tab=node.closest('[role="tab"]')||node.closest('[role="tablist"] a[href*="/search"]');
    if(!tab)return;
    const list=homeTablist();
    if(list?.contains(tab)){
      prefer.home=homeTabKind(tab)||'other';
      if(prefer.home==='following')settle('home');
      return;
    }
    const search=searchTabKind(tab);
    const href=tab.getAttribute('href')||'';
    if(!search||(location.pathname!=='/search'&&!href.includes('/search')))return;
    let query=new URL(location.href).searchParams.get('q')??'';
    if(href){try{const url=new URL(href,location.origin);if(url.pathname.startsWith('/search')&&url.searchParams.has('q'))query=url.searchParams.get('q')??query;}catch{}}
    prefer.search.set(query,search);
    if(search==='latest')settle('search');
  }
  for(const type of ['pointerdown','click','keydown'])document.addEventListener(type,event=>guard('preferIntent',()=>preferIntent(event)),true);
  function enforceHome(){
    if(!settings.enabled||!settings.defaultFollowing){settle('home');return false;}
    if(!onHome()){settle('home');return false;}
    const list=homeTablist();
    const selected=list?.querySelector('[role="tab"][aria-selected="true"]');
    const kind=selected?homeTabKind(selected)||'other':'';
    // Re-arm only after Following has stuck past the cooldown, so a revert on the next frame cannot loop.
    if(kind==='following'){const row=preferTries.home;if(row.n&&performance.now()>row.until)settle('home');return false;}
    if(kind!=='foryou'||prefer.home==='foryou')return false;
    const tab=followingTab();
    if(!tab||tab.getAttribute('aria-selected')==='true'||!attempt('home','foryou'))return false;
    return activate(tab);
  }
  function finishSort(tab,list){
    if(prefer.sort==='popular'){abortSort();return;}
    const menu=openMenus().find(candidate=>menuKind(candidate)==='following')||(tab.getAttribute('aria-expanded')==='true'&&openMenus().length===1?openMenus()[0]:null);
    if(!menu){
      if(sortPhase==='pick')sortVerified=list;
      if(sortPhase==='pick'||performance.now()>sortDeadline){sortPhase=null;syncAutoSortState();}
      return;
    }
    const recent=menuChoice(menu,'recent','following');
    if(!recent){closeExpanded(tab);sortPhase=null;syncAutoSortState();return;}
    if(itemChecked(recent)){closeExpanded(tab);sortVerified=list;sortPhase=null;syncAutoSortState();return;}
    if(sortPhase==='pick'){if(performance.now()>sortDeadline){closeExpanded(tab);sortPhase=null;syncAutoSortState();}return;}
    if(!activate(recent)){sortPhase=null;syncAutoSortState();return;}
    sortPhase='pick';sortDeadline=performance.now()+1500;
  }
  function enforceSort(){
    if(!settings.enabled||!settings.followingRecent){abortSort();return;}
    const tab=followingTab(),list=tab?.closest('[role="tablist"]');
    if(!onHome()||!tab||!list||tab.getAttribute('aria-selected')!=='true'||!tab.hasAttribute('aria-haspopup')){if(sortPhase)abortSort();else syncAutoSortState();return;}
    if(prefer.sort==='popular'){abortSort();return;}
    if(sortPhase){finishSort(tab,list);return;}
    if(sortVerified===list||tab.getAttribute('aria-expanded')==='true'||openMenus().length)return;
    if(xdsFollowingAlreadyRecent(tab)){sortVerified=list;return;}
    const now=performance.now();
    sortOpens=sortOpens.filter(time=>now-time<10000);
    if(sortOpens.length>=3)return;
    sortOpens.push(now);
    setAutoSort(true);
    if(!activate(tab)){syncAutoSortState();return;}
    sortPhase='open';sortDeadline=now+1500;
  }
  function enforceSearch(){
    if(!settings.enabled||!settings.searchLatest){settle('search');return;}
    if(location.pathname!=='/search'){settle('search');return;}
    const params=new URL(location.href).searchParams,query=params.get('q')??'',filter=params.get('f');
    // A typed search arrives as f=top. That is X's default, same as a missing filter, until the user picks Top.
    if(filter&&filter!=='top'){
      const row=preferTries.search;
      if(row.key===query&&row.n&&performance.now()>row.until)settle('search');
      return;
    }
    if(prefer.search.get(query)==='top')return;
    const primary=primaryColumn();
    const tab=[...primary?.querySelectorAll('[role="tablist"] [role="tab"],[role="tablist"] a[href*="/search"]')||[]].find(item=>searchTabKind(item)==='latest');
    if(!tab||tab.getAttribute('aria-selected')==='true'||!attempt('search',query))return;
    activate(tab);
  }
  function enforceReplies(){
    if(!settings.enabled||!settings.repliesLatest){abortReply();return;}
    const id=location.pathname.match(/\/status\/(\d+)/)?.[1]||'';
    if(!id){abortReply();return;}
    if(prefer.reply.get(id)==='other'||replyDone.has(id)){abortReply();return;}
    const btn=replySortButton();
    if(!btn){if(replyPhase&&performance.now()>replyDeadline){replyPhase=null;replyDone.add(id);syncAutoSortState();}return;}
    if(isRecent(controlText(btn))){replyDone.add(id);abortReply();return;}
    if(replyPhase){
      const menu=openMenus().find(candidate=>menuKind(candidate)==='reply')||(btn.getAttribute('aria-expanded')==='true'&&openMenus().length===1?openMenus()[0]:null);
      if(!menu){if(performance.now()>replyDeadline){replyPhase=null;replyDone.add(id);syncAutoSortState();}return;}
      const recent=menuChoice(menu,'recent','reply');
      if(recent&&!itemChecked(recent))activate(recent);
      else closeExpanded(btn);
      replyDone.add(id);replyPhase=null;syncAutoSortState();return;
    }
    if(openMenus().length)return;
    setAutoSort(true);
    if(!activate(btn)){syncAutoSortState();return;}
    replyPhase='open';replyDeadline=performance.now()+1500;
  }
  function stepAutoSort(){
    if(sortPhase)enforceSort();
    if(replyPhase)enforceReplies();
    syncAutoSortState();
  }
  function enforceTabPreferences(){
    if(!settings.enabled||!(settings.defaultFollowing||settings.followingRecent||settings.searchLatest||settings.repliesLatest)){abortSort();abortReply();return;}
    if(!enforceHome())enforceSort();
    enforceSearch();
    enforceReplies();
  }
  const isPeoplePage=route=>/\/(followers|following|verified_followers)(\/|$)/.test(route)||route==='/search'||route.startsWith('/i/connect_people');
  function isNativeSticky(element){
    const key=`${element.getAttribute('class')||''}|${element.style.position}`;
    const cached=stickyCache.get(element);
    if(cached&&cached.key===key)return cached.sticky;
    // If sticky-header=false forced position:relative via [data-xm-header], unmark briefly to read X's own position.
    const hadHeader=element.hasAttribute('data-xm-header')&&settings.enabled&&!settings.stickyHeader;
    if(hadHeader)unmark(element,'header');
    const sticky=getComputedStyle(element).position==='sticky';
    if(hadHeader)mark(element,'header');
    stickyCache.set(element,{key,sticky});
    return sticky;
  }
  function syncDocumentTitle(){
    if(settings.enabled&&settings.hideTitleCount){
      if(document.title!==cleanTitle){originalTitle=document.title;cleanTitle=document.title.replace(/^\(\d+\+?\)\s*/,'');}
      if(cleanTitle!==document.title)document.title=cleanTitle;
    }else if(originalTitle){if(document.title===cleanTitle)document.title=originalTitle;originalTitle='';cleanTitle='';}
  }
  function isConstrainedColumnWrap(element){
    const key=`${element.getAttribute('class')||''}|${element.style.maxWidth}`;
    const cached=columnWrapCache.get(element);
    if(cached&&cached.key===key)return cached.constrained;
    const hadWrap=element.hasAttribute('data-xm-column-wrap');
    if(hadWrap)unmark(element,'column-wrap');
    const maxW=parseFloat(getComputedStyle(element).maxWidth);
    const constrained=Number.isFinite(maxW)&&maxW>0&&maxW<=700;
    if(hadWrap&&constrained)mark(element,'column-wrap');
    columnWrapCache.set(element,{key,constrained});
    return constrained;
  }
  function clearNativePreviewFit(){
    delete root.dataset.xmNativeFit;
    root.style.removeProperty('--xm-native-preview-side');
  }
  function syncNativePreviewFit(primary,nav,sidebar){
    const info=editorInsets();
    if(settings.enabled||!info.push||!primary||!sidebar||getComputedStyle(sidebar).display==='none'){
      clearNativePreviewFit();return;
    }
    const available=previewViewportWidth(),legacy=primary.tagName!=='MAIN';
    let navW=0;
    if(legacy){
      const header=markedOldHeader||document.querySelector('header[role="banner"]');
      const rail=header&&([...header.children].find(c=>c.contains(nav))||header.firstElementChild);
      navW=rail?.getBoundingClientRect().width||0;
    }else{
      const navBox=primary.parentElement?.parentElement?.firstElementChild;
      navW=navBox?.hasAttribute('data-app-frame-nav')?navBox.getBoundingClientRect().width:nav?.getBoundingClientRect().width||0;
    }
    const needed=legacy?navW+1110:navW+980;
    if(available>=needed){clearNativePreviewFit();return;}
    root.dataset.xmNativeFit='true';
    if(legacy){
      const mainRoom=Math.max(0,available-navW);
      const sideW=Math.floor(Math.max(Math.min(240,mainRoom*.42),Math.min(350,mainRoom-620)));
      const value=`${sideW}px`;
      if(root.style.getPropertyValue('--xm-native-preview-side')!==value)root.style.setProperty('--xm-native-preview-side',value);
    }else root.style.removeProperty('--xm-native-preview-side');
  }
  function clearLayoutMarkers(){
    clearNativePreviewFit();
    stopNavAnimation();
    removeNavDualHosts(markedNavPanel||activeNavPanel);
    if(!navSnapRail)clearNavInstant();
    clearNavExpansion();
    root.style.removeProperty('--xm-native-side-limit');
    observeNativeNav(null);
    markedPrimary=setSingleMark(markedPrimary,null,'primary');
    markedSidebar=setSingleMark(markedSidebar,null,'sidebar');
    markedSidebarSurface=setSingleMark(markedSidebarSurface,null,'sidebar-surface');
    markedNavPanel=setSingleMark(markedNavPanel,null,'nav-panel');
    markedTabbar=setSingleMark(markedTabbar,null,'tabbar');
    paths=syncMarks(paths,new Set(),'path');
    surfaces=syncMarks(surfaces,new Set(),'surface');
    headers=syncMarks(headers,new Set(),'header');
    homeTabs=syncMarks(homeTabs,new Set(),'home-tabs');
    composers=syncMarks(composers,new Set(),'composer');
    composerToolbars=syncMarks(composerToolbars,new Set(),'composer-toolbar');
    dividers=syncMarks(dividers,new Set(),'post-divider');
    postRows=syncMarks(postRows,new Set(),'post');
    adRows=syncMarks(adRows,new Set(),'ad');
    feeds=syncMarks(feeds,new Set(),'feed');
    columnWraps=syncMarks(columnWraps,new Set(),'column-wrap');
    navStacks=syncMarks(navStacks,new Set(),'nav-stack');
    searchHosts=syncMarks(searchHosts,new Set(),'search-host');
    searchPaths=syncMarks(searchPaths,new Set(),'search-path');
    searchLists=syncMarks(searchLists,new Set(),'search-list');
    searchSpacers=syncMarks(searchSpacers,new Set(),'search-spacer');
    searchBoxes=syncMarks(searchBoxes,new Set(),'search-box');
    searchAncestors=syncMarks(searchAncestors,new Set(),'search-ancestor');
    for(const old of document.querySelectorAll('[data-xm-layout],[data-xm-shell],[data-xm-old-shell],[data-xm-old-header],[data-xm-old-columns],[data-xm-nav-rail],[data-xm-rail-open],[data-xm-panel-open],[data-xm-panel-anim],[data-xm-panel-anchor],[data-xm-nav-dual],[data-xm-nav-dual-ready],[data-xm-edge-nav],[data-xm-edge-sidebar]')){
      for(const name of ['layout','shell','old-shell','old-header','old-columns','nav-rail','rail-open','panel-open','panel-anim','panel-anchor','nav-dual','nav-dual-ready','edge-nav','edge-sidebar'])unmark(old,name);
      old.style?.removeProperty?.('--xm-edge-x');
    }
    hasEdgeAlign=false;
    if(root.getAttribute('data-xm-floating-search')!=='false')root.setAttribute('data-xm-floating-search','false');
    if(preStyle.isConnected)preStyle.remove();
    guard('liquid',()=>liquid?.update(null));
    guard('sidebarLiquids',()=>{for(const effect of sidebarLiquids)effect.controller.update(null);});
  }
  function refresh() {
    if(!booted)return;
    lastFullRefresh=performance.now();
    if(wallpaper.parentElement!==document.body)document.body.prepend(wallpaper);
    for(const sheet of [style,customStyle])if(!sheet.isConnected&&document.head)document.head.append(sheet);
    guard('theme',()=>updateTheme());
    const route=location.pathname;
    const home=route==='/home'||route==='/';
    if(root.dataset.xmHome!==String(home))root.dataset.xmHome=String(home);
    const utility=/^\/(settings|messages|i\/chat)(\/|$)/.test(route);
    const excluded=utility||/^\/i\/(grok|calls)(\/|$)/.test(route);
    guard('utilityGlass',()=>updateUtilityGlass(utility));
    const nav=guard('nav:find',()=>findNavAnchor(document,launcherHost),null);
    markedNav=setSingleMark(markedNav,nav,'nav');
    const navVisible=!!(nav&&nav.getClientRects().length>0);
    // Narrow windows turn the side navigation into a bottom tab bar; the launcher then joins it as one more tab.
    const tabbar=navVisible&&guard('nav:tabbar',()=>getComputedStyle(nav).flexDirection.startsWith('row'),false);
    markedTabbar=setSingleMark(markedTabbar,tabbar?nav:null,'tabbar');
    // The launcher lives in X's More menu (injectMenuLauncher). A tab bar has no More menu, so it keeps its own tab there.
    // While the navigation is missing (page loading, media viewer) nothing floats over X; the Tampermonkey menu still opens settings.
    const moreButton=navVisible&&!tabbar?guard('nav:more',()=>navMoreButton(nav),null):null;
    const placement=!navVisible||moreButton?'menu':tabbar?'tabbar':'nav';
    const parent=placement==='tabbar'||placement==='nav'?nav:document.body;
    if(launcherHost.parentElement!==parent)guard('settings:move',()=>moveSettings(parent,placement));
    else if(launcherHost.dataset.placement!==placement)launcherHost.dataset.placement=placement;
    guard('menuLauncher',()=>injectMenuLauncher());
    guard('navTheme',()=>updateNavTheme(nav));
    guard('bindNavigation',()=>bindNavigation(nav));
    const primary=guard('primary:find',()=>findPrimaryAnchor(document,excluded),null);
    const sidebar=guard('sidebar:find',()=>findSidebarAnchor(document,primary),null);
    const firstArticle=primary?primary.querySelector('article'):null;
    const hasActionBar=!!(firstArticle&&guard('actionBar:check',()=>postActionSlot(firstArticle)?.actions,null));
    const health=evaluateLayoutHealth(healthState,{
      enabled:settings.enabled,excluded,route,
      anchors:{primary:!!primary,nav:!!nav,sidebar:!!sidebar,article:!!firstArticle,'action-bar':hasActionBar}
    });
    if(root.dataset.xmHealth!==health.attribute)root.dataset.xmHealth=health.attribute;
    if(health.failOpen){
      clearLayoutMarkers();
      guard('titleCount',()=>syncDocumentTitle());
      guard('videos',()=>scanVideos());
      guard('postTimes',()=>scanPostTimes(document));
      guard('downloads',()=>mediaDownloader?.update());
      guard('screenshot',()=>postScreenshot?.update());
      guard('expDeferMedia',()=>restoreAllDeferredMedia());
      guard('starPrompt',()=>starPrompt?.update());
      guard('shareMenu',()=>updateShareMenu());
      guard('interfaceGlass',()=>updateInterfaceGlass());
      guard('magneticCursor',()=>magneticCursor?.update());
      lastRoute=route;
      return;
    }
    const narrowPreview=previewViewportWidth()<1024;
    if(root.dataset.xmNarrowPreview!==String(narrowPreview))root.dataset.xmNarrowPreview=String(narrowPreview);
    markedPrimary=setSingleMark(markedPrimary,primary,'primary');
    markedSidebar=setSingleMark(markedSidebar,sidebar,'sidebar');
    const oldLayout=!!primary&&primary.tagName!=='MAIN';
    const xdsGrid=!oldLayout&&primary?.parentElement?.querySelector(':scope > aside')?primary.parentElement:null;
    markedGrid=setSingleMark(markedGrid,xdsGrid,'layout');
    if(xdsGrid)mark(xdsGrid,'layout','new-grid');
    markedShell=setSingleMark(markedShell,xdsGrid?.parentElement||null,'shell');
    markedOldMain=setSingleMark(markedOldMain,oldLayout?primary.closest('main'):null,'layout');
    if(oldLayout&&markedOldMain)mark(markedOldMain,'layout','old-main');
    const oldHeader=markedOldMain?.parentElement?.querySelector(':scope > header[role="banner"]')||null;
    markedOldShell=setSingleMark(markedOldShell,oldHeader?.parentElement||null,'old-shell');
    markedOldHeader=setSingleMark(markedOldHeader,oldHeader,'old-header');
    markedOldColumns=setSingleMark(markedOldColumns,oldHeader?primary.parentElement:null,'old-columns');
    guard('centering',()=>measureCentering(primary,nav));
    guard('nativePreviewFit',()=>syncNativePreviewFit(primary,nav,sidebar));
    const nextPaths=new Set(),nextSurfaces=new Set(),nextDividers=new Set();
    const nextHeaders=new Set(),nextHomeTabs=new Set(),nextComposers=new Set(),nextComposerToolbars=new Set(),nextFeeds=new Set(),nextColumnWraps=new Set(),nextPromptRoots=new Set(),nextPromptBoxes=new Set(),nextPostRows=new Set(),nextAdRows=new Set();
    if(primary){
      guard('prompts',()=>markPrompts(primary,nextPromptRoots,nextPromptBoxes));
      const old=primary.tagName!=='MAIN';
      if(old){
        guard('columnWraps',()=>{
          for(const anchor of [firstArticle,primary.querySelector('[role="tablist"] [role="tab"]')]){
            for(let el=anchor?.parentElement;el&&el!==primary;el=el.parentElement){
              if(isConstrainedColumnWrap(el))nextColumnWraps.add(el);
            }
          }
        });
      }
      let p=primary.parentElement;
      while(p&&p!==document.body){nextPaths.add(p);p=p.parentElement;}
      guard('surfaces',()=>collectSurfaces(primary,nextSurfaces));
      const pageHeader=primary.querySelector('[data-page-header]');
      if(pageHeader)nextHeaders.add(pageHeader);
      const tabs=home?primary.querySelector('[role="tablist"]'):null;
      if(tabs?.parentElement)nextHomeTabs.add(tabs.parentElement);
      let composerContainer=null;
      if(home||/\/status\/\d+\/?$/.test(route)){
        guard('composer',()=>{
          const composer=primary.querySelector(':is([data-testid="tweetTextarea_0"],textarea[aria-multiline="true"]):not(article *,[role="dialog"] *)');
          let container=composer;
          while(container?.parentElement&&container.parentElement!==primary){
            const upper=container.parentElement;
            if(upper.contains(tabs)||upper.matches('[id^="urt:"]')||upper.querySelector('article,[id^="urt:"],[data-testid="cellInnerDiv"]'))break;
            container=upper;
          }
          if(container&&container!==composer&&(home||container.querySelector('[data-testid="tweetButtonInline"]'))){
            composerContainer=container;nextComposers.add(container);nextSurfaces.add(container);
            const tb=container.querySelector('[data-testid="toolBar"]');
            for(let w=tb?.parentElement;w&&w!==container;w=w.parentElement){
              if(w.contains(composer))break;
              nextComposerToolbars.add(w);
            }
          }
        });
      }
      if(home){
        for(const feed of primary.querySelectorAll('[id^="urt:"],section[role="region"]:has([data-testid="cellInnerDiv"])'))nextFeeds.add(feed);
      }
      // Read every computed style first and write the markers afterwards, so the browser lays out once per pass.
      guard('stickyHeaders',()=>{
        const walker=document.createTreeWalker(primary,NodeFilter.SHOW_ELEMENT,{acceptNode:node=>
          node===composerContainer||node.matches('article,.lg-surface,[role=dialog],[role=menu],[data-xm-composer],[data-testid="cellInnerDiv"]')?NodeFilter.FILTER_REJECT:node.tagName==='DIV'?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP});
        const stickyNodes=[],uncachedSticky=[];
        for(let element=walker.nextNode();element;element=walker.nextNode()){
          const key=`${element.getAttribute('class')||''}|${element.style.position}`;
          const cached=stickyCache.get(element);
          if(cached&&cached.key===key){if(cached.sticky)stickyNodes.push(element);}
          else uncachedSticky.push({element,key,hadHeader:element.hasAttribute('data-xm-header')&&settings.enabled&&!settings.stickyHeader});
        }
        if(uncachedSticky.length){
          for(const item of uncachedSticky)if(item.hadHeader)unmark(item.element,'header');
          for(const item of uncachedSticky){
            item.sticky=getComputedStyle(item.element).position==='sticky';
            stickyCache.set(item.element,{key:item.key,sticky:item.sticky});
            if(item.sticky)stickyNodes.push(item.element);
          }
          for(const item of uncachedSticky)if(item.hadHeader)mark(item.element,'header');
        }
        for(const element of stickyNodes){
          const height=element.getBoundingClientRect().height;
          if(height>0&&height<=180)nextHeaders.add(element);
        }
      });
      const posts=guard('posts',()=>[...primary.querySelectorAll('article')].map(article=>postRow(article,primary)),[]);
      guard('filters',()=>filterTimeline(primary));
      for(const [row,divider,ad] of posts){
        nextPostRows.add(row);if(divider)nextDividers.add(divider);
        if(ad)nextAdRows.add(row);
      }
    }
    postRows=syncMarks(postRows,nextPostRows,'post');
    adRows=syncMarks(adRows,nextAdRows,'ad');
    homeTabs=syncMarks(homeTabs,nextHomeTabs,'home-tabs');
    composers=syncMarks(composers,nextComposers,'composer');
    composerToolbars=syncMarks(composerToolbars,nextComposerToolbars,'composer-toolbar');
    promptRoots=syncMarks(promptRoots,nextPromptRoots,'prompt-root');
    promptBoxes=syncMarks(promptBoxes,nextPromptBoxes,'prompt-box');
    const needPreStyle=!markedNav||(home&&(!primary||!nextComposers.size));
    if(needPreStyle){if(!preStyle.isConnected&&document.head)document.head.append(preStyle);}
    else if(preStyle.isConnected)preStyle.remove();
    columnWraps=syncMarks(columnWraps,nextColumnWraps,'column-wrap');
    feeds=syncMarks(feeds,nextFeeds,'feed');
    headers=syncMarks(headers,nextHeaders,'header');
    dividers=syncMarks(dividers,nextDividers,'post-divider');
    paths=syncMarks(paths,nextPaths,'path');
    surfaces=syncMarks(surfaces,nextSurfaces,'surface');
    // When sidebar becomes visible, clear floating-search overrides BEFORE measuring sidebar panels so outer sticky wrappers are never forced static.
    if(!settings.enabled||!settings.hideSidebar){
      if(root.getAttribute('data-xm-floating-search')!=='false')root.setAttribute('data-xm-floating-search','false');
      searchAncestors=syncMarks(searchAncestors,new Set(),'search-ancestor');
      searchBoxes=syncMarks(searchBoxes,new Set(),'search-box');
    }
    guard('sidebarTheme',()=>updateSidebarTheme(sidebar));
    const nextSearchHosts=new Set(),nextSearchPaths=new Set(),nextSearchLists=new Set(),nextSearchSpacers=new Set(),nextSearchBoxes=new Set(),nextSearchAncestors=new Set(),nextSearchFills=new Set(),nextSearchMarks=new Set();
    guard('sidebarSearch',()=>{
      const hasModules=el=>!!el.querySelector(SIDEBAR_MODULES);
      for(const search of sidebar?.querySelectorAll('form[role="search"],[data-testid="SearchBox_Search_Input"]')||[]){
        const form=search.closest('form')||search;
        for(let p=form.querySelector('input')?.parentElement;p&&form.contains(p);p=p.parentElement){
          if(p.hasAttribute('data-xm-search-fill')||parseFloat(getComputedStyle(p).borderRadius)>=8){nextSearchFills.add(p);break;}
        }
        nextSearchMarks.add(form.closest('[class~="bg-primary"]')||form);
        let hostEl=null;
        if(sidebar.tagName!=='ASIDE')for(let p=form.parentElement;p&&p!==sidebar;p=p.parentElement){
          if(p===markedSidebarSurface||p.hasAttribute('data-xm-sidebar-surface')||hasModules(p))break;
          if(p.hasAttribute('data-xm-search-host')||['fixed','sticky'].includes(getComputedStyle(p).position)){
            hostEl=p;nextSearchHosts.add(p);
            if(!p.parentElement.hasAttribute('data-xm-sidebar-surface'))nextSearchLists.add(p.parentElement);
            const spacer=p.nextElementSibling;
            if(spacer&&!spacer.childElementCount&&!spacer.textContent.trim())nextSearchSpacers.add(spacer);
            break;
          }
          nextSearchPaths.add(p);
        }
        // The sticky box around the field (and its suggestions) stays on screen when the sidebar is hidden; never include trends/news modules.
        let box=hostEl;
        if(!box)for(let p=form.parentElement;p&&p!==sidebar;p=p.parentElement){
          if(p===markedSidebarSurface||p.hasAttribute('data-xm-sidebar-surface')||hasModules(p))break;
          if(p.hasAttribute('data-xm-search-box')||['fixed','sticky'].includes(getComputedStyle(p).position)){box=p;break;}
        }
        if(!box){
          box=form;
          while(box.parentElement&&box.parentElement!==sidebar&&box.parentElement!==markedSidebarSurface&&!box.parentElement.hasAttribute('data-xm-sidebar-surface')&&!hasModules(box.parentElement))box=box.parentElement;
        }
        nextSearchBoxes.add(box);
        for(let anc=box.parentElement;anc&&anc!==sidebar;anc=anc.parentElement)nextSearchAncestors.add(anc);
      }
    });
    // Measure timelineEdge before writing search markers so layout is not dirtied yet.
    const vw=document.documentElement.clientWidth||innerWidth,{leftInset,rightInset}=editorInsets();
    const bodyCSS=document.body?getComputedStyle(document.body):null;
    const liveLeft=parseFloat(bodyCSS?.paddingLeft)||0,liveRight=parseFloat(bodyCSS?.paddingRight)||0;
    const animatingEditor=root.dataset.xmEditorAnimate==='true'&&(Math.abs(liveLeft-leftInset)>0.5||Math.abs(liveRight-rightInset)>0.5);
    const primaryRect=primary?.getBoundingClientRect();
    const liveSearchRoom=primaryRect?(vw-liveRight)-primaryRect.right-48:0;
    let searchRoom=primaryRect?(vw-rightInset)-primaryRect.right-48:0;
    if(primaryRect&&animatingEditor){
      const dW=(vw-leftInset-rightInset)-(vw-liveLeft-liveRight);
      const legacyUnCentered=primary.tagName!=='MAIN'&&!settings.centerTimeline;
      searchRoom=liveSearchRoom+(legacyUnCentered?dW:dW/2);
    }
    const wasFloatingSearch=root.getAttribute('data-xm-floating-search')==='true';
    const canShowFloating=animatingEditor&&!wasFloatingSearch?liveSearchRoom>=240&&searchRoom>=240:searchRoom>=240;
    const floatingSearch=settings.enabled&&settings.hideSidebar&&!settings.hideSearch&&nextSearchBoxes.size>0&&canShowFloating;
    searchFillSet=syncMarks(searchFillSet,nextSearchFills,'search-fill');
    searchMarkSet=syncMarks(searchMarkSet,nextSearchMarks,'search');
    searchHosts=syncMarks(searchHosts,nextSearchHosts,'search-host');
    searchPaths=syncMarks(searchPaths,nextSearchPaths,'search-path');
    searchLists=syncMarks(searchLists,nextSearchLists,'search-list');
    searchSpacers=syncMarks(searchSpacers,nextSearchSpacers,'search-spacer');
    searchBoxes=syncMarks(searchBoxes,nextSearchBoxes,'search-box');
    searchAncestors=syncMarks(searchAncestors,nextSearchAncestors,'search-ancestor');
    if(root.getAttribute('data-xm-floating-search')!==String(floatingSearch))root.setAttribute('data-xm-floating-search',String(floatingSearch));
    const searchWidth=`${Math.round(Math.min(350,searchRoom))}px`;if(floatingSearch&&root.style.getPropertyValue('--xm-floating-search-width')!==searchWidth)root.style.setProperty('--xm-floating-search-width',searchWidth);
    const nextUpsells=new Set();
    guard('premiumUpsell',()=>{
      if(settings.enabled&&settings.hidePremiumUpsell&&sidebar&&!settings.hideSidebar){
        for(const item of sidebar.querySelectorAll('h2,h3,aside[role="complementary"][aria-label],a[href]')){
          if(!(/premium/i.test(item.getAttribute('aria-label')||item.matches('h2,h3')&&item.textContent||'')||/^\/i\/premium(?:_|\/|$)/.test(xPath(item))))continue;
          const card=sidebarModule(item,sidebar)||item.closest('[data-xm-sidebar-card]');
          if(card&&card!==sidebar)nextUpsells.add(card);
        }
      }
    });
    premiumUpsells=syncMarks(premiumUpsells,nextUpsells,'premium-upsell');
    const peoplePage=isPeoplePage(route);
    const nextSuggestions=new Set();
    guard('suggestions',()=>markSuggestions(document,{home,peoplePage,primary,sidebar},nextSuggestions));
    suggestions=syncMarks(suggestions,nextSuggestions,'suggestion');
    guard('followCounts',()=>{
      if(settings.enabled&&settings.hideFollowCount){
        for(const link of document.querySelectorAll('a[href$="/followers"],a[href$="/verified_followers"],a[href$="/following"]')){
          const count=[...link.querySelectorAll('span,div')].find(e=>/^\s*[\d,.]+\s*[KMB萬万億亿]?\s*$/.test(e.textContent)&&e.children.length===0);mark(count,'follow-count');
        }
      }
    });
    guard('navItems',()=>{
      if(nav){
        for(const link of nav.querySelectorAll('a,button,[role="button"]')){
          const outer=link.parentElement.closest('a,button,[role="button"]');if(outer&&nav.contains(outer))continue;
          const href=xPath(link);
          const known=NAV.find(n=>n[2].some(path=>href===path||href.startsWith(path+'/')));
          const legacyList=link.matches('[data-testid="AppTabBar_Lists_Link"]')||/^\/[^/]+\/lists$/.test(href);
          const key=legacyList?'lists':known?.[0]||(link.matches('[data-testid="AppTabBar_Profile_Link"]')||href&&/^\/[^/]+$/.test(href)?'profile':'more');
          mark(link,'nav-hidden',String(settings.navHidden.includes(key)));
          if(!link.hasAttribute('aria-label')&&link.textContent.trim())link.setAttribute('aria-label',link.textContent.trim());
          const inner=link.querySelector(':scope > span,:scope > div');
          let label=inner&&[...inner.children].find(e=>!e.hasAttribute('data-xm-generated-nav-label')&&e.textContent.trim()&&!e.querySelector('svg'));
          const generated=inner?.querySelector('[data-xm-generated-nav-label]');
          if(label){generated?.remove();unmark(inner,'generated-nav-wrap');}
          else if(inner&&settings.enabled&&settings.floatingSidebars){
            label=generated||document.createElement('span');
            if(!generated){mark(label,'generated-nav-label');inner.append(label);}
            mark(inner,'generated-nav-wrap');
            const text=typeof navLabel==='function'?navLabel(key):(NAV.find(n=>n[0]===key)?.[1]||link.getAttribute('aria-label')||key);
            if(label.textContent!==text)label.textContent=text;
          }
          if(!settings.enabled||!settings.floatingSidebars){generated?.remove();unmark(inner,'generated-nav-wrap');}
          mark(label,'nav-label');
        }
      }
    });
    guard('postButtons',()=>{
      const postButtons=[...document.querySelectorAll('[data-testid="SideNav_NewTweet_Button"],#sidebar-compose-post,[data-compose-fab]')];
      const themeInkKey=themeRGB.join(' ');
      const postButtonData=postButtons.map(button=>{
        const panel=button.closest('[data-xm-nav-panel]');
        const label=panel?[...button.children].find(e=>e.textContent.trim()):null;
        const target=label||button;
        let ink='';
        if(panel){
          const key=themeInkKey+'|'+(target.getAttribute('class')||'')+'|'+target.style.color;
          const cached=postInkCache.get(button);
          if(cached&&cached.key===key)ink=cached.ink;
          else{ink=getComputedStyle(target).color;postInkCache.set(button,{key,ink});}
        }
        return {button,panel,label,ink};
      });
      for(const {button,panel,label,ink} of postButtonData){
        mark(button,'post-button');
        if(!panel)continue;
        const wrap=button.parentElement;
        if(wrap!==panel&&!wrap.matches('[data-xm-nav]')&&!wrap.querySelector('[data-xm-nav],[data-xm-nav-account]'))mark(wrap,'post-host');
        mark(button,'post-icon-only',String(!label));
        if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',button.textContent.trim()||'發文');
        if(button.style.getPropertyValue('--xm-post-ink')!==ink)button.style.setProperty('--xm-post-ink',ink);
      }
    });
    // The newer layout puts the logo inside <nav>, so a /home link that is the X mark counts there too;
    // other X-shaped links in the nav (Premium) stay unmarked.
    guard('logo',()=>{
      const scope=markedNavPanel||nav?.closest('header[role="banner"]')||nav||document.querySelector('header[role="banner"],[data-app-frame-nav]');
      if(!scope)return;
      for(const logo of scope.querySelectorAll(`a:has(${LOGO_ICON}),a[href="/home"][aria-label="X"],header[role="banner"] a[href="/home"]:not([data-testid="AppTabBar_Home_Link"])`))
        if(!nav?.contains(logo)||logo.matches(`a[href="/home"]:not([data-testid="AppTabBar_Home_Link"]):is([aria-label="X"],:has(${LOGO_ICON}))`))mark(logo,'logo');
    });
    const nextGroks=new Set(),nextGrokDocks=new Set(),nextGrokActions=new Set(),nextChatDocks=new Set();
    guard('grok',()=>{
      markGrok(document,nav,nextGroks,nextGrokActions,nextGrokDocks);
      if(settings.enabled&&(settings.hideGrok||settings.hideChatDrawer)){
        for(const dock of document.querySelectorAll('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]')){
          const launcher=dock.querySelector('[data-slot="xds-dock-launcher"]');if(!launcher)continue;
          const label=launcher.getAttribute('aria-label')||'';
          if(settings.hideGrok&&(launcher.querySelector(GROK_ICON_SEL)||/grok/i.test(label)))nextGrokDocks.add(dock);
          else if(settings.hideChatDrawer&&(launcher.querySelector('[data-icon^="icon-chat"],use[href^="#icon-chat"]')||/chat|messages|聊天|訊息|消息|チャット|メッセージ/i.test(label)))nextChatDocks.add(dock);
        }
        if(settings.hideChatDrawer)for(const control of document.querySelectorAll('button[aria-label="Chat"],button[aria-label="聊天"],button[aria-label="訊息"]'))if(!control.closest('nav,main'))markControl(control,'chat-dock',nextChatDocks);
      }
    });
    groks=syncMarks(groks,nextGroks,'grok');
    grokDocks=syncMarks(grokDocks,nextGrokDocks,'grok-dock');
    grokActions=syncMarks(grokActions,nextGrokActions,'grok-action');
    chatDocks=syncMarks(chatDocks,nextChatDocks,'chat-dock');
    guard('titleCount',()=>syncDocumentTitle());
    if(guard('edgeAlign',()=>alignSidebarEdges(primary,nav),false))guard('navTheme',()=>updateNavTheme(nav));
    guard('liquid',()=>liquid?.update(primary));
    guard('readingTheme',()=>updateReadingTheme(primary));
    guard('videos',()=>scanVideos());
    guard('postTimes',()=>scanPostTimes(document));
    guard('mediaGrid',()=>scanMediaGrid(document));
    guard('postTimeTick',()=>ensurePostTimeTick());
    guard('downloads',()=>mediaDownloader?.update());
    guard('screenshot',()=>postScreenshot?.update());
    guard('expDeferMedia',()=>updateExperimentalMedia(document));
    guard('starPrompt',()=>starPrompt?.update());
    guard('sidebarLiquids',()=>{
      for(const effect of sidebarLiquids){
        const panel=effect.kind==='nav'?markedNavPanel:markedSidebarSurface;
        // With only the floating search left of the sidebar, the search box draws its own glass instead of the panel.
        effect.controller.update(panel?.getClientRects().length&&!(effect.kind==='right'&&root.getAttribute('data-xm-floating-search')==='true')?panel:null);
        mark(panel,'rail-renderer',sidebarStates.get(effect.kind)?.renderer||'off');
      }
    });
    guard('shareMenu',()=>updateShareMenu());
    guard('interfaceGlass',()=>updateInterfaceGlass());
    guard('magneticCursor',()=>magneticCursor?.update());
    guard('tabPreferences',()=>enforceTabPreferences());
    lastRoute=route;
  }

  let themeRGB=[255,255,255];
  function updateTheme() {
    const html=getComputedStyle(root);
    const theme=root.getAttribute('data-theme');
    let bg=html.getPropertyValue('--x-bg-primary').trim()||document.body?.style.backgroundColor||html.getPropertyValue('--body-bg-color').trim()||initialBackground;
    if(!bg||bg==='transparent'||bg==='rgba(0, 0, 0, 0)')bg=theme==='dark'?'rgb(0,0,0)':'rgb(255,255,255)';
    let rgb;
    if(bg.startsWith('#')){let hex=bg.slice(1);if(hex.length===3||hex.length===4)hex=[...hex].map(c=>c+c).join('');rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));}
    else rgb=bg.match(/[\d.]+/g)?.slice(0,3).map(Number);
    if(!rgb||rgb.length!==3||rgb.some(n=>!Number.isFinite(n)))rgb=theme==='dark'?[0,0,0]:[255,255,255];
    themeRGB=rgb;
    const dark=(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)<128;
    const vars={'--xm-rgb':rgb.join(' '),'--xm-panel':`rgb(${rgb.join(' ')})`,'--xm-text':dark?'#eff3f4':'#0f1419','--xm-muted':dark?'#a0a6ac':'#59636b','--xm-line':dark?'#34383c':'#d8dde0','--xm-hover':dark?'#24272b':'#f1f3f4','--xm-error':dark?'#ff9d9d':'#bb2626','--xm-scheme':dark?'dark':'light'};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
  }
  let scheduled=false,pendingVisibleRefresh=false;
  const CELL='[data-testid="cellInnerDiv"]';
  const TIMELINE_CELL='[data-testid="cellInnerDiv"],li[data-index]:not(article *)';
  // The timeline cells a batch touches, or null when anything outside them changed and the layout needs a full refresh.
  function timelineCells(records){
    if(!Array.isArray(records)||!records.length)return null;
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');if(!primary)return null;
    const cells=new Set();
    for(const record of records){
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      const cell=target?.closest(TIMELINE_CELL);
      if(cell){if(!primary.contains(cell))return null;cells.add(cell);continue;}
      if(record.type!=='childList'||!primary.contains(target))return null;
      if(!record.addedNodes.length&&!record.removedNodes.length)return null;
      for(const node of record.addedNodes){if(!(node instanceof Element&&node.matches(TIMELINE_CELL)))return null;cells.add(node);}
      for(const node of record.removedNodes){if(!(node instanceof Element&&node.matches(TIMELINE_CELL)))return null;}
    }
    return cells;
  }
  // Relative times and video clocks stay quiet, but edited posts can change their filter match.
  const quietText=record=>{
    if(record.type!=='characterData')return false;
    const parent=record.target.parentElement;
    if(parent?.closest('time,[data-testid="videoPlayer"],[data-testid="videoComponent"],[role="slider"]'))return true;
    return !!parent?.closest('article')&&!(settings.enabled&&(keywordRules.length&&parent.closest(`${POST_TEXT},${POST_NAME}`)||parent.closest('[data-xm-plain-count]')));
  };
  // Nodes this script and the glass library add, and nodes that never change the layout (X's script chunks, tracking frames).
  const OWN='.lg-surface,.lg-defs,.lg-cursor,.xm-nav-slide,.xm-nav-shadow,.xm-nav-viewport,.xm-nav-mask,.xm-nav-body,.xm-nav-glass-anchor,.xm-nav-glass-edge,[data-xm-download],[data-xm-reveal],[data-xm-count-link],#xm-wallpaper,#xm-style,#xm-pre-style,#xm-custom-style,#xm-settings,#xm-launcher,#xm-picker-box,#xm-shot-studio';
  const inert=node=>node.nodeType!==1?node.nodeType===8:node.matches(OWN)||/^(SCRIPT|IFRAME|NOSCRIPT)$/.test(node.tagName)||node.matches('link[rel~="preload"],link[rel~="modulepreload"],link[rel~="prefetch"]');
  const withoutLibraryClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!name.startsWith('lg-')).sort().join(' ');
  const withoutOwnVariables=value=>(value||'').split(';').map(part=>part.trim()).filter(part=>part&&!/^--(xm|lg)-/.test(part)).join(';');
  function ignorable(record){
    // The library flags the page while it scrolls or hides the cursor; X's own class changes still count.
    if(record.type==='attributes'&&record.attributeName==='class'&&(record.target===root||record.target===document.body))return withoutLibraryClasses(record.oldValue)===withoutLibraryClasses(record.target.getAttribute('class'));
    // The variables this script writes on <html> (theme colours, reading tone) do not need another pass.
    if(record.type==='attributes'&&record.attributeName==='style'&&record.target===root)return withoutOwnVariables(record.oldValue)===withoutOwnVariables(root.getAttribute('style'));
    const target=record.target.nodeType===1?record.target:record.target.parentElement;
    if(target===host||target===launcherHost||target?.closest(OWN))return true;
    if(record.type!=='childList')return false;
    const added=record.addedNodes,removed=record.removedNodes;
    if(!added.length&&!removed.length)return false;
    for(const node of added)if(!inert(node))return false;
    for(const node of removed)if(!inert(node))return false;
    return true;
  }
  const PAGE_ADDED='main,nav[aria-label="Primary"],nav:has(a[href="/home"]),[data-app-frame-nav],[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],textarea[aria-multiline="true"],[data-testid="toolBar"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"],[data-slot="xds-dock"]';
  function hasPageAdded(records){
    for(const record of records){
      if(record.type!=='childList'||!record.addedNodes.length)continue;
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      if(target?.closest(TIMELINE_CELL))continue;
      for(const node of record.addedNodes){
        if(node instanceof Element&&!node.matches(TIMELINE_CELL)&&(node.matches(PAGE_ADDED)||node.querySelector(PAGE_ADDED)))return true;
      }
    }
    return false;
  }
  function schedule(records=[]) {
    if(!booted)return;
    if(document.hidden){pendingVisibleRefresh=true;syncDocumentTitle();return;}
    if(Array.isArray(records)&&records.length){records=records.filter(record=>!quietText(record)&&!ignorable(record));if(!records.length)return;}
    if(location.pathname!==lastRoute||(Array.isArray(records)&&records.length&&hasPageAdded(records))){refresh();return;}
    const cells=timelineCells(records);
    if(cells){queueCells(cells);return;}
    if(scheduled)return;scheduled=true;
    // Before the next paint, so new parts of X never show a frame without their markers; under steady churn at most every 100ms.
    const run=()=>{scheduled=false;refresh();},wait=lastFullRefresh+100-performance.now();
    if(wait>0)setTimeout(()=>requestAnimationFrame(run),wait);else requestAnimationFrame(run);
  }
  function isGlassCandidate(node){
    if(!node.matches(INTERFACE_GLASS))return false;
    const role=node.getAttribute('role');
    if(role==='tablist')return !!node.querySelector('[role="tab"]');
    if(role==='tooltip')return !!node.querySelector('img');
    return true;
  }
  // Starts once <body> exists: X's content, <body> and <head> changes.
  function observePage(){
    // Observe X's changing content, not the attributes this script writes itself.
    new MutationObserver(records=>guard('observer:body',()=>{
      if(document.hidden){pendingVisibleRefresh=true;return;}
      let shareDirty=false,glassDirty=false;
      const checkGlass=settings.enabled&&settings.sidebarMode!=='solid';
      for(const record of records){
        if(!shareDirty&&record.attributeName==='aria-expanded'&&record.target.matches('article [aria-haspopup="menu"]'))shareDirty=true;
        if(record.type==='attributes'){
          if(checkGlass&&!glassDirty&&!record.target.closest('article')&&isGlassCandidate(record.target))glassDirty=true;
        }else if(record.addedNodes.length){
          const target=record.target instanceof Element?record.target:record.target.parentElement;
          if(!target?.closest('article')){
            for(const node of record.addedNodes){
              if(!(node instanceof Element))continue;
              if(node.matches('[data-testid="inlinePrompt"]')||node.querySelector('[data-testid="inlinePrompt"]'))guard('observer:prompts',()=>markPrompts(node));
              if(checkGlass&&!glassDirty&&!node.matches('article')&&(isGlassCandidate(node)||!node.matches(TIMELINE_CELL)&&[...node.querySelectorAll(INTERFACE_GLASS)].some(isGlassCandidate)))glassDirty=true;
            }
          }
        }
      }
      if(root.dataset.xmAutoSort==='true'||sortPhase||replyPhase)guard('observer:autoSort',()=>stepAutoSort());
      if(shareDirty||glassDirty)guard('observer:shareMenu',()=>updateShareMenu());
      // Apply popup material in the mutation microtask, before its first paint.
      if(glassDirty)guard('observer:interfaceGlass',()=>updateInterfaceGlass());
      schedule(records);
    })).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-open','hidden','aria-hidden','aria-expanded','href','data-href','datetime']});
    new MutationObserver(records=>guard('observer:bodyAttr',()=>schedule(records))).observe(document.body,{attributes:true,attributeOldValue:true,attributeFilter:['style','class']});
    if(document.head)new MutationObserver(records=>guard('observer:head',()=>schedule(records))).observe(document.head,{childList:true,characterData:true,subtree:true});
    document.addEventListener('visibilitychange',()=>guard('event:visibility',()=>{if(!document.hidden&&pendingVisibleRefresh){pendingVisibleRefresh=false;schedule();}}));
  }
  new MutationObserver(records=>guard('observer:root',()=>{
    // X hydration replaces the root attributes after document-end (including <html lang>).
    if(root.dataset.xmEnabled!==String(settings.enabled)||root.style.getPropertyValue('--xm-width')!==`${settings.width}px`){apply();if(booted)updateTheme();}
    if(records.some(r=>r.attributeName==='lang')&&settings.language==='auto'&&typeof relocalizeAll==='function')relocalizeAll();
    schedule(records);
  })).observe(root,{attributes:true,attributeOldValue:true,attributeFilter:['data-theme','class','style','lang','data-xm-enabled']});
  window.addEventListener('popstate',()=>guard('event:popstate',()=>schedule()));
  window.addEventListener('pageshow',()=>guard('event:pageshow',()=>schedule()));
  window.addEventListener('resize',()=>guard('event:resize',()=>{if(typeof invalidateLayoutCaches==='function')invalidateLayoutCaches();schedule();}));
  let scrolledState=false;
  const syncScrolled=()=>{const next=(scrollY>8)||((markedPrimary?.scrollTop||0)>8);if(next!==scrolledState){scrolledState=next;root.dataset.xmScrolled=String(next);}};
  syncScrolled();
  window.addEventListener('scroll',syncScrolled,{passive:true,capture:true});
  document.addEventListener('load',event=>guard('event:mediaLoad',()=>{
    if(!settings.enabled||!(settings.mediaDownloadEnabled||settings.imageGrid))return;
    if(!(event.target instanceof HTMLImageElement&&/^https:\/\/pbs\.twimg\.com\/(?:media\/|(?:ext_tw|amplify|tweet)_video_thumb\/)/.test(event.target.currentSrc||event.target.src)))return;
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');
    if(!primary||location.pathname!==lastRoute||!primary.contains(event.target))return;
    const cell=event.target.closest(TIMELINE_CELL);
    if(cell)queueCells([cell]);
    else if(event.target.closest('article'))schedule();
  }),true);
  if(typeof GM_addValueChangeListener==='function'){
    GM_addValueChangeListener(KEY,(_key,_old,value,remote)=>{if(remote){imageRequest++;const incoming=normalize(value),reset=incoming.liquidTier!==settings.liquidTier,resetSidebar=incoming.sidebarTier!==settings.sidebarTier;if(typeof applyRemoteSettings==='function')applyRemoteSettings(incoming);else settings=incoming;if(reset)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply();refresh();updateVideoAudio();syncUI();}});
    GM_addValueChangeListener(SYNC_META_KEY,(_key,_old,value,remote)=>{if(remote){for(const [key,stamp] of Object.entries(value?.fields||{})){const old=syncMeta.fields[key];if([...Object.keys(DEFAULTS),'videoVolume'].includes(key)&&Number.isSafeInteger(stamp?.at)&&stamp.at>=0&&typeof stamp.device==='string'&&/^[-\w]{0,80}$/.test(stamp.device)&&(!old||stamp.at>old.at||stamp.at===old.at&&stamp.device>old.device))syncMeta.fields[key]={at:stamp.at,device:stamp.device};}syncController?.changed();}});
    GM_addValueChangeListener(SYNC_CONFIG_KEY,(_key,_old,_value,remote)=>{if(remote){const old=syncConfig;syncConfig=loadSyncConfig();syncMessage='';syncConnectionUI();if(old.provider!==syncConfig.provider||old.auto!==syncConfig.auto||JSON.stringify(old[old.provider])!==JSON.stringify(syncConfig[syncConfig.provider]))syncController?.changed();}});
    GM_addValueChangeListener(DOWNLOAD_KEY,(_key,_old,value,remote)=>{if(remote){const merged=mergeDownloadHistory(downloadHistory,value);downloadHistory=merged;try{if(JSON.stringify(merged)!==JSON.stringify(normalizeDownloadHistory(value)))GM_setValue(DOWNLOAD_KEY,merged);}catch{}syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(DOWNLOAD_DELETED_KEY,(_key,_old,value,remote)=>{if(remote){downloadDeleted=mergeDownloadDeleted(downloadDeleted,value);downloadHistory=pruneDownloadHistory(downloadHistory,downloadDeleted);syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(AUDIO_KEY,(_key,_old,value,remote)=>{if(remote&&(value===null||validVolume(value))){videoVolume=value;updateVideoAudio();syncVideoVolume();}});
  }
  // Liquid Glass and the magnetic cursor come from @tw527e/liquid-glass (MIT, Copyright (c) 2026 TW527E), inlined before this script's body.
  /*
   * MIT License
   *
   * Copyright (c) 2026 X Minimal contributors
   * Copyright (c) 2026 TW527E
   * Copyright (c) 2026 Shohei Ohtaki
   * Copyright © 2024 - 2025 ChinaGodMan & molanp,Inc
   *
   * Permission is hereby granted, free of charge, to any person obtaining a copy
   * of this software and associated documentation files (the "Software"), to deal
   * in the Software without restriction, including without limitation the rights
   * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   * copies of the Software, and to permit persons to whom the Software is
   * furnished to do so, subject to the following conditions:
   *
   * The above copyright notice and this permission notice shall be included in all
   * copies or substantial portions of the Software.
   *
   * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   * SOFTWARE.
   */
  // Deterministic component-to-cursor mapping for X and X-Minimal's own shadow-DOM studios.
  // Explicitly annotated elements ([data-lg-cursor]) are honored verbatim; X's own DOM is
  // filtered cleanly so photos, cards, text fields, range sliders and large wrappers never false-snap.
  function createMagneticCursor(getEnabled, getHideNative) {
    const TEXT_EDITABLE = 'input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="password"],[type="tel"],[type="number"],:not([type])):not(:disabled),textarea:not(:disabled),[contenteditable=""],[contenteditable="true"]';
    const NATIVE_ONLY = 'select,input[type="range"],input[type="color"],iframe,object,embed,[data-lg-cursor="native"]';
    const SELECTOR = [
      '[data-lg-cursor]:not([data-lg-cursor="off"]):not([data-lg-cursor="native"])',
      'a[href]',
      'button',
      '[role="button"]',
      '[role="link"]',
      '[role="slider"]',
      '[role="menuitem"]',
      '[role="menuitemcheckbox"]',
      '[role="menuitemradio"]',
      '[role="option"]',
      '[role="tab"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="switch"]',
      'summary',
      'label:has(input:is([type="checkbox"],[type="radio"]))',
    ].join(',');
    const IGNORE = '[data-lg-cursor="off"],:disabled,[aria-disabled="true"],[data-disabled]';
    const VIDEO = '[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]';
    const SLIDER = '[role="slider"]';
    const NON_SNAP_CARD = '[data-testid="quoteTweet"],[data-slot="embedded-tweet-frame"],[data-slot="xds-embedded-tweet-frame"],[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-testid="tweetPhoto"]';
    const AVATAR_LINK = '[data-testid^="UserAvatar"],[data-testid="Tweet-User-Avatar"]';

    let handle = null, chat = null, star = null, shot = null, shown = false, hidden = false, disposed = false;
    let navState = '', movingPanel = null, navFrame = 0;
    const movingProperties = new Set();
    const navEvents = ['transitionrun', 'transitionend', 'transitioncancel'];

    function stopTracking() {
      cancelAnimationFrame(navFrame);
      navFrame = 0;
      movingPanel = null;
      movingProperties.clear();
    }

    function settleNav() {
      if (!handle?.enabled || navFrame) return;
      navFrame = requestAnimationFrame(() => { navFrame = 0; handle?.refresh(); });
    }

    function trackPanel() {
      if (!handle?.enabled || !movingPanel?.isConnected || !movingPanel.hasAttribute('data-xm-nav-panel')) {
        stopTracking();
        settleNav();
        return;
      }
      // Invalidate the cached target rect without releasing the magnet on every frame.
      window.dispatchEvent(new Event('lg:shift'));
      navFrame = requestAnimationFrame(trackPanel);
    }

    function onNavTransition(event) {
      const { target, propertyName } = event;
      if (event.pseudoElement || (propertyName !== 'width' && propertyName !== 'translate')) return;
      if (event.type === 'transitionrun') {
        if (!handle?.enabled || !target.matches?.('[data-xm-nav-panel]')) return;
        if (target !== movingPanel) stopTracking();
        movingPanel = target;
        movingProperties.add(propertyName);
        if (!navFrame) navFrame = requestAnimationFrame(trackPanel);
      } else if (target === movingPanel && movingProperties.delete(propertyName) && !movingProperties.size) {
        stopTracking();
        settleNav();
      }
    }

    function sliderRail(slider) {
      const box = slider.getBoundingClientRect(), parent = slider.parentElement?.getBoundingClientRect();
      if (box.width <= 64 && box.height <= 64 && parent && parent.width > 0 && parent.height > 0) {
        if (parent.height <= 12 && parent.width > box.width * 1.5) return { rect: parent, vertical: false };
        if (parent.width <= 12 && parent.height > box.height * 1.5) return { rect: parent, vertical: true };
      }
      const vertical = slider.getAttribute('aria-orientation') === 'vertical' || box.height > box.width;
      const rect = [...slider.children].map(e => e.getBoundingClientRect()).find(
        r => r.width > 0 && r.height > 0 && (vertical ? r.width <= 12 && r.height >= box.height * .7 : r.height <= 12 && r.width >= box.width * .7)
      ) || box;
      return { rect, vertical };
    }

    // Only used for compact X icon buttons (like/repost/reply/more/close) to align with X's inner hover circle.
    function roundIconLayer(target) {
      if (!(target instanceof Element)) return null;
      const box = target.getBoundingClientRect();
      if (!box.width || !box.height || box.width > 64 || box.height > 64) return null;
      const isRound = element => {
        const r = element.getBoundingClientRect();
        if (r.width < 18 || r.height < 18 || r.width > 56 || r.height > 56) return false;
        if (Math.abs(r.width - r.height) > 6) return false;
        const corner = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
        return corner >= Math.min(r.width, r.height) / 2 - 1;
      };
      if (isRound(target)) return target;
      let checked = 0;
      for (const el of target.querySelectorAll('div,span')) {
        if (++checked > 10) break;
        if (isRound(el)) return el;
      }
      return null;
    }

    function resolve(el) {
      if (!(el instanceof Element)) return null;
      // Release stale magnetic snap while nav items are sliding; re-snap cleanly once settled.
      if (root.dataset.xmNavAnimating === 'true' && el.closest('[data-xm-nav-panel]')) return null;

      // Never steal focus from editable inputs/textareas or native sliders/selects.
      if (el.closest(TEXT_EDITABLE) || el.closest(NATIVE_ONLY)) return null;

      const hit = el.closest(SELECTOR);
      if (!hit || hit.closest(IGNORE)) return null;

      // Never snap a label that wraps a text field, range slider, or select.
      if (hit.tagName === 'LABEL' && hit.querySelector(`${TEXT_EDITABLE},${NATIVE_ONLY}`)) return null;

      // Explicitly mapped X-Minimal studio / star / launcher controls: trust exact element.
      if (hit.hasAttribute('data-lg-cursor')) return hit;

      // Skip whole posts or links containing an article.
      if (hit.matches('article') || hit.querySelector('article')) return null;

      // Video player: allow only bottom control bar buttons & custom ARIA sliders; never cover the video frame.
      const isSlider = hit.matches(SLIDER);
      const frame = el.closest(VIDEO);
      if (frame) {
        const r = hit.getBoundingClientRect(), box = frame.getBoundingClientRect();
        const edge = box.bottom - Math.min(84, box.height / 3);
        const isControl = hit.matches('button,[role="button"]') || isSlider;
        const rail = isSlider ? sliderRail(hit) : null;
        const inBottom = !!hit.closest('[class~="group/controls"],[data-testid="videoControls"],[data-testid="videoPlayerControls"]')
          || r.top >= edge
          || (rail?.vertical && rail.rect.bottom >= edge && rail.rect.top >= box.top);
        if (!isControl || !inBottom || (!isSlider && r.height > 64) || (r.width >= box.width * .85 && r.height >= box.height * .75)) return null;
      }
      if (isSlider) return { getBoundingClientRect: () => sliderRail(hit).rect };

      // Do not snap over tweet photos or large quote/link preview containers (independent controls inside them still snap).
      if (hit.matches(NON_SNAP_CARD)) return null;
      const hitPhoto = el.closest('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="videoComponent"]');
      if (hitPhoto && (hit === hitPhoto || hit.contains(hitPhoto))) return null;
      if (hit.matches('a[href]') && (/\/photo\/\d+(?:[/?#]|$)/.test(hit.getAttribute('href') || '') || hit.closest('[data-testid="tweetPhoto"]'))) return null;
      if (hit.matches('a[href],[role="link"]') && hit.querySelector('img,video') && !hit.closest(AVATAR_LINK)) {
        const r = hit.getBoundingClientRect();
        if (r.width > 120 && r.height > 80) return null;
      }

      // X left navigation items: snap onto the visible inner pill.
      if (hit.closest('[data-xm-nav]')) {
        return hit.querySelector(':scope > .outline-focus,:scope > div,:scope > span') || hit;
      }

      // Post action bar & small icon buttons: snap onto X's inner hover circle when present.
      const box = hit.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      // Avoid snapping giant unannotated containers / banners.
      if ((box.width > 520 && box.height > 92) || box.height > 140) return null;

      if (hit.matches('button,[role="button"]') && (hit.closest('[role="group"]') || (box.width <= 56 && box.height <= 56))) {
        return roundIconLayer(hit) || hit;
      }
      if (hit.closest(AVATAR_LINK) && box.width <= 80 && box.height <= 80) return hit;

      return hit;
    }

    function radius(target) {
      if (!(target instanceof Element)) return undefined;
      if (target.dataset.lgCursorRadius !== undefined) return Number(target.dataset.lgCursorRadius);
      if (target.closest(AVATAR_LINK)) return 999;
      if (target.matches('[role="tab"]')) return 12;
      if (target.matches('[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"]')) return 10;
      const box = target.getBoundingClientRect();
      if (box.width > 0 && box.height > 0 && box.width <= 56 && box.height <= 56 && Math.abs(box.width - box.height) <= 6) {
        const r = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
        if (r >= Math.min(box.width, box.height) / 2 - 1) return 999;
      }
      return undefined;
    }

    function variant(target) {
      if (!(target instanceof Element)) return undefined;
      if (target.closest('[data-xm-nav]') || target.id === 'launcher') return 'nav';
      if (target.matches(SLIDER)) return 'slider';
      return undefined;
    }

    function syncRoot(prev, next) {
      if (prev === next) return { root: prev, changed: false };
      if (prev) handle.removeRoot(prev);
      if (next) handle.addRoot(next);
      return { root: next, changed: true };
    }

    function update() {
      if (disposed) return;
      const on = !!getEnabled();
      if (!handle) {
        if (!on || typeof LiquidGlass === 'undefined') return;
        LiquidGlass.injectStyles(document, { components: false });
        hidden = !!getHideNative();
        handle = LiquidGlass.initCursor({
          hideNative: hidden,
          selector: SELECTOR,
          ignore: IGNORE,
          resolve,
          variant,
          radius,
          roots: [shadow, launcherShadow],
        });
        for (const type of navEvents) document.addEventListener(type, onNavTransition, true);
      }
      if (hidden !== !!getHideNative()) { hidden = !hidden; handle.setHideNative(hidden); }
      let changed = shown !== on;
      shown = on;
      handle.setEnabled(on);
      if (!handle.enabled && navFrame) stopTracking();
      // Pinning, mode changes, animation start and settle re-pick the hovered target without per-frame lg:shift churn.
      const { xmNavExpanded, xmNavCompact, xmNavAlignLeft, xmFloatingSidebars, xmNavAnimating } = root.dataset;
      const state = [xmNavExpanded, xmNavCompact, xmNavAlignLeft, xmFloatingSidebars, xmNavAnimating, root.style.getPropertyValue('--xm-nav-expand-w')].join('|');
      if (state !== navState && !changed) settleNav();
      navState = state;
      const r1 = syncRoot(chat, chatRoot); chat = r1.root; changed ||= r1.changed;
      const r2 = syncRoot(star, starPrompt?.root?.() || null); star = r2.root; changed ||= r2.changed;
      const r3 = syncRoot(shot, postScreenshot?.studioRoot?.() || null); shot = r3.root; changed ||= r3.changed;
      if (changed) handle.refresh();
    }

    update();
    return { update, dispose() {
      disposed = true;
      for (const type of navEvents) document.removeEventListener(type, onNavTransition, true);
      stopTracking();
      handle?.destroy();
      handle = null;
    } };
  }
  // Liquid Glass is drawn by @tw527e/liquid-glass (inlined above this script's body). Each group below is one library
  // instance: its own tier, automatic step-down and remembered performance level. The timeline is one group; the
  // side rails, tabs, popups, composer and settings dialog share the other. All of them sample the same wallpaper.
  const glassGroups=new Map();
  function glassGroup(name,s){
    if(typeof LiquidGlass==='undefined')return null;
    const image=wallpaperImage||navImage;
    if(!image)return null;
    const background={image,fit:settings.backgroundFit,position:settings.backgroundPosition,dim:settings.backgroundDim/100,box:wallpaper};
    const backgroundKey=[navImageSource,background.fit,background.position,background.dim].join('|');
    const tier=s.tier??s.liquidTier??'auto',reduced=s.ignoreReducedTransparency?'ignore':'respect';
    let group=glassGroups.get(name);
    if(!group){
      LiquidGlass.injectStyles(document,{components:false});
      const lib=LiquidGlass.createLiquidGlass({
        background,tier,reducedTransparency:reduced,liteToggle:null,
        perf:{key:name==='timeline'?'x-minimal-liquid-performance':'x-minimal-ui-liquid-performance',rememberMs:5*3600000,
          storage:{get:key=>{try{return GM_getValue(key,null);}catch{return null;}},set:(key,value)=>{try{GM_setValue(key,value);}catch{}}}}
      });
      group={lib,backgroundKey,image,tier,reduced,frame:0,refresh(){if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.lib.refresh();});}};glassGroups.set(name,group);
      return group;
    }
    if(group.backgroundKey!==backgroundKey||group.image!==image){group.backgroundKey=backgroundKey;group.image=image;group.lib.setBackground(background);}
    if(group.tier!==tier){group.tier=tier;group.lib.setTier(tier);}
    if(group.reduced!==reduced){group.reduced=reduced;group.lib.setReducedTransparency(reduced);}
    return group;
  }
  // Keeps the shape of the inline controller this replaced, so every caller stays as it was: one controller per surface,
  // update(element) on each pass, and onState({renderer:'webgl'|'blur'|'solid'|'off',engine,reason,fade}) with the reason in
  // 繁體中文. renderer stays 'webgl' for both refracting paths, which the transparent-host selectors key on; engine tells the
  // compositor ('composite', no script while scrolling) from WebGL ('gl') for the settings page.
  function createLiquidGlass(getSettings,getImage,getThemeRGB,onState,options={}){
    const group=options.group||'timeline';
    const reasons={'not-visible':'此區域目前不在畫面內','context-lost':'WebGL 內容已中斷，暫用毛玻璃','reduced-transparency':'依系統減少透明度','forced-colors':'依系統高對比配色','backdrop-unavailable':'瀏覽器不支援背景模糊，使用實色','manual-lite':'第二層：只保留模糊','performance-lite':'效能自動降級到第二層','manual-move':'第一層：移動時隱藏折射邊','performance-move':'效能自動降級到第一層','image-unavailable':'背景圖片暫不可取樣，使用毛玻璃','image-security':'圖片未提供跨來源存取，使用毛玻璃','webgl-unavailable':'WebGL 暫不可用，使用毛玻璃','software-gpu':'未偵測到硬體加速，使用毛玻璃','composite-unfit':'玻璃過大或合成器準備失敗，改用 WebGL','composite-budget':'超過合成器的數量或像素上限，改用 WebGL'};
    let target=null,attached=null,surfaceKey='',lastState='',disposed=false;
    function emit(renderer,reason='',fade=false,engine=''){
      const state={renderer,engine,reason:reasons[reason]||(reason?`原因：${reason}`:''),fade:!!fade};
      const key=JSON.stringify(state);if(key!==lastState){lastState=key;onState(state);}
    }
    function report(state,element){
      if(disposed||element!==target||element!==attached?.element||!element.isConnected)return;
      const refracting=!['off','blur','solid'].includes(state.renderer);
      // The compositor never hides its rim while moving: a move tier means nothing there, so it is not reported as one.
      const reason=state.renderer==='composite'&&/-move$/.test(state.reason||'')?'':state.reason;
      emit(refracting?'webgl':state.renderer,reason,state.renderer==='composite'?false:state.fade,refracting?state.renderer:'');
    }
    function detach(){surfaceKey='';if(attached){const {lib,element}=attached;attached=null;lib.remove(element);}}
    function render(){
      if(disposed)return;
      const s=getSettings();
      if(!s.enabled||s.timelineMode!=='liquid'||!(s.showBackground&&s.background)||!target?.isConnected){detach();emit('off');return;}
      const glass=glassGroup(group,s);
      if(!glass){detach();emit('blur','image-unavailable');return;}
      if(attached&&attached.lib!==glass.lib)detach();
      const root=target.getRootNode();if(root instanceof ShadowRoot)LiquidGlass.injectStyles(root,{components:false});
      const surface={blur:s.blur,opacity:s.opacity/100,tint:getThemeRGB(),radius:(typeof options.radius==='function'?options.radius():options.radius)??28,inset:options.inset||0,
        highlight:options.highlight!==false,compactEdges:!!options.compactEdges,zIndex:Number.isFinite(options.zIndex)?options.zIndex:-1,
        local:!!options.local,onState:report};
      // A number, measured on this layout pass: a function would make the library lay out the page again on every scroll.
      if(options.extendTop)surface.extendTop=Math.max(0,Number(options.extendTop())||0);
      // add/update redraws every surface of the group, so it only runs when this one's options change.
      const key=JSON.stringify(surface);
      if(!attached){attached={lib:glass.lib,element:target};surfaceKey=key;glass.lib.add(target,surface);}
      else if(key!==surfaceKey){surfaceKey=key;glass.lib.update(target,surface);}
      // The page changed around it (this runs on every layout pass): a surface can move without a scroll or resize.
      else glass.refresh();
    }
    return {
      update(element){if(element!==target){detach();target=element;lastState='';}render();},
      resetPerformance(){glassGroups.get(group)?.lib.resetPerformance();render();},
      dispose(){disposed=true;detach();}
    };
  }
  // Loudness balancing built from the browser's own audio nodes. Nothing runs on the audio path in script:
  // no worklet (X's content policy can refuse one) and no ScriptProcessor (it crackles whenever the page is busy).
  // Each video plays through source → gain → limiter → speakers. A K-weighted copy of the source goes to an
  // analyser that is read ten times a second to estimate loudness and steer the gain towards one level.
  // The element's own volume is applied before the source (checked in Chromium: volume 0.5 halves the level),
  // so loudness is measured as if at full volume and the player's volume still works as usual on top.
  function createAudioBalance(getEnabled, onState = () => {}) {
    const TARGET = -16;            // LUFS-like level every video is steered to
    const MAX_BOOST = 12;          // dB, quiet videos are raised at most this much
    const MAX_CUT = -15;           // dB, loud videos are lowered at most this much
    const SILENCE = -60;           // blocks below this are silence and are not measured
    const RELATIVE_GATE = 15;      // blocks this far under the running level are pauses, not program
    const LIMIT = -1.5;            // dBFS ceiling of the limiter
    const RATIO = 20;
    // DynamicsCompressorNode adds a fixed make-up gain (Web Audio spec); take it back out of our gain.
    const MAKEUP = -0.6 * (LIMIT + (0 - LIMIT) / RATIO);
    // The analyser holds ~85 ms of audio, so right after the player volume changes it still contains the old
    // level while the correction below uses the new one. Hold the measurement (and so the gain) until it settles.
    const VOLUME_SETTLE_MS = 400;
    const events = ['loadeddata', 'play', 'playing', 'pause', 'volumechange', 'emptied'];
    const byVideo = new WeakMap();
    const entries = new Set();
    let context = null, backend = 'idle', initError = '', lastState = '', disposed = false, timer = 0, buffer = null;

    const db = power => 10 * Math.log10(power);
    const amplitude = decibels => 10 ** (decibels / 20);

    function report() {
      const attached = [...entries];
      const enabled = Boolean(getEnabled()) && !disposed;
      const state = {
        backend,
        enabled,
        active: attached.filter(entry => entry.routed && !entry.error && enabled).length,
        attached: attached.length,
        pending: 0,
        waitingGesture: enabled && Boolean(context) && context.state !== 'running' && context.state !== 'closed' && attached.some(eligible),
        unsafe: attached.filter(entry => entry.video.readyState >= 2 && !safeMedia(entry.video)).length,
        error: initError || attached.find(entry => entry.error)?.error || ''
      };
      const key = JSON.stringify(state);
      if (key !== lastState) { lastState = key; onState(state); }
    }

    // A cross-origin source without CORS plays as silence once routed through Web Audio, so it is left alone.
    function safeMedia(video) {
      if (!video.currentSrc || video.readyState < 2) return false;
      try {
        const url = new URL(video.currentSrc, location.href);
        return url.protocol === 'data:' || url.origin === location.origin || Boolean(video.crossOrigin);
      } catch { return false; }
    }

    function eligible(entry) {
      const video = entry.video;
      return video.isConnected && safeMedia(video) && (entry.source || (!video.paused && !video.muted && video.volume > 0));
    }

    function ensureContext() {
      if (context || backend === 'unsupported') return context;
      const Context = window.AudioContext || window.webkitAudioContext;
      try {
        if (!Context) throw new Error('瀏覽器不支援網頁音訊處理');
        context = new Context();
        if (!context.createDynamicsCompressor || !context.createAnalyser) throw new Error('瀏覽器沒有可用的音量處理節點');
      } catch (error) {
        backend = 'unsupported';
        initError = error.message || '目前無法啟用音量平衡';
        context?.close().catch(() => {});
        context = null;
        report();
        return null;
      }
      backend = 'native';
      context.addEventListener('statechange', () => { report(); if (!disposed && context.state === 'running') update(); });
      return context;
    }

    function resetLevel(entry) {
      entry.energy = null;
      entry.blocks = 0;
      entry.applied = 0;
      if (entry.gain) {
        entry.gain.gain.cancelScheduledValues(context.currentTime);
        entry.gain.gain.setValueAtTime(amplitude(-MAKEUP), context.currentTime);
      }
    }

    function build(entry) {
      const source = context.createMediaElementSource(entry.video);
      const gain = context.createGain();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = LIMIT;
      limiter.knee.value = 0;
      limiter.ratio.value = RATIO;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.15;
      // K-weighting (ITU-R BS.1770): a high-pass for the rumble and a +4 dB shelf for presence.
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass'; highpass.frequency.value = 60; highpass.Q.value = 0.5;
      const shelf = context.createBiquadFilter();
      shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4;
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(highpass); highpass.connect(shelf); shelf.connect(analyser);
      gain.connect(limiter);
      Object.assign(entry, { source, gain, limiter, analyser });
      resetLevel(entry);
    }

    // Balanced: source → gain → limiter → speakers. Off: source → speakers, exactly the original sound.
    function route(entry, balanced) {
      if (!entry.source || entry.routed === balanced && entry.connected) return;
      try { entry.source.disconnect(entry.gain); } catch { /* not connected */ }
      try { entry.source.disconnect(context.destination); } catch { /* not connected */ }
      try { entry.limiter.disconnect(); } catch { /* not connected */ }
      if (balanced) {
        resetLevel(entry);
        entry.source.connect(entry.gain);
        entry.limiter.connect(context.destination);
      } else entry.source.connect(context.destination);
      entry.routed = balanced;
      entry.connected = true;
      schedulePoll();
    }

    function measure(entry) {
      const video = entry.video;
      if (!entry.routed || video.paused || video.muted || video.volume <= 0 || video.seeking) return;
      if (performance.now() - entry.volumeAt < VOLUME_SETTLE_MS) return;
      if (!buffer || buffer.length !== entry.analyser.fftSize) buffer = new Float32Array(entry.analyser.fftSize);
      entry.analyser.getFloatTimeDomainData(buffer);
      let power = 0;
      for (let i = 0; i < buffer.length; i++) power += buffer[i] * buffer[i];
      power /= buffer.length;
      if (!(power > 0)) return;
      // As if the player were at full volume: the user's volume is applied on top of the balanced level.
      const level = -0.691 + db(power) - 20 * Math.log10(video.volume);
      if (level < SILENCE) return;
      if (entry.energy !== null && level < db(entry.energy) - RELATIVE_GATE) return;
      // About 2 s to settle on a new video, then a slow 3 s average so speech and music do not pump.
      const weight = entry.blocks < 20 ? 0.25 : 0.035;
      const blockEnergy = 10 ** (level / 10);
      entry.energy = entry.energy === null ? blockEnergy : entry.energy + (blockEnergy - entry.energy) * weight;
      entry.blocks++;
      if (entry.blocks < 2) return;
      const wanted = Math.max(MAX_CUT, Math.min(MAX_BOOST, TARGET - db(entry.energy)));
      if (Math.abs(wanted - entry.applied) < 0.25) return;
      // Turning down is quicker than turning up, so a loud start does not blast and quiet parts do not swell.
      const timeConstant = wanted < entry.applied ? 0.15 : 1.2;
      entry.gain.gain.cancelScheduledValues(context.currentTime);
      entry.gain.gain.setTargetAtTime(amplitude(wanted - MAKEUP), context.currentTime, timeConstant);
      entry.applied = wanted;
    }

    function schedulePoll() {
      const needed = !disposed && [...entries].some(entry => entry.routed && !entry.video.paused);
      if (needed && !timer) timer = setInterval(() => {
        if (document.hidden) return;
        for (const entry of entries) {
          try { measure(entry); } catch { /* one video must not stop the others */ }
        }
        if (![...entries].some(entry => entry.routed && !entry.video.paused)) { clearInterval(timer); timer = 0; }
      }, 100);
      else if (!needed && timer) { clearInterval(timer); timer = 0; }
    }

    function sync(entry, event) {
      if (disposed) return;
      if (event?.type === 'emptied' && entry.routed) resetLevel(entry);
      if (event?.type === 'volumechange') entry.volumeAt = performance.now();
      const enabled = Boolean(getEnabled());
      if (!entry.source) {
        // Routing before the context runs would silence the video, so wait for a user gesture to start it.
        if (!enabled || entry.error || !eligible(entry) || !ensureContext() || context.state !== 'running') { report(); return; }
        try { build(entry); }
        catch (error) {
          entry.error = error.name === 'InvalidStateError' ? '影片已有其他音效處理，保留原音' : '目前無法處理這段影片，保留原音';
          report();
          return;
        }
      }
      if (context.state === 'suspended' && !entry.video.paused) context.resume().catch(() => {});
      route(entry, enabled && !entry.error);
      schedulePoll();
      report();
    }

    function attach(video) {
      if (disposed || !(video instanceof HTMLMediaElement)) return;
      let entry = byVideo.get(video);
      if (!entry) {
        entry = { video, source: null, gain: null, limiter: null, analyser: null, routed: false, connected: false, error: '', energy: null, blocks: 0, applied: 0, volumeAt: -Infinity, listening: false };
        entry.sync = event => sync(entry, event);
        byVideo.set(video, entry);
      }
      if (!entry.listening) {
        events.forEach(name => video.addEventListener(name, entry.sync));
        entry.listening = true;
      }
      entries.add(entry);
      sync(entry);
    }

    function update() {
      if (disposed) return;
      for (const entry of entries) {
        if (!entry.video.isConnected) {
          events.forEach(name => entry.video.removeEventListener(name, entry.sync));
          entry.listening = false;
          // A routed element keeps its direct path in case X moves it back into the page.
          if (entry.source) route(entry, false);
          entries.delete(entry);
        } else sync(entry);
      }
      schedulePoll();
      report();
    }

    // Called from a user gesture: the only moment a browser lets an AudioContext start.
    function resume() {
      if (disposed || !getEnabled() || ![...entries].some(eligible)) return;
      if (!ensureContext()) return;
      if (context.state !== 'running') context.resume().then(update).catch(() => {});
      else update();
    }

    function dispose() {
      disposed = true;
      if (timer) { clearInterval(timer); timer = 0; }
      for (const entry of entries) {
        events.forEach(name => entry.video.removeEventListener(name, entry.sync));
        if (entry.source) { entry.connected = false; route(entry, false); }
      }
      entries.clear();
      report();
    }

    return { attach, update, resume, dispose };
  }
  // Media resolution adapted from Twitter/X Media Downloader (MIT).
  // Copyright © 2024 - 2025 ChinaGodMan & molanp,Inc.
  function createMediaResolver() {
    const QUERY_ID = '2ICDjqPd81tulZcYrtpTuQ';
    const BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
    const FEATURES = {
      articles_preview_enabled: true,
      c9s_tweet_anatomy_moderator_badge_enabled: true,
      communities_web_enable_tweet_community_results_fetch: false,
      creator_subscriptions_quote_tweet_preview_enabled: false,
      creator_subscriptions_tweet_preview_api_enabled: false,
      freedom_of_speech_not_reach_fetch_enabled: true,
      graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
      longform_notetweets_consumption_enabled: false,
      longform_notetweets_inline_media_enabled: true,
      longform_notetweets_rich_text_read_enabled: false,
      premium_content_api_read_enabled: false,
      profile_label_improvements_pcf_label_in_post_enabled: true,
      responsive_web_edit_tweet_api_enabled: false,
      responsive_web_enhance_cards_enabled: false,
      responsive_web_graphql_exclude_directive_enabled: false,
      responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
      responsive_web_graphql_timeline_navigation_enabled: false,
      responsive_web_grok_analysis_button_from_backend: false,
      responsive_web_grok_analyze_button_fetch_trends_enabled: false,
      responsive_web_grok_analyze_post_followups_enabled: false,
      responsive_web_grok_image_annotation_enabled: false,
      responsive_web_grok_share_attachment_enabled: false,
      responsive_web_grok_show_grok_translated_post: false,
      responsive_web_jetfuel_frame: false,
      responsive_web_media_download_video_enabled: false,
      responsive_web_twitter_article_tweet_consumption_enabled: true,
      rweb_tipjar_consumption_enabled: true,
      rweb_video_screen_enabled: false,
      standardized_nudges_misinfo: true,
      tweet_awards_web_tipping_enabled: false,
      tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
      tweetypie_unmention_optimization_enabled: false,
      verified_phone_label_enabled: false,
      view_counts_everywhere_api_enabled: true
    };

    function mediaURL(value, host) {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password &&
          (!url.port || url.port === '443') ? url : null;
      } catch { return null; }
    }

    function photo(media, index) {
      const url = mediaURL(media.media_url_https, 'pbs.twimg.com');
      if (!url || !url.pathname.startsWith('/media/')) throw new Error('圖片網址無效。');
      url.pathname = url.pathname.replace(/:(?:thumb|small|medium|large|orig)$/, '');
      const suffix = url.pathname.match(/\.([a-z]+)$/i);
      const extension = (url.searchParams.get('format') || suffix?.[1] || 'jpg').toLowerCase();
      if (!['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(extension)) throw new Error('圖片格式不支援。');
      if (suffix) url.pathname = url.pathname.slice(0, -suffix[0].length);
      url.search = new URLSearchParams({format: extension, name: 'orig'}).toString();
      url.hash = '';
      return {url: url.href, extension, index};
    }

    function video(media, index) {
      const variants = Array.isArray(media.video_info?.variants) ? media.video_info.variants : [];
      const playable = variants.filter(variant => variant.content_type === 'video/mp4' && mediaURL(variant.url, 'video.twimg.com'));
      playable.sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
      if (!playable.length) throw new Error('找不到可下載的 MP4 影片。');
      const mapped = playable.map(variant => ({url: mediaURL(variant.url, 'video.twimg.com').href, bitrate: Number(variant.bitrate) || 0}));
      return {url: mapped[0].url, extension: 'mp4', index, variants: mapped};
    }

    function mediaItems(media) {
      if (!Array.isArray(media) || !media.length) throw new Error('這則貼文沒有可下載的圖片或影片。');
      return media.map((item, index) => {
        if (item?.type === 'photo') return photo(item, index + 1);
        if (item?.type === 'video' || item?.type === 'animated_gif') return video(item, index + 1);
        throw new Error('這則貼文包含目前不支援下載的媒體。');
      });
    }
    // Errors that mean the request shape is stale rather than the post being unavailable.
    const stale = message => Object.assign(new Error(message), {stale: true});
    let api = {queryId: QUERY_ID, features: FEATURES}, discovery = null;

    async function graphql(tweetId, cookies, current) {
      const headers = {
        authorization: `Bearer ${BEARER}`,
        'x-twitter-active-user': 'yes',
        'x-twitter-client-language': cookies.lang || 'en',
        'x-csrf-token': cookies.ct0
      };
      if (cookies.ct0.length === 32 && cookies.gt) headers['x-guest-token'] = cookies.gt;
      const url = new URL(`/i/api/graphql/${current.queryId}/TweetResultByRestId`, location.origin);
      url.searchParams.set('variables', JSON.stringify({
        tweetId, with_rux_injections: false, includePromotedContent: true, withCommunity: true,
        withQuickPromoteEligibilityTweetFields: true, withBirdwatchNotes: true, withVoice: true, withV2Timeline: true
      }));
      url.searchParams.set('features', JSON.stringify(current.features));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      let response, payload;
      try {
        response = await fetch(url.href, {headers, credentials: 'same-origin', signal: controller.signal});
        if (response.status === 429) throw new Error('X 暫時限制請求，請稍後重試。');
        if (response.status === 401 || response.status === 403) throw new Error('無法讀取這則貼文，請確認已登入且有存取權。');
        if ([400, 404, 410, 422].includes(response.status)) throw stale(`X 的媒體介面已變更（HTTP ${response.status}）。`);
        if (!response.ok) throw new Error(`讀取媒體失敗（HTTP ${response.status}）。`);
        try { payload = await response.json(); }
        catch { throw stale('X 回傳的媒體資料無效。'); }
      } catch (error) {
        if (controller.signal.aborted) throw new Error('讀取媒體逾時，請重試。');
        if (error?.name === 'TypeError') throw new Error('讀取媒體失敗，請檢查網路連線後重試。');
        throw error;
      } finally { clearTimeout(timeout); }
      const result = payload?.data?.tweetResult?.result;
      const tweet = result?.tweet || result;
      if (tweet?.__typename === 'TweetTombstone' || tweet?.__typename === 'TweetUnavailable') throw new Error('目前無法讀取這則貼文的媒體。');
      if (!tweet?.legacy) throw stale(payload?.errors?.length ? 'X 的媒體介面已變更。' : '目前無法讀取這則貼文的媒體。');
      return mediaItems(tweet.legacy.extended_entities?.media || tweet.legacy.entities?.media);
    }

    // The classic web bundle lists each GraphQL operation with its current ID and feature switches.
    function discover() {
      discovery ??= (async () => {
        const sources = new Set([...document.querySelectorAll('script[src]')].map(script => script.src));
        for (const entry of performance.getEntriesByType?.('resource') || []) sources.add(entry.name);
        const bundles = [...sources].filter(source => /^https:\/\/abs\.twimg\.com\/responsive-web\/client-web(?:-legacy)?\/main\.[\w-]+\.js$/.test(source));
        for (const source of bundles) {
          try {
            // A stalled CDN must not block the public-embed fallback below.
            const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 15000);
            let text;
            try {
              const response = await fetch(source, {credentials: 'omit', signal: abort.signal});
              if (!response.ok) continue;
              text = await response.text();
            } finally { clearTimeout(timer); }
            const match = text.match(/queryId:"([\w-]{8,64})",operationName:"TweetResultByRestId",operationType:"query",metadata:\{featureSwitches:\[([^\]]*)\]/);
            if (!match) continue;
            const switches = [...match[2].matchAll(/"(\w{1,100})"/g)].map(item => item[1]);
            return {queryId: match[1], features: Object.fromEntries(switches.map(key => [key, FEATURES[key] ?? false]))};
          } catch {}
        }
        return null;
      })();
      return discovery;
    }

    // Public embed endpoint. Works without the GraphQL query ID, but not for protected posts.
    function syndication(tweetId) {
      return new Promise((resolve, reject) => {
        if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('請更新腳本並允許 Tampermonkey 的跨站請求權限。')); return; }
        const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
        const url = `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=${encodeURIComponent(token)}&lang=en`;
        try {
          GM_xmlhttpRequest({url, method: 'GET', anonymous: true, timeout: 20000, redirect: 'error',
            onload: response => {
              try {
                if (response.status !== 200) throw new Error(`備用媒體來源無法讀取這則貼文（HTTP ${response.status}）。`);
                const tweet = JSON.parse(response.responseText);
                if (tweet?.__typename !== 'Tweet') throw new Error('備用媒體來源無法讀取這則貼文。');
                resolve(mediaItems(tweet.mediaDetails));
              } catch (error) { reject(error instanceof SyntaxError ? new Error('備用媒體來源回傳的資料無效。') : error); }
            },
            onerror: () => reject(new Error('備用媒體來源連線失敗。')),
            ontimeout: () => reject(new Error('備用媒體來源逾時。'))
          });
        } catch { reject(new Error('無法啟動備用媒體來源，請檢查 Tampermonkey 的跨站請求權限。')); }
      });
    }

    async function resolve(tweetId) {
      if (typeof tweetId !== 'string' || !/^\d{1,25}$/.test(tweetId)) throw new Error('貼文網址無效。');
      const cookies = Object.fromEntries(document.cookie.split(';').map(item => {
        const at = item.indexOf('=');
        return at < 0 ? ['', ''] : [item.slice(0, at).trim(), item.slice(at + 1).trim()];
      }));
      if (!cookies.ct0) return syndication(tweetId).catch(error => { throw new Error(`請先登入 X 再重試。（${error.message}）`); });
      let failure;
      try { return await graphql(tweetId, cookies, api); }
      catch (error) { if (!error.stale) throw error; failure = error; }
      const found = await discover();
      if (found && found.queryId !== api.queryId) {
        try { const media = await graphql(tweetId, cookies, found); api = found; return media; }
        catch (error) { if (!error.stale) throw error; }
      }
      try { return await syndication(tweetId); }
      catch (error) { throw new Error(`${failure.message}備用來源也失敗：${error.message}請更新 X 極簡後再試。`); }
    }
    return {resolve, photo};
  }

  // Cross-device storage. Credentials stay in this device's GM storage.
  const SYNC_DEFAULTS={...DEFAULTS,videoVolume:null};
  // A field this version can apply. Unknown or newer-format fields stay in the cloud copy untouched.
  function applicableSyncValue(key,value){
    if(key==='videoVolume')return value===null||validVolume(value);
    if(key==='mutedKeywords'||!Object.hasOwn(DEFAULTS,key))return false;
    if(key==='postActionOrder'){
      if(!Array.isArray(value))return false;
      const seen=new Set();
      for(const item of value){
        if(!DEFAULTS.postActionOrder.includes(item)||seen.has(item))return false;
        seen.add(item);
      }
      const legacy=DEFAULTS.postActionOrder.filter(k=>k!=='grok');
      return seen.size===DEFAULTS.postActionOrder.length||(seen.size===legacy.length&&legacy.every(k=>seen.has(k)));
    }
    if(key==='postActionHidden'){
      if(!Array.isArray(value))return false;
      const seen=new Set();
      for(const item of value){
        if(!DEFAULTS.postActionOrder.includes(item)||seen.has(item))return false;
        seen.add(item);
      }
      return true;
    }
    return JSON.stringify(normalize({[key]:value})[key])===JSON.stringify(value);
  }
  function normalizeSyncDocument(value){
    if(!value||value.format!=='x-minimal-sync'||value.version!==1||!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields))throw Error('雲端資料格式錯誤，已保留本機資料。');
    const fields=Object.create(null);
    for(const key of Object.keys(value.fields).sort()){
      const field=value.fields[key];
      if(!/^[A-Za-z]\w{0,63}$/.test(key))throw Error('雲端資料的欄位名稱無效，已保留本機資料。');
      if(!field||!Number.isSafeInteger(field.at)||field.at<0||field.at>8640000000000000||typeof field.device!=='string'||!/^[-\w]{0,80}$/.test(field.device))throw Error('雲端資料的版本標記無效。');
      if(field.value===undefined)throw Error('雲端設定內容無效，已保留本機資料。');
      let clean;try{clean=JSON.parse(JSON.stringify(field.value));}catch{throw Error('雲端設定內容無效，已保留本機資料。');}
      fields[key]={value:clean,at:field.at,device:field.device};
    }
    const downloadDeleted=normalizeDownloadDeleted(value.downloadDeleted??{});
    return {format:'x-minimal-sync',version:1,fields,downloadHistory:pruneDownloadHistory(normalizeDownloadHistory(value.downloadHistory??{},true),downloadDeleted),downloadDeleted};
  }
  function mergeSyncDocuments(a,b){
    a=normalizeSyncDocument(a);b=normalizeSyncDocument(b);
    const fields=Object.create(null);
    for(const key of [...new Set([...Object.keys(a.fields),...Object.keys(b.fields)])].sort()){
      const left=a.fields[key],right=b.fields[key];
      fields[key]=!left?right:!right?left:right.at>left.at||right.at===left.at&&right.device>=left.device?right:left;
    }
    const downloadDeleted=mergeDownloadDeleted(a.downloadDeleted,b.downloadDeleted);
    return {format:'x-minimal-sync',version:1,fields,downloadHistory:mergeDownloadHistory(a.downloadHistory,b.downloadHistory,downloadDeleted),downloadDeleted};
  }
  function syncURL(value,provider){
    if(typeof value!=='string'||value.length>2048)throw Error('請輸入有效的同步網址。');
    let url;try{url=new URL(value);}catch{throw Error('請輸入完整的同步網址。');}
    if(url.username||url.password||url.search||url.hash||url.protocol!=='https:')throw Error('同步網址需要 HTTPS，且不能包含帳密、查詢參數或片段。');
    if(provider==='drive'&&(url.origin!=='https://script.google.com'||!/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)))throw Error('請使用 Google Apps Script 的 /exec 部署網址。');
    return url.href;
  }
  function loadSyncConfig(){
    const out={provider:'drive',auto:false,drive:{url:'',key:''},webdav:{url:'',user:'',password:''},lastSuccess:0};
    try{
      const raw=GM_getValue(SYNC_CONFIG_KEY,{});
      if(raw?.provider==='webdav')out.provider='webdav';
      for(const provider of ['drive','webdav'])if(raw?.[provider]?.url){
        const url=syncURL(raw[provider].url,provider),entry=raw[provider];
        if(provider==='drive'&&typeof entry.key==='string'&&entry.key.length>=32&&entry.key.length<=256)out.drive={url,key:entry.key};
        if(provider==='webdav'&&typeof entry.user==='string'&&entry.user.length<=256&&!entry.user.includes(':')&&typeof entry.password==='string'&&entry.password.length<=2048)out.webdav={url,user:entry.user,password:entry.password};
      }
      out.auto=raw?.auto===true&&!!out[out.provider].url;
      if(Number.isSafeInteger(raw?.lastSuccess))out.lastSuccess=raw.lastSuccess;
    }catch{}
    return out;
  }
  function loadSyncMeta(){
    let raw={};try{raw=GM_getValue(SYNC_META_KEY,{})||{};}catch{}
    const fields=Object.create(null);
    for(const [key,stamp] of Object.entries(raw.fields||{}))if([...Object.keys(DEFAULTS),'videoVolume'].includes(key)&&Number.isSafeInteger(stamp?.at)&&stamp.at>=0&&typeof stamp.device==='string'&&/^[-\w]{0,80}$/.test(stamp.device))fields[key]={at:stamp.at,device:stamp.device};
    const device=typeof raw.device==='string'&&/^[-\w]{16,80}$/.test(raw.device)?raw.device:Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    return {device,fields};
  }
  function markSyncFields(previous,next){
    const changed=Object.keys(next).filter(key=>JSON.stringify(previous[key])!==JSON.stringify(next[key]));
    if(!changed.length)return;
    const at=Math.max(Date.now(),...Object.values(syncMeta.fields).map(stamp=>stamp.at+1));
    for(const key of changed)syncMeta.fields[key]={at,device:syncMeta.device};
    try{GM_setValue(SYNC_META_KEY,syncMeta);}catch{syncMessage='本機設定已變更，但同步版本紀錄儲存失敗。';}
  }
  function storageSnapshot(){
    const base=typeof persistedSettings==='function'?persistedSettings():settings;
    const fields=Object.create(null);
    for(const [key,value] of Object.entries({...base,videoVolume})){
      if(key==='mutedKeywords'||EXPERIMENTAL_KEYS.includes(key))continue;
      const stamp=syncMeta.fields[key]||{at:0,device:''};
      // Untouched defaults stay local, so older versions never see settings they do not know yet.
      if(stamp.at===0&&JSON.stringify(value)===JSON.stringify(SYNC_DEFAULTS[key]))continue;
      fields[key]={value,...stamp};
    }
    return normalizeSyncDocument({format:'x-minimal-sync',version:1,fields,downloadHistory,downloadDeleted});
  }
  let pendingCSS=null;
  function applySynchronized(document){
    const base=typeof persistedSettings==='function'?persistedSettings():settings;
    const next={...base},applied=[];
    for(const [key,field] of Object.entries(document.fields)){
      if(key==='videoVolume'||EXPERIMENTAL_KEYS.includes(key)||!applicableSyncValue(key,field.value))continue;
      if(key==='customCSS'&&field.value.trim()&&field.value!==base.customCSS){
        // CSS runs on x.com, so another device's stylesheet waits for confirmation here.
        pendingCSS={value:field.value,at:field.at,device:field.device};continue;
      }
      next[key]=key==='postActionOrder'||key==='postActionHidden'?normalize({[key]:field.value})[key]:field.value;applied.push(key);
    }
    if(pendingCSS&&(document.fields.customCSS?.value!==pendingCSS.value||base.customCSS===pendingCSS.value))pendingCSS=null;
    if(JSON.stringify(next)!==JSON.stringify(base)){
      if(typeof leaveCompare==='function')leaveCompare(true);
      if(!commit(next,'',false))throw Error('本機設定儲存失敗，雲端版本已保留。');
    }
    const volume=document.fields.videoVolume;
    if(volume&&applicableSyncValue('videoVolume',volume.value)){
      if(videoVolume!==volume.value&&!saveVideoVolume(volume.value,false))throw Error('本機音量儲存失敗。');
      applied.push('videoVolume');
    }
    if(JSON.stringify(document.downloadDeleted)!==JSON.stringify(downloadDeleted))saveDownloadDeleted(document.downloadDeleted);
    if(JSON.stringify(document.downloadHistory)!==JSON.stringify(downloadHistory))saveDownloadHistory(document.downloadHistory,false);
    for(const key of applied){const field=document.fields[key];syncMeta.fields[key]={at:field.at,device:field.device};}
    if(JSON.stringify(GM_getValue(SYNC_META_KEY,{}))!==JSON.stringify(syncMeta))GM_setValue(SYNC_META_KEY,syncMeta);syncUI();mediaDownloader?.update();
  }
  function syncPendingCSSUI(){
    const box=$('#css-pending');box.hidden=!pendingCSS;
    if(!pendingCSS)return;
    $('#css-pending-state').textContent=`另一部裝置在 ${new Date(pendingCSS.at).toLocaleString()} 更新了自訂 CSS（${pendingCSS.value.length} 字元）。自訂 CSS 會直接套用到 X 頁面，請先確認內容。`;
    if($('#css-pending-text').textContent!==pendingCSS.value)$('#css-pending-text').textContent=pendingCSS.value;
  }
  $('#css-accept').addEventListener('click',event=>{
    if(!event.isTrusted||!pendingCSS)return;
    const accepted=pendingCSS;pendingCSS=null;
    if(commit({...settings,customCSS:accepted.value},'',false)){
      syncMeta.fields.customCSS={at:accepted.at,device:accepted.device};
      try{GM_setValue(SYNC_META_KEY,syncMeta);}catch{}
      status('已套用雲端的自訂 CSS。');
    }
    syncPendingCSSUI();
  });
  $('#css-keep').addEventListener('click',event=>{
    if(!event.isTrusted||!pendingCSS)return;
    const rejected=pendingCSS;pendingCSS=null;
    // A stamp newer than the cloud copy makes this device's stylesheet win the next merge everywhere.
    syncMeta.fields.customCSS={at:Math.max(Date.now(),rejected.at+1,...Object.values(syncMeta.fields).map(stamp=>stamp.at+1)),device:syncMeta.device};
    try{GM_setValue(SYNC_META_KEY,syncMeta);}catch{}
    syncPendingCSSUI();syncController?.changed();status('已保留本機的自訂 CSS，下次同步會覆蓋雲端版本。');
  });
  // Unsaved edits in the connection form survive status updates; saving or switching services reloads it.
  let syncFormDirty=false,syncFormProvider='',syncRunning=false;
  for(const id of ['#sync-url','#sync-key','#sync-user','#sync-password'])$(id).addEventListener('input',()=>{
    if(syncFormDirty&&!syncMessage)return;
    syncFormDirty=true;syncMessage='';syncConnectionUI();
  });
  function syncFormUI(){
    const provider=syncConfig.provider,entry=syncConfig[provider];
    $('#sync-url-label').textContent=SYNC_URL_LABEL[provider];
    for(const field of shadow.querySelectorAll('[data-sync-provider]'))field.hidden=field.dataset.syncProvider!==provider;
    if(syncFormProvider!==provider){syncFormProvider=provider;syncFormDirty=false;clearSecretFields();}
    if(!syncFormDirty){$('#sync-url').value=entry.url;$('#sync-user').value=syncConfig.webdav.user;}
    $('#sync-key').placeholder=syncConfig.drive.key?t('syncKeySaved'):t('syncKeyHint');
    $('#sync-password').placeholder=syncConfig.webdav.password?t('syncPassSaved'):t('syncPassHint');
  }
  function renderSyncMessage(msg,lang){
    if(!msg)return '';
    if(typeof msg==='string')return msg;
    if(msg.key){
      const vars={...(msg.vars||{})};
      if(msg.time)vars.time=new Date(msg.time).toLocaleString(lang);
      if(msg.targetKey)vars.target=t(msg.targetKey);
      return t(msg.key,vars);
    }
    return msg.text||'';
  }
  function syncConnectionUI(){
    const provider=syncConfig.provider,entry=syncConfig[provider];
    syncFormUI();
    for(const option of shadow.querySelectorAll('[name="sync-provider"]'))option.checked=option.value===provider;$('#sync-auto').checked=syncConfig.auto;
    $('#sync-now').disabled=syncRunning||syncFormDirty;
    $('#sync-auto').disabled=syncFormDirty&&!syncConfig.auto;
    $('#sync-discard').hidden=!syncFormDirty;
    const destLabel=provider==='drive'?`Google Drive · ${entry.url}`:`WebDAV · ${entry.user} · ${entry.url}`;
    const destination=entry.url?t('syncDestSaved',{dest:destLabel}):t('syncDestNone');
    const warning=syncFormDirty?t('syncDraftWarn')+(syncConfig.auto?t('syncDraftAutoNote'):''):'';
    $('#sync-connection').textContent=warning+destination;
    const lang=typeof activeLang==='function'?activeLang():'en';
    $('#sync-state').textContent=renderSyncMessage(syncMessage,lang)||(syncConfig.lastSuccess?t('syncLastOk',{time:new Date(syncConfig.lastSuccess).toLocaleString(lang)}):t('syncNever'));
  }
  function persistSyncConfig(next){
    try{GM_setValue(SYNC_CONFIG_KEY,next);syncConfig=next;syncMessage=null;syncConnectionUI();return true;}
    catch{syncMessage={key:'syncConfigSaveFail'};syncConnectionUI();return false;}
  }
  // Reads the connection form. Empty secret fields keep the saved secret for the same address.
  function connectionFromForm(){
    const provider=syncConfig.provider,old=syncConfig[provider];
    const url=syncURL($('#sync-url').value.trim(),provider);
    if(provider==='drive'){
      const secret=$('#sync-key').value.trim()||url===old.url&&old.key;
      if(typeof secret!=='string'||secret.length<32||secret.length>256)throw Error('同步密鑰需要 32–256 個字元。');
      return {provider,entry:{url,key:secret}};
    }
    const user=$('#sync-user').value.trim();
    const secret=$('#sync-password').value||url===old.url&&user===old.user&&old.password;
    if(!user||user.length>256||user.includes(':')||typeof secret!=='string'||!secret||secret.length>2048)throw Error('請輸入有效的 WebDAV 帳號與應用程式密碼。');
    return {provider,entry:{url,user,password:secret}};
  }
  function clearSecretFields(){$('#sync-key').value='';$('#sync-password').value='';}
  function createStorageSync(){
    let timer=0,dirty=false,retryAt=0,failures=0,cache=null;
    function request(details){
      return new Promise((resolve,reject)=>{
        if(typeof GM_xmlhttpRequest!=='function'){reject(Error('請更新腳本並允許 Tampermonkey 的跨站請求權限。'));return;}
        if(details.data&&new Blob([details.data]).size>MAX_BACKUP+4096){reject(Error('同步資料超過 32 MiB；已保留本機資料。'));return;}
        let settled=false,handle;
        const finish=(error,response)=>{if(settled)return;settled=true;clearTimeout(deadline);error?reject(error):resolve(response);};
        const deadline=setTimeout(()=>{finish(Error('同步連線逾時，請稍後重試。'));handle?.abort();},20000);
        try{handle=GM_xmlhttpRequest({...details,anonymous:true,timeout:20000,
          onprogress:event=>{if(event.loaded>MAX_BACKUP+4096){finish(Error('雲端資料超過 32 MiB，已停止讀取。'));handle?.abort();}},
          onload:response=>{if(typeof response.responseText!=='string'||new Blob([response.responseText]).size>MAX_BACKUP+4096)finish(Error('雲端回應無效或過大。'));else finish(null,response);},
          onerror:()=>finish(Error('同步連線失敗，請檢查網址、網路與 Tampermonkey 權限。')),
          ontimeout:()=>finish(Error('同步連線逾時，請稍後重試。')),onabort:()=>finish(Error('同步連線已中止。'))});}
        catch{finish(Error('無法啟動同步，請檢查 Tampermonkey 的跨站請求權限。'));}
      });
    }
    function json(response){try{return JSON.parse(response.responseText);}catch{throw Error('雲端回應不是有效的同步 JSON，已保留本機資料。');}}
    async function drive(config,action,data,revision){
      const connection=config.drive,response=await request({url:connection.url,method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain;charset=UTF-8'},data:JSON.stringify({version:1,key:connection.key,action,data,revision})});
      if(response.status!==200)throw Error(`Google Drive 同步失敗（HTTP ${response.status}）。`);
      if(response.finalUrl&&!/^https:\/\/(script\.google\.com|script\.googleusercontent\.com)\//.test(response.finalUrl))throw Error('Google Drive 回應的來源不符。');
      const result=json(response);
      if(result.error==='conflict')return {conflict:true};
      if(!result.ok)throw Error(({unauthorized:'Google Drive 同步密鑰錯誤。','not-configured':'請先執行 Apps Script 的 configureSync。',invalid:'Google Drive 收到的同步資料無效。'})[result.error]||'Google Drive 同步服務發生錯誤，請稍後重試。');
      if(!Number.isSafeInteger(result.revision)||result.revision<0||action==='read'&&!result.unchanged&&(result.revision===0?result.data!==null:!result.data))throw Error('Google Drive 同步版本無效。');
      return result;
    }
    function webdavHeaders(config){
      const bytes=new TextEncoder().encode(`${config.webdav.user}:${config.webdav.password}`);
      return {Authorization:`Basic ${btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))}`};
    }
    async function read(config,previous){
      if(config.provider==='drive'){
        const result=await drive(config,'read',undefined,previous?.revision);
        if(!result.unchanged)return result;
        if(previous&&previous.revision===result.revision)return previous;
        throw Error('Google Drive 同步版本無效。');
      }
      const headers={...webdavHeaders(config),'Cache-Control':'no-cache'};
      if(previous?.revision)headers['If-None-Match']=previous.revision;
      const response=await request({url:config.webdav.url,method:'GET',redirect:'error',headers});
      if(response.finalUrl&&response.finalUrl!==config.webdav.url)throw Error('WebDAV 網址發生轉址，請填入最後的檔案網址。');
      if(response.status===304&&previous?.revision)return previous;
      if(response.status===404)return {data:null,revision:null};
      if(response.status!==200)throw Error(`WebDAV 讀取失敗（HTTP ${response.status}）。`);
      const etag=response.responseHeaders?.match(/^etag:\s*(.+)$/im)?.[1].trim();
      if(!etag||!/^"[^"\r\n]*"$/.test(etag))throw Error('WebDAV 需提供強 ETag，才能安全合併多裝置資料。');
      return {data:json(response),revision:etag};
    }
    async function write(config,data,revision){
      if(config.provider==='drive')return drive(config,'write',data,revision);
      const response=await request({url:config.webdav.url,method:'PUT',redirect:'error',headers:{...webdavHeaders(config),'Content-Type':'application/json',...(revision===null?{'If-None-Match':'*'}:{'If-Match':revision})},data:JSON.stringify(data)});
      if(response.finalUrl&&response.finalUrl!==config.webdav.url)throw Error('WebDAV 網址發生轉址，請填入最後的檔案網址。');
      if(response.status===412)return {conflict:true};
      if(![200,201,204].includes(response.status))throw Error(`WebDAV 寫入失敗（HTTP ${response.status}）。`);
      return {ok:true};
    }
    async function run(manual=false){
      if(manual&&syncFormDirty)return;
      if(syncRunning){dirty=true;return;}
      const config=syncConfig,connection=config[config.provider];
      const same=JSON.stringify(connection),active=()=>config.provider===syncConfig.provider&&same===JSON.stringify(syncConfig[config.provider]);
      if(!config[config.provider].url){syncMessage={key:'syncNeedConfig'};syncConnectionUI();return;}
      if(!manual&&(!config.auto||Date.now()<retryAt||document.hidden))return;
      syncRunning=true;dirty=false;clearTimeout(timer);timer=0;syncMessage={key:'syncRunning'};syncConnectionUI();
      try{
        let completed=false;
        for(let attempt=0;attempt<3;attempt++){
          const remote=await read(config,cache?.connection===connection?cache:null);
          if(!active())throw Error('同步連線已變更，請重新同步。');
          const local=storageSnapshot(),merged=remote.data===null?local:mergeSyncDocuments(local,remote.data);
          cache=remote.data===null?null:{...remote,connection};
          if(remote.data===null||JSON.stringify(merged)!==JSON.stringify(normalizeSyncDocument(remote.data))){
            const result=await write(config,merged,remote.revision);if(!active())throw Error('同步連線已變更，請重新同步。');
            if(result.conflict){cache=null;continue;}
            cache=config.provider==='drive'?{data:merged,revision:result.revision,connection}:null;
          }
          const current=mergeSyncDocuments(storageSnapshot(),merged);applySynchronized(current);
          if(JSON.stringify(current)!==JSON.stringify(merged))continue;
          completed=true;break;
        }
        if(!completed)throw Error('多裝置同時更新，請稍後再同步；本機資料已保留。');
        failures=0;retryAt=0;
        const lastSuccess=Date.now();GM_setValue(SYNC_CONFIG_KEY,{...syncConfig,lastSuccess});syncConfig={...syncConfig,lastSuccess};
        syncMessage={key:'syncDone',time:lastSuccess};
      }catch(error){failures++;retryAt=Date.now()+Math.min(300000,30000*2**Math.min(failures,4));syncMessage=error.message?{text:error.message}:{key:'syncFail'};}
      finally{syncRunning=false;syncConnectionUI();if(dirty&&syncConfig.auto)changed();}
    }
    function changed(){if(syncRunning)dirty=true;if(!syncConfig.auto)return;clearTimeout(timer);timer=setTimeout(()=>{timer=0;run();},1500);}
    for(const option of shadow.querySelectorAll('[name="sync-provider"]'))option.addEventListener('change',event=>{if(!event.isTrusted||!event.target.checked){syncConnectionUI();return;}persistSyncConfig({...syncConfig,provider:event.target.value==='webdav'?'webdav':'drive',auto:false,lastSuccess:0});});
    function saveConnection(){
      try{
        const {provider,entry}=connectionFromForm();
        if(persistSyncConfig({...syncConfig,auto:false,[provider]:entry,lastSuccess:0})){syncFormDirty=false;clearSecretFields();cache=null;syncMessage={key:'syncSavedOk'};syncConnectionUI();}
      }catch(error){syncMessage={text:error.message};syncConnectionUI();}
    }
    $('#sync-save').addEventListener('click',event=>{if(event.isTrusted)saveConnection();});
    $('#sync-discard').addEventListener('click',event=>{
      if(!event.isTrusted)return;
      syncFormDirty=false;clearSecretFields();syncMessage={key:'syncDiscarded'};syncConnectionUI();
    });
    $('#sync-test').addEventListener('click',async event=>{
      if(!event.isTrusted)return;
      const button=$('#sync-test'),targetKey=syncFormDirty?'syncTargetDraft':'syncTargetSaved';
      const testing={key:'syncTesting',targetKey};
      button.disabled=true;syncMessage=testing;syncConnectionUI();
      try{
        const {provider,entry}=connectionFromForm();
        const remote=await read({...syncConfig,provider,[provider]:entry},null);
        if(remote.data!==null)normalizeSyncDocument(remote.data);
        if(syncMessage===testing)syncMessage={key:remote.data===null?'syncTestOkEmpty':'syncTestOkData',targetKey};
      }catch(error){if(syncMessage===testing)syncMessage={key:'syncTestFail',targetKey,vars:{msg:error.message||''}};}
      finally{button.disabled=false;syncConnectionUI();}
    });
    for(const id of ['#sync-url','#sync-key','#sync-user','#sync-password'])$(id).addEventListener('keydown',event=>{if(event.key==='Enter'&&event.isTrusted){event.preventDefault();saveConnection();}});
    $('#sync-auto').addEventListener('change',event=>{if(!event.isTrusted||event.target.checked&&syncFormDirty){syncConnectionUI();return;}if(event.target.checked&&!syncConfig[syncConfig.provider].url){syncMessage={key:'syncNeedConfig'};syncConnectionUI();return;}if(persistSyncConfig({...syncConfig,auto:event.target.checked}))changed();});
    $('#sync-now').addEventListener('click',event=>{if(event.isTrusted)run(true);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)changed();});
    setInterval(()=>{if(!document.hidden&&syncConfig.auto)run();},60000);
    window.addEventListener('pagehide',()=>{clearTimeout(timer);timer=0;});
    syncConnectionUI();if(syncConfig.auto)changed();
    return {changed};
  }

  const FILENAME_BAD=/[\\/:*?"<>|\u0000-\u001f]/g;
  function sanitizeFilenamePart(value,fallback=''){
    const text=String(value??'').replace(FILENAME_BAD,'_').replace(/[.\s]+$/,'');
    return text||fallback;
  }
  function padDownloadIndex(value){const n=Math.max(1,Number.parseInt(value,10)||1);return String(n).padStart(2,'0');}
  function formatDownloadFilename(template,ctx){
    const date=ctx.date instanceof Date?ctx.date:new Date();
    const time=ctx.time instanceof Date?ctx.time:date;
    const pad=n=>String(n).padStart(2,'0');
    const tokens={
      handle:sanitizeFilenamePart(ctx.handle,'user'),
      name:sanitizeFilenamePart(ctx.name,''),
      id:sanitizeFilenamePart(ctx.id,'0'),
      date:sanitizeFilenamePart(`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`,'date'),
      time:sanitizeFilenamePart(`${pad(time.getHours())}${pad(time.getMinutes())}${pad(time.getSeconds())}`,'time'),
      index:padDownloadIndex(ctx.index),
      ext:sanitizeFilenamePart((ctx.ext||'bin').replace(/^\./,''),'bin').toLowerCase()
    };
    let name=String(template||'{handle}_{id}_{index}.{ext}');
    for(const [key,value] of Object.entries(tokens))name=name.replaceAll(`{${key}}`,value);
    name=sanitizeFilenamePart(name,'download').slice(0,180);
    if(!/\./.test(name))name+=`.${tokens.ext}`;
    return name;
  }
  function downloadFilenamePreview(template){
    const now=new Date();
    return formatDownloadFilename(template,{handle:'elonmusk',name:'',id:'1234567890123456789',date:now,time:now,index:1,ext:'jpg'});
  }
  function canonicalMedia(value) {
    if(typeof value!=='string'||value.length>4096)return '';
    try {
      const url=new URL(value);
      if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
      if(url.hostname==='pbs.twimg.com'&&url.pathname.startsWith('/media/')){
        const format=(url.searchParams.get('format')||url.pathname.match(/\.([a-z]+)$/i)?.[1]||'jpg').toLowerCase();
        if(!['jpg','jpeg','png','webp','gif','avif'].includes(format))return '';
        url.pathname=url.pathname.replace(/\.(jpg|jpeg|png|webp|gif|avif)$/i,'');
        url.search=new URLSearchParams({format}).toString();
      }else if(url.hostname==='video.twimg.com'&&/\.mp4$/i.test(url.pathname))url.search='';
      else return '';
      url.hash='';return url.href;
    }catch{return '';}
  }
  function normalizeDownloadHistory(value,strict=false) {
    const out=Object.create(null);
    if(!value||typeof value!=='object'||Array.isArray(value)){if(strict)throw Error('下載紀錄格式錯誤。');return out;}
    for(const id of Object.keys(value).sort()){
      const post=value[id];
      if(!/^\d{1,25}$/.test(id)||!post||!/^\w{1,30}$/.test(post.author)||!Number.isInteger(post.total)||post.total<1||post.total>1000||!post.files||typeof post.files!=='object'||Array.isArray(post.files)){if(strict)throw Error('下載紀錄格式錯誤。');continue;}
      const files=Object.create(null);
      for(const key of Object.keys(post.files).sort()){
        const file=post.files[key],url=canonicalMedia(key);
        if(!url||!file||!Number.isInteger(file.index)||file.index<1||file.index>post.total||typeof file.name!=='string'||!/^[\w.-]{1,180}$/.test(file.name)||!Number.isSafeInteger(file.downloadedAt)||file.downloadedAt<1){if(strict)throw Error('下載紀錄包含無效媒體。');continue;}
        if(!files[url]||file.downloadedAt>files[url].downloadedAt)files[url]={index:file.index,name:file.name,downloadedAt:file.downloadedAt};
      }
      if(Object.keys(files).length)out[id]={author:post.author,total:post.total,files};
    }
    return out;
  }
  function mergeDownloadHistory(a,b,deleted=downloadDeleted) {
    const out=normalizeDownloadHistory(a);
    for(const [id,post] of Object.entries(normalizeDownloadHistory(b))){
      const previous=out[id];
      if(!previous){out[id]=post;continue;}
      for(const [url,file] of Object.entries(post.files))if(!previous.files[url]||file.downloadedAt>previous.files[url].downloadedAt)previous.files[url]=file;
      previous.total=Math.max(previous.total,post.total);
    }
    return pruneDownloadHistory(normalizeDownloadHistory(out),deleted);
  }
  // Removal markers: "*" clears everything recorded before it, a post ID clears that post.
  function normalizeDownloadDeleted(value) {
    const entries=[];
    if(value&&typeof value==='object'&&!Array.isArray(value))for(const [id,at] of Object.entries(value))if((id==='*'||/^\d{1,25}$/.test(id))&&Number.isSafeInteger(at)&&at>0)entries.push([id,at]);
    const all=entries.find(([id])=>id==='*')?.[1]||0;
    const posts=entries.filter(([id,at])=>id!=='*'&&at>all).sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])).slice(0,5000);
    const out=Object.create(null);
    if(all)out['*']=all;
    for(const [id,at] of posts.sort((x,y)=>x[0].localeCompare(y[0])))out[id]=at;
    return out;
  }
  function mergeDownloadDeleted(a,b) {
    const out={...normalizeDownloadDeleted(a)};
    for(const [id,at] of Object.entries(normalizeDownloadDeleted(b)))out[id]=Math.max(out[id]||0,at);
    return normalizeDownloadDeleted(out);
  }
  function pruneDownloadHistory(history,deleted) {
    const all=deleted['*']||0,out=Object.create(null);
    for(const [id,post] of Object.entries(history)){
      const limit=Math.max(all,deleted[id]||0);
      if(!limit){out[id]=post;continue;}
      const files=Object.create(null);
      for(const [url,file] of Object.entries(post.files))if(file.downloadedAt>limit)files[url]=file;
      if(Object.keys(files).length)out[id]={...post,files};
    }
    return out;
  }
  let historyLimit=50,renderedHistory=null,renderedLimit=0,renderedHistLang='';
  function syncDownloadHistoryUI(){
    const lang=typeof activeLang==='function'?activeLang():'en';
    if(renderedHistory===downloadHistory&&renderedLimit===historyLimit&&renderedHistLang===lang)return;
    renderedHistory=downloadHistory;renderedLimit=historyLimit;renderedHistLang=lang;
    const posts=Object.entries(downloadHistory).map(([id,post])=>({id,...post,count:Object.keys(post.files).length,at:Math.max(...Object.values(post.files).map(file=>file.downloadedAt))})).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
    $('#history-count').textContent=posts.length?t('historyCount',{n:posts.length}):'';
    $('#download-summary').textContent=posts.length?t('historySummary',{posts:posts.length,media:posts.reduce((sum,post)=>sum+post.count,0)}):t('historyEmpty');
    const list=$('#download-history'),fragment=document.createDocumentFragment();
    for(const post of posts.slice(0,historyLimit)){
      const row=document.createElement('li'),link=document.createElement('a'),detail=document.createElement('span');
      link.href=`https://x.com/${post.author}/status/${post.id}`;link.target='_blank';link.rel='noopener noreferrer';link.textContent=`@${post.author} · ${post.id}`;
      detail.textContent=`${post.count} · ${new Date(post.at).toLocaleString(lang)}`;
      const files=document.createElement('details'),summary=document.createElement('summary'),names=document.createElement('ul');
      summary.textContent='Files';files.append(summary,names);
      for(const file of Object.values(post.files).sort((a,b)=>a.index-b.index)){
        const item=document.createElement('li');item.textContent=`${file.name} · ${new Date(file.downloadedAt).toLocaleString(lang)}`;names.append(item);
      }
      const remove=document.createElement('button');remove.type='button';remove.className='history-remove';remove.textContent=t('historyRemove');
      remove.setAttribute('aria-label',`${t('historyRemove')} @${post.author} ${post.id}`);
      remove.addEventListener('click',event=>{if(event.isTrusted)removeDownloads(post.id);});
      row.append(link,detail,files,remove);fragment.append(row);
    }
    list.replaceChildren(fragment);$('#history-more').hidden=posts.length<=historyLimit;$('#history-clear').hidden=!posts.length;
  }
  function saveDownloadDeleted(next){
    downloadDeleted=mergeDownloadDeleted(mergeDownloadDeleted(downloadDeleted,GM_getValue(DOWNLOAD_DELETED_KEY,{})),next);
    try{GM_setValue(DOWNLOAD_DELETED_KEY,downloadDeleted);}catch{throw Error('下載紀錄的移除標記儲存失敗；請檢查 Tampermonkey storage 空間。');}
    const pruned=pruneDownloadHistory(downloadHistory,downloadDeleted);
    if(JSON.stringify(pruned)!==JSON.stringify(downloadHistory)){
      downloadHistory=pruned;
      try{GM_setValue(DOWNLOAD_KEY,downloadHistory);}catch{throw Error('下載紀錄儲存失敗；請檢查 Tampermonkey storage 空間。');}
    }
  }
  // An explicit restore must survive an earlier "clear history": entries older than the
  // deletion marker would be pruned on merge, so they are stamped as restored now.
  function restoredDownloadHistory(history){
    const all=downloadDeleted['*']||0,now=Date.now(),out=Object.create(null);
    for(const [id,post] of Object.entries(history)){
      const limit=Math.max(all,downloadDeleted[id]||0),files=Object.create(null);
      for(const [url,file] of Object.entries(post.files))files[url]=file.downloadedAt>limit?file:{...file,downloadedAt:now};
      out[id]={...post,files};
    }
    return out;
  }
  function saveDownloadHistory(next,notify=true){
    const merged=mergeDownloadHistory(mergeDownloadHistory(downloadHistory,GM_getValue(DOWNLOAD_KEY,{})),next);
    downloadHistory=merged;
    try{GM_setValue(DOWNLOAD_KEY,merged);}catch{syncDownloadHistoryUI();throw Error('媒體已下載，但紀錄儲存失敗；請檢查 Tampermonkey storage 空間。');}
    syncDownloadHistoryUI();if(notify)syncController?.changed();return merged;
  }
  function removeDownloads(id){
    const posts=id==='*'?Object.values(downloadHistory):[downloadHistory[id]].filter(Boolean);
    const newest=Math.max(0,...posts.flatMap(post=>Object.values(post.files).map(file=>file.downloadedAt)));
    try{
      saveDownloadDeleted({[id]:Math.max(Date.now(),newest+1)});
      status(id==='*'?'已清空下載紀錄。':'已移除這筆下載紀錄。');
    }catch(error){status(error.message||'移除下載紀錄失敗。',true);}
    syncDownloadHistoryUI();mediaDownloader?.update();syncController?.changed();
  }
  $('#history-clear').addEventListener('click',event=>{
    if(event.isTrusted&&confirm(`清空全部下載紀錄？已下載的檔案不受影響，之後再按下載會重新下載。${syncConfig.auto?'\n\n已開啟自動同步，其他裝置的紀錄也會一併清空。':''}`))removeDownloads('*');
  });
  function rememberDownload(post,item,name,total){
    const url=canonicalMedia(item.url);
    if(!url)throw Error('媒體已下載，但無法記錄這個媒體網址。');
    saveDownloadHistory({[post.id]:{author:post.author,total,files:{[url]:{index:item.index,name,downloadedAt:Date.now()}}}});
  }

  // Buttons this script adds to a post's action bar; X's own last button is the one they line up with.
  const OWN_POST_ACTIONS='[data-xm-download],[data-xm-screenshot]';
  const STATUS_PATH_RE=/^\/([a-z0-9_]+)\/status\/(\d+)(?:\/|$)/i;
  const actionColorCache=new WeakMap(),mediaArticleCache=new WeakMap();
  function postIdentity(article){
    for(const link of article.querySelectorAll('a[href*="/status/"]')){
      if(!ownsPostContent(article,link))continue;
      const raw=link.getAttribute('href')||'';
      if(raw.charCodeAt(0)===47&&raw.charCodeAt(1)!==47){
        const cut=raw.search(/[?#]/);
        const match=(cut<0?raw:raw.slice(0,cut)).match(STATUS_PATH_RE);
        if(match)return {author:match[1],id:match[2]};
        continue;
      }
      try {
        const url=new URL(link.href,location.href);
        if(!/^(www\.)?(x\.com|twitter\.com)$/.test(url.hostname)||url.protocol!=='https:')continue;
        const match=url.pathname.match(STATUS_PATH_RE);
        if(match)return {author:match[1],id:match[2]};
      }catch{}
    }
    return null;
  }
  function postActionSlot(article){
    const actions=findPostActionBar(article);
    const native=actions&&[...actions.querySelectorAll(`button:not(${OWN_POST_ACTIONS}),[role="button"]:not(${OWN_POST_ACTIONS})`)].filter(element=>ownsPostContent(article,element)).at(-1)||null;
    // Fail open when no recognizable action bar exists so buttons are never appended directly to an article.
    return actions&&native?{actions,native}:{actions:null,native:null};
  }
  // A round icon button styled like X's own actions; in the xds layout it copies only visual classes (never layout/margin classes).
  function makePostAction(native,shape){
    const button=document.createElement('button');button.type='button';button.className='xm-media-download';
    const pill=native?.querySelector('.x-engagement-pill');
    if(pill){
      const safeClasses=(native.className||'').split(/\s+/).filter(c=>c&&!/^(?:m[lrtbxyse]?-|flex-|grow\b|shrink\b|w-full\b|justify-|self-|order-)/.test(c)).join(' ');
      button.className=`${safeClasses} xm-media-download`.trim();
      button.setAttribute('data-xm-native-action','');
    }
    button.innerHTML=`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${shape}"/></svg><span class="xm-media-result" role="status" aria-live="polite"></span>`;
    if(pill){const frame=document.createElement('span');frame.className=pill.className;frame.append(button.firstElementChild);button.prepend(frame);}
    return button;
  }
  // The native action each of our buttons copies its colour from, so a later reading-colour pass can recolour it.
  const postActionNatives=new WeakMap();
  function tintPostAction(button,native){
    if(native)postActionNatives.set(button,native);
    if(!native||button.hasAttribute('data-xm-native-action')||native.matches(':hover'))return;
    const icon=native.querySelector('svg')||native;
    const key=`${themeRGB.join(' ')}|${root.dataset.xmReading||''}|${icon.closest('[data-xm-reading-color]')?.getAttribute('data-xm-reading-color')||''}|${icon.getAttribute('class')||''}|${icon.style.color}|${native.getAttribute('class')||''}`;
    let cached=actionColorCache.get(native);
    if(!cached||cached.key!==key){
      // Under reading colours X's icon eases from its own grey to the reading colour, so a computed
      // read right after marking catches the old grey. Use the same variable the icon ends on instead.
      const role=root.dataset.xmReading&&icon.closest('[data-xm-primary] [data-xm-reading-color]')?.getAttribute('data-xm-reading-color');
      const variable={primary:'--xm-reading-text',secondary:'--xm-reading-muted',tertiary:'--xm-reading-tertiary'}[role];
      cached={key,color:variable?`var(${variable})`:getComputedStyle(icon).color};
      actionColorCache.set(native,cached);
    }
    if(button.style.getPropertyValue('--xm-action-muted')!==cached.color)button.style.setProperty('--xm-action-muted',cached.color);
  }
  function retintPostActions(scope){
    for(const button of scope.querySelectorAll(OWN_POST_ACTIONS)){
      const native=postActionNatives.get(button);
      if(native?.isConnected)tintPostAction(button,native);
    }
  }
  function classifyPostAction(node){
    const matchAny=sel=>node.matches(sel)||!!node.querySelector(sel);
    if(node.matches('[data-xm-download]'))return 'download';
    if(node.matches('[data-xm-screenshot]'))return 'screenshot';
    if(matchAny('[data-testid="reply"],[data-engagement-action="reply"]'))return 'reply';
    if(matchAny('[data-testid="retweet"],[data-testid="unretweet"],[data-engagement-action="retweet"],[data-engagement-action="repost"]'))return 'repost';
    if(matchAny('[data-testid="like"],[data-testid="unlike"],[data-engagement-action="like"]'))return 'like';
    if(matchAny('a[href$="/analytics"],[data-engagement-action="views"]'))return 'views';
    if(matchAny('[data-testid="bookmark"],[data-testid="removeBookmark"],[data-engagement-action="bookmark"]'))return 'bookmark';
    if(matchAny('[data-testid="share"],[data-engagement-action="share"],use[href*="share"],use[*|href*="share"]'))return 'share';
    const aria=(node.getAttribute('aria-label')||node.querySelector('button,[role="button"]')?.getAttribute('aria-label')||'').toLowerCase();
    if(/bookmark|書籤|书签|ブックマーク|북마크/.test(aria))return 'bookmark';
    if(/share|分享|共有|공유/.test(aria))return 'share';
    if(node.querySelectorAll('button,[role="button"],a').length<=1&&isGrokElement(node))return 'grok';
    return '';
  }
  function placePostAction(article,button,{actions,native}){
    if(!actions)return false;
    if(native)postActionNatives.set(button,native);
    tintPostAction(button,native);
    actions.append(button);
    spreadPostActions(actions,native);
    return true;
  }
  function unspreadPostActions(actions){
    if(!actions||!actions.hasAttribute('data-xm-spread-actions'))return;
    unmark(actions,'spread-actions');
    for(const el of actions.querySelectorAll('[data-xm-actions-tail],[data-xm-action-kind]')){
      unmark(el,'actions-tail');unmark(el,'action-kind');
    }
  }
  // Spread every action icon evenly across the bar (unwrapping X's multi-button clusters)
  // and tag each flex participant with data-xm-action-kind so CSS `order` reorders them cleanly without touching React's tree.
  function spreadPostActions(actions,native){
    mark(actions,'spread-actions');
    const items=[];
    for(const child of actions.children){
      const isCluster=!child.matches(OWN_POST_ACTIONS)&&child.children.length>1&&child.querySelectorAll('button,[role="button"],a').length>1;
      if(isCluster){
        mark(child,'actions-tail');
        unmark(child,'action-kind');
        for(const sub of child.children)items.push(sub);
      }else{
        unmark(child,'actions-tail');
        items.push(child);
      }
    }
    for(const item of items){
      const kind=classifyPostAction(item);
      if(kind)mark(item,'action-kind',kind);
      else unmark(item,'action-kind');
    }
  }
  function positionAnchoredPopup(menu,anchor){
    menu.style.cssText='position:fixed;left:0;top:0;visibility:hidden;z-index:2147483060;max-height:none;overflow:visible;';
    if(!menu.isConnected)document.body.append(menu);
    const rect=anchor.getBoundingClientRect();
    const w=menu.offsetWidth||180,naturalH=menu.offsetHeight||80;
    const {leftInset,rightInset}=typeof editorInsets==='function'?editorInsets():{leftInset:0,rightInset:0};
    const minLeft=leftInset+8,maxLeft=Math.max(minLeft,innerWidth-rightInset-w-8);
    const left=Math.max(minLeft,Math.min(rect.left,maxLeft));
    const availBelow=Math.max(0,innerHeight-rect.bottom-12);
    const availAbove=Math.max(0,rect.top-12);
    const openBelow=availBelow>=naturalH||availBelow>=availAbove;
    const maxH=Math.max(72,openBelow?availBelow:availAbove);
    const finalH=Math.min(naturalH,maxH);
    const top=openBelow?rect.bottom+6:Math.max(6,rect.top-6-finalH);
    menu.style.cssText=`position:fixed;left:${Math.round(left)}px;top:${Math.round(top)}px;max-height:${Math.round(maxH)}px;overflow-y:auto;z-index:2147483060;visibility:visible;`;
  }

  function createMediaDownloader(getEnabled) {
    const resolver=createMediaResolver();
    const ACTION='[data-xm-download]';
    const MEDIA_NODES='img[src*="pbs.twimg.com/media/"],img[srcset*="pbs.twimg.com/media/"],img[src*="video_thumb/"],img[srcset*="video_thumb/"],video,[data-testid="videoPlayer"]';
    function postMedia(article){
      const mediaEls=article.querySelectorAll(MEDIA_NODES);
      if(!mediaEls.length)return null;
      const identity=postIdentity(article);
      if(!identity)return null;
      const photos=[],seen=new Set();let hasVideo=false;
      for(const element of mediaEls){
        if(!ownsPostContent(article,element))continue;
        if(element.tagName==='VIDEO'||element.getAttribute('data-testid')==='videoPlayer'){hasVideo=true;continue;}
        try {
          const url=new URL(element.currentSrc||element.src,location.href);
          if(url.protocol!=='https:'||url.hostname!=='pbs.twimg.com')continue;
          if(/^\/(ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//.test(url.pathname)){hasVideo=true;continue;}
          if(!url.pathname.startsWith('/media/'))continue;
          const photo=resolver.photo({media_url_https:url.href},photos.length+1);
          if(!seen.has(photo.url)){seen.add(photo.url);photos.push(photo);}
        }catch{}
      }
      return hasVideo||photos.length?{...identity,photos,hasVideo}:null;
    }
    function pickVideoVariant(variants,anchor){
      return new Promise(resolve=>{
        if(!variants?.length||variants.length<2){resolve(variants?.[0]||null);return;}
        const menu=document.createElement('div');
        menu.className='xm-quality-menu';
        menu.setAttribute('role','menu');
        menu.innerHTML=variants.map((variant,i)=>{
          const kb=variant.bitrate?`${Math.round(variant.bitrate/1000)} kbps`:'MP4';
          return `<button type="button" role="menuitem" data-index="${i}">${kb}</button>`;
        }).join('');
        positionAnchoredPopup(menu,anchor);
        const finish=choice=>{
          menu.remove();document.removeEventListener('keydown',onKey,true);document.removeEventListener('pointerdown',onOutside,true);
          window.removeEventListener('scroll',onViewport,true);window.removeEventListener('resize',onViewport);
          resolve(choice);
        };
        const onKey=event=>{if(event.key==='Escape')finish(null);};
        const onOutside=event=>{if(!menu.contains(event.target))finish(null);};
        const onViewport=event=>{if(event?.type==='scroll'&&menu.contains(event.target))return;finish(null);};
        menu.addEventListener('click',event=>{
          const button=event.target.closest('button[data-index]');
          if(!button)return;
          event.preventDefault();event.stopPropagation();
          finish(variants[Number(button.dataset.index)]||null);
        });
        document.addEventListener('keydown',onKey,true);document.addEventListener('pointerdown',onOutside,true);
        window.addEventListener('scroll',onViewport,true);window.addEventListener('resize',onViewport);
        menu.querySelector('button')?.focus();
      });
    }
    async function resolveVideoItem(item,event,button){
      if(!event.altKey||!item.variants?.length||item.variants.length<2)return item;
      const picked=await pickVideoVariant(item.variants,button);
      if(!picked)return null;
      return {...item,url:picked.url};
    }
    function downloadFile(media,name){
      return new Promise((resolve,reject)=>{
        if(typeof GM_download!=='function'){reject(new Error('請更新並啟用 Tampermonkey 的下載功能。'));return;}
        try {
          GM_download({url:media.url,name,saveAs:false,conflictAction:'uniquify',
            onload:resolve,
            onerror:error=>{
              const message={not_enabled:'請在 Tampermonkey 設定啟用下載功能。',not_whitelisted:'請在 Tampermonkey 允許下載此副檔名。',not_permitted:'請允許 Tampermonkey 的下載權限。',not_supported:'目前瀏覽器不支援 Tampermonkey 下載。'}[error?.error];
              reject(new Error(message||'下載失敗，請檢查網路連線後重試。'));
            },
            ontimeout:()=>reject(new Error('下載逾時，請重試。'))
          });
        }catch(error){reject(new Error(error.message||'無法啟動下載，請檢查 Tampermonkey 的下載設定。'));}
      });
    }
    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_DOWNLOAD);button.dataset.xmDownload=post.id;
      button.title='下載這則貼文的所有媒體';button.setAttribute('aria-label','下載媒體');
      let busy=false;
      const output=button.querySelector('.xm-media-result');
      decorate(button,post);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        if(busy||!getEnabled())return;
        const current=postMedia(article);if(!current)return;
        button.removeAttribute('data-xm-download-error');setIcon(button,ICON_DOWNLOAD);
        busy=true;button.disabled=true;button.setAttribute('aria-busy','true');
        output.textContent='…';button.title='正在讀取媒體…';
        let completed=0;
        try {
          const media=await resolver.resolve(current.id);
          for(const item of media){
            let chosen=await resolveVideoItem(item,event,button);
            if(!chosen)continue;
            const name=formatDownloadFilename(settings.downloadFilenameTemplate,{handle:current.author,name:'',id:current.id,date:new Date(),time:new Date(),index:chosen.index,ext:chosen.extension});
            button.title=`正在下載 ${completed+1}/${media.length}`;
            output.textContent=`${completed}/${media.length}`;
            if(!event.shiftKey&&downloadHistory[current.id]?.files[canonicalMedia(chosen.url)]){completed++;continue;}
            await downloadFile(chosen,name);completed++;rememberDownload(current,chosen,name,media.length);
          }
          output.textContent='✓';
        }catch(error){
          button.setAttribute('data-xm-download-error','');
          output.textContent='!';button.title=`${completed?`已下載 ${completed} 個；`:''}${error.message}按一下重試。`;
          button.setAttribute('aria-label',`下載失敗：${button.title}`);
        }finally{busy=false;button.disabled=false;button.removeAttribute('aria-busy');decorate(button,current);}
      });
      return button;
    }
    const ICON_DOWNLOAD='M11 3h2v10.17l3.59-3.58L18 11l-6 6-6-6 1.41-1.41L11 13.17V3ZM4 16h2v4h12v-4h2v6H4v-6Z';
    const ICON_DONE='m9.5 18.5-6-6L5 11l4.5 4.5L20 5l1.5 1.5z';
    const ICON_ERROR='M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-1 3h2v7h-2V7Zm0 9h2v2h-2v-2Z';
    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function decorate(button,post){
      if(button.disabled)return;
      const output=button.querySelector('.xm-media-result');
      if(button.hasAttribute('data-xm-download-error')){setIcon(button,ICON_ERROR);return;}
      const saved=downloadHistory[post.id];
      if(!saved){
        setIcon(button,ICON_DOWNLOAD);
        if(button.hasAttribute('data-xm-downloaded'))button.removeAttribute('data-xm-downloaded');
        if(button.hasAttribute('data-xm-download-partial'))button.removeAttribute('data-xm-download-partial');
        if(button.title!=='下載這則貼文的所有媒體')button.title='下載這則貼文的所有媒體';
        if(button.getAttribute('aria-label')!=='下載媒體')button.setAttribute('aria-label','下載媒體');
        if(output.textContent)output.textContent='';
        return;
      }
      const count=new Set(Object.values(saved.files).map(file=>file.index)).size;
      const done=count>=saved.total;
      setIcon(button,done?ICON_DONE:ICON_DOWNLOAD);
      if(button.hasAttribute('data-xm-downloaded')!==done)button.toggleAttribute('data-xm-downloaded',done);
      if(button.hasAttribute('data-xm-download-partial')===done)button.toggleAttribute('data-xm-download-partial',!done);
      const nextTitle=done?`已下載 ${count} 個媒體；按住 Shift 再按可重新下載，按住 Alt 可選畫質。`:`已下載 ${count}/${saved.total} 個媒體；點擊繼續下載，按住 Alt 可選畫質。`;
      if(button.title!==nextTitle)button.title=nextTitle;
      if(button.getAttribute('aria-label')!==nextTitle)button.setAttribute('aria-label',nextTitle);
      const text=done?'✓':`${count}/${saved.total}`;
      if(output.textContent!==text)output.textContent=text;
    }
    const noMediaText=()=>typeof t==='function'?t('dlNoMedia'):'這則貼文沒有媒體';
    function makeDisabledButton(native){
      const button=makePostAction(native,ICON_DOWNLOAD);button.dataset.xmDownload='';
      button.setAttribute('data-xm-download-empty','');
      if(button.hasAttribute('data-xm-native-action')){
        button.className=(button.className||'').split(/\s+/).filter(c=>c&&c!=='group'&&!/^(?:group-)?hover:/.test(c)).join(' ');
        const pill=button.querySelector('.x-engagement-pill');
        if(pill)pill.className=(pill.className||'').split(/\s+/).filter(c=>c&&!/^(?:group-hover:|hover:|before:)/.test(c)).join(' ');
      }
      const label=noMediaText();
      button.disabled=true;button.title=label;button.setAttribute('aria-label',label);
      return button;
    }
    function relocalize(){
      const label=noMediaText();
      for(const button of document.querySelectorAll(`${ACTION}[data-xm-download-empty]`)){
        if(button.title!==label)button.title=label;
        if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
      }
    }
    const customOrderNow=()=>settings.enabled&&(JSON.stringify(settings.postActionOrder)!==JSON.stringify(DEFAULTS.postActionOrder)||(Array.isArray(settings.postActionHidden)&&settings.postActionHidden.length>0));
    function syncSlotSpread(article,customOrder){
      const slot=postActionSlot(article);
      if(!slot.actions)return;
      if(customOrder||slot.actions.querySelector(OWN_POST_ACTIONS))spreadPostActions(slot.actions,slot.native);
      else unspreadPostActions(slot.actions);
    }
    function sameActionStyle(button,native){
      return button.hasAttribute('data-xm-native-action')===!!native?.querySelector('.x-engagement-pill');
    }
    function cleanupOldActionBar(oldParent,nextActions,customOrder){
      if(!oldParent||oldParent===nextActions||!oldParent.hasAttribute('data-xm-spread-actions'))return;
      if(!customOrder&&!oldParent.querySelector(OWN_POST_ACTIONS))unspreadPostActions(oldParent);
    }
    function syncEmptyButton(article,sig,identity,customOrder){
      const cached=mediaArticleCache.get(article);
      const slot=identity?postActionSlot(article):{actions:null,native:null};
      if(!slot.actions){
        const oldParent=cached?.button?.parentElement;
        if(cached?.button?.isConnected)cached.button.remove();
        else for(const b of article.querySelectorAll(ACTION))if(b.closest('article')===article)b.remove();
        cleanupOldActionBar(oldParent,null,customOrder);
        mediaArticleCache.set(article,{sig,button:null,native:null,history:downloadHistory,post:null});
        syncSlotSpread(article,customOrder);
        return;
      }
      if(cached&&cached.sig===sig&&!cached.post&&cached.button&&cached.button.isConnected&&cached.button.hasAttribute('data-xm-download-empty')&&cached.button.parentElement===slot.actions&&cached.native===slot.native&&cached.native?.isConnected&&sameActionStyle(cached.button,slot.native)){
        tintPostAction(cached.button,slot.native);
        syncSlotSpread(article,customOrder);
        return;
      }
      const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
      let button=buttons.find(b=>b.hasAttribute('data-xm-download-empty')&&sameActionStyle(b,slot.native));
      for(const previous of buttons)if(previous!==button){const old=previous.parentElement;previous.remove();cleanupOldActionBar(old,slot.actions,customOrder);}
      if(button){
        const label=noMediaText();
        if(button.title!==label)button.title=label;
        if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
        if(button.parentElement!==slot.actions){
          const old=button.parentElement;
          placePostAction(article,button,slot);
          cleanupOldActionBar(old,slot.actions,customOrder);
        }else{
          tintPostAction(button,slot.native);
          spreadPostActions(slot.actions,slot.native);
        }
      }else{
        button=makeDisabledButton(slot.native);
        placePostAction(article,button,slot);
      }
      mediaArticleCache.set(article,{sig,button,native:slot.native,history:downloadHistory,post:null});
    }
    function update(scope=document){
      const customOrder=customOrderNow();
      if(!getEnabled()){
        for(const button of scope.querySelectorAll(ACTION))button.remove();
        for(const article of scope.querySelectorAll('article'))syncSlotSpread(article,customOrder);
        return;
      }
      for(const article of scope.querySelectorAll('article')){
        const mediaEls=article.querySelectorAll(MEDIA_NODES);
        const identity=postIdentity(article);
        const cached=mediaArticleCache.get(article);
        if(!mediaEls.length){
          syncEmptyButton(article,`${identity?.id||''}|`,identity,customOrder);
          continue;
        }
        let sig=`${identity?.id||''}|`;
        for(const el of mediaEls){
          const owned=ownsPostContent(article,el)?'1':'0';
          const ref=el.tagName==='IMG'?(el.currentSrc||el.getAttribute('src')||''):el.tagName;
          sig+=`${owned}:${ref}|`;
        }
        if(cached&&cached.sig===sig&&cached.button&&cached.button.isConnected&&cached.native?.isConnected){
          const slot=postActionSlot(article);
          if(slot.actions&&cached.button.parentElement===slot.actions&&cached.native===slot.native&&sameActionStyle(cached.button,slot.native)){
            if(cached.post&&cached.history!==downloadHistory){cached.history=downloadHistory;decorate(cached.button,cached.post);}
            tintPostAction(cached.button,cached.native);
            syncSlotSpread(article,customOrder);
            continue;
          }
        }
        const post=postMedia(article);
        if(!post){syncEmptyButton(article,sig,identity,customOrder);continue;}
        const slot=postActionSlot(article);
        const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
        let button=buttons.find(button=>button.dataset.xmDownload===post.id&&sameActionStyle(button,slot.native));
        for(const previous of buttons)if(previous!==button){const old=previous.parentElement;previous.remove();cleanupOldActionBar(old,slot.actions,customOrder);}
        if(!slot.actions){button?.remove();mediaArticleCache.set(article,{sig,button:null,native:null,history:downloadHistory,post:null});syncSlotSpread(article,customOrder);continue;}
        if(button){
          decorate(button,post);
          if(button.parentElement!==slot.actions){
            const old=button.parentElement;
            placePostAction(article,button,slot);
            cleanupOldActionBar(old,slot.actions,customOrder);
          }else{
            tintPostAction(button,slot.native);
            spreadPostActions(slot.actions,slot.native);
          }
        }else{
          button=makeButton(article,post,slot.native);
          placePostAction(article,button,slot);
        }
        mediaArticleCache.set(article,{sig,button,native:slot.native,history:downloadHistory,post});
      }
    }
    return {update,relocalize};
  }
  // A small QR code encoder for post links: byte mode, error correction level M, versions 1 to 6
  // (up to 106 bytes). Returns the module grid as rows of booleans, true for dark, without the quiet zone.
  function qrMatrix(text){
    const data=[...new TextEncoder().encode(text)];
    // Per version 1..6 at level M: error correction codewords per block, and number of blocks.
    const ECC=[10,16,26,18,24,16],BLOCKS=[1,1,1,2,2,4];
    const rawModules=v=>{let n=(16*v+128)*v+64;if(v>=2){const a=Math.floor(v/7)+2;n-=(25*a-10)*a-55;}return n;};
    let version=0;
    for(let v=1;v<=6;v++){
      const capacity=Math.floor(rawModules(v)/8)-ECC[v-1]*BLOCKS[v-1];
      if(4+8+data.length*8<=capacity*8){version=v;break;}
    }
    if(!version)return null;
    const size=version*4+17,ecc=ECC[version-1],blocks=BLOCKS[version-1];
    const total=Math.floor(rawModules(version)/8),capacity=total-ecc*blocks;
    // Bit stream: mode 0100, 8-bit length, bytes, terminator, then pad bytes.
    const bits=[];
    const push=(value,length)=>{for(let i=length-1;i>=0;i--)bits.push((value>>>i)&1);};
    push(4,4);push(data.length,8);for(const byte of data)push(byte,8);
    push(0,Math.min(4,capacity*8-bits.length));
    while(bits.length%8)bits.push(0);
    const codewords=[];
    for(let i=0;i<bits.length;i+=8)codewords.push(bits.slice(i,i+8).reduce((n,bit)=>n<<1|bit,0));
    for(let pad=0xEC;codewords.length<capacity;pad^=0xEC^0x11)codewords.push(pad);
    // Reed-Solomon over GF(256) with the polynomial 0x11D.
    const multiply=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x;}return z;};
    const divisor=new Array(ecc).fill(0);divisor[ecc-1]=1;
    for(let i=0,root=1;i<ecc;i++){
      for(let j=0;j<ecc;j++){divisor[j]=multiply(divisor[j],root);if(j+1<ecc)divisor[j]^=divisor[j+1];}
      root=multiply(root,2);
    }
    const remainder=block=>{
      const out=new Array(ecc).fill(0);
      for(const byte of block){const factor=byte^out.shift();out.push(0);divisor.forEach((coef,i)=>{out[i]^=multiply(coef,factor);});}
      return out;
    };
    const shortBlocks=blocks-total%blocks,shortLength=Math.floor(total/blocks);
    const parts=[];
    for(let i=0,k=0;i<blocks;i++){
      const length=shortLength-ecc+(i<shortBlocks?0:1),block=codewords.slice(k,k+length);k+=length;
      parts.push({data:block,ecc:remainder(block)});
    }
    const stream=[];
    for(let i=0;i<=shortLength-ecc;i++)for(const part of parts)if(i<part.data.length)stream.push(part.data[i]);
    for(let i=0;i<ecc;i++)for(const part of parts)stream.push(part.ecc[i]);
    // Function patterns.
    const grid=Array.from({length:size},()=>new Array(size).fill(false));
    const fixed=Array.from({length:size},()=>new Array(size).fill(false));
    const set=(x,y,dark)=>{grid[y][x]=dark;fixed[y][x]=true;};
    for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
    const finder=(cx,cy)=>{
      for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
        const x=cx+dx,y=cy+dy,d=Math.max(Math.abs(dx),Math.abs(dy));
        if(x>=0&&x<size&&y>=0&&y<size)set(x,y,d!==2&&d!==4);
      }
    };
    finder(3,3);finder(size-4,3);finder(3,size-4);
    if(version>=2){
      const far=size-7;
      for(const [cx,cy] of [[6,far],[far,6],[far,far]]){
        if(cx===6&&cy===6||cx===6&&cy===far||cx===far&&cy===6)continue;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
      }
    }
    const format=mask=>{
      const value=mask;// level M has format bits 00
      let rem=value;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);
      const word=((value<<10)|rem)^0x5412,bit=i=>((word>>>i)&1)===1;
      for(let i=0;i<=5;i++)set(8,i,bit(i));
      set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
      for(let i=9;i<15;i++)set(14-i,8,bit(i));
      for(let i=0;i<8;i++)set(size-1-i,8,bit(i));
      for(let i=8;i<15;i++)set(8,size-15+i,bit(i));
      set(8,size-8,true);
    };
    format(0);
    // Codewords in the zigzag order, right to left in column pairs.
    for(let right=size-1,i=0;right>=1;right-=2){
      if(right===6)right=5;
      for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){
        const x=right-j,y=((right+1)&2)===0?size-1-vert:vert;
        if(!fixed[y][x]&&i<stream.length*8){grid[y][x]=((stream[i>>>3]>>>(7-(i&7)))&1)===1;i++;}
      }
    }
    const MASKS=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,x=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
    const apply=mask=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fixed[y][x]&&MASKS[mask](x,y))grid[y][x]=!grid[y][x];};
    // Penalty rules 1, 2 and 4 of the standard; enough to avoid masks that read badly.
    const penalty=()=>{
      let score=0,dark=0;
      for(let a=0;a<size;a++)for(const line of [i=>grid[a][i],i=>grid[i][a]]){
        let run=1;
        for(let i=1;i<=size;i++){if(i<size&&line(i)===line(i-1))run++;else{if(run>=5)score+=run-2;run=1;}}
      }
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        if(grid[y][x])dark++;
        if(x<size-1&&y<size-1){const c=grid[y][x];if(c===grid[y][x+1]&&c===grid[y+1][x]&&c===grid[y+1][x+1])score+=3;}
      }
      return score+Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;
    };
    let best=0,lowest=Infinity;
    for(let mask=0;mask<8;mask++){
      apply(mask);format(mask);
      const score=penalty();if(score<lowest){lowest=score;best=mask;}
      apply(mask);
    }
    apply(best);format(best);
    return grid;
  }
  // One-click post screenshots + Advanced Alt-Screenshot Studio.
  // Posts are cloned with inline computed styles, embedded images/fonts, selective per-post
  // parts, custom themes/borders/layouts (stack, 2-column grid, free canvas), and rendered via
  // SVG foreignObject onto a high-DPI PNG canvas without any external service.
  const SHOT_SKIP=`${OWN_POST_ACTIONS},[data-testid="caret"],:is(button,[role="button"]):has(use[href^="#icon-more-dots-"]),[aria-label*="Grok"],script,style,noscript,template,link,iframe`;
  const SHOT_IGNORED=/^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-select|caret-color|backdrop-filter|-webkit-backdrop-filter|content-visibility|contain-intrinsic|view-transition|touch-action|-webkit-tap-highlight-color|overscroll-behavior|scroll-|inset-|block-size|inline-size|(min|max)-(block|inline)-size|(margin|padding|border|overflow|scroll-padding|scroll-margin)-(block|inline))/;
  const SHOT_WIDTHS=[...['top','right','bottom','left'].map(side=>[`border-${side}-width`,`border-${side}-style`]),['outline-width','outline-style'],['column-rule-width','column-rule-style']];
  const SHOT_COLUMN=598;
  const SHOT_MIN_COLUMN=420;
  const SVG_NS='http://www.w3.org/2000/svg';
  const BLANK_IMAGE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  const SHOT_THEMES={
    auto:null,
    light:{dark:false,canvas:'#eef2f6',card:'#ffffff',text:'#0f1419',muted:'#536471',line:'#dfe4ea',border:'rgb(15 20 25 / .12)',shadow:'0 16px 40px rgb(15 20 25 / .14)'},
    dark:{dark:true,canvas:'#0a0d12',card:'#15181c',text:'#e7e9ea',muted:'#8b98a5',line:'#2f3336',border:'rgb(255 255 255 / .14)',shadow:'0 18px 46px rgb(0 0 0 / .52)'},
    gradient:{dark:false,canvas:'linear-gradient(135deg,#4f46e5 0%,#7c3aed 48%,#ec4899 100%)',card:'#ffffff',text:'#0f1419',muted:'#536471',line:'#e5e7eb',border:'rgb(255 255 255 / .45)',shadow:'0 22px 54px rgb(15 23 42 / .34)'},
    sunset:{dark:false,canvas:'linear-gradient(135deg,#f97316 0%,#fb7185 52%,#8b5cf6 100%)',card:'#ffffff',text:'#0f1419',muted:'#536471',line:'#e5e7eb',border:'rgb(255 255 255 / .45)',shadow:'0 22px 54px rgb(67 20 7 / .32)'},
    midnight:{dark:true,canvas:'linear-gradient(135deg,#0f172a 0%,#1e1b4b 52%,#0e7490 100%)',card:'#111827',text:'#f3f4f6',muted:'#9ca3af',line:'#374151',border:'rgb(255 255 255 / .18)',shadow:'0 24px 56px rgb(0 0 0 / .55)'},
  };

  // Remap cloned neutral foreground/background/border colors when the chosen screenshot card theme
  // has opposite polarity from the live X page (e.g. light card on dark X, or dark card on light X).
  function remapClonedTheme(rootNode,palette,themeDark){
    const pageDark=(themeRGB[0]+themeRGB[1]+themeRGB[2])/3<128;
    const parseRgb=v=>{
      const m=typeof v==='string'&&v.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
      return m?[Number(m[1]),Number(m[2]),Number(m[3]),m[4]===undefined?1:Number(m[4])]:null;
    };
    const isNeutral=(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<28;
    const walk=el=>{
      if(el.nodeType!==Node.ELEMENT_NODE)return;
      const st=el.style;
      if(st){
        const c=parseRgb(st.color);
        if(c&&c[3]>0.05&&isNeutral(c[0],c[1],c[2])){
          const lum=(c[0]+c[1]+c[2])/3;
          if(pageDark&&!themeDark){
            st.color=lum>175?palette.text:palette.muted;
          }else if(!pageDark&&themeDark){
            st.color=lum<85?palette.text:palette.muted;
          }
        }
        const bg=parseRgb(st.backgroundColor);
        if(bg&&bg[3]>0.5&&isNeutral(bg[0],bg[1],bg[2])){
          const lum=(bg[0]+bg[1]+bg[2])/3;
          if((pageDark&&lum<45)||(!pageDark&&lum>220)){
            st.backgroundColor='transparent';
          }
        }
        for(const side of ['Top','Right','Bottom','Left']){
          const bc=parseRgb(st[`border${side}Color`]);
          if(bc&&bc[3]>0.05&&isNeutral(bc[0],bc[1],bc[2])){
            st[`border${side}Color`]=palette.line;
          }
        }
      }
      for(const child of el.children)walk(child);
    };
    if(pageDark!==themeDark)walk(rootNode);
  }

  const DEFAULT_PARTS=Object.freeze({header:true,text:true,media:true,quote:true,metrics:true});

  function screenshotFilename(post){
    return `${sanitizeFilenamePart(post.author,'user')}_${sanitizeFilenamePart(post.id,'0')}_screenshot.png`;
  }

  function createShotRenderer(){
    const defaults=new Map(),embedded=new Map(),references=new Set(),families=new Set(),pending=[];
    let sandbox=null,skipNode=null;
    function defaultStyle(element,pseudo){
      const namespace=pseudo?document.documentElement.namespaceURI:element.namespaceURI,name=pseudo?'span':element.localName,key=`${namespace} ${name}`;
      if(defaults.has(key))return defaults.get(key);
      if(!sandbox){
        sandbox=document.createElement('iframe');sandbox.setAttribute('aria-hidden','true');sandbox.tabIndex=-1;
        sandbox.style.cssText='position:fixed;left:-10000px;top:0;width:600px;height:400px;border:0;visibility:hidden';
        document.body.append(sandbox);
      }
      const doc=sandbox.contentDocument,probe=doc.createElementNS(namespace,name);
      let host=doc.body;
      if(namespace===SVG_NS&&name!=='svg'){host=doc.createElementNS(SVG_NS,'svg');doc.body.append(host);}
      host.append(probe);
      const style=sandbox.contentWindow.getComputedStyle(probe),values=Object.create(null);
      for(let i=0;i<style.length;i++)values[style[i]]=style.getPropertyValue(style[i]);
      (host===doc.body?probe:host).remove();defaults.set(key,values);return values;
    }
    function inlineStyle(style,base,parent){
      const out=[];
      for(let i=0;i<style.length;i++){
        const name=style[i];
        if(SHOT_IGNORED.test(name))continue;
        const value=style.getPropertyValue(name);
        if(value===base[name]&&(!parent||value===parent.getPropertyValue(name)))continue;
        out.push(`${name}:${value}`);
      }
      for(const [width,line] of SHOT_WIDTHS)if(style.getPropertyValue(line)!=='none')out.push(`${width}:${style.getPropertyValue(width)}`);
      for(const family of style.fontFamily.split(','))families.add(family.trim().replace(/^["']|["']$/g,'').toLowerCase());
      return out.join(';');
    }
    function embed(url){
      if(!url||url.startsWith('data:'))return Promise.resolve(url||'');
      let absolute;
      try{absolute=new URL(url,location.href);}catch{return Promise.resolve('');}
      if(absolute.protocol!=='https:'&&absolute.protocol!=='blob:')return Promise.resolve('');
      if(!embedded.has(absolute.href))embedded.set(absolute.href,fetchImageBlob(absolute.href).then(shrinkImage).then(blobDataURL).catch(()=>''));
      return embedded.get(absolute.href);
    }
    function embedStyle(copy){
      const text=copy.getAttribute('style');
      if(!text||!text.includes('url('))return;
      const urls=[...new Set([...text.matchAll(/url\("([^"]+)"\)/g)].map(match=>match[1]))];
      pending.push(Promise.all(urls.map(embed)).then(data=>{
        let next=copy.getAttribute('style');
        urls.forEach((url,i)=>{next=next.replaceAll(`url("${url}")`,data[i]?`url("${data[i]}")`:'none');});
        copy.setAttribute('style',next);
      }));
    }
    function setImage(copy,url){
      copy.setAttribute('src',BLANK_IMAGE);
      pending.push(embed(url).then(data=>{if(data)copy.setAttribute('src',data);}));
    }
    function pseudo(element,which,parent){
      const style=getComputedStyle(element,which),content=style.content;
      if(!content||content==='none'||content==='normal'||style.display==='none')return null;
      const span=document.createElement('span');
      span.setAttribute('style',inlineStyle(style,defaultStyle(element,true),parent));
      const text=content.match(/^"((?:[^"\\]|\\.)*)"$/)?.[1];
      if(text)span.textContent=text.replace(/\\(.)/g,'$1');
      embedStyle(span);return span;
    }
    function clone(node,parent){
      if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.data);
      if(node.nodeType!==Node.ELEMENT_NODE||node.matches(SHOT_SKIP)||skipNode?.(node))return null;
      const style=getComputedStyle(node);
      if(style.display==='none')return null;
      const name=node.localName;
      let copy;
      if(name==='video'||name==='canvas'){
        copy=document.createElement('img');
        let source=name==='video'?node.poster:'';
        if(name==='canvas')try{source=node.toDataURL();}catch{}
        if(!source)source=node.closest('[data-testid="videoPlayer"]')?.querySelector('img')?.currentSrc||'';
        copy.setAttribute('style',`${inlineStyle(style,defaultStyle(node),parent)};object-fit:${style.objectFit==='fill'?'cover':style.objectFit}`);
        setImage(copy,source);return copy;
      }
      copy=document.createElementNS(node.namespaceURI,name);
      for(const attribute of node.attributes){
        if(/^(on|data-)|^(style|srcset|sizes|loading|tabindex|contenteditable|autofocus)$/i.test(attribute.name))continue;
        try{copy.setAttributeNS(attribute.namespaceURI,attribute.name,attribute.value);}catch{}
      }
      if(name==='use'){
        const target=(node.getAttribute('href')||node.getAttribute('xlink:href')||'').trim();
        if(target.startsWith('#'))references.add(target.slice(1));
      }
      let inline=inlineStyle(style,defaultStyle(node),parent);
      if(style.textOverflow==='ellipsis'&&node.scrollWidth<=node.clientWidth)inline+=';text-overflow:clip;overflow:visible';
      copy.setAttribute('style',inline);
      embedStyle(copy);
      if(name==='img'){setImage(copy,node.currentSrc||node.src);return copy;}
      if(name==='image'&&node.namespaceURI===SVG_NS){
        const href=node.getAttribute('href')||node.getAttribute('xlink:href');
        pending.push(embed(href).then(data=>{copy.setAttribute('href',data||BLANK_IMAGE);copy.removeAttribute('xlink:href');}));
      }
      if(name==='input'||name==='textarea')copy.setAttribute('value',node.value);
      const before=pseudo(node,'::before',style);if(before)copy.append(before);
      const shift=node.scrollLeft||node.scrollTop?`${-node.scrollLeft}px ${-node.scrollTop}px`:'';
      for(const child of node.childNodes){
        const part=clone(child,style);if(!part)continue;
        if(shift&&part.nodeType===Node.ELEMENT_NODE)part.style.translate=shift;
        copy.append(part);
      }
      const after=pseudo(node,'::after',style);if(after)copy.append(after);
      return copy;
    }
    async function fontFaces(){
      const faces=[];
      for(const sheet of document.styleSheets){
        let rules;try{rules=sheet.cssRules;}catch{continue;}
        for(const rule of rules){
          if(!(rule instanceof CSSFontFaceRule))continue;
          const family=rule.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g,'').toLowerCase();
          const url=rule.style.getPropertyValue('src').match(/url\(\s*["']?([^"')]+)["']?\s*\)/)?.[1];
          if(!families.has(family)||!url)continue;
          faces.push(embed(new URL(url,sheet.href||location.href).href).then(data=>{
            if(!data)return '';
            const descriptors=['font-family','font-style','font-weight','font-stretch','unicode-range','font-display'].map(name=>[name,rule.style.getPropertyValue(name)]).filter(([,value])=>value);
            return `@font-face{${descriptors.map(([name,value])=>`${name}:${value}`).join(';')};src:url("${data}")}`;
          }));
        }
      }
      return (await Promise.all(faces)).join('\n');
    }
    function noteFamily(value){for(const family of value.split(','))families.add(family.trim().replace(/^["']|["']$/g,'').toLowerCase());}

    // Build a selective skip predicate for per-post content toggles (header, text, media, quote, metrics).
    function buildPartSkips(article,actions,parts){
      const p={...DEFAULT_PARTS,...parts};
      const blocked=new Set();
      const addAll=selector=>{
        for(const el of article.querySelectorAll(selector)){
          if(el!==article&&ownsPostContent(article,el))blocked.add(el);
        }
      };
      if(!p.header){
        addAll('[data-testid="User-Name"],[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],.x-avatar');
        const avatar=findAvatarElement(article);
        if(avatar){
          // Also skip a dedicated thin avatar sidebar column if it contains no tweetText.
          let col=avatar.parentElement;
          while(col&&col!==article&&col.getBoundingClientRect().width<=72&&!col.querySelector(POST_TEXT)){
            blocked.add(col);
            col=col.parentElement;
          }
        }
      }
      if(!p.text){
        addAll(`${POST_TEXT},${SHOW_MORE}`);
      }
      if(!p.media){
        addAll('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-testid="card.layoutLarge.media"],[data-testid="card.layoutSmall.media"]');
        for(const img of article.querySelectorAll('img[src*="pbs.twimg.com/media"],img[src*="video_thumb"]')){
          if(!ownsPostContent(article,img))continue;
          const wrap=img.closest('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],a')||img;
          if(wrap!==article)blocked.add(wrap);
        }
      }
      if(!p.quote){
        // ownsPostContent() excludes elements inside QUOTE (including QUOTE itself), so collect outermost quote/card boxes directly belonging to this article.
        for(const el of article.querySelectorAll(`${QUOTE},[data-testid="card.wrapper"]`)){
          if(el===article)continue;
          const ownerArticle=el.parentElement?.closest('article');
          if(ownerArticle&&ownerArticle!==article)continue;
          const parentQuote=el.parentElement?.closest(QUOTE);
          if(parentQuote&&parentQuote!==article)continue;
          blocked.add(el);
        }
      }
      if(!p.metrics){
        if(actions)blocked.add(actions);
        addAll('[data-testid="app-text-transition-container"],a[href$="/analytics"],a[href$="/retweets"],a[href$="/likes"],a[href$="/quotes"]');
      }
      return blocked;
    }

    function measureClonedHeight(node,width){
      const probe=document.createElement('div');
      probe.style.cssText=`position:fixed;left:-10000px;top:0;width:${width}px;visibility:hidden;pointer-events:none;overflow:visible`;
      probe.append(node);
      document.body.append(probe);
      const h=Math.ceil(probe.getBoundingClientRect().height||node.getBoundingClientRect().height);
      probe.remove();
      return Math.max(24,h);
    }

    function copyArticle(article,column,parts){
      const {actions}=postActionSlot(article);
      const restore=narrow(article,column);
      try{return copyNarrowed(article,actions,parts);}finally{restore();}
    }
    function fitColumn(article){
      const restore=narrow(article);
      try{return Math.ceil(article.getBoundingClientRect().width);}finally{restore();}
    }
    function narrow(article,column){
      const live=article.getBoundingClientRect().width;
      if(!column&&live<=SHOT_MIN_COLUMN+1)return ()=>{};
      if(column&&Math.abs(live-column)<=1)return ()=>{};
      const width=article.style.getPropertyValue('width'),widthPriority=article.style.getPropertyPriority('width');
      const max=article.style.getPropertyValue('max-width'),maxPriority=article.style.getPropertyPriority('max-width');
      const set=value=>{article.style.setProperty('width',`${value}px`,'important');article.style.setProperty('max-width',`${value}px`,'important');};
      const start=column||Math.min(SHOT_COLUMN,live);
      set(start);
      if(column)return ()=>restore();
      const photos=mediaPhotosInArticle(article);
      if(photos.length!==1||photos[0].naturalHeight<=photos[0].naturalWidth||article.querySelector(QUOTE+',video,[data-testid="videoPlayer"]'))return restore;
      const fit=contentWidth(article,photos[0]);
      if(fit<start-32)set(Math.max(SHOT_MIN_COLUMN,fit));
      return ()=>restore();
      function restore(){
        if(width)article.style.setProperty('width',width,widthPriority);else article.style.removeProperty('width');
        if(max)article.style.setProperty('max-width',max,maxPriority);else article.style.removeProperty('max-width');
      }
    }
    function contentWidth(article,photo){
      const {actions}=postActionSlot(article),rect=article.getBoundingClientRect();
      let right=0;
      const reach=box=>{if(box.width&&box.height)right=Math.max(right,box.right);};
      const walker=document.createTreeWalker(article,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode:node=>{
        if(node.nodeType===Node.ELEMENT_NODE&&(node.matches(SHOT_SKIP)||actions&&(actions.contains(node)||actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING)))return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }});
      const range=document.createRange();
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(node.nodeType===Node.TEXT_NODE){
          if(!node.data.trim())continue;
          range.selectNodeContents(node);for(const box of range.getClientRects())reach(box);continue;
        }
        if(/^(img|video|canvas|svg)$/.test(node.localName)){reach(node.getBoundingClientRect());continue;}
        if(node.contains(photo))continue;
        const style=getComputedStyle(node);
        if(style.display==='none'||style.visibility==='hidden')continue;
        if(parseFloat(style.borderRightWidth)||style.backgroundImage!=='none'||style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.backgroundColor!=='transparent')reach(node.getBoundingClientRect());
      }
      const text=article.querySelector('[data-testid="tweetText"]')?.getBoundingClientRect();
      const padding=text?Math.max(0,rect.right-text.right):16;
      return right?Math.ceil(right-rect.left+padding):rect.width;
    }
    function copyNarrowed(article,actions,parts){
      const rect=article.getBoundingClientRect(),width=Math.ceil(rect.width);
      let bottom=rect.bottom;
      if(actions)for(let node=actions;node&&node!==article;node=node.parentElement)if(node.nextElementSibling){bottom=Math.min(bottom,actions.getBoundingClientRect().bottom+12);break;}
      let height=Math.ceil(bottom-rect.top);
      if(!width||!height)throw Error('Post is not visible on screen.');
      const blocked=parts?buildPartSkips(article,actions,parts):null;
      const customParts=!!(blocked&&blocked.size);
      skipNode=node=>{
        if(actions&&!actions.contains(node)&&(actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING))return true;
        if(blocked&&blocked.has(node))return true;
        return false;
      };
      const tone=nativeColors();
      try{
        const node=clone(article,null);
        node.style.margin='0';node.style.transform='none';node.style.width=`${width}px`;node.style.boxSizing='border-box';
        if(customParts){
          node.style.height='auto';
          node.style.minHeight='0';
          height=measureClonedHeight(node,width);
        }
        return {node,width,height};
      }finally{skipNode=null;tone();}
    }
    function copyElement(element){
      const tone=nativeColors();
      let node;try{node=clone(element,null);}finally{tone();}
      node.style.margin='0';node.style.transform='none';
      return node;
    }
    function image(url,style){
      const img=document.createElement('img');img.setAttribute('style',style);img.setAttribute('alt','');
      setImage(img,url);return img;
    }
    async function render(frame,width,height){
      try{
        const styleSheet=document.createElement('style');frame.prepend(styleSheet);
        if(references.size){
          const defs=document.createElementNS(SVG_NS,'svg');defs.setAttribute('style','position:absolute;width:0;height:0;overflow:hidden');
          for(const id of references){const symbol=document.getElementById(id);if(symbol)defs.append(clone(symbol,null)||symbol.cloneNode(true));}
          frame.prepend(defs);
        }
        styleSheet.textContent=await fontFaces();
        await Promise.all(pending);
        const markup=new XMLSerializer().serializeToString(frame);
        const svg=`<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
        const source=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        const scale=Math.max(1,Math.min(3,Math.max(2,devicePixelRatio||1),16000/height,16000/width));
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        const context=canvas.getContext('2d');
        context.scale(scale,scale);
        for(let pass=0;pass<(SAFARI?3:1);pass++){
          const picture=new Image();picture.src=source;
          await picture.decode();
          if(pass)await new Promise(resolve=>setTimeout(resolve,120));
          context.clearRect(0,0,width,height);context.drawImage(picture,0,0,width,height);
        }
        return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Failed to export PNG.')),'image/png'));
      }finally{sandbox?.remove();sandbox=null;}
    }
    function dispose(){sandbox?.remove();sandbox=null;}
    return {copyArticle,copyElement,dispose,fitColumn,image,noteFamily,render};
  }

  const SHOW_MORE='[data-testid="tweet-text-show-more-link"]';
  function ownedPart(article,selector){return [...article.querySelectorAll(selector)].find(element=>ownsPostContent(article,element))||null;}

  // Cross-layout (Legacy + XDS) avatar finder
  function findAvatarElement(article){
    return ownedPart(article,'[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],.x-avatar')
      ||ownedPart(article,'a[href^="/"] img[src*="profile_images"]')?.closest('a')
      ||ownedPart(article,'img[src*="profile_images"]');
  }

  // Detect vertical thread connector line above/below an article's avatar (Legacy + XDS).
  function threadLine(article,upward){
    const avatar=findAvatarElement(article);
    if(!avatar)return false;
    const box=avatar.getBoundingClientRect();
    if(!box.width||!box.height)return false;
    const center=(box.left+box.right)/2;
    const scope=article.closest('[data-testid="cellInnerDiv"],li[data-index]')||article;
    for(const line of scope.querySelectorAll('div,span')){
      if(line===article||line.contains(avatar)||avatar.contains(line))continue;
      const rect=line.getBoundingClientRect();
      if(rect.width<=0||rect.width>4||rect.height<4||Math.abs((rect.left+rect.right)/2-center)>8)continue;
      if(article.contains(line)&&!ownsPostContent(article,line))continue;
      if(upward?rect.bottom<=box.top+4:rect.top>=box.bottom-4)return true;
    }
    return false;
  }

  // All top-level timeline articles in the primary column in DOM order.
  function primaryArticles(article){
    const container=article.closest('[data-xm-primary],[data-testid="primaryColumn"],main')||document;
    return [...container.querySelectorAll('article')].filter(a=>a.parentElement?.closest('article')===null&&a.getBoundingClientRect().height>0);
  }

  // Check if `reply` explicitly shows "Replying to @<parentAuthor>" above its body text.
  function hasReplyingToHandle(reply,parentAuthor){
    if(!parentAuthor)return false;
    const handle=`@${parentAuthor.toLowerCase()}`;
    const textEl=ownedPart(reply,POST_TEXT);
    for(const a of reply.querySelectorAll('a[href^="/"]')){
      if(!ownsPostContent(reply,a))continue;
      if(textEl&&textEl.contains(a))continue;
      if(a.textContent.trim().toLowerCase()===handle){
        const ctx=(a.parentElement?.textContent||'').trim();
        if(ctx.length<120&&!/^@/.test(ctx))return true;
      }
    }
    return false;
  }

  // Collect parent posts (including the focal main tweet on /status/<id> pages + thread ancestors
  // on both legacy and XDS timelines), oldest first.
  function threadParents(article){
    const list=primaryArticles(article);
    const idx=list.indexOf(article);
    if(idx<=0)return [];
    const seen=new Set([article]);
    const collected=[];

    const collectThreadChainUp=(startIdx)=>{
      const chain=[];
      let curIdx=startIdx;
      while(curIdx>0&&chain.length<10){
        const cur=list[curIdx];
        const prev=list[curIdx-1];
        if(!prev||seen.has(prev))break;
        const connected=(threadLine(cur,true)&&threadLine(prev,false))
          ||hasReplyingToHandle(cur,postIdentity(prev)?.author);
        if(!connected)break;
        chain.unshift(prev);
        seen.add(prev);
        curIdx--;
      }
      return chain;
    };

    // 1. On /status/<id> detail pages, ALWAYS capture the focal main tweet (and its ancestors)
    //    when screenshotting a reply below it — even across reply composers & sort headers!
    const statusMatch=location.pathname.match(/\/status\/(\d+)/);
    const pageStatusId=statusMatch?statusMatch[1]:'';
    let focalIdx=-1;
    if(pageStatusId){
      focalIdx=list.findIndex(a=>postIdentity(a)?.id===pageStatusId);
    }

    if(focalIdx>=0&&idx>focalIdx){
      const focal=list[focalIdx];
      // Direct sub-thread parents above the clicked reply, stopping before focal.
      const subParents=[];
      let curIdx=idx;
      while(curIdx>focalIdx+1&&subParents.length<6){
        const cur=list[curIdx];
        const prev=list[curIdx-1];
        if(!prev)break;
        const connected=(threadLine(cur,true)&&threadLine(prev,false))
          ||hasReplyingToHandle(cur,postIdentity(prev)?.author);
        if(!connected)break;
        subParents.unshift(prev);
        seen.add(prev);
        curIdx--;
      }
      // Ancestors above the focal main tweet.
      const focalAncestors=[];
      if(!seen.has(focal)){
        seen.add(focal);
        focalAncestors.push(...collectThreadChainUp(focalIdx),focal);
      }
      collected.push(...focalAncestors,...subParents);
      return collected;
    }

    // 2. Standard upward thread chain (focal tweet's ancestors, or home/profile reply chain).
    collected.push(...collectThreadChainUp(idx));
    return collected;
  }

  function showMoreButton(article){
    const control=ownedPart(article,SHOW_MORE);
    return control&&(control.localName==='button'||control.getAttribute('role')==='button')?control:null;
  }
  function expandPost(article){
    const button=showMoreButton(article);
    if(!button)return Promise.resolve(false);
    return new Promise(resolve=>{
      let timer=0;
      const observer=new MutationObserver(()=>{if(!button.isConnected)finish();});
      function finish(){observer.disconnect();clearTimeout(timer);setTimeout(()=>resolve(true),60);}
      observer.observe(article,{childList:true,subtree:true});
      timer=setTimeout(finish,3000);
      button.click();
    });
  }
  function postSelection(article){
    const selection=getSelection();
    if(!selection||selection.isCollapsed||!selection.rangeCount)return null;
    const range=selection.getRangeAt(0),text=ownedPart(article,POST_TEXT);
    if(!text||!text.contains(range.startContainer)||!text.contains(range.endContainer))return null;
    return {range:range.cloneRange(),text};
  }
  function postDetails(article){
    const identity=postIdentity(article),names=ownedPart(article,'[data-testid="User-Name"]');
    const name=(names?.querySelector('a')?.textContent||'').trim()||identity?.author||'';
    const time=ownedPart(article,'time[datetime]')?.getAttribute('datetime');
    const lang=typeof activeLang==='function'?activeLang():'en';
    const date=time&&!Number.isNaN(Date.parse(time))?new Date(time).toLocaleDateString(lang,{year:'numeric',month:'long',day:'numeric'}):'';
    const text=(ownedPart(article,POST_TEXT)?.textContent||'').replace(/\s+/g,' ').trim();
    return {...identity,name,date,text,url:identity?`https://x.com/${identity.author}/status/${identity.id}`:''};
  }
  function shotPalette(article,themeKey='auto'){
    const preset=SHOT_THEMES[themeKey];
    const vars=getComputedStyle(root),text=ownedPart(article,POST_TEXT)||ownedPart(article,'[data-testid="User-Name"] span')||article;
    const style=getComputedStyle(text);
    const baseBg=`rgb(${themeRGB.join(',')})`;
    if(preset){
      return {
        canvas:preset.canvas,background:preset.card,text:preset.text,font:style.fontFamily,
        muted:preset.muted,line:preset.line,border:preset.border,shadow:preset.shadow,
      };
    }
    return {
      canvas:baseBg,background:baseBg,text:style.color,font:style.fontFamily,
      muted:vars.getPropertyValue('--xm-muted').trim()||'#536471',
      line:vars.getPropertyValue('--xm-line').trim()||'#cfd9de',
      border:vars.getPropertyValue('--xm-line').trim()||'#cfd9de',
      shadow:'0 16px 40px rgb(0 0 0 / .24)',
    };
  }
  function element(tag,style,text){const node=document.createElement(tag);node.setAttribute('style',style);if(text)node.textContent=text;return node;}
  const SHOT_FOOTER=112;
  function shotFooter(details,palette,width,top,padding){
    const footer=element('div',`position:absolute;left:0;top:${top}px;width:${width}px;height:${SHOT_FOOTER}px;box-sizing:border-box;padding:16px ${padding}px;border-top:1px solid ${palette.line};display:flex;align-items:center;gap:16px;font-family:${palette.font};color:${palette.text};background:${palette.background}`);
    const info=element('div','flex:1;min-width:0;display:flex;flex-direction:column;gap:6px');
    info.append(
      element('div','font-size:15px;line-height:20px;font-weight:700;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere',details.text||details.name),
      element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[details.name,details.author&&`@${details.author}`].filter(Boolean).join(' ')+(details.date?` · ${details.date}`:'')),
      element('div',`font-size:12px;line-height:16px;color:${palette.muted}`,'QR · x.com')
    );
    footer.append(info);
    const grid=details.url&&qrMatrix(details.url);
    if(grid){
      const box=element('div','flex:none;width:80px;height:80px;box-sizing:border-box;padding:4px;border-radius:8px;background:#fff');
      const svg=document.createElementNS(SVG_NS,'svg'),path=document.createElementNS(SVG_NS,'path');
      svg.setAttribute('viewBox',`0 0 ${grid.length} ${grid.length}`);svg.setAttribute('width','72');svg.setAttribute('height','72');svg.setAttribute('shape-rendering','crispEdges');
      let d='';grid.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)d+=`M${x} ${y}h1v1h-1z`;}));
      path.setAttribute('d',d);path.setAttribute('fill','#000');svg.append(path);box.append(svg);footer.append(box);
    }
    return footer;
  }

  // Unified composer supporting vertical stack, 2-column grid, free canvas, themes, borders, shadows, and per-post parts.
  async function composePosts(items,main,cfg={}){
    const renderer=createShotRenderer();
    try{
      const theme=cfg.theme||'auto';
      const palette=shotPalette(main,theme);
      const layout=cfg.layout||'stack';
      const pad=Number.isFinite(cfg.pad)?cfg.pad:0;
      const gap=Number.isFinite(cfg.gap)?cfg.gap:0;
      const radius=Number.isFinite(cfg.radius)?cfg.radius:0;
      const shadowOn=!!cfg.shadow;
      const borderOn=!!cfg.border;
      const footer=!!cfg.footer;
      const forcedWidth=Number.isFinite(cfg.cardWidth)&&cfg.cardWidth>0?cfg.cardWidth:0;
      const column=forcedWidth||(items.length>1?Math.max(...items.map(it=>renderer.fitColumn(it.article))):0);

      const themePreset=SHOT_THEMES[theme];
      const copies=items.map(it=>{
        const c=renderer.copyArticle(it.article,it.width||column,it.parts);
        if(themePreset)remapClonedTheme(c.node,palette,themePreset.dark);
        return {...c,x:it.x,y:it.y};
      });

      const cardDecor=cardRadius=>[
        `background:${palette.background}`,
        `border-radius:${cardRadius}px`,
        borderOn?`border:1px solid ${palette.border}`:'',
        shadowOn?`box-shadow:${palette.shadow}`:'',
        'overflow:hidden',
        'box-sizing:border-box',
      ].filter(Boolean).join(';');

      const frame=element('div','');
      let totalW=0,totalH=0;

      if(layout==='free'){
        let maxRight=0,maxBottom=0;
        copies.forEach((copy,i)=>{
          const x=Number.isFinite(copy.x)?copy.x:(pad+(i%2)*((column||copy.width)+Math.max(16,gap)));
          const y=Number.isFinite(copy.y)?copy.y:(pad+Math.floor(i/2)*(copy.height+Math.max(16,gap)));
          const slot=element('div',`position:absolute;left:${Math.round(x)}px;top:${Math.round(y)}px;width:${copy.width}px;height:${copy.height}px;${cardDecor(radius)}`);
          slot.append(copy.node);
          frame.append(slot);
          maxRight=Math.max(maxRight,x+copy.width);
          maxBottom=Math.max(maxBottom,y+copy.height);
        });
        totalW=Math.max(400,Math.ceil(maxRight+pad));
        totalH=Math.max(200,Math.ceil(maxBottom+pad));
        if(footer){
          frame.append(shotFooter(postDetails(main),palette,totalW,totalH,Math.max(16,pad)));
          totalH+=SHOT_FOOTER;
        }
      }else if(layout==='grid'&&copies.length>1){
        const colW=Math.max(...copies.map(c=>c.width));
        const colY=[pad,pad];
        copies.forEach(copy=>{
          const col=colY[0]<=colY[1]?0:1;
          const x=pad+col*(colW+gap);
          const y=colY[col];
          const slot=element('div',`position:absolute;left:${x}px;top:${y}px;width:${copy.width}px;height:${copy.height}px;${cardDecor(radius)}`);
          slot.append(copy.node);
          frame.append(slot);
          colY[col]=y+copy.height+gap;
        });
        totalW=pad*2+colW*2+gap;
        totalH=Math.max(colY[0],colY[1])-gap+pad;
        if(footer){
          frame.append(shotFooter(postDetails(main),palette,totalW,totalH,Math.max(16,pad)));
          totalH+=SHOT_FOOTER;
        }
      }else{
        const colW=Math.max(...copies.map(c=>c.width));
        totalW=colW+pad*2;
        let y=pad;
        copies.forEach((copy,i)=>{
          const slot=element('div',`position:absolute;left:${pad}px;top:${y}px;width:${copy.width}px;height:${copy.height}px;${cardDecor(radius)}`);
          slot.append(copy.node);
          frame.append(slot);
          y+=copy.height+(i<copies.length-1?gap:0);
        });
        totalH=y+pad;
        if(footer){
          frame.append(shotFooter(postDetails(main),palette,totalW,totalH,Math.max(16,pad)));
          totalH+=SHOT_FOOTER;
        }
      }

      frame.setAttribute('style',`position:relative;width:${totalW}px;height:${totalH}px;overflow:hidden;background:${palette.canvas}`);
      renderer.noteFamily(palette.font);
      return await renderer.render(frame,totalW,totalH);
    }finally{renderer.dispose();}
  }

  async function shootPosts(articles,main,footer){
    return composePosts(articles.map(article=>({article,parts:DEFAULT_PARTS})),main,{footer});
  }

  async function shootExcerpt(article,{range,text},footer,cfg={}){
    const renderer=createShotRenderer();
    try{
      const palette=shotPalette(article,cfg.theme||'auto'),details=postDetails(article);
      const box=text.getBoundingClientRect(),style=getComputedStyle(text);
      const lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.3||20;
      const rects=[...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0);
      if(!rects.length)throw Error('Selected text is not visible.');
      const first=Math.max(box.top,Math.min(...rects.map(rect=>rect.top))-3),last=Math.min(box.bottom,Math.max(...rects.map(rect=>rect.bottom))+3);
      const lines=[];
      const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT);
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(!node.data.trim())continue;
        const whole=document.createRange();whole.selectNodeContents(node);
        for(const rect of whole.getClientRects()){
          if(rect.width<1||!rect.height||rect.bottom<=box.top||rect.top>=box.bottom)continue;
          const line=lines.find(line=>Math.abs(line.top-rect.top)<lineHeight/2);
          if(line){line.top=Math.min(line.top,rect.top);line.bottom=Math.max(line.bottom,rect.bottom);}else lines.push({top:rect.top,bottom:rect.bottom});
        }
      }
      lines.sort((a,b)=>a.top-b.top);
      const above=lines.filter(line=>line.bottom<=first+4).slice(-2),below=lines.filter(line=>line.top>=last-4).slice(0,2);
      const top=Math.max(box.top,above.length?Math.min(first,above[0].top-3):first);
      const bottom=Math.min(box.bottom,below.length?Math.max(last,below.at(-1).bottom+3):last);
      const fadeTop=first-top,fadeBottom=bottom-last,height=Math.ceil(bottom-top),textWidth=Math.ceil(box.width);
      const outerPad=Number.isFinite(cfg.pad)?cfg.pad:0;
      const cardRadius=Number.isFinite(cfg.radius)?cfg.radius:0;
      const padding=28,cardW=textWidth+padding*2,header=40,gap=20;
      const cardH=padding+header+gap+height+padding;
      const frame=element('div','');
      const card=element('div',`position:absolute;left:${outerPad}px;top:${outerPad}px;width:${cardW}px;height:${cardH}px;overflow:hidden;background:${palette.background};border-radius:${cardRadius}px;${cfg.border?`border:1px solid ${palette.border};`:''}${cfg.shadow?`box-shadow:${palette.shadow};`:''}`);
      const author=element('div',`position:absolute;left:${padding}px;top:${padding}px;width:${textWidth}px;height:${header}px;display:flex;align-items:center;gap:12px;font-family:${palette.font};color:${palette.text}`);
      const avatar=findAvatarElement(article)?.querySelector?.('img')||ownedPart(article,'img[src*="profile_images"]');
      if(avatar)author.append(renderer.image(avatar.currentSrc||avatar.src,'width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none'));
      const names=element('div','min-width:0;display:flex;flex-direction:column');
      names.append(
        element('div','font-size:15px;line-height:20px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis',details.name),
        element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[details.author&&`@${details.author}`,details.date].filter(Boolean).join(' · '))
      );
      author.append(names);
      const fade=`linear-gradient(to bottom,transparent 0,#000 ${fadeTop}px,#000 ${height-fadeBottom}px,transparent ${height}px)`;
      const view=element('div',`position:absolute;left:${padding}px;top:${padding+header+gap}px;width:${textWidth}px;height:${height}px;overflow:hidden;-webkit-mask-image:${fade};mask-image:${fade}`);
      const copy=renderer.copyElement(text);
      const exPreset=SHOT_THEMES[cfg.theme||'auto'];
      if(exPreset)remapClonedTheme(copy,palette,exPreset.dark);
      copy.style.position='absolute';copy.style.left='0';copy.style.top=`${box.top-top}px`;copy.style.width=`${textWidth}px`;
      view.append(copy);card.append(author,view);frame.append(card);
      const width=cardW+outerPad*2;
      let total=cardH+outerPad*2;
      if(footer){frame.append(shotFooter(details,palette,width,total,Math.max(padding,outerPad)));total+=SHOT_FOOTER;}
      frame.setAttribute('style',`position:relative;width:${width}px;height:${total}px;overflow:hidden;background:${palette.canvas}`);
      renderer.noteFamily(palette.font);
      return await renderer.render(frame,width,total);
    }finally{renderer.dispose();}
  }

  function primaryArticleForOptions(article,options){
    if(options?.items?.length){
      return options.items.find(it=>it.article===article)?.article||options.items[0].article;
    }
    return article;
  }

  async function capturePost(article,options){
    if(options.excerpt)return shootExcerpt(article,options.excerpt,options.footer,options);
    if(options.items&&options.items.length){
      if(options.fullText)for(const it of options.items)await expandPost(it.article);
      return composePosts(options.items,primaryArticleForOptions(article,options),options);
    }
    const articles=options.thread?[...threadParents(article),article]:[article];
    if(options.fullText)for(const post of articles)await expandPost(post);
    return shootPosts(articles,article,options.footer);
  }

  function fetchImageBlob(url){
    return fetch(url,{credentials:'omit',mode:'cors'}).then(response=>{if(!response.ok)throw Error(response.status);return response.blob();}).catch(()=>new Promise((resolve,reject)=>{
      if(typeof GM_xmlhttpRequest!=='function'||!url.startsWith('https:')){reject(Error('fetch failed'));return;}
      GM_xmlhttpRequest({method:'GET',url,responseType:'blob',anonymous:true,timeout:20000,
        onload:response=>response.status===200&&response.response?resolve(response.response):reject(Error(response.status)),
        onerror:reject,ontimeout:reject});
    }));
  }
  const SAFARI=/^((?!chrome|chromium|crios|fxios|android).)*safari/i.test(navigator.userAgent);
  async function shrinkImage(blob){
    const MAX=2048;
    if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||typeof createImageBitmap!=='function')return blob;
    let bitmap;try{bitmap=await createImageBitmap(blob);}catch{return blob;}
    const ratio=MAX/Math.max(bitmap.width,bitmap.height);
    if(ratio>=1){bitmap.close?.();return blob;}
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
    return await new Promise(resolve=>canvas.toBlob(out=>resolve(out||blob),blob.type==='image/png'?'image/png':'image/jpeg',0.92));
  }
  function nativeColors(){
    const tone=root.getAttribute('data-xm-reading');
    if(tone===null)return ()=>{};
    root.removeAttribute('data-xm-reading');
    return ()=>root.setAttribute('data-xm-reading',tone);
  }
  function blobDataURL(blob){
    return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
  }
  function saveScreenshot(blob,name){
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=name;link.style.display='none';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }

  // Collect candidate posts around `article` for the Advanced Screenshot Studio.
  function collectStudioCandidates(article){
    const parents=threadParents(article);
    const statusMatch=location.pathname.match(/\/status\/(\d+)/);
    const pageStatusId=statusMatch?statusMatch[1]:'';
    const all=primaryArticles(article);
    const baseSet=new Set([...parents,article]);
    const extras=[];
    const idx=all.indexOf(article);
    if(idx>=0){
      for(let i=Math.max(0,idx-3);i<Math.min(all.length,idx+6);i++){
        if(!baseSet.has(all[i])&&extras.length<6)extras.push(all[i]);
      }
    }
    const list=[...parents,article,...extras];
    return list.map((node,index)=>{
      const info=postDetails(node);
      const isMain=!!(pageStatusId&&info.id===pageStatusId)||(parents.length>0&&node===parents[0]);
      const isCurrent=node===article;
      return {
        uid:`p${index}`,
        article:node,
        info,
        included:baseSet.has(node),
        isMain,
        isCurrent,
        parts:{...DEFAULT_PARTS},
        x:null,
        y:null,
      };
    });
  }

  function createPostScreenshot(getEnabled){
    const ACTION='[data-xm-screenshot]';
    const ICON_CAMERA='M9.4 4h5.2l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.9l1.5-2Zm1 2-1.5 2H4v10h16V8h-4.9l-1.5-2h-3.2ZM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z';
    const ICON_DONE='m9.5 18.5-6-6L5 11l4.5 4.5L20 5l1.5 1.5z';
    const ICON_ERROR='M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-1 3h2v7h-2V7Zm0 9h2v2h-2v-2Z';

    let activeStudioShadow=null,activeStudioFinish=null;

    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function reset(button){
      if(button.disabled)return;
      button.removeAttribute('data-xm-download-error');button.removeAttribute('data-xm-shot-result');setIcon(button,ICON_CAMERA);
      const title=`${t('actScreenshot')} · ${t('screenshotNote')}`;
      const output=button.querySelector('.xm-media-result');
      if(button.title!==title)button.title=title;
      if(button.getAttribute('aria-label')!==t('actScreenshot'))button.setAttribute('aria-label',t('actScreenshot'));
      if(output.textContent)output.textContent='';
    }
    function copyImage(blob){
      if(!navigator.clipboard?.write||typeof ClipboardItem!=='function')return Promise.reject(Error('unsupported'));
      return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
    }

    // =========================================================================
    // Advanced Screenshot Studio (Alt+Click on screenshot button)
    // =========================================================================
    function openStudio(anchor,article,initialOptions,selection){
      return new Promise(resolve=>{
        if(activeStudioFinish)activeStudioFinish(null);
        document.getElementById('xm-shot-studio')?.remove();
        const hostEl=document.createElement('div');
        hostEl.id='xm-shot-studio';
        const sRoot=hostEl.attachShadow({mode:'closed'});
        activeStudioShadow=sRoot;

        const candidates=collectStudioCandidates(article);
        const state={
          mode:initialOptions.excerpt&&selection?'excerpt':(initialOptions.thread&&candidates.filter(c=>c.included).length>1?'thread':'single'),
          theme:(themeRGB[0]+themeRGB[1]+themeRGB[2])/3<128?'midnight':'gradient',
          layout:'stack',
          pad:28,
          gap:14,
          radius:16,
          cardWidth:560,
          shadow:true,
          border:true,
          footer:!!initialOptions.footer,
          fullText:!!initialOptions.fullText,
          selectedUid:candidates.find(c=>c.isCurrent)?.uid||candidates[0]?.uid||'',
        };
        if(state.mode==='single'){
          for(const c of candidates)c.included=c.isCurrent;
        }

        function estimateCardHeight(c,colW){
          const r=c.article.getBoundingClientRect();
          return Math.max(120,Math.round(r.height*(colW/Math.max(300,r.width))));
        }
        function autoArrangeFree(preservePositioned=false){
          const colW=state.cardWidth;
          const stepX=colW+Math.max(20,state.gap);
          let col0Y=state.pad,col1Y=state.pad;
          const inc=candidates.filter(c=>c.included);
          if(preservePositioned){
            for(const c of inc){
              if(Number.isFinite(c.x)&&Number.isFinite(c.y)){
                const h=estimateCardHeight(c,colW);
                if(c.x<state.pad+colW/2)col0Y=Math.max(col0Y,c.y+h+Math.max(20,state.gap));
                else col1Y=Math.max(col1Y,c.y+h+Math.max(20,state.gap));
              }
            }
          }
          inc.forEach(c=>{
            if(preservePositioned&&Number.isFinite(c.x)&&Number.isFinite(c.y))return;
            const h=estimateCardHeight(c,colW);
            const col=inc.length>1?(col0Y<=col1Y?0:1):0;
            c.x=state.pad+col*stepX;
            c.y=col===0?col0Y:col1Y;
            if(col===0)col0Y+=h+Math.max(20,state.gap);
            else col1Y+=h+Math.max(20,state.gap);
          });
        }
        autoArrangeFree(false);

        sRoot.innerHTML=`<style>
          :host{all:initial;font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Noto Sans JP","Noto Sans KR",sans-serif;color:var(--xm-text,#0f1419);color-scheme:var(--xm-scheme,light)}
          *{box-sizing:border-box}
          button,input{font:inherit;color:inherit}
          button{cursor:pointer}
          [hidden]{display:none!important}
          .backdrop{position:fixed;inset:0;z-index:2147483060;background:rgb(0 0 0 / .62);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px}
          .shell{width:min(1140px,96vw);height:min(820px,92vh);background:var(--xm-panel,#ffffff);color:var(--xm-text,#0f1419);border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:16px;box-shadow:0 28px 80px rgb(0 0 0 / .45);display:flex;flex-direction:column;overflow:hidden}
          .top{height:50px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);background:color-mix(in srgb,currentColor 2.5%,var(--xm-panel,#fff))}
          .top h2{margin:0;font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px}
          .xbtn{width:30px;height:30px;border:0;border-radius:8px;background:transparent;display:grid;place-items:center;font-size:16px}
          .xbtn:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
          .main{flex:1;min-height:0;display:grid;grid-template-columns:348px 1fr}
          @media(max-width:860px){.main{grid-template-columns:1fr;grid-template-rows:1fr 42%}}
          .side{overflow-y:auto;padding:12px;border-right:1px solid color-mix(in srgb,currentColor 10%,transparent);display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain}
          .sec-title{margin:0 0 6px;font-size:11px;font-weight:800;letter-spacing:.04em;color:var(--xm-muted,#536471);display:flex;align-items:center;justify-content:space-between}
          .seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;border-radius:8px;background:color-mix(in srgb,currentColor 7%,transparent)}
          .seg button{height:28px;border:0;border-radius:6px;background:transparent;font-size:12px;font-weight:600;color:var(--xm-muted,#536471);padding:0 6px}
          .seg button[aria-pressed=true]{background:var(--xm-panel,#fff);color:var(--xm-text,#0f1419);font-weight:700;box-shadow:0 1px 3px rgb(0 0 0 / .16)}
          .seg button:disabled{opacity:.4;cursor:default}
          .swatches{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
          .swatch{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;border:1.5px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:9px;background:transparent;font-size:11px;font-weight:600}
          .swatch[aria-pressed=true]{border-color:#1d9bf0;background:rgb(29 155 240 / .12)}
          .sw-chip{width:100%;height:24px;border-radius:5px;border:1px solid rgb(128 128 128 / .25)}
          .plist{display:flex;flex-direction:column;gap:5px}
          .pitem{display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:8px;background:color-mix(in srgb,currentColor 2.5%,transparent);cursor:pointer}
          .pitem[data-selected=true]{border-color:#1d9bf0;background:rgb(29 155 240 / .1)}
          .pitem[data-over=true]{border-color:#1d9bf0;box-shadow:0 0 0 2px rgb(29 155 240 / .22)}
          .pitem input[type=checkbox]{margin:0;flex:none;width:15px;height:15px;accent-color:#1d9bf0}
          .pmeta{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
          .phead{display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700}
          .phead .badge{font-size:10px;padding:1px 5px;border-radius:4px;background:rgb(29 155 240 / .16);color:#1d9bf0;font-weight:700}
          .psnip{font-size:11px;color:var(--xm-muted,#536471);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .pmove{width:22px;height:22px;padding:0;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:5px;background:color-mix(in srgb,currentColor 8%,transparent);color:var(--xm-text,#e7e9ea);font-size:11px;font-weight:700;display:grid;place-items:center}
          .pmove:disabled{opacity:.35;cursor:default}
          .chips{display:flex;flex-wrap:wrap;gap:5px}
          .chip{height:28px;padding:0 9px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:999px;background:transparent;font-size:11.5px;font-weight:600;color:var(--xm-muted,#536471)}
          .chip[aria-pressed=true]{background:rgb(29 155 240 / .14);border-color:#1d9bf0;color:var(--xm-text,#0f1419)}
          .mini{height:22px;padding:0 7px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:6px;background:transparent;font-size:11px;font-weight:600;color:var(--xm-muted,#536471)}
          .mini:hover{border-color:#1d9bf0;color:var(--xm-text,#0f1419)}
          .sl{display:grid;grid-template-columns:1fr auto;gap:3px 8px;align-items:center;margin-bottom:8px}
          .sl span{font-size:12px;font-weight:600}
          .sl output{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--xm-muted,#536471)}
          .sl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:#1d9bf0}
          .stage-wrap{display:flex;flex-direction:column;min-width:0;min-height:0;background:repeating-conic-gradient(color-mix(in srgb,currentColor 4%,transparent) 0% 25%,transparent 0% 50%) 50%/18px 18px}
          .stage-bar{flex:none;height:38px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid color-mix(in srgb,currentColor 8%,transparent);background:color-mix(in srgb,var(--xm-panel,#fff) 86%,transparent);font-size:12px;color:var(--xm-muted,#536471)}
          .stage{flex:1;min-height:0;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:24px;position:relative}
          #preview-img{max-width:100%;height:auto;border-radius:10px;box-shadow:0 12px 36px rgb(0 0 0 / .24);display:block}
          #free-board-wrap{flex:none;position:relative}
          #free-board{flex:none;position:relative;border-radius:12px;overflow:hidden;box-shadow:0 12px 36px rgb(0 0 0 / .28);user-select:none;transform-origin:top left}
          .free-card{position:absolute;cursor:grab;border-radius:12px;padding:12px;box-sizing:border-box;display:flex;flex-direction:column;gap:6px;overflow:hidden;touch-action:none}
          .free-card:active{cursor:grabbing;outline:2px solid #1d9bf0}
          .free-card .fc-head{font-size:12.5px;font-weight:700;display:flex;justify-content:space-between;gap:6px}
          .free-card .fc-body{font-size:12px;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical}
          .free-card .fc-tags{font-size:10.5px;opacity:.7;display:flex;gap:5px;flex-wrap:wrap}
          .foot{flex:none;height:54px;display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 16px;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent);background:color-mix(in srgb,currentColor 2.5%,var(--xm-panel,#fff))}
          .btn{height:34px;padding:0 14px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:8px;background:var(--xm-panel,#fff);font-size:12.5px;font-weight:700}
          .btn:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
          .btn.primary{background:#1d9bf0;border-color:#1d9bf0;color:#fff}
          .btn.primary:hover{background:#1a8cd8}
          .btn:disabled{opacity:.45;cursor:default}
          .spacer{flex:1}
          .preview-status{font-size:12px;color:var(--xm-muted,#536471)}
        </style>
        <div class="backdrop" id="backdrop">
          <div class="shell" role="dialog" aria-modal="true" aria-label="${t('shotStudioTitle')}">
            <div class="top">
              <h2>${t('shotStudioTitle')}</h2>
              <button type="button" class="xbtn" id="close-x" data-lg-cursor="highlight" data-lg-cursor-radius="8" aria-label="${t('shotCancel')}">✕</button>
            </div>
            <div class="main">
              <div class="side">
                <div>
                  <div class="sec-title"><span>${t('shotMode')}</span></div>
                  <div class="seg" id="mode-seg">
                    <button type="button" data-mode="thread" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotModeThread')}</button>
                    <button type="button" data-mode="single" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotModeSingle')}</button>
                    <button type="button" data-mode="excerpt" data-lg-cursor="highlight" data-lg-cursor-radius="6" ${selection?'':'disabled'}>${t('shotModeExcerpt')}</button>
                  </div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotStyle')}</span></div>
                  <div class="swatches" id="theme-grid"></div>
                </div>
                <div id="layout-sec">
                  <div class="sec-title">
                    <span>${t('shotLayout')}</span>
                    <button type="button" class="mini" id="reset-free" hidden data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotResetFree')}</button>
                  </div>
                  <div class="seg" id="layout-seg">
                    <button type="button" data-layout="stack" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('layoutStack')}</button>
                    <button type="button" data-layout="grid" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('layoutGrid')}</button>
                    <button type="button" data-layout="free" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('layoutFree')}</button>
                  </div>
                </div>
                <div id="posts-sec">
                  <div class="sec-title"><span>${t('shotPosts')}</span></div>
                  <div class="plist" id="post-list"></div>
                </div>
                <div id="parts-sec">
                  <div class="sec-title">
                    <span id="parts-title">${t('shotParts')}</span>
                    <button type="button" class="mini" id="apply-all-parts" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotApplyAll')}</button>
                  </div>
                  <div class="chips" id="parts-chips"></div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotEdge')}</span></div>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotPad')}</span><output id="out-pad"></output><input type="range" id="sl-pad" min="0" max="80" step="2" data-lg-cursor="off"></label>
                  <label class="sl" id="row-gap" data-lg-cursor="off"><span>${t('shotGap')}</span><output id="out-gap"></output><input type="range" id="sl-gap" min="0" max="40" step="2" data-lg-cursor="off"></label>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotRadius')}</span><output id="out-radius"></output><input type="range" id="sl-radius" min="0" max="32" step="2" data-lg-cursor="off"></label>
                  <label class="sl" id="row-width" data-lg-cursor="off"><span>${t('shotWidth')}</span><output id="out-width"></output><input type="range" id="sl-width" min="380" max="760" step="10" data-lg-cursor="off"></label>
                  <div class="chips" id="edge-chips"></div>
                </div>
              </div>
              <div class="stage-wrap">
                <div class="stage-bar">
                  <span id="stage-label">${t('shotPreview')}</span>
                  <button type="button" class="mini" id="refresh-preview" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotRefresh')}</button>
                </div>
                <div class="stage" id="stage" data-lg-cursor="off">
                  <img id="preview-img" alt="">
                  <div id="free-board-wrap" hidden><div id="free-board"></div></div>
                </div>
              </div>
            </div>
            <div class="foot">
              <span class="preview-status" id="studio-status"></span>
              <span class="spacer"></span>
              <button type="button" class="btn" id="act-cancel" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotCancel')}</button>
              <button type="button" class="btn" id="act-download" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotDownload')}</button>
              <button type="button" class="btn" id="act-both" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotBoth')}</button>
              <button type="button" class="btn primary" id="act-copy" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotCopy')}</button>
            </div>
          </div>
        </div>`;

        const q=sel=>sRoot.querySelector(sel);
        const themeList=[
          ['auto','styleAuto',`rgb(${themeRGB.join(',')})`],
          ['light','styleLight','#eef2f6'],
          ['dark','styleDark','#15181c'],
          ['gradient','styleGradient','linear-gradient(135deg,#4f46e5,#7c3aed,#ec4899)'],
          ['sunset','styleSunset','linear-gradient(135deg,#f97316,#fb7185,#8b5cf6)'],
          ['midnight','styleMidnight','linear-gradient(135deg,#0f172a,#1e1b4b,#0e7490)'],
        ];
        const themeGrid=q('#theme-grid');
        for(const [k,lblKey,bg] of themeList){
          const b=document.createElement('button');
          b.type='button';b.className='swatch';b.dataset.theme=k;
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='9';
          b.innerHTML=`<span class="sw-chip" style="background:${bg}"></span><span>${t(lblKey)}</span>`;
          b.addEventListener('click',()=>{state.theme=k;syncStudioUI();schedulePreview();});
          themeGrid.append(b);
        }

        const PART_KEYS=[['header','partHeader'],['text','partText'],['media','partMedia'],['quote','partQuote'],['metrics','partMetrics']];
        const partsChips=q('#parts-chips');
        for(const [pk,lk] of PART_KEYS){
          const b=document.createElement('button');
          b.type='button';b.className='chip';b.dataset.part=pk;b.textContent=t(lk);
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='999';
          b.addEventListener('click',()=>{
            const sel=candidates.find(c=>c.uid===state.selectedUid);
            if(!sel)return;
            sel.parts[pk]=!sel.parts[pk];
            syncStudioUI();schedulePreview();
          });
          partsChips.append(b);
        }

        const EDGE_TOGGLES=[['shadow','shotShadow'],['border','shotBorder'],['footer','shotFooter'],['fullText','shotFullText']];
        const edgeChips=q('#edge-chips');
        for(const [ek,lk] of EDGE_TOGGLES){
          const b=document.createElement('button');
          b.type='button';b.className='chip';b.dataset.edge=ek;b.textContent=t(lk);
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='999';
          b.addEventListener('click',()=>{state[ek]=!state[ek];syncStudioUI();schedulePreview();});
          edgeChips.append(b);
        }

        q('#apply-all-parts').addEventListener('click',()=>{
          const sel=candidates.find(c=>c.uid===state.selectedUid);
          if(!sel)return;
          for(const c of candidates)c.parts={...sel.parts};
          syncStudioUI();schedulePreview();
        });

        for(const b of sRoot.querySelectorAll('#mode-seg button')){
          b.addEventListener('click',()=>{
            if(b.disabled)return;
            state.mode=b.dataset.mode;
            if(state.mode==='single'){
              for(const c of candidates)c.included=c.isCurrent;
            }else if(state.mode==='thread'){
              const parents=new Set(threadParents(article));
              for(const c of candidates)c.included=c.isCurrent||parents.has(c.article);
            }
            if(!candidates.find(c=>c.uid===state.selectedUid&&c.included)){
              state.selectedUid=candidates.find(c=>c.included)?.uid||state.selectedUid;
            }
            if(state.layout==='free')autoArrangeFree(true);
            syncStudioUI();schedulePreview();
          });
        }
        for(const b of sRoot.querySelectorAll('#layout-seg button')){
          b.addEventListener('click',()=>{
            state.layout=b.dataset.layout;
            if(state.layout==='free')autoArrangeFree(true);
            syncStudioUI();schedulePreview();
          });
        }
        q('#reset-free').addEventListener('click',()=>{autoArrangeFree(false);renderFreeBoard();});

        const bindRange=(id,outId,key)=>{
          const inp=q(id),out=q(outId);
          inp.value=String(state[key]);
          out.textContent=`${state[key]} px`;
          inp.addEventListener('input',()=>{
            state[key]=Number(inp.value);
            out.textContent=`${state[key]} px`;
            schedulePreview();
          });
        };
        bindRange('#sl-pad','#out-pad','pad');
        bindRange('#sl-gap','#out-gap','gap');
        bindRange('#sl-radius','#out-radius','radius');
        bindRange('#sl-width','#out-width','cardWidth');

        let draggedUid='';
        function renderPostList(){
          const listEl=q('#post-list');
          const frag=document.createDocumentFragment();
          candidates.forEach((c,idx)=>{
            const row=document.createElement('div');
            row.className='pitem';
            row.draggable=true;
            row.dataset.uid=c.uid;
            row.dataset.selected=String(c.uid===state.selectedUid);
            const cb=document.createElement('input');
            cb.type='checkbox';cb.checked=c.included;
            cb.addEventListener('change',()=>{
              c.included=cb.checked;
              if(!candidates.some(x=>x.included)){c.included=true;cb.checked=true;}
              if(c.included&&state.mode==='single'){
                for(const other of candidates)if(other!==c)other.included=false;
              }
              if(!candidates.find(x=>x.uid===state.selectedUid&&x.included)){
                state.selectedUid=candidates.find(x=>x.included)?.uid||c.uid;
              }
              if(state.layout==='free')autoArrangeFree(true);
              syncStudioUI();schedulePreview();
            });
            const meta=document.createElement('div');meta.className='pmeta';
            const head=document.createElement('div');head.className='phead';
            const author=document.createElement('span');author.textContent=c.info.name||`@${c.info.author||'post'}`;
            head.append(author);
            if(c.isMain){const b=document.createElement('span');b.className='badge';b.textContent=t('shotMainBadge');head.append(b);}
            if(c.isCurrent){const b=document.createElement('span');b.className='badge';b.textContent=t('shotCurrentBadge');head.append(b);}
            const snip=document.createElement('div');snip.className='psnip';snip.textContent=c.info.text||`@${c.info.author||''}`;
            meta.append(head,snip);
            const up=document.createElement('button');up.type='button';up.className='pmove';up.textContent='↑';up.disabled=idx===0;
            up.dataset.lgCursor='highlight';up.dataset.lgCursorRadius='5';
            const dn=document.createElement('button');dn.type='button';dn.className='pmove';dn.textContent='↓';dn.disabled=idx===candidates.length-1;
            dn.dataset.lgCursor='highlight';dn.dataset.lgCursorRadius='5';
            up.addEventListener('click',ev=>{ev.stopPropagation();[candidates[idx-1],candidates[idx]]=[candidates[idx],candidates[idx-1]];syncStudioUI();schedulePreview();});
            dn.addEventListener('click',ev=>{ev.stopPropagation();[candidates[idx+1],candidates[idx]]=[candidates[idx],candidates[idx+1]];syncStudioUI();schedulePreview();});
            row.addEventListener('click',ev=>{if(ev.target!==cb){state.selectedUid=c.uid;syncStudioUI();}});
            row.addEventListener('dragstart',ev=>{draggedUid=c.uid;ev.dataTransfer?.setData('text/plain',c.uid);});
            row.addEventListener('dragend',()=>{draggedUid='';for(const el of listEl.children)delete el.dataset.over;});
            row.addEventListener('dragover',ev=>{if(!draggedUid||draggedUid===c.uid)return;ev.preventDefault();row.dataset.over='true';});
            row.addEventListener('dragleave',()=>{delete row.dataset.over;});
            row.addEventListener('drop',ev=>{
              ev.preventDefault();delete row.dataset.over;
              const from=candidates.findIndex(x=>x.uid===draggedUid),to=candidates.findIndex(x=>x.uid===c.uid);
              if(from<0||to<0||from===to)return;
              const [moved]=candidates.splice(from,1);candidates.splice(to,0,moved);
              syncStudioUI();schedulePreview();
            });
            row.append(cb,meta,up,dn);
            frag.append(row);
          });
          listEl.replaceChildren(frag);
        }

        function renderFreeBoard(){
          const wrap=q('#free-board-wrap');
          const board=q('#free-board');
          const img=q('#preview-img');
          const isFree=state.mode!=='excerpt'&&state.layout==='free';
          wrap.hidden=!isFree;
          img.hidden=isFree;
          q('#stage-label').textContent=isFree?t('shotDragHint'):t('shotPreview');
          if(!isFree)return;
          autoArrangeFree(true);
          const pal=shotPalette(article,state.theme);
          const inc=candidates.filter(c=>c.included);
          let maxR=640,maxB=400;
          for(const c of inc){
            const h=estimateCardHeight(c,state.cardWidth);
            maxR=Math.max(maxR,(c.x||0)+state.cardWidth+state.pad);
            maxB=Math.max(maxB,(c.y||0)+h+state.pad);
          }
          const stageW=Math.max(360,(q('#stage').clientWidth||620)-48);
          const scale=Math.min(1,stageW/maxR);
          wrap.style.width=`${Math.round(maxR*scale)}px`;
          wrap.style.height=`${Math.round(maxB*scale)}px`;
          board.style.width=`${Math.round(maxR)}px`;
          board.style.height=`${Math.round(maxB)}px`;
          board.style.background=pal.canvas;
          board.style.transform=`scale(${scale})`;
          const frag=document.createDocumentFragment();
          for(const c of inc){
            const h=estimateCardHeight(c,state.cardWidth);
            const card=document.createElement('div');
            card.className='free-card';
            card.style.left=`${Math.round(c.x||0)}px`;
            card.style.top=`${Math.round(c.y||0)}px`;
            card.style.width=`${state.cardWidth}px`;
            card.style.minHeight=`${h}px`;
            card.style.background=pal.background;
            card.style.color=pal.text;
            card.style.borderRadius=`${state.radius}px`;
            card.style.border=state.border?`1px solid ${pal.border}`:'none';
            card.style.boxShadow=state.shadow?pal.shadow:'none';
            const activeParts=PART_KEYS.filter(([pk])=>c.parts[pk]).map(([,lk])=>t(lk)).join(' · ');
            const headDiv=document.createElement('div');headDiv.className='fc-head';
            const nameSpan=document.createElement('span');nameSpan.textContent=c.info.name||c.info.author||'';
            const handleSpan=document.createElement('span');handleSpan.textContent=`@${c.info.author||''}`;
            headDiv.append(nameSpan,handleSpan);
            const bodyDiv=document.createElement('div');bodyDiv.className='fc-body';bodyDiv.textContent=c.info.text||'';
            const tagsDiv=document.createElement('div');tagsDiv.className='fc-tags';tagsDiv.textContent=activeParts;
            card.append(headDiv,bodyDiv,tagsDiv);
            let dragging=false,sx=0,sy=0,ox=0,oy=0;
            card.addEventListener('pointerdown',ev=>{
              ev.preventDefault();dragging=true;sx=ev.clientX;sy=ev.clientY;ox=c.x||0;oy=c.y||0;
              card.setPointerCapture?.(ev.pointerId);
            });
            card.addEventListener('pointermove',ev=>{
              if(!dragging)return;
              c.x=Math.max(0,Math.round(ox+(ev.clientX-sx)/scale));
              c.y=Math.max(0,Math.round(oy+(ev.clientY-sy)/scale));
              card.style.left=`${c.x}px`;card.style.top=`${c.y}px`;
            });
            const end=()=>{if(!dragging)return;dragging=false;renderFreeBoard();};
            card.addEventListener('pointerup',end);
            card.addEventListener('pointercancel',end);
            frag.append(card);
          }
          board.replaceChildren(frag);
        }

        function buildOptions(){
          if(state.mode==='excerpt'&&selection){
            return {
              excerpt:selection,
              theme:state.theme,
              pad:state.pad,
              radius:state.radius,
              shadow:state.shadow,
              border:state.border,
              footer:state.footer,
            };
          }
          const items=candidates.filter(c=>c.included).map(c=>({
            article:c.article,
            parts:{...c.parts},
            x:c.x,
            y:c.y,
            width:state.cardWidth,
          }));
          return {
            excerpt:null,
            items,
            theme:state.theme,
            layout:state.layout,
            pad:state.pad,
            gap:state.gap,
            radius:state.radius,
            cardWidth:state.cardWidth,
            shadow:state.shadow,
            border:state.border,
            footer:state.footer,
            fullText:state.fullText,
          };
        }

        let previewTimer=0,previewGen=0,previewUrl='';
        async function renderPreviewNow(){
          if(state.mode!=='excerpt'&&state.layout==='free'){renderFreeBoard();return;}
          q('#free-board-wrap').hidden=true;q('#preview-img').hidden=false;
          q('#stage-label').textContent=t('shotPreview');
          const gen=++previewGen;
          const st=q('#studio-status');
          st.textContent='…';
          try{
            const blob=await capturePost(article,buildOptions());
            if(gen!==previewGen)return;
            if(previewUrl)URL.revokeObjectURL(previewUrl);
            previewUrl=URL.createObjectURL(blob);
            q('#preview-img').src=previewUrl;
            st.textContent=`${Math.round(blob.size/1024)} KB PNG`;
          }catch(err){
            if(gen===previewGen)st.textContent=err?.message||'Preview error';
          }
        }
        function schedulePreview(){
          clearTimeout(previewTimer);
          if(state.mode!=='excerpt'&&state.layout==='free'){renderFreeBoard();return;}
          previewTimer=setTimeout(renderPreviewNow,140);
        }

        function syncStudioUI(){
          const isExcerpt=state.mode==='excerpt';
          for(const b of sRoot.querySelectorAll('#mode-seg button'))b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode));
          for(const b of sRoot.querySelectorAll('#theme-grid button'))b.setAttribute('aria-pressed',String(b.dataset.theme===state.theme));
          for(const b of sRoot.querySelectorAll('#layout-seg button'))b.setAttribute('aria-pressed',String(b.dataset.layout===state.layout));
          q('#layout-sec').hidden=isExcerpt;
          q('#posts-sec').hidden=isExcerpt;
          q('#parts-sec').hidden=isExcerpt;
          q('#row-gap').hidden=isExcerpt;
          q('#row-width').hidden=isExcerpt;
          q('#reset-free').hidden=isExcerpt||state.layout!=='free';
          renderPostList();
          const sel=candidates.find(c=>c.uid===state.selectedUid)||candidates[0];
          if(sel){
            q('#parts-title').textContent=`${t('shotParts')} · @${sel.info.author||'post'}`;
            for(const b of partsChips.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!!sel.parts[b.dataset.part]));
          }
          for(const b of edgeChips.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!!state[b.dataset.edge]));
        }

        let finished=false;
        const finish=choice=>{
          if(finished)return;
          finished=true;
          if(activeStudioFinish===finish)activeStudioFinish=null;
          clearTimeout(previewTimer);
          previewGen++;
          if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
          document.removeEventListener('keydown',onKey,true);
          hostEl.remove();
          activeStudioShadow=null;
          magneticCursor?.update?.();
          resolve(choice);
          if(!choice)anchor?.focus?.();
        };
        activeStudioFinish=finish;
        const onKey=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();finish(null);}};
        document.addEventListener('keydown',onKey,true);
        q('#backdrop').addEventListener('click',ev=>{if(ev.target===q('#backdrop'))finish(null);});
        q('#close-x').addEventListener('click',()=>finish(null));
        q('#act-cancel').addEventListener('click',()=>finish(null));
        q('#refresh-preview').addEventListener('click',()=>renderPreviewNow());
        q('#act-copy').addEventListener('click',()=>finish({action:'copy',options:buildOptions()}));
        q('#act-download').addEventListener('click',()=>finish({action:'download',options:buildOptions()}));
        q('#act-both').addEventListener('click',()=>finish({action:'both',options:buildOptions()}));

        document.body.append(hostEl);
        magneticCursor?.update?.();
        syncStudioUI();
        renderPreviewNow();
      });
    }

    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_CAMERA);button.dataset.xmScreenshot=post.id;
      const output=button.querySelector('.xm-media-result');
      let timer=0,held=null;reset(button);
      button.addEventListener('pointerdown',()=>{held=postSelection(article);},true);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        const selection=held||postSelection(article);held=null;
        if(button.disabled||!getEnabled())return;
        const current=postIdentity(article);if(!current)return;
        let action=event.shiftKey?'download':settings.screenshotAction;
        let options={excerpt:settings.screenshotExcerpt?selection:null,thread:settings.screenshotThread,fullText:settings.screenshotFullText,footer:settings.screenshotFooter};
        if(event.altKey){
          const picked=await openStudio(button,article,options,selection);
          if(!picked)return;
          ({action,options}=picked);
        }
        clearTimeout(timer);button.removeAttribute('data-xm-download-error');
        button.disabled=true;button.setAttribute('aria-busy','true');output.textContent='…';button.title='…';
        const blob=capturePost(article,options);
        let message;
        try{
          let copied=false;
          if(action!=='download')copied=await copyImage(blob).then(()=>true,error=>{if(error?.message!=='unsupported')console.warn('[X Minimal] Copy screenshot failed',error);return false;});
          const saved=action!=='copy'||!copied;
          const targetIdentity=postIdentity(primaryArticleForOptions(article,options))||current;
          if(saved)saveScreenshot(await blob,screenshotFilename(targetIdentity));
          else await blob;
          message=copied&&saved?t('shotBoth'):copied?t('shotCopy'):t('shotDownload');
          setIcon(button,ICON_DONE);output.textContent='';
        }catch(error){
          console.warn('[X Minimal] Screenshot failed',error);
          message=`${error?.message||'Error'}`;
          button.setAttribute('data-xm-download-error','');setIcon(button,ICON_ERROR);output.textContent='!';
        }finally{button.disabled=false;button.removeAttribute('aria-busy');}
        button.title=message;button.setAttribute('aria-label',message);button.setAttribute('data-xm-shot-result','');
        timer=setTimeout(()=>reset(button),2500);
      });
      return button;
    }

    function relocalize(){
      for(const button of document.querySelectorAll(ACTION))reset(button);
    }

    function update(scope=document){
      if(!getEnabled()){for(const button of scope.querySelectorAll(ACTION))button.remove();return;}
      for(const article of scope.querySelectorAll('article')){
        const post=postIdentity(article);
        const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
        const button=buttons.find(button=>post&&button.dataset.xmScreenshot===post.id);
        for(const previous of buttons)if(previous!==button)previous.remove();
        if(!post)continue;
        const slot=postActionSlot(article);
        if(!slot.actions)continue;
        if(button){
          if(button.parentElement!==slot.actions)placePostAction(article,button,slot);
          if(!button.disabled&&!button.hasAttribute('data-xm-shot-result'))reset(button);
          tintPostAction(button,slot.native);
          continue;
        }
        placePostAction(article,makeButton(article,post,slot.native),slot);
      }
    }
    return {update,relocalize,studioRoot:()=>activeStudioShadow};
  }
  const TCO=/\/\/t\.co\//i;
  const HTTP_URL=/^https?:\/\/\S+$/i;
  let timeWatch=null,timeTick=0,timeWriting=false,hasFormattedTimes=false,hasMediaGrids=false;
  let postTimeFormatThisYear=null,postTimeFormatOtherYear=null;
  const postTimeCache=new WeakMap(),mediaGridCache=new WeakMap();

  function formatPostTimeValue(iso){
    const date=new Date(iso);
    if(Number.isNaN(date.getTime()))return null;
    const sameYear=date.getFullYear()===new Date().getFullYear();
    if(sameYear){
      if(!postTimeFormatThisYear)postTimeFormatThisYear=new Intl.DateTimeFormat(undefined,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
      return postTimeFormatThisYear.format(date);
    }
    if(!postTimeFormatOtherYear)postTimeFormatOtherYear=new Intl.DateTimeFormat(undefined,{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
    return postTimeFormatOtherYear.format(date);
  }
  function postTimeModeActive(){
    return settings.enabled&&settings.postTimeMode!=='relative';
  }
  function shouldFormatPostTime(iso){
    if(settings.postTimeMode==='absolute')return true;
    if(settings.postTimeMode!=='mixed')return false;
    const age=Date.now()-new Date(iso).getTime();
    return Number.isFinite(age)&&age>=24*60*60*1000;
  }
  function writePostTime(time,text){
    timeWriting=true;
  try{if(time.firstChild?.nodeType===3){if(time.firstChild.data!==text)time.firstChild.data=text;}
    else if(time.textContent!==text)time.textContent=text;}finally{timeWriting=false;}
  }
  function restorePostTime(time){
    const stored=time.getAttribute('data-xm-time-native');
    if(stored===null)return;
    writePostTime(time,stored);
    time.removeAttribute('data-xm-time-native');
    unmark(time,'time-formatted');
    postTimeCache.delete(time);
  }
  function applyPostTime(time){
    if(!time?.matches('time[datetime]'))return;
    const iso=time.getAttribute('datetime');
    if(!iso)return;
    const mode=settings.postTimeMode;
    const cached=postTimeCache.get(time);
    const now=Date.now();
    if(cached&&cached.iso===iso&&cached.mode===mode){
      if(cached.skipUntil){
        if(now<cached.skipUntil){if(time.hasAttribute('data-xm-time-native'))restorePostTime(time);return;}
      }else if(time.hasAttribute('data-xm-time-formatted')&&(time.firstChild?.nodeType===3?time.firstChild.data===cached.text:time.textContent===cached.text)){
        return;
      }
    }
    if(!postTimeModeActive()){restorePostTime(time);return;}
    if(mode==='mixed'){
      const ts=new Date(iso).getTime();
      if(!Number.isFinite(ts)||now-ts<24*60*60*1000){
        if(time.hasAttribute('data-xm-time-native'))restorePostTime(time);
        if(Number.isFinite(ts))postTimeCache.set(time,{iso,mode,skipUntil:ts+24*60*60*1000});
        return;
      }
    }
    const next=formatPostTimeValue(iso);
    if(!next)return;
    if(!time.hasAttribute('data-xm-time-native'))time.setAttribute('data-xm-time-native',time.textContent);
    mark(time,'time-formatted');
    hasFormattedTimes=true;
    writePostTime(time,next);
    postTimeCache.set(time,{iso,mode,text:next,skipUntil:0});
  }
  function scanPostTimes(scope){
    if(!postTimeModeActive()){
      if(!hasFormattedTimes)return;
      for(const time of scope.querySelectorAll('time[data-xm-time-formatted]'))restorePostTime(time);
      if(scope===document)hasFormattedTimes=false;
      return;
    }
    for(const time of scope.querySelectorAll('time[datetime]'))applyPostTime(time);
  }
  function ensurePostTimeWatch(){
    if(timeWatch)return;
    timeWatch=new MutationObserver(records=>guard('observer:postTime',()=>{
      if(timeWriting||!postTimeModeActive())return;
      for(const record of records){
        if(record.type!=='characterData')continue;
        const time=(record.target.nodeType===3?record.target.parentElement:record.target)?.closest?.('time[datetime]');
        if(!time)continue;
        if(shouldFormatPostTime(time.getAttribute('datetime')))applyPostTime(time);
        else restorePostTime(time);
      }
    }));
    timeWatch.observe(document.body,{characterData:true,subtree:true});
  }
  function ensurePostTimeTick(){
    clearInterval(timeTick);
    timeTick=0;
    if(!postTimeModeActive())return;
    ensurePostTimeWatch();
    if(settings.postTimeMode!=='mixed')return;
    timeTick=setInterval(()=>guard('timer:postTime',()=>{
      if(document.hidden)return;
      const primary=document.querySelector('[data-xm-primary]');
      if(primary)scanPostTimes(primary);
    }),60000);
  }

  function mediaPhotosInArticle(article){
    const photos=[];
    for(const img of article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')){
      if(!ownsPostContent(article,img))continue;
      if(img.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"],video'))continue;
      photos.push(img);
    }
    return photos;
  }
  // X shows several photos as a swipe carousel: a ScrollSnap list in the older layout, a slider in some builds.
  const MEDIA_TRACK='[data-testid="ScrollSnap-List"],[role="slider"]';
  function mediaGridRoot(article,photos){
    if(photos.length<2)return null;
    const tracks=[...article.querySelectorAll(MEDIA_TRACK)].filter(track=>ownsPostContent(article,track)&&photos.filter(img=>track.contains(img)).length>1);
    if(tracks.length){
      tracks.sort((a,b)=>b.querySelectorAll('img').length-a.querySelectorAll('img').length);
      // The carousel sits in a box that keeps its height with an inline padding-bottom; the grid replaces that box.
      let box=tracks[0].parentElement;
      for(let node=box;node&&node!==article;node=node.parentElement)if(node.style.paddingBottom){box=node;break;}
      return box;
    }
    return null;
  }
  function scanMediaGrid(scope){
    const active=settings.enabled&&settings.imageGrid;
    if(!active){
      if(!hasMediaGrids)return;
      for(const previous of scope.querySelectorAll('[data-xm-media-grid]'))unmark(previous,'media-grid');
      for(const badge of scope.querySelectorAll('[data-xm-grid-more]'))badge.remove();
      if(scope===document)hasMediaGrids=false;
      return;
    }
    for(const article of scope.querySelectorAll('article')){
      const photos=mediaPhotosInArticle(article);
      let key='';
      for(const img of photos)key+=img.getAttribute('src')+'|';
      const cached=mediaGridCache.get(article);
      if(cached&&cached.key===key&&(!cached.root||cached.root.isConnected&&cached.root.getAttribute('data-xm-media-grid')===cached.shown))continue;
      const gridRoot=mediaGridRoot(article,photos);
      if(cached?.root&&cached.root!==gridRoot)unmark(cached.root,'media-grid');
      if(hasMediaGrids)for(const old of article.querySelectorAll('[data-xm-media-grid]'))if(old!==gridRoot)unmark(old,'media-grid');
      if(!gridRoot){mediaGridCache.set(article,{key,root:null,shown:''});continue;}
      const count=Math.min(photos.length,4);
      const shown=String(count);
      mark(gridRoot,'media-grid',shown);
      hasMediaGrids=true;
      let badge=gridRoot.querySelector('[data-xm-grid-more]');
      if(photos.length>4){
        if(!badge){badge=document.createElement('span');badge.setAttribute('data-xm-grid-more','');badge.setAttribute('aria-hidden','true');gridRoot.append(badge);}
        const text=`+${photos.length-4}`;
        if(badge.textContent!==text)badge.textContent=text;
      }else badge?.remove();
      mediaGridCache.set(article,{key,root:gridRoot,shown});
    }
  }

  function expandedTcoUrl(anchor){
    for(const raw of [anchor.textContent,anchor.getAttribute('title'),anchor.getAttribute('aria-label')]){
      const text=(raw||'').trim();
      if(!HTTP_URL.test(text)||TCO.test(text))continue;
      try{const url=new URL(text);if(url.protocol==='https:'||url.protocol==='http:')return url.href;}catch{}
    }
    const card=anchor.closest('[data-testid="card.wrapper"],[data-testid="card.layoutSmall"],[data-testid="card.layoutLarge"]');
    if(card){
      for(const link of card.querySelectorAll('a[href^="http"]')){
        if(TCO.test(link.href))continue;
        try{const url=new URL(link.href);if(url.protocol==='https:'||url.protocol==='http:')return url.href;}catch{}
      }
    }
    return null;
  }
  function openTcoTarget(url,event){
    const blank=event.button===1||event.ctrlKey||event.metaKey;
    if(blank){
      const tab=window.open(url,'_blank','noopener,noreferrer');
      if(tab)tab.opener=null;
    }else location.assign(url);
  }
  function onTcoClick(event){
    if(!settings.enabled||!settings.skipTco||!event.isTrusted)return;
    const anchor=event.target.closest?.('a[href]');
    if(!anchor||!TCO.test(anchor.href))return;
    const real=expandedTcoUrl(anchor);
    if(!real)return;
    event.preventDefault();event.stopPropagation();
    if(event.type==='click'&&event.button!==0)return;
    if(event.type==='auxclick'&&event.button!==1)return;
    openTcoTarget(real,event);
  }

  function origPhotoUrl(src){
    try{
      const url=new URL(src,location.href);
      if(url.protocol!=='https:'||url.hostname!=='pbs.twimg.com'||!url.pathname.startsWith('/media/'))return '';
      url.pathname=url.pathname.replace(/:(?:thumb|small|medium|large)$/,'').replace(/\.(jpg|jpeg|png|webp|gif|avif)$/i,'');
      const format=(url.searchParams.get('format')||url.pathname.match(/\.([a-z]+)$/i)?.[1]||'jpg').toLowerCase();
      url.search=new URLSearchParams({format,name:'orig'}).toString();
      url.hash='';return url.href;
    }catch{return '';}
  }
  function postIdentity(article){
    const links=[...article.querySelectorAll('a[href*="/status/"]')].filter(link=>ownsPostContent(article,link));
    for(const link of links){
      try{
        const url=new URL(link.href,location.href);
        const match=url.pathname.match(/^\/([a-z0-9_]+)\/status\/(\d+)(?:\/|$)/i);
        if(match)return{author:match[1],id:match[2]};
      }catch{}
    }
    return null;
  }
  function onOrigImageMenu(event){
    if(!settings.enabled||!settings.rightClickSaveOrig||!event.isTrusted||!event.altKey)return;
    const img=event.target.closest?.('img[src*="pbs.twimg.com/media/"]');
    if(!img||img.closest('[data-xm-download],[data-xm-screenshot]'))return;
    const url=origPhotoUrl(img.currentSrc||img.src);
    if(!url||typeof GM_download!=='function')return;
    event.preventDefault();event.stopPropagation();
    const article=img.closest('article');
    const post=article?postIdentity(article):null;
    const ext=(()=>{try{return new URL(url).searchParams.get('format')||'jpg';}catch{return 'jpg';}})();
    const index=article?Math.max(1,[...article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')].indexOf(img)+1):1;
    const name=formatDownloadFilename(settings.downloadFilenameTemplate,{handle:post?.author||'image',name:'',id:post?.id||'0',date:new Date(),time:new Date(),index,ext});
    try{GM_download({url,name,saveAs:false,conflictAction:'uniquify'});}catch{}
  }

  function installReadingFeatures(){
    if(installReadingFeatures.ready)return;
    installReadingFeatures.ready=true;
    document.addEventListener('click',event=>guard('event:tcoClick',()=>onTcoClick(event)),true);
    document.addEventListener('auxclick',event=>guard('event:tcoClick',()=>onTcoClick(event)),true);
    document.addEventListener('contextmenu',event=>guard('event:origImageMenu',()=>onOrigImageMenu(event)),true);
    ensurePostTimeTick();
  }
  installReadingFeatures.ready=false;
  // Experimental x.com page optimizations: off by default, isolated via guard(), reversible without reload.
  const deferredMediaSaved = new WeakMap();
  const deferredMediaNodes = new Set();
  const failedExperimental = new Set();

  function runExperimental(key, fn, undo) {
    if (failedExperimental.has(key)) return undefined;
    return guard(`exp:${key}`, () => {
      try { return fn(); }
      catch (error) {
        failedExperimental.add(key);
        if (undo) { try { undo(); } catch {} }
        throw error;
      }
    });
  }

  function resetExperimentalFailures() {
    failedExperimental.clear();
  }

  function isOffscreenRect(rect, viewportHeight, margin = 200) {
    if (!rect) return false;
    if (rect.top > viewportHeight + margin) return true;
    return rect.height > 0 && rect.bottom < -margin;
  }

  function shouldDeferImage(img, rect, viewportHeight) {
    if (!img || img.closest?.('[role="dialog"], #layers')) return null;
    const offscreen = !img.complete && isOffscreenRect(rect, viewportHeight);
    return { asyncDecode: true, lazy: offscreen };
  }

  function shouldDeferVideo(video, rect, viewportHeight) {
    if (!video || video.closest?.('[role="dialog"], #layers')) return false;
    return Boolean(video.paused && video.readyState === 0 && isOffscreenRect(rect, viewportHeight));
  }

  function deferImageElement(img, plan) {
    if (!plan) return false;
    let saved = deferredMediaSaved.get(img);
    if (!saved) {
      saved = {
        tag: 'IMG',
        hadDecoding: img.hasAttribute('decoding'),
        decoding: img.getAttribute('decoding'),
        hadLoading: img.hasAttribute('loading'),
        loading: img.getAttribute('loading'),
        hadPriority: img.hasAttribute('fetchpriority'),
        priority: img.getAttribute('fetchpriority'),
      };
      deferredMediaSaved.set(img, saved);
    }
    if (plan.asyncDecode && img.getAttribute('decoding') !== 'async') img.setAttribute('decoding', 'async');
    if (plan.lazy) {
      if (img.getAttribute('loading') !== 'lazy') img.setAttribute('loading', 'lazy');
      if (img.getAttribute('fetchpriority') !== 'low') img.setAttribute('fetchpriority', 'low');
    }
    deferredMediaNodes.add(img);
    return true;
  }

  function deferVideoElement(video) {
    let saved = deferredMediaSaved.get(video);
    if (!saved) {
      saved = {
        tag: 'VIDEO',
        hadPreload: video.hasAttribute('preload'),
        preload: video.getAttribute('preload'),
      };
      deferredMediaSaved.set(video, saved);
    }
    if (video.getAttribute('preload') !== 'none') video.setAttribute('preload', 'none');
    deferredMediaNodes.add(video);
    return true;
  }

  function restoreMediaElement(node) {
    const saved = deferredMediaSaved.get(node);
    if (!saved) return false;
    if (saved.tag === 'IMG') {
      if (saved.hadDecoding) node.setAttribute('decoding', saved.decoding);
      else node.removeAttribute('decoding');
      if (saved.hadLoading) node.setAttribute('loading', saved.loading);
      else node.removeAttribute('loading');
      if (saved.hadPriority) node.setAttribute('fetchpriority', saved.priority);
      else node.removeAttribute('fetchpriority');
    } else if (saved.tag === 'VIDEO') {
      if (saved.hadPreload) node.setAttribute('preload', saved.preload);
      else node.removeAttribute('preload');
    }
    deferredMediaSaved.delete(node);
    deferredMediaNodes.delete(node);
    return true;
  }

  function restoreAllDeferredMedia() {
    if (!deferredMediaNodes.size) return;
    for (const node of [...deferredMediaNodes]) restoreMediaElement(node);
  }

  function updateExperimentalMedia(scope = document) {
    if (!settings.enabled || !settings.expDeferMedia) {
      guard('exp:expDeferMedia:restore', () => restoreAllDeferredMedia());
      return;
    }
    runExperimental('expDeferMedia', () => {
      const roots = scope === document
        ? [markedPrimary, markedSidebar].filter(el => el?.isConnected)
        : [scope];
      if (!roots.length) return;
      const vh = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 900;
      const imgPlans = [];
      const videosToDefer = [];
      // Batch all geometry reads before mutating attributes.
      for (const rootEl of roots) {
        for (const img of rootEl.querySelectorAll('img')) {
          if (deferredMediaNodes.has(img)) continue;
          const rect = !img.complete ? img.getBoundingClientRect() : null;
          const plan = shouldDeferImage(img, rect, vh);
          if (plan) imgPlans.push([img, plan]);
        }
        for (const video of rootEl.querySelectorAll('video')) {
          if (deferredMediaNodes.has(video) || !video.paused || video.readyState > 0) continue;
          if (shouldDeferVideo(video, video.getBoundingClientRect(), vh)) videosToDefer.push(video);
        }
      }
      for (const [img, plan] of imgPlans) deferImageElement(img, plan);
      for (const video of videosToDefer) deferVideoElement(video);
    }, restoreAllDeferredMedia);
  }
  // A one-time reminder for new installs to star the project on GitHub. It is only a link: the
  // script never reads from or sends anything to GitHub. Closing it, or following it, hides it until the settings switch turns it back on.
  const STAR_URL='https://github.com/TW527E/X-Minimal';
  const X_FLOATING='[data-testid="chat-drawer-main"],[data-testid="GrokDrawerHeader"]';
  function createStarPrompt(getEnabled){
    let state='done',host=null,view=null,placed='',ready=false;
    try{state=GM_getValue(STAR_KEY,'done');}catch{}
    function remove(){host?.remove();host=null;view=null;placed='';magneticCursor?.update();}
    function dismiss(){
      state='done';remove();
      try{GM_setValue(STAR_KEY,'done');}catch{}
    }
    function build(){
      host=document.createElement('div');host.id='xm-star';
      view=host.attachShadow({mode:'closed'});
      view.innerHTML=`<style>
        :host{all:initial;position:fixed;z-index:2147483000;right:35px;bottom:12px;font:14px/1.4 TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;color:var(--xm-text,#0f1419)}
        @media (max-width:500px){:host{display:none}}
        .dot{position:relative;display:grid;place-items:center;width:55px;height:55px;padding:0;border:1px solid var(--xm-line,#cfd9de);border-radius:16px;background:rgb(var(--xm-rgb,255 255 255) / .85);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:rgb(101 119 134 / .2) 0 0 15px,rgb(101 119 134 / .15) 0 0 3px 1px;color:inherit;cursor:pointer;animation:xm-star-in .4s ease-out}
        .dot:hover{background:var(--xm-hover,#f1f3f4)}.dot:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid #1d9bf0;outline-offset:2px}
        .dot svg{width:26px;height:26px}
        .close{position:absolute;top:-7px;right:-7px;display:grid;place-items:center;width:20px;height:20px;padding:0;border:1px solid var(--xm-line,#cfd9de);border-radius:50%;background:rgb(var(--xm-rgb,255 255 255));color:var(--xm-muted,#536471);font:600 13px/1 system-ui,sans-serif;cursor:pointer;opacity:0;transition:opacity .15s}
        :host(:hover) .close,.close:focus-visible,:host([data-open]) .close{opacity:1}
        @media (hover:none){.close{opacity:1}}
        .card{position:absolute;right:0;bottom:67px;width:280px;box-sizing:border-box;padding:16px;border:1px solid var(--xm-line,#cfd9de);border-radius:16px;background:rgb(var(--xm-rgb,255 255 255));box-shadow:rgb(101 119 134 / .2) 0 0 15px,rgb(101 119 134 / .15) 0 0 3px 1px}
        .card[hidden]{display:none}
        h2{margin:0 0 6px;font-size:17px;line-height:22px;font-weight:800}
        p{margin:0 0 14px;color:var(--xm-text,#0f1419)}
        small{display:block;margin-top:12px;color:var(--xm-muted,#536471);font-size:12px;line-height:16px}
        .row{display:flex;gap:8px}
        .row a,.row button{flex:1;display:grid;place-items:center;min-height:36px;padding:0 12px;border-radius:999px;font-family:inherit;font-size:14px;font-weight:700;line-height:1;text-decoration:none;cursor:pointer}
        .row a{background:var(--xm-text,#0f1419);color:rgb(var(--xm-rgb,255 255 255));border:0}
        .row button{background:transparent;color:inherit;border:1px solid var(--xm-line,#cfd9de)}
        .row button:hover{background:var(--xm-hover,#f1f3f4)}
        @keyframes xm-star-in{from{opacity:0;transform:translateY(8px) scale(.9)}}
        @media (prefers-reduced-motion:reduce){.dot{animation:none}.close{transition:none}}
      </style>
      <div class="card" id="card" role="dialog" aria-labelledby="title" hidden>
        <h2 id="title">${t('starTitle')}</h2>
        <p>${t('starBody')}</p>
        <div class="row"><a href="${STAR_URL}" target="_blank" rel="noopener noreferrer" data-lg-cursor="highlight" data-lg-cursor-radius="999">${t('starGo')}</a><button type="button" data-dismiss data-lg-cursor="highlight" data-lg-cursor-radius="999">${t('starDismiss')}</button></div>
        <small>${t('starNote')}</small>
      </div>
      <button type="button" class="dot" data-lg-cursor="lift" data-lg-cursor-radius="16" aria-label="${t('starTitle')}" aria-expanded="false" aria-controls="card" title="${t('starTitle')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffc107" stroke="#e0a800" stroke-width="1" stroke-linejoin="round" d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/></svg></button>
      <button type="button" class="close" data-dismiss data-lg-cursor="highlight" data-lg-cursor-radius="999" aria-label="${t('starDismiss')}" title="${t('starDismiss')}">×</button>`;
      const dot=view.querySelector('.dot'),card=view.querySelector('.card');
      const toggle=open=>{card.hidden=!open;dot.setAttribute('aria-expanded',String(open));host.toggleAttribute('data-open',open);};
      dot.addEventListener('click',()=>toggle(card.hidden));
      for(const button of view.querySelectorAll('[data-dismiss]'))button.addEventListener('click',dismiss);
      // Let the link open its tab before the prompt goes away.
      view.querySelector('a').addEventListener('click',()=>setTimeout(dismiss,0));
      view.addEventListener('keydown',event=>{if(event.key==='Escape'&&!card.hidden){toggle(false);dot.focus();}});
      document.body.append(host);
      magneticCursor?.update();
    }
    // Sit beside X's own floating Grok and chat buttons, in the same row.
    function place(){
      const info=editorInsets();
      const rightOffset=info.rightInset||(info.open&&!info.collapsed&&!info.push&&info.side==='right'?Math.min(ui.width,innerWidth):0);
      let right=35+rightOffset,bottom=12;
      const native=[...document.querySelectorAll(X_FLOATING)].map(element=>element.getBoundingClientRect()).filter(rect=>rect.width&&rect.height);
      if(native.length){
        const left=Math.min(...native.map(rect=>rect.left));
        right=Math.max(rightOffset+16,Math.round(document.documentElement.clientWidth-left+12));bottom=Math.max(0,Math.round(document.documentElement.clientHeight-Math.max(...native.map(rect=>rect.bottom))));
      }
      const next=`${right} ${bottom}`;
      if(next===placed)return;
      placed=next;host.style.right=`${right}px`;host.style.bottom=`${bottom}px`;
    }
    function update(){
      if(!ready||state!=='pending'||!getEnabled()||!document.body){if(host)remove();return;}
      if(!host)build();
      place();
    }
    try{GM_addValueChangeListener(STAR_KEY,(_key,_old,value)=>{state=value;update();});}catch{}
    addEventListener('resize',()=>{if(host)place();});
    // Let X draw its first screen before the prompt appears.
    function start(){setTimeout(()=>{ready=true;update();},1500);}
    // The settings switch turns it back on after it was dismissed, or off again.
    function setVisible(on){
      state=on?'pending':'done';
      try{GM_setValue(STAR_KEY,state);}catch{}
      update();
    }
    function relocalize(){
      if(!view)return;
      const h=view.querySelector('#title'),p=view.querySelector('.card p'),a=view.querySelector('.card a'),b=view.querySelector('.card button'),sm=view.querySelector('.card small'),dot=view.querySelector('.dot'),cls=view.querySelector('.close');
      if(h)h.textContent=t('starTitle');if(p)p.textContent=t('starBody');if(a)a.textContent=t('starGo');if(b)b.textContent=t('starDismiss');if(sm)sm.textContent=t('starNote');
      if(dot){dot.setAttribute('aria-label',t('starTitle'));dot.title=t('starTitle');}
      if(cls){cls.setAttribute('aria-label',t('starDismiss'));cls.title=t('starDismiss');}
    }
    return {start,update,setVisible,relocalize,visible:()=>state==='pending',root:()=>view};
  }
  let liquid=null,magneticCursor=null;
  const sidebarStates=new Map(),sidebarLiquids=[],interfaceGlass=new Map();
  let interfacePaints=new Set();
  const uiClearCache=new WeakMap();
  let glassObserved=new Set();
  const glassVisibilityObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting||interfaceGlass.has(e.target)))queueMicrotask(()=>guard('observer:glassVis',()=>updateInterfaceGlass()));
  },{rootMargin:'0px',threshold:[0,0.01]}):null;
  function glassEngineName(state){return state.engine==='composite'?t('glassComposite'):t('glassWebgl');}
  function syncSidebarLiquidUI(){
    if(!isSettingsOpen())return;
    const names={blur:t('glassBlur'),solid:t('glassSolid'),off:t('glassOff')};
    const sideLabel=kind=>kind==='nav'?t('zoneNav'):t('zoneSidebar');
    const text=(!shownBackground()?t('glassSidesNoBg'):sidebarLiquids.map(effect=>{
      const state=sidebarStates.get(effect.kind);
      return `${sideLabel(effect.kind)}: ${state?.renderer==='webgl'?glassEngineName(state):names[state?.renderer||'off']}${state?.reason?' · '+state.reason:''}`;
    }).join(' · '))+([...interfaceGlass.values()].some(record=>['blur','solid'].includes(record.state?.renderer))?` · ${t('glassFloatingLite')}`:'');
    const el=$('#sidebar-liquid-state');
    if(el.textContent!==text)el.textContent=text;
  }
  let lastLiquidState=null;
  function syncTimelineLiquidUI(){
    if(!lastLiquidState)return;
    const state=lastLiquidState,reason=state.reason;
    const name=state.renderer==='webgl'?glassEngineName(state):{blur:t('glassBlur'),solid:t('glassSolid'),off:shownBackground()?t('glassNotPage'):settings.background?t('glassBgOff'):t('glassNoBg')}[state.renderer];
    $('#liquid-state').textContent=t('glassCurrent',{state:`${name}${reason?' · '+reason:''}`});
  }
  liquid=createLiquidGlass(()=>settings,()=>navImage,()=>themeRGB,state=>{
    lastLiquidState=state;
    if((root.dataset.xmLiquid==='solid')!==(state.renderer==='solid'))queueMicrotask(schedule);
    root.dataset.xmLiquid=state.renderer;
    root.dataset.xmLiquidFade=String(state.fade);
    syncTimelineLiquidUI();
  },{radius:()=>settings.floatingTimeline?settings.timelineRadius:0});
  function updateUtilityGlass(utility){
    const nextPageGlasses=new Set(),nextUtilityPaths=new Set();
    const main=utility?document.querySelector('main'):null;
    const next=main?.querySelector('[data-testid="xchatEmbedRoute"]')?.shadowRoot||[...main?.querySelectorAll('div')||[]].find(e=>e.shadowRoot&&(e.className.includes('--dm-bottom-inset')||e.shadowRoot.querySelector('[data-testid="dm-container"]')))?.shadowRoot||null;
    if(!next&&main&&/^\/i\/chat(\/|$)/.test(location.pathname)&&!chatProbe){
      const deadline=performance.now()+15000;
      const probe=()=>{
        chatProbe=0;
        if(!main.isConnected||!/^\/i\/chat(\/|$)/.test(location.pathname))return;
        if([...main.querySelectorAll('div')].some(e=>e.shadowRoot)){updateUtilityGlass(true);updateInterfaceGlass();}
        else if(performance.now()<deadline)chatProbe=requestAnimationFrame(probe);
      };
      chatProbe=requestAnimationFrame(probe);
    }
    if(next!==chatRoot){
      chatObserver?.disconnect();chatStyle?.remove();chatRoot=next;chatObserver=chatStyle=null;
      if(chatRoot){
        chatStyle=document.createElement('style');
        chatStyle.textContent='[data-xm-ui-floating]{border-color:transparent!important;border-radius:var(--xm-floating-radius,16px)!important}:host([data-xm-chat-active]) [data-xm-chat-fade]{background-image:none!important}[data-xm-ui-glass]{position:relative;isolation:isolate;background:rgb(var(--xm-rgb) / var(--xm-sidebar-opacity))!important;backdrop-filter:blur(var(--xm-sidebar-blur))}[data-xm-ui-glass]:is([data-xm-glass-renderer=webgl],[data-xm-glass-renderer=blur],[data-xm-glass-renderer=solid]){background:transparent!important;backdrop-filter:none!important}[data-xm-ui-clear]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
        chatRoot.append(chatStyle);
        chatObserver=new MutationObserver(()=>guard('observer:chat',()=>{updateUtilityGlass(true);updateInterfaceGlass();schedule();}));
        chatObserver.observe(chatRoot,{childList:true,subtree:true,attributes:true,attributeFilter:['data-open','hidden','aria-hidden']});
      }
    }
    if(chatRoot){
      chatRoot.host.toggleAttribute('data-xm-chat-active',settings.enabled);
      for(const fade of chatRoot.querySelectorAll('.pointer-events-none')){
        if(fade.closest('[data-testid="dm-conversation-header"],[data-testid="dm-conversation-content"]')&&getComputedStyle(fade).backgroundImage.includes('gradient'))mark(fade,'chat-fade');
      }
    }
    if(main){
      const page=chatRoot&&[...chatRoot.children].find(e=>e.tagName==='DIV')||main;
      nextPageGlasses.add(page);
      if(settings.enabled&&shownBackground()&&settings.sidebarMode!=='solid'){
        for(let e=page===main?main:chatRoot.host;e&&e!==document.body;e=e.parentElement)nextUtilityPaths.add(e);
      }
    }
    pageGlasses=syncMarks(pageGlasses,nextPageGlasses,'page-glass');
    utilityPaths=syncMarks(utilityPaths,nextUtilityPaths,'utility-path');
  }
  function updateInterfaceGlass(){
    const active=settings.enabled&&settings.sidebarMode!=='solid';
    if(!active&&!interfaceGlass.size&&!interfacePaints.size){syncSidebarLiquidUI();return;}
    // The search box left behind by a hidden sidebar floats on the page; with 透明搜尋列 it carries its own pane.
    const floatingSearch=active&&settings.transparentSearch&&root.getAttribute('data-xm-floating-search')==='true'?[...document.querySelectorAll('[data-xm-sidebar] [data-xm-search]')].map(search=>parseFloat(getComputedStyle(search).borderRadius)>=8?search:search.querySelector('[data-xm-search-fill]')||search):[];
    const candidates=active?[...[...document.querySelectorAll(INTERFACE_GLASS),...chatRoot?.querySelectorAll(INTERFACE_GLASS)||[]].filter(isGlassCandidate),...floatingSearch].map(element=>{
      if(!element.matches('[data-testid="HoverCard"],[data-slot],[data-rootownerid],[role="dialog"],[role="menu"],[role="tooltip"]'))return element;
      return [element,...element.querySelectorAll('div')].find(e=>{const r=e.getBoundingClientRect();if(r.width<160||r.height<32)return false;if(e.hasAttribute('data-xm-ui-glass'))return true;const c=getComputedStyle(e);return parseFloat(c.borderRadius)>=8&&c.backgroundColor!=='rgba(0, 0, 0, 0)';})||element;
    }):[];
    const boxes=new Map();
    const timelineHasGlass=active&&!!shownBackground()&&settings.timelineMode!=='solid';
    const clearOnly=new Set();
    const nextObserved=new Set();
    const visible=active?candidates.filter(e=>{
      if(!e.isConnected||!floatingSearch.includes(e)&&e.closest('[data-xm-nav-panel],[data-xm-sidebar-surface],article')||e.closest('[data-xm-composer]')&&!e.hasAttribute('data-xm-composer'))return false;
      if(root.dataset.xmAutoSort==='true'&&e.closest('[role="menu"],[data-slot="xds-menu-content"],[data-testid="Dropdown"]'))return false;
      // Avoid stacking a second glass layer inside a timeline that already renders its own glass/liquid surface,
      // while still clearing X's opaque/translucent child fills inside them.
      if(timelineHasGlass&&e.closest('[data-xm-primary]')&&e.matches('[data-xm-composer],[data-xm-header],[data-xm-home-tabs],[role="tablist"]')){clearOnly.add(e);return false;}
      nextObserved.add(e);
      const b=e.getBoundingClientRect();
      if(!(b.width>0&&b.height>0&&b.right>0&&b.left<innerWidth&&b.bottom>0&&b.top<innerHeight))return false;
      boxes.set(e,b);return true;
    }):[];
    if(glassVisibilityObserver){
      for(const el of glassObserved)if(!nextObserved.has(el))glassVisibilityObserver.unobserve(el);
      for(const el of nextObserved)if(!glassObserved.has(el))glassVisibilityObserver.observe(el);
      glassObserved=nextObserved;
    }
    const targets=new Set(visible.filter((e,i)=>visible.indexOf(e)===i&&!visible.some(parent=>parent!==e&&!parent.hasAttribute('data-xm-page-glass')&&parent.contains(e))));
    // Stacked sticky headers (Explore's search row over its tabs) share one pane: the lower one's glass reaches up behind the upper one.
    const headers=[...targets].filter(e=>e.hasAttribute('data-xm-header')),zByHeader=new Map(),covers=new Map();
    if(headers.length>1)for(const h of headers)zByHeader.set(h,parseInt(getComputedStyle(h).zIndex)||0);
    for(const lower of headers)for(const upper of headers){
      const a=boxes.get(upper),b=boxes.get(lower);
      if(upper!==lower&&Math.abs(a.bottom-b.top)<=1.5&&Math.abs(a.left-b.left)<=1.5&&Math.abs(a.right-b.right)<=1.5&&zByHeader.get(upper)>zByHeader.get(lower))covers.set(lower,upper);
    }
    const merged=new Set(covers.values());
    for(const [element,record] of interfaceGlass)if(!targets.has(element)){
      record.controller.dispose();unmark(element,'ui-glass');unmark(element,'glass-renderer');unmark(element,'timeline-menu');unmark(element,'ui-floating');unmark(element,'glass-merged');interfaceGlass.delete(element);
    }
    // Read inner clear candidates and current border radii before writing markers (batched to avoid style thrashing).
    const themeKey=`${themeRGB.join(' ')}|${settings.timelineMode}|${shownBackground()?1:0}|${timelineHasGlass?1:0}`,nextPaints=new Set(),radii=new Map(),uncachedClear=[];
    for(const element of new Set([...targets,...clearOnly])){
      if(targets.has(element))radii.set(element,parseFloat(getComputedStyle(element).borderTopLeftRadius)||0);
      if(element.matches('[data-xm-composer],[data-xm-header],[data-xm-home-tabs],[data-xm-page-glass],[role="tablist"]')){
        for(const child of element.querySelectorAll('div,header')){
          if(child.classList.contains('lg-surface'))continue;
          const key=`${themeKey}|${targets.has(element)?1:0}|${child.getAttribute('class')||''}|${child.style.cssText}|${child.children.length}`;
          let cached=uiClearCache.get(child);
          if(cached&&cached.key===key&&cached.owner===element){
            if(cached.clear)nextPaints.add(child);
            continue;
          }
          if(!isReadingSurface(child)){uiClearCache.set(child,{key,owner:element,clear:false});continue;}
          const ownGlass=child.closest('[data-xm-ui-glass]');
          if(ownGlass&&ownGlass!==element){uiClearCache.set(child,{key,owner:element,clear:false});continue;}
          uncachedClear.push({child,element,key,hadClear:child.hasAttribute('data-xm-ui-clear'),clear:false});
        }
      }
    }
    if(uncachedClear.length){
      for(const item of uncachedClear)if(item.hadClear)unmark(item.child,'ui-clear');
      for(const item of uncachedClear){
        const css=getComputedStyle(item.child),rgb=colorRGB(css.backgroundColor);
        item.clear=css.backdropFilter!=='none'||!!rgb?.every((c,i)=>c===themeRGB[i]);
      }
      for(const item of uncachedClear){
        if(item.hadClear&&item.clear)mark(item.child,'ui-clear');
        uiClearCache.set(item.child,{key:item.key,owner:item.element,clear:item.clear});
        if(item.clear)nextPaints.add(item.child);
      }
    }
    for(const element of targets){
      mark(element,'ui-glass');
      if(merged.has(element))mark(element,'glass-merged');else unmark(element,'glass-merged');
      const floating=!!element.closest('[role="menu"],[role="dialog"],[role="tooltip"],[data-testid="HoverCard"],[data-slot$="-content"],[data-base-ui-focusable][data-open][data-side]');
      if(floating)mark(element,'ui-floating');else unmark(element,'ui-floating');
      const owner=document.getElementById(element.getAttribute('aria-labelledby'));
      if(owner?.matches('[data-pinned-timeline]'))mark(element,'timeline-menu');else unmark(element,'timeline-menu');
      const currentRadius=floating?settings.floatingRadius:(radii.get(element)||0);
      let record=interfaceGlass.get(element);
      if(!record){
        record={state:null,controller:null,above:null,radius:currentRadius};interfaceGlass.set(element,record);
        record.controller=createLiquidGlass(()=>({...settings,timelineMode:settings.sidebarMode,liquidLite:settings.sidebarLite,tier:settings.sidebarTier,opacity:floating?Math.max(80,settings.sidebarOpacity):settings.sidebarOpacity,blur:floating?Math.max(12,settings.sidebarBlur):settings.sidebarBlur}),()=>navImage,()=>themeRGB,state=>{
          record.state=state;mark(element,'glass-renderer',state.renderer);syncSidebarLiquidUI();
        },{group:'ui',inset:0,radius:()=>record.radius,local:true,zIndex:-1,compactEdges:true,highlight:!element.hasAttribute('data-xm-composer'),extendTop:()=>{
          const upper=record.above;if(!upper?.isConnected)return 0;
          const a=upper.getBoundingClientRect(),b=element.getBoundingClientRect();return Math.abs(a.bottom-b.top)<=1.5?b.top-a.top:0;
        }});
      }
      record.radius=currentRadius;
      record.above=covers.get(element)||null;
      record.controller.update(element);
    }
    interfacePaints=syncMarks(interfacePaints,nextPaints,'ui-clear');
    syncSidebarLiquidUI();
  }
  // Keep composite SVG feOffset dx aligned to pane CSS width on mount / viewport resize across single or dual-half nav glass panes.
  const navGlassPanes=new Set();
  function syncNavGlassOffset(box){
    if(!box?.isConnected){if(box&&navGlassPanes.has(box)){navGlassResize?.unobserve(box);navGlassPanes.delete(box);}return;}
    const width=parseFloat(box.style.width)||box.getBoundingClientRect().width;
    if(!(width>0))return;
    const dx=String(-width);
    for(const fe of box.querySelectorAll(':scope > svg.lg-defs feOffset[in="SourceGraphic"][result="map"]')){
      if(fe.getAttribute('dx')!==dx)fe.setAttribute('dx',dx);
    }
  }
  const navGlassResize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
    for(const entry of entries)syncNavGlassOffset(entry.target);
  }):null;
  function navPaneBox(hostEl){
    const surf=hostEl?.isConnected?hostEl.querySelector(':scope > .lg-surface'):null;
    return surf?[...surf.children].find(child=>child.tagName==='DIV'&&child.querySelector(':scope > svg.lg-defs'))||null:null;
  }
  let navDualReadyObserver=null;
  function syncNavDualReady(panel,active=true){
    if(!active||!panel?.isConnected||panel.getAttribute('data-xm-nav-dual')!=='true'){
      navDualReadyObserver?.disconnect();
      if(panel)unmark(panel,'nav-dual-ready');
      return;
    }
    const aBox=navPaneBox(panel.querySelector('.xm-nav-glass-anchor'));
    const eBox=navPaneBox(panel.querySelector('.xm-nav-glass-edge'));
    const ready=!!(aBox&&eBox&&aBox.style.visibility==='visible'&&eBox.style.visibility==='visible');
    if(ready){
      navDualReadyObserver?.disconnect();
      mark(panel,'nav-dual-ready','true');
    }else{
      unmark(panel,'nav-dual-ready');
      if((aBox||eBox)&&typeof MutationObserver==='function'){
        if(!navDualReadyObserver)navDualReadyObserver=new MutationObserver(()=>guard('navDualReady',()=>syncNavDualReady(document.querySelector('[data-xm-nav-panel]'))));
        navDualReadyObserver.disconnect();
        for(const b of [aBox,eBox])if(b)navDualReadyObserver.observe(b,{attributes:true,attributeFilter:['style']});
      }
    }
  }
  function watchNavGlassPane(panel,active){
    const next=new Set();
    if(active&&panel?.isConnected){
      const hosts=panel.getAttribute('data-xm-nav-dual')==='true'
        ?[panel.querySelector('.xm-nav-glass-anchor'),panel.querySelector('.xm-nav-glass-edge')].filter(Boolean)
        :[panel];
      for(const hostEl of hosts){const box=navPaneBox(hostEl);if(box)next.add(box);}
    }
    for(const old of [...navGlassPanes])if(!next.has(old)){navGlassResize?.unobserve(old);navGlassPanes.delete(old);}
    for(const box of next){
      if(!navGlassPanes.has(box)){navGlassPanes.add(box);navGlassResize?.observe(box);}
      syncNavGlassOffset(box);
    }
    syncNavDualReady(panel,active);
  }
  for(const [kind,label,selector] of [['nav','左側','[data-xm-nav-panel]'],['right','右側','[data-xm-sidebar-surface]']]){
    const getRailSettings=()=>({...settings,timelineMode:settings.floatingSidebars?settings.sidebarMode:'solid',liquidLite:settings.sidebarLite,tier:settings.sidebarTier,opacity:settings.sidebarOpacity,blur:settings.sidebarBlur});
    const getRailTint=()=>{
      const panel=document.querySelector(selector);
      return panel?(getComputedStyle(panel).getPropertyValue('--xm-rail-rgb').match(/[\d.]+/g)?.slice(0,3).map(Number)||themeRGB):themeRGB;
    };
    const railOpts={group:'ui',inset:kind==='right'?0:8,radius:()=>kind==='right'?settings.sidebarRadius:settings.navRadius,local:true,zIndex:kind==='right'?-2:0};
    let rawEdge=null,navController=null;
    const raw=createLiquidGlass(getRailSettings,()=>navImage,getRailTint,state=>{
      if((sidebarStates.get(kind)?.renderer==='solid')!==(state.renderer==='solid'))queueMicrotask(schedule);
      sidebarStates.set(kind,state);
      const panel=document.querySelector(selector);
      mark(panel,'rail-renderer',state.renderer);
      if(kind==='nav'){
        if(panel?.getAttribute('data-xm-nav-dual')==='true'&&state.renderer!=='off'&&(state.renderer!=='webgl'||state.engine!=='composite')){
          queueMicrotask(()=>guard('navDualFallback',()=>{navController?.update(document.querySelector(selector));}));
        }else{
          watchNavGlassPane(panel,state.renderer==='webgl');
          if(typeof syncNavEdgeRestTrack==='function')syncNavEdgeRestTrack(panel);
        }
      }
      syncSidebarLiquidUI();
    },kind==='right'?railOpts:{...railOpts,zIndex:-2});
    if(kind==='nav'){
      rawEdge=createLiquidGlass(getRailSettings,()=>navImage,getRailTint,state=>{
        const panel=document.querySelector(selector);
        watchNavGlassPane(panel,sidebarStates.get('nav')?.renderer==='webgl'||state.renderer==='webgl');
        if(typeof syncNavEdgeRestTrack==='function')syncNavEdgeRestTrack(panel);
      },{...railOpts,zIndex:0});
      navController={
        update(el){
          const dual=typeof syncNavDualHosts==='function'?syncNavDualHosts(el):null;
          if(dual?.anchor&&dual?.edge){
            raw.update(dual.anchor);
            rawEdge.update(dual.edge);
          }else{
            rawEdge.update(null);
            raw.update(el);
          }
          watchNavGlassPane(el,sidebarStates.get('nav')?.renderer==='webgl');
          if(typeof syncNavEdgeRestTrack==='function')syncNavEdgeRestTrack(el);
        },
        resetPerformance(){
          raw.resetPerformance();
          rawEdge.resetPerformance();
          const el=document.querySelector(selector);
          watchNavGlassPane(el,sidebarStates.get('nav')?.renderer==='webgl');
          if(typeof syncNavEdgeRestTrack==='function')syncNavEdgeRestTrack(el);
        },
        dispose(){
          watchNavGlassPane(null,false);
          rawEdge.dispose();
          raw.dispose();
        }
      };
    }
    const controller=kind==='nav'?navController:raw;
    sidebarLiquids.push({kind,label,selector,controller});
  }
  let lastAudioState=null;
  function syncAudioStateUI(){
    const state=lastAudioState;
    if(!state){$('#audio-state').textContent=t('audioIdle');return;}
    let message;
    if(!state.enabled)message=t('audioOff');
    else if(state.error)message=state.error;
    else if(state.waitingGesture)message=t('audioGesture');
    else if(state.active)message=t('audioActive');
    else if(state.unsafe)message=t('audioUnsafe');
    else message=t('audioIdle');
    $('#audio-state').textContent=message;
  }
  audioBalance=createAudioBalance(()=>settings.enabled&&settings.balanceVideoAudio,state=>{
    lastAudioState=state;
    syncAudioStateUI();
    root.dataset.xmAudio=state.enabled?state.backend:'off';
  });
  if(typeof matchMedia==='function')magneticCursor=createMagneticCursor(()=>settings.enabled&&settings.magneticCursor,()=>settings.hideNativeCursor);
  mediaDownloader=createMediaDownloader(()=>settings.enabled&&settings.mediaDownloadEnabled);
  postScreenshot=createPostScreenshot(()=>settings.enabled&&settings.postScreenshot);
  starPrompt=createStarPrompt(()=>settings.enabled);
  syncController=createStorageSync();
  apply();
  // <body> appears while the page is still parsing: start then, so X's first render is already watched and marked.
  function boot(){
    if(booted||!document.body)return;
    booted=true;initialBackground=document.body.style.backgroundColor||getComputedStyle(document.body).backgroundColor;
    if(!host.isConnected)document.body.append(host);
    if(document.head)document.head.append(style,customStyle);
    installReadingFeatures();observePage();refresh();syncUI();
    starPrompt?.start();
  }
  if(document.body)boot();
  else{
    const bodyWatch=new MutationObserver(()=>guard('observer:boot',()=>{if(document.body){bodyWatch.disconnect();boot();}}));
    bodyWatch.observe(root,{childList:true});
  }
})();
