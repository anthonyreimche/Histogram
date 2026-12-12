// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// Histogram in the interface's language (Safelight 3.2.11, #326). What it
// registers (the panel's title) Safelight translates under the English key; the
// panel's own text is core's Histogram component's, which core translates.
// Every locale file translates every key the extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HistogramPanel } from "../src/HistogramPanel";
import { activate } from "../src/index";
import { React, initRuntime } from "../src/rt";
import manifest from "../safelight.json";
import { fakeApi, histogramData } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Every key Histogram shows: what it registers, and what its panel asks for
 *  with and without a histogram to draw. */
function shownKeys(): Set<string> {
  const keys = new Set<string>();
  for (const histogram of [null, histogramData()]) {
    const rig = fakeApi({ histogram });
    activate(rig.api);
    for (const p of rig.panels) keys.add(p.title);
    render(<HistogramPanel />);
    cleanup();
    for (const k of rig.asked) keys.add(k);
  }
  keys.add(manifest.name);
  return keys;
}

describe("Histogram in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("registers its title under the English key the locale files translate", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.panels.map((p) => p.title)).toEqual(["Histogram"]);
    expect(locale("fr").Histogram).toBe("Histogramme");
  });

  it("keeps Undo's step names in English in another language, because they are saved with the edit", () => {
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const rig = fakeApi({ histogram: histogramData(), language: "fr", messages: locale("fr") });
    initRuntime(rig.api);
    render(<HistogramPanel />);
    act(() => {
      rig.histogram().onAdjust?.("shadows", 0, "start");
      rig.histogram().onAdjust?.("shadows", 30, "move");
      rig.histogram().onAdjust?.("shadows", 30, "end");
      rig.histogram().onReset?.("whites");
    });
    expect(rig.calls).toContainEqual({ commitEdit: "Histogram" });
    expect(rig.calls).toContainEqual({ resetParams: ["whites"], label: "Histogram Reset" });
  });
});
