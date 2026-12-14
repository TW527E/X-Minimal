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

//# sourceMappingURL=liquid-glass.iife.js.map