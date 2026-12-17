import test from "node:test";
import assert from "node:assert/strict";
import { parseReportsDateRange, ReportsValidationError } from "./reports-analytics";

test("reports default to the latest 30 calendar days in Vietnam timezone", () => {
  const range = parseReportsDateRange({}, new Date("2026-12-17T10:00:00.000Z"));
  assert.equal(range.from, "2026-11-18");
  assert.equal(range.to, "2026-12-17");
  assert.equal(range.groupBy, "day");
  assert.equal(range.start.toISOString(), "2026-11-17T17:00:00.000Z");
  assert.equal(range.endExclusive.toISOString(), "2026-12-17T17:00:00.000Z");
});

test("reports accept a valid leap day and preserve explicit grouping", () => {
  const range = parseReportsDateRange({ from: "2024-02-29", to: "2024-03-01", groupBy: "week" });
  assert.equal(range.from, "2024-02-29");
  assert.equal(range.groupBy, "week");
});

test("reports reject malformed and impossible dates", () => {
  assert.throws(() => parseReportsDateRange({ from: "2026-02-30", to: "2026-03-01" }), ReportsValidationError);
  assert.throws(() => parseReportsDateRange({ to: "not-a-date" }), ReportsValidationError);
  assert.throws(() => parseReportsDateRange({ to: "2026-12-18" }, new Date("2026-12-17T10:00:00Z")), ReportsValidationError);
});

test("reports reject reversed or overlong date ranges", () => {
  assert.throws(() => parseReportsDateRange({ from: "2026-12-18", to: "2026-12-17" }), ReportsValidationError);
  assert.throws(() => parseReportsDateRange({ from: "2025-12-16", to: "2026-12-17" }), ReportsValidationError);
});

test("reports reject unsupported grouping values", () => {
  assert.throws(() => parseReportsDateRange({ groupBy: "quarter" }), ReportsValidationError);
});