--
-- PostgreSQL database dump
--

\restrict 8H7r3mgeh0QhtFuSDI4L5ChPRUkCwI4c8il0UmFhZP7z588MlDG9LJfg4JgksZe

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
-- Name: vector; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;


--
-- Name: EXTENSION vector; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION vector IS 'vector data type and ivfflat and hnsw access methods';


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
    'STAFF'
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
    "updatedAt" timestamp(3) without time zone NOT NULL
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
    status public."PaymentStatus" DEFAULT 'PAID'::public."PaymentStatus" NOT NULL,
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
    "approvalStatus" public."AccountApprovalStatus" DEFAULT 'ACTIVE'::public."AccountApprovalStatus" NOT NULL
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
-- Data for Name: AuditLog; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."AuditLog" (id, "branchId", "actorUserId", action, entity, "entityId", "targetName", details, "createdAt") FROM stdin;
cmu8mk8i2000bmn01azkkhwtu	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã tạo hội viên	member	cmu8mk8ek0006mn01a0je4l3o	Nguyễn Huy Nam	\N	2026-09-19 16:51:45.29
cmu8muk2r0003mz01rcpjz2sg	cmtn16z6f0000rrcditvvvvlp	cmtn16z6p0001rrcdkdc2fbrb	đã cập nhật hội viên	member	cmtqrwif50001t70tqcpepkq4	Trần Khánh Nam	\N	2026-09-19 16:59:46.851
cmu8o1gn30005po01sawbmryg	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã cập nhật hội viên	member	cmtqrwif50001t70tqcpepkq4	Trần Khánh Nam	\N	2026-09-19 17:33:08.607
cmu8pbcum0001td01uo06eyj2	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã ngừng hội viên	member	cmtqrwif50001t70tqcpepkq4	Trần Khánh Nam	\N	2026-09-19 18:08:49.87
cmu8pm1o60007ph01fxvm4ts6	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã tạo hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-19 18:17:08.598
cmu8ptri30003lr01jr4l47vt	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã cập nhật hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-19 18:23:08.667
cmu8pu4eu0007lr01n35e2vho	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã ngừng hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-19 18:23:25.398
cmu8q3b6f0003o401uf0jjoln	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã cập nhật hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-19 18:30:34.071
cmu8q5gn1000do40175n66hud	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã tạo hội viên	member	cmu8q5gmj0008o401059sy3w9	Trần Khánh Chi	\N	2026-09-19 18:32:14.462
cmuanqr7x0001lz01fer184zg	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã ngừng hội viên	member	cmu8q5gmj0008o401059sy3w9	Trần Khánh Chi	\N	2026-09-21 03:00:21.453
cmuanqufc0005lz01y3ao24i4	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã ngừng hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-21 03:00:25.608
cmuans2ge000blz01b3paup8g	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã cập nhật hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-21 03:01:22.67
cmub3jxn9000vlz01gih6c4ir	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã tạo kế hoạch tập luyện AI cho hội viên	workout	cmub3jxlz0001lz01of3wmukx	Trần Khánh Chi	Mục tiêu: Tăng cơ; 4 buổi/tuần; 60 phút/buổi.	2026-09-21 10:22:57.045
cmub3jxnz000zlz01t0n9j9rw	\N	cmtmxvqvr0000o71gjqynigy3	đã tạo system	system	\N	\N	\N	2026-09-21 10:22:57.071
cmub50hzf0003mm019528trvl	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã cập nhật hội viên	member	cmtqrwif50001t70tqcpepkq4	Trần Khánh Nam	\N	2026-09-21 11:03:49.515
cmub51zxf0009mm01c178pvzc	cmtn16z6f0000rrcditvvvvlp	cmtmxvqvr0000o71gjqynigy3	đã cập nhật hội viên	member	cmu8pm1l10002ph01m0dl7tx5	Trần Hạo Nam	\N	2026-09-21 11:04:59.427
\.


--
-- Data for Name: Branch; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Branch" (id, code, name, address, phone, email, "isActive", "createdAt", "updatedAt") FROM stdin;
cmtn16z6f0000rrcditvvvvlp	CN001	Chi nhánh chính	\N	\N	\N	t	2026-09-04 14:10:25.047	2026-09-10 03:42:58.689
\.


--
-- Data for Name: CheckIn; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CheckIn" (id, "branchId", "memberId", "checkedInAt", method, status, "createdAt") FROM stdin;
seed-checkin-1	cmtn16z6f0000rrcditvvvvlp	cmtn1p4mi0009tb4zv9y4qje5	2026-09-10 07:30:00	QR_CODE	VALID	2026-09-04 14:24:31.969
seed-checkin-2	cmtn16z6f0000rrcditvvvvlp	cmtn1p4mp000btb4zhwlih7u2	2026-09-10 08:15:00	QR_CODE	VALID	2026-09-04 14:24:31.977
cmu769pa00003ns01danf1j6a	cmtn16z6f0000rrcditvvvvlp	cmtr7vo6n0001p42ao7azx92j	2026-09-18 16:25:00	FRONT_DESK	VALID	2026-09-18 16:27:53.784
cmttzqepc0003ml016kzjqg53	cmtn16z6f0000rrcditvvvvlp	cmtqrwif50001t70tqcpepkq4	2026-09-09 06:50:00	FRONT_DESK	VALID	2026-09-09 11:03:55.632
\.


--
-- Data for Name: CrmActivity; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CrmActivity" (id, "branchId", "memberId", "leadId", "createdById", type, note, status, "scheduledAt", "createdAt", "updatedAt") FROM stdin;
seed-crm-1	cmtn16z6f0000rrcditvvvvlp	cmtn1p4mp000btb4zhwlih7u2	\N	cmtn16z6p0001rrcdkdc2fbrb	CALL	Nhắc gia hạn gói tập	PENDING	2026-09-11 08:15:00	2026-09-04 15:37:07.923	2026-09-10 03:42:59.094
seed-crm-2	cmtn16z6f0000rrcditvvvvlp	\N	seed-lead-1	cmtn16z6p0001rrcdkdc2fbrb	MESSAGE	Follow-up khách tiềm năng	DONE	2026-09-10 08:15:00	2026-09-04 15:37:07.931	2026-09-10 03:42:59.098
\.


--
-- Data for Name: Exercise; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Exercise" (id, name, muscle, equipment, level, description, "isActive", "createdAt", "updatedAt") FROM stdin;
cmtr2zqas0000qr2ajs5ghnm7	Gánh tạ đòn (Barbell Back Squat)	Cơ đùi trước, Cơ mông	Tạ đòn, Giá gánh tạ	Beginner	Đặt tạ lên vai sau, gập gối hạ thấp hông như ngồi ghế rồi đẩy người đứng dậy.	t	2026-09-07 10:11:50.884	2026-09-07 10:11:50.884
cmtr30wu30001qr2a4qnoyism	Kéo tạ đòn (Deadlift)	Cơ đùi sau, Cơ mông, Cơ lưng dưới	Tạ đòn, Bánh tạ	Intermediate	Cúi người siết cơ lưng và hông để kéo tạ từ sàn lên đến vị trí đứng thẳng.	t	2026-09-07 10:12:46.011	2026-09-07 10:12:46.011
cmtr320rh0002qr2avlblpw6x	Đẩy ngực ngang (Bench Press)	Cơ ngực, Cơ tay sau, Cơ vai trước	Tạ đòn, Ghế phẳng	Beginner	Nằm trên ghế, hạ tạ đòn chạm nhẹ ngực rồi dùng lực cơ ngực đẩy thẳng tạ lên.	t	2026-09-07 10:13:37.758	2026-09-07 10:13:37.758
cmtr32zlc0003qr2aheizvzp8	Đẩy vai (Overhead Shoulder Press)	Cơ vai, Cơ ngực trên, Cơ tay sau	Tạ đơn hoặc Tạ đòn	Intermediate	Giữ tạ ngang tầm vai rồi đẩy thẳng tạ qua đầu cho đến khi tay duỗi thẳng.	t	2026-09-07 10:14:22.896	2026-09-07 10:14:22.896
cmtr33mhr0004qr2atchxh71v	Kéo xô máy (Lat Pulldown)	Cơ lưng xô, Cơ tay trước	Máy kéo xô	Beginner	Ngồi vào máy, dùng lực cơ lưng kéo thanh xô xuống sát phần ngực trên.	t	2026-09-07 10:14:52.575	2026-09-07 10:14:52.575
cmtr34cs00005qr2a090yu74r	Cúi người kéo tạ (Dumbbell RDL)	Cơ đùi sau, Cơ mông	Tạ đơn	Intermediate	Giữ hai tạ đơn, đẩy hông ra sau và hạ tạ dọc theo chân để kéo giãn cơ đùi sau.	t	2026-09-07 10:15:26.641	2026-09-07 10:15:26.641
cmtr351230006qr2awgx42liz	Đẩy ngực trên (Incline Dumbbell Press)	Cơ ngực trên, Cơ vai trước	Tạ đơn, Ghế dốc	Intermediate	Nằm trên ghế nghiêng, đẩy hai tạ đơn từ mức ngực lên cao song song với nhau.	t	2026-09-07 10:15:58.108	2026-09-07 10:15:58.108
cmtr35v9w0007qr2az1sprd0e	Plank	Cơ core (Cơ bụng, Cơ lõi)	Thảm	Beginner	Chống hai cẳng tay xuống sàn, giữ toàn thân thẳng như một tấm gỗ trong thời gian cố định.	t	2026-09-07 10:16:37.268	2026-09-07 10:16:37.268
seed-ex-chest-supported-row	Chest Supported Row	Back / Biceps	Dumbbell / Bench	Beginner	\N	t	2026-09-09 12:09:58.46	2026-09-10 03:42:59.032
seed-ex-cable-chest-fly	Cable Chest Fly	Chest	Cable Machine	Beginner	\N	t	2026-09-09 12:09:58.462	2026-09-10 03:42:59.034
seed-ex-dumbbell-chest-press	Dumbbell Chest Press	Chest / Triceps	Dumbbell / Bench	Beginner	\N	t	2026-09-09 12:09:58.464	2026-09-10 03:42:59.036
seed-ex-machine-chest-press	Machine Chest Press	Chest / Triceps	Machine	Beginner	\N	t	2026-09-09 12:09:58.465	2026-09-10 03:42:59.038
seed-ex-cable-triceps-pushdown	Cable Triceps Pushdown	Triceps	Cable Machine	Beginner	\N	t	2026-09-09 12:09:58.467	2026-09-10 03:42:59.039
seed-ex-barbell-back-squat	Barbell Back Squat	Quadriceps / Glutes	Barbell	Beginner	\N	t	2026-09-09 12:09:58.44	2026-09-10 03:42:59.013
seed-ex-deadlift	Deadlift	Hamstrings / Glutes / Lower Back	Barbell	Intermediate	\N	t	2026-09-09 12:09:58.445	2026-09-10 03:42:59.016
seed-ex-bench-press	Bench Press	Chest / Triceps	Barbell	Beginner	\N	t	2026-09-04 15:37:07.911	2026-09-10 03:42:59.018
seed-ex-overhead-shoulder-press	Overhead Shoulder Press	Shoulders / Triceps	Dumbbell or Barbell	Intermediate	\N	t	2026-09-09 12:09:58.449	2026-09-10 03:42:59.019
seed-ex-lat-pulldown	Lat Pulldown	Back / Biceps	Cable Machine	Beginner	\N	t	2026-09-04 15:37:07.908	2026-09-10 03:42:59.021
seed-ex-dumbbell-rdl	Dumbbell RDL	Hamstrings / Glutes	Dumbbell	Intermediate	\N	t	2026-09-09 12:09:58.453	2026-09-10 03:42:59.024
seed-ex-incline-dumbbell-press	Incline Dumbbell Press	Upper Chest / Shoulders	Dumbbell / Bench	Intermediate	\N	t	2026-09-09 12:09:58.455	2026-09-10 03:42:59.026
seed-ex-plank	Plank	Core	Mat	Beginner	\N	t	2026-09-09 12:09:58.457	2026-09-10 03:42:59.028
seed-ex-seated-cable-row	Seated Cable Row	Back / Biceps	Cable Machine	Beginner	\N	t	2026-09-09 12:09:58.459	2026-09-10 03:42:59.03
seed-ex-dumbbell-biceps-curl	Dumbbell Biceps Curl	Biceps	Dumbbell	Beginner	\N	t	2026-09-09 12:09:58.469	2026-09-10 03:42:59.041
seed-ex-hammer-curl	Hammer Curl	Biceps / Forearms	Dumbbell	Beginner	\N	t	2026-09-09 12:09:58.47	2026-09-10 03:42:59.042
seed-ex-barbell-squat	Barbell Squat	Chân / Glutes	Barbell	Beginner	\N	t	2026-09-04 15:37:07.903	2026-09-09 11:28:40.381
seed-ex-glute-bridge	Glute Bridge	Glutes / Hamstrings	Mat	Beginner	\N	t	2026-09-09 12:09:58.488	2026-09-10 03:42:59.056
seed-ex-hip-thrust	Hip Thrust	Glutes / Hamstrings	Barbell / Bench	Intermediate	\N	t	2026-09-09 12:09:58.489	2026-09-10 03:42:59.058
seed-ex-step-up	Step Up	Quadriceps / Glutes	Bench	Beginner	\N	t	2026-09-09 12:09:58.491	2026-09-10 03:42:59.059
seed-ex-walking-lunge	Walking Lunge	Quadriceps / Glutes	Dumbbell	Beginner	\N	t	2026-09-09 12:09:58.492	2026-09-10 03:42:59.061
seed-ex-goblet-squat	Goblet Squat	Quadriceps / Glutes	Dumbbell	Beginner	\N	t	2026-09-09 12:09:58.494	2026-09-10 03:42:59.062
seed-ex-leg-press	Leg Press	Quadriceps / Glutes	Machine	Beginner	\N	t	2026-09-09 12:09:58.496	2026-09-10 03:42:59.064
seed-ex-bulgarian-split-squat	Bulgarian Split Squat	Quadriceps / Glutes	Dumbbell	Intermediate	\N	t	2026-09-09 12:09:58.498	2026-09-10 03:42:59.065
seed-ex-push-up	Push Up	Chest / Triceps	Bodyweight	Beginner	\N	t	2026-09-09 12:09:58.5	2026-09-10 03:42:59.067
seed-ex-assisted-pull-up	Assisted Pull Up	Back / Biceps	Machine	Beginner	\N	t	2026-09-09 12:09:58.502	2026-09-10 03:42:59.068
seed-ex-pull-up	Pull Up	Back / Biceps	Bodyweight	Intermediate	\N	t	2026-09-09 12:09:58.503	2026-09-10 03:42:59.07
seed-ex-cable-wood-chop	Cable Wood Chop	Core / Obliques	Cable Machine	Beginner	\N	t	2026-09-09 12:09:58.505	2026-09-10 03:42:59.071
seed-ex-dead-bug	Dead Bug	Core	Mat	Beginner	\N	t	2026-09-09 12:09:58.507	2026-09-10 03:42:59.073
seed-ex-bird-dog	Bird Dog	Core / Back	Bodyweight	Beginner	\N	t	2026-09-09 12:09:58.51	2026-09-10 03:42:59.074
seed-ex-mountain-climber	Mountain Climber	Core / Cardio	Bodyweight	Beginner	\N	t	2026-09-09 12:09:58.514	2026-09-10 03:42:59.077
seed-ex-stationary-bike	Stationary Bike	Cardio / Legs	Bike	Beginner	\N	t	2026-09-09 12:09:58.518	2026-09-10 03:42:59.078
seed-ex-treadmill-walk	Treadmill Walk	Cardio / Legs	Treadmill	Beginner	\N	t	2026-09-09 12:09:58.522	2026-09-10 03:42:59.08
seed-ex-rowing-machine	Rowing Machine	Cardio / Back	Rowing Machine	Beginner	\N	t	2026-09-09 12:09:58.525	2026-09-10 03:42:59.082
seed-ex-kettlebell-swing	Kettlebell Swing	Glutes / Hamstrings / Cardio	Kettlebell	Intermediate	\N	t	2026-09-09 12:09:58.528	2026-09-10 03:42:59.084
seed-ex-good-morning	Good Morning	Hamstrings / Lower Back	Barbell	Intermediate	\N	t	2026-09-09 12:09:58.53	2026-09-10 03:42:59.085
seed-ex-upright-row	Upright Row	Shoulders / Traps	Barbell	Intermediate	\N	t	2026-09-09 12:09:58.533	2026-09-10 03:42:59.087
seed-ex-deep-squat	Deep Squat	Quadriceps / Glutes	Bodyweight	Intermediate	\N	t	2026-09-09 12:09:58.535	2026-09-10 03:42:59.089
seed-ex-face-pull	Face Pull	Rear Delts / Upper Back	Cable Machine	Beginner	\N	t	2026-09-09 12:09:58.472	2026-09-10 03:42:59.044
seed-ex-reverse-fly	Reverse Fly	Rear Delts / Upper Back	Dumbbell	Beginner	\N	t	2026-09-09 12:09:58.477	2026-09-10 03:42:59.046
seed-ex-cable-lateral-raise	Cable Lateral Raise	Shoulders	Cable Machine	Beginner	\N	t	2026-09-09 12:09:58.479	2026-09-10 03:42:59.047
seed-ex-lateral-raise	Lateral Raise	Shoulders	Dumbbell	Beginner	\N	t	2026-09-09 12:09:58.481	2026-09-10 03:42:59.049
seed-ex-leg-extension	Leg Extension	Quadriceps	Machine	Beginner	\N	t	2026-09-09 12:09:58.483	2026-09-10 03:42:59.051
seed-ex-seated-leg-curl	Seated Leg Curl	Hamstrings	Machine	Beginner	\N	t	2026-09-09 12:09:58.484	2026-09-10 03:42:59.053
seed-ex-standing-calf-raise	Standing Calf Raise	Calves	Machine	Beginner	\N	t	2026-09-09 12:09:58.486	2026-09-10 03:42:59.054
\.


--
-- Data for Name: ExerciseEmbedding; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."ExerciseEmbedding" (id, "exerciseId", model, "contentHash", embedding, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: GymPackage; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."GymPackage" (id, "branchId", code, name, "durationDays", price, description, status, "createdAt", "updatedAt") FROM stdin;
cmtn4qe1b0005t70tcjl81m6y	cmtn16z6f0000rrcditvvvvlp	PKG-0003	Gói 6 tháng	180	2500000.00	\N	ACTIVE	2026-09-04 15:49:29.614	2026-09-04 15:49:43.853
cmtn4r91g0007t70tgzbv28pz	cmtn16z6f0000rrcditvvvvlp	PKG-0004	Gói 1 năm	360	5000000.00	\N	ACTIVE	2026-09-04 15:50:09.796	2026-09-04 15:50:09.796
cmtn1p4m40005tb4z4p5zo2pt	cmtn16z6f0000rrcditvvvvlp	PKG-1M	Gói 1 tháng	30	500000.00	\N	ACTIVE	2026-09-04 14:24:31.9	2026-09-10 03:42:58.706
cmtn1p4me0007tb4zgun5vtue	cmtn16z6f0000rrcditvvvvlp	PKG-3M	Gói 3 tháng	90	1300000.00	\N	ACTIVE	2026-09-04 14:24:31.91	2026-09-10 03:42:58.71
cmu6orqwi0001nl01x6vfv0ph	cmtn16z6f0000rrcditvvvvlp	PKG-0005	Double month	60	700000.00	\N	INACTIVE	2026-09-18 08:18:02.61	2026-09-19 12:50:08.738
cmu8dwqpx0003q401hh0zev19	cmtn16z6f0000rrcditvvvvlp	PKG-0006	Happy Sale	30	275000.00	\N	ACTIVE	2026-09-19 12:49:32.229	2026-09-19 12:50:14.135
\.


--
-- Data for Name: GymSetting; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."GymSetting" (id, "branchId", name, value, "group", "createdAt", "updatedAt") FROM stdin;
cmtn4ahqh000kifp8vmc3c6dc	cmtn16z6f0000rrcditvvvvlp	Tên phòng Gym	Chi nhánh chính	Phòng Gym	2026-09-04 15:37:07.914	2026-09-10 03:42:59.09
cmtn4ahqo000mifp8bwh38vqm	cmtn16z6f0000rrcditvvvvlp	Múi giờ	Asia/Ho_Chi_Minh	Hệ thống	2026-09-04 15:37:07.92	2026-09-10 03:42:59.092
\.


--
-- Data for Name: Lead; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Lead" (id, "branchId", "fullName", phone, email, source, status, "nextFollowUpAt", note, "createdById", "updatedById", "createdAt", "updatedAt") FROM stdin;
cmu8egppj0001nx0147yk1fgh	cmtn16z6f0000rrcditvvvvlp	Nguyễn Thị Hảo	0388532438	hao1505@gmail.com	Facebook	NEW	2026-09-19 13:05:00	Lead mới	cmtn16z6p0001rrcdkdc2fbrb	cmtn16z6p0001rrcdkdc2fbrb	2026-09-19 13:05:04.039	2026-09-19 13:05:04.039
cmtr299q9000et70trsjph4vt	cmtn16z6f0000rrcditvvvvlp	Nguyễn Thị Huyền Diệu	0989742508	\N	Facebook	NEW	\N	\N	cmtr26uc80008t70tzmxz29es	cmtr26uc80008t70tzmxz29es	2026-09-07 09:51:16.353	2026-09-07 09:51:16.353
seed-lead-1	cmtn16z6f0000rrcditvvvvlp	Đỗ Minh Đức	0901111222	\N	Facebook	POTENTIAL	2026-09-10 08:15:00	\N	cmtn16z6p0001rrcdkdc2fbrb	cmtn16z6p0001rrcdkdc2fbrb	2026-09-04 14:24:32.317	2026-09-10 03:42:59.009
seed-lead-2	cmtn16z6f0000rrcditvvvvlp	Nguyễn Thu Hà	0912222333	\N	Website	NEW	2026-09-09 08:15:00	\N	cmtn16z6p0001rrcdkdc2fbrb	cmtn16z6p0001rrcdkdc2fbrb	2026-09-04 14:24:32.326	2026-09-10 03:42:59.1
\.


--
-- Data for Name: Member; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Member" (id, "branchId", "memberCode", "fullName", phone, email, "dateOfBirth", address, status, "joinedAt", "createdAt", "updatedAt", "qrCode", "lastInactivityReminderSentAt") FROM stdin;
cmtr7vo6n0001p42ao7azx92j	cmtn16z6f0000rrcditvvvvlp	MB-00005	Nguyễn Mậu Minh	0922122222	mauminh@gmail.com	\N	\N	ACTIVE	2026-09-07 12:28:39.598	2026-09-07 12:28:39.598	2026-09-19 12:33:38.597	GYM-1b2e48fb-a782-4f9d-a495-6e209dbfdc90	\N
cmu8dywka0006q401u5mxilsr	cmtn16z6f0000rrcditvvvvlp	MB-00007	Lê Vũ Hải	3312144112	marco@gmail.com	2026-09-08 00:00:00	Bat Trang, Ha Noi	ACTIVE	2026-09-19 12:51:13.115	2026-09-19 12:51:13.115	2026-09-21 10:19:21.839	GYM-c9b0d708-d8e3-4b73-a5d2-c5849962a3fa	2026-09-21 10:19:20.922
cmu8mk8ek0006mn01a0je4l3o	cmtn16z6f0000rrcditvvvvlp	MB-00008	Nguyễn Huy Nam	0931184922	hnam3011@gmail.com	2003-10-30 00:00:00	Phù Chẩn, Từ Sơn	ACTIVE	2026-09-19 16:51:45.164	2026-09-19 16:51:45.164	2026-09-21 10:19:22.179	cmu8mk8ek0007mn01zxb0ikti	2026-09-21 10:19:20.922
cmu8q5gmj0008o401059sy3w9	cmtn16z6f0000rrcditvvvvlp	MB-00010	Trần Khánh Chi	0313495124	delivered@resend.dev	1999-12-26 00:00:00	Bat Trang, Ha Noi	INACTIVE	2026-09-19 18:32:14.443	2026-09-19 18:32:14.443	2026-09-21 03:00:21.354	cmu8q5gmj0009o401ws9vr219	2026-09-21 02:28:52.899
cmtn1p4mi0009tb4zv9y4qje5	cmtn16z6f0000rrcditvvvvlp	HV0001	Nguyễn Văn An	0901234567	\N	\N	\N	ACTIVE	2026-09-04 14:24:31.915	2026-09-04 14:24:31.915	2026-09-10 03:42:58.713	GYM-176aaeb1-4272-47e0-9be8-cc10bcbbfdd1	\N
cmtn1p4mp000btb4zhwlih7u2	cmtn16z6f0000rrcditvvvvlp	HV0002	Trần Minh Anh	0912345678	\N	\N	\N	ACTIVE	2026-09-04 14:24:31.921	2026-09-04 14:24:31.921	2026-09-10 03:42:58.717	GYM-4c73b637-0c85-4d22-8141-6c7b534f49a2	\N
cmtn1p4mu000dtb4zqbtbmrtp	cmtn16z6f0000rrcditvvvvlp	HV0003	Phạm Ngọc Mai	0977777777	mai0201@gmail.com	\N	\N	INACTIVE	2026-09-04 14:24:31.927	2026-09-04 14:24:31.927	2026-09-18 08:04:06.795	GYM-479eba38-abca-40e2-b091-f9472838c60b	\N
cmu2vdjy10001p8013fvyel2u	cmtn16z6f0000rrcditvvvvlp	MB-00006	Minh	0221200201	minh12@gmail.com	\N	\N	INACTIVE	2026-09-15 16:11:53.017	2026-09-15 16:11:53.017	2026-09-18 08:07:10.825	GYM-918200c6-02b5-4579-8489-5364e6f81a9d	\N
cmtqrwif50001t70tqcpepkq4	cmtn16z6f0000rrcditvvvvlp	MB-00004	Trần Khánh Nam	0377433503	tkn2706@gmail.com	2003-06-27 00:00:00	Bat Trang, Ha Noi	ACTIVE	2026-09-07 05:01:24.929	2026-09-07 05:01:24.929	2026-09-21 11:04:50.252	GYM-a00b84f0-ebcb-4f84-b85c-b14098694925	2026-09-21 11:04:48.584
cmu8pm1l10002ph01m0dl7tx5	cmtn16z6f0000rrcditvvvvlp	MB-00009	Trần Hạo Nam	0366532749	trknam.coder@gmail.com	2002-01-20 00:00:00	Bat Trang, Ha Noi	ACTIVE	2026-09-19 18:17:08.485	2026-09-19 18:17:08.485	2026-09-21 11:04:59.392	cmu8pm1l10003ph01an4hydpe	2026-09-21 10:19:20.922
\.


--
-- Data for Name: Membership; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Membership" (id, "memberId", "packageId", "startDate", "endDate", price, status, note, "createdAt", "updatedAt", "renewalReminderSentAt") FROM stdin;
cmtr7vo7i0003p42a27b2m4pd	cmtr7vo6n0001p42ao7azx92j	cmtn4r91g0007t70tgzbv28pz	2026-09-07 12:28:39.627	2027-09-02 12:28:39.627	5000000.00	ACTIVE	\N	2026-09-07 12:28:39.63	2026-09-07 12:28:39.63	\N
seed-membership-1	cmtn1p4mi0009tb4zv9y4qje5	cmtn1p4m40005tb4z4p5zo2pt	2026-08-31 03:42:58.721	2026-09-30 03:42:58.721	500000.00	ACTIVE	\N	2026-09-04 14:24:31.933	2026-09-10 03:42:58.723	\N
seed-membership-2	cmtn1p4mp000btb4zhwlih7u2	cmtn1p4me0007tb4zgun5vtue	2026-07-02 03:42:58.721	2026-09-30 03:42:58.721	1300000.00	ACTIVE	\N	2026-09-04 14:24:31.944	2026-09-10 03:42:58.728	\N
seed-membership-3	cmtn1p4mu000dtb4zqbtbmrtp	cmtn1p4m40005tb4z4p5zo2pt	2026-06-12 00:00:00	2026-08-31 00:00:00	500000.00	EXPIRED	\N	2026-09-04 14:24:31.949	2026-09-18 08:04:01.498	\N
cmu2vdjyf0003p801wh9v9qmp	cmu2vdjy10001p8013fvyel2u	cmtn1p4m40005tb4z4p5zo2pt	2026-09-01 00:00:00	2026-10-01 00:00:00	500000.00	ACTIVE	\N	2026-09-15 16:11:53.031	2026-09-18 14:47:55.687	\N
cmu8dywkg0009q40165mj6bqf	cmu8dywka0006q401u5mxilsr	cmu8dwqpx0003q401hh0zev19	2026-09-19 00:00:00	2026-10-19 00:00:00	275000.00	ACTIVE	\N	2026-09-19 12:51:13.121	2026-09-19 12:51:29.726	\N
cmu8mk8es0009mn016m4a7lmm	cmu8mk8ek0006mn01a0je4l3o	cmtn1p4me0007tb4zgun5vtue	2026-09-19 16:51:45.171	2026-12-18 16:51:45.171	1300000.00	ACTIVE	\N	2026-09-19 16:51:45.172	2026-09-19 16:51:45.172	\N
cmtqrwifg0003t70thjhfqjzk	cmtqrwif50001t70tqcpepkq4	cmtn4r91g0007t70tgzbv28pz	2026-09-07 00:00:00	2027-09-02 00:00:00	5000000.00	ACTIVE	\N	2026-09-07 05:01:24.941	2026-09-19 17:33:08.549	\N
cmu8q3b500001o4013b941ls6	cmu8pm1l10002ph01m0dl7tx5	cmtn1p4m40005tb4z4p5zo2pt	2026-09-19 18:30:34.019	2026-10-19 18:30:34.019	500000.00	ACTIVE	\N	2026-09-19 18:30:34.02	2026-09-19 18:30:34.02	\N
cmu8q5gmo000bo4011ch9d7ci	cmu8q5gmj0008o401059sy3w9	cmtn1p4m40005tb4z4p5zo2pt	2026-09-19 18:32:14.447	2026-10-19 18:32:14.447	500000.00	ACTIVE	\N	2026-09-19 18:32:14.449	2026-09-19 18:32:14.449	\N
cmuans2g20009lz01xmdmu2vv	cmu8pm1l10002ph01m0dl7tx5	cmtn1p4m40005tb4z4p5zo2pt	2026-09-21 03:01:22.657	2026-10-21 03:01:22.657	500000.00	ACTIVE	\N	2026-09-21 03:01:22.658	2026-09-21 03:01:22.658	\N
cmub50htv0001mm01emveql09	cmtqrwif50001t70tqcpepkq4	cmtn1p4m40005tb4z4p5zo2pt	2026-09-21 11:03:49.307	2026-10-21 11:03:49.307	500000.00	ACTIVE	\N	2026-09-21 11:03:49.31	2026-09-21 11:03:49.31	\N
cmu8pm1lb0005ph01xca1dgbg	cmu8pm1l10002ph01m0dl7tx5	cmtn4qe1b0005t70tcjl81m6y	2026-09-19 18:17:08.494	2027-03-18 18:17:08.494	2500000.00	ACTIVE	\N	2026-09-19 18:17:08.495	2026-09-21 11:04:59.399	\N
\.


--
-- Data for Name: Notification; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Notification" (id, "userId", type, title, message, entity, "entityId", "isRead", "createdAt") FROM stdin;
cmuans2gg000dlz01728dc58o	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-21 03:01:22.673
cmub3jxnm000xlz01zqgeyurj	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã tạo kế hoạch tập luyện AI cho hội viên	Trần Khánh Nam đã tạo kế hoạch tập luyện AI cho hội viên cho Trần Khánh Chi	workout	cmub3jxlz0001lz01of3wmukx	f	2026-09-21 10:22:57.058
cmu8mk8i8000cmn01ogs9pj3y	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã tạo hội viên	Trần Khánh Nam đã tạo hội viên cho Nguyễn Huy Nam	member	cmu8mk8ek0006mn01a0je4l3o	t	2026-09-19 16:51:45.296
cmu8mk8i8000dmn016s114b2j	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã tạo hội viên	Trần Khánh Nam đã tạo hội viên cho Nguyễn Huy Nam	member	cmu8mk8ek0006mn01a0je4l3o	t	2026-09-19 16:51:45.296
cmu8muk2w0004mz011trfr4ki	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Quản trị hệ thống đã cập nhật hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	t	2026-09-19 16:59:46.857
cmu8o1gn70007po01jwbxx1mr	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	f	2026-09-19 17:33:08.612
cmu8o1gn70006po01mv0kb2ui	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	t	2026-09-19 17:33:08.612
cmu8pbcuy0003td01p7l1hmp6	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	f	2026-09-19 18:08:49.883
cmu8pm1oc0009ph01eohazwz0	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã tạo hội viên	Trần Khánh Nam đã tạo hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-19 18:17:08.604
cmu8ptri70005lr01a7mezuv4	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-19 18:23:08.671
cmu8pu4ez0009lr01jv62q4u2	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-19 18:23:25.404
cmu8pbcuy0002td01iybj0z2d	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	t	2026-09-19 18:08:49.883
cmu8pm1oc0008ph01szwkz2hx	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã tạo hội viên	Trần Khánh Nam đã tạo hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-19 18:17:08.604
cmu8ptri70004lr014g0iq2c6	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-19 18:23:08.671
cmu8pu4ez0008lr01pduyx2um	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-19 18:23:25.404
cmu8q3b6k0005o4018npppi6e	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-19 18:30:34.076
cmu8q5gn6000fo401t6avv2sb	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã tạo hội viên	Trần Khánh Nam đã tạo hội viên cho Trần Khánh Chi	member	cmu8q5gmj0008o401059sy3w9	f	2026-09-19 18:32:14.466
cmuanqr890003lz019p7uu57x	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Khánh Chi	member	cmu8q5gmj0008o401059sy3w9	f	2026-09-21 03:00:21.465
cmuanqufh0007lz01zgpjadp1	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-21 03:00:25.613
cmub3jxo50011lz01hancgaeu	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã tạo system	Trần Khánh Nam đã tạo system	system	\N	f	2026-09-21 10:22:57.078
cmub50hzm0005mm01wsca1x06	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	f	2026-09-21 11:03:49.522
cmub51zxj000bmm01vrd3toox	cmtn16z6p0001rrcdkdc2fbrb	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	f	2026-09-21 11:04:59.432
cmu8q3b6k0004o401762obq2c	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-19 18:30:34.076
cmu8q5gn6000eo401k1hbtwns	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã tạo hội viên	Trần Khánh Nam đã tạo hội viên cho Trần Khánh Chi	member	cmu8q5gmj0008o401059sy3w9	t	2026-09-19 18:32:14.466
cmuanqr880002lz01nco7cpav	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Khánh Chi	member	cmu8q5gmj0008o401059sy3w9	t	2026-09-21 03:00:21.465
cmuanqufh0006lz01xyao3qc1	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã ngừng hội viên	Trần Khánh Nam đã ngừng hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-21 03:00:25.613
cmuans2gg000clz012k8fvcu7	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-21 03:01:22.673
cmub3jxnm000wlz01q4ffep5i	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã tạo kế hoạch tập luyện AI cho hội viên	Trần Khánh Nam đã tạo kế hoạch tập luyện AI cho hội viên cho Trần Khánh Chi	workout	cmub3jxlz0001lz01of3wmukx	t	2026-09-21 10:22:57.058
cmub3jxo50010lz01n08aa48b	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã tạo system	Trần Khánh Nam đã tạo system	system	\N	t	2026-09-21 10:22:57.078
cmub50hzm0004mm01pxgqh46n	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Khánh Nam	member	cmtqrwif50001t70tqcpepkq4	t	2026-09-21 11:03:49.522
cmub51zxj000amm01g1n40h0y	cmtmxvqvr0000o71gjqynigy3	AUDIT	đã cập nhật hội viên	Trần Khánh Nam đã cập nhật hội viên cho Trần Hạo Nam	member	cmu8pm1l10002ph01m0dl7tx5	t	2026-09-21 11:04:59.432
\.


--
-- Data for Name: Payment; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Payment" (id, "branchId", "memberId", "membershipId", amount, method, status, "paidAt", note, "createdAt", "updatedAt", "expiresAt") FROM stdin;
seed-payment-1	cmtn16z6f0000rrcditvvvvlp	cmtn1p4mi0009tb4zv9y4qje5	seed-membership-1	500000.00	BANK_TRANSFER	PAID	2026-09-10 03:42:58.721	\N	2026-09-04 14:24:31.953	2026-09-10 03:42:58.732	\N
seed-payment-2	cmtn16z6f0000rrcditvvvvlp	cmtn1p4mp000btb4zhwlih7u2	seed-membership-2	1300000.00	CASH	PAID	2026-09-10 03:42:58.721	\N	2026-09-04 14:24:31.963	2026-09-10 03:42:58.736	\N
cmu6x8x490001pr016mz9ggr9	cmtn16z6f0000rrcditvvvvlp	cmu2vdjy10001p8013fvyel2u	\N	300000.00	CASH	PAID	2026-09-18 12:15:25.762	\N	2026-09-18 12:15:20.745	2026-09-18 12:15:25.764	\N
cmu6xf8gs0003l401wcoybuwc	cmtn16z6f0000rrcditvvvvlp	cmtqrwif50001t70tqcpepkq4	\N	1000000.00	BANK_TRANSFER	PAID	2026-09-18 12:32:32.211	\N	2026-09-18 12:20:15.388	2026-09-18 12:32:32.212	\N
cmu6xerui0001l401xmk3drxy	cmtn16z6f0000rrcditvvvvlp	cmtr7vo6n0001p42ao7azx92j	\N	500000.00	CARD	PAID	2026-09-18 00:00:00	\N	2026-09-18 12:19:53.851	2026-09-18 16:29:27.337	\N
cmu8f25020001n601oiga1vjl	cmtn16z6f0000rrcditvvvvlp	cmu8dywka0006q401u5mxilsr	\N	275000.00	BANK_TRANSFER	PAID	2026-09-19 13:21:49.837	\N	2026-09-19 13:21:43.634	2026-09-19 13:21:49.838	\N
cmu8o1glk0003po01q4t3g2ql	cmtn16z6f0000rrcditvvvvlp	cmtqrwif50001t70tqcpepkq4	cmtqrwifg0003t70thjhfqjzk	2500000.00	BANK_TRANSFER	PAID	2026-09-19 17:33:08.552	UPGRADE:2500000->5000000	2026-09-19 17:33:08.552	2026-09-19 17:33:08.552	\N
cmu8ptrgj0001lr01baezr65n	cmtn16z6f0000rrcditvvvvlp	cmu8pm1l10002ph01m0dl7tx5	cmu8pm1lb0005ph01xca1dgbg	800000.00	BANK_TRANSFER	PAID	2026-09-19 18:23:08.61	UPGRADE:500000->1300000	2026-09-19 18:23:08.611	2026-09-19 18:23:08.611	\N
cmub51zwr0007mm01mdsdkluo	cmtn16z6f0000rrcditvvvvlp	cmu8pm1l10002ph01m0dl7tx5	cmu8pm1lb0005ph01xca1dgbg	1200000.00	BANK_TRANSFER	PAID	2026-09-21 11:04:59.402	UPGRADE:1300000->2500000	2026-09-21 11:04:59.403	2026-09-21 11:04:59.403	\N
\.


--
-- Data for Name: Session; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Session" (id, "tokenHash", "userId", "expiresAt", "createdAt") FROM stdin;
cmtub3lt70005mq014e8q8hp9	1b891610b8e8e51b1e7b69e0ee47450cbfb78fc28d752328eb9972270f3caa64	cmtn16z6p0001rrcdkdc2fbrb	2026-09-16 16:22:07.143	2026-09-09 16:22:07.146
cmtv2by2p0004og014vtk80zq	9873f54b29874923c1de4f83f6f885329d0fa5d857d6fbbb16e94916d20082a1	cmtv2by1m0000og01j6r9hbws	2026-09-17 05:04:25.92	2026-09-10 05:04:25.922
cmu8o13r60001po01q44yfmu1	390be441274de9681690e18b0c8f679c8a1f44cdc5cb792a1aa8074dc165066f	cmtmxvqvr0000o71gjqynigy3	2026-09-26 17:32:51.905	2026-09-19 17:32:51.906
\.


--
-- Data for Name: Trainer; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Trainer" (id, "branchId", "fullName", email, phone, specialty, bio, "hourlyRate", "isActive", "createdAt", "updatedAt") FROM stdin;
cmtn4ka8g0000t70twqzkemkd	cmtn16z6f0000rrcditvvvvlp	Trần Khánh Nam	nam123@gmail.com	0377433503	PT	\N	\N	t	2026-09-04 15:44:44.752	2026-09-04 15:44:44.752
cmtn1p4wv000etb4zha0l7e51	cmtn16z6f0000rrcditvvvvlp	Nguyễn Hoàng Nam	trainer@gymcrm.local	0388532438	Strength & Hypertrophy	\N	300000.00	t	2026-09-04 14:24:32.287	2026-09-18 11:54:44.422
\.


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."User" (id, email, phone, "passwordHash", "fullName", role, "isActive", "createdAt", "updatedAt", "approvalStatus") FROM stdin;
cmtmxvqvr0000o71gjqynigy3	tkn2706@gmail.com	\N	$2b$12$KCXDfwrBZaFSkdlyHXx2V.3DWwthWm/kbKbkiXM1mmEGUFTgjbPr.	Trần Khánh Nam	STAFF	t	2026-09-04 12:37:42.231	2026-09-04 12:37:42.231	ACTIVE
cmtr26uc80008t70tzmxz29es	huyendieu2809@gmail.com	\N	$2b$12$XDBoLZWCmKGxd9CecWmLVOyC0tkmofy/boCLKc3db.MBBjPtgTf.2	Nguyễn Thị Huyền Diệu	STAFF	t	2026-09-07 09:49:23.096	2026-09-07 09:49:23.096	ACTIVE
cmtn16z6p0001rrcdkdc2fbrb	admin@gymcrm.local	\N	$2b$12$yEjrtuWq/SXW2tz81OnGKe0CTh6JhX5vodCAs96PSLBfjGROGI/vS	Quản trị hệ thống	SUPER_ADMIN	t	2026-09-04 14:10:25.057	2026-09-10 03:42:58.697	ACTIVE
cmtv2by1m0000og01j6r9hbws	panh2909@gmail.com	\N	$2b$12$m5w9StenMZjb3V24eQou3egkWZLF7o0LWiqK.Y1nbgrL61HVrRmGi	Trần Phương Anh	STAFF	t	2026-09-10 05:04:25.882	2026-09-10 05:04:25.882	ACTIVE
\.


--
-- Data for Name: UserBranch; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."UserBranch" (id, "userId", "branchId", "createdAt") FROM stdin;
cmtn16z6w0003rrcdidlkmo47	cmtn16z6p0001rrcdkdc2fbrb	cmtn16z6f0000rrcditvvvvlp	2026-09-04 14:10:25.064
cmtr20nr70001t74shnp4hykx	cmtmxvqvr0000o71gjqynigy3	cmtn16z6f0000rrcditvvvvlp	2026-09-07 09:44:34.627
cmtr26ucn000at70t6bm0nqp6	cmtr26uc80008t70tzmxz29es	cmtn16z6f0000rrcditvvvvlp	2026-09-07 09:49:23.111
cmtv2by2d0002og01tc363ts5	cmtv2by1m0000og01j6r9hbws	cmtn16z6f0000rrcditvvvvlp	2026-09-10 05:04:25.909
\.


--
-- Data for Name: WorkoutDay; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."WorkoutDay" (id, "workoutPlanId", "dayNumber", "dayName", title, focus, "createdAt") FROM stdin;
cmtv2f6nb0008og01w4c0ixm7	cmtv2f6ms0006og01gkdm8ds0	1	Thứ 2			2026-09-10 05:06:57
cmtv2f6o5000fog01kb6ofxue	cmtv2f6ms0006og01gkdm8ds0	2	Thứ 3			2026-09-10 05:06:57.029
cmtv2f6of000mog01qb6kuxjr	cmtv2f6ms0006og01gkdm8ds0	3	Thứ 4			2026-09-10 05:06:57.04
cmu6n60aa0007mq01urh1rlj0	cmu6n60a70005mq01f5tpr7bw	1	Thứ 2			2026-09-18 07:33:08.723
cmu6n60ag000dmq014qn9fo60	cmu6n60a70005mq01f5tpr7bw	2	Thứ 3			2026-09-18 07:33:08.728
cmu6n60al000jmq019av1v0m5	cmu6n60a70005mq01f5tpr7bw	3	Thứ 4			2026-09-18 07:33:08.733
cmu6n60an000pmq01u6snbanx	cmu6n60a70005mq01f5tpr7bw	4	Thứ 5			2026-09-18 07:33:08.736
cmub3jxm80003lz016nzhhvb9	cmub3jxlz0001lz01of3wmukx	1	Thứ 2			2026-09-21 10:22:57.008
cmub3jxmg000alz0193sg3e97	cmub3jxlz0001lz01of3wmukx	2	Thứ 3			2026-09-21 10:22:57.016
cmub3jxmm000hlz01keis675i	cmub3jxlz0001lz01of3wmukx	3	Thứ 4			2026-09-21 10:22:57.022
cmub3jxmr000olz01al3otwfh	cmub3jxlz0001lz01of3wmukx	4	Thứ 5			2026-09-21 10:22:57.027
\.


--
-- Data for Name: WorkoutExercise; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."WorkoutExercise" (id, "workoutDayId", "exerciseId", "sortOrder", sets, reps, "durationMinutes", "restSeconds", note, "createdAt") FROM stdin;
cmtv2f6no0009og019857hcvu	cmtv2f6nb0008og01w4c0ixm7	seed-ex-machine-chest-press	1	5	12	0	90	\N	2026-09-10 05:06:57.011
cmtv2f6no000aog01zduawrfi	cmtv2f6nb0008og01w4c0ixm7	seed-ex-cable-chest-fly	2	5	12	0	90	\N	2026-09-10 05:06:57.011
cmtv2f6no000bog01pqdzeju6	cmtv2f6nb0008og01w4c0ixm7	seed-ex-seated-cable-row	3	5	12	0	90	\N	2026-09-10 05:06:57.011
cmtv2f6no000cog01wu4nxfds	cmtv2f6nb0008og01w4c0ixm7	seed-ex-lat-pulldown	4	5	12	0	90	\N	2026-09-10 05:06:57.011
cmtv2f6no000dog01139n970m	cmtv2f6nb0008og01w4c0ixm7	seed-ex-rowing-machine	5	1	0	10	0	\N	2026-09-10 05:06:57.011
cmtv2f6oa000gog01rsje3u6w	cmtv2f6o5000fog01kb6ofxue	seed-ex-cable-triceps-pushdown	1	5	12	0	90	\N	2026-09-10 05:06:57.033
cmtv2f6oa000hog012n0h34ue	cmtv2f6o5000fog01kb6ofxue	seed-ex-face-pull	2	5	12	0	90	\N	2026-09-10 05:06:57.033
cmtv2f6oa000iog01yyucztoi	cmtv2f6o5000fog01kb6ofxue	seed-ex-cable-wood-chop	3	5	12	0	90	\N	2026-09-10 05:06:57.033
cmtv2f6oa000jog01tkifahj9	cmtv2f6o5000fog01kb6ofxue	seed-ex-bird-dog	4	5	12	0	90	\N	2026-09-10 05:06:57.033
cmtv2f6oa000kog01gq60jbit	cmtv2f6o5000fog01kb6ofxue	seed-ex-rowing-machine	5	1	0	10	0	\N	2026-09-10 05:06:57.033
cmtv2f6on000nog01eb56zoly	cmtv2f6of000mog01qb6kuxjr	seed-ex-machine-chest-press	1	5	12	0	90	\N	2026-09-10 05:06:57.048
cmtv2f6oo000oog01t4o4p9nf	cmtv2f6of000mog01qb6kuxjr	seed-ex-seated-cable-row	2	5	12	0	90	\N	2026-09-10 05:06:57.048
cmtv2f6oo000pog01nh8ny33s	cmtv2f6of000mog01qb6kuxjr	seed-ex-cable-triceps-pushdown	3	5	12	0	90	\N	2026-09-10 05:06:57.048
cmtv2f6oo000qog01wdp2o77o	cmtv2f6of000mog01qb6kuxjr	seed-ex-cable-wood-chop	4	5	12	0	90	\N	2026-09-10 05:06:57.048
cmtv2f6oo000rog01mq8dndan	cmtv2f6of000mog01qb6kuxjr	seed-ex-stationary-bike	5	1	0	10	0	\N	2026-09-10 05:06:57.048
cmu6n60ae0008mq01r2xqbtvh	cmu6n60aa0007mq01urh1rlj0	seed-ex-bulgarian-split-squat	1	3	10	0	60	\N	2026-09-18 07:33:08.726
cmu6n60ae0009mq01pdfadxbe	cmu6n60aa0007mq01urh1rlj0	seed-ex-incline-dumbbell-press	2	3	10	0	60	\N	2026-09-18 07:33:08.726
cmu6n60ae000amq01jnrq8asc	cmu6n60aa0007mq01urh1rlj0	seed-ex-pull-up	3	3	8	0	60	\N	2026-09-18 07:33:08.726
cmu6n60ae000bmq01swbes427	cmu6n60aa0007mq01urh1rlj0	seed-ex-hip-thrust	4	3	10	0	60	\N	2026-09-18 07:33:08.726
cmu6n60ah000emq01yotd1l60	cmu6n60ag000dmq014qn9fo60	seed-ex-deep-squat	1	3	12	0	60	\N	2026-09-18 07:33:08.73
cmu6n60ai000fmq01ef87fkjk	cmu6n60ag000dmq014qn9fo60	seed-ex-overhead-shoulder-press	2	3	10	0	60	\N	2026-09-18 07:33:08.73
cmu6n60ai000gmq01rb8rriwa	cmu6n60ag000dmq014qn9fo60	seed-ex-pull-up	3	3	8	0	60	\N	2026-09-18 07:33:08.73
cmu6n60ai000hmq017gp0lytw	cmu6n60ag000dmq014qn9fo60	seed-ex-bulgarian-split-squat	4	3	10	0	60	\N	2026-09-18 07:33:08.73
cmu6n60am000kmq01317n95fq	cmu6n60al000jmq019av1v0m5	seed-ex-hip-thrust	1	3	10	0	60	\N	2026-09-18 07:33:08.735
cmu6n60am000lmq016exn2lqu	cmu6n60al000jmq019av1v0m5	seed-ex-incline-dumbbell-press	2	3	10	0	60	\N	2026-09-18 07:33:08.735
cmu6n60am000mmq01ongv8tcm	cmu6n60al000jmq019av1v0m5	seed-ex-deep-squat	3	3	12	0	60	\N	2026-09-18 07:33:08.735
cmu6n60am000nmq0131iiv42p	cmu6n60al000jmq019av1v0m5	seed-ex-pull-up	4	3	8	0	60	\N	2026-09-18 07:33:08.735
cmu6n60ao000qmq01yxwudjhg	cmu6n60an000pmq01u6snbanx	seed-ex-overhead-shoulder-press	1	3	10	0	60	\N	2026-09-18 07:33:08.737
cmu6n60ao000rmq01vo1vn7gf	cmu6n60an000pmq01u6snbanx	seed-ex-bulgarian-split-squat	2	3	10	0	60	\N	2026-09-18 07:33:08.737
cmu6n60ao000smq0104b84h03	cmu6n60an000pmq01u6snbanx	seed-ex-hip-thrust	3	3	10	0	60	\N	2026-09-18 07:33:08.737
cmu6n60ao000tmq01nx8pxqve	cmu6n60an000pmq01u6snbanx	seed-ex-incline-dumbbell-press	4	3	10	0	60	\N	2026-09-18 07:33:08.737
cmub3jxmc0004lz01n0j4tf0y	cmub3jxm80003lz016nzhhvb9	seed-ex-barbell-back-squat	1	4	10	0	90	\N	2026-09-21 10:22:57.012
cmub3jxmc0005lz01hnwlhxm5	cmub3jxm80003lz016nzhhvb9	seed-ex-bench-press	2	4	10	0	90	\N	2026-09-21 10:22:57.012
cmub3jxmc0006lz01j9whwbe7	cmub3jxm80003lz016nzhhvb9	seed-ex-lat-pulldown	3	4	10	0	90	\N	2026-09-21 10:22:57.012
cmub3jxmc0007lz01418vtbb4	cmub3jxm80003lz016nzhhvb9	seed-ex-dumbbell-chest-press	4	3	12	0	60	\N	2026-09-21 10:22:57.012
cmub3jxmc0008lz01qra8kdw6	cmub3jxm80003lz016nzhhvb9	seed-ex-hammer-curl	5	3	12	0	60	\N	2026-09-21 10:22:57.012
cmub3jxmj000blz01udgam55v	cmub3jxmg000alz0193sg3e97	seed-ex-leg-press	1	4	10	0	90	\N	2026-09-21 10:22:57.019
cmub3jxmj000clz01l3ff7gnq	cmub3jxmg000alz0193sg3e97	seed-ex-cable-chest-fly	2	3	12	0	60	\N	2026-09-21 10:22:57.019
cmub3jxmj000dlz01dznyjrtr	cmub3jxmg000alz0193sg3e97	seed-ex-face-pull	3	3	12	0	60	\N	2026-09-21 10:22:57.019
cmub3jxmj000elz019ae788lw	cmub3jxmg000alz0193sg3e97	seed-ex-goblet-squat	4	4	10	0	90	\N	2026-09-21 10:22:57.019
cmub3jxmj000flz01ulcgpkzg	cmub3jxmg000alz0193sg3e97	seed-ex-push-up	5	3	12	0	60	\N	2026-09-21 10:22:57.019
cmub3jxmo000ilz015ppoxxvd	cmub3jxmm000hlz01keis675i	seed-ex-barbell-squat	1	4	10	0	90	\N	2026-09-21 10:22:57.025
cmub3jxmo000jlz01qzunmk0u	cmub3jxmm000hlz01keis675i	seed-ex-machine-chest-press	2	3	12	0	60	\N	2026-09-21 10:22:57.025
cmub3jxmo000klz0113bmcupj	cmub3jxmm000hlz01keis675i	seed-ex-cable-lateral-raise	3	3	12	0	60	\N	2026-09-21 10:22:57.025
cmub3jxmo000llz01miqki09q	cmub3jxmm000hlz01keis675i	seed-ex-bird-dog	4	3	12	0	30	\N	2026-09-21 10:22:57.025
cmub3jxmo000mlz0179xdpe4c	cmub3jxmm000hlz01keis675i	seed-ex-leg-extension	5	3	12	0	60	\N	2026-09-21 10:22:57.025
cmub3jxmt000plz01kdm5qbtr	cmub3jxmr000olz01al3otwfh	seed-ex-assisted-pull-up	1	3	8	0	90	\N	2026-09-21 10:22:57.029
cmub3jxmt000qlz01r4uaxvxm	cmub3jxmr000olz01al3otwfh	seed-ex-glute-bridge	2	3	15	0	60	\N	2026-09-21 10:22:57.029
cmub3jxmt000rlz01dflpm7bg	cmub3jxmr000olz01al3otwfh	seed-ex-chest-supported-row	3	3	10	0	90	\N	2026-09-21 10:22:57.029
cmub3jxmt000slz01chns65nl	cmub3jxmr000olz01al3otwfh	seed-ex-lateral-raise	4	3	12	0	60	\N	2026-09-21 10:22:57.029
cmub3jxmt000tlz0125osfn9n	cmub3jxmr000olz01al3otwfh	seed-ex-leg-press	5	3	12	0	60	\N	2026-09-21 10:22:57.029
\.


--
-- Data for Name: WorkoutPlan; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."WorkoutPlan" (id, "branchId", "memberId", "createdById", goal, level, "sessionsPerWeek", "durationMinutes", equipment, preferences, notes, "aiModel", "aiResponseId", "createdAt", "updatedAt") FROM stdin;
cmtv2f6ms0006og01gkdm8ds0	cmtn16z6f0000rrcditvvvvlp	cmtqrwif50001t70tqcpepkq4	cmtr26uc80008t70tzmxz29es	Tăng cơ	Beginner	3	45	Gym đầy đủ thiết bị	Ưu tiên máy	\N	gpt-oss:120b	\N	2026-09-10 05:06:56.978	2026-09-10 05:06:56.978
cmu6n60a70005mq01f5tpr7bw	cmtn16z6f0000rrcditvvvvlp	cmtn1p4mi0009tb4zv9y4qje5	cmtmxvqvr0000o71gjqynigy3	Tăng cơ	Advanced	4	30	Gym đầy đủ thiết bị	\N	\N	gpt-oss:120b	\N	2026-09-18 07:33:08.72	2026-09-18 07:33:08.72
cmub3jxlz0001lz01of3wmukx	cmtn16z6f0000rrcditvvvvlp	cmu8q5gmj0008o401059sy3w9	cmtmxvqvr0000o71gjqynigy3	Tăng cơ	Beginner	4	60	Gym đầy đủ thiết bị	\N	\N	gpt-oss:120b	\N	2026-09-21 10:22:56.999	2026-09-21 10:22:56.999
\.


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

\unrestrict 8H7r3mgeh0QhtFuSDI4L5ChPRUkCwI4c8il0UmFhZP7z588MlDG9LJfg4JgksZe

