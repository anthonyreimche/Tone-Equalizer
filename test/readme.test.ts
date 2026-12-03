// The README's promises about a mask's copy of the panel, against what the
// mask graph draws (tone-graph.test.ts: no histogram in a mask).

import { describe, expect, it } from "vitest";
import readme from "../README.md?raw";

function bullet(name: string): string {
  const start = readme.indexOf(`- **${name}**`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = readme.slice(start + 2).search(/\n(- |\n)/);
  return readme.slice(start, end < 0 ? undefined : start + 2 + end).replace(/\s+/g, " ");
}

describe("README", () => {
  it("says a mask's graph has no histogram or overflow marks", () => {
    const inMasks = bullet("In masks");
    expect(inMasks).toMatch(/histogram/);
    expect(inMasks).toMatch(/overflow marks/);
  });
});
