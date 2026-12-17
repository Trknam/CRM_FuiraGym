import assert from "node:assert/strict";
import test from "node:test";
import { createVietQrUrl, formatSePayTransferContent, getLegacySePayPaymentCode, isCurrentPendingBankTransferSnapshot, isMatchingSePayBankAccount, isPotentialSePayManualReviewCandidate, matchesSePayTransaction, normalizeVietQrBankId, parseSePayTransactionDate, shouldCachePendingReconciliation } from "./sepay-reconciliation";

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

test("chỉ đối soát khi hóa đơn vẫn PENDING và phương thức, số tiền, mã không đổi", () => {
  const original = { method: "BANK_TRANSFER", amount: 5000, note: "SEPAY_CODE:GYMABC123" };
  const current = { status: "PENDING", ...original };
  assert.equal(isCurrentPendingBankTransferSnapshot(current, original), true);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, status: "PAID" }, original), false);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, status: "CANCELLED" }, original), false);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, status: "EXPIRED" }, original), false);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, status: "FAILED" }, original), false);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, method: "CASH" }, original), false);
  assert.equal(isCurrentPendingBankTransferSnapshot(current, { ...original, method: "CASH" }), false);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, amount: 6000 }, original), false);
  assert.equal(isCurrentPendingBankTransferSnapshot({ ...current, note: "SEPAY_CODE:OTHER" }, original), false);
});

test("không lưu cache PENDING nếu trạng thái đã đổi hoặc cache generation bị invalidate", () => {
  assert.equal(shouldCachePendingReconciliation("PENDING", 3, 3), true);
  assert.equal(shouldCachePendingReconciliation("PAID", 3, 3), false);
  assert.equal(shouldCachePendingReconciliation("CANCELLED", 3, 3), false);
  assert.equal(shouldCachePendingReconciliation("EXPIRED", 3, 3), false);
  assert.equal(shouldCachePendingReconciliation("PENDING", 3, 4), false);
});

test("Nội dung QR mới bắt đầu bằng SEVQR và giữ nguyên mã đối soát", () => {
  assert.equal(formatSePayTransferContent("GYM55490151B9B2"), "SEVQR GYM55490151B9B2");
  assert.equal(formatSePayTransferContent("SEVQR GYM55490151B9B2"), "SEVQR GYM55490151B9B2");
  assert.equal(formatSePayTransferContent("GYM55490151B9B2", false), "GYM55490151B9B2");
  const qrUrl = createVietQrUrl("ICB", "106873532465", "TRAN KHANH NAM", 5000, formatSePayTransferContent("GYM55490151B9B2"));
  assert.equal(new URL(qrUrl).searchParams.get("addInfo"), "SEVQR GYM55490151B9B2");
});

test("SePay chỉ khớp khi đúng mã, số tiền, tài khoản và chiều tiền vào", () => {
  assert.equal(matchesSePayTransaction(transaction, "GYMABC123", 5000, "106873532465", createdAt), true);
  assert.equal(matchesSePayTransaction({ ...transaction, amount_in: 5001 }, "GYMABC123", 5000, "106873532465", createdAt), false);
  assert.equal(matchesSePayTransaction({ ...transaction, account_number: "999999999" }, "GYMABC123", 5000, "106873532465", createdAt), false);
  assert.equal(matchesSePayTransaction({ ...transaction, transfer_type: "out" }, "GYMABC123", 5000, "106873532465", createdAt), false);
  assert.equal(matchesSePayTransaction({ ...transaction, transaction_content: "CHUYEN KHOAN" }, "GYMABC123", 5000, "106873532465", createdAt), false);
});

test("Tương thích nội dung QR cũ THANH TOAN + 8 ký tự cuối paymentId", () => {
  const legacyCode = getLegacySePayPaymentCode("payment-1234HV84G1UT");
  assert.equal(legacyCode, "THANH TOAN HV84G1UT");
  assert.equal(
    matchesSePayTransaction({ ...transaction, transaction_content: "THANH TOAN HV84G1UT" }, legacyCode, 5000, "106873532465", createdAt),
    true,
  );
  assert.equal(
    matchesSePayTransaction({ ...transaction, transaction_content: "THANH TOAN OTHER123" }, legacyCode, 5000, "106873532465", createdAt),
    false,
  );
});

test("SePay API v2 có thể trả mã thanh toán trong trường code thay vì transaction_content", () => {
  assert.equal(
    matchesSePayTransaction({ ...transaction, transaction_content: "CHUYEN KHOAN", code: "GYMABC123" }, "GYMABC123", 5000, "106873532465", createdAt),
    true,
  );
  assert.equal(
    matchesSePayTransaction({ ...transaction, transaction_content: "CHUYEN KHOAN", code: "GYMOTHER" }, "GYMABC123", 5000, "106873532465", createdAt),
    false,
  );
});

test("Giao dịch đúng tài khoản, số tiền và thời gian nhưng thiếu mã chỉ được gắn cờ kiểm tra thủ công", () => {
  const candidate = { ...transaction, transaction_content: "THANH TOAN KHONG CO MA", code: null };
  assert.equal(isPotentialSePayManualReviewCandidate(candidate, 5000, "106873532465", createdAt), true);
  assert.equal(matchesSePayTransaction(candidate, "GYMABC123", 5000, "106873532465", createdAt), false);
  assert.equal(isPotentialSePayManualReviewCandidate({ ...candidate, amount_in: 5001 }, 5000, "106873532465", createdAt), false);
  assert.equal(isPotentialSePayManualReviewCandidate({ ...candidate, account_number: "999999" }, 5000, "106873532465", createdAt), false);
  assert.equal(isPotentialSePayManualReviewCandidate({ ...candidate, transfer_type: "out" }, 5000, "106873532465", createdAt), false);
});

test("SePay không khớp giao dịch có thời gian trước khi tạo hóa đơn", () => {
  assert.equal(
    matchesSePayTransaction({ ...transaction, transaction_date: "2026-12-03 16:00:00" }, "GYMABC123", 5000, "106873532465", createdAt),
    false,
  );
});

test("Cho phép đối soát sau khi QR hết hạn nếu tiền thực tế vào trước hạn", () => {
  const expiresAt = new Date("2026-12-03T11:00:00.000Z");
  const paidBeforeExpiry = { ...transaction, transaction_date: "2026-12-03T17:55:04+07:00" };
  const paidAfterExpiry = { ...transaction, transaction_date: "2026-12-03T18:05:04+07:00" };
  assert.equal(matchesSePayTransaction(paidBeforeExpiry, "GYMABC123", 5000, "106873532465", createdAt, expiresAt), true);
  assert.equal(matchesSePayTransaction(paidAfterExpiry, "GYMABC123", 5000, "106873532465", createdAt, expiresAt), false);
});

test("Giao dịch thiếu mã sau khi QR hết hạn không được tự động chuyển thành ứng viên đối soát", () => {
  const expiresAt = new Date("2026-12-03T11:00:00.000Z");
  const beforeExpiry = { ...transaction, transaction_date: "2026-12-03T17:55:04+07:00", transaction_content: "CHUYEN KHOAN", code: null };
  const afterExpiry = { ...beforeExpiry, transaction_date: "2026-12-03T18:05:04+07:00" };
  assert.equal(isPotentialSePayManualReviewCandidate(beforeExpiry, 5000, "106873532465", createdAt, expiresAt), true);
  assert.equal(isPotentialSePayManualReviewCandidate(afterExpiry, 5000, "106873532465", createdAt, expiresAt), false);
});

test("Giao dịch cùng số tiền và tài khoản trước thời điểm tạo hóa đơn chỉ là ứng viên kiểm tra thủ công", () => {
  const earlierTransfer = { ...transaction, transaction_date: "2026-12-03T17:55:04+07:00", transaction_content: "CT DEN:128T26C041A920H2 SEVQR chuyen khoan", code: null };
  assert.equal(isPotentialSePayManualReviewCandidate(earlierTransfer, 5000, "106873532465", new Date("2026-12-03T13:21:35.332Z")), true);
  // Thiếu mã hoặc thời điểm trước hóa đơn không bao giờ là exact match.
  assert.equal(matchesSePayTransaction(earlierTransfer, "GYM55490151B9B2", 5000, "106873532465", new Date("2026-12-03T13:21:35.332Z")), false);
});

test("Phân tích đúng transaction_date mặc định và ISO 8601 có offset của SePay v2", () => {
  const defaultDate = parseSePayTransactionDate("2026-12-03 17:55:04");
  const isoDate = parseSePayTransactionDate("2026-12-03T17:55:04+07:00");
  const utcDate = parseSePayTransactionDate("2026-12-03T10:55:04Z");
  assert.equal(defaultDate.toISOString(), "2026-12-03T10:55:04.000Z");
  assert.equal(isoDate.toISOString(), "2026-12-03T10:55:04.000Z");
  assert.equal(utcDate.toISOString(), "2026-12-03T10:55:04.000Z");
  assert.equal(Number.isNaN(parseSePayTransactionDate("").getTime()), true);
});

test("Khớp giao dịch SePay khi API trả transaction_date ISO 8601", () => {
  assert.equal(
    matchesSePayTransaction({ ...transaction, transaction_date: "2026-12-03T17:55:04+07:00" }, "GYMABC123", 5000, "106873532465", createdAt),
    true,
  );
});

test("VietinBank luôn được chuẩn hóa thành mã ICB cho VietQR", () => {
  assert.equal(normalizeVietQrBankId("VietinBank"), "ICB");
  assert.equal(normalizeVietQrBankId("970415"), "ICB");
  assert.equal(normalizeVietQrBankId("ICB"), "ICB");
  const url = new URL(createVietQrUrl("VietinBank", "106873532465", "NGUYEN VAN A", 5000, "GYMABC123"));
  assert.match(url.pathname, /\/ICB-106873532465-compact2\.png$/);
  assert.equal(url.searchParams.get("addInfo"), "GYMABC123");
  assert.equal(url.searchParams.get("amount"), "5000");
});

test("Chỉ chấp nhận đúng tài khoản ngân hàng đang hoạt động đã liên kết SePay", () => {
  const linkedAccount = {
    id: "bank-account-uuid",
    account_holder_name: "NGUYEN VAN A",
    account_number: "106873532465",
    active: 1,
    bank_short_name: "VietinBank",
    bank_code: "ICB",
    bank_bin: "970415",
  };
  assert.equal(isMatchingSePayBankAccount(linkedAccount, "106873532465", "ICB", "Nguyễn Văn A"), true);
  assert.equal(isMatchingSePayBankAccount(linkedAccount, "106873532465", "MB", "Nguyễn Văn A"), false);
  assert.equal(isMatchingSePayBankAccount(linkedAccount, "999999999", "ICB", "Nguyễn Văn A"), false);
  assert.equal(isMatchingSePayBankAccount({ ...linkedAccount, active: 0 }, "106873532465", "ICB", "Nguyễn Văn A"), false);
  assert.equal(isMatchingSePayBankAccount(linkedAccount, "106873532465", "ICB", "NGUYEN VAN B"), false);
});