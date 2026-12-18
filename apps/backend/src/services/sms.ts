import { Buffer } from "node:buffer";
import { env } from "../config/env";
import { isVietnamPhone, normalizePhone } from "../validation/auth";

export function toVietnamE164(phone: string): string | null {
  const normalized = normalizePhone(phone);
  if (!isVietnamPhone(normalized)) return null;
  return "+84" + normalized.slice(1);
}

export function isSmsConfigured() {
  return Boolean(env.twilioAccountSid && env.twilioAuthToken && env.twilioFromNumber);
}

export async function sendMemberSms(phone: string | null | undefined, message: string) {
  const to = phone ? toVietnamE164(phone) : null;
  if (!to || !message.trim()) return false;
  if (!isSmsConfigured()) {
    console.warn("[sms] Twilio credentials or sender number are not configured; SMS skipped");
    return false;
  }

  const endpoint = "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(env.twilioAccountSid) + "/Messages.json";
  const authorization = Buffer.from(env.twilioAccountSid + ":" + env.twilioAuthToken).toString("base64");
  const body = new URLSearchParams({ To: to, From: env.twilioFromNumber, Body: message.trim() });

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
  } catch (error) {
    console.error("[sms] Twilio send failed", error);
    return false;
  }
}
