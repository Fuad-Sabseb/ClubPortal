# Implementation Phases

8 incremental phases delivering the full JUSU Student Club Management and Membership Portal.

---

## Phase 1: Auth, RBAC, Security & App Shell
**Goals:** Secure authentication, role-based access control, audit logging foundation, and the responsive UI shell.
- **Backend Tasks:**
  - Add `002_auth_and_constraints.sql` (`refresh_tokens`, `votes.position` check).
  - Build `auth.middleware.ts` (`requireAuth`, `requireRole`, `requireClubLeader`, `requireAssignedAdvisor`), `validate.middleware.ts` (Zod), `rateLimit.middleware.ts`, and `audit.service.ts`.
  - Implement `/api/auth/*` (`register`, `login` with 5-attempt lockout, `refresh`, `logout`, `me`, `password`) and `/api/users/*`.
- **Frontend Tasks:**
  - Build typed `apiClient` with automatic JWT refresh retry.
  - Build `AuthContext`, `ProtectedRoute`, `LoginPage`, and `RegisterPage` with inline validation.
  - Build `AppLayout` (persistent top header with logos, global search `Ctrl+F`, notification bell `Alt+N`, profile menu, collapsible sidebar, floating `?` Help modal, `Esc` modal close, top-right toast provider).
- **Acceptance Criteria:**
  - Users can register (unique email enforced), log in, lock out after 5 failed attempts, refresh tokens, and see role-appropriate navigation.

## Phase 2: Club Directory, Categories & Advisor Assignment
**Goals:** Full public/student club discovery experience and Student Union club/advisor management.
- **Backend Tasks:**
  - Implement `/api/categories`, `/api/clubs`, `/api/clubs/:idOrSlug`, `/api/clubs/:id/advisors`, and `/api/uploads` (Multer, 5 MB limit).
- **Frontend Tasks:**
  - Build `ClubDiscoveryPage` matching Figure 6 (Hero `"Find your community at Jimma University"`, left Categories checkbox rail, 3-column club card grid with logos, mission snippets, member counts).
  - Build `ClubDetailPage` (header, advisors, overview, tabbed workspace) and Admin Club/Advisor assignment modal.
- **Acceptance Criteria:**
  - All 20 seeded JUSU clubs are searchable and filterable by category; Admins can create/edit clubs and assign ≥ 1 Faculty Advisor.

## Phase 3: Membership Lifecycle & 5-Club Cap (BR-3, BR-4)
**Goals:** End-to-end membership application, leader/union review, role assignment, and 5-active-club enforcement.
- **Backend Tasks:**
  - Implement `/api/memberships/my` and `/api/clubs/:clubId/memberships/*` (`apply`, `review`, `role`, `leave`) using `withTransaction` + `SELECT ... FOR UPDATE` on `users` to prevent race conditions on the 5-club cap.
- **Frontend Tasks:**
  - Add `"Join Club"` / `"Leave Club"` actions with live `x / 5` active club counter and status badges (`Pending`, `Active`, `Rejected`, `Inactive`).
  - Build Club Leader Membership Roster & Pending Requests table with filterable statuses and Approve (green) / Reject (red + reason) actions.
- **Acceptance Criteria:**
  - Students cannot exceed 5 active clubs (tested under concurrent approval); leaders can approve/reject and assign `president`/`vice_president`/`secretary`/`treasurer` roles.

## Phase 4: Event Management, Multi-Stage Approval & Attendance (BR-5)
**Goals:** Event creation, Faculty Advisor & Student Union approval workflow, calendar, RSVP, and attendance check-in.
- **Backend Tasks:**
  - Implement `/api/events/*` and `/api/clubs/:clubId/events`: `draft -> pending_advisor -> (pending_union if is_major) -> approved | rejected`.
  - Implement RSVP (capacity check) and attendance check-in endpoints.
- **Frontend Tasks:**
  - Build `EventsPage` (List + Calendar view), `CreateEventModal` (date/time pickers, `is_major` toggle, banner upload, `Ctrl+S` save), and `EventDetailPage` (RSVP button + leader attendance check-in list).
  - Build Faculty Advisor & Student Union Event Approval Queues.
- **Acceptance Criteria:**
  - Minor events publish after Advisor approval; major events require Advisor then Student Union approval; students can RSVP and leaders can check in attendees.

## Phase 5: Budget Requests & Financial Tracking (BR-5, BR-8, BR-9)
**Goals:** Budget request approval pipeline and transparent income/expense ledger with receipts.
- **Backend Tasks:**
  - Implement `/api/budgets/*`, `/api/clubs/:clubId/budgets`, `/api/clubs/:clubId/transactions`, and `/api/clubs/:clubId/semester-report` (threshold `MAJOR_BUDGET_THRESHOLD_ETB=5000`).
- **Frontend Tasks:**
  - Build `FinancePage` / Club Finance tab: Budget Request form + status badges, Income/Expense ledger with ETB currency formatting, receipt upload/preview, balance summary cards, and `"Submit Semester Report"` action.
  - Add pending budgets to Faculty Advisor & Student Union approval queues.
- **Acceptance Criteria:**
  - Budgets ≥ 5,000 ETB escalate from Advisor to Student Union; transactions update club balance and can be marked reported to the Union.

## Phase 6: Club Elections & Voting (BR-6, BR-10)
**Goals:** Transparent, timeline-enforced club elections with candidate validation and 1-vote-per-position integrity.
- **Backend Tasks:**
  - Implement `/api/clubs/:clubId/elections` and `/api/elections/:id/*` (`nominate`, `validate`, `vote`, `results`), enforcing active membership and unique `(election_id, position, voter_id)` constraints.
- **Frontend Tasks:**
  - Build `ElectionsPage` / Club Elections tab: election creation form, timeline/phase banner, self-nomination modal, candidate validation list, per-position voting ballot, and Recharts results breakdown.
- **Acceptance Criteria:**
  - Only active club members can nominate/vote; duplicate votes for the same position are rejected with `409`; results tally accurately.

## Phase 7: Announcements, Notifications, Tasks & Dashboards
**Goals:** Centralized communication, in-app + email notifications, task tracking, and role-specific dashboards.
- **Backend Tasks:**
  - Implement `/api/announcements`, `/api/clubs/:clubId/tasks`, `/api/notifications/*`, and `notification.service.ts` (in-app DB inserts + optional `nodemailer` SMTP).
- **Frontend Tasks:**
  - Build Notification Drawer (`Alt+N`), Announcements feed, and Club Tasks board (`todo` / `in_progress` / `completed`).
  - Build `DashboardPage` tailored per role (Student summary, Club Leader 4-KPI bar + split Activity Feed / Pending Actions, Faculty Advisor queue, Student Union 20-club oversight directory).
- **Acceptance Criteria:**
  - Key actions trigger real-time in-app notifications; leaders can assign/complete tasks; each role sees its dedicated dashboard.

## Phase 8: Reporting, PDF/Excel Exports, Audit Logs & Hardening
**Goals:** University-wide analytics, PDF/Excel exports, audit log viewer, and automated test coverage.
- **Backend Tasks:**
  - Implement `/api/reports/overview`, `/api/reports/clubs/:clubId`, `/api/reports/export/pdf` (`pdfkit`), `/api/reports/export/excel` (`exceljs`), and `/api/audit-logs`.
  - Expand `seed.ts` with sample events, budgets, transactions, announcements, and tasks.
  - Write Vitest + Supertest integration tests for auth, 5-club cap, event/budget approvals, and election voting.
- **Frontend Tasks:**
  - Build `ReportsPage` with Recharts bar/pie charts and `"Export PDF"` / `"Export Excel"` download buttons, plus Admin `AuditLogsPage`.
- **Acceptance Criteria:**
  - PDF and `.xlsx` reports download cleanly; all integration tests pass; `npm run build` succeeds for both `client` and `server`.
