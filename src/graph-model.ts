// The advanced tab's graph, as arithmetic: where darktable's plot (te.c
// area_draw) puts the nine bands across −8…0 EV, how far a drag reaches, the
// histogram's bars and overflow marks, and the image cursor's line. The plot
// itself is core's band curve editor.

import type { LogHistogram } from "./measure";
import { CENTERS_PARAMS, MAX_EV, MIN_EV } from "./model";

const SPAN = MAX_EV - MIN_EV;

/** Each band's place across the plot, −8 EV at the left edge and 0 EV at the right. */
export const BAND_POSITIONS: readonly number[] = CENTERS_PARAMS.map((ev) => (ev - MIN_EV) / SPAN);

/** A band's name: "−3 EV", "+0 EV". */
export const bandLabel = (ev: number): string => (ev === 0 ? "+0 EV" : `−${-ev} EV`);

/** The bands a gesture moved, each as the readout names it and shows its new gain. */
export const bandsDetail = (before: readonly number[], after: readonly number[]): string =>
  CENTERS_PARAMS.flatMap((ev, i) => (before[i] === after[i] ? [] : [`${bandLabel(ev)} ${gainLabel(after[i])}`])).join(" · ");

/** A correction as the readout shows it: "+0.50 EV", "−1.25 EV". */
export const gainLabel = (gain: number): string => `${gain > 0 ? "+" : gain < 0 ? "−" : ""}${Math.abs(gain).toFixed(2)} EV`;

/** The band within 0.45 EV of an exposure: the one the image cursor would
 *  change (te.c:3622-3635), or null between bands. The `+ 0` keeps the index
 *  a plain 0 where Math.round(−0.3) gives −0. */
export function nodeNear(ev: number): number | null {
  const i = Math.round(ev - MIN_EV) + 0;
  if (i < 0 || i >= CENTERS_PARAMS.length) return null;
  return Math.abs(ev - CENTERS_PARAMS[i]) <= 0.45 ? i : null;
}

/** The influence circle, σ/√2 EV (te.c:3458-3468), as a share of the plot's width. */
export function reachOf(sigma: number): number {
  return sigma / Math.SQRT2 / SPAN;
}

/** count/max × 0.96 of the plot height per bin (te.c:3359-3376). */
export function histogramHeights(h: LogHistogram, plotHeight: number): number[] {
  return Array.from(h.bins, (n) => (n / h.max) * 0.96 * plotHeight);
}

/** darktable's overflow marks (te.c:3378-3400). */
export function overflowWarnings(h: LogHistogram): { highlights: boolean; shadows: boolean } {
  return { highlights: h.last > -0.1, shadows: h.first < -7.9 };
}

/** The graph's tooltip, with a line for each overflow mark it draws, each
 *  line through `t` (api.i18n's, in the panel). */
export function graphTooltip(warn: { highlights: boolean; shadows: boolean } | null, t: (key: string) => string = (key) => key): string {
  const lines = [t("Drag to shape the curve; double-click to reset it")];
  if (warn?.highlights)
    lines.push(t("Top-right mark: the brightest 5 % of the mask reaches 0 EV, past the last band; lower Mask exposure or Mask contrast to bring it in"));
  if (warn?.shadows)
    lines.push(t("Top-left mark: the darkest 5 % of the mask reaches −8 EV, past the first band; raise Mask exposure or lower Mask contrast to bring it in"));
  return lines.join("\n");
}

/** The image cursor's line, clamped to the plot and flagged outside [−8, 0] EV. */
export function cursorLine(ev: number): { position: number; outside: boolean } {
  return { position: (Math.min(Math.max(ev, MIN_EV), MAX_EV) - MIN_EV) / SPAN, outside: ev < MIN_EV || ev > MAX_EV };
}
