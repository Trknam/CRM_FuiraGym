"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportsValidationError = void 0;
exports.parseReportsDateRange = parseReportsDateRange;
exports.buildReportsAnalytics = buildReportsAnalytics;
const prisma_1 = require("../db/prisma");
const membership_eligibility_1 = require("./membership-eligibility");
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;
class ReportsValidationError extends Error {
    status = 400;
}
exports.ReportsValidationError = ReportsValidationError;
function isValidDateOnly(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match)
        return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
function vietnamMidnight(value) {
    return new Date(`${value}T00:00:00+07:00`);
}
function addDays(date, days) {
    return new Date(date.getTime() + days * DAY_MS);
}
function dateKey(date) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(date);
}
function monthKey(date) {
    return dateKey(date).slice(0, 7);
}
function formatBucketLabel(key, groupBy) {
    if (groupBy === "month") {
        const [year, month] = key.split("-");
        return `T${Number(month)}/${year}`;
    }
    const [, month, day] = key.split("-");
    return `${day}/${month}`;
}
function parseReportsDateRange(input, now = new Date()) {
    const today = dateKey(now);
    const defaultTo = input.to ?? today;
    if (!isValidDateOnly(defaultTo))
        throw new ReportsValidationError("Ngày kết thúc không hợp lệ.");
    if (defaultTo > today)
        throw new ReportsValidationError("Ngày kết thúc không được nằm trong tương lai.");
    const defaultFrom = input.from ?? dateKey(addDays(vietnamMidnight(defaultTo), -29));
    if (!isValidDateOnly(defaultFrom) || !isValidDateOnly(defaultTo)) {
        throw new ReportsValidationError("Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.");
    }
    const start = vietnamMidnight(defaultFrom);
    const endExclusive = addDays(vietnamMidnight(defaultTo), 1);
    if (start.getTime() >= endExclusive.getTime()) {
        throw new ReportsValidationError("Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.");
    }
    const days = Math.round((endExclusive.getTime() - start.getTime()) / DAY_MS);
    if (days > MAX_RANGE_DAYS) {
        throw new ReportsValidationError("Khoảng thời gian báo cáo tối đa là 366 ngày.");
    }
    const groupBy = input.groupBy ?? (days <= 31 ? "day" : days <= 120 ? "week" : "month");
    if (!["day", "week", "month"].includes(groupBy)) {
        throw new ReportsValidationError("Kiểu nhóm dữ liệu không hợp lệ.");
    }
    return {
        from: defaultFrom,
        to: defaultTo,
        start,
        endExclusive,
        asOf: new Date(endExclusive.getTime() - 1),
        groupBy: groupBy,
    };
}
function buildBuckets(range) {
    const keys = [];
    if (range.groupBy === "day") {
        for (let cursor = range.start; cursor < range.endExclusive; cursor = addDays(cursor, 1))
            keys.push(dateKey(cursor));
    }
    else if (range.groupBy === "week") {
        for (let cursor = range.start; cursor < range.endExclusive; cursor = addDays(cursor, 7))
            keys.push(dateKey(cursor));
    }
    else {
        const startParts = range.from.split("-").map(Number);
        const endParts = range.to.split("-").map(Number);
        let year = startParts[0];
        let month = startParts[1];
        while (year < endParts[0] || (year === endParts[0] && month <= endParts[1])) {
            keys.push(`${year}-${String(month).padStart(2, "0")}-01`);
            month += 1;
            if (month === 13) {
                month = 1;
                year += 1;
            }
        }
    }
    return keys.map((key) => ({
        key,
        label: range.groupBy === "week"
            ? `${formatBucketLabel(key, "day")}–${formatBucketLabel(dateKey(new Date(Math.min(addDays(vietnamMidnight(key), 6).getTime(), range.endExclusive.getTime() - DAY_MS))), "day")}`
            : formatBucketLabel(key, range.groupBy),
        revenue: 0,
        newMembers: 0,
        checkIns: 0,
        leads: 0,
    }));
}
function bucketIndex(date, buckets, groupBy) {
    const key = groupBy === "month" ? monthKey(date) : dateKey(date);
    if (groupBy !== "week")
        return buckets.findIndex((bucket) => bucket.key.startsWith(key));
    const timestamp = vietnamMidnight(key).getTime();
    return buckets.findIndex((bucket) => {
        const start = vietnamMidnight(bucket.key).getTime();
        return timestamp >= start && timestamp < start + 7 * DAY_MS;
    });
}
function addToBucket(date, buckets, groupBy, field, amount = 1) {
    if (!date)
        return;
    const index = bucketIndex(date, buckets, groupBy);
    if (index >= 0)
        buckets[index][field] += amount;
}
function labelPaymentMethod(method) {
    return { CASH: "Tiền mặt", BANK_TRANSFER: "Chuyển khoản", CARD: "Thẻ" }[method] ?? method;
}
function vietnamHour(date) {
    return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23" }).format(date));
}
function vietnamWeekday(date) {
    return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long" }).format(date);
}
async function buildReportsAnalytics(branchIds, range) {
    const branchFilter = { branchId: { in: branchIds } };
    const now = new Date();
    const sevenDaysFromNow = addDays(now, 7);
    const [paidPayments, pendingPayments, newMembers, validCheckIns, leads, convertedLeadsInPeriod, crmActivities, overdueCrmActivitiesCurrent, previousPaidPayments, previousNewMembers, previousCheckIns, previousLeads, activeMemberships, expiredMemberships, inactiveMembers,] = await Promise.all([
        prisma_1.prisma.payment.findMany({
            where: { ...branchFilter, status: "PAID", paidAt: { gte: range.start, lt: range.endExclusive } },
            select: { amount: true, paidAt: true, method: true, membership: { select: { package: { select: { name: true } } } } },
            orderBy: { paidAt: "asc" },
        }),
        prisma_1.prisma.payment.findMany({
            where: { ...branchFilter, status: "PENDING" },
            select: { amount: true },
        }),
        prisma_1.prisma.member.findMany({
            where: { ...branchFilter, joinedAt: { gte: range.start, lt: range.endExclusive } },
            select: { joinedAt: true },
        }),
        prisma_1.prisma.checkIn.findMany({
            where: { ...branchFilter, status: "VALID", checkedInAt: { gte: range.start, lt: range.endExclusive } },
            select: { checkedInAt: true },
        }),
        prisma_1.prisma.lead.findMany({
            where: { ...branchFilter, createdAt: { gte: range.start, lt: range.endExclusive } },
            select: { createdAt: true, status: true, source: true, sourceCampaign: true },
        }),
        prisma_1.prisma.lead.count({
            where: { ...branchFilter, convertedAt: { gte: range.start, lt: range.endExclusive } },
        }),
        prisma_1.prisma.crmActivity.findMany({
            where: { ...branchFilter, createdAt: { gte: range.start, lt: range.endExclusive } },
            select: { createdAt: true, scheduledAt: true, status: true, type: true },
        }),
        prisma_1.prisma.crmActivity.count({
            where: { ...branchFilter, status: "PENDING", scheduledAt: { lte: now } },
        }),
        prisma_1.prisma.payment.aggregate({
            where: { ...branchFilter, status: "PAID", paidAt: { gte: new Date(range.start.getTime() - (range.endExclusive.getTime() - range.start.getTime())), lt: range.start } },
            _sum: { amount: true }, _count: { _all: true },
        }),
        prisma_1.prisma.member.count({
            where: { ...branchFilter, joinedAt: { gte: new Date(range.start.getTime() - (range.endExclusive.getTime() - range.start.getTime())), lt: range.start } },
        }),
        prisma_1.prisma.checkIn.count({
            where: { ...branchFilter, status: "VALID", checkedInAt: { gte: new Date(range.start.getTime() - (range.endExclusive.getTime() - range.start.getTime())), lt: range.start } },
        }),
        prisma_1.prisma.lead.count({
            where: { ...branchFilter, createdAt: { gte: new Date(range.start.getTime() - (range.endExclusive.getTime() - range.start.getTime())), lt: range.start } },
        }),
        prisma_1.prisma.membership.findMany({
            where: {
                member: { ...branchFilter, status: "ACTIVE" },
                status: "ACTIVE",
                startDate: { lte: now },
                endDate: { gte: now },
            },
            select: {
                memberId: true, status: true, startDate: true, endDate: true, note: true, price: true,
                payments: { select: { amount: true, status: true } },
            },
        }),
        prisma_1.prisma.membership.findMany({
            where: { member: branchFilter, status: { not: "CANCELLED" }, endDate: { lt: now } },
            select: { memberId: true },
        }),
        prisma_1.prisma.member.count({ where: { ...branchFilter, status: { in: ["INACTIVE", "BLOCKED"] } } }),
    ]);
    const buckets = buildBuckets(range);
    const revenueByMethod = new Map();
    const revenueByPackage = new Map();
    let paidRevenue = 0;
    for (const payment of paidPayments) {
        const amount = Number(payment.amount);
        paidRevenue += amount;
        revenueByMethod.set(payment.method, (revenueByMethod.get(payment.method) ?? 0) + amount);
        const packageName = payment.membership?.package.name ?? "Không gắn gói";
        revenueByPackage.set(packageName, (revenueByPackage.get(packageName) ?? 0) + amount);
        addToBucket(payment.paidAt, buckets, range.groupBy, "revenue", amount);
    }
    for (const member of newMembers)
        addToBucket(member.joinedAt, buckets, range.groupBy, "newMembers");
    for (const checkIn of validCheckIns)
        addToBucket(checkIn.checkedInAt, buckets, range.groupBy, "checkIns");
    for (const lead of leads)
        addToBucket(lead.createdAt, buckets, range.groupBy, "leads");
    const eligibleMemberships = activeMemberships.filter((membership) => (0, membership_eligibility_1.isMembershipEligibleForCheckIn)(membership, now));
    const activeMemberIds = new Set(eligibleMemberships.map((membership) => membership.memberId));
    const expiringMemberIds = new Set(eligibleMemberships
        .filter((membership) => membership.endDate.getTime() <= sevenDaysFromNow.getTime())
        .map((membership) => membership.memberId));
    const expiredMembershipCount = expiredMemberships.length;
    const expiredMemberCount = new Set(expiredMemberships.map((membership) => membership.memberId)).size;
    const convertedLeads = leads.filter((lead) => lead.status === "CONVERTED").length;
    const pendingCrm = crmActivities.filter((activity) => activity.status === "PENDING").length;
    const completedCrm = crmActivities.filter((activity) => activity.status === "DONE").length;
    const overdueCrm = overdueCrmActivitiesCurrent;
    const weekdayCounts = new Map();
    const hourCounts = new Map();
    for (const checkIn of validCheckIns) {
        const weekday = vietnamWeekday(checkIn.checkedInAt);
        const hour = vietnamHour(checkIn.checkedInAt);
        weekdayCounts.set(weekday, (weekdayCounts.get(weekday) ?? 0) + 1);
        hourCounts.set(hour, (hourCounts.get(hour) ?? 0) + 1);
    }
    const paidTransactions = paidPayments.length;
    const previousRevenue = Number(previousPaidPayments._sum.amount ?? 0);
    const periodDuration = range.endExclusive.getTime() - range.start.getTime();
    const previousPeriod = {
        from: dateKey(new Date(range.start.getTime() - periodDuration)),
        to: dateKey(new Date(range.start.getTime() - DAY_MS)),
        paidRevenue: previousRevenue,
        paidTransactions: previousPaidPayments._count._all,
        newMembers: previousNewMembers,
        validCheckIns: previousCheckIns,
        leadsCreated: previousLeads,
    };
    const pendingAmount = pendingPayments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const leadSourceCounts = new Map();
    const leadCampaignCounts = new Map();
    for (const lead of leads) {
        const source = lead.source?.trim() || "Chưa phân loại";
        leadSourceCounts.set(source, (leadSourceCounts.get(source) ?? 0) + 1);
        const campaign = lead.sourceCampaign?.trim() || "Không gắn chiến dịch";
        leadCampaignCounts.set(campaign, (leadCampaignCounts.get(campaign) ?? 0) + 1);
    }
    const crmTypeLabels = {
        CALL: "Gọi điện", MESSAGE: "Nhắn tin", CONSULTATION: "Tư vấn",
        FOLLOW_UP: "Follow-up", APPOINTMENT: "Hẹn gặp", NOTE: "Ghi chú",
    };
    const crmTypeCounts = new Map();
    for (const activity of crmActivities) {
        const label = crmTypeLabels[activity.type] ?? activity.type;
        crmTypeCounts.set(label, (crmTypeCounts.get(label) ?? 0) + 1);
    }
    return {
        filters: { from: range.from, to: range.to, groupBy: range.groupBy, timezone: "Asia/Ho_Chi_Minh", maxRangeDays: MAX_RANGE_DAYS },
        overview: {
            paidRevenue,
            paidTransactions,
            averagePayment: paidTransactions ? paidRevenue / paidTransactions : 0,
            pendingAmount,
            pendingTransactions: pendingPayments.length,
            newMembers: newMembers.length,
            activeMembersCurrent: activeMemberIds.size,
            expiringMembersIn7Days: expiringMemberIds.size,
            expiredMemberships: expiredMembershipCount,
            membersWithExpiredMemberships: expiredMemberCount,
            inactiveOrBlockedMembers: inactiveMembers,
            validCheckIns: validCheckIns.length,
            previousPeriod,
            comparison: {
                revenueChangePercent: previousRevenue > 0 ? (paidRevenue - previousRevenue) / previousRevenue * 100 : null,
                newMembersChange: newMembers.length - previousNewMembers,
                checkInsChange: validCheckIns.length - previousCheckIns,
                leadsChange: leads.length - previousLeads,
            },
        },
        revenue: {
            series: buckets.map(({ key, label, revenue }) => ({ key, label, value: revenue })),
            byMethod: [...revenueByMethod.entries()].map(([method, amount]) => ({ key: method, label: labelPaymentMethod(method), value: amount })).sort((a, b) => b.value - a.value),
            byPackage: [...revenueByPackage.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
        },
        members: {
            series: buckets.map(({ key, label, newMembers: value }) => ({ key, label, value })),
            activeCurrent: activeMemberIds.size,
            expiringIn7Days: expiringMemberIds.size,
            expiredMemberships: expiredMembershipCount,
            membersWithExpiredMemberships: expiredMemberCount,
            inactiveOrBlocked: inactiveMembers,
        },
        attendance: {
            series: buckets.map(({ key, label, checkIns: value }) => ({ key, label, value })),
            byWeekday: [...weekdayCounts.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => weekdayOrder(a.label) - weekdayOrder(b.label)),
            byHour: [...hourCounts.entries()].map(([hour, value]) => ({ label: `${String(hour).padStart(2, "0")}:00`, hour, value })).sort((a, b) => a.hour - b.hour),
        },
        crm: {
            leadsCreated: leads.length,
            convertedInPeriod: convertedLeadsInPeriod,
            convertedLeads,
            openLeads: leads.filter((lead) => lead.status === "NEW" || lead.status === "POTENTIAL").length,
            unqualifiedLeads: leads.filter((lead) => lead.status === "UNQUALIFIED").length,
            conversionRate: leads.length ? convertedLeads / leads.length * 100 : 0,
            activitiesCreated: crmActivities.length,
            completedActivities: completedCrm,
            pendingActivities: pendingCrm,
            overdueActivitiesCurrent: overdueCrm,
            leadsBySource: [...leadSourceCounts.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
            leadsByCampaign: [...leadCampaignCounts.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
            activitiesByType: [...crmTypeCounts.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
            series: buckets.map(({ key, label, leads: value }) => ({ key, label, value })),
            conversionRateBasis: "Tỷ lệ theo nhóm Lead được tạo trong kỳ và đã chuyển đổi tính đến hiện tại. Chỉ số chuyển đổi trong kỳ dùng thời điểm convertedAt.",
        },
        generatedAt: new Date().toISOString(),
    };
}
function weekdayOrder(label) {
    const order = ["thứ hai", "thứ ba", "thứ tư", "thứ năm", "thứ sáu", "thứ bảy", "chủ nhật"];
    const normalized = label.toLocaleLowerCase("vi-VN").trim();
    return order.indexOf(normalized) < 0 ? order.length : order.indexOf(normalized);
}
