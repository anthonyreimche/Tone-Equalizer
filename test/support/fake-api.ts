// A stand-in Safelight API over real React and zustand: the develop store
// holds a param bag and records commits; renders, captures and registrations
// are recorded; the ui kit and the Slider are plain DOM so Testing Library can
// find controls by their labels. Core's BandCurveEditor is a stub that keeps
// the props it was last drawn with, so a test can drive its gestures'
// callbacks and its painters.

import * as React from "react";
import { create, type StoreApi } from "zustand";
import type {
  AppStore,
  BandCurveEditorProps,
  ButtonProps,
  CanvasTool,
  DevelopOverlayState,
  DevelopParams,
  DevelopState,
  FieldProps,
  Mask,
  NoticeOptions,
  OverlayRect,
  PanelContribution,
  ParamScope,
  ProcessingStageContribution,
  ResolvedTokens,
  RowProps,
  SafelightAPI,
  SegmentedControlProps,
  SelectProps,
  SliderProps,
  SlotContribution,
  StackProps,
  ToggleProps,
  UIKit,
  UITokens,
} from "../../src/safelight";

const e = React.createElement;

type RenderOptions = NonNullable<Parameters<SafelightAPI["develop"]["renderPhotoFrame"]>[3]>;
type CaptureOptions = NonNullable<Parameters<SafelightAPI["develop"]["captureFrame"]>[1]>;

/** The develop store's members the extension touches. */
type FakeDevelopState = Pick<
  DevelopState,
  "photoId" | "params" | "previewParams" | "previewParamBag" | "paramBag" | "histogram" | "setDynParams" | "updateMaskBag" | "commitEdit"
>;

/** The kit's members the extension uses. */
type FakeUiKit = Pick<UIKit, "Button" | "Select" | "SegmentedControl" | "Toggle" | "Row" | "Stack" | "Field" | "tokens">;

/** The host's members the extension touches. */
type FakeMembers = Pick<
  SafelightAPI,
  | "version"
  | "extensionId"
  | "react"
  | "registerProcessingStage"
  | "unregisterProcessingStage"
  | "registerPanel"
  | "registerSlot"
  | "unregisterSlot"
  | "i18n"
> & {
  settings: Pick<SafelightAPI["settings"], "get" | "set">;
  components: Pick<SafelightAPI["components"], "Slider" | "BandCurveEditor">;
  ui: FakeUiKit & Pick<SafelightAPI["ui"], "useResolvedTokens" | "notify">;
  stores: Pick<SafelightAPI["stores"], "create" | "useDevelopStore">;
  cursors: Pick<SafelightAPI["cursors"], "resolve">;
  develop: Pick<
    SafelightAPI["develop"],
    | "useCanvasToolHeld"
    | "setCanvasTool"
    | "framePoint"
    | "useDevelopOverlay"
    | "captureFrame"
    | "renderPhotoFrame"
    | "useParamScope"
  >;
};

/** What the fake's useResolvedTokens hands out until a test changes it: the
 *  canvas ink's tokens, each a string naming itself. */
export const RESOLVED_TOKENS = {
  textPrimary: "resolved-text-primary",
  borderSubtle: "resolved-border-subtle",
  textMuted: "resolved-text-muted",
  warning: "resolved-warning",
  text2xs: "9px",
  fontFamily: "resolved-font",
} as const;

const ui: FakeUiKit = {
  Button: ({ variant: _variant, size: _size, active, full: _full, children, ...rest }: ButtonProps) =>
    e("button", { type: "button", "aria-pressed": active, ...rest }, children),
  Select: ({ value, onChange, options, ariaLabel, placeholder, disabled }: SelectProps) =>
    e(
      "select",
      { value, "aria-label": ariaLabel, disabled, onChange: (ev: React.ChangeEvent<HTMLSelectElement>) => onChange(ev.target.value) },
      e("option", { value: "" }, placeholder ?? ""),
      ...(options ?? []).map((o) => e("option", { key: o.value, value: o.value }, o.label)),
    ),
  SegmentedControl: ({ value, onChange, options }: SegmentedControlProps) =>
    e(
      "div",
      { role: "group" },
      ...options.map((o) =>
        e("button", { key: o.value, type: "button", title: o.title, "aria-pressed": o.value === value, onClick: () => onChange(o.value) }, o.label),
      ),
    ),
  Toggle: ({ checked, onChange, label, ariaLabel, title }: ToggleProps) =>
    e(
      "label",
      { title },
      e("input", {
        type: "checkbox",
        checked,
        "aria-label": ariaLabel ?? (typeof label === "string" ? label : undefined),
        onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(ev.target.checked),
      }),
      label,
    ),
  Row: ({ children }: RowProps) => e("div", null, children),
  Stack: ({ children, style }: StackProps) => e("div", { style }, children),
  Field: ({ label, children }: FieldProps) => e("div", null, label, children),
  tokens: {
    surface0: "var(--color-surface-0)",
    surface2: "var(--color-surface-2)",
    border: "var(--color-border)",
    textPrimary: "var(--color-text-primary)",
    textSecondary: "var(--color-text-secondary)",
    textMuted: "var(--color-text-muted)",
    accent: "var(--color-accent)",
  } as UITokens,
};

const Slider = ({ label, value, onChange, onCommit, min, max, step, title }: SliderProps) =>
  e(
    "div",
    { title },
    e("input", {
      type: "range",
      "aria-label": label,
      value,
      min,
      max,
      step,
      onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(Number(ev.target.value)),
      onMouseUp: onCommit,
      onKeyUp: onCommit,
    }),
  );

// The core's develop params are opaque to the extension; any object stands in.
const PARAMS = { masks: [] } as unknown as DevelopParams;

/** A mask as far as the extension reads one: its id and its bag. */
type MaskBag = Pick<Mask, "id" | "bag">;

export const MASK_ID = "mask-1";

const withMasks = (params: DevelopParams, masks: readonly MaskBag[]): DevelopParams =>
  ({ ...params, masks }) as unknown as DevelopParams;

export function fakeBitmap(width = 2, height = 2, close: () => void = () => undefined): ImageBitmap {
  return { width, height, close };
}

/** A notice the extension raised, and whether it has taken it down. */
export interface Notice {
  readonly message: string;
  readonly tone: NoticeOptions["tone"];
  closed: boolean;
}

export interface Rig {
  api: SafelightAPI;
  develop: AppStore<DevelopState>;
  ui: FakeUiKit;
  /** The latest props of the band curve editor, or null before it is drawn. */
  bandEditor(): BandCurveEditorProps | null;
  commits: string[];
  /** The commit detail given with each commit that gave one, as "label: detail". */
  details: string[];
  /** The paramBag of each renderPhotoFrame call. */
  renders: Record<string, unknown>[];
  /** The options of each renderPhotoFrame call, in step with `renders`; {} where none were passed. */
  renderOptions: RenderOptions[];
  /** The options of each captureFrame call. */
  captures: CaptureOptions[];
  settings: Map<string, unknown>;
  notices: Notice[];
  /** Hands the graph new resolved tokens, as a theme change does. */
  setResolvedTokens(tokens: Partial<Record<keyof typeof RESOLVED_TOKENS, string>>): void;
  /** The canvas tool the extension holds, or null. */
  canvasTool(): CanvasTool | null;
  /** Another extension takes the canvas: the held tool is let go. */
  releaseCanvasTool(): void;
  /** What useDevelopOverlay returns; tests change it and re-render. `imageRect`
   *  follows `rect` until a test sets it. */
  overlay: { rect: OverlayRect | null; imageRect?: OverlayRect | null; nonce: number };
  stages: ProcessingStageContribution[];
  panels: PanelContribution[];
  slots: SlotContribution[];
  unregisteredStages: string[];
  unregisteredSlots: string[];
  /** Adds a mask holding `bag` and puts what renders from here on inside it, as
   *  the core's Masking panel does. */
  inMask(bag?: Record<string, unknown>): void;
  /** The mask's bag as the develop store holds it now. */
  maskBag(): Readonly<Record<string, unknown>>;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

/** `frames` answers renderPhotoFrame and captureFrame; without it they never settle.
 *  `renderFrames` answers renderPhotoFrame alone, and may resolve null as the host can. */
export function fakeApi(
  bag: Record<string, unknown> = {},
  frames?: () => Promise<ImageBitmap>,
  renderFrames?: () => Promise<ImageBitmap | null>,
  { language = "en", messages = {} as Record<string, string> } = {},
): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const commits: string[] = [];
  const details: string[] = [];
  let bandEditor: BandCurveEditorProps | null = null;
  const BandCurveEditor = (props: BandCurveEditorProps) => {
    bandEditor = props;
    return e("div", { "data-band-editor": "", "aria-label": props.label, title: props.title });
  };
  const renders: Record<string, unknown>[] = [];
  const renderOptions: RenderOptions[] = [];
  const captures: CaptureOptions[] = [];
  const settings = new Map<string, unknown>();
  const notices: Notice[] = [];
  const overlay: Rig["overlay"] = { rect: null, nonce: 0 };
  const stages: ProcessingStageContribution[] = [];
  const panels: PanelContribution[] = [];
  const slots: SlotContribution[] = [];
  const unregisteredStages: string[] = [];
  const unregisteredSlots: string[] = [];
  const canvas = create<{ held: CanvasTool | null }>()(() => ({ held: null }));
  const resolved = create<{ tokens: ResolvedTokens }>()(() => ({ tokens: RESOLVED_TOKENS as unknown as ResolvedTokens }));
  const never = () => new Promise<ImageBitmap>(() => undefined);
  const developStore: StoreApi<FakeDevelopState> = create<FakeDevelopState>()((set) => ({
    photoId: "p1",
    params: PARAMS,
    previewParams: null,
    previewParamBag: null,
    paramBag: bag,
    histogram: null,
    setDynParams: (patch) => set((s) => ({ paramBag: { ...s.paramBag, ...patch } })),
    updateMaskBag: (maskId, patch) =>
      set((s) => {
        const masks = s.params.masks.map((m) => {
          if (m.id !== maskId) return m;
          const merged: Record<string, unknown> = { ...m.bag, ...patch };
          for (const [key, value] of Object.entries(patch)) if (value === undefined) delete merged[key];
          return { ...m, bag: merged };
        });
        return { params: withMasks(s.params, masks) };
      }),
    commitEdit: async (label) => {
      commits.push(label);
    },
  }));
  const develop = developStore as unknown as AppStore<DevelopState>;
  let masked = false;
  const maskBag = () => develop.getState().params.masks.find((m) => m.id === MASK_ID)?.bag ?? {};
  const photoScope: ParamScope = {
    maskId: null,
    getParam: (key) => develop.getState().paramBag[key],
    getParams: () => develop.getState().paramBag,
    setParams: (patch) => develop.getState().setDynParams(patch),
    commit: (label, options) => {
      if (options?.detail) details.push(`${label}: ${options.detail}`);
      void develop.getState().commitEdit(label);
    },
  };
  const maskScope: ParamScope = {
    maskId: MASK_ID,
    getParam: (key) => maskBag()[key],
    getParams: maskBag,
    setParams: (patch) => develop.getState().updateMaskBag(MASK_ID, patch),
    commit: (label, options) => {
      if (options?.detail) details.push(`mask: ${label}: ${options.detail}`);
      commits.push(`mask: ${label}`);
    },
  };
  const members: FakeMembers = {
    version: 1,
    extensionId: "tone-equalizer",
    react: React,
    registerProcessingStage: (c) => void stages.push(c),
    unregisterProcessingStage: (id) => void unregisteredStages.push(id),
    registerPanel: (c) => void panels.push(c),
    registerSlot: (c) => void slots.push(c),
    unregisterSlot: (id) => void unregisteredSlots.push(id),
    settings: {
      get: <T,>(key: string, fallback: T): T => (settings.has(key) ? (settings.get(key) as T) : fallback),
      set: (key, value) => void settings.set(key, value),
    },
    i18n: {
      t,
      useT: () => t,
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    components: { Slider, BandCurveEditor },
    ui: {
      ...ui,
      useResolvedTokens: () => resolved((state) => state.tokens),
      notify: (notice) => {
        const options = typeof notice === "string" ? { message: notice } : notice;
        const raised: Notice = { message: options.message, tone: options.tone, closed: false };
        notices.push(raised);
        return { update: () => undefined, close: () => void (raised.closed = true) };
      },
    },
    stores: { create, useDevelopStore: develop },
    cursors: { resolve: (token) => token },
    develop: {
      useCanvasToolHeld: () => canvas((s) => s.held !== null),
      setCanvasTool: (tool) => canvas.setState({ held: tool }),
      framePoint: (el, clientX, clientY) => {
        const box = el.getBoundingClientRect();
        const scale = box.width > 0 && el.clientWidth > 0 ? el.clientWidth / box.width : 1;
        return { x: (clientX - box.left) * scale, y: (clientY - box.top) * scale };
      },
      useDevelopOverlay: () =>
        ({
          rect: overlay.rect,
          imageRect: overlay.imageRect === undefined ? overlay.rect : overlay.imageRect,
          nonce: overlay.nonce,
        }) as DevelopOverlayState,
      captureFrame: (_params, options) => {
        captures.push(options ?? {});
        return (frames ?? never)();
      },
      renderPhotoFrame: (_photoId, _params, paramBag, options) => {
        renders.push(paramBag ?? {});
        renderOptions.push(options ?? {});
        return (renderFrames ?? frames ?? never)();
      },
      // Subscribed, as the core's scopes are, so a write re-renders.
      useParamScope: () => {
        develop((s) => (masked ? s.params : s.paramBag));
        return masked ? maskScope : photoScope;
      },
    },
  };
  const api = members as unknown as SafelightAPI;
  const inMask = (maskOwnBag: Record<string, unknown> = {}) => {
    masked = true;
    const { params } = develop.getState();
    develop.setState({ params: withMasks(params, [...params.masks, { id: MASK_ID, bag: maskOwnBag }]) });
  };
  return {
    api,
    develop,
    ui,
    bandEditor: () => bandEditor,
    commits,
    details,
    renders,
    renderOptions,
    captures,
    settings,
    notices,
    setResolvedTokens: (tokens) => resolved.setState((state) => ({ tokens: { ...state.tokens, ...tokens } })),
    overlay,
    canvasTool: () => canvas.getState().held,
    releaseCanvasTool: () => canvas.setState({ held: null }),
    stages,
    panels,
    slots,
    unregisteredStages,
    unregisteredSlots,
    inMask,
    maskBag,
    asked,
  };
}
