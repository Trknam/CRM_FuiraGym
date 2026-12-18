import { CrudModulePage } from "@/components/modules/crud-module-page";
import { UserRoundPlus } from "lucide-react";

export default function LeadsPage() {
    return (
        <CrudModulePage
            title="Leads"
            description="Theo dõi Lead theo nguồn khách hàng, chiến dịch, lịch sử chăm sóc và quá trình chuyển thành hội viên."
            action="Thêm Lead"
            moduleKey="leads"
            fields={[
                { key: "name", label: "Họ và tên", required: true },
                { key: "phone", label: "Số điện thoại", required: true },
                { key: "email", label: "Email", type: "text" },
                {
                    key: "source",
                    label: "Nguồn khách hàng",
                    type: "select",
                    required: true,
                    options: ["Facebook", "TikTok", "Website", "Google", "Zalo", "Giới thiệu", "Đến trực tiếp", "Điện thoại", "Sự kiện", "Khác"],
                },
                { key: "sourceDetail", label: "Chi tiết nguồn / người giới thiệu" },
                { key: "sourceCampaign", label: "Chiến dịch / nội dung quảng cáo" },
                {
                    key: "status",
                    label: "Trạng thái",
                    type: "select",
                    options: ["Mới", "Tiềm năng", "Không phù hợp"],
                },
                {
                    key: "createdAt",
                    label: "Ngày tạo",
                    type: "datetime-local",
                    hiddenOnCreate: true,
                },
                { key: "nextFollowUpAt", label: "Ngày follow-up", type: "datetime-local" },
                { key: "note", label: "Ghi chú" },
            ]}
            columns={["name", "phone", "email", "source", "sourceDetail", "sourceCampaign", "status", "createdAt", "nextFollowUpAt", "convertedMemberCode", "convertedAt", "note"]}
            tableMinWidth={1800}
            columnLabels={{
                name: "Họ và tên",
                phone: "Số điện thoại",
                email: "Email",
                source: "Nguồn",
                sourceDetail: "Chi tiết nguồn / người giới thiệu",
                sourceCampaign: "Chiến dịch",
                status: "Trạng thái",
                createdAt: "Ngày tạo",
                nextFollowUpAt: "Ngày follow-up",
                convertedMemberCode: "Mã hội viên sau chuyển đổi",
                convertedAt: "Thời điểm chuyển đổi",
                note: "Ghi chú",
            }}
            seed={[]}
            rowAction={{
                label: "Chuyển thành hội viên",
                endpoint: "/api/leads/:id/convert",
                method: "POST",
                icon: <UserRoundPlus size={15} />,
                confirmMessage: "Tạo hồ sơ hội viên từ Lead này? Hệ thống sẽ giữ nguyên Lead, nguồn khách hàng và lịch sử chăm sóc; chưa tự kích hoạt gói tập hay ghi nhận thanh toán.",
                hideWhenStatuses: ["Đã chuyển đổi", "Không phù hợp"],
            }}
        />
    );
}
