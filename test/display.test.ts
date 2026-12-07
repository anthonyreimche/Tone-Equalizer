// How the stage's values read in History, shortcuts and `slu`: each declared
// display must give the text the panel's control shows for the same value.

import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMS, DETAILS, ESTIMATORS } from "../src/model";
import { DETAILS_OPTIONS, ESTIMATOR_OPTIONS } from "../src/Panel";
import { DERIVED_KEYS, EDIT_KEYS, PROBE_KEY, STAGE_ID } from "../src/params";
import { EDIT_UNIFORMS, correctionStage } from "../src/stage";
import type { ParamDisplay, UniformDeclaration } from "../src/safelight";

const edit = (key: string): UniformDeclaration => {
  const found = EDIT_UNIFORMS.find((u) => u.key === key);
  if (!found) throw new Error(key);
  return found;
};
const show = (key: string, stored: number): number => {
  const d: ParamDisplay = edit(key).display ?? {};
  return stored * (d.scale ?? 1) + (d.offset ?? 0);
};
const names = (key: string): string[] => {
  const options = edit(key).display?.options;
  return (options ?? []).map((o) => (typeof o === "string" ? o : o.label));
};

describe("display", () => {
  it("names the choices in the control's wording, in stored order", () => {
    expect(names("details")).toEqual(DETAILS.map((d) => DETAILS_OPTIONS.find((o) => o.value === d)?.label));
    expect(names("estimator")).toEqual(ESTIMATORS.map((e) => ESTIMATOR_OPTIONS.find((o) => o.value === e)?.label));
  });

  it("shows the filter sliders as the panel does", () => {
    expect(show("diffusion", 0)).toBe(DEFAULT_PARAMS.iterations);
    expect(show("diffusion", 4)).toBe(5);
    expect(show("diameter", 0)).toBe(DEFAULT_PARAMS.blending);
    expect(show("feathering", 0)).toBe(DEFAULT_PARAMS.feathering);
    expect(edit("diameter").display?.decimals).toBe(1);
    expect(edit("feathering").display?.decimals).toBe(2);
  });

  it("leaves the bands and boosts as stored", () => {
    for (const key of ["b0", "b8", "smoothing", "exposureBoost", "contrastBoost"]) expect(edit(key).display).toBeUndefined();
  });
});

describe("computed mirrors", () => {
  const stage = correctionStage();
  const all = [...stage.uniforms!, ...stage.passes!.flatMap((p) => p.uniforms ?? [])];

  it("flags every key the stage works out, inline and in passes, and none of the edit's", () => {
    const mirrors = new Set<string>([...DERIVED_KEYS, PROBE_KEY.slice(STAGE_ID.length + 1)]);
    for (const u of all) expect(Boolean(u.computed), u.key).toBe(mirrors.has(u.key));
    for (const key of EDIT_KEYS) expect(all.find((u) => u.key === key)?.computed).toBeUndefined();
  });

  it("works the mirrors out for a photo it never opened", () => {
    const bag = { [`${STAGE_ID}.b4`]: 1 };
    const values = stage.computeUniforms!({ paramBag: bag } as never) as Record<string, unknown>;
    expect(values.on).toBe(1);
    expect(Object.keys(values).sort()).toEqual([...DERIVED_KEYS].sort());
  });
});
