-- Gym CRM: PT assignment/session workflows and CRM ownership/follow-up fields.
-- Apply only after a verified PostgreSQL + exercise-media backup.

CREATE TYPE "CrmPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
CREATE TYPE "TrainerAssignmentStatus" AS ENUM ('ACTIVE', 'ENDED', 'CANCELLED');
CREATE TYPE "TrainerSessionStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

ALTER TABLE "CrmActivity"
  ADD COLUMN "assignedToId" TEXT,
  ADD COLUMN "priority" "CrmPriority" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "outcome" TEXT,
  ADD COLUMN "nextAction" TEXT;

ALTER TABLE "WorkoutPlan"
  ADD COLUMN "trainerId" TEXT;

CREATE TABLE "TrainerAssignment" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "assignedById" TEXT,
  "status" "TrainerAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TrainerAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TrainerSession" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "trainerId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "assignmentId" TEXT,
  "workoutPlanId" TEXT,
  "createdById" TEXT,
  "title" TEXT NOT NULL,
  "note" TEXT,
  "scheduledStart" TIMESTAMP(3) NOT NULL,
  "scheduledEnd" TIMESTAMP(3) NOT NULL,
  "status" "TrainerSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TrainerSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CrmActivity_assignedToId_status_scheduledAt_idx"
  ON "CrmActivity"("assignedToId", "status", "scheduledAt");
CREATE INDEX "CrmActivity_priority_status_idx"
  ON "CrmActivity"("priority", "status");
CREATE INDEX "WorkoutPlan_trainerId_createdAt_idx"
  ON "WorkoutPlan"("trainerId", "createdAt");

CREATE INDEX "TrainerAssignment_branchId_status_idx"
  ON "TrainerAssignment"("branchId", "status");
CREATE INDEX "TrainerAssignment_trainerId_status_idx"
  ON "TrainerAssignment"("trainerId", "status");
CREATE INDEX "TrainerAssignment_memberId_status_startedAt_idx"
  ON "TrainerAssignment"("memberId", "status", "startedAt");
CREATE INDEX "TrainerAssignment_assignedById_idx"
  ON "TrainerAssignment"("assignedById");

CREATE INDEX "TrainerSession_branchId_scheduledStart_status_idx"
  ON "TrainerSession"("branchId", "scheduledStart", "status");
CREATE INDEX "TrainerSession_trainerId_scheduledStart_status_idx"
  ON "TrainerSession"("trainerId", "scheduledStart", "status");
CREATE INDEX "TrainerSession_memberId_scheduledStart_status_idx"
  ON "TrainerSession"("memberId", "scheduledStart", "status");
CREATE INDEX "TrainerSession_assignmentId_idx"
  ON "TrainerSession"("assignmentId");
CREATE INDEX "TrainerSession_workoutPlanId_idx"
  ON "TrainerSession"("workoutPlanId");

ALTER TABLE "CrmActivity"
  ADD CONSTRAINT "CrmActivity_assignedToId_fkey"
  FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "WorkoutPlan"
  ADD CONSTRAINT "WorkoutPlan_trainerId_fkey"
  FOREIGN KEY ("trainerId") REFERENCES "Trainer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TrainerAssignment"
  ADD CONSTRAINT "TrainerAssignment_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerAssignment_trainerId_fkey"
  FOREIGN KEY ("trainerId") REFERENCES "Trainer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerAssignment_memberId_fkey"
  FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerAssignment_assignedById_fkey"
  FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TrainerSession"
  ADD CONSTRAINT "TrainerSession_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerSession_trainerId_fkey"
  FOREIGN KEY ("trainerId") REFERENCES "Trainer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerSession_memberId_fkey"
  FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerSession_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "TrainerAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerSession_workoutPlanId_fkey"
  FOREIGN KEY ("workoutPlanId") REFERENCES "WorkoutPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "TrainerSession_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;