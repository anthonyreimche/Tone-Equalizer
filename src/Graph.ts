// The advanced tab's graph: core's band curve editor over the nine exposure
// bands, darktable's tone equalizer plot (te.c area_draw) with the mask's
// histogram behind the curve. Dragging shapes the curve through the
// interactive fit, 4 EV per plot height around the pointer, one commit per
// gesture; double-click resets the nine bands. The histogram, its overflow
// marks and the image cursor's line take the theme's resolved colours.

import { gainAt, interactiveEdit } from "./curve";
import {
  BAND_POSITIONS,
  bandLabel,
  bandsDetail,
  cursorLine,
  gainLabel,
  graphTooltip,
  histogramHeights,
  nodeNear,
  overflowWarnings,
  reachOf,
} from "./graph-model";
import type { LogHistogram } from "./measure";
import { CENTERS_PARAMS, DEFAULT_PARAMS, MAX_EV, MIN_EV, sigmaOf } from "./model";
import { HARD, deriveAll, fitOf, readParams } from "./params";
import { api, h } from "./runtime";
import type { BandCurve, BandCurvePlot } from "./safelight";
import { store } from "./store";

const SPAN = MAX_EV - MIN_EV;
const RANGE = [HARD.band.min, HARD.band.max] as const;
const BAND_LABELS = CENTERS_PARAMS.map(bandLabel);
/** darktable's axis numbers: each band's exposure across, the correction in EV down. */
const TICKS = {
  x: CENTERS_PARAMS.map((ev, i) => ({ at: BAND_POSITIONS[i], label: ev === 0 ? "+0" : `−${-ev}` })),
  y: [2, 1, 0, -1, -2].map((g) => ({ at: g, label: g > 0 ? `+${g}` : g < 0 ? `−${-g}` : "0" })),
};
/** The histogram lies faint behind the curve. */
const HISTOGRAM_ALPHA = 0.16;

/** The colours the painters draw in, resolved for the canvas. */
export interface Ink {
  fg: string;
  fill: string;
  warn: string;
}

function warningMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 4, y + 3);
  ctx.lineTo(x - 4, y + 3);
  ctx.closePath();
  ctx.fill();
}

/** The mask's histogram, from the plot's floor through each bin and back. */
export function paintHistogram(ctx: CanvasRenderingContext2D, plot: BandCurvePlot, histogram: LogHistogram, ink: Ink): void {
  const heights = histogramHeights(histogram, plot.height);
  const floor = plot.top + plot.height;
  ctx.fillStyle = ink.fill;
  ctx.globalAlpha = HISTOGRAM_ALPHA;
  ctx.beginPath();
  ctx.moveTo(plot.left, floor);
  heights.forEach((bh, k) => ctx.lineTo(plot.left + (k / (heights.length - 1)) * plot.width, floor - bh));
  ctx.lineTo(plot.left + plot.width, floor);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** darktable's overflow marks in the plot's top corners, and the image
 *  cursor's exposure as a line, thick and in the warning colour past the plot. */
export function paintMarks(
  ctx: CanvasRenderingContext2D,
  plot: BandCurvePlot,
  histogram: LogHistogram | null,
  cursorEv: number | null,
  ink: Ink,
): void {
  if (histogram) {
    const warn = overflowWarnings(histogram);
    ctx.fillStyle = ink.warn;
    if (warn.highlights) warningMark(ctx, plot.left + plot.width - 8, plot.top + 8);
    if (warn.shadows) warningMark(ctx, plot.left + 8, plot.top + 8);
  }
  if (cursorEv === null) return;
  const c = cursorLine(cursorEv);
  const x = plot.x(c.position);
  ctx.strokeStyle = c.outside ? ink.warn : ink.fg;
  ctx.lineWidth = c.outside ? 3 : 1;
  ctx.beginPath();
  ctx.moveTo(x, plot.top);
  ctx.lineTo(x, plot.top + plot.height);
  ctx.stroke();
}

export function ToneGraph() {
  const { BandCurveEditor } = api().components;
  // The photo's bag in the dock, a mask's in the Masking panel. The probe's
  // histogram, the image cursor and the unstable note are the photo's.
  const scope = api().develop.useParamScope();
  const inMask = scope.maskId !== null;
  const histogram = store()((s) => (inMask ? null : (s.probe?.histogram ?? null)));
  const cursorEv = store()((s) => (inMask ? null : (s.cursor?.ev ?? null)));
  const unstable = store()((s) => s.unstable) && !inMask;
  const setUnstable = (on: boolean) => {
    if (!inMask) store().getState().setUnstable(on);
  };
  const tokens = api().ui.useResolvedTokens();
  const t = api().i18n.useT();
  const ink: Ink = { fg: tokens.textPrimary, fill: tokens.textMuted, warn: tokens.warning };
  const p = readParams(scope.getParams());
  const fit = fitOf(p);
  // Every band at 0: the stage applies no gain, so the curve is drawn flat
  // rather than with the fit's ripple.
  const atRest = p.bands.every((b) => b === 0);
  const curve: BandCurve = {
    values: p.bands,
    label: t("Exposure correction"),
    color: unstable || !fit.valid ? ink.warn : undefined,
    baseline: 0,
    evaluate: (x) => (atRest ? 0 : Math.log2(gainAt(MIN_EV + x * SPAN, fit))),
  };

  const gesture = api().react.useRef<readonly number[] | null>(null);
  const writeBands = (bands: readonly number[]) => {
    const now = readParams(scope.getParams());
    gesture.current ??= now.bands;
    scope.setParams(deriveAll({ ...now, bands }));
  };
  const commitBands = (label: string) => {
    const detail = bandsDetail(gesture.current ?? p.bands, readParams(scope.getParams()).bands);
    gesture.current = null;
    scope.commit(label, { detail });
  };

  // darktable's drag reads the bands from the edit and adds the step at the
  // previous pointer's exposure; the editor's own copy goes unused.
  const step = (_shown: readonly number[], centre: number, delta: number): number[] | null => {
    const now = readParams(scope.getParams());
    const bands = interactiveEdit(now.bands, sigmaOf(now.curveSmoothing), MIN_EV + centre * SPAN, delta);
    setUnstable(bands === null);
    return bands;
  };

  return h(BandCurveEditor, {
    label: t("Tone equalizer curve"),
    positions: BAND_POSITIONS,
    curves: [curve],
    range: RANGE,
    pull: { kind: "step", step },
    radius: reachOf(fit.sigma),
    bandLabels: BAND_LABELS,
    formatValue: gainLabel,
    readout: true,
    ticks: TICKS,
    highlight: cursorEv === null ? undefined : (nodeNear(cursorEv) ?? undefined),
    title: graphTooltip(histogram && overflowWarnings(histogram), t),
    paintBackground: histogram ? (ctx, plot) => paintHistogram(ctx, plot, histogram, ink) : undefined,
    paintOverlay: (ctx, plot) => paintMarks(ctx, plot, histogram, cursorEv, ink),
    onChange: (bands) => writeBands(bands),
    onCommit: () => commitBands("Tone Equalizer curve"),
    onReset: () => {
      writeBands(DEFAULT_PARAMS.bands);
      setUnstable(false);
      commitBands("Tone Equalizer reset curve");
    },
  });
}
