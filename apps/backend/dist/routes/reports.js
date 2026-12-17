"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportsRoutes = void 0;
const express_1 = require("express");
const authorization_1 = require("../auth/authorization");
const reports_analytics_1 = require("../services/reports-analytics");
exports.reportsRoutes = (0, express_1.Router)();
exports.reportsRoutes.get("/", async (req, res) => {
    try {
        await (0, authorization_1.requirePermission)(req, "report.read");
        const range = (0, reports_analytics_1.parseReportsDateRange)({
            from: typeof req.query.from === "string" ? req.query.from : undefined,
            to: typeof req.query.to === "string" ? req.query.to : undefined,
            groupBy: typeof req.query.groupBy === "string" ? req.query.groupBy : undefined,
        });
        const branchIds = await (0, authorization_1.getAccessibleBranchIds)(req);
        const data = await (0, reports_analytics_1.buildReportsAnalytics)(branchIds, range);
        return res.json({ data, cached: false });
    }
    catch (error) {
        const status = error.status;
        if (status)
            return res.status(status).json({ message: error.message });
        console.error("[reports] analytics failed", error);
        return res.status(500).json({ message: "Không thể phân tích dữ liệu báo cáo." });
    }
});
