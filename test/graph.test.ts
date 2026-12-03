// drawGraph against a recording 2D context: what is drawn, in which colour,
// with and without a histogram (the probe is null until the first frame).

import { describe, expect, it } from "vitest";
import { drawGraph, type GraphState } from "../src/Graph";
import { NODE_RADIUS, gainToY, graphHeight, histogramHeights, influenceRadius, plotRect } from "../src/graph-model";
import type { LogHistogram } from "../src/measure";
import { DEFAULT_PARAMS } from "../src/model";
import { fitOf } from "../src/params";
import { recordingContext, type Call } from "./support/recording-context";

const INK = { fg: "ink-fg", faint: "ink-faint", fill: "ink-fill", warn: "ink-warn" };
const TYPE = { px: 9, family: "ui-font" };
const W = 268;
const H = 200;

const state = (over: Partial<GraphState> = {}): GraphState => ({
  fit: fitOf(DEFAULT_PARAMS),
  histogram: null,
  hoverNode: null,
  mouseX: null,
  cursorEv: null,
  unstable: false,
  atRest: true,
  ...over,
});

const histogram = (first: number, last: number): LogHistogram => ({
  bins: Int32Array.from({ length: 256 }, (_, i) => i % 7),
  max: 6,
  first,
  last,
  count: 256,
});

const final = <T>(items: readonly T[]): T | undefined => items[items.length - 1];

const draw = (over: Partial<GraphState> = {}, type = TYPE) => {
  const { ctx, calls } = recordingContext();
  drawGraph(ctx, W, H, INK, state(over), type);
  return calls;
};

const labels = (calls: readonly Call[]) => calls.filter((c) => c.op === "fillText");

/** A label's box from its anchor, at about 0.65 em per glyph across and one em
 *  high: the canvas has no text metrics here. */
const box = (c: Call, px: number) => {
  const w = 0.65 * px * (c.text ?? "").length;
  const [x, y] = c.args;
  const left = c.textAlign === "center" ? x - w / 2 : c.textAlign === "right" || c.textAlign === "end" ? x - w : x;
  const top = c.textBaseline === "bottom" ? y - px : c.textBaseline === "middle" ? y - px / 2 : y;
  return { left, right: left + w, top, bottom: top + px };
};

const apart = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
  a.right + 1 <= b.left || b.right + 1 <= a.left || a.bottom + 1 <= b.top || b.bottom + 1 <= a.top;

const curvePath = (calls: readonly Call[]) =>
  calls.filter((c) => (c.op === "moveTo" || c.op === "lineTo") && c.lineWidth === 1.5);

describe("drawGraph", () => {
  it("draws the curve and its nine nodes without a histogram", () => {
    const calls = draw();
    expect(calls.filter((c) => c.op === "fillRect")).toHaveLength(0);
    expect(calls.filter((c) => c.op === "arc")).toHaveLength(9);
    expect(calls.filter((c) => c.op === "lineTo").length).toBeGreaterThanOrEqual(255);
    expect(calls.some((c) => c.fillStyle === INK.warn)).toBe(false);
  });

  it("draws the histogram as one filled path in the fill ink, from the plot's floor through each bin and back", () => {
    const hist = histogram(-6, -2);
    const calls = draw({ histogram: hist });
    expect(calls.filter((c) => c.op === "fillRect")).toHaveLength(0);
    const fills = calls.filter((c) => c.op === "fill" && c.fillStyle === INK.fill);
    expect(fills).toHaveLength(1);

    const end = calls.indexOf(fills[0]);
    const begin = calls.slice(0, end).map((c) => c.op).lastIndexOf("beginPath");
    const path = calls.slice(begin + 1, end);
    const r = plotRect(W, H);
    const floor = r.y + r.h;
    const heights = histogramHeights(hist, r);
    expect(path.map((c) => c.op)).toEqual(["moveTo", ...heights.map(() => "lineTo"), "lineTo", "closePath"]);
    expect(path[0].args).toEqual([r.x, floor]);
    heights.forEach((bh, k) => {
      expect(path[1 + k].args[0]).toBeCloseTo(r.x + (k / (heights.length - 1)) * r.w, 9);
      expect(path[1 + k].args[1]).toBeCloseTo(floor - bh, 9);
    });
    expect(path[path.length - 2].args).toEqual([r.x + r.w, floor]);
  });

  it("lays the histogram's fill ink down faint, and the strokes after it at full strength", () => {
    const calls = draw({ histogram: histogram(-6, -2) });
    const fill = calls.find((c) => c.op === "fill" && c.fillStyle === INK.fill);
    expect(fill?.globalAlpha).toBe(0.16);
    const curve = calls.filter((c) => c.op === "stroke" && c.lineWidth === 1.5);
    expect(curve[0]?.globalAlpha).toBe(1);
  });

  it("marks the edges the histogram overflows in the warning colour", () => {
    const marks = (first: number, last: number) =>
      draw({ histogram: histogram(first, last) }).filter((c) => c.op === "fill" && c.fillStyle === INK.warn);
    expect(marks(-6, -2)).toHaveLength(0);
    expect(marks(-6, -0.05)).toHaveLength(1);
    expect(marks(-7.95, -0.05)).toHaveLength(2);
  });

  it("strokes the curve in the warning colour only while the fit is unstable", () => {
    const warned = (unstable: boolean) =>
      draw({ unstable }).filter((c) => c.op === "stroke" && c.strokeStyle === INK.warn);
    expect(warned(false)).toHaveLength(0);
    expect(warned(true)).toHaveLength(1);
  });

  it("fills the node the pointer is on, or else the one nearest the image cursor", () => {
    const filled = (over: Partial<GraphState>) => draw(over).filter((c) => c.op === "fill");
    expect(filled({})).toHaveLength(0);
    expect(filled({ hoverNode: 4 })).toHaveLength(1);
    expect(filled({ cursorEv: -2.6 })).toHaveLength(1);
    expect(filled({ cursorEv: -2.5 })).toHaveLength(0);
  });

  it("draws the influence circle around the pointer", () => {
    const fit = fitOf(DEFAULT_PARAMS);
    const circles = draw({ mouseX: 100 }).filter((c) => c.op === "arc");
    expect(circles).toHaveLength(10);
    expect(circles[9].args[0]).toBe(100);
    expect(circles[9].args[2]).toBeCloseTo(influenceRadius(fit.sigma, plotRect(W, H)), 12);
  });

  it("draws an image cursor beyond the plot as a thick warning line at the edge", () => {
    const r = plotRect(W, H);
    const line = (ev: number) => final(draw({ cursorEv: ev }).filter((c) => c.op === "stroke"));
    expect(line(-3)).toMatchObject({ strokeStyle: INK.fg, lineWidth: 1 });
    expect(line(1.5)).toMatchObject({ strokeStyle: INK.warn, lineWidth: 3 });
    const edge = final(draw({ cursorEv: 1.5 }).filter((c) => c.op === "moveTo"));
    expect(edge?.args[0]).toBe(r.x + r.w);
  });

  it("sets the axis numbers in the interface's font at the kit's smallest text size", () => {
    expect(new Set(labels(draw()).map((c) => c.font))).toEqual(new Set(["9px ui-font"]));
    expect(new Set(labels(draw({}, { px: 11, family: "ui-font" })).map((c) => c.font))).toEqual(new Set(["11px ui-font"]));
  });

  it("keeps the gain numbers clear of the end nodes' circles, at either text size", () => {
    for (const px of [9, 11, 13]) {
      const r = plotRect(W, H, px);
      const gains = labels(draw({ fit: fitOf({ ...DEFAULT_PARAMS, bands: [0, 0, 0, 0, 0, 0, 0, 0, -2] }) }, { px, family: "ui-font" })).filter(
        (c) => c.args[0] > r.x + r.w,
      );
      expect(gains.map((c) => c.text)).toEqual(["+2", "+1", "0", "−1", "−2"]);
      for (const g of gains) expect(g.args[0]).toBeGreaterThanOrEqual(r.x + r.w + NODE_RADIUS + 1.5);
      expect(gains[4].args[1]).toBeCloseTo(gainToY(-2, r), 9);
    }
  });

  it("makes room round the plot for larger axis numbers", () => {
    const normal = plotRect(W, H, 9);
    const larger = plotRect(W, H, 13);
    expect(larger.y - 2).toBeGreaterThanOrEqual(13);
    expect(larger.w).toBeLessThan(normal.w);
    expect(W - (larger.x + larger.w + NODE_RADIUS + 1.5)).toBeGreaterThanOrEqual(2 * 0.65 * 13);
  });

  it("keeps every axis number inside the canvas and clear of its neighbours, in the dock and the narrower mask card", () => {
    for (const width of [W, 183]) {
      for (const px of [9, 11, 13]) {
        const height = graphHeight(width);
        const { ctx, calls } = recordingContext();
        drawGraph(ctx, width, height, INK, state(), { px, family: "ui-font" });
        const boxes = labels(calls).map((c) => ({ text: c.text, ...box(c, px) }));
        for (const b of boxes) {
          expect(b.left, `${b.text} at ${px}px, ${width} wide`).toBeGreaterThanOrEqual(1);
          expect(b.right, `${b.text} at ${px}px, ${width} wide`).toBeLessThanOrEqual(width - 1);
          expect(b.top, `${b.text} at ${px}px, ${width} wide`).toBeGreaterThanOrEqual(0);
        }
        boxes.forEach((a, i) =>
          boxes.slice(i + 1).forEach((b) => expect(apart(a, b), `${a.text} and ${b.text} at ${px}px, ${width} wide`).toBe(true)),
        );
      }
    }
  });

  it("draws the curve flat on the zero line while every band is 0, as the stage applies no gain", () => {
    const r = plotRect(W, H);
    const path = curvePath(draw({ atRest: true }));
    expect(path.length).toBeGreaterThanOrEqual(256);
    for (const c of path) expect(c.args[1]).toBe(gainToY(0, r));
    const circle = final(draw({ atRest: true, mouseX: 100 }).filter((c) => c.op === "arc"));
    expect(circle?.args[1]).toBe(gainToY(0, r));
  });

  it("draws the fitted curve once a band is off 0", () => {
    const fit = fitOf({ ...DEFAULT_PARAMS, bands: [0, 0, 0, 0, 1, 0, 0, 0, 0] });
    const r = plotRect(W, H);
    const ys = curvePath(draw({ fit, atRest: false })).map((c) => c.args[1]);
    expect(Math.min(...ys)).toBeLessThan(gainToY(0.5, r));
  });
});
