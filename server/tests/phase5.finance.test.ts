import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';

interface MockUser {
  id: string;
  email: string;
  role: 'student' | 'faculty_advisor' | 'student_union_admin';
  username: string | null;
  student_id: string | null;
  full_name: string;
  is_active: boolean;
}

interface MockBudget {
  id: string;
  club_id: string;
  submitted_by: string;
  event_id: string | null;
  title: string;
  description: string;
  requested_amount: number;
  approved_amount: number | null;
  semester: string;
  status: 'pending_advisor' | 'pending_union' | 'approved' | 'rejected';
  advisor_reviewed_by: string | null;
  advisor_reviewed_at: string | null;
  union_reviewed_by: string | null;
  union_reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
}

interface MockTx {
  id: string;
  club_id: string;
  budget_request_id: string | null;
  recorded_by: string;
  tx_type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  receipt_url: string | null;
  tx_date: string;
  reported_to_union: boolean;
  created_at: string;
}

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ADVISOR_ID = '22222222-2222-4222-8222-222222222222';
const TREASURER_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT_ID = '44444444-4444-4444-8444-444444444444';
const CLUB_ID = 'aaaaaaa1-1111-4111-8111-111111111111';

const state = {
  users: [] as MockUser[],
  clubs: [
    {
      id: CLUB_ID,
      name: 'SciTech Club',
      compliance_status: 'pending_review',
      last_semester_updated_at: null as string | null,
    },
  ],
  clubAdvisors: [{ club_id: CLUB_ID, advisor_user_id: ADVISOR_ID }],
  memberships: [
    { user_id: TREASURER_ID, club_id: CLUB_ID, club_role: 'treasurer', status: 'active' },
  ],
  budgets: [] as MockBudget[],
  transactions: [] as MockTx[],
};

function signToken(u: MockUser) {
  return jwt.sign({ sub: u.id, email: u.email, role: u.role, type: 'access' }, env.jwtAccessSecret);
}

function runMockQuery(sql: string, params: unknown[] = []) {
  const normalized = sql.replace(/\s+/g, ' ').trim();

  if (normalized.startsWith('SELECT id, email, role, username, student_id, full_name, is_active FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const u = state.users.find((usr) => usr.id === id);
    return { rows: u ? [u] : [] };
  }

  if (normalized.includes("AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')")) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) => m.user_id === userId && m.club_id === clubId && m.status === 'active'
      ),
    };
  }

  if (normalized.startsWith('SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2')) {
    const [clubId, advisorId] = params as [string, string];
    return {
      rows: state.clubAdvisors
        .filter((a) => a.club_id === clubId && a.advisor_user_id === advisorId)
        .map((a) => ({ id: a.club_id })),
    };
  }

  if (normalized.startsWith('SELECT id FROM clubs WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.clubs.filter((c) => c.id === id).map((c) => ({ id: c.id })) };
  }

  if (normalized.startsWith('INSERT INTO budget_requests')) {
    const [club_id, submitted_by, event_id, title, description, requested_amount, semester] =
      params as [string, string, string | null, string, string, number, string];
    const b: MockBudget = {
      id: `bbbbbbb${state.budgets.length + 1}-1111-4111-8111-111111111111`,
      club_id,
      submitted_by,
      event_id,
      title,
      description,
      requested_amount,
      approved_amount: null,
      semester,
      status: 'pending_advisor',
      advisor_reviewed_by: null,
      advisor_reviewed_at: null,
      union_reviewed_by: null,
      union_reviewed_at: null,
      review_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    state.budgets.push(b);
    return { rows: [b] };
  }

  if (normalized.startsWith('SELECT * FROM budget_requests WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.budgets.filter((b) => b.id === id) };
  }

  if (normalized.startsWith('UPDATE budget_requests SET status = $1, approved_amount = $2, advisor_reviewed_by = $3')) {
    const [status, approvedAmt, reviewerId, notes, id] = params as [
      MockBudget['status'],
      number,
      string,
      string | null,
      string,
    ];
    const b = state.budgets.find((x) => x.id === id)!;
    b.status = status;
    b.approved_amount = approvedAmt;
    b.advisor_reviewed_by = reviewerId;
    b.advisor_reviewed_at = new Date().toISOString();
    b.review_notes = notes;
    return { rows: [b] };
  }

  if (normalized.startsWith('UPDATE budget_requests SET status = $1, approved_amount = $2, union_reviewed_by = $3')) {
    const [status, approvedAmt, reviewerId, notes, id] = params as [
      MockBudget['status'],
      number,
      string,
      string | null,
      string,
    ];
    const b = state.budgets.find((x) => x.id === id)!;
    b.status = status;
    b.approved_amount = approvedAmt;
    b.union_reviewed_by = reviewerId;
    b.union_reviewed_at = new Date().toISOString();
    b.review_notes = notes;
    return { rows: [b] };
  }

  if (normalized.startsWith('INSERT INTO financial_transactions')) {
    const [
      club_id,
      budget_request_id,
      recorded_by,
      tx_type,
      amount,
      category,
      description,
      receipt_url,
      tx_date,
      reported_to_union,
    ] = params as [
      string,
      string | null,
      string,
      'income' | 'expense',
      number,
      string,
      string,
      string | null,
      string,
      boolean,
    ];
    const tx: MockTx = {
      id: `ttttttt${state.transactions.length + 1}-1111-4111-8111-111111111111`,
      club_id,
      budget_request_id,
      recorded_by,
      tx_type,
      amount,
      category,
      description,
      receipt_url,
      tx_date,
      reported_to_union,
      created_at: new Date().toISOString(),
    };
    state.transactions.push(tx);
    return { rows: [tx] };
  }

  if (normalized.includes('FROM financial_transactions ft JOIN users u')) {
    const [clubId] = params as [string];
    return {
      rows: state.transactions
        .filter((t) => t.club_id === clubId)
        .map((t) => ({ ...t, recorded_by_name: 'Treasurer' })),
    };
  }

  if (normalized.includes('SUM(amount) FILTER (WHERE tx_type')) {
    const [clubId] = params as [string];
    const clubTx = state.transactions.filter((t) => t.club_id === clubId);
    const total_income = clubTx
      .filter((t) => t.tx_type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const total_expense = clubTx
      .filter((t) => t.tx_type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    return { rows: [{ total_income, total_expense }] };
  }

  if (normalized.startsWith('UPDATE clubs SET last_semester_updated_at = NOW()')) {
    const [clubId] = params as [string];
    const c = state.clubs.find((cl) => cl.id === clubId);
    if (!c) return { rows: [] };
    c.compliance_status = 'compliant';
    c.last_semester_updated_at = new Date().toISOString();
    return { rows: [c] };
  }

  if (normalized.startsWith('UPDATE financial_transactions SET reported_to_union = TRUE')) {
    const [clubId] = params as [string];
    for (const tx of state.transactions) {
      if (tx.club_id === clubId) tx.reported_to_union = true;
    }
    return { rows: [] };
  }

  return { rows: [] };
}

vi.mock('../src/config/db.js', () => ({
  query: vi.fn(async (sql: string, params?: unknown[]) => runMockQuery(sql, params)),
  withTransaction: vi.fn(async (fn: (client: { query: typeof runMockQuery }) => Promise<unknown>) =>
    fn({ query: async (sql: string, params?: unknown[]) => runMockQuery(sql, params) })
  ),
  checkDatabaseHealth: vi.fn(async () => true),
}));

const { createApp } = await import('../src/app.js');

describe('Phase 5: Budgets (BR-5), Financial Ledger & Semester Report (BR-8/9)', () => {
  const app = createApp();

  beforeEach(() => {
    state.users = [
      {
        id: ADMIN_ID,
        email: 'admin@ju.edu.et',
        role: 'student_union_admin',
        username: 'admin',
        student_id: null,
        full_name: 'Admin',
        is_active: true,
      },
      {
        id: ADVISOR_ID,
        email: 'kuma@ju.edu.et',
        role: 'faculty_advisor',
        username: 'kuma',
        student_id: null,
        full_name: 'Mr. Kuma L.',
        is_active: true,
      },
      {
        id: TREASURER_ID,
        email: 'ekram@ju.edu.et',
        role: 'student',
        username: 'ekram',
        student_id: 'RU0689/17',
        full_name: 'Ekram Nuraddis',
        is_active: true,
      },
      {
        id: STUDENT_ID,
        email: 'stud@ju.edu.et',
        role: 'student',
        username: 'stud',
        student_id: 'RU0001/17',
        full_name: 'Student',
        is_active: true,
      },
    ];
    state.budgets = [];
    state.transactions = [];
    state.clubs[0].compliance_status = 'pending_review';
    state.clubs[0].last_semester_updated_at = null;
  });

  it('approves budgets < 5000 ETB at Advisor level and escalates >= 5000 ETB to Student Union (BR-5)', async () => {
    const treasurerToken = signToken(state.users[2]);
    const advisorToken = signToken(state.users[1]);
    const adminToken = signToken(state.users[0]);

    // Minor budget (2500 ETB)
    const minorCreate = await request(app)
      .post(`/api/clubs/${CLUB_ID}/budgets`)
      .set('Authorization', `Bearer ${treasurerToken}`)
      .send({
        title: 'Workshop Supplies',
        description: 'Markers and printed handouts for coding session.',
        requestedAmount: 2500,
        semester: '2026-Spring',
      });
    expect(minorCreate.status).toBe(201);
    expect(minorCreate.body.budget.status).toBe('pending_advisor');

    const minorApprove = await request(app)
      .patch(`/api/budgets/${minorCreate.body.budget.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve' });
    expect(minorApprove.status).toBe(200);
    expect(minorApprove.body.budget.status).toBe('approved');

    // Major budget (8000 ETB >= 5000)
    const majorCreate = await request(app)
      .post(`/api/clubs/${CLUB_ID}/budgets`)
      .set('Authorization', `Bearer ${treasurerToken}`)
      .send({
        title: 'Annual Hackathon Prizes & Catering',
        description: 'Prizes and refreshments for 120 participants.',
        requestedAmount: 8000,
        semester: '2026-Spring',
      });
    expect(majorCreate.status).toBe(201);

    const advisorMajorApprove = await request(app)
      .patch(`/api/budgets/${majorCreate.body.budget.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve' });
    expect(advisorMajorApprove.status).toBe(200);
    expect(advisorMajorApprove.body.budget.status).toBe('pending_union');

    // Advisor cannot approve pending_union
    const advisorForbidden = await request(app)
      .patch(`/api/budgets/${majorCreate.body.budget.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve' });
    expect(advisorForbidden.status).toBe(403);

    // Student Union Admin approves
    const unionApprove = await request(app)
      .patch(`/api/budgets/${majorCreate.body.budget.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve', approvedAmount: 7500 });
    expect(unionApprove.status).toBe(200);
    expect(unionApprove.body.budget.status).toBe('approved');
    expect(unionApprove.body.budget.approvedAmount).toBe(7500);
  });

  it('tracks income/expense transactions, computes balance, and submits semester report (BR-8/9)', async () => {
    const treasurerToken = signToken(state.users[2]);
    const studentToken = signToken(state.users[3]);

    const forbiddenTx = await request(app)
      .post(`/api/clubs/${CLUB_ID}/transactions`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        txType: 'income',
        amount: 1000,
        category: 'Dues',
        description: 'Member dues',
        txDate: '2026-12-10',
      });
    expect(forbiddenTx.status).toBe(403);

    await request(app)
      .post(`/api/clubs/${CLUB_ID}/transactions`)
      .set('Authorization', `Bearer ${treasurerToken}`)
      .send({
        txType: 'income',
        amount: 8000,
        category: 'JUSU Grant',
        description: 'Approved hackathon grant',
        txDate: '2026-12-10',
      });

    await request(app)
      .post(`/api/clubs/${CLUB_ID}/transactions`)
      .set('Authorization', `Bearer ${treasurerToken}`)
      .send({
        txType: 'expense',
        amount: 3200,
        category: 'Catering',
        description: 'Lunch and water for participants',
        txDate: '2026-12-11',
      });

    const ledgerRes = await request(app)
      .get(`/api/clubs/${CLUB_ID}/transactions`)
      .set('Authorization', `Bearer ${treasurerToken}`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.summary).toEqual({
      totalIncome: 8000,
      totalExpense: 3200,
      balance: 4800,
    });
    expect(ledgerRes.body.transactions[0].reportedToUnion).toBe(false);

    const reportRes = await request(app)
      .patch(`/api/clubs/${CLUB_ID}/semester-report`)
      .set('Authorization', `Bearer ${treasurerToken}`)
      .send({ notes: 'End of Fall 2026 financial and membership audit complete.' });
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.club.complianceStatus).toBe('compliant');
    expect(state.transactions.every((t) => t.reported_to_union)).toBe(true);
  });
});
