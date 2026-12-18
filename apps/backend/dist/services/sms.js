"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toVietnamE164 = toVietnamE164;
exports.isSmsConfigured = isSmsConfigured;
exports.sendMemberSms = sendMemberSms;
const node_buffer_1 = require("node:buffer");
const env_1 = require("../config/env");
const auth_1 = require("../validation/auth");
function toVietnamE164(phone) {
    const normalized = (0, auth_1.normalizePhone)(phone);
    if (!(0, auth_1.isVietnamPhone)(normalized))
        return null;
    return "+84" + normalized.slice(1);
}
function isSmsConfigured() {
    return Boolean(env_1.env.twilioAccountSid && env_1.env.twilioAuthToken && env_1.env.twilioFromNumber);
}
async function sendMemberSms(phone, message) {
    const to = phone ? toVietnamE164(phone) : null;
    if (!to || !message.trim())
        return false;
    if (!isSmsConfigured()) {
        console.warn("[sms] Twilio credentials or sender number are not configured; SMS skipped");
        return false;
    }
    const endpoint = "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(env_1.env.twilioAccountSid) + "/Messages.json";
    const authorization = node_buffer_1.Buffer.from(env_1.env.twilioAccountSid + ":" + env_1.env.twilioAuthToken).toString("base64");
    const body = new URLSearchParams({ To: to, From: env_1.env.twilioFromNumber, Body: message.trim() });
    try {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { Authorization: "Basic " + authorization, "Content-Type": "application/x-www-form-urlencoded" },
            body,
        });
        if (!response.ok) {
            console.error("[sms] Twilio send failed", response.status);
            return false;
        }
        return true;
    }
    catch (error) {
        console.error("[sms] Twilio send failed", error);
        return false;
    }
}
