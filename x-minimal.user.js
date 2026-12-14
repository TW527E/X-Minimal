// ==UserScript==
// @name         X 極簡｜新舊介面・背景圖片・毛玻璃
// @namespace    local.x-minimal
// @version      1.14.0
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
    enabled: true, width: 680, centerTimeline: false, hideSidebar: true, removeBorders: false, removePostBorders: false,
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
    postScreenshot: true, screenshotAction: 'copy', screenshotThread: false, screenshotFullText: true, screenshotExcerpt: true, screenshotFooter: false,
    fixupCopy: true, hideNativeCopyLink: false,
    postTimeMode: 'relative', imageGrid: false, skipTco: false,
    navAlignLeft: false, rightAlignSidebar: false, readingTextTone: 'auto',
    sidebarMode: 'liquid', sidebarOpacity: 42, sidebarBlur: 20, sidebarLite: false, sidebarTier: 'auto', magneticCursor: false, hideNativeCursor: false,
    ignoreReducedTransparency: false,
    showBackground: true, floatingSidebars: true, autoCollapseNav: true,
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
    const result = { ...DEFAULTS, navHidden: [...DEFAULTS.navHidden], mutedQuotes: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
    for (const [key, fallback] of Object.entries(DEFAULTS)) {
      if (typeof fallback === 'boolean' && typeof value[key] === 'boolean') result[key] = value[key];
    }
    for (const [key, min, max] of [['width', 480, 1100], ['blur', 0, 60], ['opacity', 15, 100], ['backgroundDim', 0, 80], ['sidebarBlur', 0, 60], ['sidebarOpacity', 15, 100], ['navRadius', 0, 32], ['sidebarRadius', 0, 32], ['timelineRadius', 0, 40], ['floatingRadius', 0, 32], ['itemRadius', 0, 24]]) {
      if (typeof value[key] === 'number' && Number.isFinite(value[key])) result[key] = Math.min(max, Math.max(min, value[key]));
    }
    for (const [key, allowed] of Object.entries({navLabels:['always','hover','hidden'], timelineMode:['solid','glass','liquid'], sidebarMode:['solid','glass','liquid'], backgroundFit:['cover','contain','repeat'], backgroundPosition:['center','top','bottom'],readingTextTone:['auto','light','dark'],postTimeMode:['relative','absolute','mixed'],screenshotAction:['copy','download','both']})) {
      if (allowed.includes(value[key])) result[key] = value[key];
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
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand('X 極簡設定',()=>openSettings());
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand('X 極簡：關閉所有實驗性功能',()=>{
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
  const host = document.createElement('div');
  host.id = 'xm-settings';
  host.dataset.placement = 'menu';
  // Closed, so page scripts cannot read sync keys or WebDAV passwords typed into the settings form.
  const shadow = host.attachShadow({mode:'closed'});
  const SYNC_URL_LABEL={drive:'Apps Script 的 /exec 網址',webdav:'同步 JSON 檔案的完整網址（資料夾需已存在）'};
  if (document.body) document.body.append(host);
  shadow.innerHTML = `
    <style>
      :host{font:14px/1.5 system-ui,sans-serif;color:var(--xm-text,#101214);color-scheme:var(--xm-scheme,light)}
      *{box-sizing:border-box}button,input,select,textarea{font:inherit}button,select,input[type=checkbox],input[type=range]{cursor:pointer}
      button{color:inherit}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--xm-text);outline-offset:3px}
      #launcher{display:flex;align-items:center;gap:14px;border:0;border-radius:24px;background:transparent;color:inherit;min-height:44px;padding:10px 12px;max-width:100%;white-space:nowrap}
      #launcher:hover{background:var(--xm-hover,#eee)}#launcher svg{width:24px;height:24px;flex:none}#launcher span{font-size:20px;line-height:24px}
      :host([data-placement=nav]){display:block;width:100%;align-self:stretch;flex-shrink:0}
      :host([data-placement=nav]) #launcher{color:var(--xm-nav-text,var(--xm-text));border-radius:12px}:host([data-placement=nav]) #launcher:hover{background:var(--xm-nav-hover,var(--xm-hover))}
      :host([data-placement=nav][data-labels=hidden]) #launcher-label,:host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher-label{display:none}
      :host([data-placement=nav]) #launcher{height:48px;min-height:48px;padding:12px 24px;gap:20px}:host([data-placement=nav][data-labels=hidden]) #launcher,:host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher{width:48px;max-width:48px;margin-inline:12px;justify-content:center;padding:12px}
      :host([data-placement=tabbar]){display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:center}
      :host([data-placement=tabbar]) #launcher{width:48px;height:48px;min-height:48px;padding:12px;justify-content:center;border-radius:999px}:host([data-placement=tabbar]) #launcher-label{display:none}
      :host([data-placement=menu]) #launcher{display:none}

      /* The settings dialog follows X's own settings modal: a category list on the left, one page at a time on the right. */
      dialog{width:min(1120px,calc(100vw - 32px));height:min(680px,calc(100dvh - 48px));max-width:none;max-height:none;margin:auto;padding:0;border:1px solid var(--xm-line,#ddd);border-radius:16px;background:var(--xm-panel,#fff);color:var(--xm-text,#111);overscroll-behavior:contain;font:15px/20px TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,"Noto Sans TC","PingFang TC",sans-serif;--xm-accent:#1d9bf0}
      dialog[open]{display:flex;flex-direction:column;overflow:hidden}dialog::backdrop{background:rgb(0 0 0 / .45)}
      #settings-body{display:flex;flex:1;min-height:0}
      dialog[data-xm-ui-glass]{isolation:isolate;background:rgb(var(--xm-rgb) / max(.92,var(--xm-sidebar-opacity)));backdrop-filter:blur(var(--xm-sidebar-blur))}
      dialog[data-xm-ui-glass]:not([data-xm-glass-renderer="off"]){background:transparent;backdrop-filter:none}
      dialog[data-xm-ui-floating]{border-color:transparent}
      @media(forced-colors:active){dialog[data-xm-ui-glass]{background:Canvas}}
      small{display:block;font-size:13px;line-height:16px;color:var(--xm-muted)}
      .icon-button{width:36px;height:36px;display:grid;place-items:center;padding:0;border:0;border-radius:9999px;background:transparent}.icon-button:hover{background:var(--xm-hover)}.icon-button svg{width:20px;height:20px}
      #toc{width:320px;flex:none;display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--xm-line)}
      #toc-header{display:none;height:56px;flex:none;grid-template-columns:52px minmax(0,1fr) 52px;align-items:center;padding:0 8px}#toc-header h1{grid-column:2;margin:0;text-align:center;font-size:17px;line-height:20px;font-weight:700}#toc-close{grid-column:3;justify-self:end}
      #search-box{display:flex;align-items:center;gap:10px;height:40px;flex:none;margin:16px 16px 8px;padding:0 14px;border:1px solid var(--xm-line);border-radius:9999px;color:var(--xm-muted);cursor:text}#search-box:focus-within{border-color:var(--xm-accent);box-shadow:0 0 0 1px var(--xm-accent)}#search-box svg{width:18px;height:18px;flex:none}
      #search{flex:1;min-width:0;height:100%;padding:0;border:0;background:transparent;color:var(--xm-text);font-size:15px}#search:focus-visible{outline:0}#search::placeholder{color:var(--xm-muted)}
      #toc-list{list-style:none;margin:0;padding:8px 8px 16px;flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
      #toc-list li[data-divider]::before{content:"";display:block;height:1px;margin:8px 12px;background:var(--xm-line)}
      #toc-list button{width:100%;min-height:48px;display:flex;align-items:center;gap:16px;padding:0 12px;border:0;border-radius:9999px;background:transparent;text-align:left;font-weight:500}#toc-list button:hover,#toc-list button[aria-current=page]{background:var(--xm-hover)}
      #toc-list svg{width:20px;height:20px;flex:none}#toc-list span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding:8px 0}#toc-list small{font-size:12px;line-height:15px;font-weight:400;color:var(--xm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#toc-list .chevron{display:none;width:18px;height:18px;color:var(--xm-muted)}
      #toc-footer{flex:none;padding:8px;border-top:1px solid var(--xm-line)}
      #status{flex:none;padding:8px 20px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--xm-line);max-height:25dvh;overflow:auto;overflow-wrap:anywhere}#status:empty{display:none}
      #panel{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
      #panel>header{height:56px;flex:none;display:grid;grid-template-columns:52px minmax(0,1fr) 52px;align-items:center;padding:0 8px}#back{grid-column:1}#close{grid-column:3;justify-self:end}
      #panel-title{grid-column:2;justify-self:center;max-width:100%;margin:0;text-align:center;font-size:17px;line-height:20px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #panel-title:focus-visible{outline:2px solid var(--xm-accent);outline-offset:4px;border-radius:4px}
      form{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 8px 32px;scrollbar-width:thin}
      section>h2,section:not([data-current]),form[data-search] section,form:not([data-search]) #search-results{display:none}
      #search-empty{margin:0;padding:32px 12px;text-align:center;color:var(--xm-muted)}
      .description{margin:0;padding:4px 12px 12px;font-size:13px;line-height:16px;color:var(--xm-muted)}
      .fields{min-width:0;display:flex;flex-direction:column}
      .group-label,fieldset.choice>legend{margin:0;padding:20px 12px 8px;font-size:13px;line-height:16px;font-weight:500;color:var(--xm-muted)}.group-label{border-top:1px solid var(--xm-line)}
      fieldset.choice{min-width:0;margin:0;padding:0;border:0}fieldset.choice>legend{float:left;width:100%}fieldset.choice>legend+*{clear:both}
      .row,.option,.link-row{display:flex;gap:16px;align-items:center;min-height:48px;padding:12px;border-radius:12px;cursor:pointer}.row:hover,.option:hover,.link-row:hover{background:var(--xm-hover)}
      .row>span,.option>span,.link-row>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
      .row:has(input:disabled){cursor:default;opacity:.5}.row:has(input:disabled):hover{background:transparent}
      /* Motion Prompt #059 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#059 */
      .row input[type=checkbox]{appearance:none;position:relative;width:34px;height:20px;flex:0 0 34px;margin:0;border:0;border-radius:9999px;background:var(--xm-track,rgb(130 140 150 / .5));transition:background-color 200ms cubic-bezier(.333333,1,.666667,1)}
      .row input[type=checkbox]::before{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0 / .25);transform:translateX(0);transition:transform 200ms cubic-bezier(.333333,1,.666667,1)}
      .row input[type=checkbox]:checked{background:var(--xm-accent)}.row input[type=checkbox]:checked::before{transform:translateX(14px)}
      @media(forced-colors:active){.row input[type=checkbox]{appearance:auto;width:18px;height:18px;flex-basis:18px;background:Canvas}.row input[type=checkbox]::before{content:none}}
      .option{position:relative}.option input{appearance:none;display:grid;place-items:center;width:20px;height:20px;flex:none;margin:0;border:2px solid var(--xm-muted);border-radius:50%;background:transparent}
      .option input::before{content:"";width:10px;height:10px;border-radius:50%;background:var(--xm-text);transform:scale(0);transition:transform 160ms cubic-bezier(.333333,1,.666667,1)}.option input:checked{border-color:var(--xm-text)}.option input:checked::before{transform:scale(1)}
      @media(forced-colors:active){.option input{appearance:auto}.option input::before{content:none}}
      .link-row{width:100%;border:0;background:transparent;text-align:left}.link-row .value{flex:none;font-size:13px;color:var(--xm-muted)}.link-row>svg{width:18px;height:18px;flex:none;color:var(--xm-muted)}
      .danger,.link-row.danger{color:var(--xm-error,#f4212e)}
      .field{display:flex;flex-direction:column;gap:6px;padding:8px 12px;font-size:13px;line-height:16px;color:var(--xm-muted)}
      input[type=url],input[type=text],input[type=password],textarea{width:100%;height:44px;padding:0 14px;border:1px solid var(--xm-line);border-radius:12px;background:transparent;color:var(--xm-text);font-size:15px;line-height:20px}
      input[type=url]:focus-visible,input[type=text]:focus-visible,input[type=password]:focus-visible,textarea:focus-visible{outline:0;border-color:var(--xm-accent);box-shadow:0 0 0 1px var(--xm-accent)}
      textarea{height:auto;min-height:140px;padding:12px 14px;resize:vertical;font:13px/18px ui-monospace,SFMono-Regular,Menlo,monospace}
      .url-row{display:flex;gap:8px;align-items:center}.url-row input{flex:1;min-width:0}
      #muted-quotes .url-row{padding:6px 12px;justify-content:space-between}#muted-quotes a{color:inherit;overflow-wrap:anywhere}
      .slider{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 16px;padding:12px;font-size:15px;line-height:20px;color:var(--xm-text)}.slider .range{display:contents}
      .slider input{grid-column:1/-1;grid-row:2;width:100%;margin:0;accent-color:var(--xm-accent)}.slider output{grid-column:2;grid-row:1;color:var(--xm-muted);font-variant-numeric:tabular-nums}.slider:has(input:disabled){opacity:.5}
      .buttons{display:flex;gap:8px;flex-wrap:wrap;padding:8px 12px 12px}
      .action{height:36px;padding:0 16px;border:1px solid var(--xm-line);border-radius:9999px;background:transparent;font-weight:700;white-space:nowrap}.action:hover{background:var(--xm-hover)}.action:disabled{opacity:.5;cursor:default}
      .primary{background:var(--xm-text);border-color:var(--xm-text);color:var(--xm-panel)}.primary:hover{background:var(--xm-text);opacity:.88}
      .note{margin:0;padding:4px 12px 8px;font-size:13px;line-height:18px;color:var(--xm-muted);overflow-wrap:anywhere}.note:empty{display:none}
      #preview{height:168px;margin:0 12px 8px;border:1px solid var(--xm-line);border-radius:16px;background-size:cover;background-position:center;background-blend-mode:multiply;display:grid;place-items:center;overflow:hidden}
      #preview article{width:min(62%,420px);padding:12px 16px;border-radius:16px;color:var(--xm-text);background:var(--xm-panel)}#preview strong{font-weight:700}#preview p{margin:2px 0 0}
      #image-row{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:12px}#image-row>span:not(#image-thumb){flex:1;min-width:150px;display:flex;flex-direction:column;gap:2px}
      #image-thumb{width:100px;height:64px;flex:none;border:1px solid var(--xm-line);border-radius:12px;background:var(--xm-hover) center/cover no-repeat}
      #nav-options{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px 4px;padding:8px 12px 16px}
      .nav-choice{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;cursor:pointer;color:var(--xm-muted);font-size:13px;line-height:16px;min-width:0}
      .nav-choice input{position:absolute;width:1px;height:1px;opacity:0}.nav-icon{display:grid;place-items:center;width:52px;height:52px;border:2px solid var(--xm-line);border-radius:50%}.nav-icon svg{width:24px;height:24px}
      .nav-choice:has(input:checked){color:var(--xm-text)}.nav-choice:has(input:checked) .nav-icon{border-color:var(--xm-accent)}.nav-choice:hover .nav-icon{background:var(--xm-hover)}.nav-choice:has(input:focus-visible) .nav-icon{outline:2px solid var(--xm-accent);outline-offset:3px}.nav-choice:has(input:disabled){cursor:default}
      #download-history{list-style:none;margin:0;padding:0}#download-history>li{display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:12px;overflow-wrap:anywhere}#download-history>li:hover{background:var(--xm-hover)}#download-history a{color:inherit;font-weight:700;text-decoration:none}#download-history a:hover{text-decoration:underline}#download-history>li>span,#download-history details{font-size:13px;line-height:16px;color:var(--xm-muted)}
      #download-history .history-remove{align-self:flex-start;padding:2px 0;border:0;background:none;font-size:13px;color:var(--xm-muted);text-decoration:underline;text-underline-offset:2px}#download-history .history-remove:hover{color:var(--xm-text)}
      #css-pending{margin:8px 12px;padding:12px;border:1px solid var(--xm-error,#c93030);border-radius:12px}#css-pending .note{padding:0}#css-pending .buttons{padding:8px 0 0}#css-pending pre{max-height:200px;overflow:auto;margin:8px 0 0;padding:8px;border-radius:8px;background:var(--xm-hover);font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
      [hidden]{display:none!important}
      /* Narrow windows: X shows the category list first and opens each page full screen. */
      @media(max-width:640px){
        dialog{width:100vw;height:100dvh;border:0;border-radius:0}#settings-body{flex-direction:column}
        #toc{width:100%;flex:1;border-right:0}#toc-header{display:grid}#search-box{margin-top:4px}
        #toc-list{padding:4px 0}#toc-list li[data-divider]::before{margin:8px 16px}#toc-list button{min-height:56px;padding:0 16px;border-radius:0}#toc-list button[aria-current=page]{background:transparent}#toc-list button:hover{background:var(--xm-hover)}#toc-list .chevron{display:block}
        #toc-footer{padding:8px 4px}
        dialog[data-view=list] #panel,dialog[data-view=detail] #toc{display:none}
        dialog[data-view=search] #toc{flex:none}dialog[data-view=search] :is(#toc-list,#toc-footer,#panel>header){display:none}
        #nav-options{grid-template-columns:repeat(4,minmax(0,1fr))}
      }
      /* Motion Prompt #049 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#049 */
      dialog::backdrop{background:rgb(18 20 28 / .42);animation:xm-scrim-in 320ms cubic-bezier(.333333,1,.666667,1) both}
      dialog[data-closing]::backdrop{animation:xm-scrim-out 280ms linear(0.000000,0.000122,0.000977,0.003296,0.007812,0.015259,0.026367,0.041870,0.062500,0.088989,0.122070,0.162476,0.210938,0.268188,0.334961,0.411987,0.500000,0.588013,0.665039,0.731812,0.789062,0.837524,0.877930,0.911011,0.937500,0.958130,0.973633,0.984741,0.992188,0.996704,0.999023,0.999878,1.000000) both}
      @keyframes xm-scrim-in{from{opacity:0}to{opacity:1}}@keyframes xm-scrim-out{from{opacity:1}to{opacity:0}}
      @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}
      @media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}
    </style>
    <button id="launcher" type="button" aria-label="X 極簡設定" title="X 極簡設定">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/><circle cx="15" cy="17" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/></svg><span id="launcher-label">介面設定</span>
    </button>
    <dialog aria-labelledby="xm-title" data-view="detail">
      <div id="settings-body">
      <nav id="toc" aria-label="設定分類">
        <header id="toc-header"><h1 id="xm-title">X 極簡設定</h1><button id="toc-close" class="icon-button" type="button" aria-label="關閉設定"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header>
        <label id="search-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0zM16 16l5 5"/></svg><input type="search" id="search" placeholder="搜尋設定" aria-label="搜尋設定" autocomplete="off" spellcheck="false"></label>
        <ul id="toc-list"></ul>
        <div id="toc-footer"><label class="row"><span>啟用 X 極簡</span><input type="checkbox" data-key="enabled"></label></div>
      </nav>
      <div id="panel">
        <header><button id="back" class="icon-button" type="button" aria-label="返回" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M10 6l-6 6 6 6"/></svg></button><h2 id="panel-title" tabindex="-1"></h2><button id="close" class="icon-button" type="button" aria-label="關閉設定"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header>
        <form method="dialog">
        <div class="fields" id="search-results"><p id="search-empty" hidden></p></div>
        <section data-toc="快速設定" data-overview data-summary="常用開關、預設組合" data-icon="M13 2 4 14h7l-1 8 10-13h-8z"><h2>快速設定</h2><p class="description">最常調整的開關都在這裡，其他設定依左側分類整理。找不到時可用上方搜尋。</p><div class="fields">
          <h3 class="group-label" tabindex="-1">常用開關</h3><div class="fields" id="quick"></div>
          <h3 class="group-label">預設組合</h3>
          <p class="note">按一下就套用，只變更列出的項目，可復原上一次套用的組合。</p>
          <button type="button" class="link-row" id="preset-reading"><span><span>閱讀</span><small>開啟時間線水平置中，隱藏右側趨勢與推薦欄。</small></span><span class="value">套用</span></button>
          <button type="button" class="link-row" id="preset-native"><span><span>原始 X 外觀</span><small>隱藏背景圖片（圖片仍保留），關閉圓角卡片、懸浮側欄、Liquid Glass、毛玻璃、自動收起與游標特效，時間線寬度回到 600 px。過濾、下載、截圖等功能維持原狀。</small></span><span class="value">套用</span></button>
          <button type="button" class="link-row" id="preset-low"><span><span>低特效</span><small>將時間線和側欄、分頁與浮窗背景改為實色，關閉磁吸與文字游標。</small></span><span class="value">套用</span></button>
          <div class="buttons"><button type="button" class="action" id="preset-undo" hidden>復原</button></div>
          <p class="note">初次安裝時預設隱藏右側推薦欄、廣告、推薦追蹤與主題、瀏覽次數和 Grok，並收起 ${DEFAULTS.navHidden.length} 個導覽項目。同一瀏覽器設定檔內的 X 帳號共用這些設定。</p>
        </div></section>
        <section data-toc="外觀" data-summary="背景圖片、時間線與側欄材質、圓角、文字、游標" data-icon="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM21 16l-5-5-9 9M11 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"><h2>外觀</h2><p class="description">背景留在頁面兩側；時間線與側欄可分別保留實色，或透出背景。</p><div class="fields" id="appearance">
          <div id="preview" aria-label="時間線背景預覽"><article><strong>你的時間線</strong><p>保留清晰文字與原始媒體。</p></article></div>
          <h3 class="group-label">背景圖片</h3>
          <label class="row"><span><span>顯示背景圖片</span><small>關閉後頁面回到 X 原本的底色，已選的圖片會保留，之後可再開啟。</small></span><input type="checkbox" data-key="showBackground"></label>
          <div id="image-row"><span id="image-thumb" aria-hidden="true"></span><span><span id="image-state"></span><small>本機圖片上限 6 MiB，與設定一起存在 Tampermonkey storage</small></span><button type="button" class="action" id="pick-image">選擇本機圖片</button><button type="button" class="action danger" id="clear-image">移除</button></div>
          <label class="field">或使用圖片網址<span class="url-row"><input type="url" id="image-url" placeholder="https://…" autocomplete="off"><button type="button" class="action" id="apply-url">套用</button></span></label>
          <input type="file" id="image-file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden>
          <p class="note">使用網址時，瀏覽器會向圖片網站載入圖片。</p>
          <fieldset class="choice"><legend>背景排列</legend><label class="option"><span>填滿畫面</span><input type="radio" name="backgroundFit" data-key="backgroundFit" value="cover"></label><label class="option"><span>完整顯示</span><input type="radio" name="backgroundFit" data-key="backgroundFit" value="contain"></label><label class="option"><span>原尺寸平鋪</span><input type="radio" name="backgroundFit" data-key="backgroundFit" value="repeat"></label></fieldset>
          <fieldset class="choice"><legend>背景位置</legend><label class="option"><span>置中</span><input type="radio" name="backgroundPosition" data-key="backgroundPosition" value="center"></label><label class="option"><span>靠上</span><input type="radio" name="backgroundPosition" data-key="backgroundPosition" value="top"></label><label class="option"><span>靠下</span><input type="radio" name="backgroundPosition" data-key="backgroundPosition" value="bottom"></label></fieldset>
          <label class="field slider">背景壓暗<span class="range"><input type="range" data-key="backgroundDim" min="0" max="80" step="1"><output></output></span></label>
          <h3 class="group-label">時間線材質</h3>
          <fieldset class="choice"><legend>時間線背景</legend><label class="option"><span>保留實色背景</span><input type="radio" name="timelineMode" data-key="timelineMode" value="solid"></label><label class="option"><span>高斯模糊／毛玻璃</span><input type="radio" name="timelineMode" data-key="timelineMode" value="glass"></label><label class="option"><span><span>Liquid Glass</span><small>與導覽相同的折射效果</small></span><input type="radio" name="timelineMode" data-key="timelineMode" value="liquid"></label></fieldset>
          <div class="fields" id="liquid-options" hidden><fieldset class="choice" aria-describedby="liquid-state"><legend>效能</legend><label class="option"><span><span>自動</span><small>不夠流暢時依序降到第一層、第二層</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="auto"></label><label class="option"><span><span>永不降級</span><small>一律完整折射，捲動時也照常繪製</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="full"></label><label class="option"><span><span>第一層</span><small>玻璃移動時暫時隱藏折射邊，停下後恢復</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="move"></label><label class="option"><span><span>第二層</span><small>停用折射，只保留模糊</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="lite"></label></fieldset><p class="note" id="liquid-state" role="status"></p></div>
          <label class="field slider" data-glass>毛玻璃不透明度<span class="range"><input type="range" data-key="opacity" min="15" max="100" step="1"><output></output></span></label>
          <label class="field slider" data-glass>高斯模糊強度<span class="range"><input type="range" data-key="blur" min="0" max="60" step="1"><output></output></span></label>
          <p class="note" id="timeline-reduced-note" role="status" hidden>系統已開啟「減少透明度」，時間線目前以實色顯示。可在下方「側欄、分頁與浮窗材質」選擇忽略這項系統設定。</p>
          <h3 class="group-label">側欄、分頁與浮窗材質</h3>
          <label class="row"><span><span>懸浮側欄</span><small>左側導覽與右側欄改成浮在背景上的圓角卡片。關閉後保留 X 原本的側欄樣式，下方材質只套用在分頁與浮窗。</small></span><input type="checkbox" data-key="floatingSidebars"></label>
          <fieldset class="choice"><legend>側欄、分頁與浮窗背景</legend><label class="option"><span><span>Liquid Glass</span><small>同款折射</small></span><input type="radio" name="sidebarMode" data-key="sidebarMode" value="liquid"></label><label class="option"><span>高斯模糊／毛玻璃</span><input type="radio" name="sidebarMode" data-key="sidebarMode" value="glass"></label><label class="option"><span>實色背景</span><input type="radio" name="sidebarMode" data-key="sidebarMode" value="solid"></label></fieldset>
          <div class="fields" id="sidebar-liquid-options"><fieldset class="choice" aria-describedby="sidebar-liquid-state"><legend>效能</legend><label class="option"><span><span>自動</span><small>不夠流暢時依序降到第一層、第二層</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="auto"></label><label class="option"><span><span>永不降級</span><small>一律完整折射，捲動時也照常繪製</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="full"></label><label class="option"><span><span>第一層</span><small>玻璃移動時暫時隱藏折射邊，停下後恢復</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="move"></label><label class="option"><span><span>第二層</span><small>停用折射，只保留模糊</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="lite"></label></fieldset><p class="note" id="sidebar-liquid-state" role="status"></p></div>
          <label class="field slider" data-sidebar-glass>介面不透明度<span class="range"><input type="range" data-key="sidebarOpacity" min="15" max="100" step="1"><output></output></span></label>
          <label class="field slider" data-sidebar-glass>介面模糊強度<span class="range"><input type="range" data-key="sidebarBlur" min="0" max="60" step="1"><output></output></span></label>
          <label class="row" id="reduced-transparency-row" hidden><span><span>忽略系統的「減少透明度」</span><small>系統要求減少透明度，毛玻璃與 Liquid Glass 目前改用實色。開啟後仍依你的選擇顯示透明效果。Windows 可在「設定 → 個人化 → 色彩 → 透明效果」調整，macOS 在「輔助使用 → 顯示 → 減少透明度」。</small></span><input type="checkbox" data-key="ignoreReducedTransparency"></label>
          <h3 class="group-label">圓角</h3>
          <p class="note">拉到 0 px 就是直角。</p>
          <label class="field slider">左側導覽欄<span class="range"><input type="range" data-key="navRadius" min="0" max="32" step="1"><output></output></span></label>
          <label class="field slider">右側欄<span class="range"><input type="range" data-key="sidebarRadius" min="0" max="32" step="1"><output></output></span></label>
          <label class="field slider">時間線（Liquid Glass）<span class="range"><input type="range" data-key="timelineRadius" min="0" max="40" step="1"><output></output></span></label>
          <label class="field slider">浮窗與分頁<span class="range"><input type="range" data-key="floatingRadius" min="0" max="32" step="1"><output></output></span></label>
          <label class="field slider">導覽項目與按鈕<span class="range"><input type="range" data-key="itemRadius" min="0" max="24" step="1"><output></output></span></label>
          <h3 class="group-label">文字</h3>
          <fieldset class="choice"><legend>透明時間線的文字配色</legend><label class="option"><span>依背景自動調整</span><input type="radio" name="readingTextTone" data-key="readingTextTone" value="auto"></label><label class="option"><span>淺色文字</span><input type="radio" name="readingTextTone" data-key="readingTextTone" value="light"></label><label class="option"><span>深色文字</span><input type="radio" name="readingTextTone" data-key="readingTextTone" value="dark"></label></fieldset>
          <div class="fields" id="appearance-text"></div>
          <h3 class="group-label">游標</h3>
          <label class="row"><span><span>磁吸與文字游標</span><small>在系統游標旁加上玻璃游標，吸附連結與按鈕，移到文字時切換為文字光標。觸控、系統要求減少動態效果時不顯示。</small></span><input type="checkbox" data-key="magneticCursor"></label>
          <label class="row"><span><span>隱藏系統游標</span><small>需先開啟磁吸游標。只留下玻璃游標；下拉選單、影片等原生控制項上仍顯示系統游標。</small></span><input type="checkbox" data-key="hideNativeCursor"></label>
        </div></section>
        <section data-toc="版面" data-summary="時間線寬度與置中、兩側欄位、浮窗" data-icon="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16M9 10h12"><h2>版面</h2><p class="description">新舊版介面自動辨識。空間足夠時，置中的時間線會對齊視窗中央。</p><div class="fields" id="layout">
          <h3 class="group-label">時間線</h3>
          <label class="field slider">時間線寬度<span class="range"><input type="range" data-key="width" min="480" max="1100" step="10"><output></output></span></label>
          <div class="fields" id="layout-timeline"></div>
          <h3 class="group-label">兩側欄位</h3>
          <div class="fields" id="layout-sides"></div>
          <h3 class="group-label">浮窗與分頁標題</h3>
          <div class="fields" id="layout-other"></div>
        </div></section>
        <section data-toc="側邊導覽" data-summary="顯示項目、導覽文字、標誌與徽章" data-icon="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16M5.5 8h1M5.5 11h1M5.5 14h1"><h2>側邊導覽</h2><p class="description">點圖示切換顯示，藍色外圈表示顯示。「更多」一直保留，X 極簡的設定入口在它的選單裡。</p><div class="fields">
          <div id="nav-options" role="group" aria-label="顯示於側邊導覽的項目"></div>
          <label class="row"><span><span>視窗變窄時自動收起</span><small>需開啟「懸浮側欄」。寬度不夠時只顯示圖示，滑鼠停留後展開；關閉後一律保持展開。</small></span><input type="checkbox" data-key="autoCollapseNav"></label>
          <fieldset class="choice"><legend>導覽文字</legend><label class="option"><span>持續顯示</span><input type="radio" name="navLabels" data-key="navLabels" value="always"></label><label class="option"><span><span>停留後展開</span><small>鍵盤聚焦時也會顯示</small></span><input type="radio" name="navLabels" data-key="navLabels" value="hover"></label><label class="option"><span>只顯示圖示</span><input type="radio" name="navLabels" data-key="navLabels" value="hidden"></label></fieldset>
          <h3 class="group-label">其他</h3><div class="fields" id="navigation"></div>
        </div></section>
        <section data-toc="時間線" data-divider data-summary="正在跟隨、廣告與推薦、貼文類型、關鍵字" data-icon="M3 5h18l-7 8v6l-4 2v-8z"><h2>時間線</h2><p class="description">關閉開關即恢復 X 原本的顯示。</p><div class="fields">
          <h3 class="group-label">首頁</h3><div class="fields" id="timeline-home"></div>
          <h3 class="group-label">隱藏的內容</h3><div class="fields" id="timeline-hide"></div>
          <h3 class="group-label">貼文類型</h3>
          <p class="note">適用於首頁的「為你推薦」、「正在跟隨」和列表。</p>
          <div class="fields" id="post-types"></div>
          <h3 class="group-label">關鍵字</h3>
          <label class="field">隱藏含有這些關鍵字的貼文
            <small>每行一則，文字不分大小寫，也可用正規表示式，例如 /劇透|結局/i。比對時間線、搜尋和回覆中的貼文、引用內容、作者名稱與帳號。點擊隱藏提示即可展開。關鍵字不會跨裝置同步。</small>
            <textarea data-key="mutedKeywords" maxlength="50000" spellcheck="false" aria-describedby="keyword-error"></textarea>
            <small id="keyword-error" class="danger" role="status"></small>
          </label>
          <h3 class="group-label">指定貼文的引用</h3>
          <div class="fields" id="quote-filter"></div>
          <div class="fields" id="muted-quotes"></div>
        </div></section>
        <section data-toc="貼文" data-summary="時間、多圖排列、連結、排序、計數、分享選單" data-icon="M5 20V10M12 20V4M19 20v-7"><h2>貼文</h2><p class="description">貼文本身的顯示方式，適用於時間線、搜尋和貼文頁。</p><div class="fields" id="post">
          <fieldset class="choice"><legend>貼文時間</legend><label class="option"><span>X 預設（相對時間）</span><input type="radio" name="postTimeMode" data-key="postTimeMode" value="relative"></label><label class="option"><span>絕對時間</span><input type="radio" name="postTimeMode" data-key="postTimeMode" value="absolute"></label><label class="option"><span><span>混合</span><small>未滿 24 小時顯示相對時間，之後改為絕對時間</small></span><input type="radio" name="postTimeMode" data-key="postTimeMode" value="mixed"></label></fieldset>
          <h3 class="group-label">圖片與連結</h3><div class="fields" id="post-content"></div>
          <h3 class="group-label">排序</h3><div class="fields" id="post-sort"></div>
          <h3 class="group-label">計數</h3>
          <p class="note">隱藏數字時，保留按讚、回覆與轉發操作。</p>
          <div class="fields" id="posts"></div>
          <h3 class="group-label">分享選單</h3><div class="fields" id="media-share"></div>
        </div></section>
        <section data-toc="下載與截圖" data-summary="媒體下載、檔名、貼文截圖、下載紀錄" data-icon="M12 3v12M7 10l5 5 5-5M4 20h16"><h2>下載與截圖</h2><p class="description">按鈕在每則貼文的操作列。</p><div class="fields" id="media">
          <h3 class="group-label">媒體下載</h3>
          <p class="note">一般點擊略過已下載的媒體；按住 Shift 再點可重新下載全部。按住 Alt 再點可挑選影片畫質（預設最高）。</p>
          <div class="fields" id="media-download"></div>
          <button type="button" class="link-row" id="history-open"><span><span>下載紀錄</span><small>成功下載後保留，用來略過重複的媒體</small></span><span class="value" id="history-count"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <h3 class="group-label">貼文截圖</h3>
          <p class="note">先選取貼文中的文字再按，會做成摘錄卡片。按住 Alt 再點，可只為這次挑選方式。</p>
          <div class="fields" id="media-screenshot"></div>
        </div></section>
        <section id="history-page" data-sub data-toc="下載紀錄"><h2>下載紀錄</h2><p class="description" id="download-summary" role="status"></p><div class="fields">
          <ol id="download-history"></ol>
          <div class="buttons"><button type="button" class="action" id="history-more" hidden>顯示更多</button></div>
          <button type="button" class="link-row danger" id="history-clear" hidden><span><span>清空下載紀錄</span><small>已下載的檔案不受影響，之後再按下載會重新下載</small></span></button>
        </div></section>
        <section id="audio-section" data-toc="影片音量" data-summary="音量記憶、音量平衡" data-icon="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"><h2>影片音量</h2><p class="description">首頁自動播放保留 X 的靜音設定；靜音與取消靜音不會改變記住的音量。</p><div class="fields">
          <label class="row"><span><span>記憶影片音量</span><small>用播放器的音量滑桿調整後，之後的影片都用這個音量。X 自己換回的音量會被改回來。</small></span><input type="checkbox" data-key="rememberVideoVolume"></label>
          <label class="field slider">記憶音量<span class="range"><input id="video-volume" type="range" min="0" max="100" step="0.1"><output></output></span></label>
          <label class="row"><span><span>音量平衡</span><small>把每支影片調到相近的響度：太大聲的立刻壓低，太小聲的最多提高 12 dB，並防止破音。用瀏覽器內建的音訊節點在本機處理。</small></span><input type="checkbox" data-key="balanceVideoAudio"></label>
          <p class="note" id="audio-state" role="status">播放影片後啟用音量平衡。</p>
          <p class="note">音量會存進 Tampermonkey。滑桿採三次方曲線，低音量更容易微調；50% 對應 12.5% 原始增益。</p>
        </div></section>
        <section data-toc="同步與備份" data-divider data-summary="跨裝置同步、匯出與匯入、自訂 CSS" data-icon="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM12 16v-5M9.5 13.5 12 11l2.5 2.5"><h2>同步與備份</h2><p class="description">同步外觀、背景、音量與下載紀錄；匯出的檔案也包含本機背景圖。連線密鑰只保存在此裝置。</p><div class="fields">
          <h3 class="group-label">跨裝置同步</h3>
          <fieldset class="choice"><legend>同步服務</legend><label class="option"><span><span>Google Drive</span><small>使用配套 Apps Script</small></span><input type="radio" name="sync-provider" value="drive"></label><label class="option"><span><span>WebDAV</span><small>使用既有的同步檔案網址</small></span><input type="radio" name="sync-provider" value="webdav"></label></fieldset>
          <h3 class="group-label">連線</h3>
          <label class="field"><span id="sync-url-label">同步網址</span><input type="url" id="sync-url" placeholder="https://…" autocomplete="off" spellcheck="false"></label>
          <label class="field" data-sync-provider="drive">同步密鑰<input type="password" id="sync-key" autocomplete="off" spellcheck="false"></label>
          <label class="field" data-sync-provider="webdav">使用者名稱<input type="text" id="sync-user" autocomplete="off" spellcheck="false"></label>
          <label class="field" data-sync-provider="webdav">應用程式密碼<input type="password" id="sync-password" autocomplete="new-password" spellcheck="false"></label>
          <p class="note" id="sync-connection" role="status"></p>
          <div class="buttons"><button type="button" class="action primary" id="sync-now" aria-describedby="sync-connection">立即同步</button><button type="button" class="action" id="sync-test">測試連線</button><button type="button" class="action" id="sync-save">儲存連線</button><button type="button" class="action" id="sync-discard" hidden>捨棄草稿</button></div>
          <p class="note" id="sync-state" role="status" aria-live="polite"></p>
          <label class="row"><span><span>自動同步</span><small>開頁、變更後與每分鐘</small></span><input type="checkbox" id="sync-auto" aria-describedby="sync-connection"></label>
          <p class="note">啟用後會將上述資料傳送至你設定的服務；X 分頁關閉時停止同步。修改連線或切換服務會先關閉自動同步。來自其他裝置的自訂 CSS 需要你確認後才會套用。</p>
          <h3 class="group-label">備份</h3>
          <button type="button" class="link-row" id="export"><span><span>匯出設定</span><small>下載包含背景、音量與下載紀錄的 JSON 檔</small></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <button type="button" class="link-row" id="import"><span><span>匯入設定</span><small>從 X 極簡匯出的 JSON 檔還原</small></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <button type="button" class="link-row danger" id="reset"><span><span>恢復預設</span><small>清除設定、背景與影片音量；下載紀錄與同步連線保留</small></span></button>
          <input type="file" id="import-file" accept="application/json,.json" hidden>
          <h3 class="group-label">支持專案</h3>
          <label class="row"><span><span>顯示 GitHub Star 提示</span><small>右下角的星星按鈕，連到專案的 GitHub 頁面。只是一般連結，腳本不會讀取 GitHub 帳號。</small></span><input type="checkbox" id="star-prompt"></label>
          <h3 class="group-label">進階</h3>
          <label class="field">自訂 CSS<textarea data-key="customCSS" spellcheck="false"></textarea></label>
          <div class="fields" id="css-pending" hidden><p class="note" id="css-pending-state" role="status"></p><details><summary>查看雲端的自訂 CSS</summary><pre id="css-pending-text"></pre></details><div class="buttons"><button type="button" class="action" id="css-accept">套用雲端 CSS</button><button type="button" class="action" id="css-keep">保留本機 CSS</button></div></div>
        </div></section>
        <section id="experimental-section" data-toc="實驗性" data-summary="X 頁面本身的加速，可能不穩定" data-icon="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9"><h2>實驗性</h2><p class="description">這些選項會改動 X 頁面本身的運作來加速，可能在 X 更新後失效，甚至讓頁面無法正常載入。只存在這台裝置，不會同步。</p><div class="fields">
          <p class="note">頁面打不開或設定叫不出來時，可從 Tampermonkey 選單選「X 極簡：關閉所有實驗性功能」，會全部關閉並重新載入頁面。</p>
          <div class="fields" id="experimental-options">
            <label class="row"><span><span>略過畫面外貼文排版（content-visibility）</span><small>對畫面外的時間線貼文套用 content-visibility: auto，跳過可視範圍外的排版與繪製。實測首頁主欄重排降約 55%（136 → 62 ms）、個人頁面降約 41%（128 → 75 ms），即時生效免重整。快速捲動時捲軸高度可能微幅跳動，或影響依賴畫面外貼文高度的功能。</small></span><input type="checkbox" data-key="expContentVisibility"></label>
            <label class="row"><span><span>停用 X 原生按鈕與分頁轉場動畫</span><small>停用主欄、導覽列與側邊欄內按鈕、連結、分頁與進度條的 CSS 動畫與轉場（不動彈窗與設定面板）。實測互動動畫數降 95%（21 → 1）、狀態切換樣式耗時降 10–31%，即時生效免重整。載入進度條可能靜止，或讓依賴 transitionend 事件的介面反應延遲。</small></span><input type="checkbox" data-key="expDisableAnimations"></label>
            <label class="row"><span><span>隔離右側欄區塊排版（contain）</span><small>對右側欄的趨勢與推薦卡片套用 layout/style/paint 隔離與 content-visibility: auto（排除搜尋框）。實測右側欄更新重排降 22–31%（16 → 11–12.5 ms）、貼文頁主欄重排降 26%，即時生效免重整。若右側欄卡片內有超出邊界的浮動選單，可能會被裁切。</small></span><input type="checkbox" data-key="expContainOffscreen"></label>
            <label class="row"><span><span>延遲畫面外圖片解碼與影片預載</span><small>為時間線與側邊欄圖片加上 decoding="async"，並對畫面外尚未載入的圖片設 loading="lazy"、未播放且未緩衝的影片設 preload="none"（排除燈箱與彈窗）。X 原生圖片 0% 設為非同步解碼，開啟後全數補上；30 張畫面外圖片批次插入實測排版降 96%（12.0 → 0.5 ms），即時生效免重整。捲動到貼文時媒體可能晚一刻出現，且 React 已先發出的請求無法攔截。</small></span><input type="checkbox" data-key="expDeferMedia"></label>
          </div>
          <p class="note" id="experimental-empty">目前沒有實驗性功能。</p>
        </div></section>
        </form>
      </div>
      </div>
      <small id="status" role="status" aria-live="polite"></small>
    </dialog>`;

  const dialog = shadow.querySelector('dialog');
  const $ = selector => shadow.querySelector(selector);
  function toggles(target, entries) {
    const rows=[];
    for (const [key, title, detail] of entries) {
      const label = document.createElement('label');
      label.className = 'row';
      const text = document.createElement('span'),name = document.createElement('span');
      name.textContent = title;text.append(name);
      if(detail){const small=document.createElement('small');small.textContent=detail;text.append(small);}
      const input = document.createElement('input');
      input.type = 'checkbox'; input.dataset.key = key;
      label.append(text, input); rows.push(label);
    }
    $(target).append(...rows);
  }
  // Rows for each page. Each key has one home; 常用開關 repeats the most used ones.
  toggles('#quick', [
    ['centerTimeline','時間線水平置中'],['hideSidebar','隱藏右側趨勢與推薦欄'],['hideAds','隱藏廣告貼文'],['hideSuggestions','隱藏推薦追蹤與主題'],
    ['defaultFollowing','預設進入正在跟隨'],['imageGrid','多圖以格狀排列'],['mediaDownloadEnabled','在貼文操作列顯示下載按鈕'],['postScreenshot','在貼文操作列顯示截圖按鈕']
  ]);
  toggles('#appearance-text', [['systemFont','使用系統字體','以作業系統的字體取代 X 的 Chirp']]);
  toggles('#layout-timeline', [['centerTimeline','時間線水平置中'],['removeBorders','隱藏時間線兩側框線'],['removePostBorders','隱藏貼文分隔線'],['stickyHeader','固定頂部標頭']]);
  toggles('#layout-sides', [
    ['navAlignLeft','左側導覽靠齊視窗左緣'],['rightAlignSidebar','右側推薦欄靠齊視窗右緣'],['hideSidebar','隱藏右側趨勢與推薦欄'],
    ['hideSearch','隱藏右欄搜尋列'],['transparentSearch','透明搜尋列'],['hidePremiumUpsell','隱藏 Subscribe to Premium']
  ]);
  toggles('#layout-other', [['hideGrok','隱藏 Grok','浮窗與貼文上的 AI 按鈕'],['hideChatDrawer','隱藏右下角聊天浮窗','含按鈕'],['hideTitleCount','隱藏分頁標題的未讀數']]);
  toggles('#timeline-home', [
    ['defaultFollowing','預設進入正在跟隨','新開頁面進首頁時選「正在跟隨」。你在這個頁面自己切到「為你推薦」就保留；X 自行切回推薦時會再切回來。'],
    ['followingRecent','正在跟隨依時間排序','有最新或熱門可選時維持最新。你手動改過就保留。'],
    ['hideTopTabs','隱藏首頁時間線分頁'],['hideComposer','隱藏首頁發文框'],['zen','專注寫作模式','只保留發文框']
  ]);
  toggles('#timeline-hide', [
    ['hideAds','隱藏廣告貼文'],['hideSuggestions','隱藏推薦追蹤與主題'],['hideTimelineModules','隱藏「探索更多」等推薦區塊'],
    ['hidePaidPartnerships','隱藏付費合作貼文'],['hideAIGenerated','隱藏標示為 AI 生成的貼文']
  ]);
  toggles('#post-types', [['hideReposts','隱藏轉發'],['hideQuotes','隱藏引用貼文'],['hideReplies','隱藏回覆']]);
  toggles('#quote-filter', [['muteQuotes','隱藏引用指定貼文的貼文','在有引用的貼文分享選單中選擇「不看引用這則貼文的貼文」。最多保留最近 500 則。']]);
  toggles('#post-content', [
    ['imageGrid','多圖以格狀排列','2～4 張沿用 X 舊版格線；超過 4 張顯示 +N'],
    ['linkHeadlines','在連結卡片下方顯示文章標題'],
    ['skipTco','連結略過 t.co','僅在頁面上已顯示真實網址時改為直連，保留新分頁開啟'],
  ]);
  toggles('#post-sort', [
    ['searchLatest','搜尋預設顯示最新','新的搜尋，或網址沒有帶篩選時，顯示最新。同一則查詢你改過就保留。'],
    ['repliesLatest','回覆預設依最新排序','每則貼文選一次最新。你改過就保留。'],
  ]);
  toggles('#posts', [
    ['hideViewCount','隱藏瀏覽次數'],['hideReplyCount','隱藏回覆數'],['hideRepostCount','隱藏轉發數'],['hideLikeCount','隱藏喜歡數'],['hideFollowCount','隱藏追蹤與粉絲數'],
    ['linkPostCounts','將引用數和轉發數改為連結','只套用於貼文頁面上的純文字計數']
  ]);
  toggles('#media-share', [['fixupCopy','加入「複製 FixupX 連結」'],['hideNativeCopyLink','隱藏原本的「複製連結」']]);
  toggles('#media-download', [
    ['mediaDownloadEnabled','在貼文操作列顯示下載按鈕'],
    ['rightClickSaveOrig','右鍵存原圖','按住 Alt 再右鍵點擊時間線或檢視器中的圖片；一般右鍵仍為瀏覽器選單'],
  ]);
  {
    const label=document.createElement('label');
    label.className='field';
    label.innerHTML='<span>下載檔名樣板<small>可用 {handle} {name} {id} {date} {time} {index} {ext}</small></span><input type="text" data-key="downloadFilenameTemplate" spellcheck="false" autocomplete="off">';
    const preview=document.createElement('p');
    preview.className='note';preview.id='download-template-preview';preview.setAttribute('role','status');
    $('#media-download').append(label,preview);
    shadow.querySelector('[data-key="downloadFilenameTemplate"]')?.addEventListener('input',()=>{
      const value=shadow.querySelector('[data-key="downloadFilenameTemplate"]').value;
      $('#download-template-preview').textContent=`預覽：${downloadFilenamePreview(value)}`;
    });
  }
  toggles('#media-screenshot', [
    ['postScreenshot','在貼文操作列顯示截圖按鈕','把整則貼文轉成 PNG，保留目前的主題與字型'],
    ['screenshotThread','包含被回覆的貼文','回覆會連同畫面上與它相連的上方貼文一起截圖'],
    ['screenshotFullText','先展開全文','有「顯示更多」時先展開再截圖；關閉則截取目前顯示的未展開版本'],
    ['screenshotExcerpt','選取文字時只截那一段','保留上下各兩行並漸隱，做成摘錄卡片'],
    ['screenshotFooter','加上 QR code 資訊卡','底部顯示貼文開頭、作者與日期，掃描 QR code 可開啟原文'],
  ]);
  {
    const fieldset=document.createElement('fieldset');
    fieldset.innerHTML='<legend>按下截圖後</legend><label class="option"><span><span>複製到剪貼簿</span><small>按住 Shift 再點改為下載</small></span><input type="radio" name="screenshotAction" data-key="screenshotAction" value="copy"></label><label class="option"><span>下載 PNG</span><input type="radio" name="screenshotAction" data-key="screenshotAction" value="download"></label><label class="option"><span>複製並下載</span><input type="radio" name="screenshotAction" data-key="screenshotAction" value="both"></label>';
    $('#media-screenshot').append(fieldset);
  }
  toggles('#navigation', [['centerNav','垂直置中導覽'],['hideLogo','隱藏 X 標誌'],['hideUnread','隱藏導覽未讀徽章'],['hidePostButton','隱藏側邊發文按鈕']]);
  for (const [key, title] of NAV) {
    const label = document.createElement('label'); label.className = 'nav-choice';
    const text = document.createElement('span'); text.textContent = title;
    const input = document.createElement('input'); input.type='checkbox'; input.dataset.nav = key;
    input.setAttribute('aria-label',`顯示${title}`);
    // The settings entry lives in the More menu, so More itself can never be hidden.
    if(key==='more'){input.disabled=true;label.title='X 極簡的設定入口在「更多」選單裡，所以一直顯示';}
    const icon = document.createElement('span');icon.className='nav-icon';
    icon.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`;
    label.append(input,icon,text); $('#nav-options').append(label);
  }
  // Only how X looks: filters, downloads, screenshots and other features keep their state.
  const NATIVE_LOOK={showBackground:false,floatingSidebars:false,autoCollapseNav:false,navLabels:'always',timelineMode:'solid',sidebarMode:'solid',magneticCursor:false,hideNativeCursor:false,
    width:600,centerTimeline:false,navAlignLeft:false,rightAlignSidebar:false,centerNav:false,removeBorders:false,removePostBorders:false,transparentSearch:false,systemFont:false};
  for(const [id,patch] of [['preset-reading',{centerTimeline:true,hideSidebar:true}],['preset-low',{timelineMode:'solid',sidebarMode:'solid',magneticCursor:false}],['preset-native',NATIVE_LOOK]]){
    const button=$('#'+id),name=button.querySelector('span>span').textContent,undo=$('#preset-undo');
    button.addEventListener('click',event=>{
      if(!event.isTrusted)return;
      const changed=Object.keys(patch).filter(key=>settings[key]!==patch[key]);
      if(!changed.length){status(`目前設定已符合「${name}」。`);return;}
      const previous=Object.fromEntries(changed.map(key=>[key,settings[key]]));
      if(!commit({...settings,...patch}))return;
      status(`已套用「${name}」。`);
      undo.hidden=false;undo.textContent=`復原「${name}」`;
      undo.onclick=event=>{
        if(!event.isTrusted)return;
        const next={...settings};
        for(const key of changed)if(settings[key]===patch[key])next[key]=previous[key];
        if(!commit(next))return;
        undo.hidden=true;button.focus();status(`已復原「${name}」。`);
      };
    });
  }
  // One page at a time, like X's settings: a search result opens its full page.
  const tocSections=[...shadow.querySelectorAll('section[data-toc]:not([data-sub])')];
  const narrowSettings=matchMedia('(max-width:640px)');
  // Windows "Transparency effects" off and macOS "Reduce transparency" both report this; the glass then falls back to solid.
  const systemReducedTransparency=matchMedia('(prefers-reduced-transparency: reduce)');
  systemReducedTransparency.addEventListener?.('change',()=>{refresh();if(dialog.open)syncUI();});
  let currentSection=tocSections[0],subSection=null,settingsView='detail';
  const tocButtons=tocSections.map(section=>{
    const item=document.createElement('li'),button=document.createElement('button');
    if(section.hasAttribute('data-divider'))item.dataset.divider='';
    button.type='button';
    button.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${section.dataset.icon}"/></svg><span></span><svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
    const label=button.querySelector('span');label.textContent=section.dataset.toc;
    // A one-line list of what the page holds, so a setting can be found without opening each page.
    if(section.dataset.summary){const summary=document.createElement('small');summary.textContent=section.dataset.summary;label.append(summary);}
    button.addEventListener('click',()=>showSection(section));
    item.append(button);$('#toc-list').append(item);return button;
  });
  function searchTarget(item){
    if(item.matches('h2'))return $('#panel-title');
    if(item.matches('h3:not([tabindex])')){
      do{item=item.nextElementSibling;}while(item?.matches('.note'));
      if(!item)return null;
    }
    if(item.matches('legend'))item=item.parentElement.querySelector('input:checked')||item.parentElement;
    const control=item.control||item.querySelector('input,button,textarea')||item;
    const hidden=control.closest('[hidden]');
    if(hidden){
      if(hidden.id==='liquid-options')return $('[name="timelineMode"][value="liquid"]');
      if(hidden.id==='sidebar-liquid-options')return $('[name="sidebarMode"][value="liquid"]');
      if(hidden.hasAttribute('data-glass'))return $('[name="timelineMode"][value="glass"]');
      if(hidden.hasAttribute('data-sidebar-glass'))return $('[name="sidebarMode"][value="glass"]');
      if(hidden.dataset.syncProvider)return $(`[name="sync-provider"][value="${hidden.dataset.syncProvider}"]`);
      return null;
    }
    if(control.dataset.key==='hideNativeCursor'&&!settings.magneticCursor)return $('[data-key="magneticCursor"]');
    if(!control.disabled)return control;
    if(control.dataset.key==='hideNativeCopyLink')return $('[data-key="fixupCopy"]');
    if(control.id==='video-volume')return $(settings.enabled?'[data-key="rememberVideoVolume"]':'[data-key="enabled"]');
    if(control.id==='clear-image')return $('#pick-image');
    if(control.id.startsWith('sync-'))return $('#sync-save');
    return null;
  }
  // Capture static labels before any saved values, sync messages or download history enter the form.
  // 快速設定 repeats rows that live on other pages; search points at their home page instead.
  const searchItems=[...shadow.querySelectorAll('section:not([data-sub]) h2,section :is(h3,legend,label,button)')].filter(item=>!item.closest('[data-overview]')||item.matches('[id^="preset-"]')).map(item=>{
    const section=item.closest('section'),heading=item.matches('h2');
    const title=item.querySelector(':scope > span > span')?.textContent||(item.matches('.field')?item.firstChild:item).textContent.trim();
    const button=document.createElement('button');
    button.type='button';button.className='link-row';
    const label=document.createElement('span');label.textContent=title;
    if(!heading){
      const context=document.createElement('small');
      context.textContent=[section.dataset.toc,item.closest('label.option')?.parentElement.querySelector('legend')?.textContent].filter(Boolean).join(' › ');
      label.append(context);
    }
    button.append(label);$('#search-results').append(button);
    button.addEventListener('click',()=>{
      const target=searchTarget(item);
      if(section.hasAttribute('data-sub')){showSubSection(section,$('#history-open'));target?.focus();}
      else showSection(section,target);
    });
    const control=item.control||item;
    const detail=control.id==='sync-url'?Object.values(SYNC_URL_LABEL).join(' '):item.querySelector('small')?.textContent;
    const text=[title,detail,control.dataset.key,control.id].join(' ').toLowerCase();
    return {button,item,title,text};
  });
  const PX_KEYS=['blur','sidebarBlur','width','navRadius','sidebarRadius','timelineRadius','floatingRadius','itemRadius'];
  const searchAliases=new Map([['ads','廣告'],['sync','同步'],['cursor','游標'],['download','下載'],['screenshot','截圖'],['glass','材質'],['blur','模糊'],['background','背景'],['nav','導覽'],['font','字體'],['time','時間'],['volume','音量'],['filter','隱藏'],['mute','關鍵字'],['backup','備份'],['css','CSS'],['grok','Grok'],['tab','分頁'],['sort','排序'],['qr','QR'],['radius','圓角'],['experimental','實驗性'],['beta','實驗性'],['star','Star'],['github','GitHub'],['native','原始'],['original','原始'],['floating','懸浮'],['corner','圓角'],['rounded','圓角'],['animation','動畫'],['transition','轉場'],['lazy','延遲'],['decode','解碼'],['contain','隔離'],['visibility','略過']]);
  function renderPanel(){
    const raw=$('#search').value.trim(),query=raw.toLowerCase(),form=$('form');
    form.toggleAttribute('data-search',!!query);
    let matches=0;
    const alias=searchAliases.get(query);
    if(query)for(const {button,item,title,text} of searchItems){
      button.hidden=!(text.includes(query)||alias&&title.includes(alias))||!searchTarget(item);
      if(!button.hidden)matches++;
    }
    $('#search-empty').hidden=!query||matches>0;
    $('#search-empty').textContent=`找不到符合「${raw}」的設定。`;
    const shown=subSection||currentSection;
    for(const section of form.querySelectorAll('section'))section.toggleAttribute('data-current',section===shown);
    tocButtons.forEach((button,i)=>button.setAttribute('aria-current',!query&&tocSections[i]===currentSection?'page':'false'));
    $('#panel-title').textContent=query?'搜尋結果':shown.dataset.toc;
    dialog.dataset.view=query?'search':settingsView;
    $('#back').hidden=!!query;
    $('#back').setAttribute('aria-label',subSection?'返回':'返回設定分類');
  }
  function showSection(section,target=$('#panel-title')){
    currentSection=section;subSection=null;settingsView=target?.dataset.key==='enabled'&&narrowSettings.matches?'list':'detail';
    if($('#search').value){$('#search').value='';}
    renderPanel();$('form').scrollTop=0;
    (target||$('#panel-title')).focus();
  }
  function showSubSection(section,from){
    // Opening a sub-page from search results leaves search and lands in that page's category.
    if($('#search').value){$('#search').value='';currentSection=tocSections.find(page=>page.contains(from))||currentSection;settingsView='detail';}
    subSection=section;subSection.returnFocus=from;renderPanel();$('form').scrollTop=0;$('#back').focus();
  }
  $('#back').addEventListener('click',()=>{
    if(subSection){const focus=subSection.returnFocus;subSection=null;renderPanel();focus?.focus();return;}
    settingsView='list';renderPanel();tocButtons[tocSections.indexOf(currentSection)]?.focus();
  });
  $('#history-open').addEventListener('click',event=>showSubSection($('#history-page'),event.currentTarget));
  $('#search').addEventListener('input',()=>{renderPanel();$('form').scrollTop=0;});
  $('#search').addEventListener('keydown',event=>{
    if(event.isComposing||!$('#search').value.trim())return;
    const first=$('#search-results button:not([hidden])');
    if(event.key==='Enter'){event.preventDefault();first?.click();}
    if(event.key==='ArrowDown'){event.preventDefault();first?.focus();}
  });
  narrowSettings.addEventListener?.('change',renderPanel);
  renderPanel();

  function status(message, error=false) {
    $('#status').textContent = message;
    $('#status').style.color = error ? 'var(--xm-error,#c93030)' : '';
  }
  function syncUI() {
    for (const input of shadow.querySelectorAll('[data-key]')) {
      const value = settings[input.dataset.key];
      if (input.type === 'checkbox') input.checked = value;
      else if (input.type === 'radio') input.checked = String(value) === input.value;
      else if (input !== shadow.activeElement) input.value = value;
      if (input.type === 'range') input.nextElementSibling.textContent = `${value}${PX_KEYS.includes(input.dataset.key) ? ' px' : '%'}`;
    }
    for (const input of shadow.querySelectorAll('[data-nav]')) input.checked = !settings.navHidden.includes(input.dataset.nav);
    syncFilterUI();
    $('#experimental-empty').hidden=!!$('#experimental-options').children.length;
    $('#star-prompt').checked=!!starPrompt?.visible();
    syncVideoVolume();syncDownloadHistoryUI();syncConnectionUI();
    if ($('#image-url') !== shadow.activeElement) $('#image-url').value = settings.background.startsWith('https:') ? settings.background : '';
    $('#image-state').textContent = !settings.background ? '目前未設定背景圖片' : settings.background.startsWith('data:') ? '已儲存本機背景圖片' : '已設定網址背景圖片';
    const glass = settings.timelineMode === 'glass' || !!settings.background;
    for (const row of shadow.querySelectorAll('[data-glass]')) row.hidden = !glass;
    $('#image-thumb').style.backgroundImage = settings.background ? `url(${JSON.stringify(settings.background)})` : 'none';
    $('#clear-image').disabled = !settings.background;
    const preview = $('#preview');
    preview.style.backgroundImage = settings.background ? `url(${JSON.stringify(settings.background)})` : 'none';
    const shade=Math.round(255*(1-settings.backgroundDim/100));
    preview.style.backgroundColor = settings.background ? `rgb(${shade} ${shade} ${shade})` : 'var(--xm-hover)';
    $('#liquid-options').hidden=settings.timelineMode!=='liquid';
    $('#sidebar-liquid-options').hidden=settings.sidebarMode!=='liquid';
    for(const row of shadow.querySelectorAll('[data-sidebar-glass]'))row.hidden=settings.sidebarMode==='solid';
    $('[data-key="hideNativeCopyLink"]').disabled=!settings.fixupCopy;
    syncPendingCSSUI();
    const reducedTransparency=systemReducedTransparency.matches,honorReduced=reducedTransparency&&!settings.ignoreReducedTransparency;
    $('#reduced-transparency-row').hidden=!reducedTransparency;
    $('#timeline-reduced-note').hidden=!honorReduced||settings.timelineMode==='solid'||!settings.background;
    if($('#download-template-preview'))$('#download-template-preview').textContent=`預覽：${downloadFilenamePreview(settings.downloadFilenameTemplate)}`;
    const timelineGlass=settings.timelineMode!=='solid'&&!honorReduced;
    preview.querySelector('article').style.cssText = `background:rgb(var(--xm-rgb) / ${timelineGlass ? settings.opacity/100 : 1});backdrop-filter:blur(${timelineGlass ? settings.blur : 0}px);-webkit-backdrop-filter:blur(${timelineGlass ? settings.blur : 0}px)`;
    renderPanel();
  }
  function commit(next,retryEffect='',track=true) {
    const clean = normalize(next);
    try { GM_setValue(KEY, clean); }
    catch (error) { status(`儲存失敗：${error.message || '請檢查 Tampermonkey storage 可用空間。'}`, true); syncUI(); return false; }
    if(track)markSyncFields(settings,clean);
    const resetLiquid=retryEffect==='timeline'||clean.liquidTier!==settings.liquidTier||(clean.timelineMode==='liquid'&&settings.timelineMode!=='liquid');
    const resetSidebar=retryEffect==='sidebar'||clean.sidebarTier!==settings.sidebarTier||(clean.sidebarMode==='liquid'&&settings.sidebarMode!=='liquid');
    settings = clean; storageError = '';if(resetLiquid)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply(); refresh(); updateVideoAudio();syncUI();if(track)syncController?.changed();status('已儲存至 Tampermonkey');return true;
  }
  // Motion Prompt #049 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#049
  // Motion Prompt #049-072 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#049
  let settingsAnimation=null;
  function animateSettings(open){
    settingsAnimation?.cancel();dialog.toggleAttribute('data-closing',!open);
    if(typeof dialog.animate!=='function'||typeof matchMedia!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches){if(!open)dialog.close();updateInterfaceGlass();return;}
    const frames=Array.from({length:33},(_,i)=>{const t=i/32,out=1-(1-t)**3,inside=t<.5?4*t**3:1-(-2*t+2)**3/2,a=open?out:1-inside;return {offset:t,opacity:a,transform:`scale(${.9+.1*a})`};});
    const animation=dialog.animate(frames,{duration:open?320:280,easing:'linear'});settingsAnimation=animation;
    animation.finished.then(()=>{if(settingsAnimation===animation){settingsAnimation=null;if(!open){dialog.close();dialog.removeAttribute('data-closing');}updateInterfaceGlass();}}).catch(()=>{});
  }
  function closeSettings(){if(dialog.open&&!dialog.hasAttribute('data-closing')){$('#sync-key').value='';$('#sync-password').value='';animateSettings(false);}}
  function openSettings() { if (!dialog.open){$('#search').value='';subSection=null;settingsView=narrowSettings.matches?'list':'detail';} syncUI(); if (!dialog.open){dialog.showModal();animateSettings(true);updateInterfaceGlass();} status(storageError || '一般設定會立即儲存，連線資料需另外儲存。', !!storageError); }
  $('#launcher').addEventListener('click', openSettings);
  for (const id of ['close','toc-close']) $(`#${id}`).addEventListener('click', closeSettings);
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r=dialog.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) closeSettings(); } });
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeSettings();});
  // X cancels Escape at document level, suppressing the native search clear and dialog cancel.
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});
  shadow.querySelector('form').addEventListener('submit', event => event.preventDefault());
  shadow.addEventListener('change', event => {
    // Only real user input may change saved settings.
    if (!event.isTrusted) return;
    const input = event.target;
    if (input.id === 'star-prompt') { starPrompt?.setVisible(input.checked); status(input.checked ? '已開啟 Star 提示，會出現在右下角。' : '已關閉 Star 提示。'); return; }
    if (input.dataset.key) commit({...settings,[input.dataset.key]:input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value,...input.dataset.key==='liquidTier'?{liquidLite:input.value==='lite'}:input.dataset.key==='sidebarTier'?{sidebarLite:input.value==='lite'}:{}});
    if (input.dataset.nav) commit({...settings,navHidden:[...shadow.querySelectorAll('[data-nav]:not(:checked)')].map(i=>i.dataset.nav)});
  });
  shadow.addEventListener('input', event => {
    if (event.target.type === 'range') {
      const input=event.target, value=Number(input.value);
      input.nextElementSibling.textContent=`${value}${PX_KEYS.includes(input.dataset.key)?' px':'%'}`;
    }
  });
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
    if(path.includes(host))return;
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
    if (value && !valid) { status('請使用 HTTPS 圖片網址，或選擇 PNG、JPEG、WebP、GIF、AVIF 圖片。',true); return; }
    if (!valid) { commit({...settings,background:''}); return; }
    status('正在載入圖片…');
    try {
      await new Promise((resolve,reject) => {
        const image = new Image();
        image.referrerPolicy='no-referrer';
        const timeout=setTimeout(()=>{image.src='';reject(new Error('圖片載入逾時，請檢查網址與連線。'));},15000);
        image.onload=()=>{clearTimeout(timeout);resolve();};
        image.onerror=()=>{clearTimeout(timeout);reject(new Error('圖片載入失敗，請確認網址可直接顯示圖片。'));};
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
    if(!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)||file.size>MAX_IMAGE){status('請選擇 6 MiB 以下的 PNG、JPEG、WebP、GIF 或 AVIF 圖片。',true);return;}
    try { const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('讀取圖片失敗。'));reader.readAsDataURL(file);});await setImage(data); }
    catch(error){status(error.message,true);}
  });
  $('#history-more').addEventListener('click',()=>{historyLimit+=50;syncDownloadHistoryUI();});
  $('#export').addEventListener('click',()=>{
    const blob=new Blob([JSON.stringify({format:'x-minimal',version:1,settings,videoVolume,downloadHistory},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='x-minimal-settings.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('已匯出設定、背景與下載紀錄。');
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
      imageRequest++;if(commit(data.settings)){if(data.videoVolume!==undefined)saveVideoVolume(data.videoVolume);if(history)saveDownloadHistory(restoredDownloadHistory(history));}
    }catch(error){status(`匯入失敗：${error.message}`,true);}
  });
  $('#reset').addEventListener('click',()=>{if(confirm(`將所有 X 極簡設定恢復預設，並移除已儲存的背景圖片與影片音量？${syncConfig.auto?'\n\n已開啟自動同步，其他裝置也會一併恢復預設。':''}\n\n下載紀錄與同步連線不受影響。`)){imageRequest++;if(commit(DEFAULTS))saveVideoVolume(null);}});

  function apply() {
    compileKeywords(settings.mutedKeywords);
    root.dataset.xmEnabled=String(settings.enabled);
    root.dataset.xmHome=String(location.pathname==='/home'||location.pathname==='/');
    for(const [key,value] of Object.entries(settings)) if(typeof value==='boolean') root.setAttribute(`data-xm-${key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}`,String(value));
    root.dataset.xmLabels=settings.navLabels;
    host.dataset.labels=settings.enabled?settings.navLabels:'always';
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
    customStyle.textContent=settings.enabled?settings.customCSS:'';
  }

  const ENABLED='html[data-xm-enabled="true"]';
  // The system asks for less transparency; the user can still keep the glass they picked (ignoreReducedTransparency).
  // The floating rails: the glass cards around the side navigation and the right column, and the navigation's own sizing.
  const RAIL=`${ENABLED}[data-xm-floating-sidebars="true"]`;
  const REDUCED=`${ENABLED}:not([data-xm-ignore-reduced-transparency="true"])`;
  // Direct X-markup selectors live in a removable pre-paint stylesheet so Blink drops their :has() invalidation once JS marks data-xm-*.
  const prePrimary=(extra='')=>`${ENABLED}[data-xm-image="true"][data-xm-home="true"]${extra} [data-testid="primaryColumn"]`;
  const PRE_COMPOSER=`${ENABLED}[data-xm-image="true"][data-xm-home="true"]`;
  const HOME_COMPOSER_PRE='[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]),[data-testid="primaryColumn"] > div[aria-label] > div:has(> div:empty + div > div[dir]):has(button[disabled][tabindex="-1"]):not(:has(article,[role="dialog"],[role="tablist"],[data-testid="cellInnerDiv"]))';
  const HOME_COMPOSER_NEW_PRE='main :is(.bg-primary,[class~="bg-primary/80"]):has(:is([data-testid="tweetTextarea_0"],textarea[aria-multiline="true"]))';
  const COMPOSER_TOOLBAR_PRE='[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>[data-testid="toolBar"]),[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>div>[data-testid="toolBar"]),[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>div>div>[data-testid="toolBar"])';
  preStyle.textContent=`
    ${prePrimary()}{background-color:rgb(var(--xm-rgb))!important}
    ${prePrimary('[data-xm-mode="glass"]')}{background-color:rgb(var(--xm-rgb) / var(--xm-opacity))!important;backdrop-filter:blur(var(--xm-blur));-webkit-backdrop-filter:blur(var(--xm-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"][data-xm-home="true"][data-xm-mode="glass"] [data-testid="primaryColumn"]{background-color:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${prePrimary('[data-xm-mode="glass"]')}{background-color:rgb(var(--xm-rgb))!important}}
    ${prePrimary('[data-xm-mode="liquid"]')}{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${PRE_COMPOSER}:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is(${HOME_COMPOSER_PRE},${HOME_COMPOSER_NEW_PRE},${COMPOSER_TOOLBAR_PRE}){background-color:transparent!important}
    ${PRE_COMPOSER}:is([data-xm-mode="glass"],[data-xm-mode="liquid"]):not([data-xm-sidebar-mode="solid"]) :is(${HOME_COMPOSER_PRE},${HOME_COMPOSER_NEW_PRE}):not([data-xm-ui-glass]){backdrop-filter:blur(var(--xm-sidebar-blur));-webkit-backdrop-filter:blur(var(--xm-sidebar-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"][data-xm-home="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]):not([data-xm-sidebar-mode="solid"]) :is(${HOME_COMPOSER_PRE},${HOME_COMPOSER_NEW_PRE}):not([data-xm-ui-glass]){backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    ${ENABLED} [data-testid="primaryColumn"] div:has(>[data-testid="inlinePrompt"]){background-color:transparent!important}
  `;
  const rules=(key,selector,body='display:none!important')=>`${selector.split(',').map(part=>`${ENABLED}[data-xm-${key}="true"] ${part.trim()}`).join(',')}{${body}}`;
  style.textContent=`
    [data-xm-menu-launcher]{cursor:pointer}[data-xm-menu-launcher]:is(:hover,:focus-visible,[data-highlighted]){background-color:color-mix(in srgb,currentColor 10%,transparent)}[data-xm-menu-launcher]:focus-visible{outline:2px solid #1d9bf0;outline-offset:-2px}
    .xm-media-download{position:relative;display:inline-flex;align-items:center;justify-content:center;align-self:center;flex:none;min-width:36px;height:36px;padding:0;border:0;border-radius:999px;background:transparent;font:inherit;cursor:pointer;vertical-align:middle}
    ${ENABLED} [data-xm-spread-actions]:has(> :is([data-xm-download],[data-xm-screenshot])){justify-content:space-between!important;gap:0!important}
    ${ENABLED} [data-xm-spread-actions]:has(> :is([data-xm-download],[data-xm-screenshot])) > *{flex:0 0 auto!important;margin-inline:0!important}
    ${ENABLED} [data-xm-spread-actions]:has(> :is([data-xm-download],[data-xm-screenshot])) > [data-xm-actions-tail]{display:contents!important}
    .xm-media-download:not([data-xm-native-action]){color:var(--xm-action-muted,var(--xm-reading-muted,var(--xm-muted,#536471)))}.xm-media-download:not([data-xm-native-action]):hover{background:rgb(29 155 240 / .1);color:#1d9bf0}.xm-media-download:not([data-xm-native-action]):focus-visible{outline:2px solid currentColor;outline-offset:2px}.xm-media-download:disabled{cursor:progress;opacity:.65}.xm-media-download svg{width:18.75px;height:18.75px;flex:none}.xm-media-result{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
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
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-shell],${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-shell]{width:100%!important;max-width:var(--xm-center-max)!important;margin-inline:auto!important}
    @media(min-width:700px){${ENABLED}[data-xm-center-timeline="true"] [data-xm-shell]{grid-template-columns:auto minmax(0,1fr)!important}}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="new-grid"]{box-sizing:border-box!important;grid-template-columns:minmax(0,1fr) var(--xm-side-width)!important;padding-inline-start:var(--xm-center-pad-start)!important;padding-inline-end:var(--xm-center-pad-end)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-header]{flex:0 0 var(--xm-nav-width)!important;width:var(--xm-nav-width)!important;min-width:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="old-main"]{box-sizing:border-box!important;flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:none!important;align-items:stretch!important;padding-inline-start:var(--xm-center-pad-start)!important;padding-inline-end:var(--xm-center-pad-end)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="old-main"] [data-xm-path]:not([data-xm-old-columns]){box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:none!important}
    ${ENABLED} [data-xm-column-wrap]{width:100%!important;max-width:var(--xm-width)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]{display:flex!important;width:100%!important;min-width:0!important;max-width:none!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]>[data-xm-primary]{box-sizing:border-box!important;flex:1 1 0!important;width:0!important;margin-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]>[data-xm-sidebar]{flex-shrink:0!important}
    ${ENABLED}[data-xm-image="true"] [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important}
    ${ENABLED}[data-xm-image="true"][data-xm-mode="glass"] [data-xm-primary]{background-color:rgb(var(--xm-rgb) / var(--xm-opacity))!important;backdrop-filter:blur(var(--xm-blur));-webkit-backdrop-filter:blur(var(--xm-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"][data-xm-mode="glass"] [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${ENABLED}[data-xm-image="true"][data-xm-mode="glass"] [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important}}
    ${ENABLED}[data-xm-image="true"][data-xm-mode="liquid"] [data-xm-primary]{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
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
    ${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface]):is([data-xm-rail-renderer="webgl"],[data-xm-rail-renderer="blur"],[data-xm-rail-renderer="solid"])::before{background:linear-gradient(145deg,rgb(255 255 255 / .12),transparent 45%,rgb(0 0 0 / .025))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} [data-xm-nav-panel]{--xm-rail-rgb:var(--xm-nav-rgb);--xm-rail-text:var(--xm-nav-text);--xm-rail-opacity:var(--xm-nav-opacity);color:var(--xm-nav-text)!important;--x-fg-primary:var(--xm-nav-text);--x-fg-secondary:var(--xm-nav-muted);--x-fg-tertiary:var(--xm-nav-muted);--x-btn-ghost-hover:var(--xm-nav-hover)}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]),${RAIL} [data-xm-nav] svg,${RAIL} [data-xm-nav-label],${RAIL} [data-xm-nav-label] *,${RAIL} [data-xm-nav-panel] [data-xm-logo] svg{color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo]{box-sizing:border-box;display:flex;align-items:center;justify-content:center;align-self:flex-start;flex:0 0 40px;width:40px!important;height:40px!important;min-width:40px;min-height:40px;margin-inline:16px 0!important;margin-block:16px!important;padding:8px!important;border:0!important;border-radius:var(--xm-item-radius,12px)!important;background:transparent!important;color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo] svg{display:block;width:24px!important;height:24px!important;flex:none}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo]:hover{background:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav-panel] div:has(>h1>[data-xm-logo]){align-self:flex-start!important;padding-block:0!important}
    ${RAIL} [data-xm-nav-panel]>:has([data-xm-logo]){background:transparent!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]),${RAIL} [data-xm-nav] :is(a,button,[role="button"]):is(:hover,:focus-visible,[aria-current="page"]){background:transparent!important;border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-nav]{padding-inline:0!important;width:256px!important;min-width:256px!important;align-self:flex-start!important}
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
    ${RAIL} [data-xm-sidebar-surface] [data-xm-search]{box-sizing:border-box!important;width:calc(100% - 32px)!important;min-width:0!important;max-width:calc(100% - 32px)!important;margin-inline:16px!important;margin-bottom:8px!important}
    ${RAIL} [data-xm-sidebar-surface]>footer{margin:0!important;padding:16px 16px 0!important}
    ${RAIL} [data-xm-sidebar] [data-xm-search]{border-color:transparent!important}
    ${RAIL} [data-xm-sidebar] [data-xm-rail-color="primary"]{color:var(--xm-rail-text)!important}
    ${RAIL} [data-xm-sidebar] [data-xm-rail-color="secondary"]{color:var(--xm-rail-muted)!important}
    ${RAIL} [data-xm-sidebar] [data-xm-search] input{color:var(--xm-rail-text)}
    ${RAIL} [data-xm-sidebar] :is([role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]){color:var(--xm-text);--x-fg-primary:var(--xm-text);--x-fg-secondary:var(--xm-muted);--x-fg-tertiary:var(--xm-muted);--xm-rail-text:var(--xm-text);--xm-rail-muted:var(--xm-muted)}
    ${ENABLED}[data-xm-nav-align-left="true"] [data-xm-edge-nav],${ENABLED}[data-xm-right-align-sidebar="true"] [data-xm-edge-sidebar]{translate:var(--xm-edge-x,0px) 0}
    ${ENABLED}[data-xm-nav-align-left="true"] header[role="banner"]:has([data-xm-edge-nav]){overflow:visible!important}
    ${ENABLED}[data-xm-nav-align-left="true"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){overflow-x:visible!important}
    ${ENABLED}:is([data-xm-nav-align-left="true"],[data-xm-right-align-sidebar="true"]) [data-xm-shell]{overflow-x:visible!important}
    ${ENABLED} [data-xm-primary] [id^="urt:"]{max-width:100%!important;--x-timeline-max-width:var(--xm-width)}
    ${rules('hide-sidebar','[data-xm-sidebar]')}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar]{display:block!important;position:fixed!important;inset:0 24px auto auto!important;z-index:3!important;width:var(--xm-floating-search-width,350px)!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;translate:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :not([data-xm-search-box],[data-xm-search-box] *,[data-xm-search-ancestor]){display:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search-ancestor],[data-xm-search-box]){width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;translate:none!important;overflow:visible!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search-ancestor]{position:static!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search-ancestor],[data-xm-search-box])::before{display:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search-box]{padding-block:8px!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search]{width:100%!important;max-width:none!important;margin:0!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search][data-xm-ui-glass] :is([data-xm-search-fill],[data-slot="xds-combobox-input-group"]),[data-xm-search-fill][data-xm-ui-glass]){background-color:transparent!important}
    ${rules('remove-borders','[data-xm-primary]','border-left:0!important;border-right:0!important')}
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
    ${rules('hide-view-count','[data-xm-primary] a[href$="/analytics"],a[href*="/status/"][href$="/analytics"]')}
    ${rules('hide-reply-count','[data-engagement-action="reply"] .x-animated-count-visual,[data-testid="reply"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-repost-count','[data-engagement-action="retweet"] .x-animated-count-visual,[data-testid="retweet"] [data-testid="app-text-transition-container"],[data-testid="unretweet"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-like-count','[data-engagement-action="like"] .x-animated-count-visual,[data-testid="like"] [data-testid="app-text-transition-container"],[data-testid="unlike"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-follow-count','[data-xm-follow-count]')}
    ${rules('hide-logo','[data-xm-logo]')}
    ${rules('hide-unread','[data-xm-nav] [aria-live],[data-xm-nav] [data-testid="icon-badge"],[data-xm-nav] [aria-hidden="true"]>[class~="pointer-events-none"][class~="absolute"]')}
    ${rules('hide-grok','[data-testid="GrokDrawer"],[data-testid="GrokDrawerHeader"],[data-xm-grok]')}
    ${rules('hide-chat-drawer','[data-testid="DMDrawer"],[data-testid="chat-drawer-root"],[data-testid="xchatEmbedDrawer"],[data-xm-chat-dock]')}
    ${rules('hide-search','[data-xm-sidebar] [data-xm-search],[data-xm-sidebar] [data-xm-search-host]')}
    ${rules('transparent-search','[data-xm-search], [data-xm-search-fill], [data-xm-search] [data-slot="xds-combobox-input-group"]','background-color:transparent!important')}
    ${rules('hide-post-button','[data-xm-post-button],[data-xm-post-host]')}
    ${RAIL} [data-xm-post-host]{box-sizing:border-box!important;width:256px!important;min-width:0!important;margin:12px 0!important;padding:0!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]{--xm-post-icon:url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linejoin="round"><path d="m14 5 5 5M4 20l4-1L21 6a2.12 2.12 0 0 0-3-3L5 16z"/></svg>')}");box-sizing:border-box!important;display:flex;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:20px;width:232px!important;min-width:0!important;height:48px!important;min-height:48px!important;margin-inline:12px!important;padding:12px!important;border-radius:calc(var(--xm-item-radius,12px)*2)!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]::before{content:"";display:block;width:24px;height:24px;flex:0 0 24px;background:var(--xm-post-ink,currentColor);mask:var(--xm-post-icon) center/contain no-repeat;-webkit-mask:var(--xm-post-icon) center/contain no-repeat}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]>:is(div,span){flex:none!important;min-width:0!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;justify-content:flex-start!important;text-align:start!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button] svg{display:none!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-icon-only="true"]::after{content:attr(aria-label);color:var(--xm-post-ink,currentColor);font-size:20px;line-height:24px;white-space:nowrap}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="false"] [data-xm-nav-panel] [data-xm-post-button]{width:48px!important}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="false"] [data-xm-nav-panel] [data-xm-post-button]>*{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="false"] [data-xm-nav-panel] [data-xm-post-button]::after{display:none}
    ${rules('system-font','body,body button,body input,body textarea','font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important')}
    ${ENABLED} [data-xm-nav-hidden="true"]{display:none!important}
    ${ENABLED} [data-xm-tabbar]>:has([data-xm-nav-hidden="true"]):not(:has([data-xm-nav-hidden="false"])){display:none!important}
    ${ENABLED} [data-xm-tabbar] [data-xm-nav-label]{display:none!important}
    :where(${RAIL} [data-xm-nav-rail]){position:relative}
    /* Motion Prompt #050 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#050 */
    /* Drawer timing adapted to a width reveal so the icon rail stays in place. */
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]{transition:width 350ms linear(0.000000,0.000122,0.000977,0.003296,0.007812,0.015259,0.026367,0.041870,0.062500,0.088989,0.122070,0.162476,0.210938,0.268188,0.334961,0.411987,0.500000,0.588013,0.665039,0.731812,0.789062,0.837524,0.877930,0.911011,0.937500,0.958130,0.973633,0.984741,0.992188,0.996704,0.999023,0.999878,1.000000)}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="true"] [data-xm-nav-panel]{transition:width 380ms cubic-bezier(.333333,1,.666667,1)}
    ${RAIL}[data-xm-nav-compact="true"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){--x-nav-open:0!important}
    ${RAIL}[data-xm-nav-compact="false"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){--x-nav-open:1!important}
    ${RAIL} [data-xm-nav-panel]>div:has([data-xm-nav]){box-sizing:border-box!important;width:256px!important;min-width:256px!important;max-width:256px!important;overflow-x:clip!important;padding-inline:0!important}
    ${RAIL} [data-xm-account-host]{width:100%!important;min-width:0!important;margin:0!important;flex-shrink:0}
    ${RAIL} [data-xm-account-wrap]{box-sizing:border-box;width:100%;margin-top:auto;padding:8px 16px 16px!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-account]{box-sizing:border-box;display:flex!important;align-items:center!important;width:100%;height:48px!important;min-height:0!important;padding:4px!important;border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-account-avatar]{width:32px!important;height:32px!important;flex-shrink:0}
    ${RAIL} [data-xm-account-avatar] img{width:100%;height:100%}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="false"] [data-xm-nav-account]{height:48px!important;width:40px!important}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="false"] [data-xm-account-detail]{display:none!important}
    @media(prefers-reduced-motion:reduce){${RAIL} [data-xm-nav-panel]{transition:none!important}}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-rail]{box-sizing:border-box!important;width:72px!important;min-width:72px!important;flex:0 0 72px!important;overflow:visible!important}
    ${RAIL}[data-xm-nav-compact="false"] [data-xm-nav-panel]{width:256px!important;--x-sidebar-expanded:1!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]{width:72px!important;--x-sidebar-expanded:0!important}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="true"] [data-xm-nav-panel]{width:256px!important;--x-sidebar-expanded:1!important}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="true"] [data-xm-nav-rail]{z-index:30}
    ${RAIL}[data-xm-nav-compact="true"][data-xm-nav-expanded="false"] [data-xm-nav-label]{display:none!important}
    ${ENABLED}[data-xm-labels="hidden"] [data-xm-nav-label],${ENABLED}[data-xm-labels="hover"] [data-xm-nav-label]{opacity:0!important}
    ${ENABLED}[data-xm-labels="hidden"] [data-xm-nav-label],${ENABLED}[data-xm-labels="hover"]:not([data-xm-nav-expanded="true"]) [data-xm-nav-label]{display:none!important}
    ${ENABLED}[data-xm-labels="hover"][data-xm-nav-expanded="true"] [data-xm-nav-label]{opacity:1!important}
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
    const label=`已隱藏一則貼文（符合「${match.label}」）`;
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
  let paths=new Set(),surfaces=new Set(),dividers=new Set(),headers=new Set(),homeTabs=new Set(),composers=new Set(),composerToolbars=new Set(),feeds=new Set(),columnWraps=new Set(),promptRoots=new Set(),promptBoxes=new Set();
  let suggestions=new Set(),groks=new Set(),chatDocks=new Set(),premiumUpsells=new Set(),navStacks=new Set();
  let searchHosts=new Set(),searchPaths=new Set(),searchLists=new Set(),searchSpacers=new Set(),searchBoxes=new Set(),searchAncestors=new Set();
  let pageGlasses=new Set(),utilityPaths=new Set();
  let markedPrimary=null,markedNav=null,markedSidebar=null,markedTabbar=null,markedNavPanel=null,markedSidebarSurface=null,hasEdgeAlign=false;
  const healthState=createHealthState();
  const stickyCache=new WeakMap(),postRowCache=new WeakMap(),sidebarPanels=new WeakMap(),navPanels=new WeakMap(),postInkCache=new WeakMap(),columnWrapCache=new WeakMap();
  let wallpaperSampleCache=null;
  let chatRoot=null,chatObserver=null,chatStyle=null,chatProbe=0;
  let lastRoute='',lastFullRefresh=0;
  let originalTitle='',cleanTitle='';
  let activeNav=null,activeNavPanel=null,navPointerInside=false,navHoverReady=false,navHoverTimer=0,navHeldByMenu=false;
  // Menus opened from the sidebar (More, the account switcher) render outside it, in X's layers.
  const NAV_MENU='#layers :is([role="menu"],[data-testid="Dropdown"],[data-testid="sheetDialog"],[data-testid="HoverCard"]:has([role="menuitem"])),[data-slot="xds-menu-content"]';
  const boundNavs=new WeakSet();
  // Without the floating rail, X lays the navigation out itself: it folds below 1265px and never opens on hover.
  function compactNavigation(){
    if(!settings.enabled)return false;
    if(!settings.floatingSidebars)return innerWidth<1265;
    return settings.navLabels!=='always'||settings.autoCollapseNav&&innerWidth<Math.max(1280,settings.width+256+(settings.hideSidebar?0:380));
  }
  function updateLauncherState(nav){
    // The sidebar stays expanded while a menu it opened is showing, and folds once that menu closes.
    if(navHeldByMenu&&!document.querySelector(NAV_MENU)){navHeldByMenu=false;navHoverReady=navPointerInside;}
    const compact=compactNavigation();
    const keyboard=!!nav?.querySelector(':focus-visible')||(shadow.activeElement===$('#launcher')&&$('#launcher').matches(':focus-visible'));
    const expanded=!compact||settings.floatingSidebars&&settings.navLabels!=='hidden'&&(navHoverReady||keyboard);
    root.dataset.xmNavCompact=String(compact);root.dataset.xmNavExpanded=String(expanded);
    host.dataset.labels=settings.enabled?(compact?(settings.navLabels==='hidden'?'hidden':'hover'):settings.navLabels):'always';
    host.toggleAttribute('data-nav-expanded',expanded);
  }
  function navigationPointer(inside){
    if(inside===navPointerInside)return;
    navPointerInside=inside;clearTimeout(navHoverTimer);navHoverTimer=0;
    if(!inside){
      if(navHoverReady&&document.querySelector(NAV_MENU)){navHeldByMenu=true;return;}
      navHoverReady=false;updateLauncherState(activeNav);schedule();return;
    }
    navHeldByMenu=false;
    if(root.dataset.xmNavExpanded==='true'&&settings.navLabels!=='hidden'){navHoverReady=true;updateLauncherState(activeNav);return;}
    navHoverTimer=setTimeout(()=>{navHoverTimer=0;if(navPointerInside&&settings.navLabels!=='hidden'){navHoverReady=true;updateLauncherState(activeNav);schedule();}},240);
  }
  function bindNavigation(nav){
    const panel=document.querySelector('[data-xm-nav-panel]')||nav;
    if(activeNavPanel!==panel){clearTimeout(navHoverTimer);navHoverTimer=0;navPointerInside=navHoverReady=false;}
    activeNav=nav;activeNavPanel=panel;
    for(const previous of document.querySelectorAll('[data-xm-nav-rail]'))if(previous!==panel?.parentElement)unmark(previous,'nav-rail');
    mark(panel?.parentElement,'nav-rail');
    for(const target of new Set([panel,nav]))if(target&&!boundNavs.has(target)){
      boundNavs.add(target);
      target.addEventListener('mouseenter',()=>navigationPointer(true));
      target.addEventListener('mouseleave',event=>{if(event.relatedTarget instanceof Node&&activeNavPanel?.contains(event.relatedTarget))return;navigationPointer(false);});
      for(const event of ['focusin','focusout'])target.addEventListener(event,()=>queueMicrotask(()=>{updateLauncherState(activeNav);schedule();}));
    }
    updateLauncherState(nav);
  }
  for(const event of ['focus','blur'])$('#launcher').addEventListener(event,()=>queueMicrotask(()=>updateLauncherState(activeNav)));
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
      const {row,label}=shareRow(native,'fixup-row','複製 FixupX 連結',async()=>{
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
      const {row,label}=shareRow(native,'mute-row','不看引用這則貼文的貼文',()=>{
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
    const w=innerWidth,h=innerHeight;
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
    const left=Math.max(0,Math.min(cw-1,Math.floor(rect.left*scale))),top=Math.max(0,Math.min(ch-1,Math.floor(rect.top*scale)));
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
      texts[0].data='介面設定';for(const text of texts.slice(1))text.data='';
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
    const reopen=dialog.open;
    if(reopen)dialog.close();
    target.append(host);host.dataset.placement=placement;
    if(reopen)dialog.showModal();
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
  function updateSidebarTheme(sidebar){
    let panel=null;
    if(sidebar){
      const cached=sidebarPanels.get(sidebar);
      if(cached&&cached.isConnected&&sidebar.contains(cached)&&!cached.closest('.lg-surface'))panel=cached;
      else{
        const native=[...sidebar.querySelectorAll('div,section')].filter(e=>!e.closest('.lg-surface'));
        panel=native.find(e=>['sticky','fixed'].includes(getComputedStyle(e).position))||native.find(e=>e.parentElement===sidebar)||null;
        if(panel)sidebarPanels.set(sidebar,panel);
      }
    }
    markedSidebarSurface=setSingleMark(markedSidebarSurface,panel,'sidebar-surface');
    if(!sidebar)return;
    const dark=darkRail(sidebar,'right');
    const vars={'--xm-rail-rgb':dark?'15 20 25':'255 255 255','--xm-rail-text':dark?'#eff3f4':'#0f1419','--xm-rail-muted':dark?'#b1b8bd':'#4e5962','--xm-rail-opacity':String(settings.sidebarOpacity/100)};
    for(const [key,value] of Object.entries(vars))if(sidebar.style.getPropertyValue(key)!==value)sidebar.style.setProperty(key,value);
    if(settings.enabled&&settings.hideSidebar)return;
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
  function alignSidebarEdges(primary,nav){
    const wantsAlign=settings.enabled&&(settings.navAlignLeft||settings.rightAlignSidebar);
    if(!wantsAlign&&!hasEdgeAlign)return false;
    const panel=nav?.closest('[data-xm-nav-panel]')||markedNavPanel||document.querySelector('[data-xm-nav-panel]');
    const sidebar=findSidebarAnchor(document,primary);
    let moved=false,anyActive=false;
    for(const [element,name,active,direction] of [[panel,'edge-nav',settings.enabled&&settings.navAlignLeft&&nav?.getClientRects().length,'left'],[sidebar,'edge-sidebar',settings.enabled&&settings.rightAlignSidebar,'right']]){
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
      const shift=direction==='left'?Math.min(0,previous-rect.left):Math.max(0,(document.documentElement.clientWidth||innerWidth)-rect.right+previous);
      const value=Math.round(shift*1000)/1000;
      if(value!==previous){element.style.setProperty('--xm-edge-x',`${value}px`);moved=true;}
    }
    hasEdgeAlign=anyActive;
    return moved;
  }
  function measureCentering(primary,nav){
    if(!primary||!settings.enabled||!settings.centerTimeline)return;
    const legacy=primary.tagName!=='MAIN';
    const main=primary.closest('main');
    const header=legacy?main?.parentElement?.querySelector(':scope > header[role="banner"]'):null;
    const sidebar=findSidebarAnchor(document,primary);
    const navBox=legacy?header?.firstElementChild:primary.parentElement?.parentElement?.firstElementChild;
    // Signed-out XDS still reserves the navigation track even without a primary <nav>.
    let navWidth=!legacy&&navBox?.hasAttribute('data-app-frame-nav')?navBox.getBoundingClientRect().width:
      nav?.getClientRects().length?navBox?.getBoundingClientRect().width||nav.getBoundingClientRect().width:0;
    if(navWidth&&header){const css=getComputedStyle(header);navWidth+=['paddingInlineStart','paddingInlineEnd','borderInlineStartWidth','borderInlineEndWidth'].reduce((sum,key)=>sum+(parseFloat(css[key])||0),0);}
    if(nav&&navWidth&&settings.floatingSidebars&&compactNavigation())navWidth=72;
    let sideWidth=0;
    if(sidebar&&!settings.hideSidebar&&getComputedStyle(sidebar).display!=='none'){
      const css=getComputedStyle(sidebar);
      sideWidth=legacy?sidebar.getBoundingClientRect().width+(parseFloat(css.marginInlineStart)||0)+(parseFloat(css.marginInlineEnd)||0)+(parseFloat(getComputedStyle(sidebar.parentElement).columnGap)||0):380;
    }
    const rail=Math.max(navWidth,sideWidth);
    const balanced=(document.documentElement.clientWidth||innerWidth)>=settings.width+2*rail||rail===0;
    const vars={'--xm-nav-width':navWidth,'--xm-side-width':sideWidth,'--xm-center-max':settings.width+(balanced?2*rail:navWidth+sideWidth),'--xm-center-pad-start':balanced?Math.max(0,sideWidth-navWidth):0,'--xm-center-pad-end':balanced?Math.max(0,navWidth-sideWidth):0};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==`${value}px`)root.style.setProperty(key,`${value}px`);
    if(legacy&&header){mark(main.parentElement,'old-shell');mark(header,'old-header');mark(primary.parentElement,'old-columns');}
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
    let row,divider;
    const cached=postRowCache.get(article);
    if(cached&&cached.primary===primary&&cached.row.isConnected&&(!cached.divider||cached.divider.isConnected)){
      row=cached.row;divider=cached.divider;
    }else{
      row=article.closest('[data-testid="cellInnerDiv"]')||article.closest('[data-href]')||article;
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
  const GROK_ICON_SEL='[data-icon*="grok"],use[href*="grok"],path[d^="M12.745 20.54"]';
  const GROK_CTRL_SEL='[data-testid="GrokButton"],[data-testid="grokButton"],[data-testid="grokImgGen"],button[aria-label*="Grok"],button[aria-label="Explain this post"],button[aria-label="解釋這則貼文"]';
  const GROK_LINKS='a[href="/i/grok"],a[href="/i/ai"],a[href^="https://x.com/i/grok"],a[href^="https://x.com/i/ai"],a[href^="https://twitter.com/i/grok"],a[href^="https://twitter.com/i/ai"]';
  const GROK_CELL_QUERY=`${GROK_ICON_SEL},${GROK_CTRL_SEL},${GROK_LINKS}`;
  const GROK_DOC_QUERY=`${GROK_ICON_SEL},${GROK_CTRL_SEL},article ${GROK_LINKS},[data-testid="tweet"] ${GROK_LINKS}`;
  function markGrok(scope,nav,into=null){
    if(!settings.enabled||!settings.hideGrok)return;
    const record=control=>{
      if(into){markControl(control,'grok',into);}
      else{const dock=control.closest('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]');const target=control.closest('[data-slot="xds-dock-panel"]')?control:dock||control;groks.add(target);mark(target,'grok');}
    };
    for(const node of scope.querySelectorAll(scope===document?GROK_DOC_QUERY:GROK_CELL_QUERY)){
      if(node.tagName==='A'){if(['/i/grok','/i/ai'].includes(xPath(node)))record(node);continue;}
      if(node.matches(GROK_CTRL_SEL)){if(!nav?.contains(node))record(node);continue;}
      const control=node.closest('button,a,[role="button"]');if(control&&!nav?.contains(control))record(control);
    }
  }
  let pendingCells=new Set(),cellFrame=0;
  // New timeline cells only need their own markers; the full refresh is for changes to the page layout.
  function queueCells(cells){
    for(const cell of cells)pendingCells.add(cell);
    if(cellFrame||!pendingCells.size)return;
    cellFrame=requestAnimationFrame(()=>{
      cellFrame=0;const cells=[...pendingCells];pendingCells.clear();
      if(location.pathname!==lastRoute){refresh();return;}
      refreshCells(cells);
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
    guard('cells:posts',()=>{for(const cell of cells)for(const article of cell.querySelectorAll('article'))posts.push(postRow(article,primary));});
    guard('cells:filters',()=>filterTimeline(primary,cells));
    for(const element of found){surfaces.add(element);mark(element,'surface');}
    for(const [row,divider,ad] of posts){
      mark(row,'post');if(divider){dividers.add(divider);mark(divider,'post-divider');}
      if(ad)mark(row,'ad');else unmark(row,'ad');
    }
    for(const cell of cells){
      guard('cells:prompts',()=>markPrompts(cell));
      guard('cells:suggestions',()=>markSuggestions(cell,{home,peoplePage,primary,sidebar}));
      guard('cells:grok',()=>markGrok(cell,nav));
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
  let sortPhase=null,sortDeadline=0,sortVerified=null,replyPhase=null,replyDeadline=0;
  const preferTries={home:{key:'',n:0,until:0},search:{key:'',n:0,until:0}};
  let sortOpens=[];
  const onHome=()=>location.pathname==='/home'||location.pathname==='/';
  const primaryColumn=()=>findPrimaryAnchor(document,false);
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
  function menuTitle(menu){
    const span=[...menu.querySelectorAll('span')].find(node=>!node.closest('[role="menuitem"]')&&node.textContent.trim());
    return (span?.textContent||'').replace(/\s+/g,' ').trim();
  }
  function menuKind(menu){
    if(!menu)return '';
    const title=menuTitle(menu);
    if(isSortByTitle(title))return 'following';
    if(isSortRepliesTitle(title))return 'reply';
    const labels=[...menu.querySelectorAll('[role="menuitem"]')].map(controlText);
    const recent=labels.some(isRecent),popular=labels.some(isPopular),relevant=labels.some(isRelevant),likes=labels.some(isLikes);
    if(recent&&popular&&!relevant&&!likes)return 'following';
    if(recent&&(relevant||likes))return 'reply';
    return '';
  }
  function openMenus(){
    return [...document.querySelectorAll(SHARE_MENU)].filter(menu=>menu.querySelector('[role="menuitem"]')&&menu.getClientRects().length);
  }
  function itemChecked(item){return !!item?.lastElementChild?.querySelector('svg');}
  function menuChoice(menu,kind,family){
    const items=[...menu.querySelectorAll('[role="menuitem"]')];
    const test=kind==='recent'?isRecent:isPopular;
    const found=items.find(item=>test(controlText(item)));
    if(found)return found;
    if(menuKind(menu)!==family)return null;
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
  function abortSort(){if(!sortPhase)return;closeExpanded(followingTab());sortPhase=null;}
  function abortReply(){if(!replyPhase)return;closeExpanded(replySortButton());replyPhase=null;}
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
    const node=event.target instanceof Element?event.target:event.target?.parentElement;
    if(!node)return;
    const item=node.closest('[role="menuitem"]');
    if(item){
      const menu=item.closest(SHARE_MENU);
      const kind=intentMenuKind(menu);
      const label=controlText(item);
      if(kind==='following'){
        const items=[...menu.querySelectorAll('[role="menuitem"]')];
        const index=items.indexOf(item);
        const choice=isRecent(label)?'recent':isPopular(label)?'popular':index===0?'popular':index===1?'recent':'';
        if(choice){prefer.sort=choice;sortVerified=choice==='recent'?homeTablist():null;sortPhase=null;}
      }else if(kind==='reply'){
        const id=location.pathname.match(/\/status\/(\d+)/)?.[1];
        if(id){
          const items=[...menu.querySelectorAll('[role="menuitem"]')];
          const recent=isRecent(label)||(!isRelevant(label)&&!isLikes(label)&&items.indexOf(item)===1);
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
      if(sortPhase==='pick'||performance.now()>sortDeadline)sortPhase=null;
      return;
    }
    const recent=menuChoice(menu,'recent','following');
    if(!recent){closeExpanded(tab);sortPhase=null;return;}
    if(itemChecked(recent)){closeExpanded(tab);sortVerified=list;sortPhase=null;return;}
    if(sortPhase==='pick'){if(performance.now()>sortDeadline){closeExpanded(tab);sortPhase=null;}return;}
    if(!activate(recent)){sortPhase=null;return;}
    sortPhase='pick';sortDeadline=performance.now()+1500;
  }
  function enforceSort(){
    if(!settings.enabled||!settings.followingRecent){abortSort();return;}
    const tab=followingTab(),list=tab?.closest('[role="tablist"]');
    if(!onHome()||!tab||!list||tab.getAttribute('aria-selected')!=='true'||!tab.hasAttribute('aria-haspopup')){if(sortPhase)abortSort();return;}
    if(prefer.sort==='popular'){abortSort();return;}
    if(sortPhase){finishSort(tab,list);return;}
    if(sortVerified===list||tab.getAttribute('aria-expanded')==='true'||openMenus().length)return;
    const now=performance.now();
    sortOpens=sortOpens.filter(time=>now-time<10000);
    if(sortOpens.length>=3)return;
    sortOpens.push(now);
    if(!activate(tab))return;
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
    if(!btn){if(replyPhase&&performance.now()>replyDeadline){replyPhase=null;replyDone.add(id);}return;}
    if(isRecent(controlText(btn))){replyDone.add(id);abortReply();return;}
    if(replyPhase){
      const menu=openMenus().find(candidate=>menuKind(candidate)==='reply')||(btn.getAttribute('aria-expanded')==='true'&&openMenus().length===1?openMenus()[0]:null);
      if(!menu){if(performance.now()>replyDeadline){replyPhase=null;replyDone.add(id);}return;}
      const recent=menuChoice(menu,'recent','reply');
      if(recent&&!itemChecked(recent))activate(recent);
      else closeExpanded(btn);
      replyDone.add(id);replyPhase=null;return;
    }
    if(openMenus().length||!activate(btn))return;
    replyPhase='open';replyDeadline=performance.now()+1500;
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
    const maxW=parseFloat(getComputedStyle(element).maxWidth);
    const constrained=Number.isFinite(maxW)&&maxW>0&&maxW<=700;
    columnWrapCache.set(element,{key,constrained});
    return constrained;
  }
  function clearLayoutMarkers(){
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
    feeds=syncMarks(feeds,new Set(),'feed');
    columnWraps=syncMarks(columnWraps,new Set(),'column-wrap');
    navStacks=syncMarks(navStacks,new Set(),'nav-stack');
    searchHosts=syncMarks(searchHosts,new Set(),'search-host');
    searchPaths=syncMarks(searchPaths,new Set(),'search-path');
    searchLists=syncMarks(searchLists,new Set(),'search-list');
    searchSpacers=syncMarks(searchSpacers,new Set(),'search-spacer');
    searchBoxes=syncMarks(searchBoxes,new Set(),'search-box');
    searchAncestors=syncMarks(searchAncestors,new Set(),'search-ancestor');
    for(const old of document.querySelectorAll('[data-xm-layout],[data-xm-shell],[data-xm-old-shell],[data-xm-old-header],[data-xm-old-columns],[data-xm-nav-rail],[data-xm-edge-nav],[data-xm-edge-sidebar]')){
      for(const name of ['layout','shell','old-shell','old-header','old-columns','nav-rail','edge-nav','edge-sidebar'])unmark(old,name);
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
    const nav=guard('nav:find',()=>findNavAnchor(document,host),null);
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
    if(host.parentElement!==parent)guard('settings:move',()=>moveSettings(parent,placement));
    else if(host.dataset.placement!==placement)host.dataset.placement=placement;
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
    guard('centering',()=>measureCentering(primary,nav));
    markedPrimary=setSingleMark(markedPrimary,primary,'primary');
    if(!primary)for(const old of document.querySelectorAll('[data-xm-layout],[data-xm-shell],[data-xm-old-shell],[data-xm-old-header],[data-xm-old-columns]')){for(const name of ['layout','shell','old-shell','old-header','old-columns'])unmark(old,name);}
    const nextPaths=new Set(),nextSurfaces=new Set(),nextDividers=new Set();
    const nextHeaders=new Set(),nextHomeTabs=new Set(),nextComposers=new Set(),nextComposerToolbars=new Set(),nextFeeds=new Set(),nextColumnWraps=new Set(),nextPromptRoots=new Set(),nextPromptBoxes=new Set();
    if(primary){
      guard('prompts',()=>markPrompts(primary,nextPromptRoots,nextPromptBoxes));
      const old=primary.tagName!=='MAIN';
      const grid=primary.parentElement;
      if(!old&&grid?.querySelector(':scope > aside')){mark(grid,'layout','new-grid');mark(grid.parentElement,'shell');}
      if(old){
        const main=primary.closest('main');mark(main,'layout','old-main');
        guard('columnWraps',()=>{
          for(const anchor of [firstArticle,primary.querySelector('[role="tablist"] [role="tab"]')]){
            for(let el=anchor?.parentElement;el&&el!==primary;el=el.parentElement){
              if(el.hasAttribute('data-xm-column-wrap')||isConstrainedColumnWrap(el))nextColumnWraps.add(el);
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
        for(let element=walker.nextNode();element;element=walker.nextNode()){
          if(!isNativeSticky(element))continue;
          const height=element.getBoundingClientRect().height;
          if(height>0&&height<=180)nextHeaders.add(element);
        }
      });
      const posts=guard('posts',()=>[...primary.querySelectorAll('article')].map(article=>postRow(article,primary)),[]);
      guard('filters',()=>filterTimeline(primary));
      for(const [row,divider,ad] of posts){
        mark(row,'post');if(divider)nextDividers.add(divider);
        if(ad)mark(row,'ad');else unmark(row,'ad');
      }
    }
    homeTabs=syncMarks(homeTabs,nextHomeTabs,'home-tabs');
    composers=syncMarks(composers,nextComposers,'composer');
    composerToolbars=syncMarks(composerToolbars,nextComposerToolbars,'composer-toolbar');
    promptRoots=syncMarks(promptRoots,nextPromptRoots,'prompt-root');
    promptBoxes=syncMarks(promptBoxes,nextPromptBoxes,'prompt-box');
    const needPreStyle=home&&(!primary||!nextComposers.size);
    if(needPreStyle){if(!preStyle.isConnected&&document.head)document.head.append(preStyle);}
    else if(preStyle.isConnected)preStyle.remove();
    columnWraps=syncMarks(columnWraps,nextColumnWraps,'column-wrap');
    feeds=syncMarks(feeds,nextFeeds,'feed');
    headers=syncMarks(headers,nextHeaders,'header');
    dividers=syncMarks(dividers,nextDividers,'post-divider');
    paths=syncMarks(paths,nextPaths,'path');
    surfaces=syncMarks(surfaces,nextSurfaces,'surface');
    markedSidebar=setSingleMark(markedSidebar,sidebar,'sidebar');
    const nextSearchHosts=new Set(),nextSearchPaths=new Set(),nextSearchLists=new Set(),nextSearchSpacers=new Set(),nextSearchBoxes=new Set(),nextSearchAncestors=new Set();
    const searchFills=[],searchMarks=[];
    guard('sidebarSearch',()=>{
      for(const search of sidebar?.querySelectorAll('form[role="search"],[data-testid="SearchBox_Search_Input"]')||[]){
        const form=search.closest('form')||search;
        for(let p=form.querySelector('input')?.parentElement;p&&form.contains(p);p=p.parentElement){
          if(p.hasAttribute('data-xm-search-fill')||parseFloat(getComputedStyle(p).borderRadius)>=8){searchFills.push(p);break;}
        }
        searchMarks.push(form.closest('[class~="bg-primary"]')||form);
        let hostEl=null;
        if(sidebar.tagName!=='ASIDE')for(let p=form.parentElement;p&&p!==sidebar;p=p.parentElement){
          if(p.hasAttribute('data-xm-sidebar-surface'))break;
          if(p.hasAttribute('data-xm-search-host')||['fixed','sticky'].includes(getComputedStyle(p).position)){
            hostEl=p;nextSearchHosts.add(p);
            if(!p.parentElement.hasAttribute('data-xm-sidebar-surface'))nextSearchLists.add(p.parentElement);
            const spacer=p.nextElementSibling;
            if(spacer&&!spacer.childElementCount&&!spacer.textContent.trim())nextSearchSpacers.add(spacer);
            break;
          }
          nextSearchPaths.add(p);
        }
        // The sticky box around the field (and its suggestions) is what stays on screen when the sidebar is hidden.
        let box=hostEl;
        if(!box)for(let p=form.parentElement;p&&p!==sidebar;p=p.parentElement)if(['fixed','sticky'].includes(getComputedStyle(p).position)){box=p;break;}
        if(!box){box=form;while(box.parentElement&&box.parentElement!==sidebar&&!box.parentElement.hasAttribute('data-xm-sidebar-surface'))box=box.parentElement;}
        nextSearchBoxes.add(box);
        for(let anc=box.parentElement;anc&&anc!==sidebar;anc=anc.parentElement)nextSearchAncestors.add(anc);
      }
    });
    // Measure timelineEdge before writing search markers so layout is not dirtied yet.
    const timelineEdge=primary?.getBoundingClientRect().right||0,searchRoom=timelineEdge?(document.documentElement.clientWidth||innerWidth)-timelineEdge-48:0;
    const floatingSearch=settings.enabled&&settings.hideSidebar&&!settings.hideSearch&&nextSearchBoxes.size>0&&searchRoom>=240;
    for(const p of searchFills)mark(p,'search-fill');
    for(const s of searchMarks)mark(s,'search');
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
          else if(inner&&settings.enabled){
            label=generated||document.createElement('span');
            if(!generated){mark(label,'generated-nav-label');inner.append(label);}
            mark(inner,'generated-nav-wrap');
            const text=NAV.find(n=>n[0]===key)?.[1]||link.getAttribute('aria-label')||key;
            if(label.textContent!==text)label.textContent=text;
          }
          if(!settings.enabled){generated?.remove();unmark(inner,'generated-nav-wrap');}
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
      for(const logo of document.querySelectorAll(`a:has(${LOGO_ICON}),a[href="/home"][aria-label="X"],header[role="banner"] a[href="/home"]:not([data-testid="AppTabBar_Home_Link"])`))
        if(!nav?.contains(logo)||logo.matches(`a[href="/home"]:not([data-testid="AppTabBar_Home_Link"]):is([aria-label="X"],:has(${LOGO_ICON}))`))mark(logo,'logo');
    });
    const nextGroks=new Set(),nextChatDocks=new Set();
    guard('grok',()=>{
      markGrok(document,nav,nextGroks);
      if(settings.enabled&&(settings.hideGrok||settings.hideChatDrawer)){
        for(const dock of document.querySelectorAll('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]')){
          const launcher=dock.querySelector('[data-slot="xds-dock-launcher"]');if(!launcher)continue;
          const label=launcher.getAttribute('aria-label')||'';
          if(settings.hideGrok&&(launcher.querySelector('[data-icon*="grok"],use[href*="grok"]')||/grok/i.test(label)))nextGroks.add(dock);
          else if(settings.hideChatDrawer&&(launcher.querySelector('[data-icon^="icon-chat"],use[href^="#icon-chat"]')||/chat|messages|聊天|訊息|消息|チャット|メッセージ/i.test(label)))nextChatDocks.add(dock);
        }
        if(settings.hideChatDrawer)for(const control of document.querySelectorAll('button[aria-label="Chat"],button[aria-label="聊天"],button[aria-label="訊息"]'))if(!control.closest('nav,main'))markControl(control,'chat-dock',nextChatDocks);
      }
    });
    groks=syncMarks(groks,nextGroks,'grok');
    chatDocks=syncMarks(chatDocks,nextChatDocks,'chat-dock');
    guard('titleCount',()=>syncDocumentTitle());
    if(guard('edgeAlign',()=>alignSidebarEdges(primary,nav),false))guard('navTheme',()=>updateNavTheme(nav));
    guard('sidebarTheme',()=>updateSidebarTheme(sidebar));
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
  // The timeline cells a batch touches, or null when anything outside them changed and the layout needs a full refresh.
  function timelineCells(records){
    if(!Array.isArray(records)||!records.length)return null;
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');if(!primary)return null;
    const cells=new Set();
    for(const record of records){
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      const cell=target?.closest(CELL);
      if(cell){if(!primary.contains(cell))return null;cells.add(cell);continue;}
      if(record.type!=='childList'||!primary.contains(target))return null;
      if(!record.addedNodes.length&&!record.removedNodes.length)return null;
      for(const node of record.addedNodes){if(!(node instanceof Element&&node.matches(CELL)))return null;cells.add(node);}
      for(const node of record.removedNodes){if(!(node instanceof Element&&node.matches(CELL)))return null;}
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
  const OWN='.lg-surface,.lg-defs,.lg-cursor,[data-xm-download],[data-xm-reveal],[data-xm-count-link],#xm-wallpaper,#xm-style,#xm-pre-style,#xm-custom-style';
  const inert=node=>node.nodeType!==1?node.nodeType===8:node.matches(OWN)||/^(SCRIPT|IFRAME|NOSCRIPT)$/.test(node.tagName)||node.matches('link[rel~="preload"],link[rel~="modulepreload"],link[rel~="prefetch"]');
  const withoutLibraryClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!name.startsWith('lg-')).sort().join(' ');
  const withoutOwnVariables=value=>(value||'').split(';').map(part=>part.trim()).filter(part=>part&&!/^--(xm|lg)-/.test(part)).join(';');
  function ignorable(record){
    // The library flags the page while it scrolls or hides the cursor; X's own class changes still count.
    if(record.type==='attributes'&&record.attributeName==='class'&&(record.target===root||record.target===document.body))return withoutLibraryClasses(record.oldValue)===withoutLibraryClasses(record.target.getAttribute('class'));
    // The variables this script writes on <html> (theme colours, reading tone) do not need another pass.
    if(record.type==='attributes'&&record.attributeName==='style'&&record.target===root)return withoutOwnVariables(record.oldValue)===withoutOwnVariables(root.getAttribute('style'));
    const target=record.target.nodeType===1?record.target:record.target.parentElement;
    if(target===host||target?.closest(OWN))return true;
    if(record.type!=='childList')return false;
    const added=record.addedNodes,removed=record.removedNodes;
    if(!added.length&&!removed.length)return false;
    for(const node of added)if(!inert(node))return false;
    for(const node of removed)if(!inert(node))return false;
    return true;
  }
  const PAGE_ADDED='main,[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],textarea[aria-multiline="true"],[data-testid="toolBar"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"]';
  function hasPageAdded(records){
    for(const record of records){
      if(record.type!=='childList'||!record.addedNodes.length)continue;
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      if(target?.closest(CELL))continue;
      for(const node of record.addedNodes){
        if(node instanceof Element&&!node.matches(CELL)&&(node.matches(PAGE_ADDED)||node.querySelector(PAGE_ADDED)))return true;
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
              if(checkGlass&&!glassDirty&&!node.matches('article')&&(isGlassCandidate(node)||!node.matches(CELL)&&[...node.querySelectorAll(INTERFACE_GLASS)].some(isGlassCandidate)))glassDirty=true;
            }
          }
        }
      }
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
    // X hydration replaces the root attributes after document-end.
    if(root.dataset.xmEnabled!==String(settings.enabled)||root.style.getPropertyValue('--xm-width')!==`${settings.width}px`){apply();if(booted)updateTheme();}
    schedule(records);
  })).observe(root,{attributes:true,attributeOldValue:true,attributeFilter:['data-theme','class','style','data-xm-enabled']});
  window.addEventListener('popstate',()=>guard('event:popstate',()=>schedule()));
  window.addEventListener('pageshow',()=>guard('event:pageshow',()=>schedule()));
  window.addEventListener('resize',()=>guard('event:resize',()=>schedule()));
  document.addEventListener('load',event=>guard('event:mediaLoad',()=>{
    if(!settings.enabled||!(settings.mediaDownloadEnabled||settings.imageGrid))return;
    if(!(event.target instanceof HTMLImageElement&&event.target.src.includes('pbs.twimg.com/media/')))return;
    const cell=event.target.closest(CELL);
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');
    if(cell&&location.pathname===lastRoute&&primary?.contains(cell))queueCells([cell]);
  }),true);
  if(typeof GM_addValueChangeListener==='function'){
    GM_addValueChangeListener(KEY,(_key,_old,value,remote)=>{if(remote){imageRequest++;const next=normalize(value),reset=next.liquidTier!==settings.liquidTier,resetSidebar=next.sidebarTier!==settings.sidebarTier;settings=next;if(reset)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply();refresh();updateVideoAudio();syncUI();}});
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
  // The magnetic cursor is the library's iPadOS-style pointer. With 隱藏系統游標 (hideNative) the OS cursor is hidden while a
  // mouse is in use and comes back over native controls, on touch, under reduced motion and when it is turned off. X's own
  // rules decide what it snaps to: posts and disabled controls are skipped, a video only offers its bottom controls, a
  // slider snaps to its rail and a navigation item to its inner pill. Built on first use, so it costs nothing while off.
  function createMagneticCursor(getEnabled,getHideNative) {
    const SELECTOR='a[href],button,[role="button"],[role="link"],[role="slider"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],input:is([type="checkbox"],[type="radio"],[type="button"],[type="submit"]),summary,label,[data-cursor]';
    const VIDEO='[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]';
    const SLIDER='[role="slider"],input[type="range"]';
    let handle=null,chat=null,shown=false,hidden=false,disposed=false;
    function sliderRail(slider){
      const box=slider.getBoundingClientRect(),parent=slider.parentElement?.getBoundingClientRect();
      // Legacy X puts the slider role on a 32px thumb inside a thin rail.
      if(box.width<=64&&box.height<=64&&parent&&parent.width>0&&parent.height>0){
        if(parent.height<=12&&parent.width>box.width*1.5)return {rect:parent,vertical:false};
        if(parent.width<=12&&parent.height>box.height*1.5)return {rect:parent,vertical:true};
      }
      const vertical=slider.getAttribute('aria-orientation')==='vertical'||box.height>box.width;
      const rect=[...slider.children].map(e=>e.getBoundingClientRect()).find(r=>r.width>0&&r.height>0&&(vertical?r.width<=12&&r.height>=box.height*.7:r.height<=12&&r.width>=box.width*.7))||box;
      return {rect,vertical};
    }
    function resolve(el){
      const hit=el.closest(SELECTOR);
      if(!hit||hit.closest(':disabled,[aria-disabled="true"],[data-disabled]')||hit.matches('article')||hit.querySelector('article'))return null;
      const slider=hit.matches(SLIDER),frame=el.closest(VIDEO);
      if(frame){
        // Over a video only the control bar counts; the picture itself and large overlays stay free.
        const r=hit.getBoundingClientRect(),box=frame.getBoundingClientRect(),edge=box.bottom-Math.min(80,box.height/3);
        const control=hit.matches('button,[role="button"]')||slider,rail=slider?sliderRail(hit):null;
        const bottom=!!hit.closest('[class~="group/controls"],[data-testid="videoControls"],[data-testid="videoPlayerControls"]')||r.top>=edge||rail?.vertical&&rail.rect.bottom>=edge&&rail.rect.top>=box.top;
        if(!control||!bottom||!slider&&r.height>64||r.width>=box.width*.85&&r.height>=box.height*.75)return null;
      }
      if(slider)return {getBoundingClientRect:()=>sliderRail(hit).rect};
      if(hit.closest('[data-xm-nav]'))return hit.querySelector(':scope > .outline-focus,:scope > div,:scope > span')||hit;
      // Snap onto X's own circle so the ring lines up with X's hover highlight and tooltip.
      return roundLayer(hit)||hit;
    }
    // X draws round buttons and avatars on an inner layer (the like/repost circle sits around the icon,
    // wider than the button's own box), so the target itself has square corners. Find that layer.
    function roundLayer(target){
      if(!(target instanceof Element))return null;
      const box=target.getBoundingClientRect();
      if(!box.height)return null;
      const round=element=>{
        const r=element.getBoundingClientRect(),corner=parseFloat(getComputedStyle(element).borderTopLeftRadius)||0;
        return r.width>0&&r.height>=box.height*.6&&corner>=Math.min(r.width,r.height)/2-1;
      };
      if(round(target))return target;
      let depth=0;
      for(const element of target.querySelectorAll('div,span,img,svg')){
        if(++depth>12)break;
        if(round(element))return element;
      }
      return null;
    }
    function radius(target){return roundLayer(target)?999:undefined;}
    function variant(target){return target.closest?.('[data-xm-nav]')?'nav':target.matches?.(SLIDER)?'slider':undefined;}
    function update(){
      if(disposed)return;
      const on=!!getEnabled();
      if(!handle){
        if(!on||typeof LiquidGlass==='undefined')return;
        LiquidGlass.injectStyles(document,{components:false});
        // The settings dialog is a closed shadow root: pointer events only show its host, so it is hit-tested directly.
        hidden=!!getHideNative();
        handle=LiquidGlass.initCursor({hideNative:hidden,selector:SELECTOR,resolve,variant,radius,roots:[shadow]});
      }
      if(hidden!==!!getHideNative()){hidden=!hidden;handle.setHideNative(hidden);}
      let changed=shown!==on;shown=on;handle.setEnabled(on);
      if(chat!==chatRoot){if(chat)handle.removeRoot(chat);chat=chatRoot;if(chat)handle.addRoot(chat);changed=true;}
      if(changed)handle.refresh();
    }
    update();
    return {update,dispose(){disposed=true;handle?.destroy();handle=null;}};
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
    const fields=Object.create(null);
    for(const [key,value] of Object.entries({...settings,videoVolume})){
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
    const next={...settings},applied=[];
    for(const [key,field] of Object.entries(document.fields)){
      if(key==='videoVolume'||EXPERIMENTAL_KEYS.includes(key)||!applicableSyncValue(key,field.value))continue;
      if(key==='customCSS'&&field.value.trim()&&field.value!==settings.customCSS){
        // CSS runs on x.com, so another device's stylesheet waits for confirmation here.
        pendingCSS={value:field.value,at:field.at,device:field.device};continue;
      }
      next[key]=field.value;applied.push(key);
    }
    if(pendingCSS&&(document.fields.customCSS?.value!==pendingCSS.value||settings.customCSS===pendingCSS.value))pendingCSS=null;
    if(JSON.stringify(next)!==JSON.stringify(settings)&&!commit(next,'',false))throw Error('本機設定儲存失敗，雲端版本已保留。');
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
    $('#sync-key').placeholder=syncConfig.drive.key?'已儲存；留白保留目前的密鑰':'貼上 configureSync 產生的密鑰';
    $('#sync-password').placeholder=syncConfig.webdav.password?'已儲存；留白保留目前的密碼':'WebDAV 應用程式密碼';
  }
  function syncConnectionUI(){
    const provider=syncConfig.provider,entry=syncConfig[provider];
    syncFormUI();
    for(const option of shadow.querySelectorAll('[name="sync-provider"]'))option.checked=option.value===provider;$('#sync-auto').checked=syncConfig.auto;
    $('#sync-now').disabled=syncRunning||syncFormDirty;
    $('#sync-auto').disabled=syncFormDirty&&!syncConfig.auto;
    $('#sync-discard').hidden=!syncFormDirty;
    const destination=entry.url?`「立即同步」使用已儲存的連線：${provider==='drive'?'Google Drive':'WebDAV · '+entry.user} · ${entry.url}`:'尚未儲存連線。';
    const warning=syncFormDirty?'連線有未儲存的變更，請先儲存或捨棄草稿，才能立即同步或開啟自動同步。'+(syncConfig.auto?'自動同步仍使用已儲存的連線。':''):'';
    $('#sync-connection').textContent=warning+destination;
    $('#sync-state').textContent=syncMessage||(syncConfig.lastSuccess?`上次同步：${new Date(syncConfig.lastSuccess).toLocaleString()}`:'尚未同步。');
  }
  function persistSyncConfig(next){
    try{GM_setValue(SYNC_CONFIG_KEY,next);syncConfig=next;syncMessage='';syncConnectionUI();return true;}
    catch{syncMessage='同步連線設定儲存失敗。';syncConnectionUI();return false;}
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
      if(!config[config.provider].url){syncMessage='請先設定同步連線。';syncConnectionUI();return;}
      if(!manual&&(!config.auto||Date.now()<retryAt||document.hidden))return;
      syncRunning=true;dirty=false;clearTimeout(timer);timer=0;syncMessage='正在合併並同步…';syncConnectionUI();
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
        syncMessage=`同步完成 · ${new Date(lastSuccess).toLocaleString()}`;
      }catch(error){failures++;retryAt=Date.now()+Math.min(300000,30000*2**Math.min(failures,4));syncMessage=error.message||'同步失敗，本機資料已保留。';}
      finally{syncRunning=false;syncConnectionUI();if(dirty&&syncConfig.auto)changed();}
    }
    function changed(){if(syncRunning)dirty=true;if(!syncConfig.auto)return;clearTimeout(timer);timer=setTimeout(()=>{timer=0;run();},1500);}
    for(const option of shadow.querySelectorAll('[name="sync-provider"]'))option.addEventListener('change',event=>{if(!event.isTrusted||!event.target.checked){syncConnectionUI();return;}persistSyncConfig({...syncConfig,provider:event.target.value==='webdav'?'webdav':'drive',auto:false,lastSuccess:0});});
    function saveConnection(){
      try{
        const {provider,entry}=connectionFromForm();
        if(persistSyncConfig({...syncConfig,auto:false,[provider]:entry,lastSuccess:0})){syncFormDirty=false;clearSecretFields();cache=null;syncMessage='已儲存連線。按「測試連線」或「立即同步」確認設定。';syncConnectionUI();}
      }catch(error){syncMessage=error.message;syncConnectionUI();}
    }
    $('#sync-save').addEventListener('click',event=>{if(event.isTrusted)saveConnection();});
    $('#sync-discard').addEventListener('click',event=>{
      if(!event.isTrusted)return;
      syncFormDirty=false;clearSecretFields();syncMessage='已捨棄連線草稿。';syncConnectionUI();
    });
    $('#sync-test').addEventListener('click',async event=>{
      if(!event.isTrusted)return;
      const button=$('#sync-test'),target=syncFormDirty?'未儲存的草稿':'已儲存的連線';
      const testing=`正在測試${target}…`;
      button.disabled=true;syncMessage=testing;syncConnectionUI();
      try{
        const {provider,entry}=connectionFromForm();
        const remote=await read({...syncConfig,provider,[provider]:entry},null);
        if(remote.data!==null)normalizeSyncDocument(remote.data);
        if(syncMessage===testing)syncMessage=`${target}測試成功。`+(remote.data===null?'雲端還沒有同步資料，第一次同步時會建立。':'雲端資料可以讀取。');
      }catch(error){if(syncMessage===testing)syncMessage=`${target}測試失敗：${error.message}`;}
      finally{button.disabled=false;syncConnectionUI();}
    });
    for(const id of ['#sync-url','#sync-key','#sync-user','#sync-password'])$(id).addEventListener('keydown',event=>{if(event.key==='Enter'&&event.isTrusted){event.preventDefault();saveConnection();}});
    $('#sync-auto').addEventListener('change',event=>{if(!event.isTrusted||event.target.checked&&syncFormDirty){syncConnectionUI();return;}if(event.target.checked&&!syncConfig[syncConfig.provider].url){syncMessage='請先設定同步連線。';syncConnectionUI();return;}if(persistSyncConfig({...syncConfig,auto:event.target.checked}))changed();});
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
  let historyLimit=50,renderedHistory=null,renderedLimit=0;
  function syncDownloadHistoryUI(){
    if(renderedHistory===downloadHistory&&renderedLimit===historyLimit)return;
    renderedHistory=downloadHistory;renderedLimit=historyLimit;
    const posts=Object.entries(downloadHistory).map(([id,post])=>({id,...post,count:Object.keys(post.files).length,at:Math.max(...Object.values(post.files).map(file=>file.downloadedAt))})).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
    $('#history-count').textContent=posts.length?`${posts.length} 則`:'';
    $('#download-summary').textContent=posts.length?`已記錄 ${posts.length} 則貼文、${posts.reduce((sum,post)=>sum+post.count,0)} 個媒體。`:'尚無下載紀錄。';
    const list=$('#download-history'),fragment=document.createDocumentFragment();
    for(const post of posts.slice(0,historyLimit)){
      const row=document.createElement('li'),link=document.createElement('a'),detail=document.createElement('span');
      link.href=`https://x.com/${post.author}/status/${post.id}`;link.target='_blank';link.rel='noopener noreferrer';link.textContent=`@${post.author} · ${post.id}`;
      detail.textContent=`${post.count} 個媒體 · ${new Date(post.at).toLocaleString()}`;
      const files=document.createElement('details'),summary=document.createElement('summary'),names=document.createElement('ul');
      summary.textContent='檔案紀錄';files.append(summary,names);
      for(const file of Object.values(post.files).sort((a,b)=>a.index-b.index)){
        const item=document.createElement('li');item.textContent=`${file.name} · ${new Date(file.downloadedAt).toLocaleString()}`;names.append(item);
      }
      const remove=document.createElement('button');remove.type='button';remove.className='history-remove';remove.textContent='移除這筆紀錄';
      remove.setAttribute('aria-label',`移除 @${post.author} 貼文 ${post.id} 的下載紀錄`);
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
    const groups=[...article.querySelectorAll('[role="group"]')].filter(group=>ownsPostContent(article,group)&&!group.querySelector('[role="slider"]'));
    const actions=groups.find(group=>group.querySelector('[data-engagement-action],[data-testid="reply"],[data-testid="like"]'))||groups.at(-1)||null;
    const native=actions&&[...actions.querySelectorAll(`button:not(${OWN_POST_ACTIONS}),[role="button"]:not(${OWN_POST_ACTIONS})`)].filter(element=>ownsPostContent(article,element)).at(-1)||null;
    // Fail open when no recognizable action bar exists so buttons are never appended directly to an article.
    return actions&&native?{actions,native}:{actions:null,native:null};
  }
  // A round icon button styled like X's own actions; in the xds layout it copies the native pill.
  function makePostAction(native,shape){
    const button=document.createElement('button');button.type='button';button.className='xm-media-download';
    const pill=native?.querySelector('.x-engagement-pill');
    if(pill){button.className=`${native.className} xm-media-download`;button.setAttribute('data-xm-native-action','');}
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
  function placePostAction(article,button,{actions,native}){
    if(!actions)return false;
    if(native)postActionNatives.set(button,native);
    tintPostAction(button,native);
    const tail=native?.parentElement;
    const destination=button.hasAttribute('data-xm-native-action')&&tail!==actions&&getComputedStyle(tail).display.includes('flex')?tail:actions;
    destination.append(button);
    if(destination===actions)spreadPostActions(actions,native);
    return true;
  }
  // With our buttons added, X's bookmark/share cluster on the right gets crowded. Spread every icon
  // evenly across the bar instead: the cluster is unwrapped (display:contents) so its buttons take part.
  function spreadPostActions(actions,native){
    mark(actions,'spread-actions');
    let tail=native;
    while(tail&&tail.parentElement!==actions)tail=tail.parentElement;
    if(tail&&!tail.matches(OWN_POST_ACTIONS))mark(tail,'actions-tail');
  }

  function createMediaDownloader(getEnabled) {
    const resolver=createMediaResolver();
    const ACTION='[data-xm-download]';
    const MEDIA_NODES='img[src*="pbs.twimg.com/media/"],img[src*="video_thumb/"],video,[data-testid="videoPlayer"]';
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
        const rect=anchor.getBoundingClientRect();
        menu.style.cssText=`position:fixed;left:${Math.round(rect.left)}px;top:${Math.round(rect.bottom+4)}px;z-index:100000;`;
        const finish=choice=>{
          menu.remove();document.removeEventListener('keydown',onKey,true);document.removeEventListener('pointerdown',onOutside,true);
          resolve(choice);
        };
        const onKey=event=>{if(event.key==='Escape')finish(null);};
        const onOutside=event=>{if(!menu.contains(event.target))finish(null);};
        menu.addEventListener('click',event=>{
          const button=event.target.closest('button[data-index]');
          if(!button)return;
          event.preventDefault();event.stopPropagation();
          finish(variants[Number(button.dataset.index)]||null);
        });
        document.body.append(menu);document.addEventListener('keydown',onKey,true);document.addEventListener('pointerdown',onOutside,true);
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
    function update(scope=document){
      if(!getEnabled()){for(const button of scope.querySelectorAll(ACTION))button.remove();return;}
      for(const article of scope.querySelectorAll('article')){
        const mediaEls=article.querySelectorAll(MEDIA_NODES);
        const cached=mediaArticleCache.get(article);
        if(!mediaEls.length){
          if(cached?.button?.isConnected)cached.button.remove();
          else if(!cached){for(const b of article.querySelectorAll(ACTION))if(b.closest('article')===article)b.remove();}
          mediaArticleCache.set(article,{sig:'',button:null,native:null,history:downloadHistory,post:null});
          continue;
        }
        let sig='';
        for(const el of mediaEls)sig+=(el.tagName==='IMG'?el.getAttribute('src')||'':el.tagName)+'|';
        if(cached&&cached.sig===sig&&cached.button&&cached.button.isConnected&&cached.native?.isConnected){
          if(cached.history!==downloadHistory){cached.history=downloadHistory;decorate(cached.button,cached.post);}
          tintPostAction(cached.button,cached.native);
          continue;
        }
        const post=postMedia(article);
        const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
        let button=buttons.find(button=>post&&button.dataset.xmDownload===post.id);
        for(const previous of buttons)if(previous!==button)previous.remove();
        if(!post){button?.remove();mediaArticleCache.set(article,{sig,button:null,native:null,history:downloadHistory,post:null});continue;}
        const slot=postActionSlot(article);
        if(!slot.actions){button?.remove();mediaArticleCache.set(article,{sig,button:null,native:null,history:downloadHistory,post:null});continue;}
        if(button){decorate(button,post);tintPostAction(button,slot.native);}
        else{button=makeButton(article,post,slot.native);placePostAction(article,button,slot);}
        mediaArticleCache.set(article,{sig,button,native:slot.native,history:downloadHistory,post});
      }
    }
    return {update};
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
  // One-click post screenshots. The post is copied with its computed styles written inline and its
  // images, video posters and web fonts embedded as data URLs, then drawn through an SVG
  // foreignObject onto a canvas, so the picture matches what is on screen without a server.
  const SHOT_SKIP=`${OWN_POST_ACTIONS},[data-testid="caret"],:is(button,[role="button"]):has(use[href^="#icon-more-dots-"]),[aria-label*="Grok"],script,style,noscript,template,link,iframe`;
  // Properties that only matter for motion, input or compositing against the live page.
  // Custom properties are already resolved into the values that use them, and logical properties repeat the physical ones.
  const SHOT_IGNORED=/^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-select|caret-color|backdrop-filter|-webkit-backdrop-filter|content-visibility|contain-intrinsic|view-transition|touch-action|-webkit-tap-highlight-color|overscroll-behavior|scroll-|inset-|block-size|inline-size|(min|max)-(block|inline)-size|(margin|padding|border|overflow|scroll-padding|scroll-margin)-(block|inline))/;
  // A computed border or outline width reads 0px while its style is none, but the copy starts from medium (3px).
  const SHOT_WIDTHS=[...['top','right','bottom','left'].map(side=>[`border-${side}-width`,`border-${side}-style`]),['outline-width','outline-style'],['column-rule-width','column-rule-style']];
  // X's own timeline column width; wider posts are laid out at this width for the picture.
  const SHOT_COLUMN=598;
  // Narrow enough for a portrait photo, wide enough that the action bar keeps its spacing.
  const SHOT_MIN_COLUMN=420;
  const SVG_NS='http://www.w3.org/2000/svg';
  const BLANK_IMAGE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function screenshotFilename(post){
    return `${sanitizeFilenamePart(post.author,'user')}_${sanitizeFilenamePart(post.id,'0')}_screenshot.png`;
  }

  // One capture: the computed-style defaults, embedded files and fonts it collected, and the hidden
  // iframe that measures defaults. Copies of several articles or parts of one share it.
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
    // Write what differs from a bare element of the same kind, and anything the copy would otherwise inherit wrongly.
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
      // Text that fits on screen can come out a pixel wider in another engine's drawing (Safari):
      // let it run on instead of cutting a whole name down to "…".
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
      // A static copy cannot scroll: move the children instead, so a swiped photo carousel stays where it was.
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
    // A copy of a whole post. On a post's own page the reply sort menu sits after the action bar,
    // inside the article: it is left out and the picture ends just below the action bar.
    // `column` sets the width outright, so the posts of a thread come out the same width.
    function copyArticle(article,column){
      const {actions}=postActionSlot(article);
      const restore=narrow(article,column);
      try{return copyNarrowed(article,actions);}finally{restore();}
    }
    function fitColumn(article){
      const restore=narrow(article);
      try{return Math.ceil(article.getBoundingClientRect().width);}finally{restore();}
    }
    // A wide timeline leaves a short portrait photo with a wide empty band beside it. Lay the post
    // out at X's own column width while it is copied; it is put back before the page paints.
    function narrow(article,column){
      const live=article.getBoundingClientRect().width;
      if(column&&live<=column+1||live<=SHOT_MIN_COLUMN+1)return ()=>{};
      const width=article.style.getPropertyValue('width'),widthPriority=article.style.getPropertyPriority('width');
      const max=article.style.getPropertyValue('max-width'),maxPriority=article.style.getPropertyPriority('max-width');
      const set=value=>{article.style.setProperty('width',`${value}px`,'important');article.style.setProperty('max-width',`${value}px`,'important');};
      const start=Math.min(column||SHOT_COLUMN,live);
      set(start);
      if(column)return ()=>restore();
      // X keeps a portrait photo at a fixed size, so the column can shrink to what is drawn in it.
      // Every line of text already fits, so nothing rewraps.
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
    // How far right the post's text, pictures and boxes reach, plus the article's own right padding.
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
    function copyNarrowed(article,actions){
      const rect=article.getBoundingClientRect(),width=Math.ceil(rect.width);
      let bottom=rect.bottom;
      if(actions)for(let node=actions;node&&node!==article;node=node.parentElement)if(node.nextElementSibling){bottom=Math.min(bottom,actions.getBoundingClientRect().bottom+12);break;}
      const height=Math.ceil(bottom-rect.top);
      if(!width||!height)throw Error('這則貼文目前沒有顯示在畫面上。');
      skipNode=node=>actions&&!actions.contains(node)&&actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING;
      const tone=nativeColors();
      try{
        const node=clone(article,null);
        node.style.margin='0';node.style.transform='none';
        return {node,width,height};
      }finally{skipNode=null;tone();}
    }
    // A copy of any element on its own, with everything it inherits written out.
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
        // Safari loads the images inside a foreignObject lazily: the first draw can leave them blank,
        // so it draws the picture again until they are in. Other browsers draw it once.
        for(let pass=0;pass<(SAFARI?3:1);pass++){
          const picture=new Image();picture.src=source;
          await picture.decode();
          if(pass)await new Promise(resolve=>setTimeout(resolve,120));
          context.clearRect(0,0,width,height);context.drawImage(picture,0,0,width,height);
        }
        return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('瀏覽器無法輸出截圖。')),'image/png'));
      }finally{sandbox?.remove();sandbox=null;}
    }
    return {copyArticle,copyElement,fitColumn,image,noteFamily,render};
  }

  const SHOW_MORE='[data-testid="tweet-text-show-more-link"]';
  function ownedPart(article,selector){return [...article.querySelectorAll(selector)].find(element=>ownsPostContent(article,element))||null;}
  // X joins a reply to the post above it with a short line through the avatar column: above the
  // reply's avatar, and below the replied-to post's avatar.
  function threadLine(article,upward){
    const avatar=ownedPart(article,'[data-testid="Tweet-User-Avatar"]');
    if(!avatar)return false;
    const box=avatar.getBoundingClientRect(),center=(box.left+box.right)/2;
    for(const line of article.querySelectorAll('div')){
      const rect=line.getBoundingClientRect();
      if(rect.width<=0||rect.width>3||rect.height<4||Math.abs((rect.left+rect.right)/2-center)>4||!ownsPostContent(article,line))continue;
      if(upward?rect.bottom<=box.top+2:rect.top>=box.bottom-2)return true;
    }
    return false;
  }
  // The posts above this one in the same thread, oldest first, as far as they are on the page.
  function threadParents(article){
    const parents=[];
    for(let current=article;parents.length<8&&threadLine(current,true);){
      const previous=current.closest('[data-testid="cellInnerDiv"]')?.previousElementSibling?.querySelector('article');
      if(!previous||!threadLine(previous,false))break;
      parents.unshift(previous);current=previous;
    }
    return parents;
  }
  function showMoreButton(article){
    const control=ownedPart(article,SHOW_MORE);
    return control&&(control.localName==='button'||control.getAttribute('role')==='button')?control:null;
  }
  // X's "Show more" on a long post expands it in place; wait for the button to go away.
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
    const date=time&&!Number.isNaN(Date.parse(time))?new Date(time).toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric'}):'';
    const text=(ownedPart(article,POST_TEXT)?.textContent||'').replace(/\s+/g,' ').trim();
    return {...identity,name,date,text,url:identity?`https://x.com/${identity.author}/status/${identity.id}`:''};
  }
  function shotPalette(article){
    const vars=getComputedStyle(root),text=ownedPart(article,POST_TEXT)||ownedPart(article,'[data-testid="User-Name"] span')||article;
    const style=getComputedStyle(text);
    return {
      background:`rgb(${themeRGB.join(',')})`,text:style.color,font:style.fontFamily,
      muted:vars.getPropertyValue('--xm-muted').trim()||'#536471',line:vars.getPropertyValue('--xm-line').trim()||'#cfd9de'
    };
  }
  function element(tag,style,text){const node=document.createElement(tag);node.setAttribute('style',style);if(text)node.textContent=text;return node;}
  const SHOT_FOOTER=112;
  // A footer like a shared article card: the post's opening words, author and date, and a QR code to the post.
  function shotFooter(details,palette,width,top,padding){
    const footer=element('div',`position:absolute;left:0;top:${top}px;width:${width}px;height:${SHOT_FOOTER}px;box-sizing:border-box;padding:16px ${padding}px;border-top:1px solid ${palette.line};display:flex;align-items:center;gap:16px;font-family:${palette.font};color:${palette.text}`);
    const info=element('div','flex:1;min-width:0;display:flex;flex-direction:column;gap:6px');
    info.append(
      element('div','font-size:15px;line-height:20px;font-weight:700;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere',details.text||`${details.name} 的貼文`),
      element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[details.name,details.author&&`@${details.author}`].filter(Boolean).join(' ')+(details.date?` · ${details.date}`:'')),
      element('div',`font-size:12px;line-height:16px;color:${palette.muted}`,'掃描 QR code 在 X 查看原文')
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
  // The whole post, or the thread down to it, stacked as on the page.
  async function shootPosts(articles,main,footer){
    const renderer=createShotRenderer(),palette=shotPalette(main);
    const column=articles.length>1?Math.max(...articles.map(renderer.fitColumn)):0;
    const copies=articles.map(article=>renderer.copyArticle(article,column));
    const width=Math.max(...copies.map(copy=>copy.width));
    const frame=element('div','');
    let top=0;
    for(const copy of copies){
      const slot=element('div',`position:absolute;left:0;top:${top}px;width:${copy.width}px;height:${copy.height}px;overflow:hidden`);
      slot.append(copy.node);frame.append(slot);top+=copy.height;
    }
    if(footer){frame.append(shotFooter(postDetails(main),palette,width,top,16));top+=SHOT_FOOTER;}
    frame.setAttribute('style',`position:relative;width:${width}px;height:${top}px;overflow:hidden;background:${palette.background}`);
    renderer.noteFamily(palette.font);
    return renderer.render(frame,width,top);
  }
  // A passage card: the author, then the selected lines with two lines above and below fading out.
  async function shootExcerpt(article,{range,text},footer){
    const renderer=createShotRenderer(),palette=shotPalette(article),details=postDetails(article);
    const box=text.getBoundingClientRect(),style=getComputedStyle(text);
    const lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.3||20;
    const rects=[...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0);
    if(!rects.length)throw Error('選取的文字目前沒有顯示在畫面上。');
    const first=Math.max(box.top,Math.min(...rects.map(rect=>rect.top))-3),last=Math.min(box.bottom,Math.max(...rects.map(rect=>rect.bottom))+3);
    // Two lines of text on each side, skipping the empty lines between paragraphs.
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
    const padding=28,width=textWidth+padding*2,header=40,gap=20;
    const frame=element('div','');
    const author=element('div',`position:absolute;left:${padding}px;top:${padding}px;width:${textWidth}px;height:${header}px;display:flex;align-items:center;gap:12px;font-family:${palette.font};color:${palette.text}`);
    const avatar=ownedPart(article,'[data-testid="Tweet-User-Avatar"] img');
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
    copy.style.position='absolute';copy.style.left='0';copy.style.top=`${box.top-top}px`;copy.style.width=`${textWidth}px`;
    view.append(copy);frame.append(author,view);
    let total=padding+header+gap+height+padding;
    if(footer){frame.append(shotFooter(details,palette,width,total,padding));total+=SHOT_FOOTER;}
    frame.setAttribute('style',`position:relative;width:${width}px;height:${total}px;overflow:hidden;background:${palette.background}`);
    renderer.noteFamily(palette.font);
    return renderer.render(frame,width,total);
  }
  async function capturePost(article,options){
    if(options.excerpt)return shootExcerpt(article,options.excerpt,options.footer);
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
  // Large photos make the SVG huge, and Safari then drops them: anything over 2048 px is resized first.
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
  // A picture always uses X's own text colours: the light text of a see-through timeline would vanish on its solid card.
  // The tone is lifted only while the copy reads styles, within one task, so the page never paints without it.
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

  function createPostScreenshot(getEnabled){
    const ACTION='[data-xm-screenshot]';
    const ICON_CAMERA='M9.4 4h5.2l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.9l1.5-2Zm1 2-1.5 2H4v10h16V8h-4.9l-1.5-2h-3.2ZM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z';
    const ICON_DONE='m9.5 18.5-6-6L5 11l4.5 4.5L20 5l1.5 1.5z';
    const ICON_ERROR='M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-1 3h2v7h-2V7Zm0 9h2v2h-2v-2Z';
    const TITLE={copy:'截圖這則貼文並複製；按住 Shift 再點改為下載',download:'截圖這則貼文並下載 PNG',both:'截圖這則貼文，複製並下載 PNG'};
    const HINT='。先選取文字可只截那一段；按住 Alt 再點可選這次的截圖方式';
    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function reset(button){
      if(button.disabled)return;
      button.removeAttribute('data-xm-download-error');button.removeAttribute('data-xm-shot-result');setIcon(button,ICON_CAMERA);
      // Writing an unchanged title still queues a mutation, and the page observer would answer it.
      const title=(TITLE[settings.screenshotAction]||TITLE.copy)+HINT,output=button.querySelector('.xm-media-result');
      if(button.title!==title)button.title=title;
      if(button.getAttribute('aria-label')!=='截圖貼文')button.setAttribute('aria-label','截圖貼文');
      if(output.textContent)output.textContent='';
    }
    function copyImage(blob){
      if(!navigator.clipboard?.write||typeof ClipboardItem!=='function')return Promise.reject(Error('unsupported'));
      // Handing the clipboard a promise keeps the click's user activation while the picture is drawn.
      return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
    }
    // Alt+click: choose this capture's options and whether to copy or download.
    function pickOptions(anchor,article,options,selection){
      return new Promise(resolve=>{
        const rows=[
          selection&&['excerpt','只截選取的段落'],
          threadParents(article).length&&['thread','包含被回覆的貼文'],
          showMoreButton(article)&&['fullText','先展開全文'],
          ['footer','加上 QR code 資訊卡']
        ].filter(Boolean);
        const menu=document.createElement('div');
        menu.className='xm-quality-menu xm-shot-menu';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','截圖選項');
        for(const [key,label] of rows){
          const row=document.createElement('label'),box=document.createElement('input'),text=document.createElement('span');
          box.type='checkbox';box.dataset.option=key;box.checked=key==='excerpt'?!!options.excerpt:!!options[key];text.textContent=label;
          row.append(box,text);menu.append(row);
        }
        const buttons=document.createElement('div');buttons.className='xm-shot-actions';
        buttons.innerHTML='<button type="button" data-action="copy">複製</button><button type="button" data-action="download">下載</button>';
        menu.append(buttons);
        const sync=()=>{const excerpt=menu.querySelector('[data-option="excerpt"]')?.checked;for(const key of ['thread','fullText']){const box=menu.querySelector(`[data-option="${key}"]`);if(box)box.disabled=!!excerpt;}};
        menu.addEventListener('change',sync);sync();
        const finish=choice=>{
          menu.remove();document.removeEventListener('keydown',onKey,true);document.removeEventListener('pointerdown',onOutside,true);
          resolve(choice);
        };
        const onKey=event=>{if(event.key==='Escape'){event.preventDefault();finish(null);anchor.focus();}};
        const onOutside=event=>{if(!menu.contains(event.target)&&event.target!==anchor)finish(null);};
        buttons.addEventListener('click',event=>{
          const choice=event.target.closest('button[data-action]');
          if(!choice)return;
          event.preventDefault();event.stopPropagation();
          const checked=key=>!!menu.querySelector(`[data-option="${key}"]`)?.checked;
          finish({action:choice.dataset.action,options:{excerpt:checked('excerpt')?selection:null,thread:checked('thread'),fullText:checked('fullText'),footer:checked('footer')}});
        });
        document.body.append(menu);
        const rect=anchor.getBoundingClientRect(),height=menu.offsetHeight;
        const top=rect.bottom+4+height>innerHeight?Math.max(4,rect.top-4-height):rect.bottom+4;
        menu.style.cssText=`position:fixed;left:${Math.round(Math.min(rect.left,innerWidth-menu.offsetWidth-4))}px;top:${Math.round(top)}px;z-index:100000;`;
        document.addEventListener('keydown',onKey,true);document.addEventListener('pointerdown',onOutside,true);
        menu.querySelector('button[data-action]')?.focus();
      });
    }
    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_CAMERA);button.dataset.xmScreenshot=post.id;
      const output=button.querySelector('.xm-media-result');
      let timer=0,held=null;reset(button);
      // Clicking can clear a selection, so remember it as the press starts.
      button.addEventListener('pointerdown',()=>{held=postSelection(article);},true);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        const selection=held||postSelection(article);held=null;
        if(button.disabled||!getEnabled())return;
        const current=postIdentity(article);if(!current)return;
        let action=event.shiftKey?'download':settings.screenshotAction;
        let options={excerpt:settings.screenshotExcerpt?selection:null,thread:settings.screenshotThread,fullText:settings.screenshotFullText,footer:settings.screenshotFooter};
        if(event.altKey){
          const picked=await pickOptions(button,article,options,selection);
          if(!picked)return;
          ({action,options}=picked);
        }
        clearTimeout(timer);button.removeAttribute('data-xm-download-error');
        button.disabled=true;button.setAttribute('aria-busy','true');output.textContent='…';button.title='正在截圖…';
        const blob=capturePost(article,options);
        let message;
        try{
          let copied=false;
          if(action!=='download')copied=await copyImage(blob).then(()=>true,error=>{if(error?.message!=='unsupported')console.warn('[X 極簡] 複製截圖失敗',error);return false;});
          const saved=action!=='copy'||!copied;
          if(saved)saveScreenshot(await blob,screenshotFilename(current));
          else await blob;
          message=copied&&saved?'已複製並下載截圖':copied?'已複製截圖':action==='download'?'已下載截圖':'無法複製圖片，已改為下載';
          setIcon(button,ICON_DONE);output.textContent='';
        }catch(error){
          console.warn('[X 極簡] 截圖失敗',error);
          message=`截圖失敗：${error?.message||'請重試'}`;
          button.setAttribute('data-xm-download-error','');setIcon(button,ICON_ERROR);output.textContent='!';
        }finally{button.disabled=false;button.removeAttribute('aria-busy');}
        button.title=message;button.setAttribute('aria-label',message);button.setAttribute('data-xm-shot-result','');
        timer=setTimeout(()=>reset(button),2500);
      });
      return button;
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
        if(button){if(!button.disabled&&!button.hasAttribute('data-xm-shot-result'))reset(button);tintPostAction(button,slot.native);continue;}
        placePostAction(article,makeButton(article,post,slot.native),slot);
      }
    }
    return {update};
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
    function remove(){host?.remove();host=null;view=null;placed='';}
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
        <h2 id="title">喜歡 X 極簡嗎？</h2>
        <p>到 GitHub 幫專案點個 Star，讓更多人找到它，也是作者繼續維護的動力。</p>
        <div class="row"><a href="${STAR_URL}" target="_blank" rel="noopener noreferrer">前往 GitHub</a><button type="button" data-dismiss>不再顯示</button></div>
        <small>這只是一般連結，腳本不會讀取你的 GitHub 帳號，也不會送出任何資料。</small>
      </div>
      <button type="button" class="dot" aria-label="支持 X 極簡：到 GitHub 點 Star" aria-expanded="false" aria-controls="card" title="支持 X 極簡"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffc107" stroke="#e0a800" stroke-width="1" stroke-linejoin="round" d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/></svg></button>
      <button type="button" class="close" data-dismiss aria-label="關閉 Star 提示，不再顯示" title="關閉，不再顯示">×</button>`;
      const dot=view.querySelector('.dot'),card=view.querySelector('.card');
      const toggle=open=>{card.hidden=!open;dot.setAttribute('aria-expanded',String(open));host.toggleAttribute('data-open',open);};
      dot.addEventListener('click',()=>toggle(card.hidden));
      for(const button of view.querySelectorAll('[data-dismiss]'))button.addEventListener('click',dismiss);
      // Let the link open its tab before the prompt goes away.
      view.querySelector('a').addEventListener('click',()=>setTimeout(dismiss,0));
      view.addEventListener('keydown',event=>{if(event.key==='Escape'&&!card.hidden){toggle(false);dot.focus();}});
      document.body.append(host);
    }
    // Sit beside X's own floating Grok and chat buttons, in the same row.
    function place(){
      let right=35,bottom=12;
      const native=[...document.querySelectorAll(X_FLOATING)].map(element=>element.getBoundingClientRect()).filter(rect=>rect.width&&rect.height);
      if(native.length){
        const left=Math.min(...native.map(rect=>rect.left));
        right=Math.round(document.documentElement.clientWidth-left+12);bottom=Math.max(0,Math.round(document.documentElement.clientHeight-Math.max(...native.map(rect=>rect.bottom))));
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
    return {start,update,setVisible,visible:()=>state==='pending'};
  }
  let liquid=null,magneticCursor=null;
  const sidebarStates=new Map(),sidebarLiquids=[],interfaceGlass=new Map();
  let interfacePaints=new Set();
  const uiClearCache=new WeakMap();
  function glassEngineName(state){return state.engine==='composite'?'完整折射（合成器）':'完整折射（WebGL）';}
  function syncSidebarLiquidUI(){
    if(!dialog.open)return;
    const names={blur:'毛玻璃',solid:'實色背景',off:'未顯示'};
    const text=(!shownBackground()?'兩側：設定背景圖片後才會套用折射':sidebarLiquids.map(effect=>{
      const state=sidebarStates.get(effect.kind);
      return `${effect.label}：${state?.renderer==='webgl'?glassEngineName(state):names[state?.renderer||'off']}${state?.reason?' · '+state.reason:''}`;
    }).join('；'))+([...interfaceGlass.values()].some(record=>['blur','solid'].includes(record.state?.renderer))?'；浮窗／分頁：輕量模式':'');
    const el=$('#sidebar-liquid-state');
    if(el.textContent!==text)el.textContent=text;
  }
  liquid=createLiquidGlass(()=>settings,()=>navImage,()=>themeRGB,state=>{
    const reason=state.reason;
    if((root.dataset.xmLiquid==='solid')!==(state.renderer==='solid'))queueMicrotask(schedule);
    root.dataset.xmLiquid=state.renderer;
    root.dataset.xmLiquidFade=String(state.fade);
    const name=state.renderer==='webgl'?glassEngineName(state):{blur:'毛玻璃',solid:'實色背景',off:shownBackground()?'此頁面未套用效果':settings.background?'背景圖片已關閉':'請先選擇背景圖片'}[state.renderer];
    $('#liquid-state').textContent=`目前：${name}${reason?' · '+reason:''}`;
  },{radius:()=>settings.timelineRadius});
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
    const candidates=active?[...[...document.querySelectorAll(INTERFACE_GLASS),...chatRoot?.querySelectorAll(INTERFACE_GLASS)||[]].filter(isGlassCandidate),...floatingSearch,...(dialog.open?[dialog]:[])].map(element=>{
      if(element!==dialog&&!element.matches('[data-testid="HoverCard"],[data-slot],[data-rootownerid],[role="dialog"],[role="menu"],[role="tooltip"]'))return element;
      return [element,...element.querySelectorAll('div')].find(e=>{const r=e.getBoundingClientRect();if(r.width<160||r.height<32)return false;if(e.hasAttribute('data-xm-ui-glass'))return true;const c=getComputedStyle(e);return parseFloat(c.borderRadius)>=8&&c.backgroundColor!=='rgba(0, 0, 0, 0)';})||element;
    }):[];
    const boxes=new Map();
    const visible=active?candidates.filter(e=>{
      if(!e.isConnected||!floatingSearch.includes(e)&&e.closest('[data-xm-nav-panel],[data-xm-sidebar-surface],article')||e.closest('[data-xm-composer]')&&!e.hasAttribute('data-xm-composer'))return false;
      const b=e.getBoundingClientRect();
      if(!(b.width>0&&b.height>0&&b.right>0&&b.left<innerWidth&&b.bottom>0&&b.top<innerHeight))return false;
      boxes.set(e,b);return true;
    }):[];
    const targets=new Set(visible.filter((e,i)=>visible.indexOf(e)===i&&!visible.some(parent=>parent!==e&&!parent.hasAttribute('data-xm-page-glass')&&parent.contains(e))));
    // Stacked sticky headers (Explore's search row over its tabs) share one pane: the lower one's glass reaches up behind the upper one.
    const headers=[...targets].filter(e=>e.hasAttribute('data-xm-header')),zByHeader=new Map(),covers=new Map();
    if(headers.length>1)for(const h of headers)zByHeader.set(h,parseInt(getComputedStyle(h).zIndex)||0);
    for(const lower of headers)for(const upper of headers){
      const a=boxes.get(upper),b=boxes.get(lower);
      if(upper!==lower&&Math.abs(a.bottom-b.top)<=1.5&&Math.abs(a.left-b.left)<=1.5&&Math.abs(a.right-b.right)<=1.5&&zByHeader.get(upper)>zByHeader.get(lower))covers.set(lower,upper);
    }
    const merged=new Set(covers.values());
    // Read inner clear candidates and initial border radii before writing markers to avoid layout thrash.
    const themeKey=themeRGB.join(' '),nextPaints=new Set(),radii=new Map();
    for(const element of targets){
      if(!interfaceGlass.has(element))radii.set(element,parseFloat(getComputedStyle(element).borderTopLeftRadius)||0);
      if(element.matches('[data-xm-composer],[data-xm-header],[data-xm-home-tabs],[data-xm-page-glass],[role="tablist"]')){
        for(const child of element.querySelectorAll('div,header')){
          if(child.classList.contains('lg-surface'))continue;
          const key=`${themeKey}|${child.getAttribute('class')||''}|${child.style.cssText}|${child.children.length}`;
          let cached=uiClearCache.get(child);
          if(cached&&cached.key===key&&cached.owner===element){
            if(cached.clear)nextPaints.add(child);
            continue;
          }
          if(!isReadingSurface(child)){uiClearCache.set(child,{key,owner:element,clear:false});continue;}
          const ownGlass=child.closest('[data-xm-ui-glass]');
          if(ownGlass&&ownGlass!==element){uiClearCache.set(child,{key,owner:element,clear:false});continue;}
          let clear=child.hasAttribute('data-xm-ui-clear');
          if(!clear){
            const css=getComputedStyle(child),rgb=colorRGB(css.backgroundColor);
            clear=css.backdropFilter!=='none'||!!rgb?.every((c,i)=>c===themeRGB[i]);
          }
          uiClearCache.set(child,{key,owner:element,clear});
          if(clear)nextPaints.add(child);
        }
      }
    }
    for(const [element,record] of interfaceGlass)if(!targets.has(element)){
      record.controller.dispose();unmark(element,'ui-glass');unmark(element,'glass-renderer');unmark(element,'timeline-menu');unmark(element,'ui-floating');unmark(element,'glass-merged');interfaceGlass.delete(element);
    }
    for(const element of targets){
      mark(element,'ui-glass');
      if(merged.has(element))mark(element,'glass-merged');else unmark(element,'glass-merged');
      const floating=element===dialog||!!element.closest('[role="menu"],[role="dialog"],[role="tooltip"],[data-testid="HoverCard"],[data-slot$="-content"],[data-base-ui-focusable][data-open][data-side]');
      if(floating)mark(element,'ui-floating');else unmark(element,'ui-floating');
      const owner=document.getElementById(element.getAttribute('aria-labelledby'));
      if(owner?.matches('[data-pinned-timeline]'))mark(element,'timeline-menu');else unmark(element,'timeline-menu');
      let record=interfaceGlass.get(element);
      if(!record){
        record={state:null,controller:null,above:null};interfaceGlass.set(element,record);
        const radius=radii.get(element)||0;
        record.controller=createLiquidGlass(()=>({...settings,timelineMode:settings.sidebarMode,liquidLite:settings.sidebarLite,tier:settings.sidebarTier,opacity:element===dialog?Math.max(92,settings.sidebarOpacity):floating?Math.max(80,settings.sidebarOpacity):settings.sidebarOpacity,blur:floating?Math.max(12,settings.sidebarBlur):settings.sidebarBlur}),()=>navImage,()=>themeRGB,state=>{
          record.state=state;mark(element,'glass-renderer',state.renderer);syncSidebarLiquidUI();
        },{group:'ui',inset:0,radius,local:true,zIndex:-1,compactEdges:true,highlight:!element.hasAttribute('data-xm-composer'),extendTop:()=>{
          const upper=record.above;if(!upper?.isConnected)return 0;
          const a=upper.getBoundingClientRect(),b=element.getBoundingClientRect();return Math.abs(a.bottom-b.top)<=1.5?b.top-a.top:0;
        }});
      }
      record.above=covers.get(element)||null;
      record.controller.update(element);
    }
    interfacePaints=syncMarks(interfacePaints,nextPaints,'ui-clear');
    syncSidebarLiquidUI();
  }
  for(const [kind,label,selector] of [['nav','左側','[data-xm-nav-panel]'],['right','右側','[data-xm-sidebar-surface]']]){
    const resizing=new WeakSet();
    const controller=createLiquidGlass(()=>({...settings,timelineMode:settings.floatingSidebars&&!resizing.has(markedNavPanel)?settings.sidebarMode:'solid',liquidLite:settings.sidebarLite,tier:settings.sidebarTier,opacity:settings.sidebarOpacity,blur:settings.sidebarBlur}),()=>navImage,()=>{
      const panel=document.querySelector(selector);
      return panel?(getComputedStyle(panel).getPropertyValue('--xm-rail-rgb').match(/[\d.]+/g)?.slice(0,3).map(Number)||themeRGB):themeRGB;
    },state=>{
      if((sidebarStates.get(kind)?.renderer==='solid')!==(state.renderer==='solid'))queueMicrotask(schedule);
      sidebarStates.set(kind,state);mark(document.querySelector(selector),'rail-renderer',state.renderer);syncSidebarLiquidUI();
    },{group:'ui',inset:kind==='right'?0:8,radius:()=>kind==='right'?settings.sidebarRadius:settings.navRadius,local:true,zIndex:-2});
    // Keep the CSS blur while the width changes to avoid rasterizing a new map every frame.
    if(kind==='nav')for(const type of ['transitionrun','transitionend','transitioncancel']){
      document.addEventListener(type,event=>{
        if(event.target!==markedNavPanel||event.propertyName!=='width'||event.pseudoElement)return;
        if(type==='transitionrun')resizing.add(event.target);else resizing.delete(event.target);
        guard('sidebarLiquids',()=>controller.update(markedNavPanel));
      },true);
    }
    sidebarLiquids.push({kind,label,selector,controller});
  }
  audioBalance=createAudioBalance(()=>settings.enabled&&settings.balanceVideoAudio,state=>{
    let message;
    if(!state.enabled)message='已關閉音量平衡，使用播放器原音。';
    else if(state.error)message=state.error;
    else if(state.waitingGesture)message='請點擊播放器以啟用音量平衡。';
    else if(state.active)message='已啟用音量平衡。';
    else if(state.unsafe)message='這段媒體保留原生音訊，音量記憶仍可使用。';
    else message='播放有聲影片後啟用音量平衡。';
    $('#audio-state').textContent=message;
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
