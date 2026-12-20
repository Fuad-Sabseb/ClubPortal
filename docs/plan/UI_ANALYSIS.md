# UI & UX Analysis

> **Note on Video Reference (`Screen Recording 2026-12-02 at 3.56.56 in the afternoon.mov`):**  
> The 16-second `.mov` file in the repository shows the Vibecode IDE `Settings` modal (`00:00`–`00:08`) and a black screen (`00:09`–`00:16`), with no StudentPortal application UI visible.  
> Accordingly, this analysis is derived from **Figure 6: Main Page UI (p. 32)** and **Section 3.5: User Interface Design (pp. 44–47)** of `OOSE final.pdf`, aligned with the Tailwind CSS + React + Lucide + Recharts stack in `/client`. If screenshots of an additional UI prototype are provided later, this document can be updated.

---

## 1. Visual Design System & Styling

- **Theme:** Clean light-mode institutional portal (`bg-gray-50` page canvas, `bg-white` cards with `border-gray-200`, subtle `shadow-sm`, `Inter` sans-serif typography).
- **Grid & Responsiveness:** Fluid 12-column responsive grid supporting desktop, tablet, and smartphone viewports.
- **Semantic Button Standards (PDF Table 8, p. 45):**
  - **Primary (Solid Blue — `bg-blue-600 hover:bg-blue-700 text-white`):** Registering, submitting requests, creating events/budgets/elections.
  - **Secondary (Grey Outline — `border-gray-300 bg-white text-gray-700 hover:bg-gray-50`):** Cancelling actions, returning to previous screens, clearing filters.
  - **Success (Solid Green — `bg-green-600 hover:bg-green-700 text-white`):** Approving membership requests, approving events/budgets, confirming financial transactions.
  - **Danger (Solid Red — `bg-red-600 hover:bg-red-700 text-white`):** Rejecting requests, deleting/cancelling events, removing/deactivating members.
- **Feedback & States (PDF §3.5.3):**
  - **Inline Validation:** Red error text (`text-red-600 text-xs mt-1`) directly below invalid form inputs.
  - **Toast Notifications:** Non-intrusive alerts in the top-right corner for confirmations and errors.
  - **Loading States:** Skeleton placeholders or spinners whenever requests exceed 2 seconds.
- **Keyboard Shortcuts (PDF §3.5.2.3):**
  - `Ctrl + S`: Save/submit active form.
  - `Ctrl + F`: Focus global search bar.
  - `Esc`: Close active modal, drawer, or search overlay.
  - `Alt + N`: Toggle notification drawer.

---

## 2. Global Layout Shell (Seen in Figure 6 & §3.5.2.1)

1. **Persistent Top Navigation Header:**
   - **Left:** Jimma University / JUSU emblem + `"JUSU Portal"` brand link.
   - **Center:** Global search input (`"Search clubs, events, or resources..."`, `Ctrl+F` focus).
   - **Right:** Notification bell icon (with unread badge, opens notification drawer) + User profile icon/dropdown (Account Settings, Role badge, Logout; or Login/Register when unauthenticated).
2. **Collapsible Left Sidebar (Authenticated Users):**
   - Core links: `Discover Clubs`, `My Clubs`, `Event Calendar`.
   - Role-conditional links:
     - *Club Leader:* `Leader Dashboard`, `Membership Requests`, `Budget Tracker`, `Tasks & Announcements`, `Elections`.
     - *Faculty Advisor:* `Advisor Approvals` (Events & Budgets), `Assigned Clubs`.
     - *Student Union Admin:* `Union Oversight (20 Clubs)`, `Approvals Queue`, `Analytical Reports`, `User & Club Admin`.
3. **Universal Floating Help Button:**
   - Persistent circular dark button (`?`) fixed at bottom-right (visible in Figure 6, p. 32), opening a Help/FAQ modal with user guide and keyboard shortcuts.

---

## 3. Core Pages & Components

### 3.1 Club Discovery Page (Public / Student Home — Figure 6)
- **Top Hero Section:** Centered headline `"Find your community at Jimma University"` with subtitle `"Join one of our 20+ student-led organizations."`
- **Left Filtering Rail:** `"Categories"` heading with checkboxes (`Cultural & Arts`, `Sports`, `Health & Wellness`, `Leadership & Governance`, `Science & Technology`, `Environment & Nature`, `Community & Volunteer`, `Academic & Media`).
- **Results Grid:** 3-column responsive grid of Club Cards, each showing:
  - Club logo placeholder / image
  - Club title (e.g., `Student Union Club`, `Peace Forum Club`, `GDASAO Club`)
  - Short mission/description snippet
  - Member count & quick `"View"` / `"Join Club"` action.

### 3.2 Authentication Pages (`/login`, `/register`)
- **Login:** Email or Username + Password, inline validation, lockout countdown message if locked, link to Register.
- **Registration:** Full Name, Student ID (e.g. `RU0908/17`), Username, University Email, Department, Password + Confirm Password.

### 3.3 Club Detail Page (`/clubs/:slug`)
- Club header (logo, name, category badge, mission, Faculty Advisor(s), active member count, Join/Leave button with 5-club cap indicator).
- Tabbed workspace (filtered by user's role in the club):
  - `Overview & Announcements`
  - `Events`
  - `Members` (roster + pending requests for leaders)
  - `Budget & Finance` (for leaders, advisors, union)
  - `Elections` (nomination, voting, results)
  - `Tasks` (for leaders/members)

### 3.4 Role-Based Dashboards (`/dashboard`)
- **Student Dashboard:** Active memberships (x/5), pending requests, upcoming RSVP'd events, recent announcements.
- **Club Leader Dashboard (§3.5.5.2):**
  - 4-card KPI Summary Bar: `Total Members`, `Pending Requests`, `Upcoming Events`, `Remaining Budget`.
  - Split Main Workspace: `Recent Activity Feed` + `Pending Action Items` (one-click Approve/Reject toggles).
- **Faculty Advisor Dashboard:** Approval-centric queue highlighting pending Event Proposals and Budget Requests from assigned clubs, with Approve / Reject (revision notes) modals.
- **Student Union Oversight View (§3.5.5.3):**
  - Master directory table of all 20 clubs with activity status, advisor assignment, member count, budget utilization, and semester compliance indicators.
  - University-wide analytics charts (Recharts bar & pie charts).

### 3.5 Event Calendar & Detail (`/events`, `/events/:id`)
- Toggleable List / Calendar view of approved events, filterable by club and date.
- Create Event modal/page (with `is_major` flag, date/time pickers, capacity, banner upload).
- Event Detail with RSVP button and (for leaders) Attendance Check-in roster.

### 3.6 Budget & Financial Tracker (`/finance`)
- Budget request submission form & approval status badges.
- Income/Expense ledger table with currency formatting (ETB), category, receipt preview/upload, and balance summary cards.

### 3.7 Elections & Voting (`/elections`)
- Active election banner showing current phase (`Nomination` / `Voting` / `Results Published`) and countdown.
- Candidate nomination form, leader/advisor validation table, and per-position ballot cards (1 vote per position) + live/published results bar chart.

### 3.8 Analytical Reports (`/reports`)
- Interactive Recharts visualizations (membership trends, event participation, financial summaries, task completion).
- `"Export PDF"` and `"Export Excel"` action buttons.
