-- Add independent delivery tracking for membership renewal reminders.
-- Preserve historical email reminder state to prevent duplicate emails after deployment.
ALTER TABLE "Member"
  ADD COLUMN "smsNotificationConsent" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Membership"
  ADD COLUMN "renewalEmailSentAt" TIMESTAMP(3),
  ADD COLUMN "renewalSmsSentAt" TIMESTAMP(3);

UPDATE "Membership"
SET "renewalEmailSentAt" = "renewalReminderSentAt"
WHERE "renewalReminderSentAt" IS NOT NULL;

CREATE INDEX "Membership_endDate_renewalEmailSentAt_renewalSmsSentAt_idx"
  ON "Membership"("endDate", "renewalEmailSentAt", "renewalSmsSentAt");

-- Keep original Lead attribution and link the converted member without deleting the Lead.
ALTER TABLE "Lead"
  ADD COLUMN "sourceDetail" TEXT,
  ADD COLUMN "sourceCampaign" TEXT,
  ADD COLUMN "convertedAt" TIMESTAMP(3),
  ADD COLUMN "convertedMemberId" TEXT;

CREATE UNIQUE INDEX "Lead_convertedMemberId_key" ON "Lead"("convertedMemberId");
CREATE INDEX "Lead_source_createdAt_idx" ON "Lead"("source", "createdAt");
CREATE INDEX "Lead_convertedAt_idx" ON "Lead"("convertedAt");

ALTER TABLE "Lead"
  ADD CONSTRAINT "Lead_convertedMemberId_fkey"
  FOREIGN KEY ("convertedMemberId") REFERENCES "Member"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
