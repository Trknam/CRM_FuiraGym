import { Router } from "express";
import { prisma } from "../db/prisma";
import { requirePermission, getAccessibleBranchIds } from "../auth/authorization";
import { defaultBranchId } from "../api/branches";
import { cacheDelete } from "../cache/valkey";
import { cacheKeys } from "../cache/keys";
import { parseDateTime } from "../utils/date-time";
import { recordActivity } from "../services/activity";
import { isVietnamPhone, normalizePhone } from "../validation/auth";

const statusMap: Record<string, "NEW" | "POTENTIAL" | "CONVERTED" | "UNQUALIFIED"> = {
    Mới: "NEW",
    "Tiềm năng": "POTENTIAL",
    "Đã chuyển đổi": "CONVERTED",
    "Không phù hợp": "UNQUALIFIED",
};
const labels = {
    NEW: "Mới",
    POTENTIAL: "Tiềm năng",
    CONVERTED: "Đã chuyển đổi",
    UNQUALIFIED: "Không phù hợp",
};
const knownSources = new Set(["Facebook", "TikTok", "Website", "Google", "Zalo", "Giới thiệu", "Đến trực tiếp", "Điện thoại", "Sự kiện", "Khác"]);

const out = (x: any) => {
    const originalSource = String(x.source ?? "").trim();
    const sourceIsKnown = knownSources.has(originalSource);
    return ({
    id: x.id,
    name: x.fullName,
    phone: x.phone,
    email: x.email ?? "",
    source: sourceIsKnown || !originalSource ? originalSource : "Khác",
    sourceDetail: x.sourceDetail ?? (sourceIsKnown ? "" : originalSource ? "Nguồn cũ: " + originalSource : ""),
    sourceCampaign: x.sourceCampaign ?? "",
    status: labels[x.status as keyof typeof labels],
    createdAt: x.createdAt?.toISOString() ?? "",
    nextFollowUpAt: x.nextFollowUpAt?.toISOString() ?? "",
    note: x.note ?? "",
    convertedAt: x.convertedAt?.toISOString() ?? "",
    convertedMemberId: x.convertedMemberId ?? "",
    convertedMemberCode: x.convertedMember?.memberCode ?? "",
    convertedMemberName: x.convertedMember?.fullName ?? "",
    });
};

export const leadsRoutes = Router();

function validEmail(value: string) {
    return !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validDate(value: string) {
    return !value || !!parseDateTime(value);
}

leadsRoutes.get("/", async (req, res) => {
    try {
        await requirePermission(req, "lead.read");
        const ids = await getAccessibleBranchIds(req);
        const rows = await prisma.lead.findMany({
            where: { branchId: { in: ids } },
            orderBy: { createdAt: "desc" },
            include: { convertedMember: { select: { id: true, memberCode: true, fullName: true } } },
        });
        return res.json({ data: rows.map(out), cached: false });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[leads] list failed", error);
        return res.status(500).json({ message: "Không thể lấy danh sách Lead." });
    }
});

leadsRoutes.post("/", async (req, res) => {
    try {
        const user = await requirePermission(req, "lead.create");
        const b = req.body ?? {};
        const branchId = await defaultBranchId(req);
        const name = String(b.name ?? "").trim();
        const phone = normalizePhone(String(b.phone ?? "").trim());
        const email = String(b.email ?? "")
            .trim()
            .toLowerCase();
        const followUp = String(b.nextFollowUpAt ?? "").trim();
        if (!name || !phone)
            return res.status(400).json({ message: "Họ tên và số điện thoại là bắt buộc." });
        if (!isVietnamPhone(phone)) return res.status(400).json({ message: "Số điện thoại Lead không hợp lệ." });
        if (!validEmail(email)) return res.status(400).json({ message: "Email không hợp lệ." });
        if (!validDate(followUp))
            return res.status(400).json({ message: "Ngày follow-up không hợp lệ." });
        const [leadPhones, memberPhones] = await Promise.all([
            prisma.lead.findMany({ where: { branchId }, select: { id: true, phone: true } }),
            prisma.member.findMany({ where: { branchId }, select: { id: true, phone: true } }),
        ]);
        const duplicate = leadPhones.find((item) => normalizePhone(item.phone) === phone);
        const duplicateMember = memberPhones.find((item) => normalizePhone(item.phone) === phone);
        if (duplicate) return res.status(409).json({ message: "Số điện thoại Lead đã tồn tại." });
        if (duplicateMember) return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên. Hãy mở hồ sơ hội viên thay vì tạo Lead trùng." });
        if (String(b.status ?? "Mới") === "Đã chuyển đổi") return res.status(400).json({ message: "Chỉ thao tác Chuyển thành hội viên mới được đặt trạng thái Đã chuyển đổi." });
        const source = String(b.source ?? "").trim();
        const sourceDetail = String(b.sourceDetail ?? "").trim();
        const sourceCampaign = String(b.sourceCampaign ?? "").trim();
        if (!source) return res.status(400).json({ message: "Vui lòng chọn nguồn khách hàng của Lead." });
        if (source.length > 80 || sourceDetail.length > 300 || sourceCampaign.length > 160) {
            return res.status(400).json({ message: "Thông tin nguồn Lead vượt quá độ dài cho phép." });
        }
        const row = await prisma.lead.create({
            data: {
                branchId,
                fullName: name,
                phone,
                email: email || null,
                source: source || null,
                sourceDetail: sourceDetail || null,
                sourceCampaign: sourceCampaign || null,
                status: statusMap[String(b.status)] ?? "NEW",
                nextFollowUpAt: followUp ? parseDateTime(followUp) : null,
                note: String(b.note ?? "").trim() || null,
                createdById: user.id,
                updatedById: user.id,
            },
        });
        await cacheDelete(cacheKeys.leads(branchId));
        return res.status(201).json({ data: out(row) });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[leads] create failed", error);
        return res.status(500).json({ message: "Không thể tạo Lead." });
    }
});

leadsRoutes.patch("/", async (req, res) => {
    try {
        const user = await requirePermission(req, "lead.update");
        const b = req.body ?? {};
        const ids = await getAccessibleBranchIds(req);
        const existing = await prisma.lead.findFirst({
            where: { id: String(b.id ?? ""), branchId: { in: ids } },
        });
        if (!existing) return res.status(404).json({ message: "Không tìm thấy Lead." });
        const name = String(b.name ?? existing.fullName).trim();
        const phone = normalizePhone(String(b.phone ?? existing.phone).trim());
        const email = String(b.email ?? existing.email ?? "")
            .trim()
            .toLowerCase();
        if (existing.status === "CONVERTED" && normalizePhone(String(b.phone ?? existing.phone).trim()) !== normalizePhone(existing.phone)) {
            return res.status(409).json({ message: "Lead đã chuyển thành hội viên, không thể thay đổi số điện thoại liên kết." });
        }
        const followUp =
            b.nextFollowUpAt === undefined
                ? (existing.nextFollowUpAt?.toISOString() ?? "")
                : String(b.nextFollowUpAt ?? "").trim();
        if (!name || !phone)
            return res.status(400).json({ message: "Họ tên và số điện thoại là bắt buộc." });
        if (!isVietnamPhone(phone)) return res.status(400).json({ message: "Số điện thoại Lead không hợp lệ." });
        if (!validEmail(email)) return res.status(400).json({ message: "Email không hợp lệ." });
        if (!validDate(followUp))
            return res.status(400).json({ message: "Ngày follow-up không hợp lệ." });
        if (b.status !== undefined && String(b.status) === "Đã chuyển đổi" && existing.status !== "CONVERTED") {
            return res.status(400).json({ message: "Chỉ thao tác Chuyển thành hội viên mới được đặt trạng thái Đã chuyển đổi." });
        }
        if (existing.status === "CONVERTED" && b.status !== undefined && statusMap[String(b.status)] !== "CONVERTED") {
            return res.status(409).json({ message: "Lead đã chuyển thành hội viên, không thể đổi ngược trạng thái." });
        }
        const [leadPhones, memberPhones] = await Promise.all([
            prisma.lead.findMany({ where: { branchId: existing.branchId, id: { not: existing.id } }, select: { id: true, phone: true } }),
            prisma.member.findMany({ where: { branchId: existing.branchId }, select: { id: true, phone: true } }),
        ]);
        const duplicate = leadPhones.find((item) => normalizePhone(item.phone) === phone);
        const duplicateMember = existing.status === "CONVERTED"
            ? undefined
            : memberPhones.find((item) => normalizePhone(item.phone) === phone);
        if (duplicate) return res.status(409).json({ message: "Số điện thoại Lead đã tồn tại." });
        if (duplicateMember) return res.status(409).json({ message: "Số điện thoại đã thuộc hồ sơ hội viên." });
        const source = String(b.source ?? existing.source ?? "").trim();
        const sourceDetail = String(b.sourceDetail ?? existing.sourceDetail ?? "").trim();
        const sourceCampaign = String(b.sourceCampaign ?? existing.sourceCampaign ?? "").trim();
        if (!source) return res.status(400).json({ message: "Vui lòng chọn nguồn khách hàng của Lead." });
        if (source.length > 80 || sourceDetail.length > 300 || sourceCampaign.length > 160) {
            return res.status(400).json({ message: "Thông tin nguồn Lead vượt quá độ dài cho phép." });
        }
        const row = await prisma.lead.update({
            where: { id: existing.id },
            data: {
                fullName: name,
                phone,
                email: email || null,
                source,
                sourceDetail: sourceDetail || null,
                sourceCampaign: sourceCampaign || null,
                status: statusMap[String(b.status)] ?? existing.status,
                nextFollowUpAt: followUp ? parseDateTime(followUp) : null,
                note: String(b.note ?? existing.note ?? "").trim() || null,
                updatedById: user.id,
            },
            include: { convertedMember: { select: { id: true, memberCode: true, fullName: true } } },
        });
        await cacheDelete(cacheKeys.leads(existing.branchId));
        return res.json({ data: out(row) });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[leads] update failed", error);
        return res.status(500).json({ message: "Không thể cập nhật Lead." });
    }
});

leadsRoutes.post("/:id/convert", async (req, res) => {
    try {
        const user = await requirePermission(req, "lead.update");
        await requirePermission(req, "member.create");
        const ids = await getAccessibleBranchIds(req);
        const leadId = String(req.params.id);
        const result = await prisma.$transaction(async (tx) => {
            const lead = await tx.lead.findFirst({ where: { id: leadId, branchId: { in: ids } } });
            if (!lead) throw new Error("LEAD_NOT_FOUND");
            if (lead.status === "CONVERTED" || lead.convertedMemberId) throw new Error("LEAD_ALREADY_CONVERTED");
            if (lead.status === "UNQUALIFIED") throw new Error("LEAD_NOT_QUALIFIED");

            const members = await tx.member.findMany({ where: { branchId: lead.branchId }, select: { phone: true } });
            if (members.some((member) => normalizePhone(member.phone) === normalizePhone(lead.phone))) {
                throw new Error("LEAD_MEMBER_DUPLICATE_PHONE");
            }

            const count = await tx.member.count({ where: { branchId: lead.branchId } });
            let memberCode = `MB-${String(count + 1).padStart(5, "0")}`;
            while (await tx.member.findUnique({ where: { memberCode }, select: { id: true } })) {
                memberCode = `MB-${String(Number(memberCode.replace("MB-", "")) + 1).padStart(5, "0")}`;
            }

            const member = await tx.member.create({
                data: {
                    branchId: lead.branchId,
                    memberCode,
                    fullName: lead.fullName,
                    phone: normalizePhone(lead.phone),
                    email: lead.email,
                    status: "ACTIVE",
                },
            });
            const convertedLead = await tx.lead.update({
                where: { id: lead.id },
                data: { status: "CONVERTED", convertedAt: new Date(), convertedMemberId: member.id, updatedById: user.id },
                include: { convertedMember: { select: { id: true, memberCode: true, fullName: true } } },
            });
            await tx.crmActivity.create({
                data: {
                    branchId: lead.branchId,
                    leadId: lead.id,
                    memberId: member.id,
                    createdById: user.id,
                    type: "NOTE",
                    note: `Lead ${lead.fullName} đã chuyển thành hội viên ${member.memberCode}.`,
                    outcome: "Chuyển đổi thành công",
                    nextAction: "Tư vấn gói tập và hướng dẫn hội viên bắt đầu sử dụng dịch vụ",
                    status: "DONE",
                },
            });
            return { lead: convertedLead, member };
        }, { isolationLevel: "Serializable" });

        try {
            await Promise.all([
                cacheDelete(cacheKeys.leads("all")),
                cacheDelete(cacheKeys.members(result.member.branchId)),
            ]);
        } catch (cacheError) {
            console.error("[leads] conversion cache invalidation failed", cacheError);
        }
        try {
            await recordActivity({ req, action: "đã chuyển Lead thành hội viên", entity: "member", entityId: result.member.id, targetName: result.member.fullName, branchId: result.member.branchId, details: `Lead ${leadId}; nguồn: ${result.lead.source ?? "Chưa phân loại"}` });
        } catch (auditError) {
            console.error("[leads] conversion audit record failed", auditError);
        }
        return res.status(201).json({
            data: out(result.lead),
            member: { id: result.member.id, memberCode: result.member.memberCode, name: result.member.fullName, phone: result.member.phone },
            message: `Đã tạo hội viên ${result.member.memberCode}. Lead được giữ lại để tra cứu nguồn và lịch sử chuyển đổi.`,
        });
    } catch (error) {
        if (error instanceof Error) {
            if (error.message === "LEAD_NOT_FOUND") return res.status(404).json({ message: "Không tìm thấy Lead." });
            if (error.message === "LEAD_ALREADY_CONVERTED") return res.status(409).json({ message: "Lead này đã được chuyển đổi thành hội viên." });
            if (error.message === "LEAD_NOT_QUALIFIED") return res.status(409).json({ message: "Lead đang ở trạng thái Không phù hợp nên không thể chuyển đổi." });
            if (error.message === "LEAD_MEMBER_DUPLICATE_PHONE") return res.status(409).json({ message: "Số điện thoại Lead đã tồn tại trong danh sách hội viên." });
        }
        if (error && typeof error === "object" && "code" in error && ["P2002", "P2034"].includes(String((error as { code?: string }).code))) {
            return res.status(409).json({ message: "Lead vừa được chuyển đổi hoặc có thao tác đồng thời. Hãy tải lại danh sách để kiểm tra." });
        }
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[leads] convert failed", error);
        return res.status(500).json({ message: "Không thể chuyển Lead thành hội viên." });
    }
});

leadsRoutes.delete("/", async (req, res) => {
    try {
        await requirePermission(req, "lead.delete");
        const ids = await getAccessibleBranchIds(req);
        const row = await prisma.lead.findFirst({
            where: { id: String(req.body?.id ?? ""), branchId: { in: ids } },
            select: { id: true, status: true, convertedMemberId: true },
        });
        if (!row) return res.status(404).json({ message: "Không tìm thấy Lead." });
        if (row.status === "CONVERTED" || row.convertedMemberId) {
            return res.status(409).json({ message: "Không thể xóa Lead đã chuyển đổi vì đây là dữ liệu nguồn và lịch sử của hội viên." });
        }
        await prisma.lead.delete({ where: { id: row.id } });
        await cacheDelete(cacheKeys.leads("all"));
        return res.json({ message: "Đã xóa Lead." });
    } catch (error) {
        const s = (error as any)?.status;
        if (s) return res.status(s).json({ message: (error as any).message });
        console.error("[leads] delete failed", error);
        return res.status(500).json({ message: "Không thể xóa Lead." });
    }
});
