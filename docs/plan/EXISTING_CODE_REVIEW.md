# Existing Code Review

Review of the current scaffold in `/client`, `/server`, and root configuration files against `OOSE final.pdf`.

---

## 1. What the Scaffold Already Covers

### Root Workspace
- `package.json`: Configured as an npm workspaces monorepo (`server`, `client`) with `concurrently` scripts (`dev`, `dev:server`, `dev:client`, `build`, `migrate`, `seed`, `test`).
- `.env.example`: Defines all key environment variables (`PORT`, `CLIENT_URL`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MAX_LOGIN_ATTEMPTS=5`, `LOCKOUT_MINUTES=15`, `MAX_ACTIVE_CLUBS=5`, `MAJOR_BUDGET_THRESHOLD_ETB=5000`, `UPLOAD_DIR`, `MAX_FILE_SIZE_MB=5`, optional `SMTP_*`).

### Backend (`/server`)
- **Dependencies (`server/package.json`):** Production packages (`express`, `pg`, `bcryptjs`, `jsonwebtoken`, `zod`, `multer`, `helmet`, `cors`, `express-rate-limit`, `nodemailer`, `pdfkit`, `exceljs`, `dotenv`) and test packages (`vitest`, `supertest`, `tsx`, `typescript`) are already declared.
- **Config (`server/src/config/env.ts`, `db.ts`):** Typed environment loader and PostgreSQL `Pool` with `query()`, `withTransaction()`, and `checkDatabaseHealth()`.
- **App Entry (`server/src/app.ts`, `server.ts`):** Express setup with `helmet`, `cors`, JSON/URL-encoded body parsers, static `/uploads` serving, `GET /api/health`, and 404/500 handlers.
- **Migrations (`server/src/db/migrate.ts`, `001_initial_schema.sql`):** Idempotent migration runner tracking `schema_migrations`, plus initial schema creating 16 tables (`users`, `categories`, `clubs`, `club_advisors`, `memberships`, `events`, `event_registrations`, `budget_requests`, `financial_transactions`, `elections`, `election_candidates`, `votes`, `announcements`, `notifications`, `club_tasks`, `audit_logs`) and 6 performance indexes.
- **Seed (`server/src/db/seed.ts`):** Seeds 8 categories, all 20 official JUSU clubs from PDF §2.1, 6 sample users (1 Student Union Admin, 2 Faculty Advisors, 3 Students), >= 1 Faculty Advisor per club, and 4 sample memberships.

### Frontend (`/client`)
- **Dependencies (`client/package.json`):** React 18, `react-router-dom` v6, `@tanstack/react-query` v5, `lucide-react`, `recharts`, `zod`, Tailwind CSS v3, Vite v6, TypeScript.
- **Setup (`vite.config.ts`, `main.tsx`, `tailwind.config.js`, `index.html`):** Vite proxy for `/api` and `/uploads` to `http://localhost:5000`, `QueryClientProvider`, `BrowserRouter`, Inter font configuration.
- **Placeholder (`client/src/App.tsx`):** Basic health check card verifying `/api/health`.

---

## 2. What Is Missing

### Backend
- **Middleware:** JWT authentication (`requireAuth`), RBAC (`requireRole`, `requireClubLeader`, `requireAssignedAdvisor`), Zod request validation, Multer file upload middleware (logos, banners, receipts), rate limiting, and error classes.
- **API Routes & Services:** Zero domain endpoints exist yet (only `/api/health`). Missing modules for:
  - Auth (register, login, refresh, logout, profile, password change)
  - Users & Role/Advisor administration
  - Clubs & Categories
  - Memberships (apply, approve/reject, leave, role assignment, BR-3 5-club cap)
  - Events (CRUD, submit, advisor/union approval, RSVP, attendance check-in)
  - Budgets & Financial Transactions (submit, advisor/union approval, ledger, receipts, balance)
  - Elections (create, nominate, validate candidate, vote, publish results)
  - Announcements, Club Tasks & Notifications (in-app + optional SMTP email)
  - Reports & Exports (JSON analytics, PDF via `pdfkit`, Excel via `exceljs`)
  - Audit Log recording & viewing
- **Tests:** No unit or integration tests exist in `server/`.

### Frontend
- **Auth & State:** Auth context/provider, token refresh handling, protected routes, role-aware navigation.
- **API Client:** Typed fetch/API wrapper with automatic Bearer token injection and error normalization.
- **Layout Shell:** Persistent top header (logos, global search, notifications bell/drawer, profile menu), collapsible sidebar, responsive 12-column grid, floating Help modal/button, keyboard shortcuts (`Ctrl+S`, `Ctrl+F`, `Esc`, `Alt+N`), toast notifications.
- **Pages & Features:** Login, Register, Club Discovery (public/student), Club Detail, My Clubs, Club Leader Dashboard, Faculty Advisor Approval Queue, Student Union Oversight & Analytics, Event Calendar & Detail/Check-in, Budget & Financial Tracker, Elections & Voting, Notifications, Reports/Export, and Profile/Settings.

---

## 3. Migration Conflicts & Schema Gaps vs. PDF

| Area | Observation in `001_initial_schema.sql` | Conflict / Gap with PDF | Recommended Action |
| :--- | :--- | :--- | :--- |
| **`memberships.status`** | `CHECK (status IN ('pending', 'active', 'rejected', 'inactive'))` | PDF Figure 3 (p. 28–29) lists `New`, `Pending`, `Approved`, `Rejected`, `Active`, `Inactive`. | Keep `'pending' \| 'active' \| 'rejected' \| 'inactive'` as persisted states (`New` is pre-submit; `Approved` auto-activates to `Active` with `reviewed_at` & `joined_at`) — document this explicitly. |
| **`users.role`** | `CHECK (role IN ('student', 'faculty_advisor', 'student_union_admin'))` | PDF §3.4.4 lists `Role (Student, Leader, Admin)` and omits `Faculty Advisor` in Table 7. | Keep `001_initial_schema.sql` design; club leadership is cleanly modeled via `memberships.club_role`. |
| **Refresh Tokens** | No `refresh_tokens` table exists, though `.env.example` configures `JWT_REFRESH_SECRET` and `JWT_REFRESH_EXPIRES_IN=7d`. | Needed for secure logout, token rotation, and session management (§2.5.1.2 / §3.4.5). | Add `refresh_tokens` table in `002_auth_and_constraints.sql`. |
| **`votes` integrity** | `votes.position` has no `CHECK` constraint and does not verify `candidate_id` matches `(election_id, position)`. | BR-6 requires strict 1-vote-per-position integrity. | Add `CHECK (position IN ('president', 'vice_president', 'secretary', 'treasurer'))` and composite FK or service-level + transactional verification. |
| **Seed completeness** | `seed.ts` only seeds categories, 20 clubs, 6 users, advisors, and 4 memberships. | Testing events, budgets, elections, announcements, tasks, and reports requires sample data. | Expand `seed.ts` (or add a dev seed) with sample events, budget requests, transactions, announcements, and tasks. |
