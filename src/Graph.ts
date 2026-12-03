// The advanced tab's graph: darktable's tone equalizer plot (te.c area_draw)
// on the themed surface, with the mask's histogram behind the curve. Dragging
// shapes the curve through the interactive fit, 4 EV per plot height around
// the pointer, one commit per gesture; double-click resets the nine bands.
// The ink is the theme's text, border and warning colours as the host resolves
// them, so every theme stays legible.

import type { PointerEvent as ReactPointerEvent } from "react";
import { curveSamples, gainAt, interactiveEdit, type Fit } from "./curve";
import {
  AXIS_PX,
  GAIN_LABEL_GAP,
  NODE_RADIUS,
  cursorLine,
  dragStep,
  evToX,
  gainToY,
  graphHeight,
  graphTooltip,
  histogramHeights,
  influenceRadius,
  nodeAt,
  nodeNear,
  overflowWarnings,
  plotRect,
  xToEv,
  type PlotRect,
} from "./graph-model";
import type { LogHistogram } from "./measure";
import { CENTERS_PARAMS, DEFAULT_PARAMS, UI_SAMPLES, sigmaOf } from "./model";
import { deriveAll, fitOf, readParams } from "./params";
import { api, h } from "./runtime";
import { store } from "./store";

/** The graph's colours, resolved for the canvas. */
export interface Ink {
  fg: string;
  faint: string;
  fill: string;
  warn: string;
}

/** The axis labels' type: the kit's smallest size in px and the interface's family. */
export interface AxisType {
  px: number;
  family: string;
}

/** The axis type from the host's resolved tokens, which carry Larger text and
 *  the theme's font; the normal size and a generic family until they resolve. */
export function axisType(text2xs: string, fontFamily: string): AxisType {
  const px = Number.parseFloat(text2xs);
  return { px: Number.isFinite(px) && px > 0 ? px : AXIS_PX, family: fontFamily || "sans-serif" };
}

export interface GraphState {
  fit: Fit;
  histogram: LogHistogram | null;
  hoverNode: number | null;
  mouseX: number | null;
  cursorEv: number | null;
  unstable: boolean;
  /** Every band at 0: the stage applies no gain, so the curve is drawn flat
   *  rather than with the fit's ripple. */
  atRest: boolean;
}

const evLabel = (ev: number) => (ev === 0 ? "+0" : `−${-ev}`);
const gainLabel = (g: number) => (g > 0 ? `+${g}` : g < 0 ? `−${-g}` : "0");

function warningMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 4, y + 3);
  ctx.lineTo(x - 4, y + 3);
  ctx.closePath();
  ctx.fill();
}

export function drawGraph(ctx: CanvasRenderingContext2D, width: number, height: number, ink: Ink, s: GraphState, type: AxisType): void {
  const r: PlotRect = plotRect(width, height, type.px);
  const gainEv = (ev: number) => (s.atRest ? 0 : Math.log2(gainAt(ev, s.fit)));
  const segment = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  ctx.clearRect(0, 0, width, height);
  ctx.font = `${type.px}px ${type.family}`;

  ctx.strokeStyle = ink.faint;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    segment(r.x + (i / 8) * r.w, r.y, r.x + (i / 8) * r.w, r.y + r.h);
    segment(r.x, r.y + (i / 8) * r.h, r.x + r.w, r.y + (i / 8) * r.h);
  }

  ctx.fillStyle = ink.fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (const ev of CENTERS_PARAMS) ctx.fillText(evLabel(ev), evToX(ev, r), r.y - 2);
  ctx.textAlign = "left";
  // "+2" hangs below the top gridline, where centring it would put it on the
  // EV row beside "+0".
  for (const g of [2, 1, 0, -1, -2]) {
    ctx.textBaseline = g === 2 ? "top" : "middle";
    ctx.fillText(gainLabel(g), r.x + r.w + GAIN_LABEL_GAP, g === 2 ? r.y + 1 : gainToY(g, r));
  }

  if (s.histogram) {
    const heights = histogramHeights(s.histogram, r);
    const floor = r.y + r.h;
    ctx.fillStyle = ink.fill;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(r.x, floor);
    heights.forEach((bh, k) => ctx.lineTo(r.x + (k / (heights.length - 1)) * r.w, floor - bh));
    ctx.lineTo(r.x + r.w, floor);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    const warn = overflowWarnings(s.histogram);
    ctx.fillStyle = ink.warn;
    if (warn.highlights) warningMark(ctx, r.x + r.w - 8, r.y + 8);
    if (warn.shadows) warningMark(ctx, r.x + 8, r.y + 8);
  }

  ctx.strokeStyle = ink.fg;
  ctx.globalAlpha = 0.5;
  segment(r.x, gainToY(0, r), r.x + r.w, gainToY(0, r));
  ctx.globalAlpha = 1;

  const samples = s.atRest ? new Float64Array(UI_SAMPLES) : curveSamples(s.fit);
  ctx.strokeStyle = s.unstable || !s.fit.valid ? ink.warn : ink.fg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  samples.forEach((g, k) => {
    const x = r.x + (k / (samples.length - 1)) * r.w;
    if (k === 0) ctx.moveTo(x, gainToY(g, r));
    else ctx.lineTo(x, gainToY(g, r));
  });
  ctx.stroke();

  const lit = s.hoverNode ?? (s.cursorEv !== null ? nodeNear(s.cursorEv) : null);
  ctx.fillStyle = ink.fg;
  ctx.strokeStyle = ink.fg;
  CENTERS_PARAMS.forEach((ev, i) => {
    const x = evToX(ev, r);
    const y = gainToY(gainEv(ev), r);
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.3;
    segment(x, gainToY(0, r), x, y);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, NODE_RADIUS, 0, 2 * Math.PI);
    if (i === lit) ctx.fill();
    else ctx.stroke();
  });

  if (s.mouseX !== null) {
    const ev = xToEv(s.mouseX, r);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.mouseX, gainToY(gainEv(ev), r), influenceRadius(s.fit.sigma, r), 0, 2 * Math.PI);
    ctx.stroke();
  }

  if (s.cursorEv !== null) {
    const c = cursorLine(s.cursorEv, r);
    ctx.strokeStyle = c.outside ? ink.warn : ink.fg;
    ctx.lineWidth = c.outside ? 3 : 1;
    segment(c.x, r.y, c.x, r.y + r.h);
  }
}

interface Drag {
  x: number;
  y: number;
  moved: boolean;
}

export function ToneGraph() {
  const { useEffect, useLayoutEffect, useRef, useState } = api().react;
  // The photo's bag in the dock, a mask's in the Masking panel. The probe's
  // histogram, the image cursor and the unstable note are the photo's.
  const scope = api().develop.useParamScope();
  const inMask = scope.maskId !== null;
  const paramBag = scope.getParams();
  const histogram = store()((s) => (inMask ? null : (s.probe?.histogram ?? null)));
  const cursorEv = store()((s) => (inMask ? null : (s.cursor?.ev ?? null)));
  const unstable = store()((s) => s.unstable) && !inMask;
  const setUnstable = (on: boolean) => {
    if (!inMask) store().getState().setUnstable(on);
  };
  const [width, setWidth] = useState(240);
  const [hoverNode, setHoverNode] = useState<number | null>(null);
  const [mouseX, setMouseX] = useState<number | null>(null);
  const tokens = api().ui.useResolvedTokens();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const height = graphHeight(width);
  const type = axisType(tokens.text2xs, tokens.fontFamily);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 40) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ink: Ink = { fg: tokens.textPrimary, faint: tokens.borderSubtle, fill: tokens.textMuted, warn: tokens.warning };
    const p = readParams(paramBag);
    drawGraph(ctx, width, height, ink, {
      fit: fitOf(p),
      atRest: p.bands.every((b) => b === 0),
      histogram,
      hoverNode,
      mouseX,
      cursorEv,
      unstable,
    }, type);
  }, [paramBag, histogram, cursorEv, unstable, hoverNode, mouseX, width, height, tokens]);

  const local = (e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) =>
    api().develop.framePoint(e.currentTarget, e.clientX, e.clientY);

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { ...local(e), moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const at = local(e);
    const r = plotRect(width, height, type.px);
    setMouseX(at.x);
    setHoverNode(nodeAt(at.x, r));
    const drag = dragRef.current;
    if (!drag) return;
    const step = dragStep(drag, at, r);
    const p = readParams(scope.getParams());
    const bands = interactiveEdit(p.bands, sigmaOf(p.curveSmoothing), step.x0, step.offset);
    if (bands) scope.setParams(deriveAll({ ...p, bands }));
    setUnstable(bands === null);
    dragRef.current = { x: at.x, y: at.y, moved: drag.moved || bands !== null };
  };

  const end = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved) scope.commit("Tone Equalizer curve");
  };

  const onDoubleClick = () => {
    scope.setParams(deriveAll({ ...readParams(scope.getParams()), bands: DEFAULT_PARAMS.bands }));
    setUnstable(false);
    scope.commit("Tone Equalizer reset curve");
  };

  return h(
    "div",
    { ref: wrapRef, style: { width: "100%" } },
    h("canvas", {
      ref: canvasRef,
      role: "img",
      "aria-label": "Tone equalizer curve",
      title: graphTooltip(histogram && overflowWarnings(histogram)),
      style: {
        width: "100%",
        height,
        display: "block",
        borderRadius: 3,
        background: api().ui.tokens.surface0,
        touchAction: "none",
        cursor: api().cursors.resolve("crosshair"),
      },
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onLostPointerCapture: end,
      onPointerLeave: () => {
        setMouseX(null);
        setHoverNode(null);
      },
      onDoubleClick,
    }),
  );
}
