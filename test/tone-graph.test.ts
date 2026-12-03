// @vitest-environment jsdom
// ToneGraph mounted on the fake host: what it draws from the store, how it
// reads the pointer, and when it writes and commits.

import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToneGraph } from "../src/Graph";
import { evToX, graphHeight, plotRect } from "../src/graph-model";
import { logHistogram } from "../src/measure";
import { DEFAULT_PARAMS } from "../src/model";
import { deriveAll, readParams } from "../src/params";
import { h, initRuntime } from "../src/runtime";
import { initStore, store } from "../src/store";
import { RESOLVED_TOKENS, fakeApi, type Rig } from "./support/fake-api";
import { recordingContext, type Call } from "./support/recording-context";

// ToneGraph's width until a ResizeObserver reports one; jsdom has none.
const WIDTH = 240;
const HEIGHT = graphHeight(WIDTH);
const r = plotRect(WIDTH, HEIGHT);

let rig: Rig;
let calls: Call[];
let box: { left: number; top: number; width: number; height: number };

const mount = () => {
  const view = render(h(ToneGraph));
  return view.container.querySelector("canvas") as HTMLCanvasElement;
};

const pointer = (x: number, y: number) => ({
  clientX: box.left + (x * box.width) / WIDTH,
  clientY: box.top + (y * box.height) / HEIGHT,
  button: 0,
  pointerId: 1,
});

const bandsOf = () => readParams(rig.develop.getState().paramBag).bands;
const ofOp = (op: string) => calls.filter((c) => c.op === op);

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
  box = { left: 10, top: 20, width: WIDTH, height: HEIGHT };
  const recorder = recordingContext();
  calls = recorder.calls;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(recorder.ctx as never);
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(box.left, box.top, box.width, box.height),
  );
  // The canvas's layout width; a UI zoom grows only its client rect.
  vi.spyOn(HTMLCanvasElement.prototype, "clientWidth", "get").mockReturnValue(WIDTH);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ToneGraph drawing", () => {
  it("draws the curve at once, with no histogram while the probe is null", () => {
    mount();
    expect(ofOp("arc")).toHaveLength(9);
    expect(ofOp("fill")).toHaveLength(0);
  });

  it("adds the histogram when a probe arrives and drops it when the probe is cleared", () => {
    mount();
    act(() => store().getState().setProbe(probe()));
    expect(ofOp("fill").filter((c) => c.fillStyle !== RESOLVED_TOKENS.warning)).toHaveLength(1);
    calls.length = 0;
    act(() => store().getState().setProbe(null));
    expect(ofOp("arc")).toHaveLength(9);
    expect(ofOp("fill")).toHaveLength(0);
  });

  it("lights the node nearest the image cursor", () => {
    mount();
    calls.length = 0;
    act(() => store().getState().setCursor({ ev: -2.6, local: { x: 0, y: 0 } }));
    expect(ofOp("fill")).toHaveLength(1);
  });

  it("explains the overflow mark in the canvas tooltip while it is drawn", () => {
    const canvas = mount();
    const base = "Drag to shape the curve; double-click to reset it";
    expect(canvas.getAttribute("title")).toBe(base);
    const ev = new Float32Array(100).fill(0);
    act(() => store().getState().setProbe({ width: 10, height: 10, ev, histogram: logHistogram(ev), signature: "" }));
    expect(ofOp("fill").filter((c) => c.fillStyle === RESOLVED_TOKENS.warning)).toHaveLength(1);
    expect(canvas.getAttribute("title")).toMatch(/^Drag to shape the curve; double-click to reset it\nTop-right mark: /);
    act(() => store().getState().setProbe(null));
    expect(canvas.getAttribute("title")).toBe(base);
  });

  it("paints the canvas with the surface token", () => {
    expect(mount().getAttribute("style")).toContain("var(--color-surface-0)");
  });

  it("follows the pointer with the influence circle, in layout px under UI zoom", () => {
    box = { left: 10, top: 20, width: 2 * WIDTH, height: 2 * HEIGHT };
    const canvas = mount();
    calls.length = 0;
    fireEvent.pointerMove(canvas, pointer(100, 50));
    const circles = ofOp("arc");
    expect(circles).toHaveLength(10);
    expect(circles[9].args[0]).toBeCloseTo(100, 9);
    calls.length = 0;
    fireEvent.pointerLeave(canvas);
    expect(ofOp("arc")).toHaveLength(9);
  });

  it("reads the pointer through the host's framePoint", () => {
    const framePoint = vi.spyOn(rig.api.develop, "framePoint");
    const canvas = mount();
    fireEvent.pointerMove(canvas, pointer(100, 50));
    expect(framePoint).toHaveBeenCalledWith(canvas, box.left + 100, box.top + 50);
  });
});

describe("ToneGraph canvas", () => {
  it("inks the plot with the host's resolved text, border and warning tokens", () => {
    mount();
    act(() => store().getState().setProbe(probe()));
    act(() => store().getState().setUnstable(true));
    const strokes = ofOp("stroke").map((c) => c.strokeStyle);
    expect(strokes).toContain(RESOLVED_TOKENS.textPrimary);
    expect(strokes).toContain(RESOLVED_TOKENS.borderSubtle);
    expect(strokes).toContain(RESOLVED_TOKENS.warning);
    expect(ofOp("fill").map((c) => c.fillStyle)).toContain(RESOLVED_TOKENS.textMuted);
  });

  it("redraws in the new ink when the resolved tokens change, as a theme change does", () => {
    mount();
    calls.length = 0;
    act(() => rig.setResolvedTokens({ textPrimary: "ivory-text", borderSubtle: "ivory-border" }));
    const strokes = ofOp("stroke").map((c) => c.strokeStyle);
    expect(strokes).toContain("ivory-text");
    expect(strokes).toContain("ivory-border");
    expect(strokes).not.toContain(RESOLVED_TOKENS.textPrimary);
  });

  it("sets the axis numbers in the host's resolved UI font and smallest text size, growing under Larger text", () => {
    mount();
    expect(new Set(ofOp("fillText").map((c) => c.font))).toEqual(new Set(["9px resolved-font"]));
    calls.length = 0;
    act(() => rig.setResolvedTokens({ text2xs: "11px" }));
    expect(new Set(ofOp("fillText").map((c) => c.font))).toEqual(new Set(["11px resolved-font"]));
  });

  it("reads no computed style of its own", () => {
    const computed = vi.spyOn(window, "getComputedStyle");
    const canvas = mount();
    fireEvent.pointerMove(canvas, pointer(100, 50));
    expect(computed.mock.calls.filter(([el]) => el === canvas)).toHaveLength(0);
  });

  it("does not watch the document's attributes for theme changes", () => {
    const observe = vi.spyOn(MutationObserver.prototype, "observe");
    mount();
    expect(observe).not.toHaveBeenCalled();
  });

  it("sizes the backing store by the device pixel ratio and draws in layout px", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const canvas = mount();
    expect(canvas.width).toBe(2 * WIDTH);
    expect(canvas.height).toBe(2 * HEIGHT);
    expect(ofOp("setTransform")[0].args).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it("resizes the backing store once, not on every redraw", () => {
    const widthSet = vi.spyOn(HTMLCanvasElement.prototype, "width", "set");
    const heightSet = vi.spyOn(HTMLCanvasElement.prototype, "height", "set");
    const canvas = mount();
    expect([widthSet.mock.calls.length, heightSet.mock.calls.length]).toEqual([1, 1]);
    fireEvent.pointerMove(canvas, pointer(100, 50));
    fireEvent.pointerMove(canvas, pointer(120, 60));
    act(() => store().getState().setCursor({ ev: -3, local: { x: 0, y: 0 } }));
    expect([widthSet.mock.calls.length, heightSet.mock.calls.length]).toEqual([1, 1]);
  });
});

describe("ToneGraph in a mask", () => {
  it("drags the mask's curve, leaving the photo's alone", () => {
    rig.inMask(deriveAll(DEFAULT_PARAMS));
    const canvas = mount();
    const from = { x: evToX(-4, r), y: r.y + r.h / 2 };
    fireEvent.pointerDown(canvas, pointer(from.x, from.y));
    fireEvent.pointerMove(canvas, pointer(from.x, from.y - r.h / 8));
    fireEvent.pointerUp(canvas);
    expect(readParams(rig.maskBag()).bands[4]).toBeGreaterThan(0.2);
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
    expect(rig.commits).toEqual(["mask: Tone Equalizer curve"]);
  });

  it("draws no histogram or image cursor, which are the photo's", () => {
    rig.inMask(deriveAll(DEFAULT_PARAMS));
    mount();
    act(() => store().getState().setProbe(probe()));
    act(() => store().getState().setCursor({ ev: -2.6, local: { x: 0, y: 0 } }));
    expect(ofOp("fill")).toHaveLength(0);
  });
});

describe("ToneGraph gestures", () => {
  const drag = (canvas: HTMLCanvasElement, upBy: number) => {
    const from = { x: evToX(-4, r), y: r.y + r.h / 2 };
    fireEvent.pointerDown(canvas, pointer(from.x, from.y));
    fireEvent.pointerMove(canvas, pointer(from.x, from.y - upBy));
  };

  it("raises the curve around the pointer while dragging, and commits once on release", () => {
    const canvas = mount();
    drag(canvas, r.h / 8);
    expect(bandsOf()[4]).toBeGreaterThan(0.2);
    expect(rig.commits).toEqual([]);
    fireEvent.pointerUp(canvas);
    fireEvent.lostPointerCapture(canvas);
    expect(rig.commits).toEqual(["Tone Equalizer curve"]);
  });

  it("writes the derived keys with the edit, so the stage follows the drag", () => {
    const canvas = mount();
    drag(canvas, r.h / 8);
    expect(rig.develop.getState().paramBag).toMatchObject(deriveAll({ ...DEFAULT_PARAMS, bands: bandsOf() }));
  });

  it("commits nothing for a click that never moved", () => {
    const canvas = mount();
    fireEvent.pointerDown(canvas, pointer(evToX(-4, r), r.y + r.h / 2));
    fireEvent.pointerUp(canvas);
    expect(rig.commits).toEqual([]);
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
  });

  it("ignores a drag started with another button", () => {
    const canvas = mount();
    fireEvent.pointerDown(canvas, { ...pointer(evToX(-4, r), r.y + r.h / 2), button: 2 });
    fireEvent.pointerMove(canvas, pointer(evToX(-4, r), r.y));
    fireEvent.pointerUp(canvas);
    expect(rig.commits).toEqual([]);
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
  });

  it("moves the same distance whatever the UI zoom", () => {
    box = { ...box, width: 2 * WIDTH, height: 2 * HEIGHT };
    const canvas = mount();
    drag(canvas, r.h / 8);
    const zoomed = bandsOf();
    cleanup();
    rig.develop.getState().setDynParams(deriveAll(DEFAULT_PARAMS));
    box = { ...box, width: WIDTH, height: HEIGHT };
    drag(mount(), r.h / 8);
    zoomed.forEach((band, i) => expect(bandsOf()[i]).toBeCloseTo(band, 9));
  });

  it("discards a step the fit cannot take, draws the curve as unstable and commits nothing", () => {
    const canvas = mount();
    fireEvent.pointerDown(canvas, pointer(evToX(-4, r), r.y + r.h / 2));
    const move = pointer(evToX(-4, r), r.y);
    box = { ...box, top: Number.POSITIVE_INFINITY };
    calls.length = 0;
    fireEvent.pointerMove(canvas, move);
    fireEvent.pointerUp(canvas);
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
    expect(store().getState().unstable).toBe(true);
    expect(ofOp("stroke").some((c) => c.strokeStyle === RESOLVED_TOKENS.warning)).toBe(true);
    expect(rig.commits).toEqual([]);
  });

  it("resets the nine bands on a double-click, clears the warning and commits the reset", () => {
    rig.develop.getState().setDynParams(deriveAll({ ...DEFAULT_PARAMS, bands: [0, 0, 0, 0.5, 1, 0.5, 0, 0, 0] }));
    store().getState().setUnstable(true);
    const canvas = mount();
    fireEvent.doubleClick(canvas);
    expect(bandsOf()).toEqual(DEFAULT_PARAMS.bands);
    expect(store().getState().unstable).toBe(false);
    expect(rig.commits).toEqual(["Tone Equalizer reset curve"]);
  });
});
