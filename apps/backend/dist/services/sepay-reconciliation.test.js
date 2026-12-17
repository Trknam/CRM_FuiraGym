"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const sepay_reconciliation_1 = require("./sepay-reconciliation");
const createdAt = new Date("2026-12-03T10:00:00.000Z");
const transaction = {
    id: "ffba4148-ef07-11f1-8895-0afffe87053b",
    transaction_date: "2026-12-03 17:55:04",
    account_number: "106873532465",
    transfer_type: "in",
    amount_in: 5000,
    transaction_content: "CT DEN: GYMABC123 SEVQR chuyen khoan",
    reference_number: "128T26C041A920H2",
};
(0, node_test_1.default)("chỉ đối soát khi hóa đơn vẫn PENDING và phương thức, số tiền, mã không đổi", () => {
    const original = { method: "BANK_TRANSFER", amount: 5000, note: "SEPAY_CODE:GYMABC123" };
    const current = { status: "PENDING", ...original };
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)(current, original), true);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, status: "PAID" }, original), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, status: "CANCELLED" }, original), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, status: "EXPIRED" }, original), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, status: "FAILED" }, original), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, method: "CASH" }, original), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)(current, { ...original, method: "CASH" }), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, amount: 6000 }, original), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isCurrentPendingBankTransferSnapshot)({ ...current, note: "SEPAY_CODE:OTHER" }, original), false);
});
(0, node_test_1.default)("không lưu cache PENDING nếu trạng thái đã đổi hoặc cache generation bị invalidate", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.shouldCachePendingReconciliation)("PENDING", 3, 3), true);
    strict_1.default.equal((0, sepay_reconciliation_1.shouldCachePendingReconciliation)("PAID", 3, 3), false);
    strict_1.default.equal((0, sepay_reconciliation_1.shouldCachePendingReconciliation)("CANCELLED", 3, 3), false);
    strict_1.default.equal((0, sepay_reconciliation_1.shouldCachePendingReconciliation)("EXPIRED", 3, 3), false);
    strict_1.default.equal((0, sepay_reconciliation_1.shouldCachePendingReconciliation)("PENDING", 3, 4), false);
});
(0, node_test_1.default)("Nội dung QR mới bắt đầu bằng SEVQR và giữ nguyên mã đối soát", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.formatSePayTransferContent)("GYM55490151B9B2"), "SEVQR GYM55490151B9B2");
    strict_1.default.equal((0, sepay_reconciliation_1.formatSePayTransferContent)("SEVQR GYM55490151B9B2"), "SEVQR GYM55490151B9B2");
    strict_1.default.equal((0, sepay_reconciliation_1.formatSePayTransferContent)("GYM55490151B9B2", false), "GYM55490151B9B2");
    const qrUrl = (0, sepay_reconciliation_1.createVietQrUrl)("ICB", "106873532465", "TRAN KHANH NAM", 5000, (0, sepay_reconciliation_1.formatSePayTransferContent)("GYM55490151B9B2"));
    strict_1.default.equal(new URL(qrUrl).searchParams.get("addInfo"), "SEVQR GYM55490151B9B2");
});
(0, node_test_1.default)("SePay chỉ khớp khi đúng mã, số tiền, tài khoản và chiều tiền vào", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)(transaction, "GYMABC123", 5000, "106873532465", createdAt), true);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, amount_in: 5001 }, "GYMABC123", 5000, "106873532465", createdAt), false);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, account_number: "999999999" }, "GYMABC123", 5000, "106873532465", createdAt), false);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transfer_type: "out" }, "GYMABC123", 5000, "106873532465", createdAt), false);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_content: "CHUYEN KHOAN" }, "GYMABC123", 5000, "106873532465", createdAt), false);
});
(0, node_test_1.default)("Tương thích nội dung QR cũ THANH TOAN + 8 ký tự cuối paymentId", () => {
    const legacyCode = (0, sepay_reconciliation_1.getLegacySePayPaymentCode)("payment-1234HV84G1UT");
    strict_1.default.equal(legacyCode, "THANH TOAN HV84G1UT");
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_content: "THANH TOAN HV84G1UT" }, legacyCode, 5000, "106873532465", createdAt), true);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_content: "THANH TOAN OTHER123" }, legacyCode, 5000, "106873532465", createdAt), false);
});
(0, node_test_1.default)("SePay API v2 có thể trả mã thanh toán trong trường code thay vì transaction_content", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_content: "CHUYEN KHOAN", code: "GYMABC123" }, "GYMABC123", 5000, "106873532465", createdAt), true);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_content: "CHUYEN KHOAN", code: "GYMOTHER" }, "GYMABC123", 5000, "106873532465", createdAt), false);
});
(0, node_test_1.default)("Giao dịch đúng tài khoản, số tiền và thời gian nhưng thiếu mã chỉ được gắn cờ kiểm tra thủ công", () => {
    const candidate = { ...transaction, transaction_content: "THANH TOAN KHONG CO MA", code: null };
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)(candidate, 5000, "106873532465", createdAt), true);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)(candidate, "GYMABC123", 5000, "106873532465", createdAt), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)({ ...candidate, amount_in: 5001 }, 5000, "106873532465", createdAt), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)({ ...candidate, account_number: "999999" }, 5000, "106873532465", createdAt), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)({ ...candidate, transfer_type: "out" }, 5000, "106873532465", createdAt), false);
});
(0, node_test_1.default)("SePay không khớp giao dịch có thời gian trước khi tạo hóa đơn", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_date: "2026-12-03 16:00:00" }, "GYMABC123", 5000, "106873532465", createdAt), false);
});
(0, node_test_1.default)("Cho phép đối soát sau khi QR hết hạn nếu tiền thực tế vào trước hạn", () => {
    const expiresAt = new Date("2026-12-03T11:00:00.000Z");
    const paidBeforeExpiry = { ...transaction, transaction_date: "2026-12-03T17:55:04+07:00" };
    const paidAfterExpiry = { ...transaction, transaction_date: "2026-12-03T18:05:04+07:00" };
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)(paidBeforeExpiry, "GYMABC123", 5000, "106873532465", createdAt, expiresAt), true);
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)(paidAfterExpiry, "GYMABC123", 5000, "106873532465", createdAt, expiresAt), false);
});
(0, node_test_1.default)("Giao dịch thiếu mã sau khi QR hết hạn không được tự động chuyển thành ứng viên đối soát", () => {
    const expiresAt = new Date("2026-12-03T11:00:00.000Z");
    const beforeExpiry = { ...transaction, transaction_date: "2026-12-03T17:55:04+07:00", transaction_content: "CHUYEN KHOAN", code: null };
    const afterExpiry = { ...beforeExpiry, transaction_date: "2026-12-03T18:05:04+07:00" };
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)(beforeExpiry, 5000, "106873532465", createdAt, expiresAt), true);
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)(afterExpiry, 5000, "106873532465", createdAt, expiresAt), false);
});
(0, node_test_1.default)("Giao dịch cùng số tiền và tài khoản trước thời điểm tạo hóa đơn chỉ là ứng viên kiểm tra thủ công", () => {
    const earlierTransfer = { ...transaction, transaction_date: "2026-12-03T17:55:04+07:00", transaction_content: "CT DEN:128T26C041A920H2 SEVQR chuyen khoan", code: null };
    strict_1.default.equal((0, sepay_reconciliation_1.isPotentialSePayManualReviewCandidate)(earlierTransfer, 5000, "106873532465", new Date("2026-12-03T13:21:35.332Z")), true);
    // Thiếu mã hoặc thời điểm trước hóa đơn không bao giờ là exact match.
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)(earlierTransfer, "GYM55490151B9B2", 5000, "106873532465", new Date("2026-12-03T13:21:35.332Z")), false);
});
(0, node_test_1.default)("Phân tích đúng transaction_date mặc định và ISO 8601 có offset của SePay v2", () => {
    const defaultDate = (0, sepay_reconciliation_1.parseSePayTransactionDate)("2026-12-03 17:55:04");
    const isoDate = (0, sepay_reconciliation_1.parseSePayTransactionDate)("2026-12-03T17:55:04+07:00");
    const utcDate = (0, sepay_reconciliation_1.parseSePayTransactionDate)("2026-12-03T10:55:04Z");
    strict_1.default.equal(defaultDate.toISOString(), "2026-12-03T10:55:04.000Z");
    strict_1.default.equal(isoDate.toISOString(), "2026-12-03T10:55:04.000Z");
    strict_1.default.equal(utcDate.toISOString(), "2026-12-03T10:55:04.000Z");
    strict_1.default.equal(Number.isNaN((0, sepay_reconciliation_1.parseSePayTransactionDate)("").getTime()), true);
});
(0, node_test_1.default)("Khớp giao dịch SePay khi API trả transaction_date ISO 8601", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.matchesSePayTransaction)({ ...transaction, transaction_date: "2026-12-03T17:55:04+07:00" }, "GYMABC123", 5000, "106873532465", createdAt), true);
});
(0, node_test_1.default)("VietinBank luôn được chuẩn hóa thành mã ICB cho VietQR", () => {
    strict_1.default.equal((0, sepay_reconciliation_1.normalizeVietQrBankId)("VietinBank"), "ICB");
    strict_1.default.equal((0, sepay_reconciliation_1.normalizeVietQrBankId)("970415"), "ICB");
    strict_1.default.equal((0, sepay_reconciliation_1.normalizeVietQrBankId)("ICB"), "ICB");
    const url = new URL((0, sepay_reconciliation_1.createVietQrUrl)("VietinBank", "106873532465", "NGUYEN VAN A", 5000, "GYMABC123"));
    strict_1.default.match(url.pathname, /\/ICB-106873532465-compact2\.png$/);
    strict_1.default.equal(url.searchParams.get("addInfo"), "GYMABC123");
    strict_1.default.equal(url.searchParams.get("amount"), "5000");
});
(0, node_test_1.default)("Chỉ chấp nhận đúng tài khoản ngân hàng đang hoạt động đã liên kết SePay", () => {
    const linkedAccount = {
        id: "bank-account-uuid",
        account_holder_name: "NGUYEN VAN A",
        account_number: "106873532465",
        active: 1,
        bank_short_name: "VietinBank",
        bank_code: "ICB",
        bank_bin: "970415",
    };
    strict_1.default.equal((0, sepay_reconciliation_1.isMatchingSePayBankAccount)(linkedAccount, "106873532465", "ICB", "Nguyễn Văn A"), true);
    strict_1.default.equal((0, sepay_reconciliation_1.isMatchingSePayBankAccount)(linkedAccount, "106873532465", "MB", "Nguyễn Văn A"), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isMatchingSePayBankAccount)(linkedAccount, "999999999", "ICB", "Nguyễn Văn A"), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isMatchingSePayBankAccount)({ ...linkedAccount, active: 0 }, "106873532465", "ICB", "Nguyễn Văn A"), false);
    strict_1.default.equal((0, sepay_reconciliation_1.isMatchingSePayBankAccount)(linkedAccount, "106873532465", "ICB", "NGUYEN VAN B"), false);
});
