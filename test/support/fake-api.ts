// A stand-in Safelight API over real React and zustand. It has only what this
// extension uses: reading any other member throws, naming it, so a test shows
// what to add here when the extension starts using more.
//
// The develop store holds the zone params, the histogram and the clipping
// overlay the way core's does, and records every write. api.develop.controls
// answers with the Basic sliders' specs as core's catalog gives them, which a
// test may override. core's Histogram component is replaced by a stub that
// keeps the props it was last rendered with, so a test can drive its callbacks
// (a zone drag, a double-click reset, a clipping toggle) the way the real one
// would.

import * as React from "react";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import type {
  ClippingMask,
  DevelopControlInfo,
  DevelopParams,
  DevelopState,
  HistogramData,
  HistogramProps,
  HistogramZone,
  PanelContribution,
  SafelightAPI,
} from "../../src/safelight";

type ZoneParams = Pick<DevelopParams, HistogramZone>;

type FakeDevelop = Pick<
  DevelopState,
  "params" | "histogram" | "setParam" | "commitEdit" | "resetParams" | "showClipping" | "setShowClipping" | "toggleClipping"
>;

export type DevelopCall =
  | { setParam: keyof DevelopParams; value: DevelopParams[keyof DevelopParams] }
  | { commitEdit: string }
  | { resetParams: (keyof DevelopParams)[]; label: string }
  | "toggleClipping"
  | { setShowClipping: ClippingMask };

export interface Rig {
  api: SafelightAPI;
  develop: UseBoundStore<StoreApi<FakeDevelop>>;
  /** Every develop store write, in order. */
  calls: DevelopCall[];
  panels: PanelContribution[];
  /** The props core's Histogram was last rendered with; throws before a render. */
  histogram(): HistogramProps;
  renders(): number;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

export const DEFAULT_PARAMS: ZoneParams = {
  blacks: 0,
  shadows: 0,
  exposure: 0,
  highlights: 0,
  whites: 0,
};

const signed = { min: -100, max: 100, step: 1, decimals: 0, default: 0 };

/** The Basic sliders behind the zones, as core's api.develop.controls gives them. */
export const CORE_CONTROLS: Record<HistogramZone, DevelopControlInfo> = {
  blacks: { key: "blacks", label: "Blacks", group: "Basic", toolId: "safelight.basic", kind: "number", ...signed },
  shadows: { key: "shadows", label: "Shadows", group: "Basic", toolId: "safelight.basic", kind: "number", ...signed },
  exposure: {
    key: "exposure",
    label: "Exposure",
    group: "Basic",
    toolId: "safelight.basic",
    kind: "number",
    min: -5,
    max: 5,
    step: 0.1,
    decimals: 2,
    unit: "EV",
    default: 0,
  },
  highlights: { key: "highlights", label: "Highlights", group: "Basic", toolId: "safelight.basic", kind: "number", ...signed },
  whites: { key: "whites", label: "Whites", group: "Basic", toolId: "safelight.basic", kind: "number", ...signed },
};

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

export function histogramData(fill = 1): HistogramData {
  const bins = new Uint32Array(256).fill(fill);
  return { r: bins, g: bins, b: bins, luma: bins };
}

/** A fake of `T` from the members a test needs: reading any other member
 *  throws, naming it. `T` is assignable to `Partial<T>`, so the assertion
 *  narrows rather than converts. */
export function fake<T extends object>(members: Partial<T>, path: string): T {
  return new Proxy(members, {
    get(obj, key, receiver) {
      if (typeof key === "symbol" || key === "then" || key === "toJSON" || key === "$$typeof") return Reflect.get(obj, key, receiver);
      if (!(key in obj)) throw new Error(`The fake API has no ${path}.${key}. Add it to test/support/fake-api.ts.`);
      return Reflect.get(obj, key, receiver);
    },
  }) as T;
}

const zoneParams = (values: ZoneParams): DevelopParams => fake<DevelopParams>(values, "develop params");

function storeOf<Full extends object, Held extends Partial<Full>>(store: UseBoundStore<StoreApi<Held>>, path: string): UseBoundStore<StoreApi<Full>> {
  const view = (s: Held) => fake<Full>(s, path);
  return fake<UseBoundStore<StoreApi<Full>>>(
    Object.assign(<U>(selector: (s: Full) => U): U => store((s) => selector(view(s))), {
      getState: () => view(store.getState()),
      subscribe: (listener: (state: Full, prev: Full) => void) => store.subscribe((s, prev) => listener(view(s), view(prev))),
    }),
    `${path} store`,
  );
}

export function fakeApi({
  params = {},
  histogram = null,
  showClipping = 0,
  controls = {},
  language = "en",
  messages = {},
}: {
  params?: Partial<ZoneParams>;
  histogram?: HistogramData | null;
  showClipping?: ClippingMask;
  /** Specs to answer in place of core's, by zone. */
  controls?: Partial<Record<HistogramZone, DevelopControlInfo>>;
  /** The interface's language, and its messages by English key. */
  language?: string;
  messages?: Record<string, string>;
} = {}): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const calls: DevelopCall[] = [];
  const panels: PanelContribution[] = [];
  const specs: Record<string, DevelopControlInfo> = { ...CORE_CONTROLS, ...controls };
  let lastProps: HistogramProps | null = null;
  let renderCount = 0;

  const develop = create<FakeDevelop>()((set) => ({
    params: zoneParams({ ...DEFAULT_PARAMS, ...params }),
    histogram,
    setParam: (key, value) => {
      calls.push({ setParam: key, value });
      set((s) => ({ params: zoneParams({ ...s.params, [key]: value }) }));
    },
    commitEdit: async (label) => {
      calls.push({ commitEdit: label });
    },
    resetParams: async (keys, label) => {
      calls.push({ resetParams: keys, label });
      const defaults = Object.fromEntries(keys.map((k) => [k, specs[k]?.default]));
      set((s) => ({ params: zoneParams({ ...s.params, ...defaults }) }));
    },
    showClipping,
    setShowClipping: (mode) => {
      calls.push({ setShowClipping: mode });
      set({ showClipping: mode });
    },
    toggleClipping: () => {
      calls.push("toggleClipping");
      set((s) => ({ showClipping: s.showClipping === 0 ? 7 : 0 }));
    },
  }));

  function Histogram(props: HistogramProps) {
    lastProps = props;
    renderCount++;
    return React.createElement("div", { "data-testid": "histogram" });
  }

  const api = fake<SafelightAPI>(
    {
      version: 1,
      extensionId: "safelight.histogram",
      react: React,
      registerPanel: (c) => void panels.push(c),
      i18n: {
        t,
        useT: () => t,
        language: () => language,
        useLanguage: () => language,
        onChange: () => () => {},
      },
      components: fake<SafelightAPI["components"]>({ Histogram }, "api.components"),
      develop: fake<SafelightAPI["develop"]>(
        {
          controls: {
            list: () => Object.values(specs).map((c) => ({ ...c })),
            get: (key) => (key in specs ? { ...specs[key] } : undefined),
          },
        },
        "api.develop",
      ),
      stores: fake<SafelightAPI["stores"]>({ useDevelopStore: storeOf<DevelopState, FakeDevelop>(develop, "develop state") }, "api.stores"),
    },
    "api",
  );

  return {
    api,
    develop,
    calls,
    panels,
    histogram: () => {
      if (!lastProps) throw new Error("Histogram has not rendered");
      return lastProps;
    },
    renders: () => renderCount,
    asked,
  };
}
