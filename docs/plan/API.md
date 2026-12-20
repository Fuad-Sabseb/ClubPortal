# REST API Contract

**Base URL:** `/api`  
**Auth:** Bearer JWT (`Authorization: Bearer <accessToken>`)  
**Standard Error Shape:** `{ "error": string, "details"?: unknown }`  
**Pagination Shape:** `{ "data": T[], "pagination": { "page": number, "limit": number, "total": number } }`

---

## 1. Health & Uploads

| Method | Path | Roles | Request | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | — | `200`: `{ status, service, database, timestamp }` |
| `POST` | `/uploads` | Authenticated | `multipart/form-data` (`file`, `folder`: `logos\|banners\|receipts`) | `201`: `{ url, filename, size, mimeType }` (max 5 MB, jpg/png/webp/pdf) |

---

## 2. Authentication (`/api/auth`)

| Method | Path | Roles | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | `{ fullName, studentId, username, email, department, phone?, password }` | `201`: `{ user, accessToken, refreshToken }` |
| `POST` | `/auth/login` | Public | `{ identifier (email or username), password }` | `200`: `{ user, accessToken, refreshToken }` (`423` if locked) |
| `POST` | `/auth/refresh` | Public | `{ refreshToken }` | `200`: `{ accessToken, refreshToken }` |
| `POST` | `/auth/logout` | Authenticated | `{ refreshToken }` | `200`: `{ message }` |
| `GET` | `/auth/me` | Authenticated | — | `200`: `{ user, memberships[] }` |
| `PATCH` | `/auth/password` | Authenticated | `{ currentPassword, newPassword }` | `200`: `{ message }` |

---

## 3. Users & Admin (`/api/users`)

| Method | Path | Roles | Request / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/users` | `student_union_admin` | `?role=&search=&page=&limit=` | Paginated `User[]` |
| `PATCH` | `/users/:id/role` | `student_union_admin` | `{ role: 'student'\|'faculty_advisor'\|'student_union_admin', isActive? }` | `200`: `{ user }` |

---

## 4. Categories & Clubs (`/api/categories`, `/api/clubs`)

| Method | Path | Roles | Request / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/categories` | Public | — | `200`: `{ categories[] }` |
| `GET` | `/clubs` | Public | `?search=&category=&activeOnly=true&page=&limit=` | Paginated `Club[]` (includes `memberCount`, `categoryName`, `advisors[]`) |
| `GET` | `/clubs/:idOrSlug` | Public | — | `200`: `{ club, advisors[], memberCount, myMembership? }` |
| `POST` | `/clubs` | `student_union_admin` | `{ name, slug?, description, mission?, categoryId, logoUrl?, advisorUserIds[] (>=1) }` | `201`: `{ club }` |
| `PATCH` | `/clubs/:id` | `student_union_admin`, Club Leader (`club_id`) | `{ name?, description?, mission?, categoryId?, logoUrl?, complianceStatus?, isActive? }` | `200`: `{ club }` |
| `PUT` | `/clubs/:id/advisors` | `student_union_admin` | `{ advisorUserIds: string[] (>=1) }` | `200`: `{ advisors[] }` |

---

## 5. Memberships (`/api/memberships`, `/api/clubs/:clubId/memberships`)

| Method | Path | Roles | Request / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/memberships/my` | Authenticated | `?status=` | `200`: `{ memberships[], activeCount, maxAllowed: 5 }` |
| `GET` | `/clubs/:clubId/memberships` | Club Leader, Assigned Advisor, `student_union_admin` | `?status=&role=&search=` | `200`: `{ memberships[] }` |
| `POST` | `/clubs/:clubId/memberships` | `student` | `{ motivation? }` | `201`: `{ membership }` (`409` if ≥5 active clubs or duplicate open request) |
| `PATCH` | `/clubs/:clubId/memberships/:membershipId/review` | Club Leader (`club_id`), `student_union_admin` | `{ decision: 'approve'\|'reject', rejectionReason? }` | `200`: `{ membership }` (`approve` sets `status='active'`, enforces <5 cap in TX) |
| `PATCH` | `/clubs/:clubId/memberships/:membershipId/role` | Club President (`club_id`), `student_union_admin` | `{ clubRole: 'member'\|'president'\|'vice_president'\|'secretary'\|'treasurer' }` | `200`: `{ membership }` |
| `POST` | `/clubs/:clubId/memberships/leave` | Active Member (`club_id`) | — | `200`: `{ membership }` (`status='inactive'`) |

---

## 6. Events (`/api/events`, `/api/clubs/:clubId/events`)

| Method | Path | Roles | Request / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/events` | Public (approved); Auth (filterable by status for leaders/advisors/union) | `?clubId=&status=&from=&to=&isMajor=&search=&page=&limit=` | Paginated `Event[]` |
| `GET` | `/events/:id` | Public (if approved) / Authorized | — | `200`: `{ event, rsvpCount, myRsvp? }` |
| `POST` | `/clubs/:clubId/events` | Club Leader (`club_id`) | `{ title, description, location, startTime, endTime, isMajor, capacity?, bannerUrl?, submit?: boolean }` | `201`: `{ event }` (`status`: `draft` or `pending_advisor`) |
| `PATCH` | `/events/:id` | Club Leader (`club_id`) | Partial event fields (when `draft` or `rejected`) | `200`: `{ event }` |
| `POST` | `/events/:id/submit` | Club Leader (`club_id`) | — | `200`: `{ event }` (`pending_advisor`) |
| `PATCH` | `/events/:id/review` | Assigned `faculty_advisor` (when `pending_advisor`); `student_union_admin` (when `pending_union` or override) | `{ decision: 'approve'\|'reject', reviewNotes? }` | `200`: `{ event }` (advances `pending_advisor` → `pending_union` if `is_major` else `approved`) |
| `POST` | `/events/:id/rsvp` | Authenticated | `{ rsvpStatus: 'registered'\|'cancelled' }` | `200`: `{ registration }` |
| `GET` | `/events/:id/attendance` | Club Leader, Assigned Advisor, `student_union_admin` | — | `200`: `{ registrations[] }` |
| `PATCH` | `/events/:id/attendance/:userId` | Club Leader (`club_id`) | `{ attended: boolean }` | `200`: `{ registration }` |

---

## 7. Budgets & Financial Transactions (`/api/budgets`, `/api/clubs/:clubId/transactions`)

| Method | Path | Roles | Request / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/budgets` | Club Leader (own club), `faculty_advisor` (assigned), `student_union_admin` (all) | `?clubId=&status=&semester=` | `200`: `{ budgets[] }` |
| `POST` | `/clubs/:clubId/budgets` | Club Leader (`club_id`) | `{ title, description, requestedAmount, semester, eventId? }` | `201`: `{ budget }` (`status='pending_advisor'`) |
| `PATCH` | `/budgets/:id/review` | Assigned `faculty_advisor` (`pending_advisor`); `student_union_admin` (`pending_union` or override) | `{ decision: 'approve'\|'reject', approvedAmount?, reviewNotes? }` | `200`: `{ budget }` (escalates to `pending_union` if `requestedAmount >= 5000`) |
| `GET` | `/clubs/:clubId/transactions` | Club Leader (`club_id`), Assigned Advisor, `student_union_admin` | `?txType=&from=&to=` | `200`: `{ transactions[], summary: { totalIncome, totalExpense, balance } }` |
| `POST` | `/clubs/:clubId/transactions` | Club Leader (`club_id`) | `{ txType: 'income'\|'expense', amount, category, description, txDate, budgetRequestId?, receiptUrl?, reportedToUnion? }` | `201`: `{ transaction }` |
| `PATCH` | `/clubs/:clubId/semester-report` | Club Leader (`club_id`) | `{ notes? }` | `200`: `{ club }` (marks `reported_to_union=true` & updates `last_semester_updated_at`) |

---

## 8. Elections (`/api/elections`, `/api/clubs/:clubId/elections`)

| Method | Path | Roles | Request | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/clubs/:clubId/elections` | Club Member, Advisor, `student_union_admin` | — | `200`: `{ elections[] }` |
| `GET` | `/elections/:id` | Club Member, Advisor, `student_union_admin` | — | `200`: `{ election, candidates[], hasVotedPositions[] }` |
| `POST` | `/clubs/:clubId/elections` | Club Leader (`club_id`), `student_union_admin` | `{ title, description?, nominationStart, nominationEnd, votingStart, votingEnd }` | `201`: `{ election }` |
| `PATCH` | `/elections/:id/status` | Club Leader (`club_id`), `student_union_admin` | `{ status: 'nomination'\|'voting'\|'closed'\|'results_published' }` | `200`: `{ election }` |
| `POST` | `/elections/:id/nominate` | Active Club Member | `{ position, manifesto }` | `201`: `{ candidate }` |
| `PATCH` | `/elections/:id/candidates/:candidateId/validate` | Club Leader (`club_id`), Assigned Advisor, `student_union_admin` | `{ validationStatus: 'validated'\|'rejected' }` | `200`: `{ candidate }` |
| `POST` | `/elections/:id/vote` | Active Club Member | `{ position, candidateId }` | `201`: `{ vote }` (`409` if already voted for position) |
| `GET` | `/elections/:id/results` | Club Member, Advisor, `student_union_admin` | — | `200`: `{ resultsByPosition }` |

---

## 9. Announcements, Tasks & Notifications

| Method | Path | Roles | Request / Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/announcements` | Public (`audience='public'`); Auth (filtered by membership/role) | `?clubId=&page=&limit=` | Paginated `Announcement[]` |
| `POST` | `/announcements` | Club Leader (`club_id`), `student_union_admin` | `{ clubId?, title, body, audience }` | `201`: `{ announcement }` |
| `GET` | `/clubs/:clubId/tasks` | Active Club Member, Advisor, `student_union_admin` | `?status=` | `200`: `{ tasks[] }` |
| `POST` | `/clubs/:clubId/tasks` | Club Leader (`club_id`) | `{ title, description?, assignedTo?, dueDate? }` | `201`: `{ task }` |
| `PATCH` | `/clubs/:clubId/tasks/:taskId` | Club Leader (`club_id`) or Assignee | `{ status?, title?, description?, assignedTo?, dueDate? }` | `200`: `{ task }` |
| `GET` | `/notifications` | Authenticated | `?unreadOnly=true` | `200`: `{ notifications[], unreadCount }` |
| `PATCH` | `/notifications/:id/read` | Authenticated | — | `200`: `{ notification }` |
| `POST` | `/notifications/read-all` | Authenticated | — | `200`: `{ updated }` |

---

## 10. Reports, Exports & Audit Logs

| Method | Path | Roles | Query | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/reports/overview` | `student_union_admin`, `faculty_advisor` (scoped) | `?semester=` | `200`: `{ kpis, membershipTrends[], eventParticipation[], financialSummary[], clubCompliance[] }` |
| `GET` | `/reports/clubs/:clubId` | Club Leader, Assigned Advisor, `student_union_admin` | `?semester=` | `200`: `{ clubReport }` |
| `GET` | `/reports/export/pdf` | Club Leader (own club), Assigned Advisor, `student_union_admin` | `?clubId=&type=summary\|members\|events\|finance` | `application/pdf` binary stream |
| `GET` | `/reports/export/excel` | Club Leader (own club), Assigned Advisor, `student_union_admin` | `?clubId=&type=summary\|members\|events\|finance` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` binary stream |
| `GET` | `/audit-logs` | `student_union_admin` | `?actorId=&entityType=&page=&limit=` | Paginated `AuditLog[]` |
