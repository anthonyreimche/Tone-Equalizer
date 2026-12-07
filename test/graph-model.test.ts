// The graph's arithmetic: the bands' places across −8…0 EV, the reach of a
// drag, the histogram's bars and overflow marks, and the image cursor's line.

import { describe, expect, it } from "vitest";
import { BAND_POSITIONS, cursorLine, graphTooltip, histogramHeights, nodeNear, overflowWarnings, reachOf } from "../src/graph-model";
import type { LogHistogram } from "../src/measure";

describe("bands and reach", () => {
  it("puts the nine bands an eighth of the way apart, −8 EV at the left", () => {
    expect(BAND_POSITIONS).toEqual([0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]);
  });

  it("finds the band within 0.45 EV of the image cursor's exposure", () => {
    expect(nodeNear(-2.6)).toBe(5);
    expect(nodeNear(-2.5)).toBeNull();
    expect(nodeNear(0.3)).toBe(8);
    expect(nodeNear(-9)).toBeNull();
    expect(Object.is(nodeNear(-8.2), 0)).toBe(true);
    expect(nodeNear(Number.NaN)).toBeNull();
  });

  it("reaches σ/√2 EV, as a share of the 8 EV across", () => {
    expect(reachOf(Math.SQRT2)).toBeCloseTo(1 / 8, 12);
  });
});

describe("histogram and cursor", () => {
  const hist = (bins: number[], first: number, last: number): LogHistogram => ({
    bins: Int32Array.from(bins),
    max: Math.max(1, ...bins),
    first,
    last,
    count: bins.reduce((a, b) => a + b, 0),
  });

  it("scales the bars to 96 % of the plot at the busiest bin", () => {
    const heights = histogramHeights(hist([0, 5, 10], -6, -2), 150);
    [0, 0.48 * 150, 0.96 * 150].forEach((v, i) => expect(heights[i]).toBeCloseTo(v, 9));
  });

  it("warns when the 95 % point passes −0.1 EV or the 5 % point −7.9 EV", () => {
    expect(overflowWarnings(hist([1], -7.95, -0.05))).toEqual({ highlights: true, shadows: true });
    expect(overflowWarnings(hist([1], -7.5, -0.5))).toEqual({ highlights: false, shadows: false });
  });

  it("explains each overflow mark in the graph's tooltip", () => {
    const base = "Drag to shape the curve; double-click to reset it";
    expect(graphTooltip(null)).toBe(base);
    expect(graphTooltip({ highlights: false, shadows: false })).toBe(base);
    const both = graphTooltip({ highlights: true, shadows: true }).split("\n");
    expect(both[0]).toBe(base);
    expect(both[1]).toMatch(/^Top-right mark: .*0 EV.*lower Mask exposure/);
    expect(both[2]).toMatch(/^Top-left mark: .*−8 EV.*raise Mask exposure/);
    expect(graphTooltip({ highlights: false, shadows: true }).split("\n")).toEqual([base, both[2]]);
  });

  it("clamps the cursor's line to the plot and flags it outside [−8, 0] EV", () => {
    expect(cursorLine(-3)).toEqual({ position: 5 / 8, outside: false });
    expect(cursorLine(1.5)).toEqual({ position: 1, outside: true });
    expect(cursorLine(-9)).toEqual({ position: 0, outside: true });
  });
});
