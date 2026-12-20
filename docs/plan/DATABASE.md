# Database Schema Design (PostgreSQL)

**Engine:** PostgreSQL 15+ (`pgcrypto` extension for `gen_random_uuid()`)  
**Existing Migration:** `server/src/db/migrations/001_initial_schema.sql`  
**Planned Follow-up Migration:** `002_auth_and_constraints.sql` (adds `refresh_tokens` and `votes.position` check constraint)

---

## 1. Entity-Relationship Overview

```
users ──< memberships >── clubs ──< club_advisors >── users (faculty_advisor)
  │                         │
  │                         ├──< events ──< event_registrations >── users
  │                         ├──< budget_requests ──< financial_transactions
  │                         ├──< elections ──< election_candidates ──< votes
  │                         ├──< announcements
  │                         └──< club_tasks
  ├──< notifications
  ├──< refresh_tokens
  └──< audit_logs
```

---

## 2. Tables & Columns

### 2.1 `users`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `student_id` | `VARCHAR(32)` | `UNIQUE` | Nullable for advisors/admin |
| `username` | `VARCHAR(50)` | `UNIQUE` | |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | |
| `email` | `VARCHAR(150)` | `UNIQUE NOT NULL` | BR-12 |
| `password_hash` | `TEXT` | `NOT NULL` | bcrypt hash |
| `role` | `VARCHAR(30)` | `NOT NULL CHECK (role IN ('student','faculty_advisor','student_union_admin'))` | Global RBAC role |
| `department` | `VARCHAR(120)` | | |
| `phone` | `VARCHAR(30)` | | |
| `failed_login_attempts` | `INTEGER` | `NOT NULL DEFAULT 0` | BR-11 |
| `locked_until` | `TIMESTAMPTZ` | | Temporary lockout timestamp |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

### 2.2 `refresh_tokens` *(New in `002_auth_and_constraints.sql`)*
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | |
| `token_hash` | `TEXT` | `UNIQUE NOT NULL` | SHA-256 of refresh JWT |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | |
| `revoked_at` | `TIMESTAMPTZ` | | Set on logout / rotation |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

### 2.3 `categories`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `name` | `VARCHAR(80)` | `UNIQUE NOT NULL` |
| `slug` | `VARCHAR(80)` | `UNIQUE NOT NULL` |

### 2.4 `clubs`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `name` | `VARCHAR(150)` | `UNIQUE NOT NULL` | |
| `slug` | `VARCHAR(150)` | `UNIQUE NOT NULL` | |
| `description` | `TEXT` | `NOT NULL` | |
| `mission` | `TEXT` | | |
| `logo_url` | `TEXT` | | |
| `category_id` | `INTEGER` | `REFERENCES categories(id) ON DELETE SET NULL` | |
| `is_umbrella` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | `TRUE` for Student Union |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | |
| `compliance_status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'compliant' CHECK (compliance_status IN ('compliant','pending_review','overdue'))` | BR-8 |
| `last_semester_updated_at` | `TIMESTAMPTZ` | | BR-8 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

### 2.5 `club_advisors` (BR-2)
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `club_id` | `UUID` | `NOT NULL REFERENCES clubs(id) ON DELETE CASCADE` |
| `advisor_user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `assigned_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| *Unique* | | `UNIQUE (club_id, advisor_user_id)` |

### 2.6 `memberships` (BR-3, BR-4, BR-6)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | |
| `club_id` | `UUID` | `NOT NULL REFERENCES clubs(id) ON DELETE CASCADE` | |
| `club_role` | `VARCHAR(30)` | `NOT NULL DEFAULT 'member' CHECK (club_role IN ('member','president','vice_president','secretary','treasurer'))` | |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','rejected','inactive'))` | |
| `motivation` | `TEXT` | | |
| `requested_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `reviewed_by` | `UUID` | `REFERENCES users(id) ON DELETE SET NULL` | |
| `reviewed_at` | `TIMESTAMPTZ` | | |
| `rejection_reason` | `TEXT` | | |
| `joined_at` | `TIMESTAMPTZ` | | |
| `deactivated_at` | `TIMESTAMPTZ` | | |
| *Partial Unique* | | `uq_memberships_user_club_open ON (user_id, club_id) WHERE status IN ('pending','active')` | Prevents duplicate open requests |

### 2.7 `events` (BR-5)
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `club_id` | `UUID` | `NOT NULL REFERENCES clubs(id) ON DELETE CASCADE` |
| `created_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `title` | `VARCHAR(160)` | `NOT NULL` |
| `description` | `TEXT` | `NOT NULL` |
| `location` | `VARCHAR(160)` | `NOT NULL` |
| `start_time` | `TIMESTAMPTZ` | `NOT NULL` |
| `end_time` | `TIMESTAMPTZ` | `NOT NULL CHECK (end_time > start_time)` |
| `banner_url` | `TEXT` | |
| `is_major` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `capacity` | `INTEGER` | `CHECK (capacity IS NULL OR capacity > 0)` |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'pending_advisor' CHECK (status IN ('draft','pending_advisor','pending_union','approved','rejected','cancelled'))` |
| `advisor_reviewed_by` | `UUID` | `REFERENCES users(id) ON DELETE SET NULL` |
| `advisor_reviewed_at` | `TIMESTAMPTZ` | |
| `union_reviewed_by` | `UUID` | `REFERENCES users(id) ON DELETE SET NULL` |
| `union_reviewed_at` | `TIMESTAMPTZ` | |
| `review_notes` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 2.8 `event_registrations`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `event_id` | `UUID` | `NOT NULL REFERENCES events(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` |
| `rsvp_status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'registered' CHECK (rsvp_status IN ('registered','cancelled'))` |
| `attended` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `checked_in_at` | `TIMESTAMPTZ` | |
| `registered_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| *Unique* | | `UNIQUE (event_id, user_id)` |

### 2.9 `budget_requests` (BR-5)
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `club_id` | `UUID` | `NOT NULL REFERENCES clubs(id) ON DELETE CASCADE` |
| `submitted_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `event_id` | `UUID` | `REFERENCES events(id) ON DELETE SET NULL` |
| `title` | `VARCHAR(160)` | `NOT NULL` |
| `description` | `TEXT` | `NOT NULL` |
| `requested_amount` | `NUMERIC(12,2)` | `NOT NULL CHECK (requested_amount > 0)` |
| `approved_amount` | `NUMERIC(12,2)` | `CHECK (approved_amount IS NULL OR approved_amount >= 0)` |
| `semester` | `VARCHAR(30)` | `NOT NULL` |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'pending_advisor' CHECK (status IN ('pending_advisor','pending_union','approved','rejected'))` |
| `advisor_reviewed_by` | `UUID` | `REFERENCES users(id) ON DELETE SET NULL` |
| `advisor_reviewed_at` | `TIMESTAMPTZ` | |
| `union_reviewed_by` | `UUID` | `REFERENCES users(id) ON DELETE SET NULL` |
| `union_reviewed_at` | `TIMESTAMPTZ` | |
| `review_notes` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 2.10 `financial_transactions` (BR-8, BR-9)
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `club_id` | `UUID` | `NOT NULL REFERENCES clubs(id) ON DELETE CASCADE` |
| `budget_request_id` | `UUID` | `REFERENCES budget_requests(id) ON DELETE SET NULL` |
| `recorded_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `tx_type` | `VARCHAR(20)` | `NOT NULL CHECK (tx_type IN ('income','expense'))` |
| `amount` | `NUMERIC(12,2)` | `NOT NULL CHECK (amount > 0)` |
| `category` | `VARCHAR(80)` | `NOT NULL` |
| `description` | `TEXT` | `NOT NULL` |
| `receipt_url` | `TEXT` | |
| `tx_date` | `DATE` | `NOT NULL` |
| `reported_to_union` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 2.11 `elections`, `election_candidates`, `votes` (BR-6, BR-10)
- **`elections`**: `id (UUID PK)`, `club_id (FK clubs)`, `created_by (FK users)`, `title`, `description`, `nomination_start`, `nomination_end`, `voting_start`, `voting_end`, `status ('draft'|'nomination'|'voting'|'closed'|'results_published')`, `created_at`. Constraint: `nomination_start < nomination_end AND nomination_end <= voting_start AND voting_start < voting_end`.
- **`election_candidates`**: `id (UUID PK)`, `election_id (FK elections)`, `user_id (FK users)`, `position ('president'|'vice_president'|'secretary'|'treasurer')`, `manifesto`, `validation_status ('pending'|'validated'|'rejected')`, `validated_by (FK users)`, `created_at`. Unique `(election_id, user_id, position)`.
- **`votes`**: `id (UUID PK)`, `election_id (FK elections)`, `candidate_id (FK election_candidates)`, `voter_id (FK users)`, `position ('president'|'vice_president'|'secretary'|'treasurer')`, `cast_at`. Unique `(election_id, position, voter_id)`.

### 2.12 `announcements`, `notifications`, `club_tasks`, `audit_logs`
- **`announcements`**: `id (UUID PK)`, `club_id (FK clubs, nullable for global JUSU announcements)`, `author_id (FK users)`, `title`, `body`, `audience ('public'|'members_only'|'leaders_only')`, `created_at`.
- **`notifications`**: `id (UUID PK)`, `user_id (FK users)`, `type`, `title`, `message`, `link_url`, `is_read (DEFAULT FALSE)`, `created_at`.
- **`club_tasks`**: `id (UUID PK)`, `club_id (FK clubs)`, `assigned_to (FK users)`, `created_by (FK users)`, `title`, `description`, `status ('todo'|'in_progress'|'completed')`, `due_date`, `completed_at`, `created_at`.
- **`audit_logs`**: `id (BIGSERIAL PK)`, `actor_id (FK users)`, `action`, `entity_type`, `entity_id`, `metadata (JSONB)`, `ip_address (INET)`, `created_at`.

---

## 3. Indexes
- `idx_clubs_category_active ON clubs (category_id, is_active)`
- `idx_memberships_user_status ON memberships (user_id, status)`
- `idx_memberships_club_status ON memberships (club_id, status)`
- `idx_events_club_status_start ON events (club_id, status, start_time)`
- `idx_notifications_user_unread ON notifications (user_id, is_read, created_at DESC)`
- `idx_audit_logs_entity_created ON audit_logs (entity_type, entity_id, created_at DESC)`
- `idx_refresh_tokens_user ON refresh_tokens (user_id, revoked_at)` *(in migration 002)*
