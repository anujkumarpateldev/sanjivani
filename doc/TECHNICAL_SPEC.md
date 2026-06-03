# HealthSaaS Pilot — Technical Build Specification

> **Purpose of this document:** This is the single source of truth for an AI coding agent (Claude Code, Cursor) to build the HealthSaaS pilot. Every decision is pre-made. Every table, endpoint, and screen is concrete. There are no open questions for the agent to resolve — if something is ambiguous, default to the simplest working implementation and flag it in code comments.
>
> **Sprint goal:** A working, demoable vertical slice in 7 days — a doctor can register a patient, run a consultation, issue a prescription (PDF + WhatsApp), and book appointments. Web first, mobile second.
>
> **Read this whole document before writing any code.**

---

## 0. How the AI agent should use this document

- Treat Section 7 (Build Sequence) as your task list. Work day by day, top to bottom.
- Before each module, re-read the relevant schema (Section 4) and API contract (Section 5).
- After each task, run the build and tests. Do not move on if the build is red.
- Commit after every completed task with a clear message. One task = one commit.
- When you hit a genuine ambiguity, choose the simplest implementation that satisfies the acceptance criteria in Section 9, add a `// TODO(review):` comment, and keep moving. Do not block.
- Follow the coding conventions in Section 8 exactly.
- This is a pilot. Prioritise working software over completeness. Do not gold-plate.

---

## 1. What we are building

A medical records SaaS for solo doctors and small clinics in tier 3/4 India (starting Madhya Pradesh). Two user types:

- **Doctor** — manages appointments, patient records, consultations, prescriptions, billing.
- **Patient** — views their prescriptions, medical history, and appointments.

The pilot ships **without ABDM** (India's health data exchange). ABDM, insurance/NHCX, and the hospital portal are explicitly out of scope for this sprint — see Section 10.

### Primary value proposition for the pilot
A doctor replaces paper prescriptions with digital ones that are auto-sent to the patient on WhatsApp as a PDF, and keeps a searchable patient history. That single workflow is the heart of the pilot. Everything else supports it.

---

## 2. Scope — locked

### IN SCOPE (must ship this week)
| # | Capability | Detail |
|---|-----------|--------|
| 1 | Phone-OTP auth | Doctor & patient login via mobile number + OTP. JWT issued. |
| 2 | Patient registration | Doctor adds a patient by phone number + basic demographics. |
| 3 | Consultation | Chief complaint, vitals, diagnosis, notes. |
| 4 | Prescription | Drug list with dosage; generate PDF; send to patient WhatsApp. |
| 5 | Patient history | Chronological list of past visits, prescriptions for a patient. |
| 6 | Appointments | Doctor creates slots; books patients; simple day/week view. |
| 7 | Billing (basic) | Generate an invoice for a consultation; mark paid. |
| 8 | Doctor web app | Full desktop dashboard (primary client for the pilot). |
| 9 | Patient view | Web page (mobile-responsive) where a patient sees their Rx + history. |

### OUT OF SCOPE (do NOT build this week)
ABDM/ABHA, HIE-CM consent, NHCX insurance, FHIR R4, hospital admin portal, insurance/TPA portal, native iOS, lab report OCR, in-app paid messaging, analytics dashboards, family member linking, medication reminder scheduling engine, offline-first sync. **If you find yourself building any of these, stop.**

### STRETCH (only if Day 1–5 finish ahead of schedule)
Doctor mobile app (React Native), medication reminder via WhatsApp, basic doctor analytics (OPD count chart).

---

## 3. Tech stack — locked, no decisions to make

### Backend
- **Language:** Java 21 (LTS, use virtual threads where blocking I/O occurs)
- **Framework:** Spring Boot 3.3.x
- **Build:** Maven (multi-module not needed for pilot — single module)
- **Persistence:** Spring Data JPA + Hibernate
- **DB migrations:** Flyway
- **Database:** PostgreSQL 16
- **Cache / OTP store:** Redis 7
- **PDF generation:** OpenPDF (open-source iText fork) — server-side prescription PDFs
- **Auth:** Spring Security + JWT (jjwt library). OTP-based, no password for pilot.
- **API docs:** springdoc-openapi (Swagger UI auto-generated)
- **Validation:** Jakarta Bean Validation (`@Valid`)
- **Mapping:** MapStruct for entity↔DTO
- **Boilerplate:** Lombok

### External services
- **WhatsApp:** WATI Business API (REST). Wrap in an interface `WhatsAppService` with a `MockWhatsAppService` impl that logs to console — so the app runs locally without WATI credentials.
- **Payments:** Razorpay (payment link generation). Wrap in `PaymentService` with a mock impl too.
- **SMS (OTP fallback):** stub interface only; mock impl logs the OTP to console.

### Frontend — web (primary client)
- **Framework:** React 18 + Vite + TypeScript
- **Styling:** TailwindCSS
- **Routing:** React Router v6
- **Server state:** TanStack Query (React Query)
- **Client state:** Zustand
- **Forms:** React Hook Form + Zod validation
- **HTTP:** Axios with a shared instance (JWT interceptor)
- **i18n:** react-i18next (Hindi default, English fallback)
- **Charts (stretch only):** Recharts

### Frontend — mobile (stretch)
- **React Native + Expo** — reuse the TypeScript API client and types from the web app via a shared package.

### Local dev
- **Docker Compose** runs PostgreSQL + Redis locally. Backend and frontend run on host.
- **Node:** 20 LTS. **JDK:** 21.

### Testing
- **Backend:** JUnit 5 + Testcontainers (real Postgres in Docker for integration tests). Aim for tests on the consultation + prescription + auth flows, not 100% coverage.
- **Frontend:** Vitest + React Testing Library for critical components only.

---

## 4. Data model

PostgreSQL. All tables have `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`. Enable the `pgcrypto` extension in the first Flyway migration for `gen_random_uuid()`.

### 4.1 Tables

**`users`** — every human (doctor or patient)
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| phone | VARCHAR(15) UNIQUE NOT NULL | E.164 without `+`, e.g. `919876543210` |
| role | VARCHAR(10) NOT NULL | `DOCTOR` or `PATIENT` |
| full_name | VARCHAR(120) NOT NULL | |
| language | VARCHAR(5) NOT NULL DEFAULT 'hi' | `hi` or `en` |
| is_active | BOOLEAN NOT NULL DEFAULT true | |

**`doctors`** — doctor profile (1:1 with users where role=DOCTOR)
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| user_id | UUID FK→users UNIQUE NOT NULL | |
| clinic_name | VARCHAR(160) | |
| speciality | VARCHAR(80) | e.g. "General Physician" |
| registration_no | VARCHAR(60) | medical council reg no |
| qualifications | VARCHAR(200) | e.g. "MBBS, MD" |
| consultation_fee | NUMERIC(10,2) DEFAULT 0 | |

**`patients`** — patient profile (1:1 with users where role=PATIENT)
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| user_id | UUID FK→users UNIQUE NOT NULL | |
| date_of_birth | DATE | |
| gender | VARCHAR(10) | `MALE`/`FEMALE`/`OTHER` |
| blood_group | VARCHAR(5) | nullable |
| allergies | JSONB DEFAULT '[]' | array of strings |
| chronic_conditions | JSONB DEFAULT '[]' | array of strings |
| created_by_doctor_id | UUID FK→doctors | doctor who registered them |

**`appointments`**
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| doctor_id | UUID FK→doctors NOT NULL | |
| patient_id | UUID FK→patients NOT NULL | |
| slot_start | TIMESTAMPTZ NOT NULL | |
| slot_end | TIMESTAMPTZ NOT NULL | |
| status | VARCHAR(15) NOT NULL DEFAULT 'BOOKED' | `BOOKED`/`CONFIRMED`/`COMPLETED`/`CANCELLED`/`NO_SHOW` |
| reason | VARCHAR(200) | |

**`consultations`**
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| appointment_id | UUID FK→appointments | nullable (walk-ins have no appointment) |
| doctor_id | UUID FK→doctors NOT NULL | |
| patient_id | UUID FK→patients NOT NULL | |
| chief_complaint | TEXT | |
| vitals | JSONB DEFAULT '{}' | `{temp, bp, pulse, spo2, weight}` |
| diagnosis | JSONB DEFAULT '[]' | array of `{icd10, label}` |
| examination_notes | TEXT | |
| follow_up_date | DATE | nullable |

**`prescriptions`**
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| consultation_id | UUID FK→consultations NOT NULL | |
| medicines | JSONB NOT NULL | array of `{name, strength, dosage, frequency, duration, timing, notes}` |
| advice | TEXT | |
| pdf_url | VARCHAR(500) | S3/local path once generated |
| sent_to_patient_at | TIMESTAMPTZ | nullable |

**`bills`**
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| consultation_id | UUID FK→consultations NOT NULL | |
| amount | NUMERIC(10,2) NOT NULL | |
| status | VARCHAR(12) NOT NULL DEFAULT 'PENDING' | `PENDING`/`PAID` |
| payment_method | VARCHAR(12) | `CASH`/`UPI`/`CARD` |
| payment_ref | VARCHAR(120) | razorpay id or null |
| paid_at | TIMESTAMPTZ | |

**`otp_codes`** — short-lived, store in Redis NOT Postgres
- Redis key: `otp:{phone}` → value `{code}`, TTL 300 seconds (5 min). Max 3 verify attempts (`otp_attempts:{phone}`, TTL 300s).

**`audit_log`** — DPDP-ready, append-only
| column | type | notes |
|--------|------|-------|
| id | UUID PK | |
| user_id | UUID | actor |
| action | VARCHAR(60) | e.g. `VIEW_PATIENT`, `CREATE_RX` |
| resource_type | VARCHAR(40) | |
| resource_id | UUID | |
| ip | VARCHAR(45) | |
| timestamp | TIMESTAMPTZ NOT NULL DEFAULT now() | |

### 4.2 Key relationships
- A `doctor` has many `patients` (created_by), many `appointments`, many `consultations`.
- A `patient` has many `appointments`, `consultations`, and (through consultations) `prescriptions`.
- A `consultation` has 0..1 `prescription` and 0..1 `bill`.
- `medicines`, `vitals`, `diagnosis`, `allergies` are JSONB — no separate tables for the pilot.

### 4.3 Flyway migration order
`V1__enable_pgcrypto.sql` → `V2__users.sql` → `V3__doctors_patients.sql` → `V4__appointments.sql` → `V5__consultations_prescriptions.sql` → `V6__bills.sql` → `V7__audit_log.sql` → `V8__seed_dev_data.sql` (one demo doctor + two demo patients, dev profile only).

---

## 5. API contract

Base path: `/api/v1`. All responses JSON. All authenticated endpoints require `Authorization: Bearer {jwt}`. Errors use a consistent shape: `{ "error": { "code": "STRING", "message": "STRING" } }` with appropriate HTTP status.

### 5.1 Auth (`/auth`)
```
POST /auth/otp/request      body: { phone, role }                  → 200 { message }       (sends OTP via WhatsApp/SMS, mock logs to console)
POST /auth/otp/verify       body: { phone, code }                  → 200 { token, user }   (verifies OTP, creates user if new, returns JWT)
GET  /auth/me                                                       → 200 { user, profile } (current user from JWT)
```

### 5.2 Doctors (`/doctors`) — role DOCTOR
```
PUT  /doctors/profile       body: { clinicName, speciality, registrationNo, qualifications, consultationFee } → 200 { doctor }
GET  /doctors/dashboard                                             → 200 { todayCount, waitingCount, todayRevenue, followUpsDue, queue:[...] }
```

### 5.3 Patients (`/patients`) — role DOCTOR
```
POST /patients             body: { phone, fullName, dob, gender, bloodGroup, allergies[], chronicConditions[] } → 201 { patient }   (creates user+patient if phone unknown)
GET  /patients             query: ?search={name|phone}             → 200 { patients:[...] }
GET  /patients/:id                                                  → 200 { patient, profile }
GET  /patients/:id/history                                          → 200 { timeline:[ {type, date, summary, refId} ] }  (consultations + prescriptions + bills, sorted desc)
```

### 5.4 Appointments (`/appointments`) — role DOCTOR
```
POST  /appointments        body: { patientId, slotStart, slotEnd, reason } → 201 { appointment }
GET   /appointments        query: ?from={date}&to={date}           → 200 { appointments:[...] }
PATCH /appointments/:id    body: { status }                        → 200 { appointment }
```

### 5.5 Consultations (`/consultations`) — role DOCTOR
```
POST /consultations        body: { patientId, appointmentId?, chiefComplaint, vitals{}, diagnosis[], examinationNotes, followUpDate? } → 201 { consultation }
GET  /consultations/:id                                             → 200 { consultation, prescription?, bill? }
```

### 5.6 Prescriptions (`/prescriptions`) — role DOCTOR
```
POST /prescriptions        body: { consultationId, medicines[], advice }  → 201 { prescription }            (generates PDF, stores pdf_url)
POST /prescriptions/:id/send                                        → 200 { sentAt }                 (sends PDF to patient WhatsApp via WhatsAppService)
GET  /prescriptions/:id/pdf                                         → 200 application/pdf            (streams the PDF)
```

### 5.7 Bills (`/bills`) — role DOCTOR
```
POST  /bills               body: { consultationId, amount }         → 201 { bill }
PATCH /bills/:id           body: { status, paymentMethod, paymentRef } → 200 { bill }
```

### 5.8 Patient-facing (`/me`) — role PATIENT
```
GET /me/prescriptions                                               → 200 { prescriptions:[...] }
GET /me/appointments                                                → 200 { appointments:[...] }
GET /me/history                                                     → 200 { timeline:[...] }
GET /me/prescriptions/:id/pdf                                       → 200 application/pdf
```

### 5.9 Drug autocomplete (`/drugs`) — role DOCTOR
```
GET /drugs/search          query: ?q={text}                        → 200 { drugs:[ {name, strength} ] }
```
> For the pilot, seed a static JSON file (`drugs.json`, ~300 common Indian formulary entries) loaded into memory at startup. No DB table needed. Provide a small starter list and a `// TODO(review): expand formulary` comment.

---

## 6. Frontend structure & screen inventory

### 6.1 Doctor web app — routes
| Route | Screen | Priority |
|-------|--------|----------|
| `/login` | Phone + OTP login | P0 |
| `/` | Dashboard home (KPIs, live OPD queue, follow-ups) | P0 |
| `/patients` | Patient list + search | P0 |
| `/patients/new` | New patient registration form | P0 |
| `/patients/:id` | Patient detail + history timeline | P0 |
| `/consult/:patientId` | Consultation screen (complaint, vitals, diagnosis, Rx builder, history sidebar) | P0 |
| `/appointments` | Week calendar + add slot | P1 |
| `/billing` | Bills list, mark paid | P1 |
| `/settings` | Doctor profile | P1 |

### 6.2 Doctor dashboard layout (desktop, 3-zone)
- **Left sidebar** (fixed ~148px): nav — आज OPD, Appointments, मरीज, Prescriptions, Billing, Lab reports, Analytics, Templates, सेटिंग.
- **Center**: page content.
- **Consultation screen specifically**: center column = consultation form; **right rail (~210px)** = patient history always visible (chronic conditions, allergies in red, past visits, lab trends).
- **Top bar**: logo, patient search box, notifications bell, doctor avatar.

### 6.3 Patient web view — routes
| Route | Screen |
|-------|--------|
| `/p/login` | Phone + OTP |
| `/p` | Home — active prescriptions, next appointment |
| `/p/prescriptions/:id` | Prescription detail + PDF download |
| `/p/records` | Medical history timeline |

### 6.4 Design tokens (match the existing mockups)
- Doctor primary color: `#185FA5` (blue). Patient primary: `#0F6E56` (teal).
- Hindi-first labels; English for medical terms (ICD-10, drug names).
- Font: system sans / Inter. Cards: white, 0.5px border, 8–12px radius.
- ABHA-status indicators NOT needed (no ABDM in pilot).

---

## 7. Build sequence — 7-day plan

> Each day ends with a working, committed, demoable increment. Run `docker compose up` for DB/Redis throughout.

### Day 1 — Backend foundation
- [ ] Scaffold Spring Boot 3.3 + Java 21 Maven project. Package: `com.healthsaas`.
- [ ] Docker Compose: PostgreSQL 16 + Redis 7.
- [ ] Flyway migrations V1–V8 (Section 4.3). Verify schema builds.
- [ ] Spring Security + JWT setup. `JwtService`, `JwtAuthFilter`, role-based access.
- [ ] OTP flow: `AuthController`, `OtpService` (Redis-backed), `MockSmsService`/`MockWhatsAppService` logging OTP to console.
- [ ] `GET /auth/me`. springdoc Swagger UI live at `/swagger-ui.html`.
- **Done when:** you can request an OTP (see it in logs), verify it, get a JWT, and call `/auth/me`.

### Day 2 — Core domain APIs
- [ ] Entities + repositories + DTOs + MapStruct mappers for users, doctors, patients.
- [ ] `PUT /doctors/profile`, patient CRUD (`POST /patients`, `GET /patients`, `GET /patients/:id`).
- [ ] `GET /patients/:id/history` (returns consultations + prescriptions + bills merged & sorted).
- [ ] Audit log AOP aspect: log every patient-data access to `audit_log`.
- [ ] Testcontainers integration tests for auth + patient creation.
- **Done when:** a doctor (via JWT) can register a patient and fetch their (empty) history.

### Day 3 — Consultation + prescription (the heart of the product)
- [ ] `POST /consultations`, `GET /consultations/:id`.
- [ ] `POST /prescriptions` → generate PDF with OpenPDF (clinic header, patient, diagnosis, medicines table, advice, doctor signature line). Store to local `/uploads` dir (S3 later).
- [ ] `GET /prescriptions/:id/pdf` streams it.
- [ ] `POST /prescriptions/:id/send` → `WhatsAppService.sendDocument(...)` (mock logs "sent PDF to {phone}").
- [ ] Drug autocomplete: load `drugs.json`, `GET /drugs/search`.
- [ ] Tests for the consultation→prescription→PDF path.
- **Done when:** a full consultation produces a downloadable PDF and a "sent" timestamp.

### Day 4 — Doctor web app: auth + shell + patient flows
- [ ] Vite + React + TS + Tailwind + Router + React Query + Zustand + i18n scaffold.
- [ ] Shared `apiClient` (Axios + JWT interceptor + 401 redirect).
- [ ] `/login` (phone → OTP → token stored).
- [ ] App shell: sidebar + top bar (Section 6.2).
- [ ] `/patients` list + search, `/patients/new` form (React Hook Form + Zod), `/patients/:id` detail + history timeline.
- **Done when:** doctor logs in on web, registers a patient, sees them in the list.

### Day 5 — Doctor web app: consultation + dashboard
- [ ] `/consult/:patientId` — complaint, vitals grid, ICD-10 diagnosis chips, Rx builder with drug autocomplete, **right-rail patient history**.
- [ ] Save consultation → create prescription → "Save + WhatsApp" button → calls send endpoint → success toast.
- [ ] PDF preview / download button.
- [ ] `/` dashboard home: KPI cards + live OPD queue (from `/doctors/dashboard`).
- **Done when:** the entire core workflow works end-to-end in the browser. **This is the demoable milestone.**

### Day 6 — Appointments, billing, patient view
- [ ] `/appointments` week calendar + add-slot modal; book patient into slot.
- [ ] `/billing` list + mark-paid.
- [ ] Patient web view: `/p/login`, `/p` home (active Rx + next appt), `/p/prescriptions/:id` + PDF, `/p/records` timeline.
- [ ] Patient onboarding link: when Rx is sent, the WhatsApp message (mock) includes a `/p/login` deep link.
- **Done when:** a patient can log in and see the prescription the doctor just sent.

### Day 7 — Harden, deploy, demo
- [ ] Bug-fix pass from Day 5–6 testing. Fix the top crashes.
- [ ] Wire real WATI + Razorpay if credentials available (else keep mocks — pilot can demo with mocks).
- [ ] Dockerfile (multi-stage) for backend; build frontend static bundle.
- [ ] Deploy backend to AWS ECS Fargate (Mumbai) OR a single EC2/Render instance for the demo; Postgres on RDS; frontend on S3+CloudFront or Vercel.
- [ ] Seed a clean demo doctor + 3 patients. Smoke-test the full flow on the deployed URL.
- [ ] Write a 1-page README: how to run locally, env vars, demo credentials.
- **Done when:** the full flow works on a public URL you can show to a doctor.

> **Reality check:** Days 1–5 produce the core demoable product. Days 6–7 add breadth and deploy. If you fall behind, the cut order is: analytics → billing UI → appointments calendar → patient web view. Never cut: auth, patient registration, consultation, prescription PDF+send. That core is the pilot.

---

## 8. Coding conventions (the agent must follow these)

### Backend
- Package by feature: `com.healthsaas.auth`, `.patient`, `.consultation`, `.prescription`, `.appointment`, `.billing`, `.common`.
- Layers per feature: `Controller` → `Service` (interface + impl) → `Repository`. DTOs in `dto/`, entities in `entity/`.
- Never expose JPA entities over the API — always map to DTOs via MapStruct.
- All external integrations behind an interface with a `Mock*` impl selected by Spring profile (`dev` = mocks, `prod` = real).
- Use constructor injection (Lombok `@RequiredArgsConstructor`). No field injection.
- Validate all request bodies with `@Valid` + Jakarta annotations.
- Use Java 21 virtual threads for the embedded server: `spring.threads.virtual.enabled=true`.
- Timestamps always `TIMESTAMPTZ` / `OffsetDateTime`, UTC.
- Money always `BigDecimal`, never `double`.
- Secrets via environment variables / Spring config — never hardcoded. Provide `.env.example`.

### Frontend
- Feature folders: `features/auth`, `features/patients`, `features/consultation`, etc.
- Shared `lib/apiClient.ts`, `lib/types.ts` (mirror backend DTOs), `lib/i18n.ts`.
- All server calls through React Query hooks (`usePatients`, `useCreatePrescription`). No raw fetch in components.
- Forms: React Hook Form + Zod schemas colocated with the form.
- No business logic in components — put it in hooks or `lib/`.
- All user-facing strings through i18next (`t('...')`), Hindi keys primary.
- Tailwind only; no inline style objects except dynamic values.

### Git
- One task = one commit. Conventional commits: `feat:`, `fix:`, `chore:`, `test:`.
- Keep `main` always green (builds + tests pass).

### General
- Prefer boring, working code over clever code. This is a 7-day pilot.
- Add `// TODO(review):` for anything you simplified or guessed.
- Do not add dependencies not listed in Section 3 without a `// TODO(review):` note explaining why.

---

## 9. Definition of done — acceptance criteria

The pilot is "done" when a person can do ALL of the following on the deployed URL:

1. **Doctor logs in** with a phone number and OTP (OTP visible in logs/console for the demo).
2. **Doctor registers a new patient** with name, phone, age, gender, allergies.
3. **Doctor starts a consultation**: enters complaint, vitals, picks an ICD-10 diagnosis, adds 2 medicines via autocomplete.
4. **Doctor saves & sends the prescription** — a PDF is generated and (mock or real) sent to the patient's WhatsApp; a success confirmation shows.
5. **Doctor downloads the prescription PDF** and it renders correctly (clinic header, patient, medicines, advice).
6. **Doctor views the patient's history** and sees this visit and any prior ones.
7. **Doctor books an appointment** for the patient and sees it on the calendar. *(P1 — may slip to mock)*
8. **Doctor generates a bill** and marks it paid. *(P1)*
9. **Patient logs in** with their phone + OTP and **sees the prescription** the doctor sent, with a downloadable PDF.
10. The backend has **integration tests passing** for auth, patient creation, and the consultation→prescription flow.

Criteria 1–6 and 9 are **must-pass**. 7, 8 may be mocked/partial if time runs out.

---

## 10. Explicitly deferred to post-pilot (do NOT build now)

| Deferred item | When | Why deferred |
|---------------|------|--------------|
| ABDM / ABHA linking | Month 4+ | Needs sandbox + production credentials (4–8 wks) and CERT-IN audit. |
| HIE-CM consent flow | Month 4+ | Depends on ABDM. |
| NHCX insurance claims | Month 5+ | Depends on ABDM production. |
| FHIR R4 data model | Month 4+ | Pilot uses simple relational + JSONB; migrate later. |
| Hospital admin portal | Month 4+ | Different user type; not needed to validate core. |
| Insurance / TPA portal | Month 5+ | Depends on NHCX. |
| Offline-first sync | Month 4+ | Adds large complexity; pilot is online-only. |
| Native iOS app | Later | Android + web cover the pilot market. |
| Lab report OCR | Later | Manual upload is enough for pilot. |
| Medication reminder engine | Stretch | Nice-to-have, not core to validation. |
| Analytics dashboards | Stretch | Not needed to prove the core workflow. |

> When ABDM is added later, the migration path is: extract the integration into its own service, swap SQS-style async for Kafka, add a HAPI FHIR server, and complete CERT-IN WASA. The pilot's clean module boundaries make this clean. **None of that is this week's job.**

---

## 11. Environment & secrets

Provide a `.env.example` (backend) and `.env.example` (frontend). Required vars:

**Backend**
```
DB_URL=jdbc:postgresql://localhost:5432/healthsaas
DB_USER=healthsaas
DB_PASSWORD=...
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=change-me-min-32-chars
JWT_EXPIRY_MINUTES=720
SPRING_PROFILES_ACTIVE=dev          # dev = mock WhatsApp/SMS/payments
WATI_API_KEY=                       # optional in dev
WATI_BASE_URL=
RAZORPAY_KEY_ID=                    # optional in dev
RAZORPAY_KEY_SECRET=
UPLOAD_DIR=./uploads                # local PDF storage in dev; S3 in prod
```

**Frontend**
```
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_DEFAULT_LANG=hi
```

In `dev` profile everything runs with mocks — **no third-party credentials required to build and demo locally.** This is important: the agent must be able to run the full flow end-to-end with zero external accounts.

---

## 12. Quick-start commands (put these in README)

```bash
# 1. Start infra
docker compose up -d              # postgres + redis

# 2. Backend
cd backend
cp .env.example .env
./mvnw spring-boot:run            # runs migrations, starts on :8080
# Swagger: http://localhost:8080/swagger-ui.html

# 3. Frontend
cd frontend
cp .env.example .env
npm install && npm run dev        # starts on :5173

# Demo login: request OTP for the seeded doctor phone, read OTP from backend logs, verify.
```

---

## 13. First action for the AI agent

Start with **Day 1, task 1**: scaffold the Spring Boot project and Docker Compose, then write the Flyway migrations from Section 4 exactly as specified, then verify the schema builds against the Dockerized Postgres. Commit. Then proceed to the JWT/OTP auth flow. Do not skip ahead to the frontend until the backend auth flow returns a working JWT.

**Build the core (auth → patient → consultation → prescription PDF → send) before anything else. That vertical slice is the pilot.**
