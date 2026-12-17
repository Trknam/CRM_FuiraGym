"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCurrentPendingBankTransferSnapshot = isCurrentPendingBankTransferSnapshot;
exports.shouldCachePendingReconciliation = shouldCachePendingReconciliation;
exports.invalidateSePayReconciliationCache = invalidateSePayReconciliationCache;
exports.normalizeVietQrBankId = normalizeVietQrBankId;
exports.isMatchingSePayBankAccount = isMatchingSePayBankAccount;
exports.createVietQrUrl = createVietQrUrl;
exports.assertSePayReceivingAccount = assertSePayReceivingAccount;
exports.createSePayPaymentCode = createSePayPaymentCode;
exports.formatSePayTransferContent = formatSePayTransferContent;
exports.getLegacySePayPaymentCode = getLegacySePayPaymentCode;
exports.matchesSePayTransaction = matchesSePayTransaction;
exports.isPotentialSePayManualReviewCandidate = isPotentialSePayManualReviewCandidate;
exports.parseSePayTransactionDate = parseSePayTransactionDate;
exports.reconcileSePayPayment = reconcileSePayPayment;
const prisma_1 = require("../db/prisma");
const env_1 = require("../config/env");
const node_crypto_1 = require("node:crypto");
const membership_eligibility_1 = require("./membership-eligibility");
const upgrade_payment_1 = require("./upgrade-payment");
// SePay API v2 giới hạn tần suất gọi. Dùng bộ điều phối chung cho mọi endpoint
// trong process, đồng thời mở circuit khi nhận 429 để không tiếp tục dội request.
const SEPAY_MIN_REQUEST_INTERVAL_MS = 400;
const SEPAY_ACCOUNT_CACHE_TTL_MS = 10 * 60 * 1000;
const SEPAY_PENDING_CACHE_TTL_MS = 10 * 1000;
let lastSePayRequestAt = 0;
let sePayBlockedUntil = 0;
let sePayRequestQueue = Promise.resolve();
const receivingAccountCache = new Map();
const reconciliationInFlight = new Map();
const pendingReconciliationCache = new Map();
const reconciliationGeneration = new Map();
function isCurrentPendingBankTransferSnapshot(current, original) {
    return current.status === "PENDING"
        && current.method === "BANK_TRANSFER"
        && current.method === original.method
        && Number(current.amount) === Number(original.amount)
        && current.note === original.note;
}
function shouldCachePendingReconciliation(status, generationAtStart, currentGeneration) {
    return status === "PENDING" && generationAtStart === currentGeneration;
}
function invalidateSePayReconciliationCache(paymentId) {
    reconciliationGeneration.set(paymentId, (reconciliationGeneration.get(paymentId) ?? 0) + 1);
    const prefix = `${paymentId}:`;
    for (const key of pendingReconciliationCache.keys()) {
        if (key.startsWith(prefix))
            pendingReconciliationCache.delete(key);
    }
}
function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
async function sePayFetch(url) {
    let release;
    const previous = sePayRequestQueue;
    sePayRequestQueue = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
        const now = Date.now();
        if (now < sePayBlockedUntil) {
            throw Object.assign(new Error("SePay đang tạm giới hạn API. Hệ thống đã ngừng gọi trong thời gian chờ; vui lòng đợi rồi thử lại."), { status: 429 });
        }
        const delay = Math.max(lastSePayRequestAt + SEPAY_MIN_REQUEST_INTERVAL_MS - now, 0);
        if (delay > 0)
            await wait(delay);
        lastSePayRequestAt = Date.now();
        const response = await fetch(url, {
            method: "GET",
            headers: { Authorization: "Bearer " + env_1.env.sepayApiToken, Accept: "application/json" },
            signal: AbortSignal.timeout(12000),
        });
        if (response.status === 429) {
            const retryAfter = Number(response.headers.get("retry-after"));
            sePayBlockedUntil = Date.now() + (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 60_000);
            throw Object.assign(new Error("SePay đang giới hạn số lần gọi API. Hệ thống đã tạm dừng gọi lại để tránh tiếp tục vượt giới hạn; vui lòng đợi rồi thử lại."), { status: 429 });
        }
        return response;
    }
    finally {
        release();
    }
}
function digits(value) {
    return value.replace(/\D/g, "");
}
function canonicalBankCode(value) {
    const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    // VietQR dùng mã ICB (BIN 970415) cho VietinBank, không dùng tên hiển thị tùy ý.
    if (["ICB", "VIETINBANK", "970415"].includes(normalized))
        return "ICB";
    return normalized;
}
function canonicalAccountName(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function normalizeVietQrBankId(bankId) {
    const normalized = canonicalBankCode(bankId);
    if (!normalized)
        throw Object.assign(new Error("Mã ngân hàng trong Cài đặt không hợp lệ."), { status: 503 });
    return normalized;
}
function isMatchingSePayBankAccount(account, accountNo, bankId, accountName) {
    const expectedBank = canonicalBankCode(bankId);
    const linkedBanks = [account.bank_code, account.bank_short_name, account.bank_bin]
        .filter((value) => Boolean(value))
        .map(canonicalBankCode);
    return Number(account.active) === 1
        && digits(String(account.account_number ?? "")) === digits(accountNo)
        && linkedBanks.includes(expectedBank)
        && canonicalAccountName(String(account.account_holder_name ?? "")) === canonicalAccountName(accountName);
}
function createVietQrUrl(bankId, accountNo, accountName, amount, addInfo) {
    const params = new URLSearchParams({
        amount: String(Math.round(amount)),
        addInfo: addInfo.trim().slice(0, 25),
        accountName,
    });
    return `https://img.vietqr.io/image/${encodeURIComponent(normalizeVietQrBankId(bankId))}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
}
async function assertSePayReceivingAccount(accountNo, bankId, accountName) {
    if (!env_1.env.sepayApiToken) {
        throw Object.assign(new Error("Backend chưa cấu hình SEPAY_API_TOKEN. Không thể xác minh tài khoản nhận tiền đã liên kết SePay."), { status: 503 });
    }
    const cacheKey = [digits(accountNo), canonicalBankCode(bankId), canonicalAccountName(accountName)].join(":");
    const cachedUntil = receivingAccountCache.get(cacheKey) ?? 0;
    if (cachedUntil > Date.now())
        return;
    const url = new URL(env_1.env.sepayApiBaseUrl + "/bank-accounts");
    url.searchParams.set("q", accountNo);
    url.searchParams.set("active", "1");
    url.searchParams.set("per_page", "100");
    let response;
    try {
        response = await sePayFetch(url);
    }
    catch (error) {
        if (error?.status === 429)
            throw error;
        throw Object.assign(new Error("Không kết nối được SePay để xác minh tài khoản nhận tiền."), { status: 502 });
    }
    if (!response.ok) {
        const message = response.status === 401
            ? "SePay từ chối API Token. Kiểm tra token và tài khoản SePay đã liên kết ngân hàng."
            : response.status === 429
                ? "SePay đang giới hạn số lần gọi API. Hệ thống đã tạm dừng gọi lại để tránh tiếp tục vượt giới hạn; vui lòng đợi rồi thử lại."
                : `Không thể xác minh tài khoản nhận tiền với SePay (HTTP ${response.status}).`;
        throw Object.assign(new Error(message), { status: response.status === 401 ? 503 : 502 });
    }
    const payload = await response.json();
    if (payload.status !== "success" || !Array.isArray(payload.data)) {
        throw Object.assign(new Error("Phản hồi danh sách tài khoản ngân hàng từ SePay không đúng định dạng API v2."), { status: 502 });
    }
    if (!payload.data.some((account) => isMatchingSePayBankAccount(account, accountNo, bankId, accountName))) {
        throw Object.assign(new Error("Tài khoản trong Cài đặt không khớp tài khoản ngân hàng đang hoạt động đã liên kết SePay (kiểm tra ngân hàng, số tài khoản và tên chủ tài khoản)."), { status: 409 });
    }
    receivingAccountCache.set(cacheKey, Date.now() + SEPAY_ACCOUNT_CACHE_TTL_MS);
}
function createSePayPaymentCode() {
    // Mã ngắn, duy nhất cho từng hóa đơn; không chứa dữ liệu cá nhân của hội viên.
    return "GYM" + (0, node_crypto_1.randomBytes)(6).toString("hex").toUpperCase();
}
// VietinBank qua SePay yêu cầu nội dung chuyển khoản bắt đầu bằng SEVQR.
// Mã GYM vẫn giữ nguyên trong DB để đối soát chính xác theo từng hóa đơn.
function formatSePayTransferContent(paymentCode, useSevqrPrefix = true) {
    const code = paymentCode.trim().replace(/^SEVQR\s+/i, "");
    return useSevqrPrefix ? `SEVQR ${code}` : code;
}
/** Mã nội dung của QR frontend cũ: "THANH TOAN " + 8 ký tự cuối paymentId. */
function getLegacySePayPaymentCode(paymentId) {
    return `THANH TOAN ${paymentId.slice(-8).toUpperCase()}`;
}
function getPaymentCode(note) {
    return note?.match(/(?:^|\|)SEPAY_CODE:([A-Z0-9]+)/i)?.[1]?.toUpperCase() ?? null;
}
function matchesSePayTransaction(transaction, code, amount, accountNo, createdAt, expiresAt) {
    const content = String(transaction.transaction_content ?? "").toUpperCase();
    const paymentCode = String(transaction.code ?? "").toUpperCase();
    const transactionTime = parseSePayTransactionDate(transaction.transaction_date);
    return transaction.transfer_type === "in"
        && Number(transaction.amount_in) === Math.round(amount)
        && digits(String(transaction.account_number ?? "")) === digits(accountNo)
        // API v2 tìm q trên cả transaction_content và code; một số luồng ngân hàng
        // trả mã ở trường code thay vì ghép vào transaction_content.
        && (content.includes(code.toUpperCase()) || paymentCode === code.toUpperCase() || paymentCode.includes(code.toUpperCase()))
        && Number.isFinite(transactionTime.getTime())
        && transactionTime.getTime() >= createdAt.getTime() - 2 * 60 * 1000
        // Cho phép đối soát sau khi QR hết hạn nếu tiền thực tế đã vào trong hạn.
        // Không tự động nhận giao dịch đến sau thời điểm hết hạn.
        && (!expiresAt || transactionTime.getTime() <= expiresAt.getTime());
}
function isPotentialSePayManualReviewCandidate(transaction, amount, accountNo, createdAt, expiresAt) {
    const transactionTime = parseSePayTransactionDate(transaction.transaction_date);
    // Manual review may need to inspect a transfer made shortly before an invoice
    // was created (for example, the member paid using an earlier QR). This is
    // deliberately broader than exact matching and can NEVER mark a payment PAID.
    const reviewWindowStart = createdAt.getTime() - 24 * 60 * 60 * 1000;
    return transaction.transfer_type === "in"
        && Number(transaction.amount_in) === Math.round(amount)
        && digits(String(transaction.account_number ?? "")) === digits(accountNo)
        && Number.isFinite(transactionTime.getTime())
        && transactionTime.getTime() >= reviewWindowStart
        && (!expiresAt || transactionTime.getTime() <= expiresAt.getTime());
}
/** SePay mặc định trả giờ Việt Nam không kèm offset; timestamp_format=iso8601 trả offset +07:00. */
function parseSePayTransactionDate(value) {
    const raw = String(value ?? "").trim();
    if (!raw)
        return new Date(Number.NaN);
    const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso);
    return new Date(hasTimezone ? iso : iso + "+07:00");
}
function sePayLocalDateTime(value) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(value);
    const part = (type) => parts.find((item) => item.type === type)?.value ?? "00";
    return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}
async function fetchSePayTransactions(url) {
    const transactions = [];
    let page = 1;
    while (true) {
        const pageUrl = new URL(url);
        pageUrl.searchParams.set("page", String(page));
        const response = await sePayFetch(pageUrl);
        if (!response.ok) {
            const status = response.status;
            const message = status === 401
                ? "SePay từ chối API Token. Kiểm tra Token Production trong cấu hình Backend."
                : status === 429
                    ? "SePay đang giới hạn số lần gọi API. Hệ thống đã tạm dừng gọi lại để tránh tiếp tục vượt giới hạn; vui lòng đợi rồi thử lại."
                    : "Không thể truy vấn giao dịch từ SePay (HTTP " + status + ").";
            throw Object.assign(new Error(message), { status: status === 401 ? 503 : 502 });
        }
        const payload = await response.json();
        if (payload.status !== "success" || !Array.isArray(payload.data)) {
            throw Object.assign(new Error("Phản hồi SePay không đúng định dạng API v2."), { status: 502 });
        }
        transactions.push(...payload.data);
        if (payload.meta?.pagination?.has_more !== true)
            break;
        page += 1;
        if (page > 20) {
            throw Object.assign(new Error("SePay trả về quá nhiều trang khi tra cứu giao dịch; cần kiểm tra thủ công."), { status: 502 });
        }
    }
    return transactions;
}
async function findIncomingTransaction(codes, amount, accountNo, createdAt, expiresAt) {
    if (!env_1.env.sepayApiToken) {
        throw Object.assign(new Error("Backend chưa cấu hình SEPAY_API_TOKEN."), { status: 503 });
    }
    const matchedTransactions = new Map();
    for (const code of [...new Set(codes.map((value) => value.trim()).filter(Boolean))]) {
        const url = new URL(env_1.env.sepayApiBaseUrl + "/transactions");
        url.searchParams.set("q", code);
        url.searchParams.set("transfer_type", "in");
        url.searchParams.set("per_page", "100");
        url.searchParams.set("page", "1");
        url.searchParams.set("transaction_date_sort", "asc");
        url.searchParams.set("timestamp_format", "iso8601");
        // q tìm trên reference_number, transaction_content và code.
        const transactions = await fetchSePayTransactions(url);
        for (const transaction of transactions) {
            if (matchesSePayTransaction(transaction, code, amount, accountNo, createdAt, expiresAt)) {
                matchedTransactions.set(transaction.id, transaction);
            }
        }
        if (matchedTransactions.size > 0)
            break;
    }
    if (matchedTransactions.size > 1) {
        throw Object.assign(new Error("Có nhiều giao dịch SePay khớp với hóa đơn. Cần nhân viên đối soát thủ công."), { status: 409 });
    }
    const exactMatch = matchedTransactions.values().next().value;
    if (exactMatch)
        return { transaction: exactMatch, manualReview: false };
    // q có thể không tìm thấy memo vì nội dung chuyển khoản thực tế bị ngân hàng
    // chuẩn hóa/cắt ngắn. Chỉ chẩn đoán; tuyệt đối không coi ứng viên thiếu mã là PAID.
    const reviewUrl = new URL(env_1.env.sepayApiBaseUrl + "/transactions");
    reviewUrl.searchParams.set("transfer_type", "in");
    reviewUrl.searchParams.set("amount_in_min", String(Math.round(amount)));
    reviewUrl.searchParams.set("amount_in_max", String(Math.round(amount)));
    reviewUrl.searchParams.set("transaction_date_from", sePayLocalDateTime(new Date(createdAt.getTime() - 24 * 60 * 60 * 1000)));
    const reviewEnd = expiresAt && expiresAt.getTime() < Date.now() ? expiresAt : new Date(Date.now() + 2 * 60 * 1000);
    reviewUrl.searchParams.set("transaction_date_to", sePayLocalDateTime(reviewEnd));
    reviewUrl.searchParams.set("per_page", "100");
    reviewUrl.searchParams.set("transaction_date_sort", "asc");
    reviewUrl.searchParams.set("timestamp_format", "iso8601");
    const candidates = await fetchSePayTransactions(reviewUrl);
    const uniqueCandidates = new Map(candidates
        .filter((transaction) => isPotentialSePayManualReviewCandidate(transaction, amount, accountNo, createdAt, expiresAt))
        .map((transaction) => [transaction.id, transaction]));
    if (uniqueCandidates.size > 0) {
        return { transaction: null, manualReview: true, candidateCount: uniqueCandidates.size };
    }
    return { transaction: null, manualReview: false };
}
async function reconcileSePayPaymentInternal(paymentId, branchIds, expectedSnapshot) {
    const payment = await prisma_1.prisma.payment.findFirst({
        where: { id: paymentId, branchId: { in: branchIds } },
        include: { membership: { include: { package: true } }, member: true },
    });
    if (!payment)
        throw Object.assign(new Error("Không tìm thấy giao dịch."), { status: 404 });
    if (payment.status === "PAID")
        return { status: "PAID", alreadyPaid: true, payment };
    if (payment.status !== "PENDING")
        return { status: payment.status, alreadyPaid: false };
    if (!isCurrentPendingBankTransferSnapshot(payment, expectedSnapshot)) {
        throw Object.assign(new Error("Giao dịch đã thay đổi trước khi bắt đầu đối soát. Vui lòng tải lại."), { status: 409 });
    }
    if (payment.method !== "BANK_TRANSFER") {
        throw Object.assign(new Error("Chỉ đối soát SePay cho giao dịch chuyển khoản."), { status: 400 });
    }
    const code = getPaymentCode(payment.note);
    // Hỗ trợ giao dịch đã tạo bằng frontend cũ: QR cũ mã hóa "THANH TOAN <8 ký tự cuối ID>"
    // trong khi note backend đã chứa SEPAY_CODE. Chỉ dùng mã cũ để tìm đúng giao dịch;
    // vẫn bắt buộc khớp chính xác số tiền, tài khoản nhận, chiều tiền vào và thời gian.
    const legacyCode = getLegacySePayPaymentCode(payment.id);
    // QR mới luôn dùng SEPAY_CODE. Chỉ thử mã QR cũ nếu tìm theo mã mới không có
    // kết quả; tránh gọi đồng thời cả hai truy vấn cho mọi hóa đơn.
    const searchCodes = [...new Set([code, legacyCode].filter((value) => Boolean(value)))];
    if (searchCodes.length === 0) {
        throw Object.assign(new Error("Giao dịch chưa có mã SePay để đối soát."), { status: 409 });
    }
    const settings = await prisma_1.prisma.gymSetting.findMany({
        where: { branchId: payment.branchId, name: { in: ["PAYMENT_BANK_ID", "PAYMENT_ACCOUNT_NO", "PAYMENT_ACCOUNT_NAME"] } },
        select: { name: true, value: true },
    });
    const settingMap = new Map(settings.map((item) => [item.name, item.value]));
    const accountNo = String(settingMap.get("PAYMENT_ACCOUNT_NO") ?? "").trim();
    const bankId = String(settingMap.get("PAYMENT_BANK_ID") ?? "").trim();
    const accountName = String(settingMap.get("PAYMENT_ACCOUNT_NAME") ?? "").trim();
    if (!accountNo || !bankId || !accountName)
        throw Object.assign(new Error("Chưa cấu hình đầy đủ ngân hàng, số tài khoản và tên chủ tài khoản nhận tiền."), { status: 503 });
    await assertSePayReceivingAccount(accountNo, bankId, accountName);
    // Không chặn đối soát chỉ vì người dùng bấm kiểm tra sau expiresAt:
    // giao dịch ngân hàng có thể đã vào tài khoản trước khi QR hết hạn.
    const reconciliation = await findIncomingTransaction(searchCodes, Number(payment.amount), accountNo, payment.createdAt, payment.expiresAt);
    const transaction = reconciliation.transaction;
    if (!transaction) {
        // SePay API có thể mất vài giây; kiểm tra lại trạng thái để không trả PENDING
        // nếu nhân viên đã hủy hóa đơn trong lúc request đang chờ SePay.
        const latest = await prisma_1.prisma.payment.findFirst({
            where: { id: payment.id, branchId: { in: branchIds } },
            include: { membership: { include: { package: true } }, member: true },
        });
        if (!latest)
            throw Object.assign(new Error("Không tìm thấy giao dịch."), { status: 404 });
        if (latest.status === "PAID")
            return { status: "PAID", alreadyPaid: true, payment: latest };
        if (latest.status !== "PENDING")
            return { status: latest.status, alreadyPaid: false };
        if (!isCurrentPendingBankTransferSnapshot(latest, payment)) {
            throw Object.assign(new Error("Giao dịch đã thay đổi trong lúc đối soát. Vui lòng tải lại và kiểm tra lại thanh toán."), { status: 409 });
        }
        if (payment.expiresAt && payment.expiresAt.getTime() <= Date.now() && !reconciliation.manualReview) {
            return { status: "EXPIRED", alreadyPaid: false };
        }
        return {
            status: "PENDING",
            alreadyPaid: false,
            ...(reconciliation.manualReview ? {
                manualReview: true,
                candidateCount: reconciliation.candidateCount,
                message: "SePay có giao dịch tiền vào cùng tài khoản và số tiền trong khoảng 24 giờ trước khi tạo hóa đơn, nhưng không khớp mã hoặc thời điểm tạo hóa đơn. Cần nhân viên kiểm tra chứng từ thủ công; hệ thống chưa xác nhận thanh toán.",
            } : {}),
        };
    }
    const result = await prisma_1.prisma.$transaction(async (tx) => {
        const current = await tx.payment.findFirst({
            where: { id: payment.id, branchId: { in: branchIds } },
            include: { membership: { include: { package: true } }, member: true },
        });
        if (!current)
            throw Object.assign(new Error("Giao dịch không còn tồn tại."), { status: 404 });
        if (current.status === "PAID")
            return { status: "PAID", alreadyPaid: true, payment: current };
        if (current.status !== "PENDING")
            return { status: current.status, alreadyPaid: false };
        if (!isCurrentPendingBankTransferSnapshot(current, payment)) {
            throw Object.assign(new Error("Giao dịch đã thay đổi trong lúc đối soát. Vui lòng tải lại và kiểm tra lại thanh toán."), { status: 409 });
        }
        const transactionTime = parseSePayTransactionDate(transaction.transaction_date);
        if (current.expiresAt && transactionTime.getTime() > current.expiresAt.getTime()) {
            return { status: "EXPIRED", alreadyPaid: false };
        }
        if (current.note?.startsWith("RENEWAL:")) {
            const membership = current.membership;
            if (!membership ||
                current.membershipId !== membership.id ||
                !current.note.startsWith(`RENEWAL:${membership.id}|`) ||
                membership.memberId !== current.memberId ||
                current.member.branchId !== current.branchId ||
                membership.package.branchId !== current.branchId ||
                Number(current.amount) !== Number(membership.package.price)) {
                throw Object.assign(new Error("Giao dịch gia hạn không khớp hội viên, gói tập, cơ sở hoặc số tiền; cần kiểm tra thủ công."), { status: 409 });
            }
            const otherPendingRenewals = await tx.payment.count({
                where: {
                    id: { not: current.id },
                    membershipId: membership.id,
                    memberId: current.memberId,
                    branchId: current.branchId,
                    status: "PENDING",
                    note: { startsWith: `RENEWAL:${membership.id}|` },
                },
            });
            if (otherPendingRenewals > 0) {
                throw Object.assign(new Error("Gói tập đang có hóa đơn gia hạn khác chờ thanh toán. Cần hủy hoặc đối soát hóa đơn trùng trước."), { status: 409 });
            }
        }
        const duplicate = await tx.payment.findFirst({
            where: {
                branchId: current.branchId,
                id: { not: current.id },
                note: { contains: "SEPAY_TX:" + transaction.id },
            },
            select: { id: true },
        });
        if (duplicate)
            throw Object.assign(new Error("Giao dịch SePay này đã được đối soát cho một hóa đơn khác."), { status: 409 });
        const metadata = "|SEPAY_TX:" + transaction.id + "|SEPAY_REF:" + String(transaction.reference_number ?? "");
        const claim = await tx.payment.updateMany({
            where: { id: current.id, status: "PENDING", note: current.note },
            data: { status: "PAID", paidAt: new Date(), note: (current.note ?? "") + metadata },
        });
        if (claim.count !== 1)
            throw Object.assign(new Error("Giao dịch vừa được xử lý ở một yêu cầu khác. Hãy tải lại."), { status: 409 });
        if ((0, membership_eligibility_1.isPendingPurchaseMembership)(current.membership)) {
            if (!(0, membership_eligibility_1.hasExactMembershipPayment)(Number(current.membership.price), Number(current.amount))) {
                throw Object.assign(new Error("Số tiền SePay không khớp toàn bộ giá gói tập. Không thể kích hoạt gói."), { status: 409 });
            }
            const now = new Date();
            const activated = await tx.membership.updateMany({
                where: {
                    id: current.membership.id,
                    memberId: current.memberId,
                    status: "CANCELLED",
                    note: "PAYMENT_PENDING",
                },
                data: {
                    status: current.membership.endDate < now ? "EXPIRED" : "ACTIVE",
                    note: "PAYMENT_CONFIRMED:" + current.id,
                    renewalReminderSentAt: null,
                },
            });
            if (activated.count !== 1) {
                throw Object.assign(new Error("Gói tập đã thay đổi trước khi xác nhận SePay. Vui lòng kiểm tra lại."), { status: 409 });
            }
        }
        // Nâng cấp qua chuyển khoản phải cập nhật gói cũ/mới trong cùng transaction
        // với việc ghi nhận tiền SePay; nếu không hóa đơn có thể PAID nhưng gói mới vẫn khóa.
        if (current.note?.startsWith("UPGRADE_PENDING:")) {
            if (!current.membership) {
                throw Object.assign(new Error("Giao dịch nâng cấp không liên kết gói đích; cần kiểm tra thủ công."), { status: 409 });
            }
            const upgradeLink = (0, upgrade_payment_1.parseUpgradePaymentNote)(current.note, current.membership.id);
            if (!upgradeLink) {
                throw Object.assign(new Error("Thông tin liên kết giao dịch nâng cấp không hợp lệ."), { status: 409 });
            }
            const previousMembership = await tx.membership.findFirst({
                where: {
                    id: upgradeLink.previousMembershipId,
                    memberId: current.memberId,
                    status: { in: ["ACTIVE", "EXPIRED"] },
                },
            });
            const targetMembership = current.membership;
            if (!previousMembership ||
                targetMembership.memberId !== current.memberId ||
                targetMembership.status !== "CANCELLED" ||
                targetMembership.note !== "UPGRADE_PENDING_FROM:" + previousMembership.id ||
                current.member.branchId !== current.branchId ||
                targetMembership.package.branchId !== current.branchId) {
                throw Object.assign(new Error("Giao dịch không còn khớp với hội viên hoặc gói nâng cấp. Cần kiểm tra thủ công."), { status: 409 });
            }
            if (!(0, upgrade_payment_1.matchesUpgradeAmount)(Number(current.amount), Number(previousMembership.price), Number(targetMembership.price))) {
                throw Object.assign(new Error("Số tiền SePay không khớp phần chênh lệch gói tập."), { status: 409 });
            }
            await tx.membership.update({ where: { id: previousMembership.id }, data: { status: "CANCELLED" } });
            await tx.membership.update({
                where: { id: targetMembership.id },
                data: {
                    status: targetMembership.endDate > new Date() ? "ACTIVE" : "EXPIRED",
                    note: "Nâng cấp được kích hoạt sau khi xác nhận thanh toán ngày " + new Date().toLocaleDateString("vi-VN"),
                    renewalReminderSentAt: null,
                },
            });
            await tx.payment.update({
                where: { id: current.id },
                data: {
                    note: "UPGRADE_COMPLETED:" + previousMembership.id + "|TARGET_MEMBERSHIP:" + targetMembership.id
                        + (code ? "|SEPAY_CODE:" + code : "") + metadata,
                },
            });
        }
        if (current.note?.startsWith("RENEWAL:") && current.membership) {
            const now = new Date();
            const baseDate = current.membership.endDate > now ? current.membership.endDate : now;
            const endDate = new Date(baseDate.getTime() + current.membership.package.durationDays * 86400000);
            await tx.membership.update({
                where: { id: current.membership.id },
                data: {
                    endDate,
                    status: "ACTIVE",
                    renewalReminderSentAt: now,
                    note: "Gia hạn tự động sau khi SePay xác nhận thanh toán ngày " + now.toLocaleDateString("vi-VN"),
                },
            });
            await tx.payment.update({
                where: { id: current.id },
                data: { note: "RENEWAL_COMPLETED:" + current.membership.id + (code ? "|SEPAY_CODE:" + code : "") + metadata },
            });
        }
        // Đọc lại trong transaction để route không cần truy vấn DB sau commit.
        const confirmedPayment = await tx.payment.findUniqueOrThrow({
            where: { id: current.id },
            include: { membership: { include: { package: true } }, member: true },
        });
        return { status: "PAID", alreadyPaid: false, payment: confirmedPayment, referenceNumber: transaction.reference_number };
    }, { isolationLevel: "Serializable" });
    return result;
}
async function reconcileSePayPayment(paymentId, branchIds) {
    const cacheKey = `${paymentId}:${[...branchIds].sort().join(",")}`;
    const now = Date.now();
    // Dọn các entry hết hạn theo batch để Map không giữ cache của hóa đơn cũ vô thời hạn.
    for (const [key, entry] of pendingReconciliationCache) {
        if (entry.expiresAt <= now)
            pendingReconciliationCache.delete(key);
    }
    const cached = pendingReconciliationCache.get(cacheKey);
    if (cached) {
        // Cache PENDING chỉ là cache tối ưu API SePay; trạng thái DB mới là nguồn sự thật.
        // Kiểm tra DB trước khi trả cache để không báo PENDING sau khi hóa đơn đã bị hủy.
        const current = await prisma_1.prisma.payment.findFirst({
            where: { id: paymentId, branchId: { in: branchIds } },
            select: { status: true, method: true, amount: true, note: true },
        });
        if (current && isCurrentPendingBankTransferSnapshot(current, cached.snapshot))
            return cached.result;
        pendingReconciliationCache.delete(cacheKey);
    }
    const inFlight = reconciliationInFlight.get(cacheKey);
    if (inFlight) {
        const result = await inFlight.promise;
        if (result.status === "PENDING") {
            // Request chờ in-flight phải xác minh lại DB vì hóa đơn có thể đã bị hủy
            // sau khi request đầu tiên đọc trạng thái nhưng trước khi Promise hoàn tất.
            const latest = await prisma_1.prisma.payment.findFirst({
                where: { id: paymentId, branchId: { in: branchIds } },
                include: { membership: { include: { package: true } }, member: true },
            });
            if (!latest)
                throw Object.assign(new Error("Không tìm thấy giao dịch."), { status: 404 });
            if (latest.status === "PAID")
                return { status: "PAID", alreadyPaid: true, payment: latest };
            if (latest.status !== "PENDING")
                return { status: latest.status, alreadyPaid: false };
            if (!isCurrentPendingBankTransferSnapshot(latest, inFlight.snapshot)) {
                throw Object.assign(new Error("Giao dịch đã thay đổi trong lúc yêu cầu đối soát khác đang chạy. Vui lòng tải lại."), { status: 409 });
            }
        }
        // Chỉ request đầu tiên thực hiện chuyển trạng thái mới ghi Activity Log.
        // Request đồng thời dùng chung kết quả nhưng không tạo bản ghi trùng.
        return result.status === "PAID" ? { ...result, alreadyPaid: true } : result;
    }
    const generation = reconciliationGeneration.get(paymentId) ?? 0;
    const initial = await prisma_1.prisma.payment.findFirst({
        where: { id: paymentId, branchId: { in: branchIds } },
        select: { method: true, amount: true, note: true },
    });
    if (!initial)
        throw Object.assign(new Error("Không tìm thấy giao dịch."), { status: 404 });
    const resultSnapshot = { method: initial.method, amount: initial.amount, note: initial.note };
    const task = reconcileSePayPaymentInternal(paymentId, branchIds, resultSnapshot).then(async (result) => {
        if (result.status === "PENDING") {
            // Xác minh lần cuối sau khi request SePay hoàn tất; generation ngăn task cũ
            // ghi lại cache sau khi một thao tác hủy/xóa vừa invalidate payment này.
            const latest = await prisma_1.prisma.payment.findFirst({
                where: { id: paymentId, branchId: { in: branchIds } },
                include: { membership: { include: { package: true } }, member: true },
            });
            if (!latest)
                throw Object.assign(new Error("Không tìm thấy giao dịch."), { status: 404 });
            if (latest.status === "PAID")
                return { status: "PAID", alreadyPaid: true, payment: latest };
            if (latest.status !== "PENDING")
                return { status: latest.status, alreadyPaid: false };
            if (!isCurrentPendingBankTransferSnapshot(latest, resultSnapshot)) {
                throw Object.assign(new Error("Giao dịch đã thay đổi trong lúc đối soát. Vui lòng tải lại và kiểm tra lại thanh toán."), { status: 409 });
            }
            if (shouldCachePendingReconciliation(result.status, generation, reconciliationGeneration.get(paymentId) ?? 0)) {
                pendingReconciliationCache.set(cacheKey, {
                    expiresAt: Date.now() + SEPAY_PENDING_CACHE_TTL_MS,
                    result,
                    snapshot: resultSnapshot,
                });
            }
        }
        else {
            pendingReconciliationCache.delete(cacheKey);
        }
        return result;
    }).finally(() => reconciliationInFlight.delete(cacheKey));
    reconciliationInFlight.set(cacheKey, { promise: task, snapshot: resultSnapshot });
    return task;
}
