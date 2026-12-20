# System Requirements Specification

**Project:** Jimma University Student Club Management and Membership Portal (JUSU Portal)  
**Source of Truth:** `OOSE final.pdf` (SEng 2052, May 2026)

---

## 1. Actors & Roles

### 1.1 Student (General User & Club Member)
- **Description:** Any registered Jimma University student. Once approved in a club, becomes an active **Club Member**.
- **Capabilities:**
  - Register and log in with unique university email and Student ID.
  - Browse, search, and filter all 20+ clubs under JUSU.
  - Apply for membership in clubs (up to 5 active clubs simultaneously).
  - View club details, public/member announcements, and event calendars.
  - RSVP to events and have attendance recorded.
  - Receive in-app and email notifications.
  - *(Active Club Members only)* Access member-only resources, vote in club elections, and run for club leadership.

### 1.2 Club Leader (`president`, `vice_president`, `secretary`, `treasurer`)
- **Description:** Active club members holding an executive leadership role within a specific club.
- **Capabilities:**
  - Review, approve, or reject membership join requests for their club.
  - Maintain member rosters and assign/update club roles.
  - Create, edit, and submit club events for Faculty Advisor (and Student Union, if major) approval; track event attendance.
  - Submit budget requests, record income/expense transactions with receipts, and view club financial balances.
  - Create and manage club tasks and post club announcements.
  - Manage club elections (configure timeline, validate candidates, publish results).
  - Update membership and financial records at the end of each semester.

### 1.3 Faculty Advisor
- **Description:** Academic staff member assigned to oversee one or more student clubs (every club must have at least one).
- **Capabilities:**
  - Monitor activities, membership, and compliance of assigned clubs.
  - Review, approve, or reject (with revision notes) event proposals from assigned clubs.
  - Review, approve, or reject budget requests from assigned clubs.
  - Provide guidance and oversight before major items escalate to the Student Union.

### 1.4 Student Union (JUSU) Executive / Admin
- **Description:** Central governing body with overarching oversight across all 20 Jimma University clubs.
- **Capabilities:**
  - Full system administration: manage clubs, categories, users, and Faculty Advisor assignments.
  - Override/approve/reject membership requests if needed.
  - Approve or reject major events and major budget requests (after Faculty Advisor review).
  - Monitor all 20 clubs for activity status, semesterly updates, and document compliance.
  - Audit club financial transactions and reports.
  - Access university-wide analytics dashboards and export PDF/Excel reports.

---

## 2. Functional Requirements

### FR-1: User Registration & Authentication
- **FR-1.1:** Students can register with Full Name, Student ID, Username, unique Email, Department, and Password.
- **FR-1.2:** Duplicate email, username, or Student ID must be rejected with clear inline validation.
- **FR-1.3:** Passwords must meet complexity requirements and be stored hashed (`bcrypt`).
- **FR-1.4:** Users log in via email/username and password; authentication issues short-lived JWT access tokens and refresh tokens.
- **FR-1.5:** Accounts are temporarily locked after repeated failed login attempts (`MAX_LOGIN_ATTEMPTS=5`, `LOCKOUT_MINUTES=15`).
- **FR-1.6:** Role-Based Access Control (RBAC) strictly enforces permissions on every API endpoint and UI view.

### FR-2: Club Directory & Management
- **FR-2.1:** Display a searchable, filterable directory of all 20 official JUSU clubs (including the Student Union umbrella club) with category filters, logos, descriptions, missions, and member counts.
- **FR-2.2:** Student Union Admins can create/edit/deactivate clubs and assign at least one Faculty Advisor to each club.
- **FR-2.3:** Each club has a dedicated detail view showing overview, leadership, members, upcoming events, announcements, and (for authorized roles) budgets/elections/tasks.

### FR-3: Membership Lifecycle
- **FR-3.1:** Students can submit a membership application (with optional motivation) to any active club.
- **FR-3.2:** System enforces a maximum of **5 active clubs** per student.
- **FR-3.3:** Membership follows the lifecycle: `New` (pre-submit) → `Pending` (submitted) → `Approved` / `Rejected` (by Club Leader or Student Union) → `Active` (member) → `Inactive` (student leaves club or is deactivated).
- **FR-3.4:** Club Leaders and Student Union Admins receive notifications on new requests; students receive notifications on approval/rejection.
- **FR-3.5:** Active members can leave a club (`Active` → `Inactive`), freeing a slot under the 5-club cap.

### FR-4: Event Management & Attendance
- **FR-4.1:** Club Leaders can create events (`title`, `description`, `location`, `start_time`, `end_time`, `capacity`, `is_major`, `banner_url`).
- **FR-4.2:** Events follow an approval workflow: `draft` → `pending_advisor` → (if `is_major`: `pending_union`) → `approved` (published) or `rejected` (leader revises and resubmits).
- **FR-4.3:** Published (`approved`) events appear on the global Event Calendar and club pages.
- **FR-4.4:** Students can RSVP (`registered` / `cancelled`) to approved events (respecting optional `capacity`).
- **FR-4.5:** Club Leaders can mark/check in event attendance for registered students.

### FR-5: Budget Requests & Financial Tracking
- **FR-5.1:** Club Leaders (e.g., Treasurer/President) can submit budget requests linked to a semester and optionally to an event.
- **FR-5.2:** Budget requests require Faculty Advisor approval; major budgets (≥ `MAJOR_BUDGET_THRESHOLD_ETB`, default 5,000 ETB) also require Student Union approval.
- **FR-5.3:** Club Leaders record all `income` and `expense` transactions with amount, category, description, date, and optional receipt file upload.
- **FR-5.4:** System computes club balance summaries (total income, total expenses, remaining balance) and tracks whether transactions are reported to the Student Union.

### FR-6: Club Elections & Voting
- **FR-6.1:** Club Leaders/Admins can create elections for club leadership positions (`president`, `vice_president`, `secretary`, `treasurer`) with a strict timeline: `nomination_start < nomination_end <= voting_start < voting_end`.
- **FR-6.2:** Election statuses progress through: `draft` → `nomination` → `voting` → `closed` → `results_published`.
- **FR-6.3:** Active club members can nominate themselves during the nomination period; Club Leaders/Advisors validate candidates (`pending` → `validated` / `rejected`).
- **FR-6.4:** Only active members of the club can vote during the voting period, with at most **one vote per position per member**.
- **FR-6.5:** Results are tallied and published after voting closes.

### FR-7: Communication, Tasks & Notifications
- **FR-7.1:** Club Leaders and Student Union Admins can post announcements scoped to `public`, `members_only`, or `leaders_only`.
- **FR-7.2:** System generates in-app notifications (and optional SMTP email alerts) for membership decisions, event approvals, budget decisions, election stages, and announcements.
- **FR-7.3:** Club Leaders can create and assign club tasks (`todo`, `in_progress`, `completed`) to track work done.

### FR-8: Reporting, Analytics & Audit Trail
- **FR-8.1:** Dashboards provide role-specific KPIs and charts (membership trends, event participation, financial summaries, task completion, club compliance).
- **FR-8.2:** Reports are exportable to **PDF** and **Excel (`.xlsx`)**.
- **FR-8.3:** All critical actions (auth, approvals, financial entries, role changes, votes) are recorded in `audit_logs`.

---

## 3. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Performance** | Common operations (club search, event browse, dashboard load) < 2 seconds; average page load < 3 seconds; 2–5s under peak registration/event load. Skeleton/loading indicators shown if > 2s. |
| **Usability & UI** | Responsive 12-column grid for desktop, tablet, and mobile. New users proficient within 15–30 minutes. Consistent semantic buttons, inline validation, top-right toasts, keyboard shortcuts (`Ctrl+S`, `Ctrl+F`, `Esc`, `Alt+N`), and floating Help button. |
| **Security** | JWT authentication, `bcrypt` password hashing, strict RBAC, input validation (`zod`), rate limiting, account lockout, secure file uploads (type & 5 MB size limit), HTTPS in production, audit logging. |
| **Reliability & Availability** | Target ≥ 99% uptime, transactional DB integrity (`withTransaction`), graceful error handling. |
| **Backup & Recovery** | Automated daily backups, weekly full + incremental backups, Recovery Time Objective (RTO) ≤ 4 hours. |
| **Data Retention** | Indexed PostgreSQL storage maintained for a minimum retention period of **5 years**. |
| **Maintainability** | Modular 3-tier architecture (React/TS client, Express/TS API, PostgreSQL DB) with clean separation of routes, controllers/services, and data access. |

---

## 4. Business Rules (BR)

| ID | Rule | Source |
| :--- | :--- | :--- |
| **BR-1** | All clubs at Jimma University operate under JUSU and are managed by the Student Union. | PDF §2.2 #1 |
| **BR-2** | Every registered club must have at least one assigned Faculty Advisor. | PDF §2.2 #2 |
| **BR-3** | A student can join a maximum of **5 active clubs** simultaneously. | PDF §2.2 #3, App. 2 |
| **BR-4** | Membership requests require approval by the respective Club Leader or Student Union executives. | PDF §2.2 #4 |
| **BR-5** | All major events and budget requests must receive approval from the Faculty Advisor and/or Student Union before implementation. | PDF §2.2 #5 |
| **BR-6** | Only active (approved) members can vote in elections, access member-only resources, or hold leadership positions. | PDF §2.2 #6 |
| **BR-7** | The Student Union has overarching oversight authority over all 20 clubs. | PDF §2.2 #7 |
| **BR-8** | Club leaders must update membership and financial records at the end of each semester. | PDF §2.2 #8 |
| **BR-9** | All financial transactions must be properly documented and reported to the Student Union. | PDF §2.2 #9 |
| **BR-10** | Elections must follow a defined timeline: nomination period, voting period, and result announcement. | PDF §2.2 #10 |
| **BR-11** | Passwords must be hashed/encrypted; login attempts are rate-limited with temporary account lockout. | PDF Table 4 |
| **BR-12** | User email must be unique; password must meet minimum security complexity. | PDF Table 5 |
