-- Link each package consultation activity to its single assigned web-chat thread.
ALTER TABLE "SupportConversation" ADD COLUMN "crmActivityId" TEXT;
CREATE UNIQUE INDEX "SupportConversation_crmActivityId_key" ON "SupportConversation"("crmActivityId");
