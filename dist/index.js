//#region src/model.ts
var e = [
	-8,
	-7,
	-6,
	-5,
	-4,
	-3,
	-2,
	-1,
	0
], t = [
	-56,
	-48,
	-40,
	-32,
	-24,
	-16,
	-8,
	0
].map((e) => Math.fround(e / 7)), n = 2 ** -4, r = 2 ** -16, i = .25, a = 16384, o = .5, s = 2 ** 15, c = [
	1 / 16,
	4 / 16,
	6 / 16,
	4 / 16,
	1 / 16
], l = 2 / 1.695, u = [
	"eigf",
	"avg-eigf",
	"guided",
	"avg-guided",
	"none"
], d = [
	"norm2",
	"mean",
	"lightness",
	"value",
	"norm1",
	"power",
	"geomean"
], f = {
	bands: [
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0
	],
	curveSmoothing: 0,
	exposureBoost: 0,
	contrastBoost: 0,
	details: "eigf",
	estimator: "norm2",
	iterations: 1,
	blending: 5,
	feathering: 1
};
function p(e) {
	return Math.fround(Math.fround(Math.SQRT2) ** Math.fround(1 + e));
}
function m(e) {
	let t = e.details === "eigf" || e.details === "guided";
	return {
		exposure: 2 ** e.exposureBoost,
		fulcrum: t ? n : 0,
		contrast: t ? 2 ** e.contrastBoost : 1
	};
}
function h(e) {
	return e === "none" ? "none" : e === "guided" || e === "avg-guided" ? "guided" : "eigf";
}
function g(e) {
	return e === "avg-eigf" || e === "avg-guided";
}
function _(e, t) {
	return Math.trunc((Math.fround(Math.fround(e / 100) * t) - 1) / 2) | 0;
}
function ee(e) {
	return l * Math.max(e, 1);
}
function te(e) {
	return 4 * (2 * (e < 4 ? 1 : Math.floor(e / 4)) + 1);
}
function ne(e, t) {
	let n = _(t, a);
	switch (h(e)) {
		case "none": return 0;
		case "eigf": {
			let e = ee(n);
			return Math.min(Math.max(1, Math.ceil(Math.log(3 * e * e + 1) / Math.log(4))), 14);
		}
		case "guided": return Math.min(Math.max(1, Math.ceil(Math.log2(te(n)))), 14);
	}
}
function v(e) {
	let t = ne(e.details, e.blending);
	switch (h(e.details)) {
		case "none": return {
			eigf: 0,
			guided: 0
		};
		case "eigf": return {
			eigf: e.iterations * (t + 1),
			guided: 0
		};
		case "guided": return {
			eigf: 0,
			guided: e.iterations * (2 * t + 2)
		};
	}
}
//#endregion
//#region src/curve.ts
var y = Math.fround;
function b(e) {
	return y(y(2 * y(e)) * y(e));
}
function x(e, t) {
	return y(Math.exp(y(-y(y(e) * y(e)) / t)));
}
function re(n) {
	let r = b(n), i = /* @__PURE__ */ new Float32Array(72);
	for (let n = 0; n < 9; n++) for (let a = 0; a < 8; a++) i[n * 8 + a] = x(y(e[n] - t[a]), r);
	return i;
}
function S(e, t, n, r) {
	if (n < r || r < 2 || n < 2) return null;
	let i = new Float64Array(r * r), a = new Float64Array(r);
	for (let o = 0; o < r; o++) {
		for (let t = 0; t <= o; t++) {
			let a = 0;
			for (let i = 0; i < n; i++) a += e[i * r + o] * e[i * r + t];
			i[o * r + t] = a;
		}
		let s = 0;
		for (let i = 0; i < n; i++) s += e[i * r + o] * t[i];
		a[o] = s;
	}
	if (!(i[0] > 0)) return null;
	let o = new Float64Array(r * r);
	for (let e = 0; e < r; e++) for (let t = 0; t <= e; t++) {
		let n = 0;
		for (let i = 0; i < t; i++) n += o[e * r + i] * o[t * r + i];
		if (e === t) {
			let a = i[e * r + e] - n;
			if (!(a >= 0)) return null;
			o[e * r + t] = Math.sqrt(a);
		} else {
			let a = o[t * r + t];
			if (!(a > 0)) return null;
			o[e * r + t] = (i[e * r + t] - n) / a;
		}
	}
	let s = new Float64Array(r);
	for (let e = 0; e < r; e++) {
		let t = a[e];
		for (let n = 0; n < e; n++) t -= o[e * r + n] * s[n];
		let n = o[e * r + e];
		if (!(n > 0)) return null;
		s[e] = t / n;
	}
	let c = new Float64Array(r);
	for (let e = r - 1; e >= 0; e--) {
		let t = s[e];
		for (let n = r - 1; n > e; n--) t -= o[n * r + e] * c[n];
		let n = o[e * r + e];
		if (!(n > 0)) return null;
		c[e] = t / n;
	}
	let l = Float32Array.from(c);
	return l.every(Number.isFinite) ? l : null;
}
function C(e, t) {
	let n = Float32Array.from(e, (e) => y(2 ** y(e))), r = S(re(t), n, 9, 8);
	return r ? {
		weights: Array.from(r),
		sigma: t,
		valid: !0
	} : {
		weights: Array(8).fill(0),
		sigma: t,
		valid: !1
	};
}
function w(e, n) {
	let r = b(n.sigma), a = y(Math.min(Math.max(e, -8), 0)), o = 0;
	for (let e = 0; e < 8; e++) o = y(o + y(x(y(a - t[e]), r) * n.weights[e]));
	return Math.min(Math.max(o, i), 4);
}
function ie(t) {
	return e.map((e) => w(e, t));
}
function ae(t, n, r, i) {
	let a = b(y(y(y(n) * y(n)) / 2)), o = Float32Array.from(t, (t, n) => y(y(2 ** y(t)) * y(2 ** y(x(y(e[n] - y(r)), a) * y(i))))), s = S(re(n), o, 9, 8);
	return s ? ie({
		weights: Array.from(s),
		sigma: n
	}).map((e) => y(Math.log2(e))) : null;
}
//#endregion
//#region src/measure.ts
var T = Math.fround, E = 512, oe = (e) => T(16 * T(e) / T(E - 1) - 10);
function se(e) {
	let t = new Int32Array(E), n = 0;
	for (let r = 0; r < e.length; r++) {
		let i = e[r];
		if (!Number.isFinite(i)) continue;
		let a = Math.trunc(T(T(T(i + 10) / 16) * E));
		t[Math.min(Math.max(a, 0), E - 1)]++, n++;
	}
	if (n === 0) return null;
	let r = Math.trunc(T(T(n) * T(.05))), i = Math.trunc(T(T(n) * T(1 - T(.95)))), a = 0, o = 0;
	for (let e = 0; e < E; e++) {
		let n = a;
		if (a += t[e], n < r && r <= a) {
			o = e;
			break;
		}
	}
	a = 0;
	let s = 0;
	for (let e = E - 1; e >= 0; e--) {
		let n = a;
		if (a += t[e], n < i && i <= a) {
			s = e;
			break;
		}
	}
	let c = /* @__PURE__ */ new Int32Array(256), l = 1;
	for (let e = 0; e < E; e++) {
		let n = oe(e), r = Math.min(Math.max(Math.trunc(T(T(T(n + 8) / 8) * 256)), 0), 255);
		c[r] += t[e], c[r] > l && (l = c[r]);
	}
	return {
		bins: c,
		max: l,
		first: oe(o),
		last: oe(s),
		count: n
	};
}
function ce(e, t, r, i) {
	let a = T(2 ** T(r)), o = T(2 ** T(i)), s = (e) => T(T(T(T(T(2 ** T(e)) - n) / o) + n) / a), c = s(e), l = s(t), u = T(n - T(2 ** -7)), d = T(T(2 ** -1) - n);
	return {
		fd: c,
		ld: l,
		s1: u,
		s2: d,
		c: o,
		mix: T(T(c * d) + T(l * u))
	};
}
function le(e, t, r, i) {
	let { s1: a, s2: o, mix: s } = ce(e, t, r, i);
	return T(Math.log2(T(T(n * T(a + o)) / s)));
}
function ue(e, t, r) {
	let { fd: i, ld: a, c: o, mix: s } = ce(e, t, r.exposureBoost, r.contrastBoost), c = T(Math.log2(T(T(s / T(n * T(a - i))) / o))), l = T(r.feathering);
	if (r.details === "eigf" && c > 0) {
		let e = T(T(-.0276) + .01823 * l + T(T(T(.7566) - 1) * c));
		l < 5 ? c = T(c + e) : l < 10 && (c = T(c + T(e * T(2 - T(l / 5)))));
	} else r.details === "guided" && c > 0 && (c = T(T(.0235) + T(T(1.1225) * c)));
	return T(T(r.contrastBoost) + c);
}
var de = [
	[
		.076555024,
		.124401914,
		.076555024
	],
	[
		.124401914,
		.196172249,
		.124401914
	],
	[
		.076555024,
		.124401914,
		.076555024
	]
];
function fe(e, t, n, r, i) {
	if (r < 0 || i < 0 || r >= t || i >= n) return null;
	let a = 0;
	for (let o = 0; o < 3; o++) {
		let s = Math.min(Math.max(i - 1 + o, 0), n - 1);
		for (let n = 0; n < 3; n++) {
			let i = Math.min(Math.max(r - 1 + n, 0), t - 1), c = e[s * t + i];
			if (!Number.isFinite(c)) return null;
			a += 2 ** c * de[o][n];
		}
	}
	return Math.log2(a);
}
//#endregion
//#region src/overlay-model.ts
var pe = .25, me = .1;
function he(e) {
	return e.shiftKey ? 1 : e.altKey ? me : pe;
}
function ge(e) {
	let t = e.deltaY === 0 ? e.deltaX : e.deltaY, n = e.deltaMode === 1 ? t * 16 : e.deltaMode === 2 ? t * 120 : t;
	return n === 0 ? 0 : -n;
}
var _e = 100, ve = 33;
function ye() {
	let e = 0;
	return {
		push(t) {
			let n = ge(t);
			if (Math.abs(n) >= ve) return e = 0, Math.sign(n) * Math.max(1, Math.round(Math.abs(n) / _e));
			(n > 0 && e < 0 || n < 0 && e > 0) && (e = 0), e += n;
			let r = Math.trunc(e / _e) || 0;
			return e -= r * _e, r;
		},
		reset() {
			e = 0;
		}
	};
}
function be(e) {
	if (e === null || !Number.isFinite(e)) return "? EV";
	let t = Math.round(e * 10) / 10;
	return `${t >= 0 ? "+" : "−"}${Math.abs(t).toFixed(1)} EV`;
}
var xe = (e) => Math.min(Math.max(e, 0), 1) ** (1 / 2.2);
function Se(e) {
	let t = Math.round(255 * xe(e));
	return `rgb(${t}, ${t}, ${t})`;
}
function Ce(e) {
	return xe(e) > .5 ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)";
}
function we(e) {
	return Math.min(Math.max(.5 * e, -1), 1) * (Math.PI / 2);
}
var D = (e) => (Math.abs(e) < .005 ? 0 : e).toFixed(2);
function Te(e, t) {
	return e === null || !t.valid ? 0 : Math.log2(w(e, t));
}
var Ee = 4, De = 1.5, Oe = .9, ke = .8;
function Ae(e, t) {
	return [
		{
			x1: e + 16,
			y1: t,
			x2: e + 16 + 8,
			y2: t
		},
		{
			x1: e - 16,
			y1: t,
			x2: e - 32 - 16,
			y2: t
		},
		{
			x1: e,
			y1: t + 16,
			x2: e,
			y2: t + 36
		},
		{
			x1: e,
			y1: t - 16,
			x2: e,
			y2: t - 36
		}
	];
}
function je(e, t, n, r) {
	let i = e + 16 + 8, a = r + 8;
	return {
		x: i,
		y: t - a / 2,
		width: n + 8,
		height: a,
		textX: i + Ee,
		textY: t
	};
}
function Me(e, t, n, r) {
	if (r === 0) return "";
	let i = e + n * Math.cos(Math.PI + r), a = t + n * Math.sin(Math.PI + r);
	return `M ${D(e - n)} ${D(t)} A ${n} ${n} 0 0 ${+(r > 0)} ${D(i)} ${D(a)}`;
}
function Ne(e, t) {
	if (!t || t.w <= 0 || t.h <= 0) return null;
	let n = (e.x - t.x) / t.w, r = (e.y - t.y) / t.h;
	return n < 0 || n >= 1 || r < 0 || r >= 1 ? null : {
		x: n,
		y: r
	};
}
//#endregion
//#region src/params.ts
var O = "tone-equalizer", k = `${O}.correction`, Pe = `${O}.mask-view`, Fe = "toneEqualizerMask", A = [
	"b0",
	"b1",
	"b2",
	"b3",
	"b4",
	"b5",
	"b6",
	"b7",
	"b8"
], Ie = [
	...A,
	"smoothing",
	"exposureBoost",
	"contrastBoost",
	"details",
	"estimator",
	"diffusion",
	"diameter",
	"feathering"
], Le = [
	"on",
	"w0",
	"w1",
	"gDenom",
	"fMode",
	"fAverage",
	"fIterations",
	"fLevels",
	"fDrawsEigf",
	"fDrawsGuided",
	"fDiameter",
	"fEps",
	"fExposure",
	"fFulcrum",
	"fContrast",
	"fNorm"
];
function j(e) {
	return `${k}.${e}`;
}
var Re = j("probe"), ze = `${Pe}.mode`, M = {
	band: {
		min: -2,
		max: 2
	},
	smoothing: {
		min: -2.33,
		max: 1.67
	},
	boost: {
		min: -16,
		max: 16
	},
	iterations: {
		min: 1,
		max: 20
	},
	blending: {
		min: .01,
		max: 100
	},
	feathering: {
		min: .01,
		max: 1e4
	}
}, N = (e, t) => Math.min(Math.max(e, t.min), t.max);
function P(e, t) {
	let n = e[j(t)];
	return typeof n == "number" && Number.isFinite(n) ? n : null;
}
function Be(e, t, n) {
	let r = P(e, t);
	return r !== null && Number.isInteger(r) && r >= 0 && r < n.length ? n[r] : n[0];
}
function F(e) {
	let t = (t, n, r) => N(n + (P(e, t) ?? 0), r);
	return {
		bands: A.map((t) => N(P(e, t) ?? 0, M.band)),
		curveSmoothing: N(P(e, "smoothing") ?? 0, M.smoothing),
		exposureBoost: N(P(e, "exposureBoost") ?? 0, M.boost),
		contrastBoost: N(P(e, "contrastBoost") ?? 0, M.boost),
		details: Be(e, "details", u),
		estimator: Be(e, "estimator", d),
		iterations: Math.round(t("diffusion", f.iterations, M.iterations)),
		blending: t("diameter", f.blending, M.blending),
		feathering: t("feathering", f.feathering, M.feathering)
	};
}
function Ve(e) {
	let t = {};
	return A.forEach((n, r) => {
		t[j(n)] = e.bands[r];
	}), t[j("smoothing")] = e.curveSmoothing, t[j("exposureBoost")] = e.exposureBoost, t[j("contrastBoost")] = e.contrastBoost, t[j("details")] = u.indexOf(e.details), t[j("estimator")] = d.indexOf(e.estimator), t[j("diffusion")] = e.iterations - f.iterations, t[j("diameter")] = e.blending - f.blending, t[j("feathering")] = e.feathering - f.feathering, t;
}
function He(e) {
	let t = h(e.details), n = m(e), r = v(e);
	return {
		[j("fMode")]: t === "none" ? 0 : t === "guided" ? 1 : 2,
		[j("fAverage")]: +!!g(e.details),
		[j("fIterations")]: e.iterations,
		[j("fLevels")]: ne(e.details, e.blending),
		[j("fDrawsEigf")]: r.eigf,
		[j("fDrawsGuided")]: r.guided,
		[j("fDiameter")]: e.blending / 100,
		[j("fEps")]: 1 / e.feathering,
		[j("fExposure")]: n.exposure,
		[j("fFulcrum")]: n.fulcrum,
		[j("fContrast")]: n.contrast,
		[j("fNorm")]: d.indexOf(e.estimator)
	};
}
function Ue(e) {
	return {
		[j("on")]: 1,
		[j("w0")]: e.weights.slice(0, 4),
		[j("w1")]: e.weights.slice(4, 8),
		[j("gDenom")]: 1 / (2 * e.sigma * e.sigma)
	};
}
function We() {
	let e = {};
	for (let t of Le) e[j(t)] = t === "w0" || t === "w1" ? [
		0,
		0,
		0,
		0
	] : 0;
	return e;
}
function I(e) {
	return C(e.bands, p(e.curveSmoothing));
}
function Ge(e, t = I(e)) {
	return e.bands.some((e) => e !== 0) && t.valid;
}
function Ke(e) {
	let t = Ve(F(Ve(e)));
	return {
		edit: t,
		read: F(t)
	};
}
function L(e) {
	let { edit: t, read: n } = Ke(e), r = I(n);
	return {
		...t,
		...Ge(n, r) ? {
			...He(n),
			...Ue(r)
		} : We()
	};
}
function qe() {
	return L(f);
}
var Je = (e, t) => Array.isArray(t) ? Array.isArray(e) && e.length === t.length && e.every((e, n) => e === t[n]) : e === t;
function Ye(e) {
	if (!Ie.some((t) => j(t) in e)) return null;
	let t = L(F(e));
	return Object.entries(t).every(([t, n]) => Je(e[t], n)) ? null : t;
}
function Xe(e) {
	return {
		...He(Ke(e).read),
		[Re]: 1
	};
}
//#endregion
//#region src/runtime.ts
var Ze = null;
function Qe(e) {
	Ze = e;
}
function R() {
	if (!Ze) throw Error("[tone-equalizer] api() called before activate()");
	return Ze;
}
function z(e, t, ...n) {
	return R().react.createElement(e, t, ...n);
}
//#endregion
//#region src/schedule.ts
function $e(e, t) {
	let n = !1, r = !1, i = !1, a = null, o = -Infinity, s = () => {
		a = null, !n && (r = !0, o = Date.now(), e().catch(() => void 0).finally(() => {
			r = !1, i && !n && (i = !1, c());
		}));
	}, c = () => {
		if (!n) {
			if (r) {
				i = !0;
				return;
			}
			a === null && (a = setTimeout(s, Math.max(0, t - (Date.now() - o))));
		}
	};
	return {
		request: c,
		stop() {
			n = !0, i = !1, a !== null && clearTimeout(a), a = null;
		}
	};
}
//#endregion
//#region src/store.ts
var et = null;
function tt() {
	et = R().stores.create((e) => ({
		probe: null,
		cursor: null,
		adjusting: !1,
		showMask: !1,
		unstable: !1,
		setProbe: (t) => e({ probe: t }),
		setCursor: (t) => e({ cursor: t }),
		setAdjusting: (t) => e(t ? { adjusting: t } : {
			adjusting: t,
			cursor: null
		}),
		setShowMask: (t) => e({ showMask: t }),
		setUnstable: (t) => e({ unstable: t })
	}));
}
function B() {
	if (!et) throw Error("[tone-equalizer] store() called before activate()");
	return et;
}
function nt(e, t, n) {
	let r = new Float32Array(t * n);
	for (let i = 0; i < t * n; i++) {
		let t = 4 * i;
		r[i] = e[t + 2] < 128 ? NaN : -16 + 24 * (e[t] * 256 + e[t + 1]) / 65535;
	}
	return r;
}
function rt(e) {
	return {
		...e,
		...Xe(F(e)),
		[ze]: 2
	};
}
function it(e) {
	return {
		...Xe(F(e)),
		[ze]: 1
	};
}
var V = null;
function at(e) {
	let { width: t, height: n } = e;
	if (t < 2 || n < 2) return null;
	V ||= new OffscreenCanvas(t, n), V.width !== t && (V.width = t), V.height !== n && (V.height = n);
	let r = V.getContext("2d", { willReadFrequently: !0 });
	return r ? (r.clearRect(0, 0, t, n), r.drawImage(e, 0, 0), {
		data: r.getImageData(0, 0, t, n).data,
		width: t,
		height: n
	}) : null;
}
function ot(e, t) {
	let n = nt(e.data, e.width, e.height);
	return {
		width: e.width,
		height: e.height,
		ev: n,
		histogram: se(n),
		signature: t
	};
}
var H = (e) => e.previewParamBag ?? e.paramBag, st = (e) => JSON.stringify(Xe(F(e)));
function ct(e) {
	return JSON.stringify(e, (e, t) => typeof t == "object" && t && !Array.isArray(t) ? Object.fromEntries(Object.entries(t).sort(([e], [t]) => e < t ? -1 : +(e > t))) : t);
}
var lt = /* @__PURE__ */ new WeakMap();
function ut(e) {
	let t = lt.get(e);
	return t === void 0 && (t = ct(e), lt.set(e, t)), t;
}
var dt = `${k}.`;
function U(e) {
	let t = H(e), n = {};
	for (let [e, r] of Object.entries(t)) !e.startsWith(dt) && e !== ze && (n[e] = r);
	return JSON.stringify([
		e.photoId,
		ut(e.previewParams ?? e.params),
		ct(n),
		st(t)
	]);
}
function ft(e, t) {
	let n = H(e), r = H(t);
	return n !== r && st(n) !== st(r);
}
var pt = (e) => e instanceof Error ? e.message : String(e);
function mt(e) {
	let t = !1, n = null, r = null, i = (e, t) => {
		n !== e && (n = e, console.warn(`[tone-equalizer] ${t}`));
	}, a = (e, t) => {
		r !== e && (r = e, console.debug(`[tone-equalizer] ${t}`));
	}, o = $e(async () => {
		let r = e.develop.getState(), o = r.photoId;
		if (!o) return;
		let s = U(r), c = null, l = null, u = null;
		try {
			c = await e.render(o, r.previewParams ?? r.params, rt(H(r))), c || (u = `no exposure reading yet for photo ${o}: the host returned no frame (expected while a RAW is still decoding)`);
		} catch (e) {
			c = null, l = `no exposure reading for photo ${o}: the render threw: ${pt(e)}`;
		}
		let d = !t && e.develop.getState().photoId === o, f = null;
		try {
			let t = c && d ? e.readback(c) : null;
			f = t ? ot(t, s) : null, c && d && !t && (l = `no exposure reading for photo ${o}: the frame read back blank`);
		} catch (e) {
			f = null, l = `no exposure reading for photo ${o}: reading the frame back threw: ${pt(e)}`;
		} finally {
			c?.close();
		}
		d && (f && n === o && (n = null), !f && l && i(o, l), !f && u && a(o, u), e.publish(f));
	}, e.throttleMs ?? 150), s = e.develop.subscribe((t, i) => {
		if (!t.photoId) {
			i.photoId && e.publish(null);
			return;
		}
		t.photoId !== i.photoId && (n = null, r = null, e.publish(null)), (t.photoId !== i.photoId || t.histogram !== i.histogram || ft(i, t)) && o.request();
	});
	return o.request(), () => {
		t = !0, o.stop(), s(), e.publish(null);
	};
}
function ht() {
	let e = R();
	return mt({
		develop: e.stores.useDevelopStore,
		render: (t, n, r) => e.develop.renderPhotoFrame(t, n, r, { lossless: !0 }),
		readback: at,
		publish: (e) => B().getState().setProbe(e)
	});
}
var gt = "Tone Equalizer scroll", _t = "tone-equalizer-hatch", vt = 10, yt = 6;
function bt(e) {
	let t = R().react.useMemo(() => I(F(e.paramBag)), [e.paramBag]), { x: n, y: r } = e.cursor.local, i = e.cursor.ev, a = i === null ? 0 : 2 ** i, o = Te(i, t), s = a * 2 ** o, c = Ce(s), l = (e, t) => z("line", {
		key: t,
		...e,
		style: {
			stroke: c,
			strokeWidth: De
		}
	}), u = (e, t, i) => [
		z("circle", {
			key: i,
			cx: n,
			cy: r,
			r: e,
			style: {
				fill: Se(t),
				fillOpacity: Oe
			}
		}),
		t > 1 ? z("circle", {
			key: `${i}-hatch`,
			cx: n,
			cy: r,
			r: e,
			style: { fill: `url(#${_t})` }
		}) : null,
		z("circle", {
			key: `${i}-outline`,
			cx: n,
			cy: r,
			r: e,
			style: {
				fill: "none",
				stroke: c,
				strokeWidth: 1
			}
		})
	], d = be(i), f = je(n, r, yt * d.length, vt);
	return z("svg", { style: {
		position: "absolute",
		left: 0,
		top: 0,
		width: "100%",
		height: "100%",
		overflow: "visible",
		pointerEvents: "none"
	} }, z("defs", null, z("pattern", {
		id: _t,
		width: 4,
		height: 4,
		patternUnits: "userSpaceOnUse",
		patternTransform: "rotate(45)"
	}, z("line", {
		x1: 0,
		y1: 0,
		x2: 0,
		y2: 4,
		style: {
			stroke: c,
			strokeWidth: 1
		}
	}))), z("path", {
		d: Me(n, r, 32, we(o)),
		style: {
			fill: "none",
			stroke: c,
			strokeWidth: 8
		}
	}), ...Ae(n, r).map(l), ...u(16, a, "before"), ...u(8, s, "after"), z("rect", {
		x: f.x,
		y: f.y,
		width: f.width,
		height: f.height,
		style: { fill: `rgba(0, 0, 0, ${ke})` }
	}), z("text", {
		x: f.textX,
		y: f.textY,
		style: {
			fill: "rgb(255, 255, 255)",
			fontSize: vt,
			fontFamily: "sans-serif",
			dominantBaseline: "central"
		}
	}, d));
}
function xt(e) {
	let { useEffect: t, useRef: n, useState: r } = R().react, i = B()((e) => e.adjusting), a = B()((e) => e.cursor), o = R().stores.useDevelopStore, s = o((e) => e.paramBag), c = R().develop.useDevelopOverlay(), l = n(null), [u] = r(ye), d = n(null), f = n(!1), m = () => {
		d.current = null, u.reset(), f.current && (f.current = !1, o.getState().commitEdit(gt));
	}, h = () => {
		d.current !== null && clearTimeout(d.current), d.current = setTimeout(m, 400);
	}, g = () => {
		d.current !== null && (clearTimeout(d.current), m());
	};
	t(() => g, []);
	let _ = (e, t) => {
		let n = F(o.getState().paramBag), r = ae(n.bands, p(n.curveSmoothing), e, t);
		return B().getState().setUnstable(r === null), r ? (o.getState().setDynParams(L({
			...n,
			bands: r
		})), f.current = !0, !0) : !1;
	};
	return t(() => {
		let e = l.current;
		if (!e || !i) return;
		let t = (e) => {
			if (e.ctrlKey || e.metaKey) return;
			let t = B().getState().cursor;
			if (!t || t.ev === null || e.deltaX === 0 && e.deltaY === 0) return;
			e.preventDefault(), e.stopPropagation(), h();
			let n = u.push(e), r = Math.sign(n) * he(e);
			for (let e = 0; e < Math.abs(n) && _(t.ev, r); e++);
		};
		return e.addEventListener("wheel", t, { passive: !1 }), () => e.removeEventListener("wheel", t);
	}, [i]), i ? z("div", {
		ref: l,
		"data-testid": "te-adjust",
		style: {
			position: "absolute",
			inset: 0,
			cursor: a ? "none" : R().cursors.resolve("crosshair")
		},
		onPointerMove: (e) => {
			let t = R().develop.framePoint(e.currentTarget, e.clientX, e.clientY), n = c.imageRect, r = Ne(t, n);
			if (n && !r) {
				B().getState().setCursor(null);
				return;
			}
			let i = B().getState().probe, a = r && i ? fe(i.ev, i.width, i.height, Math.min(i.width - 1, Math.floor(r.x * i.width)), Math.min(i.height - 1, Math.floor(r.y * i.height))) : null;
			B().getState().setCursor({
				ev: a,
				local: t
			});
		},
		onPointerLeave: () => B().getState().setCursor(null)
	}, a ? z(bt, {
		cursor: a,
		paramBag: s
	}) : null) : null;
}
function St() {
	let { useEffect: e, useRef: t, useState: n } = R().react, r = B()((e) => e.showMask), i = R().develop.useDevelopOverlay(), a = R().stores.useDevelopStore, o = a((e) => r ? U(e) : ""), s = t(null), c = t(null), l = t(i.nonce), u = t(null), [d, f] = n(null);
	l.current = i.nonce, e(() => {
		if (!r) {
			u.current?.close(), u.current = null, f(null);
			return;
		}
		let e = !0, t = $e(async () => {
			let t = l.current, n = a.getState(), r = await R().develop.captureFrame(n.previewParams ?? n.params, {
				asShown: !0,
				paramBag: it(H(n))
			});
			if (!e) {
				r.close();
				return;
			}
			u.current?.close(), u.current = r, f({
				bitmap: r,
				nonce: t
			});
		}, 150);
		return c.current = t, t.request(), () => {
			e = !1, t.stop(), c.current = null;
		};
	}, [r]), e(() => {
		c.current?.request();
	}, [o, i.nonce]), e(() => () => {
		u.current?.close(), u.current = null;
	}, []);
	let p = r && d !== null && d.nonce === i.nonce && i.rect !== null;
	return e(() => {
		let e = s.current;
		e && d && p && (e.width = d.bitmap.width, e.height = d.bitmap.height, e.getContext("2d")?.drawImage(d.bitmap, 0, 0));
	}, [d, p]), !p || !i.rect ? null : z("canvas", {
		ref: s,
		"data-testid": "te-mask",
		style: {
			position: "absolute",
			left: i.rect.x,
			top: i.rect.y,
			width: i.rect.w,
			height: i.rect.h,
			pointerEvents: "none"
		}
	});
}
function Ct() {
	let { useEffect: e } = R().react, t = B()((e) => e.adjusting), n = R().develop.useCanvasToolHeld();
	return e(() => {
		t && !n && B().getState().setAdjusting(!1);
	}, [t, n]), null;
}
var wt = {
	overlay: xt,
	zoomable: !0,
	onEscape: () => B().getState().setAdjusting(!1)
};
function Tt() {
	return B().subscribe((e, t) => {
		e.adjusting !== t.adjusting && R().develop.setCanvasTool(e.adjusting ? wt : null);
	});
}
function Et() {
	return z("div", { style: {
		position: "absolute",
		inset: 0,
		pointerEvents: "none"
	} }, z(St, null), z(Ct, null));
}
//#endregion
//#region src/graph-model.ts
var Dt = 8, Ot = e.map((e) => (e - -8) / Dt), W = (e) => e === 0 ? "+0 EV" : `−${-e} EV`, kt = (t, n) => e.flatMap((e, r) => t[r] === n[r] ? [] : [`${W(e)} ${At(n[r])}`]).join(" · "), At = (e) => `${e > 0 ? "+" : e < 0 ? "−" : ""}${Math.abs(e).toFixed(2)} EV`;
function jt(t) {
	let n = Math.round(t - -8) + 0;
	return n < 0 || n >= e.length ? null : Math.abs(t - e[n]) <= .45 ? n : null;
}
function Mt(e) {
	return e / Math.SQRT2 / Dt;
}
function Nt(e, t) {
	return Array.from(e.bins, (n) => n / e.max * .96 * t);
}
function Pt(e) {
	return {
		highlights: e.last > -.1,
		shadows: e.first < -7.9
	};
}
function Ft(e) {
	let t = ["Drag to shape the curve; double-click to reset it"];
	return e?.highlights && t.push("Top-right mark: the brightest 5 % of the mask reaches 0 EV, past the last band; lower Mask exposure or Mask contrast to bring it in"), e?.shadows && t.push("Top-left mark: the darkest 5 % of the mask reaches −8 EV, past the first band; raise Mask exposure or lower Mask contrast to bring it in"), t.join("\n");
}
function It(e) {
	return {
		position: (Math.min(Math.max(e, -8), 0) - -8) / Dt,
		outside: e < -8 || e > 0
	};
}
//#endregion
//#region src/Graph.ts
var Lt = 8, Rt = [M.band.min, M.band.max], zt = e.map(W), Bt = {
	x: e.map((e, t) => ({
		at: Ot[t],
		label: e === 0 ? "+0" : `−${-e}`
	})),
	y: [
		2,
		1,
		0,
		-1,
		-2
	].map((e) => ({
		at: e,
		label: e > 0 ? `+${e}` : e < 0 ? `−${-e}` : "0"
	}))
}, Vt = .16;
function Ht(e, t, n) {
	e.beginPath(), e.moveTo(t, n - 4), e.lineTo(t + 4, n + 3), e.lineTo(t - 4, n + 3), e.closePath(), e.fill();
}
function Ut(e, t, n, r) {
	let i = Nt(n, t.height), a = t.top + t.height;
	e.fillStyle = r.fill, e.globalAlpha = Vt, e.beginPath(), e.moveTo(t.left, a), i.forEach((n, r) => e.lineTo(t.left + r / (i.length - 1) * t.width, a - n)), e.lineTo(t.left + t.width, a), e.closePath(), e.fill(), e.globalAlpha = 1;
}
function Wt(e, t, n, r, i) {
	if (n) {
		let r = Pt(n);
		e.fillStyle = i.warn, r.highlights && Ht(e, t.left + t.width - 8, t.top + 8), r.shadows && Ht(e, t.left + 8, t.top + 8);
	}
	if (r === null) return;
	let a = It(r), o = t.x(a.position);
	e.strokeStyle = a.outside ? i.warn : i.fg, e.lineWidth = a.outside ? 3 : 1, e.beginPath(), e.moveTo(o, t.top), e.lineTo(o, t.top + t.height), e.stroke();
}
function Gt() {
	let { BandCurveEditor: e } = R().components, t = R().develop.useParamScope(), n = t.maskId !== null, r = B()((e) => n ? null : e.probe?.histogram ?? null), i = B()((e) => n ? null : e.cursor?.ev ?? null), a = B()((e) => e.unstable) && !n, o = (e) => {
		n || B().getState().setUnstable(e);
	}, s = R().ui.useResolvedTokens(), c = {
		fg: s.textPrimary,
		fill: s.textMuted,
		warn: s.warning
	}, l = F(t.getParams()), u = I(l), d = l.bands.every((e) => e === 0), m = {
		values: l.bands,
		label: "Exposure correction",
		color: a || !u.valid ? c.warn : void 0,
		baseline: 0,
		evaluate: (e) => d ? 0 : Math.log2(w(-8 + e * Lt, u))
	}, h = R().react.useRef(null), g = (e) => {
		let n = F(t.getParams());
		h.current ??= n.bands, t.setParams(L({
			...n,
			bands: e
		}));
	}, _ = (e) => {
		let n = kt(h.current ?? l.bands, F(t.getParams()).bands);
		h.current = null, t.commit(e, { detail: n });
	};
	return z(e, {
		label: "Tone equalizer curve",
		positions: Ot,
		curves: [m],
		range: Rt,
		pull: {
			kind: "step",
			step: (e, n, r) => {
				let i = F(t.getParams()), a = ae(i.bands, p(i.curveSmoothing), -8 + n * Lt, r);
				return o(a === null), a;
			}
		},
		radius: Mt(u.sigma),
		bandLabels: zt,
		formatValue: At,
		readout: !0,
		ticks: Bt,
		highlight: i === null ? void 0 : jt(i) ?? void 0,
		title: Ft(r && Pt(r)),
		paintBackground: r ? (e, t) => Ut(e, t, r, c) : void 0,
		paintOverlay: (e, t) => Wt(e, t, r, i, c),
		onChange: (e) => g(e),
		onCommit: () => _("Tone Equalizer curve"),
		onReset: () => {
			g(f.bands), o(!1), _("Tone Equalizer reset curve");
		}
	});
}
//#endregion
//#region src/presets.ts
var G = Math.fround;
function Kt(e) {
	let t = G(e), n = G(G(5 / 3) * t);
	return [
		t,
		n,
		n,
		t,
		0,
		-t,
		-n,
		-n,
		-t
	];
}
function qt(e) {
	let t = G(e), n = (e) => G(G(e / 9) * t);
	return [
		-n(15),
		-n(14),
		-n(12),
		-n(8),
		0,
		n(8),
		n(12),
		n(14),
		n(15)
	];
}
var Jt = [
	0,
	.15,
	.6,
	1.15,
	1.33,
	1.15,
	.6,
	.15,
	0
], K = (e, t) => ({
	name: e,
	params: {
		...f,
		...t
	}
}), q = (e, t, n, r, i) => ({
	details: e,
	estimator: "norm2",
	exposureBoost: -1.57,
	blending: t,
	feathering: n,
	iterations: r,
	bands: Kt(i)
}), Yt = (e) => ({
	details: "none",
	estimator: "norm2",
	exposureBoost: -1.57,
	blending: 5,
	feathering: 500,
	iterations: 1,
	bands: qt(e)
}), Xt = [
	K("Simple tone curve", {
		details: "none",
		estimator: "power",
		exposureBoost: -.5
	}),
	K("Mask blending | all purposes", {
		details: "eigf",
		estimator: "norm2"
	}),
	K("Mask blending | people with backlight", {
		details: "eigf",
		estimator: "norm2",
		blending: 1,
		feathering: 10,
		iterations: 3
	}),
	K("Compress shadows/highlights | EIGF | strong", q("eigf", 2, 20, 5, .65)),
	K("Compress shadows/highlights | GF | strong", q("guided", 2, 500, 5, .65)),
	K("Compress shadows/highlights | EIGF | medium", q("eigf", 3, 7, 3, .45)),
	K("Compress shadows/highlights | GF | medium", q("guided", 3, 500, 3, .45)),
	K("Compress shadows/highlights | EIGF | soft", q("eigf", 5, 1, 1, .25)),
	K("Compress shadows/highlights | GF | soft", q("guided", 5, 500, 1, .25)),
	K("Contrast tone curve | soft", Yt(.25)),
	K("Contrast tone curve | medium", Yt(.45)),
	K("Contrast tone curve | strong", Yt(.65)),
	K("Relight: fill-in", {
		details: "eigf",
		estimator: "norm2",
		exposureBoost: -.5,
		bands: Jt
	})
], Zt = [
	{
		value: "simple",
		label: "Simple"
	},
	{
		value: "advanced",
		label: "Advanced"
	},
	{
		value: "masking",
		label: "Masking"
	}
], Qt = e.map((e, t) => ({
	label: W(e),
	min: M.band.min,
	max: M.band.max,
	hardMin: M.band.min,
	hardMax: M.band.max,
	step: .01,
	read: (e) => e.bands[t],
	write: (e, n) => ({
		...e,
		bands: e.bands.map((e, r) => r === t ? n : e)
	}),
	commitLabel: W(e)
})), $t = {
	label: "Curve smoothing",
	min: -1,
	max: 1,
	hardMin: M.smoothing.min,
	hardMax: M.smoothing.max,
	step: .01,
	read: (e) => e.curveSmoothing,
	write: (e, t) => ({
		...e,
		curveSmoothing: t
	}),
	commitLabel: "curve smoothing"
}, en = {
	label: "Mask exposure",
	min: -4,
	max: 4,
	hardMin: M.boost.min,
	hardMax: M.boost.max,
	step: .01,
	read: (e) => e.exposureBoost,
	write: (e, t) => ({
		...e,
		exposureBoost: t
	}),
	commitLabel: "mask exposure",
	tooltip: "Mask exposure compensation"
}, tn = {
	label: "Mask contrast",
	min: -2,
	max: 2,
	hardMin: M.boost.min,
	hardMax: M.boost.max,
	step: .01,
	read: (e) => e.contrastBoost,
	write: (e, t) => ({
		...e,
		contrastBoost: t
	}),
	commitLabel: "mask contrast",
	tooltip: "Mask contrast compensation"
}, nn = {
	label: "Filter diffusion",
	min: 1,
	max: 5,
	hardMin: M.iterations.min,
	hardMax: M.iterations.max,
	step: 1,
	read: (e) => e.iterations,
	write: (e, t) => ({
		...e,
		iterations: Math.round(t)
	}),
	commitLabel: "filter diffusion"
}, rn = {
	label: "Smoothing diameter",
	min: 1,
	max: 45,
	hardMin: M.blending.min,
	hardMax: M.blending.max,
	step: .1,
	read: (e) => e.blending,
	write: (e, t) => ({
		...e,
		blending: t
	}),
	commitLabel: "smoothing diameter"
}, an = {
	label: "Feathering",
	min: .1,
	max: 50,
	hardMin: M.feathering.min,
	hardMax: M.feathering.max,
	step: .01,
	read: (e) => e.feathering,
	write: (e, t) => ({
		...e,
		feathering: t
	}),
	commitLabel: "feathering",
	tooltip: "Edges refinement/feathering"
};
function on(e, t) {
	return {
		min: Math.max(e.hardMin, Math.min(e.min, t)),
		max: Math.min(e.hardMax, Math.max(e.max, t))
	};
}
var sn = (e) => (String(e).split(".")[1] ?? "").length;
function cn(e, t) {
	return Number(t.toFixed(sn(e.step)));
}
var ln = [
	{
		value: "mean",
		label: "RGB average"
	},
	{
		value: "lightness",
		label: "HSL lightness"
	},
	{
		value: "value",
		label: "HSV value / RGB max"
	},
	{
		value: "norm1",
		label: "RGB sum"
	},
	{
		value: "norm2",
		label: "RGB euclidean norm"
	},
	{
		value: "power",
		label: "RGB power norm"
	},
	{
		value: "geomean",
		label: "RGB geometric mean"
	}
], un = [
	{
		value: "none",
		label: "No"
	},
	{
		value: "avg-guided",
		label: "Averaged guided filter"
	},
	{
		value: "guided",
		label: "Guided filter"
	},
	{
		value: "avg-eigf",
		label: "Averaged EIGF"
	},
	{
		value: "eigf",
		label: "EIGF"
	}
];
function dn(e) {
	return {
		filter: e !== "none",
		contrast: e === "eigf" || e === "guided"
	};
}
var fn = "The interpolation is unstable, decrease the curve smoothing", pn = "Scroll over the image to change the tone there: Shift for 1 EV steps, Alt for 0.1 EV. Esc stops.", mn = (e) => Number.isFinite(e) ? e : null;
function hn(e, t) {
	return e && e.signature === t ? e.histogram : null;
}
function gn() {
	let e = R().settings.get("tab", "simple");
	return Zt.find((t) => t.value === e)?.value ?? "simple";
}
function _n() {
	let { useEffect: e, useState: t } = R().react, { Slider: n } = R().components, { Button: r, Field: i, Row: a, SegmentedControl: o, Select: s, Stack: c, Toggle: l } = R().ui, u = R().stores.useDevelopStore, d = R().develop.useParamScope(), p = d.maskId !== null, [m, h] = t(gn), g = B()((e) => e.probe), _ = u((e) => m === "advanced" && !p ? U(e) : ""), ee = B()((e) => e.showMask), te = B()((e) => e.adjusting), ne = B()((e) => e.unstable) && !p, v = F(d.getParams()), y = dn(v.details), b = m === "advanced" && (ne || !I(v).valid && v.bands.some((e) => e !== 0));
	e(() => {
		if (p) return;
		let e = ht();
		return () => {
			e();
			let t = B().getState();
			t.setShowMask(!1), t.setAdjusting(!1);
		};
	}, [p]), e(() => {
		if (!b) return;
		let e = R().ui.notify({
			message: fn,
			tone: "warning"
		});
		return () => e.close();
	}, [b]);
	let x = () => F(d.getParams()), re = () => hn(B().getState().probe, U(u.getState())), S = (e) => {
		p || B().getState().setUnstable(!1), d.setParams(L(e));
	}, C = (e, t) => d.commit(`Tone Equalizer ${e}`, t ? { detail: t } : void 0), w = (e) => {
		let t = cn(e, e.read(v)), r = on(e, t);
		return z(n, {
			key: e.label,
			label: e.label,
			title: e.tooltip,
			value: t,
			min: r.min,
			max: r.max,
			step: e.step,
			defaultValue: e.read(f),
			onChange: (t) => S(e.write(x(), t)),
			onCommit: () => C(e.commitLabel)
		});
	}, ie = (e, t, n, r, a) => z(i, {
		key: e,
		label: e
	}, z(s, {
		value: t,
		ariaLabel: e,
		options: n.map((e) => ({
			value: e.value,
			label: e.label
		})),
		onChange: (e) => {
			let t = n.find((t) => t.value === e);
			t && (S(r(t.value)), C(a));
		}
	})), ae = (e, t, n, i, a) => z(r, {
		size: "sm",
		disabled: !e,
		"aria-label": n,
		title: e ? n : "Wait for the preview to finish recomputing",
		onClick: () => {
			let e = re();
			if (!e) return;
			let t = a(e);
			t && (S(t), C(i));
		}
	}, t), T = {
		simple: () => [z(c, {
			key: "bands",
			gap: 2
		}, ...Qt.map(w))],
		advanced: () => {
			let e = hn(g, _) !== null, t = ae(e, "Auto exposure", "Auto-adjust the mask exposure", "auto mask exposure", (e) => {
				let t = x(), n = mn(le(e.first, e.last, t.exposureBoost, t.contrastBoost));
				return n === null ? null : {
					...t,
					exposureBoost: n
				};
			}), n = ae(e, "Auto contrast", "Auto-adjust the mask contrast", "auto mask contrast", (e) => {
				let t = x(), n = mn(ue(e.first, e.last, t));
				return n === null ? null : {
					...t,
					contrastBoost: n
				};
			});
			return [
				z(Gt, { key: "graph" }),
				z(c, {
					key: "sliders",
					gap: 2
				}, w($t), w(en), y.contrast ? w(tn) : null),
				p ? null : z(a, {
					key: "auto",
					gap: 6,
					justify: "flex-end"
				}, t, y.contrast ? n : null)
			];
		},
		masking: () => [
			ie("Luminance estimator", v.estimator, ln, (e) => ({
				...x(),
				estimator: e
			}), "luminance estimator"),
			ie("Preserve details", v.details, un, (e) => ({
				...x(),
				details: e
			}), "preserve details"),
			y.filter ? z(c, {
				key: "filter",
				gap: 2
			}, w(nn), w(rn), w(an)) : null
		]
	}, E = z(s, {
		value: "",
		placeholder: "Preset",
		ariaLabel: "Preset",
		options: Xt.map((e) => ({
			value: e.name,
			label: e.name
		})),
		onChange: (e) => {
			let t = Xt.find((t) => t.name === e);
			t && (S(t.params), C("preset", t.name));
		}
	});
	return z(c, {
		gap: 6,
		style: p ? void 0 : { padding: 12 }
	}, E, z(o, {
		value: m,
		size: "sm",
		options: Zt.map((e) => ({
			value: e.value,
			label: e.label
		})),
		onChange: (e) => {
			let t = Zt.find((t) => t.value === e);
			t && (h(t.value), R().settings.set("tab", t.value));
		}
	}), z(c, { gap: 4 }, ...T[m]()), p ? null : z(l, {
		label: "Display exposure mask",
		checked: ee,
		onChange: (e) => B().getState().setShowMask(e)
	}), p ? null : z(l, {
		label: "Adjust on image",
		title: pn,
		checked: te,
		onChange: (e) => B().getState().setAdjusting(e)
	}));
}
//#endregion
//#region src/glsl.ts
function vn(e) {
	let t = e.toPrecision(10);
	if (/e/i.test(t)) {
		let [e, n] = t.split(/e/i);
		return `${e.includes(".") ? e : `${e}.0`}e${Number(n)}`;
	}
	return t.includes(".") ? t.replace(/0+$/, "").replace(/\.$/, ".0") : `${t}.0`;
}
var J = vn, yn = J(r), bn = `
float teFloor(float v) { return v > ${yn} ? v : ${yn}; }
float teNorm(vec3 p) {
  if (fNorm == 0) return length(p);
  if (fNorm == 1) return (p.r + p.g + p.b) / 3.0;
  if (fNorm == 2) return (max(max(p.r, p.g), p.b) + min(min(p.r, p.g), p.b)) / 2.0;
  if (fNorm == 3) return max(max(p.r, p.g), p.b);
  if (fNorm == 4) return abs(p.r) + abs(p.g) + abs(p.b);
  vec3 q = abs(p);
  if (fNorm == 5) {
    float d2 = dot(q, q);
    return d2 > 0.0 ? dot(q * q, q) / d2 : -1.0e30;
  }
  return pow(q.r * q.g * q.b, 1.0 / 3.0);
}
float teMask(vec3 p) {
  float v = (fExposure * teNorm(p) - fFulcrum) * fContrast + fFulcrum;
  return teFloor(v);
}
float teEigfBlend(float m, float avg, float vari) {
  float v = vari / max(avg * m, 1.0e-6);
  float a = v / (v + fEps);
  float o = a * m + (1.0 - a) * avg;
  return teFloor(o);
}
`, xn = `${bn}
float teLongEdge() { return floor(max(1.0 / uTexel.x, 1.0 / uTexel.y) + 0.5); }
float teRadius() { return trunc((fDiameter * teLongEdge() - 1.0) / 2.0); }
vec3 teState(float m) {
  float s = min(m, ${J(128)});
  return vec3(s, s * s, min(m, ${J(s)}));
}
`, Sn = (e) => J(c[e + 2]), Cn = `${xn}
float teB3(int d) { d = d < 0 ? -d : d; return d == 0 ? ${Sn(0)} : (d == 1 ? ${Sn(1)} : ${Sn(2)}); }
float teSpacing(int levels) {
  float sigma = ${J(l)} * max(teRadius(), 1.0);
  float fl = float(levels);
  return sqrt(3.0 * sigma * sigma / (exp2(2.0 * fl) - 1.0));
}
vec3 teBlur(vec3 centre, float spacing) {
  vec2 sum = vec2(0.0);
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      vec3 t = readPrev(vUv + vec2(float(dx), float(dy)) * spacing * uTexel);
      sum += teB3(dx) * teB3(dy) * t.xy;
    }
  }
  return vec3(sum, centre.z);
}
`, wn = `${xn}
float teSpacing(int levels) {
  float r = teRadius();
  float dsr = r < 4.0 ? 1.0 : floor(r / 4.0);
  float fl = float(levels);
  return 4.0 * (2.0 * dsr + 1.0) / exp2(fl);
}
vec3 teBlur(vec3 centre, float spacing) {
  float o = 0.5 * spacing;
  vec2 sum = readPrev(vUv + vec2(-o, -o) * uTexel).xy + readPrev(vUv + vec2(o, -o) * uTexel).xy
           + readPrev(vUv + vec2(-o, o) * uTexel).xy + readPrev(vUv + vec2(o, o) * uTexel).xy;
  return vec3(0.25 * sum, centre.z);
}
`, Tn = J(o), En = `
int levels = fLevels;
int per = levels + 1;
int iteration = uPassIndex / per;
int k = uPassIndex - iteration * per;
if (k == 0) {
  float m = iteration == 0 ? teMask(c) : teEigfBlend(c.z, c.x, c.y);
  c = teState(m);
} else {
  float spacing = teSpacing(levels) * exp2(float(k - 1));
  if (spacing >= ${Tn}) c = teBlur(c, spacing);
  if (k == levels) c.y = max(c.y - c.x * c.x, 0.0);
}
`, Dn = `
int levels = fLevels;
int per = 2 * levels + 2;
int iteration = uPassIndex / per;
int k = uPassIndex - iteration * per;
if (k == 0) {
  float m = iteration == 0 ? teMask(c) : max(c.x * c.z + c.y, ${yn});
  c = teState(m);
} else if (k == levels + 1) {
  float a = c.y / max(c.y + fEps, 1.0e-15);
  c = vec3(a, c.x - a * c.x, c.z);
} else {
  int level = k <= levels ? k - 1 : k - levels - 2;
  float spacing = teSpacing(levels) * exp2(float(level));
  if (spacing >= ${Tn}) c = teBlur(c, spacing);
  if (k == levels) c.y = max(c.y - c.x * c.x, 0.0);
}
`, On = t.map((e, t) => `teGauss(e, ${J(e)}) * ${t < 4 ? "w0" : "w1"}.${"xyzw"[t % 4]}`).join("\n    + "), kn = `${bn}
float teGauss(float e, float centre) {
  float d = e - centre;
  return exp(-d * d * gDenom);
}
float teGain(float m) {
  float e = clamp(log2(m), ${J(-8)}, ${J(0)});
  float s = ${On};
  return clamp(s, ${J(i)}, ${J(4)});
}
`, An = "\nfloat teMaskOut = -1.0;\nif (on > 0.5 || probe > 0.5) {\n  float m = teMask(lin);\n  float mi = m;\n  float mp = m;\n  if (fMode == 2) {\n    mi = fIterations > 1 ? stageResult.z : m;\n    mp = teEigfBlend(mi, stageResult.x, stageResult.y);\n  } else if (fMode == 1) {\n    mp = teFloor(stageResult.x * m + stageResult.y);\n  }\n  if (fMode != 0 && fAverage == 1) mp = sqrt(mi * mp);\n  teMaskOut = mp;\n  if (on > 0.5) lin *= teGain(mp);\n}\n", jn = "\nfloat tm = isv_toneEqualizerMask;\nif (mode == 1) {\n  c = tm > 0.0 ? vec3(sqrt(clamp((tm - 0.00390625) / 0.99609375, 0.0, 1.0))) : vec3(0.5);\n} else if (mode == 2) {\n  if (tm > 0.0) {\n    float q = floor(clamp((log2(tm) + 16.0) / 24.0, 0.0, 1.0) * 65535.0 + 0.5);\n    float hi = floor(q / 256.0);\n    c = vec3(hi / 255.0, (q - hi * 256.0) / 255.0, 1.0);\n  } else {\n    c = vec3(0.0);\n  }\n}\n", Mn = [
	"−8 EV",
	"−7 EV",
	"−6 EV",
	"−5 EV",
	"−4 EV",
	"−3 EV",
	"−2 EV",
	"−1 EV",
	"+0 EV"
], Y = (e, t, n) => ({
	key: e,
	glslType: "float",
	default: 0,
	...n ? { range: n } : {},
	...t ? { label: t } : {}
}), X = (e, t, n) => ({
	...Y(e, t, n),
	glslType: "int"
}), Nn = (e) => ({
	key: e,
	glslType: "vec4",
	default: [
		0,
		0,
		0,
		0
	]
}), Z = (e) => ({
	...e,
	computed: !0
}), Q = (e, t) => ({
	...e,
	display: t
}), Pn = [
	"EIGF",
	"Averaged EIGF",
	"Guided filter",
	"Averaged guided filter",
	"No"
], Fn = [
	"RGB euclidean norm",
	"RGB average",
	"HSL lightness",
	"HSV value / RGB max",
	"RGB sum",
	"RGB power norm",
	"RGB geometric mean"
], In = [
	...A.map((e, t) => Y(e, Mn[t], {
		min: -2,
		max: 2,
		step: .01
	})),
	Y("smoothing", "curve smoothing", {
		min: -2.33,
		max: 1.67,
		step: .01
	}),
	Y("exposureBoost", "mask exposure", {
		min: -16,
		max: 16,
		step: .01
	}),
	Y("contrastBoost", "mask contrast", {
		min: -16,
		max: 16,
		step: .01
	}),
	Q(X("details", "preserve details", {
		min: 0,
		max: 4,
		step: 1
	}), { options: Pn }),
	Q(X("estimator", "luminance estimator", {
		min: 0,
		max: 6,
		step: 1
	}), { options: Fn }),
	Q(X("diffusion", "filter diffusion", {
		min: 0,
		max: 19,
		step: 1
	}), { offset: 1 }),
	Q(Y("diameter", "smoothing diameter", {
		min: -4.99,
		max: 95,
		step: .1
	}), {
		offset: 5,
		decimals: 1
	}),
	Q(Y("feathering", "feathering", {
		min: -.99,
		max: 9999,
		step: .01
	}), {
		offset: 1,
		decimals: 2
	})
], Ln = [
	Z(Y("fEps")),
	Z(Y("fExposure")),
	Z(Y("fFulcrum")),
	Z(Y("fContrast")),
	Z(X("fNorm"))
], Rn = [
	Z(Y("on")),
	Z(Y("probe")),
	Z(Nn("w0")),
	Z(Nn("w1")),
	Z(Y("gDenom")),
	Z(X("fMode")),
	Z(X("fAverage")),
	Z(X("fIterations")),
	...Ln
], zn = [
	Z(X("fLevels")),
	Z(Y("fDiameter")),
	...Ln
];
function Bn() {
	return {
		id: k,
		name: "Tone Equalizer",
		phase: "scene-linear",
		priority: 50,
		reads: "current",
		space: {
			encoding: "linear",
			primaries: "rec2020"
		},
		glsl: An,
		helpers: kn,
		uniforms: [...In, ...Rn],
		passes: [{
			glsl: En,
			helpers: Cn,
			iterations: {
				key: "fDrawsEigf",
				max: 300
			},
			uniforms: [...zn, Z(X("fDrawsEigf"))]
		}, {
			glsl: Dn,
			helpers: wn,
			iterations: {
				key: "fDrawsGuided",
				max: 600
			},
			uniforms: [...zn, Z(X("fDrawsGuided"))]
		}],
		computeUniforms: ({ paramBag: e }) => {
			let t = new Set(Ie.map((e) => j(e))), n = {};
			for (let [r, i] of Object.entries(L(F(e)))) t.has(r) || (n[r.slice(k.length + 1)] = i);
			return n;
		},
		produces: [{
			name: Fe,
			glslType: "float",
			producer: "teMaskOut"
		}],
		presetScope: "global",
		mask: { maskable: !0 }
	};
}
function Vn() {
	return {
		id: Pe,
		name: "Tone Equalizer mask view",
		phase: "output-encode",
		priority: 1e5,
		space: {
			encoding: "perceptual",
			primaries: "rec709"
		},
		glsl: jn,
		uniforms: [{
			key: "mode",
			glslType: "int",
			default: 0
		}],
		dormantWhen: { mode: 0 },
		consumes: [Fe],
		presetScope: "per-image"
	};
}
function Hn() {
	return [Bn(), Vn()];
}
//#endregion
//#region src/index.ts
var Un = `${O}.panel`, Wn = `${O}.overlay`, $ = null, Gn = null;
function Kn() {
	let e = R().stores.useDevelopStore.getState();
	e.setDynParams(qe()), B().getState().setUnstable(!1), e.commitEdit("Tone Equalizer reset", { detail: "All settings" });
}
function qn(e) {
	Qe(e), tt();
	for (let t of Hn()) e.registerProcessingStage(t);
	e.registerPanel({
		id: Un,
		title: "Tone Equalizer",
		component: _n,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 6,
			width: 268
		},
		modules: ["develop"],
		onReset: Kn,
		mask: {
			component: _n,
			owns: [...Ie, ...Le].map(j)
		}
	}), e.registerSlot({
		id: Wn,
		slot: "develop-canvas-overlay",
		component: Et,
		order: 55
	}), $?.(), Gn?.(), Gn = Tt(), $ = e.stores.useDevelopStore.subscribe((e, t) => {
		if (e.photoId !== t.photoId) {
			let e = B().getState();
			e.setShowMask(!1), e.setAdjusting(!1), e.setUnstable(!1);
		}
		if (e.params.masks !== t.params.masks) for (let n of e.params.masks) {
			if (t.params.masks.some((e) => e.id === n.id && e.bag === n.bag)) continue;
			let r = n.bag ? Ye(n.bag) : null;
			r && e.updateMaskBag(n.id, r);
		}
		if (e.paramBag === t.paramBag) return;
		let n = Ye(e.paramBag);
		n && e.setDynParams(n);
	});
}
function Jn() {
	if (!$) return;
	$(), $ = null;
	let e = B().getState();
	e.setAdjusting(!1), Gn?.(), Gn = null, e.setShowMask(!1);
}
//#endregion
export { qn as activate, Jn as deactivate };

//# sourceMappingURL=index.js.map