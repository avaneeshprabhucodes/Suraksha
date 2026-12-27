import { expect, test } from "bun:test";

import { explain, safetyScore, timeBucket } from "./safety";

test("score runs 0-100", () => {
  expect(safetyScore({ incidents: 0, lighting: 1, footfall: 1, reports: 0 }, "night")).toBe(100);
  expect(safetyScore({ incidents: 1, lighting: 0, footfall: 0, reports: 1 }, "day")).toBe(0);
});

test("a dark route scores worse at night than by day", () => {
  const dark = { incidents: 0.2, lighting: 0.1, footfall: 0.6, reports: 0.2 };
  expect(safetyScore(dark, "night")).toBeLessThan(safetyScore(dark, "day"));
});

test("time buckets: day, evening, night", () => {
  expect(timeBucket(10)).toBe("day");
  expect(timeBucket(19)).toBe("evening");
  expect(timeBucket(23)).toBe("night");
  expect(timeBucket(3)).toBe("night");
});

test("explanation names the strongest reasons", () => {
  expect(explain({ incidents: 0.05, lighting: 0.95, footfall: 0.5, reports: 0.5 }, "night")).toBe("well-lit roads, few past incidents");
});
