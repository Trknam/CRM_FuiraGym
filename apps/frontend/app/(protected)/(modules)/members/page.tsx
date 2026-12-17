"use client";

import { CrudModulePage } from "@/components/modules/crud-module-page";
import { useAuth } from "@/components/auth/auth-context";

export default function MembersPage() {
    const { can } = useAuth();
    return (
        <CrudModulePage
            title="Hội viên"
            description="Quản lý hồ sơ, trạng thái và lịch sử hội viên."
            action="Thêm hội viên"
            moduleKey="members"
            readOnly={!can("member.read")}
            canCreate={can("member.create")}
            canUpdate={can("member.update")}
            canDelete={can("member.delete")}
            fields={[
                { key: "name", label: "Họ và tên", required: true },
                { key: "phone", label: "Số điện thoại", required: true },
                { key: "email", label: "Email" },
                { key: "dateOfBirth", label: "Ngày sinh", type: "date" },
                { key: "address", label: "Địa chỉ" },
                {
                    key: "packageId",
                    label: "Gói tập",
                    type: "select",
                    optionsEndpoint: "/api/packages?status=all",
                    allowEmptyOption: true,
                },
                {
                    key: "memberStatus",
                    label: "Trạng thái hội viên",
                    type: "select",
                    options: ["Đang hoạt động", "Đang chờ cập nhật", "Tạm nghỉ", "Bị khóa"],
                    required: true,
                },
                {
                    key: "membershipStatus",
                    label: "Trạng thái gói",
                    type: "select",
                    options: ["Chờ thanh toán", "Chờ kích hoạt", "Đang hoạt động", "Hết hạn", "Đã hủy"],
                    hiddenOnCreate: true,
                },
                {
                    key: "activationReason",
                    label: "Lý do kích hoạt ngoại lệ",
                    hiddenOnCreate: true,
                },
                {
                    key: "startDate",
                    label: "Ngày bắt đầu",
                    type: "date",
                    hiddenOnCreate: true,
                    hiddenOnEdit: true,
                },
                {
                    key: "endDate",
                    label: "Ngày hết hạn",
                    type: "date",
                    hiddenOnCreate: true,
                    hiddenOnEdit: true,
                },
            ]}
            columns={[
                "memberCode",
                "name",
                "phone",
                "package",
                "membershipStatus",
                "memberStatus",
                "endDate",
            ]}
            columnLabels={{
                memberCode: "Mã hội viên",
                package: "Gói tập",
                membershipStatus: "Trạng thái gói",
                memberStatus: "Trạng thái hội viên",
                endDate: "Ngày hết hạn",
            }}
            removeActionLabel="Ngừng hoạt động"
            removeConfirmMessage="Hội viên sẽ được chuyển sang trạng thái ngừng hoạt động và giữ lại lịch sử. Bạn có chắc muốn tiếp tục?"
            removeIcon="user-off"
            bulkActionLabel="Ngừng hoạt động"
            bulkConfirmMessage="Các hội viên đã chọn sẽ được chuyển sang trạng thái ngừng hoạt động và giữ lại lịch sử. Bạn có chắc muốn tiếp tục?"
            seed={[]}
        />
    );
}
