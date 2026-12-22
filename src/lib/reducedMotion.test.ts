import { afterEach, expect, it, vi } from "vitest";
import { reducedMotion } from "./reducedMotion";

afterEach(() => vi.unstubAllGlobals());

it("follows the system's reduced motion setting", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(prefers-reduced-motion: reduce)" }));
  expect(reducedMotion()).toBe(true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  expect(reducedMotion()).toBe(false);
});

it("allows motion where the setting can't be read", () => {
  vi.stubGlobal("matchMedia", undefined);
  expect(reducedMotion()).toBe(false);
});
