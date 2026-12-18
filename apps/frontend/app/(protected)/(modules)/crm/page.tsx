"use client";

import { CrudModulePage } from "@/components/modules/crud-module-page";

export default function CrmPage() {
    return (
        <CrudModulePage
            title="CRM chăm sóc"
            description="Theo dõi khách hàng tiềm năng và hội viên theo nhân viên phụ trách, mức ưu tiên, lịch hẹn, kết quả và hành động tiếp theo."
            action="Tạo hoạt động chăm sóc"
            moduleKey="crm"
            fields={[
                {
                    key: "memberId",
                    label: "Hội viên",
                    required: false,
                    type: "select",
                    optionsEndpoint: "/api/members",
                },
                {
                    key: "leadId",
                    label: "Lead",
                    required: false,
                    type: "select",
                    optionsEndpoint: "/api/leads",
                },
                {
                    key: "type",
                    label: "Loại chăm sóc",
                    type: "select",
                    options: ["Gọi điện", "Tư vấn", "Follow-up", "Hẹn gặp", "Nhắn tin", "Ghi chú chăm sóc"],
                    required: true,
                },
                {
                    key: "assignedToId",
                    label: "Nhân viên phụ trách",
                    type: "select",
                    optionsEndpoint: "/api/crm/assignees",
                    required: true,
                    optionLabel: (item) => String(item.fullName ?? item.id),
                    optionDescription: (item) => item.role === "SUPER_ADMIN" ? "Quản trị viên" : "Nhân viên",
                },
                {
                    key: "priority",
                    label: "Mức ưu tiên",
                    type: "select",
                    options: ["Thấp", "Bình thường", "Cao", "Khẩn cấp"],
                    required: true,
                },
                {
                    key: "note",
                    label: "Nội dung / kết quả",
                    required: true,
                },
                {
                    key: "outcome",
                    label: "Kết quả tương tác",
                },
                {
                    key: "nextAction",
                    label: "Hành động tiếp theo",
                },
                {
                    key: "status",
                    label: "Trạng thái",
                    type: "select",
                    options: ["Chưa xử lý", "Đã xử lý"],
                    required: true,
                },
                {
                    key: "date",
                    label: "Ngày / giờ hẹn follow-up",
                    type: "datetime-local",
                },
            ]}
            columns={["member", "memberPhone", "memberEmail", "lead", "type", "priority", "assignedTo", "note", "outcome", "nextAction", "status", "date", "overdueLabel", "createdBy"]}
            columnLabels={{
                member: "Hội viên",
                memberPhone: "SĐT hội viên",
                memberEmail: "Email hội viên",
                lead: "Lead",
                type: "Loại chăm sóc",
                priority: "Ưu tiên",
                assignedTo: "Người phụ trách",
                note: "Nội dung / kết quả",
                outcome: "Kết quả tương tác",
                nextAction: "Việc tiếp theo",
                status: "Trạng thái",
                date: "Lịch hẹn",
                overdueLabel: "Nhắc việc",
                createdBy: "Người tạo",
            }}
            seed={[]}
        />
    );
}
