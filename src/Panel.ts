// The Tone Equalizer panel: darktable's three notebook pages as tabs (simple:
// the nine bands; advanced: the graph, curve smoothing and the two mask
// compensations, with their auto buttons below; masking: the filter), the preset
// menu, and the Display exposure mask / Adjust on image toggles. Sliders write
// the bag live and commit on release with their own label.
//
// It edits whatever useParamScope hands it: the photo's bag in the dock, a
// mask's in the Masking panel's Adjust tab. The auto buttons, the probe they
// read and the two toggles measure or drive the photo's own Tone Equalizer, so
// they show only in the dock.

import type { ReactNode } from "react";
import { ToneGraph } from "./Graph";
import { bandLabel } from "./graph-model";
import { autoContrast, autoExposure, type LogHistogram } from "./measure";
import { CENTERS_PARAMS, DEFAULT_PARAMS, type Details, type Estimator, type Params } from "./model";
import { HARD, deriveAll, fitOf, readParams } from "./params";
import { PRESETS } from "./presets";
import { probeSignature, startLiveProbe } from "./readback";
import { api, h } from "./runtime";
import { store, type Probe } from "./store";

export type Tab = "simple" | "advanced" | "masking";
export const TABS: readonly { value: Tab; label: string }[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
  { value: "masking", label: "Masking" },
];
export const TAB_SETTING = "tab";

export interface SliderSpec {
  readonly label: string;
  /** darktable's soft range: the slider's span. */
  readonly min: number;
  readonly max: number;
  /** darktable's hard range: how far a value set past the soft range widens it. */
  readonly hardMin: number;
  readonly hardMax: number;
  readonly step: number;
  read(p: Params): number;
  write(p: Params, value: number): Params;
  readonly commitLabel: string;
  /** The full name, shown as a tooltip where the label is shortened. */
  readonly tooltip?: string;
  /** A number and its unit, shown as is in every language. */
  readonly numeric?: boolean;
}

export const BAND_SLIDERS: readonly SliderSpec[] = CENTERS_PARAMS.map((ev, i) => ({
  label: bandLabel(ev),
  min: HARD.band.min,
  max: HARD.band.max,
  hardMin: HARD.band.min,
  hardMax: HARD.band.max,
  step: 0.01,
  read: (p) => p.bands[i],
  write: (p, value) => ({ ...p, bands: p.bands.map((b, k) => (k === i ? value : b)) }),
  commitLabel: bandLabel(ev),
  numeric: true,
}));

export const SMOOTHING_SLIDER: SliderSpec = {
  label: "Curve smoothing",
  min: -1,
  max: 1,
  hardMin: HARD.smoothing.min,
  hardMax: HARD.smoothing.max,
  step: 0.01,
  read: (p) => p.curveSmoothing,
  write: (p, curveSmoothing) => ({ ...p, curveSmoothing }),
  commitLabel: "curve smoothing",
};

export const EXPOSURE_SLIDER: SliderSpec = {
  label: "Mask exposure",
  min: -4,
  max: 4,
  hardMin: HARD.boost.min,
  hardMax: HARD.boost.max,
  step: 0.01,
  read: (p) => p.exposureBoost,
  write: (p, exposureBoost) => ({ ...p, exposureBoost }),
  commitLabel: "mask exposure",
  tooltip: "Mask exposure compensation",
};

export const CONTRAST_SLIDER: SliderSpec = {
  label: "Mask contrast",
  min: -2,
  max: 2,
  hardMin: HARD.boost.min,
  hardMax: HARD.boost.max,
  step: 0.01,
  read: (p) => p.contrastBoost,
  write: (p, contrastBoost) => ({ ...p, contrastBoost }),
  commitLabel: "mask contrast",
  tooltip: "Mask contrast compensation",
};

export const DIFFUSION_SLIDER: SliderSpec = {
  label: "Filter diffusion",
  min: 1,
  max: 5,
  hardMin: HARD.iterations.min,
  hardMax: HARD.iterations.max,
  step: 1,
  read: (p) => p.iterations,
  write: (p, value) => ({ ...p, iterations: Math.round(value) }),
  commitLabel: "filter diffusion",
};

export const DIAMETER_SLIDER: SliderSpec = {
  label: "Smoothing diameter",
  min: 1,
  max: 45,
  hardMin: HARD.blending.min,
  hardMax: HARD.blending.max,
  step: 0.1,
  read: (p) => p.blending,
  write: (p, blending) => ({ ...p, blending }),
  commitLabel: "smoothing diameter",
};

export const FEATHERING_SLIDER: SliderSpec = {
  label: "Feathering",
  min: 0.1,
  max: 50,
  hardMin: HARD.feathering.min,
  hardMax: HARD.feathering.max,
  step: 0.01,
  read: (p) => p.feathering,
  write: (p, feathering) => ({ ...p, feathering }),
  commitLabel: "feathering",
  tooltip: "Edges refinement/feathering",
};

export function sliderSpan(spec: SliderSpec, value: number): { min: number; max: number } {
  return {
    min: Math.max(spec.hardMin, Math.min(spec.min, value)),
    max: Math.min(spec.hardMax, Math.max(spec.max, value)),
  };
}

const decimals = (step: number) => (String(step).split(".")[1] ?? "").length;

/** The value as the slider shows it: to the step's precision, so a float32
 *  band (0.6499999761581421) reads 0.65. Display only; the bag keeps the
 *  exact value. */
export function shownValue(spec: SliderSpec, value: number): number {
  return Number(value.toFixed(decimals(spec.step)));
}

/** darktable's luminance estimators, in its combobox order. */
export const ESTIMATOR_OPTIONS: readonly { value: Estimator; label: string }[] = [
  { value: "mean", label: "RGB average" },
  { value: "lightness", label: "HSL lightness" },
  { value: "value", label: "HSV value / RGB max" },
  { value: "norm1", label: "RGB sum" },
  { value: "norm2", label: "RGB euclidean norm" },
  { value: "power", label: "RGB power norm" },
  { value: "geomean", label: "RGB geometric mean" },
];

/** darktable's "preserve details" choices, in its combobox order. */
export const DETAILS_OPTIONS: readonly { value: Details; label: string }[] = [
  { value: "none", label: "No" },
  { value: "avg-guided", label: "Averaged guided filter" },
  { value: "guided", label: "Guided filter" },
  { value: "avg-eigf", label: "Averaged EIGF" },
  { value: "eigf", label: "EIGF" },
];

/** show_guiding_controls (te.c:2369-2408). */
export function visibleControls(details: Details): { filter: boolean; contrast: boolean } {
  return { filter: details !== "none", contrast: details === "eigf" || details === "guided" };
}

export const UNSTABLE_MESSAGE = "The interpolation is unstable, decrease the curve smoothing";
export const ADJUST_TOOLTIP = "Scroll over the image to change the tone there: Shift for 1 EV steps, Alt for 0.1 EV. Esc stops.";

/** An auto button's result; a non-finite one (the deciles coincide, as
 *  upstream) is null: the click is discarded. deriveAll holds the rest to the
 *  hard range. */
const finite = (v: number): number | null => (Number.isFinite(v) ? v : null);

/** darktable's "wait for the preview to finish recomputing": the probe's
 *  histogram counts only while the probe was rendered from what the develop
 *  state holds now, since the auto buttons undo the current boosts. */
function measuredHistogram(probe: Probe | null, signature: string): LogHistogram | null {
  return probe && probe.signature === signature ? probe.histogram : null;
}

function readTab(): Tab {
  const saved = api().settings.get<string>(TAB_SETTING, "simple");
  return TABS.find((t) => t.value === saved)?.value ?? "simple";
}

export function TonePanel() {
  const { useEffect, useState } = api().react;
  const { Slider } = api().components;
  const { Button, Field, Row, SegmentedControl, Select, Stack, Toggle } = api().ui;
  const dev = api().stores.useDevelopStore;
  const scope = api().develop.useParamScope();
  const inMask = scope.maskId !== null;
  const [tab, setTab] = useState<Tab>(readTab);
  const probe = store()((s) => s.probe);
  // Only the Advanced page compares it, and it stringifies the core params.
  const signature = dev((s) => (tab === "advanced" && !inMask ? probeSignature(s) : ""));
  const showMask = store()((s) => s.showMask);
  const adjusting = store()((s) => s.adjusting);
  // The note a failed graph drag leaves is the photo's curve's.
  const unstable = store()((s) => s.unstable) && !inMask;
  const p = readParams(scope.getParams());
  const visible = visibleControls(p.details);
  const t = api().i18n.useT();
  const warn = tab === "advanced" && (unstable || (!fitOf(p).valid && p.bands.some((b) => b !== 0)));

  useEffect(() => {
    if (inMask) return undefined;
    const stop = startLiveProbe();
    return () => {
      stop();
      const ui = store().getState();
      ui.setShowMask(false);
      ui.setAdjusting(false);
    };
  }, [inMask]);

  useEffect(() => {
    if (!warn) return undefined;
    const notice = api().ui.notify({ message: t(UNSTABLE_MESSAGE), tone: "warning" });
    return () => notice.close();
  }, [warn]);

  const live = () => readParams(scope.getParams());
  const measured = () => measuredHistogram(store().getState().probe, probeSignature(dev.getState()));
  const apply = (next: Params) => {
    if (!inMask) store().getState().setUnstable(false);
    scope.setParams(deriveAll(next));
  };
  const commit = (what: string, detail?: string) => scope.commit(`Tone Equalizer ${what}`, detail ? { detail } : undefined);

  const slider = (spec: SliderSpec): ReactNode => {
    const value = shownValue(spec, spec.read(p));
    const span = sliderSpan(spec, value);
    return h(Slider, {
      key: spec.label,
      label: spec.numeric ? spec.label : t(spec.label),
      title: spec.tooltip && t(spec.tooltip),
      value,
      min: span.min,
      max: span.max,
      step: spec.step,
      defaultValue: spec.read(DEFAULT_PARAMS),
      onChange: (v: number) => apply(spec.write(live(), v)),
      onCommit: () => commit(spec.commitLabel),
    });
  };

  const choose = <T extends string>(label: string, value: T, options: readonly { value: T; label: string }[], set: (v: T) => Params, what: string) =>
    h(
      Field,
      { key: label, label: t(label) },
      h(Select, {
        value,
        ariaLabel: t(label),
        options: options.map((o) => ({ value: o.value, label: t(o.label) })),
        onChange: (v: string) => {
          const picked = options.find((o) => o.value === v);
          if (!picked) return;
          apply(set(picked.value));
          commit(what);
        },
      }),
    );

  const autoButton = (ready: boolean, label: string, title: string, what: string, next: (histogram: LogHistogram) => Params | null) =>
    h(
      Button,
      {
        size: "sm",
        disabled: !ready,
        "aria-label": t(title),
        title: ready ? t(title) : t("Wait for the preview to finish recomputing"),
        onClick: () => {
          const histogram = measured();
          if (!histogram) return;
          const target = next(histogram);
          if (!target) return;
          apply(target);
          commit(what);
        },
      },
      t(label),
    );

  const advancedPage = (): ReactNode[] => {
    const ready = measuredHistogram(probe, signature) !== null;
    const autoExposureButton = autoButton(ready, "Auto exposure", "Auto-adjust the mask exposure", "auto mask exposure", (histogram) => {
      const cur = live();
      const exposureBoost = finite(autoExposure(histogram.first, histogram.last, cur.exposureBoost, cur.contrastBoost));
      return exposureBoost === null ? null : { ...cur, exposureBoost };
    });
    const autoContrastButton = autoButton(ready, "Auto contrast", "Auto-adjust the mask contrast", "auto mask contrast", (histogram) => {
      const cur = live();
      const contrastBoost = finite(autoContrast(histogram.first, histogram.last, cur));
      return contrastBoost === null ? null : { ...cur, contrastBoost };
    });
    // The buttons sit below the sliders, not in their rows, so every value on
    // the page lines up as in core's panels.
    return [
      h(ToneGraph, { key: "graph" }),
      h(
        Stack,
        { key: "sliders", gap: 2 },
        slider(SMOOTHING_SLIDER),
        slider(EXPOSURE_SLIDER),
        visible.contrast ? slider(CONTRAST_SLIDER) : null,
      ),
      inMask
        ? null
        : h(Row, { key: "auto", gap: 6, justify: "flex-end" }, autoExposureButton, visible.contrast ? autoContrastButton : null),
    ];
  };

  const pages: Record<Tab, () => ReactNode[]> = {
    simple: () => [h(Stack, { key: "bands", gap: 2 }, ...BAND_SLIDERS.map(slider))],
    advanced: advancedPage,
    masking: () => [
      choose("Luminance estimator", p.estimator, ESTIMATOR_OPTIONS, (estimator) => ({ ...live(), estimator }), "luminance estimator"),
      choose("Preserve details", p.details, DETAILS_OPTIONS, (details) => ({ ...live(), details }), "preserve details"),
      visible.filter
        ? h(Stack, { key: "filter", gap: 2 }, slider(DIFFUSION_SLIDER), slider(DIAMETER_SLIDER), slider(FEATHERING_SLIDER))
        : null,
    ],
  };

  const presetMenu = h(Select, {
    value: "",
    placeholder: t("Preset"),
    ariaLabel: t("Preset"),
    options: PRESETS.map((preset) => ({ value: preset.name, label: t(preset.name) })),
    onChange: (name: string) => {
      const preset = PRESETS.find((x) => x.name === name);
      if (!preset) return;
      apply(preset.params);
      commit("preset", preset.name);
    },
  });

  return h(
    Stack,
    // A core panel's dock body pads 12 px; a mask's Adjust card pads itself.
    { gap: 6, style: inMask ? undefined : { padding: 12 } },
    presetMenu,
    h(SegmentedControl, {
      value: tab,
      size: "sm",
      options: TABS.map((o) => ({ value: o.value, label: t(o.label) })),
      onChange: (v: string) => {
        const picked = TABS.find((o) => o.value === v);
        if (!picked) return;
        setTab(picked.value);
        api().settings.set(TAB_SETTING, picked.value);
      },
    }),
    h(Stack, { gap: 4 }, ...pages[tab]()),
    inMask
      ? null
      : h(Toggle, { label: t("Display exposure mask"), checked: showMask, onChange: (on: boolean) => store().getState().setShowMask(on) }),
    inMask
      ? null
      : h(Toggle, {
          label: t("Adjust on image"),
          title: t(ADJUST_TOOLTIP),
          checked: adjusting,
          onChange: (on: boolean) => store().getState().setAdjusting(on),
        }),
  );
}
