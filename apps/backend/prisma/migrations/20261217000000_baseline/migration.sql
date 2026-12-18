CREATE EXTENSION IF NOT EXISTS vector;

--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Debian 16.15-1.pgdg12+2)
-- Dumped by pg_dump version 16.15 (Debian 16.15-1.pgdg12+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: AccountApprovalStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AccountApprovalStatus" AS ENUM (
    'PENDING',
    'ACTIVE',
    'REJECTED'
);


--
-- Name: CheckInMethod; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CheckInMethod" AS ENUM (
    'QR_CODE',
    'FRONT_DESK'
);


--
-- Name: CheckInStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CheckInStatus" AS ENUM (
    'VALID',
    'REJECTED'
);


--
-- Name: CrmActivityStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CrmActivityStatus" AS ENUM (
    'PENDING',
    'DONE'
);


--
-- Name: CrmActivityType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CrmActivityType" AS ENUM (
    'CALL',
    'MESSAGE',
    'CONSULTATION',
    'FOLLOW_UP',
    'APPOINTMENT',
    'NOTE'
);


--
-- Name: ExerciseMediaRightsStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ExerciseMediaRightsStatus" AS ENUM (
    'UNVERIFIED',
    'DECLARED',
    'VERIFIED',
    'REJECTED'
);


--
-- Name: ExerciseMediaSourceType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ExerciseMediaSourceType" AS ENUM (
    'UPLOAD',
    'EXTERNAL'
);


--
-- Name: ExerciseMediaType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ExerciseMediaType" AS ENUM (
    'IMAGE',
    'VIDEO'
);


--
-- Name: LeadStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."LeadStatus" AS ENUM (
    'NEW',
    'POTENTIAL',
    'CONVERTED',
    'UNQUALIFIED'
);


--
-- Name: MemberStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."MemberStatus" AS ENUM (
    'ACTIVE',
    'INACTIVE',
    'BLOCKED'
);


--
-- Name: MembershipStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."MembershipStatus" AS ENUM (
    'ACTIVE',
    'EXPIRED',
    'CANCELLED'
);


--
-- Name: PackageStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PackageStatus" AS ENUM (
    'ACTIVE',
    'INACTIVE'
);


--
-- Name: PaymentMethod; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentMethod" AS ENUM (
    'CASH',
    'BANK_TRANSFER',
    'CARD'
);


--
-- Name: PaymentStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."PaymentStatus" AS ENUM (
    'PAID',
    'PENDING',
    'CANCELLED'
);


--
-- Name: UserRole; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."UserRole" AS ENUM (
    'SUPER_ADMIN',
    'BRANCH_MANAGER',
    'STAFF',
    'MEMBER'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: AuditLog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AuditLog" (
    id text NOT NULL,
    "branchId" text,
    "actorUserId" text,
    action text NOT NULL,
    entity text NOT NULL,
    "entityId" text,
    "targetName" text,
    details text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Branch; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Branch" (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    address text,
    phone text,
    email text,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: CheckIn; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CheckIn" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "memberId" text NOT NULL,
    "checkedInAt" timestamp(3) without time zone NOT NULL,
    method public."CheckInMethod" NOT NULL,
    status public."CheckInStatus" DEFAULT 'VALID'::public."CheckInStatus" NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: CrmActivity; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CrmActivity" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "memberId" text,
    "leadId" text,
    "createdById" text,
    type public."CrmActivityType" NOT NULL,
    note text,
    status public."CrmActivityStatus" DEFAULT 'PENDING'::public."CrmActivityStatus" NOT NULL,
    "scheduledAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Exercise; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Exercise" (
    id text NOT NULL,
    name text NOT NULL,
    muscle text NOT NULL,
    equipment text,
    level text NOT NULL,
    description text,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    instructions text,
    "safetyNotes" text
);


--
-- Name: ExerciseEmbedding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ExerciseEmbedding" (
    id text NOT NULL,
    "exerciseId" text NOT NULL,
    model text NOT NULL,
    "contentHash" text NOT NULL,
    embedding public.vector(1024) NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: ExerciseMedia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ExerciseMedia" (
    id text NOT NULL,
    "exerciseId" text NOT NULL,
    type public."ExerciseMediaType" NOT NULL,
    url text NOT NULL,
    "storageKey" text,
    "originalName" text,
    "mimeType" text,
    "fileSize" integer,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    attribution text,
    "licenseName" text,
    "licenseUrl" text,
    "rightsStatus" public."ExerciseMediaRightsStatus" DEFAULT 'UNVERIFIED'::public."ExerciseMediaRightsStatus" NOT NULL,
    "sourceName" text,
    "sourceType" public."ExerciseMediaSourceType" DEFAULT 'UPLOAD'::public."ExerciseMediaSourceType" NOT NULL,
    "sourceUrl" text,
    "uploadedById" text,
    "verifiedAt" timestamp(3) without time zone
);


--
-- Name: GymPackage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."GymPackage" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    "durationDays" integer NOT NULL,
    price numeric(12,2) NOT NULL,
    description text,
    status public."PackageStatus" DEFAULT 'ACTIVE'::public."PackageStatus" NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: GymSetting; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."GymSetting" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    name text NOT NULL,
    value text NOT NULL,
    "group" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Lead; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Lead" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "fullName" text NOT NULL,
    phone text NOT NULL,
    email text,
    source text,
    status public."LeadStatus" DEFAULT 'NEW'::public."LeadStatus" NOT NULL,
    "nextFollowUpAt" timestamp(3) without time zone,
    note text,
    "createdById" text,
    "updatedById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Member" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "memberCode" text NOT NULL,
    "fullName" text NOT NULL,
    phone text NOT NULL,
    email text,
    "dateOfBirth" timestamp(3) without time zone,
    address text,
    status public."MemberStatus" DEFAULT 'ACTIVE'::public."MemberStatus" NOT NULL,
    "joinedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "qrCode" text NOT NULL,
    "lastInactivityReminderSentAt" timestamp(3) without time zone
);


--
-- Name: Membership; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Membership" (
    id text NOT NULL,
    "memberId" text NOT NULL,
    "packageId" text NOT NULL,
    "startDate" timestamp(3) without time zone NOT NULL,
    "endDate" timestamp(3) without time zone NOT NULL,
    price numeric(12,2) NOT NULL,
    status public."MembershipStatus" DEFAULT 'ACTIVE'::public."MembershipStatus" NOT NULL,
    note text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "renewalReminderSentAt" timestamp(3) without time zone
);


--
-- Name: Notification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Notification" (
    id text NOT NULL,
    "userId" text NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    entity text,
    "entityId" text,
    "isRead" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Payment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Payment" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "memberId" text NOT NULL,
    "membershipId" text,
    amount numeric(12,2) NOT NULL,
    method public."PaymentMethod" NOT NULL,
    status public."PaymentStatus" DEFAULT 'PENDING'::public."PaymentStatus" NOT NULL,
    "paidAt" timestamp(3) without time zone,
    note text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "expiresAt" timestamp(3) without time zone
);


--
-- Name: Session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Session" (
    id text NOT NULL,
    "tokenHash" text NOT NULL,
    "userId" text NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Trainer; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Trainer" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "fullName" text NOT NULL,
    email text,
    phone text NOT NULL,
    specialty text,
    bio text,
    "hourlyRate" numeric(12,2),
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: User; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."User" (
    id text NOT NULL,
    email text,
    phone text,
    "passwordHash" text NOT NULL,
    "fullName" text NOT NULL,
    role public."UserRole" DEFAULT 'STAFF'::public."UserRole" NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "approvalStatus" public."AccountApprovalStatus" DEFAULT 'ACTIVE'::public."AccountApprovalStatus" NOT NULL,
    "memberId" text
);


--
-- Name: UserBranch; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."UserBranch" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "branchId" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: WorkoutDay; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."WorkoutDay" (
    id text NOT NULL,
    "workoutPlanId" text NOT NULL,
    "dayNumber" integer NOT NULL,
    "dayName" text NOT NULL,
    title text NOT NULL,
    focus text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: WorkoutExercise; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."WorkoutExercise" (
    id text NOT NULL,
    "workoutDayId" text NOT NULL,
    "exerciseId" text NOT NULL,
    "sortOrder" integer NOT NULL,
    sets integer,
    reps integer,
    "durationMinutes" integer,
    "restSeconds" integer,
    note text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: WorkoutPlan; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."WorkoutPlan" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "memberId" text NOT NULL,
    "createdById" text,
    goal text NOT NULL,
    level text NOT NULL,
    "sessionsPerWeek" integer NOT NULL,
    "durationMinutes" integer NOT NULL,
    equipment text NOT NULL,
    preferences text,
    notes text,
    "aiModel" text NOT NULL,
    "aiResponseId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: AuditLog AuditLog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_pkey" PRIMARY KEY (id);


--
-- Name: Branch Branch_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Branch"
    ADD CONSTRAINT "Branch_pkey" PRIMARY KEY (id);


--
-- Name: CheckIn CheckIn_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CheckIn"
    ADD CONSTRAINT "CheckIn_pkey" PRIMARY KEY (id);


--
-- Name: CrmActivity CrmActivity_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CrmActivity"
    ADD CONSTRAINT "CrmActivity_pkey" PRIMARY KEY (id);


--
-- Name: ExerciseEmbedding ExerciseEmbedding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ExerciseEmbedding"
    ADD CONSTRAINT "ExerciseEmbedding_pkey" PRIMARY KEY (id);


--
-- Name: ExerciseMedia ExerciseMedia_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ExerciseMedia"
    ADD CONSTRAINT "ExerciseMedia_pkey" PRIMARY KEY (id);


--
-- Name: Exercise Exercise_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Exercise"
    ADD CONSTRAINT "Exercise_pkey" PRIMARY KEY (id);


--
-- Name: GymPackage GymPackage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."GymPackage"
    ADD CONSTRAINT "GymPackage_pkey" PRIMARY KEY (id);


--
-- Name: GymSetting GymSetting_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."GymSetting"
    ADD CONSTRAINT "GymSetting_pkey" PRIMARY KEY (id);


--
-- Name: Lead Lead_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_pkey" PRIMARY KEY (id);


--
-- Name: Member Member_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Member"
    ADD CONSTRAINT "Member_pkey" PRIMARY KEY (id);


--
-- Name: Membership Membership_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Membership"
    ADD CONSTRAINT "Membership_pkey" PRIMARY KEY (id);


--
-- Name: Notification Notification_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notification"
    ADD CONSTRAINT "Notification_pkey" PRIMARY KEY (id);


--
-- Name: Payment Payment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_pkey" PRIMARY KEY (id);


--
-- Name: Session Session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Session"
    ADD CONSTRAINT "Session_pkey" PRIMARY KEY (id);


--
-- Name: Trainer Trainer_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Trainer"
    ADD CONSTRAINT "Trainer_pkey" PRIMARY KEY (id);


--
-- Name: UserBranch UserBranch_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."UserBranch"
    ADD CONSTRAINT "UserBranch_pkey" PRIMARY KEY (id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: WorkoutDay WorkoutDay_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutDay"
    ADD CONSTRAINT "WorkoutDay_pkey" PRIMARY KEY (id);


--
-- Name: WorkoutExercise WorkoutExercise_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutExercise"
    ADD CONSTRAINT "WorkoutExercise_pkey" PRIMARY KEY (id);


--
-- Name: WorkoutPlan WorkoutPlan_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutPlan"
    ADD CONSTRAINT "WorkoutPlan_pkey" PRIMARY KEY (id);


--
-- Name: AuditLog_actorUserId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON public."AuditLog" USING btree ("actorUserId", "createdAt");


--
-- Name: AuditLog_branchId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AuditLog_branchId_createdAt_idx" ON public."AuditLog" USING btree ("branchId", "createdAt");


--
-- Name: AuditLog_entity_entityId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AuditLog_entity_entityId_idx" ON public."AuditLog" USING btree (entity, "entityId");


--
-- Name: Branch_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Branch_code_key" ON public."Branch" USING btree (code);


--
-- Name: Branch_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Branch_isActive_idx" ON public."Branch" USING btree ("isActive");


--
-- Name: CheckIn_branchId_checkedInAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CheckIn_branchId_checkedInAt_idx" ON public."CheckIn" USING btree ("branchId", "checkedInAt");


--
-- Name: CheckIn_memberId_checkedInAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CheckIn_memberId_checkedInAt_idx" ON public."CheckIn" USING btree ("memberId", "checkedInAt");


--
-- Name: CheckIn_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CheckIn_status_idx" ON public."CheckIn" USING btree (status);


--
-- Name: CrmActivity_branchId_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CrmActivity_branchId_status_idx" ON public."CrmActivity" USING btree ("branchId", status);


--
-- Name: CrmActivity_leadId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CrmActivity_leadId_idx" ON public."CrmActivity" USING btree ("leadId");


--
-- Name: CrmActivity_memberId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CrmActivity_memberId_idx" ON public."CrmActivity" USING btree ("memberId");


--
-- Name: CrmActivity_scheduledAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CrmActivity_scheduledAt_idx" ON public."CrmActivity" USING btree ("scheduledAt");


--
-- Name: ExerciseEmbedding_exerciseId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "ExerciseEmbedding_exerciseId_key" ON public."ExerciseEmbedding" USING btree ("exerciseId");


--
-- Name: ExerciseEmbedding_model_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ExerciseEmbedding_model_idx" ON public."ExerciseEmbedding" USING btree (model);


--
-- Name: ExerciseMedia_exerciseId_type_sortOrder_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ExerciseMedia_exerciseId_type_sortOrder_idx" ON public."ExerciseMedia" USING btree ("exerciseId", type, "sortOrder");


--
-- Name: ExerciseMedia_sourceType_rightsStatus_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ExerciseMedia_sourceType_rightsStatus_idx" ON public."ExerciseMedia" USING btree ("sourceType", "rightsStatus");


--
-- Name: ExerciseMedia_storageKey_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "ExerciseMedia_storageKey_key" ON public."ExerciseMedia" USING btree ("storageKey");


--
-- Name: ExerciseMedia_uploadedById_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ExerciseMedia_uploadedById_idx" ON public."ExerciseMedia" USING btree ("uploadedById");


--
-- Name: Exercise_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Exercise_isActive_idx" ON public."Exercise" USING btree ("isActive");


--
-- Name: Exercise_level_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Exercise_level_idx" ON public."Exercise" USING btree (level);


--
-- Name: Exercise_muscle_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Exercise_muscle_idx" ON public."Exercise" USING btree (muscle);


--
-- Name: GymPackage_branchId_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "GymPackage_branchId_code_key" ON public."GymPackage" USING btree ("branchId", code);


--
-- Name: GymPackage_branchId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "GymPackage_branchId_idx" ON public."GymPackage" USING btree ("branchId");


--
-- Name: GymPackage_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "GymPackage_status_idx" ON public."GymPackage" USING btree (status);


--
-- Name: GymSetting_branchId_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "GymSetting_branchId_group_idx" ON public."GymSetting" USING btree ("branchId", "group");


--
-- Name: GymSetting_branchId_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "GymSetting_branchId_name_key" ON public."GymSetting" USING btree ("branchId", name);


--
-- Name: Lead_branchId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Lead_branchId_idx" ON public."Lead" USING btree ("branchId");


--
-- Name: Lead_nextFollowUpAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Lead_nextFollowUpAt_idx" ON public."Lead" USING btree ("nextFollowUpAt");


--
-- Name: Lead_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Lead_status_idx" ON public."Lead" USING btree (status);


--
-- Name: Member_branchId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Member_branchId_idx" ON public."Member" USING btree ("branchId");


--
-- Name: Member_joinedAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Member_joinedAt_idx" ON public."Member" USING btree ("joinedAt");


--
-- Name: Member_memberCode_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Member_memberCode_key" ON public."Member" USING btree ("memberCode");


--
-- Name: Member_phone_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Member_phone_idx" ON public."Member" USING btree (phone);


--
-- Name: Member_qrCode_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Member_qrCode_key" ON public."Member" USING btree ("qrCode");


--
-- Name: Member_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Member_status_idx" ON public."Member" USING btree (status);


--
-- Name: Membership_endDate_renewalReminderSentAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Membership_endDate_renewalReminderSentAt_idx" ON public."Membership" USING btree ("endDate", "renewalReminderSentAt");


--
-- Name: Membership_memberId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Membership_memberId_idx" ON public."Membership" USING btree ("memberId");


--
-- Name: Membership_packageId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Membership_packageId_idx" ON public."Membership" USING btree ("packageId");


--
-- Name: Membership_startDate_endDate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Membership_startDate_endDate_idx" ON public."Membership" USING btree ("startDate", "endDate");


--
-- Name: Membership_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Membership_status_idx" ON public."Membership" USING btree (status);


--
-- Name: Notification_userId_isRead_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON public."Notification" USING btree ("userId", "isRead", "createdAt");


--
-- Name: Payment_branchId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Payment_branchId_idx" ON public."Payment" USING btree ("branchId");


--
-- Name: Payment_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Payment_createdAt_idx" ON public."Payment" USING btree ("createdAt");


--
-- Name: Payment_memberId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Payment_memberId_idx" ON public."Payment" USING btree ("memberId");


--
-- Name: Payment_membershipId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Payment_membershipId_idx" ON public."Payment" USING btree ("membershipId");


--
-- Name: Payment_status_expiresAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Payment_status_expiresAt_idx" ON public."Payment" USING btree (status, "expiresAt");


--
-- Name: Payment_status_paidAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Payment_status_paidAt_idx" ON public."Payment" USING btree (status, "paidAt");


--
-- Name: Session_expiresAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Session_expiresAt_idx" ON public."Session" USING btree ("expiresAt");


--
-- Name: Session_tokenHash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Session_tokenHash_key" ON public."Session" USING btree ("tokenHash");


--
-- Name: Session_userId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Session_userId_idx" ON public."Session" USING btree ("userId");


--
-- Name: Trainer_branchId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Trainer_branchId_idx" ON public."Trainer" USING btree ("branchId");


--
-- Name: Trainer_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Trainer_isActive_idx" ON public."Trainer" USING btree ("isActive");


--
-- Name: Trainer_specialty_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Trainer_specialty_idx" ON public."Trainer" USING btree (specialty);


--
-- Name: UserBranch_branchId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "UserBranch_branchId_idx" ON public."UserBranch" USING btree ("branchId");


--
-- Name: UserBranch_userId_branchId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "UserBranch_userId_branchId_key" ON public."UserBranch" USING btree ("userId", "branchId");


--
-- Name: UserBranch_userId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "UserBranch_userId_idx" ON public."UserBranch" USING btree ("userId");


--
-- Name: User_approvalStatus_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "User_approvalStatus_idx" ON public."User" USING btree ("approvalStatus");


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: User_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "User_isActive_idx" ON public."User" USING btree ("isActive");


--
-- Name: User_memberId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "User_memberId_key" ON public."User" USING btree ("memberId");


--
-- Name: User_phone_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "User_phone_key" ON public."User" USING btree (phone);


--
-- Name: User_role_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "User_role_idx" ON public."User" USING btree (role);


--
-- Name: WorkoutDay_workoutPlanId_dayNumber_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "WorkoutDay_workoutPlanId_dayNumber_idx" ON public."WorkoutDay" USING btree ("workoutPlanId", "dayNumber");


--
-- Name: WorkoutExercise_exerciseId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "WorkoutExercise_exerciseId_idx" ON public."WorkoutExercise" USING btree ("exerciseId");


--
-- Name: WorkoutExercise_workoutDayId_sortOrder_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "WorkoutExercise_workoutDayId_sortOrder_key" ON public."WorkoutExercise" USING btree ("workoutDayId", "sortOrder");


--
-- Name: WorkoutPlan_branchId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "WorkoutPlan_branchId_createdAt_idx" ON public."WorkoutPlan" USING btree ("branchId", "createdAt");


--
-- Name: WorkoutPlan_memberId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "WorkoutPlan_memberId_createdAt_idx" ON public."WorkoutPlan" USING btree ("memberId", "createdAt");


--
-- Name: AuditLog AuditLog_actorUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: AuditLog AuditLog_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CheckIn CheckIn_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CheckIn"
    ADD CONSTRAINT "CheckIn_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CheckIn CheckIn_memberId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CheckIn"
    ADD CONSTRAINT "CheckIn_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES public."Member"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CrmActivity CrmActivity_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CrmActivity"
    ADD CONSTRAINT "CrmActivity_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CrmActivity CrmActivity_createdById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CrmActivity"
    ADD CONSTRAINT "CrmActivity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CrmActivity CrmActivity_leadId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CrmActivity"
    ADD CONSTRAINT "CrmActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES public."Lead"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CrmActivity CrmActivity_memberId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CrmActivity"
    ADD CONSTRAINT "CrmActivity_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES public."Member"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ExerciseEmbedding ExerciseEmbedding_exerciseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ExerciseEmbedding"
    ADD CONSTRAINT "ExerciseEmbedding_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES public."Exercise"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ExerciseMedia ExerciseMedia_exerciseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ExerciseMedia"
    ADD CONSTRAINT "ExerciseMedia_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES public."Exercise"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ExerciseMedia ExerciseMedia_uploadedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ExerciseMedia"
    ADD CONSTRAINT "ExerciseMedia_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: GymPackage GymPackage_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."GymPackage"
    ADD CONSTRAINT "GymPackage_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: GymSetting GymSetting_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."GymSetting"
    ADD CONSTRAINT "GymSetting_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Lead Lead_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Lead Lead_createdById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Lead Lead_updatedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Member Member_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Member"
    ADD CONSTRAINT "Member_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Membership Membership_memberId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Membership"
    ADD CONSTRAINT "Membership_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES public."Member"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Membership Membership_packageId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Membership"
    ADD CONSTRAINT "Membership_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES public."GymPackage"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Notification Notification_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notification"
    ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Payment Payment_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Payment Payment_memberId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES public."Member"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Payment Payment_membershipId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES public."Membership"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Session Session_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Session"
    ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Trainer Trainer_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Trainer"
    ADD CONSTRAINT "Trainer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: UserBranch UserBranch_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."UserBranch"
    ADD CONSTRAINT "UserBranch_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: UserBranch UserBranch_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."UserBranch"
    ADD CONSTRAINT "UserBranch_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: User User_memberId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES public."Member"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: WorkoutDay WorkoutDay_workoutPlanId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutDay"
    ADD CONSTRAINT "WorkoutDay_workoutPlanId_fkey" FOREIGN KEY ("workoutPlanId") REFERENCES public."WorkoutPlan"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: WorkoutExercise WorkoutExercise_exerciseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutExercise"
    ADD CONSTRAINT "WorkoutExercise_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES public."Exercise"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: WorkoutExercise WorkoutExercise_workoutDayId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutExercise"
    ADD CONSTRAINT "WorkoutExercise_workoutDayId_fkey" FOREIGN KEY ("workoutDayId") REFERENCES public."WorkoutDay"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: WorkoutPlan WorkoutPlan_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutPlan"
    ADD CONSTRAINT "WorkoutPlan_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: WorkoutPlan WorkoutPlan_createdById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutPlan"
    ADD CONSTRAINT "WorkoutPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: WorkoutPlan WorkoutPlan_memberId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."WorkoutPlan"
    ADD CONSTRAINT "WorkoutPlan_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES public."Member"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

