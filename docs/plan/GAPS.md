# Requirements Gaps, Contradictions & Resolutions

This document catalogs every contradiction, omission, or ambiguity found in `OOSE final.pdf` and defines the engineering resolution adopted for the portal.

---

## 1. Faculty Advisor Missing from RBAC Table (Table 7)
- **PDF Issue:** Section 3.4.5, Table 7 (*Users Access Level*, p. 42) lists only three roles: `Student`, `Club Leader`, and `Student Union`. However, Sections 1.7, 1.9, 2.1.2, 2.5.1.1, 2.5.1.5, and 3.5.1 explicitly define **Faculty Advisor** as a core actor who monitors assigned clubs and approves events and budgets.
- **Resolution:** Include `faculty_advisor` as a first-class system role in RBAC middleware, database `users.role`, and UI routing, scoped to clubs assigned in `club_advisors`.

## 2. Club Leader: Global Role vs. Per-Club Position
- **PDF Issue:** Section 3.4.4 (p. 39) models `User.Role` as `(Student, Leader, Admin)`, while Section 2.1.2 (p. 16) and the Class Diagram (p. 31) describe Club Leaders as students holding club-specific offices (`President`, `Vice President`, `Secretary`, `Treasurer`). A student can be President of Club A and a regular member of Club B.
- **Resolution:** Keep `users.role` as `'student' | 'faculty_advisor' | 'student_union_admin'`. Represent club leadership in `memberships.club_role` (`'member' | 'president' | 'vice_president' | 'secretary' | 'treasurer'`). Authorization checks for club-leader actions verify an `active` membership in that specific `club_id` with `club_role != 'member'` (or `student_union_admin` override).

## 3. Event Entity Missing `status` and Approval Fields
- **PDF Issue:** Persistent Modeling (§3.4.4, p. 40) and Table 6 ER Diagram (p. 41) define `Event` with only `Event ID, Event Name, Date, Location, Description`. Meanwhile, Figure 4 (*Activity Diagram: Event Management*, p. 30) and BR-5 require a multi-stage approval workflow (`draft`, `pending_advisor`, `pending_union`, `approved`, `rejected`, `cancelled`), revision loops, and start/end times.
- **Resolution:** Add `status`, `is_major`, `start_time`, `end_time`, `capacity`, `banner_url`, `created_by`, `advisor_reviewed_by`, `advisor_reviewed_at`, `union_reviewed_by`, `union_reviewed_at`, and `review_notes` to `events`.

## 4. Membership Entity Missing `status` Field & State Reconciliation
- **PDF Issue:** Persistent Modeling (§3.4.4, p. 40) and Table 6 ER Diagram (p. 41) list `Membership ID, User ID, Club ID, Role in Club, Join Date` without a `status` column. Yet Figure 3 (*State Diagram: Membership Status*, pp. 28–29) defines 6 states: `New`, `Pending`, `Approved`, `Rejected`, `Active`, `Inactive`.
- **Resolution:**
  - Add `status` to `memberships`.
  - `New` represents the unsubmitted application state in the UI before saving.
  - `Approved` immediately activates the membership (`status = 'active'`, setting `reviewed_at` and `joined_at`) per Figure 3 (`Approved -> Active (system activation)`), or optionally can be stored as `'approved'` if manual activation is ever needed. Keeping `'pending' | 'active' | 'rejected' | 'inactive'` in DB with `reviewed_at` + `joined_at` satisfies the state diagram cleanly without a dead intermediate state.

## 5. Budgets, Financial Transactions & Elections Missing from ER Diagram
- **PDF Issue:**
  - `Budget` appears in the Class Diagram (p. 31) and BR-5/8/9, and `Financial Tracker` appears in Table 9 (p. 46), but neither `budget_requests` nor `financial_transactions` exists in §3.4.4 or Table 6 ER diagram (p. 41).
  - `Elections` appear in BR-6, BR-10, and §2.4.1, but no `elections`, `election_candidates`, or `votes` entities exist in §3.4.4 or Table 6.
  - Announcements, Notifications, Tasks (work-done reporting), and Audit Logs are required in §1.8, §2.4.1, and §2.4.2, yet are absent from the ER diagram.
- **Resolution:** Include all missing tables (`club_advisors`, `event_registrations`, `budget_requests`, `financial_transactions`, `elections`, `election_candidates`, `votes`, `announcements`, `notifications`, `club_tasks`, `audit_logs`, `refresh_tokens`) in `DATABASE.md` and migrations.

## 6. BR-3 "Max 5 Active Clubs" Race Condition & Pending Requests
- **PDF Issue:** Appendix 2 (p. 51) checks `SELECT COUNT(*) FROM memberships WHERE user_id = ? AND status = 'active'`. If a student in 4 active clubs submits 3 pending applications and two leaders approve simultaneously, the student could end up in 6 active clubs.
- **Resolution:** Enforce the `< 5` check inside a PostgreSQL transaction (locking the user's `users` row with `SELECT ... FOR UPDATE`) both when **submitting** a join request and when **approving** a pending request. Reject approval with `409 Conflict` if the student already has 5 active clubs.

## 7. Undefined Threshold for "Major" Events and Budgets (BR-5)
- **PDF Issue:** BR-5 states: *"All major events and budget requests must receive approval from the Faculty Advisor and/or Student Union before implementation"*, without defining what qualifies as "major" or when Student Union approval is mandatory.
- **Resolution:**
  - Events: `is_major` boolean flag on `events`. Minor events (`is_major = false`) are published upon Faculty Advisor approval (`pending_advisor -> approved`). Major events (`is_major = true`) escalate to Student Union (`pending_advisor -> pending_union -> approved`).
  - Budgets: Requests `< MAJOR_BUDGET_THRESHOLD_ETB` (5,000 ETB, configurable via `.env`) are approved by the Faculty Advisor; requests `>= 5000 ETB` escalate to Student Union (`pending_advisor -> pending_union -> approved`).

## 8. Technology Stack & Cost Table Inconsistencies
- **PDF Issue:**
  - §3.4.4 (p. 39) mentions *"PostgreSQL or MongoDB"*; §3.5.2.1 (p. 44) mentions *"Bootstrap or Material UI"*.
  - Table 3 (p. 8) lists System Maintenance as `50000` ETB/year in the row while summing Total to `=11,000/year` (matching Table 1's `5000` ETB/year).
- **Resolution:** Use the repository's established stack: **React + TypeScript + Vite + Tailwind CSS** (frontend) and **Node.js + Express + TypeScript + PostgreSQL** (backend). Note the typo in Table 3 for documentation accuracy.

## 9. Missing UI Specifications for Core Workflows
- **PDF Issue:** §2.5.1.7 and §3.5.5 only detail Login, Registration, Club Discovery, Club Leader Dashboard, and Student Union Oversight. They omit screens for Club Detail, Event Detail/Check-in, Faculty Advisor Approval Queue, Budget/Finance Ledger, and Elections/Voting.
- **Resolution:** Design these views in `UI_ANALYSIS.md` and `PHASES.md` using the semantic button standards, 12-column grid, and role-based navigation defined in §3.5.

## 10. Club–Advisor Cardinality (BR-2 vs. Class Diagram)
- **PDF Issue:** BR-2 states *"Every registered club must have at least one assigned Faculty Advisor"*, whereas the Class Diagram (p. 31) shows `1` FacultyAdvisor per `1` Club.
- **Resolution:** Model as a many-to-many join table `club_advisors (club_id, advisor_user_id)` so a club can have 1 or more advisors and an advisor can oversee multiple clubs.
