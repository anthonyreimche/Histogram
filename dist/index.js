//#region src/rt.ts
var e, t;
function n(n) {
	t = n, e = n.react;
}
function r(e, n) {
	let r = t.develop.controls.get(e);
	if (r?.kind !== "number" || r.min == null || r.max == null) return null;
	let i = r.step ?? 10 ** -(r.decimals ?? 0);
	return {
		key: e,
		min: r.min,
		max: r.max,
		step: i,
		startValue: n
	};
}
function i(e, t) {
	let n = Math.round((t - e.min) / e.step) * e.step + e.min, r = (String(e.step).split(".")[1] ?? "").length;
	return Number(n.toFixed(r)) || 0;
}
function a() {
	let { Histogram: n } = t.components, a = t.stores.useDevelopStore, o = a((e) => e.histogram), s = a((e) => e.setParam), c = a((e) => e.commitEdit), l = a((e) => e.resetParams), u = a((e) => e.showClipping), d = a((e) => e.toggleClipping), f = a((e) => e.setShowClipping), p = e.useRef(null), m = e.useRef(null), h = e.useRef(null), g = () => {
		let e = p.current;
		e && m.current != null && (s(e.key, m.current), m.current = null);
	};
	return /* @__PURE__ */ e.createElement(n, {
		data: o,
		onAdjust: (e, t, n) => {
			if (n === "start") {
				p.current = r(e, a.getState().params[e]);
				return;
			}
			let o = p.current;
			if (!o) return;
			if (n === "end") {
				h.current != null && (cancelAnimationFrame(h.current), h.current = null), g(), p.current = null, c("Histogram");
				return;
			}
			let s = o.max - o.min, l = Math.min(o.max, Math.max(o.min, o.startValue + t / 300 * s));
			m.current = i(o, l), h.current ??= requestAnimationFrame(() => {
				h.current = null, g();
			});
		},
		onReset: (e) => {
			l([e], "Histogram Reset");
		},
		showClipping: u,
		onToggleClipping: d,
		onSetClipping: f
	});
}
//#endregion
//#region src/index.tsx
var o = "core.histogram";
function s(e) {
	n(e), e.registerPanel({
		id: o,
		title: "Histogram",
		component: a,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 1,
			width: 280,
			height: 150
		},
		modules: ["develop"]
	});
}
//#endregion
export { o as PANEL_ID, s as activate };

//# sourceMappingURL=index.js.map