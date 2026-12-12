// @vitest-environment jsdom
// Tone Equalizer in the interface's language (Safelight 3.2.11, #326). Its
// text is keyed by the English: the panel and the graph read it through
// api.i18n, and what it registers (the panel's title) Safelight translates
// under the same key. The band labels are numbers and units, shown as they
// are. Every locale file translates every key the extension shows.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate } from "../src/index";
import { logHistogram } from "../src/measure";
import { DEFAULT_PARAMS } from "../src/model";
import { TonePanel } from "../src/Panel";
import { deriveAll } from "../src/params";
import { PRESETS } from "../src/presets";
import { probeSignature } from "../src/readback";
import { store } from "../src/store";
import manifest from "../safelight.json";
import { fakeApi, type Rig } from "./support/fake-api";

const LOCALES = import.meta.glob<Record<string, string>>("../locales/*.json", { eager: true, import: "default" });
const codeOf = (path: string) => path.replace(/^.*\/|\.json$/g, "");
const locale = (code: string): Record<string, string> => {
  const table = Object.entries(LOCALES).find(([path]) => codeOf(path) === code)?.[1];
  if (!table) throw new Error(`no locales/${code}.json`);
  return table;
};
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const EIGF = deriveAll({ ...DEFAULT_PARAMS, details: "eigf" });

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = () => null;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  deactivate();
  vi.restoreAllMocks();
});

function started(bag: Record<string, unknown>, i18n: { language?: string; messages?: Record<string, string> } = {}): Rig {
  const rig = fakeApi(bag, undefined, undefined, i18n);
  activate(rig.api);
  return rig;
}

/** Every key Tone Equalizer shows: what it registers, and what its panel
 *  asks for on every tab, with the auto buttons waiting and ready, the
 *  unstable notice up, the graph's overflow marks drawn, and in a mask. */
function shownKeys(): Set<string> {
  const keys = new Set<string>([manifest.name]);
  const rig = started(EIGF);
  for (const p of rig.panels) keys.add(p.title);
  render(React.createElement(TonePanel));
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
  act(() => store().getState().setUnstable(true));
  const ev = new Float32Array(100).map((_, i) => (i % 2 === 0 ? 0 : -9));
  act(() =>
    store().getState().setProbe({ width: 10, height: 10, ev, histogram: logHistogram(ev), signature: probeSignature(rig.develop.getState()) }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Masking" }));
  fireEvent.click(screen.getByRole("button", { name: "Simple" }));
  cleanup();
  deactivate();

  const masked = started(EIGF);
  masked.inMask(EIGF);
  render(React.createElement(TonePanel));
  for (const tab of ["Advanced", "Masking"]) fireEvent.click(screen.getByRole("button", { name: tab }));

  for (const k of [...rig.asked, ...masked.asked]) keys.add(k);
  return keys;
}

describe("Tone Equalizer in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = Object.keys(LOCALES).map(codeOf).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    expect(keys).toContain("Drag to shape the curve; double-click to reset it");
    expect(keys).toEqual(expect.arrayContaining(PRESETS.map((p) => p.name)));
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels the panel in the language in use, keeps the band labels as numbers, and Undo's step names in English", () => {
    const de = locale("de");
    const rig = started(EIGF, { language: "de", messages: de });
    render(React.createElement(TonePanel));
    expect(screen.getByRole("button", { name: de.Simple })).toBeTruthy();
    expect(screen.getByLabelText("−8 EV")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: de.Advanced }));
    expect(rig.bandEditor()?.title).toBe(de["Drag to shape the curve; double-click to reset it"]);
    const smoothing = screen.getByLabelText(de["Curve smoothing"]);
    fireEvent.change(smoothing, { target: { value: "0.5" } });
    fireEvent.mouseUp(smoothing);
    expect(rig.commits).toEqual(["Tone Equalizer curve smoothing"]);
    const preset = screen.getByRole("combobox", { name: de.Preset }) as HTMLSelectElement;
    expect([...preset.options].map((o) => o.text)).toContain(de["Simple tone curve"]);
  });
});
