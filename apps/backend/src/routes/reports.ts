import { Router } from "express";
import { requirePermission, getAccessibleBranchIds } from "../auth/authorization";
import { buildReportsAnalytics, parseReportsDateRange } from "../services/reports-analytics";

export const reportsRoutes = Router();

reportsRoutes.get("/", async (req, res) => {
  try {
    await requirePermission(req, "report.read");
    const range = parseReportsDateRange({
      from: typeof req.query.from === "string" ? req.query.from : undefined,
      to: typeof req.query.to === "string" ? req.query.to : undefined,
      groupBy: typeof req.query.groupBy === "string" ? req.query.groupBy : undefined,
    });
    const branchIds = await getAccessibleBranchIds(req);
    const data = await buildReportsAnalytics(branchIds, range);
    return res.json({ data, cached: false });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ message: (error as Error).message });
    console.error("[reports] analytics failed", error);
    return res.status(500).json({ message: "Không thể phân tích dữ liệu báo cáo." });
  }
});