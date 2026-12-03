// A 2D context that records every call with the styles in force when it was
// made, so tests can assert what was drawn without a canvas implementation.

export interface Call {
  readonly op: string;
  readonly args: readonly number[];
  readonly fillStyle: string;
  readonly strokeStyle: string;
  readonly lineWidth: number;
  readonly globalAlpha: number;
  readonly font: string;
  readonly textAlign: string;
  readonly textBaseline: string;
  /** A fillText's text. */
  readonly text?: string;
}

export function recordingContext(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const state: Record<string, unknown> = { fillStyle: "", strokeStyle: "", lineWidth: 1, globalAlpha: 1, font: "", textAlign: "start", textBaseline: "alphabetic" };
  const ctx = new Proxy(state, {
    get: (target, key) => {
      if (typeof key === "string" && key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push({
          op: String(key),
          args: args.filter((a): a is number => typeof a === "number"),
          fillStyle: String(target.fillStyle),
          strokeStyle: String(target.strokeStyle),
          lineWidth: Number(target.lineWidth),
          globalAlpha: Number(target.globalAlpha),
          font: String(target.font),
          textAlign: String(target.textAlign),
          textBaseline: String(target.textBaseline),
          text: typeof args[0] === "string" ? args[0] : undefined,
        });
      };
    },
    set: (target, key, value) => {
      target[String(key)] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}
