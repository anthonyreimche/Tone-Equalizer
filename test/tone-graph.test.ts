// @vitest-environment jsdom
// ToneGraph is core's band curve editor over the nine exposure bands: what it
// hands the editor from the store, how a drag's steps go through darktable's
// interactive fit and land in the edit exactly as 1.1's hand-drawn graph
// stored them, and what its painters draw behind and over the curve.

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gainAt, interactiveEdit } from "../src/curve";
import { ToneGraph } from "../src/Graph";
import { histogramHeights } from "../src/graph-model";
import { logHistogram } from "../src/measure";
import { CENTERS_PARAMS, DEFAULT_PARAMS, MIN_EV, sigmaOf } from "../src/model";
import { deriveAll, fitOf, readParams } from "../src/params";
import { h, initRuntime } from "../src/runtime";
import type { BandCurveEditorProps, BandCurvePlot, BandPull } from "../src/safelight";
import { initStore, store } from "../src/store";
import { RESOLVED_TOKENS, fakeApi, type Rig } from "./support/fake-api";
import { recordingContext } from "./support/recording-context";

let rig: Rig;

const editor = (): BandCurveEditorProps => {
  const props = rig.bandEditor();
  if (!props) throw new Error("no band curve editor");
  return props;
};
const step = (): Extract<BandPull, { kind: "step" }>["step"] => {
  const pull = editor().pull;
  if (pull?.kind !== "step") throw new Error("not a step pull");
  return pull.step;
};
const bandsOf = () => readParams(rig.develop.getState().paramBag).bands;

const PLOT: BandCurvePlot = { left: 8, top: 8, width: 200, height: 120, x: (p) => 8 + p * 200, y: (v) => 8 + (1 - (v + 2) / 4) * 120 };

const probe = () => ({
  width: 2,
  height: 2,
  ev: Float32Array.of(-6, -5, -4, -3),
  histogram: logHistogram([-6, -5, -4, -3]),
  signature: "",
});

beforeEach(() => {
  rig = fakeApi();
  initRuntime(rig.api);
  initStore();
  render(h(ToneGraph));
});

afterEach(() => {
  cleanup();
});

describe("ToneGraph's editor", () => {
  it("lays the nine bands across −8…0 EV and their gains over ±2 EV, with the band names and values in the readout", () => {
    const e = editor();
    expect(e.positions).toEqual(CENTERS_PARAMS.map((ev) => (ev - MIN_EV) / 8));
    expect(e.range).toEqual([-2, 2]);
    expect(e.curves).toHaveLength(1);
    expect(e.curves[0].values).toEqual(DEFAULT_PARAMS.bands);
    expect(e.curves[0].baseline).toBe(0);
    expect(e.readout).toBe(true);
    expect(e.bandLabels).toEqual(["−8 EV", "−7 EV", "−6 EV", "−5 EV", "−4 EV", "−3 EV", "−2 EV", "−1 EV", "+0 EV"]);
    expect(e.formatValue?.(0.5)).toBe("+0.50 EV");
    expect(e.formatValue?.(-1.25)).toBe("−1.25 EV");
    expect(e.formatValue?.(0)).toBe("0.00 EV");
  });

  it("numbers each band's exposure across the top and the correction down the side, as 1.1 did", () => {
    const e = editor();
    expect(e.ticks?.x).toEqual(CENTERS_PARAMS.map((_ev, i) => ({ at: i / 8, label: ["−8", "−7", "−6", "−5", "−4", "−3", "−2", "−1", "+0"][i] })));
    expect(e.ticks?.y).toEqual([
      { at: 2, label: "+2" },
      { at: 1, label: "+1" },
      { at: 0, label: "0" },
      { at: -1, label: "−1" },
      { at: -2, label: "−2" },
    ]);
    expect(e.labels).toBeUndefined();
  });

  it("draws the curve flat while every band is 0, and the fitted curve once one is off 0", () => {
    expect(editor().curves[0].evaluate?.(0.3, DEFAULT_PARAMS.bands)).toBe(0);
    const bands = [0, 0, 0, 0.5, 1, 0.5, 0, 0, 0];
    act(() => rig.develop.getState().setDynParams(deriveAll({ ...DEFAULT_PARAMS, bands })));
    const fit = fitOf({ ...DEFAULT_PARAMS, bands });
    expect(editor().curves[0].evaluate?.(0.5, bands)).toBe(Math.log2(gainAt(-4, fit)));
  });

  it("rings the curve σ/√2 EV wide, with no wheel", () => {
    const sigma = sigmaOf(DEFAULT_PARAMS.curveSmoothing);
    expect(editor().radius).toBeCloseTo(sigma / Math.SQRT2 / 8, 12);
    expect(editor().onRadiusChange).toBeUndefined();
  });

  it("explains the overflow mark in its tooltip while it is drawn", () => {
    const base = "Drag to shape the curve; double-click to reset it";
    expect(editor().title).toBe(base);
    const ev = new Float32Array(100).fill(0);
    act(() => store().getState().setProbe({ width: 10, height: 10, ev, histogram: logHistogram(ev), signature: "" }));
    expect(editor().title).toMatch(/^Drag to shape the curve; double-click to reset it\nTop-right mark: /);
  });
});

describe("ToneGraph gestures", () => {
  it("steps through darktable's interactive fit, at the previous pointer's exposure, 4 EV a plot height", () => {
    const sigma = sigmaOf(DEFAULT_PARAMS.curveSmoothing);
    let next: number[] | null = null;
    act(() => {
      next = step()(DEFAULT_PARAMS.bands, 0.5, 0.5);
    });
    expect(next).toEqual(interactiveEdit(DEFAULT_PARAMS.bands, sigma, -4, 0.5));
    expect(next).not.toEqual(DEFAULT_PARAMS.bands);
  });

  it("reads the bands from the edit, as 1.1 did, whatever the editor last handed out", () => {
    const bands = [0, 0, 0, 0.5, 1, 0.5, 0, 0, 0];
    act(() => rig.develop.getState().setDynParams(deriveAll({ ...DEFAULT_PARAMS, bands })));
    const sigma = sigmaOf(DEFAULT_PARAMS.curveSmoothing);
    let next: number[] | null = null;
    act(() => {
      next = step()([9, 9, 9, 9, 9, 9, 9, 9, 9], 0.25, -0.3);
    });
    expect(next).toEqual(interactiveEdit(bands, sigma, -6, -0.3));
  });

  it("stores a step's bands with the derived keys, as 1.1 stored them, and commits once", () => {
    const bands = interactiveEdit(DEFAULT_PARAMS.bands, sigmaOf(0), -4, 0.5);
    if (!bands) throw new Error("the fit failed");
    act(() => editor().onChange(bands, 0));
    expect(rig.develop.getState().paramBag).toEqual(deriveAll({ ...DEFAULT_PARAMS, bands }));
    expect(rig.commits).toEqual([]);
    act(() => editor().onCommit("pull", 0));
    expect(rig.commits).toEqual(["Tone Equalizer curve"]);
  });

  it("marks a step the fit cannot take as unstable and draws the curve in the warning colour", () => {
    let next: number[] | null = [];
    act(() => {
      next = step()(DEFAULT_PARAMS.bands, 0.5, Number.NaN);
    });
    expect(next).toBeNull();
    expect(store().getState().unstable).toBe(true);
    expect(editor().curves[0].color).toBe(RESOLVED_TOKENS.warning);
    act(() => {
      step()(DEFAULT_PARAMS.bands, 0.5, 0.1);
    });
    expect(store().getState().unstable).toBe(false);
    expect(editor().curves[0].color).toBeUndefined();
  });

  it("resets the nine bands on a double-click, clears the warning and commits the reset", () => {
    act(() => rig.develop.getState().setDynParams(deriveAll({ ...DEFAULT_PARAMS, bands: [0, 0, 0, 0.5, 1, 0.5, 0, 0, 0] })));
    act(() => store().getState().setUnstable(true));
    act(() => editor().onReset?.(0));
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
    expect(store().getState().unstable).toBe(false);
    expect(rig.commits).toEqual(["Tone Equalizer reset curve"]);
  });
});

describe("ToneGraph and the image cursor", () => {
  it("rings the band the image cursor's exposure would change, and none off the bands", () => {
    expect(editor().highlight).toBeUndefined();
    act(() => store().getState().setCursor({ ev: -2.6, local: { x: 0, y: 0 } }));
    expect(editor().highlight).toBe(5);
    act(() => store().getState().setCursor({ ev: -2.5, local: { x: 0, y: 0 } }));
    expect(editor().highlight).toBeUndefined();
  });
});

describe("ToneGraph painters", () => {
  it("paints no histogram until a probe arrives, then the mask's histogram in the muted text colour", () => {
    expect(editor().paintBackground).toBeUndefined();
    act(() => store().getState().setProbe(probe()));
    const { ctx, calls } = recordingContext();
    editor().paintBackground?.(ctx, PLOT);
    const fills = calls.filter((c) => c.op === "fill");
    expect(fills).toHaveLength(1);
    expect(fills[0].fillStyle).toBe(RESOLVED_TOKENS.textMuted);
    expect(fills[0].globalAlpha).toBeCloseTo(0.16, 12);
    const tops = calls.filter((c) => c.op === "lineTo").slice(0, -1).map((c) => c.args[1]);
    const histogram = probe().histogram;
    if (!histogram) throw new Error("no histogram");
    const heights = histogramHeights(histogram, PLOT.height);
    expect(tops).toHaveLength(heights.length);
    tops.forEach((y, k) => expect(y).toBeCloseTo(PLOT.top + PLOT.height - heights[k], 9));
  });

  it("marks the edges the histogram overflows in the warning colour", () => {
    const ev = new Float32Array(100).fill(0);
    act(() => store().getState().setProbe({ width: 10, height: 10, ev, histogram: logHistogram(ev), signature: "" }));
    const { ctx, calls } = recordingContext();
    editor().paintOverlay?.(ctx, PLOT);
    expect(calls.filter((c) => c.op === "fill" && c.fillStyle === RESOLVED_TOKENS.warning)).toHaveLength(1);
  });

  it("draws the image cursor's exposure as a line, thick and in the warning colour past the plot", () => {
    act(() => store().getState().setCursor({ ev: -3, local: { x: 0, y: 0 } }));
    let { ctx, calls } = recordingContext();
    editor().paintOverlay?.(ctx, PLOT);
    let line = calls.filter((c) => c.op === "stroke");
    expect(line).toHaveLength(1);
    expect(line[0]).toMatchObject({ strokeStyle: RESOLVED_TOKENS.textPrimary, lineWidth: 1 });
    expect(calls.find((c) => c.op === "moveTo")?.args[0]).toBe(PLOT.x(5 / 8));
    act(() => store().getState().setCursor({ ev: 1.5, local: { x: 0, y: 0 } }));
    ({ ctx, calls } = recordingContext());
    editor().paintOverlay?.(ctx, PLOT);
    line = calls.filter((c) => c.op === "stroke");
    expect(line[0]).toMatchObject({ strokeStyle: RESOLVED_TOKENS.warning, lineWidth: 3 });
    expect(calls.find((c) => c.op === "moveTo")?.args[0]).toBe(PLOT.x(1));
  });
});

describe("ToneGraph in a mask", () => {
  beforeEach(() => {
    cleanup();
    rig = fakeApi();
    initRuntime(rig.api);
    initStore();
    rig.inMask(deriveAll(DEFAULT_PARAMS));
    render(h(ToneGraph));
  });

  it("edits the mask's curve, leaving the photo's alone", () => {
    const bands = interactiveEdit(DEFAULT_PARAMS.bands, sigmaOf(0), -4, 0.5);
    if (!bands) throw new Error("the fit failed");
    act(() => editor().onChange(bands, 0));
    act(() => editor().onCommit("pull", 0));
    expect(readParams(rig.maskBag()).bands).toEqual(bands);
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
    expect(rig.commits).toEqual(["mask: Tone Equalizer curve"]);
  });

  it("paints no histogram or image cursor, which are the photo's", () => {
    act(() => store().getState().setProbe(probe()));
    act(() => store().getState().setCursor({ ev: -2.6, local: { x: 0, y: 0 } }));
    expect(editor().paintBackground).toBeUndefined();
    expect(editor().highlight).toBeUndefined();
    const { ctx, calls } = recordingContext();
    editor().paintOverlay?.(ctx, PLOT);
    expect(calls).toHaveLength(0);
  });
});

describe("ToneGraph's commit detail", () => {
  it("names the bands the gesture moved, as the readout shows them", () => {
    act(() => editor().onChange(Array.of(0, 0, 0, 0, 1, 0, 0, 0, 0), 0));
    act(() => editor().onCommit("pull", 0));
    expect(rig.details).toEqual(["Tone Equalizer curve: −4 EV +1.00 EV"]);
  });

  it("names the bands a reset put back", () => {
    act(() => editor().onChange(Array.of(0, 0, 0, 0, 1, 0, 0, 0, 0), 0));
    act(() => editor().onCommit("pull", 0));
    act(() => editor().onReset?.(0));
    expect(rig.details[rig.details.length - 1]).toBe("Tone Equalizer reset curve: −4 EV 0.00 EV");
  });
});
