"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const reports_analytics_1 = require("./reports-analytics");
(0, node_test_1.default)("reports default to the latest 30 calendar days in Vietnam timezone", () => {
    const range = (0, reports_analytics_1.parseReportsDateRange)({}, new Date("2026-12-17T10:00:00.000Z"));
    strict_1.default.equal(range.from, "2026-11-18");
    strict_1.default.equal(range.to, "2026-12-17");
    strict_1.default.equal(range.groupBy, "day");
    strict_1.default.equal(range.start.toISOString(), "2026-11-17T17:00:00.000Z");
    strict_1.default.equal(range.endExclusive.toISOString(), "2026-12-17T17:00:00.000Z");
});
(0, node_test_1.default)("reports accept a valid leap day and preserve explicit grouping", () => {
    const range = (0, reports_analytics_1.parseReportsDateRange)({ from: "2024-02-29", to: "2024-03-01", groupBy: "week" });
    strict_1.default.equal(range.from, "2024-02-29");
    strict_1.default.equal(range.groupBy, "week");
});
(0, node_test_1.default)("reports reject malformed and impossible dates", () => {
    strict_1.default.throws(() => (0, reports_analytics_1.parseReportsDateRange)({ from: "2026-02-30", to: "2026-03-01" }), reports_analytics_1.ReportsValidationError);
    strict_1.default.throws(() => (0, reports_analytics_1.parseReportsDateRange)({ to: "not-a-date" }), reports_analytics_1.ReportsValidationError);
    strict_1.default.throws(() => (0, reports_analytics_1.parseReportsDateRange)({ to: "2026-12-18" }, new Date("2026-12-17T10:00:00Z")), reports_analytics_1.ReportsValidationError);
});
(0, node_test_1.default)("reports reject reversed or overlong date ranges", () => {
    strict_1.default.throws(() => (0, reports_analytics_1.parseReportsDateRange)({ from: "2026-12-18", to: "2026-12-17" }), reports_analytics_1.ReportsValidationError);
    strict_1.default.throws(() => (0, reports_analytics_1.parseReportsDateRange)({ from: "2025-12-16", to: "2026-12-17" }), reports_analytics_1.ReportsValidationError);
});
(0, node_test_1.default)("reports reject unsupported grouping values", () => {
    strict_1.default.throws(() => (0, reports_analytics_1.parseReportsDateRange)({ groupBy: "quarter" }), reports_analytics_1.ReportsValidationError);
});
