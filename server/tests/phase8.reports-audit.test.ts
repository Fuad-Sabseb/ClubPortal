import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_ID = '22222222-2222-4222-8222-222222222222';
const CLUB_ID = 'aaaaaaa1-1111-4111-8111-111111111111';

const users = [
  {
    id: ADMIN_ID,
    email: 'admin@ju.edu.et',
    role: 'student_union_admin' as const,
    username: 'admin',
    student_id: null,
    full_name: 'JUSU Admin',
    is_active: true,
  },
  {
    id: STUDENT_ID,
    email: 'student@ju.edu.et',
    role: 'student' as const,
    username: 'student',
    student_id: 'RU0001/17',
    full_name: 'Student',
    is_active: true,
  },
];

function signToken(u: (typeof users)[number]) {
  return jwt.sign({ sub: u.id, email: u.email, role: u.role, type: 'access' }, env.jwtAccessSecret);
}

function runMockQuery(sql: string, params: unknown[] = []) {
  const normalized = sql.replace(/\s+/g, ' ').trim();

  if (normalized.startsWith('SELECT id, email, role, username, student_id, full_name, is_active FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const u = users.find((usr) => usr.id === id);
    return { rows: u ? [u] : [] };
  }

  if (normalized.includes('AS total_clubs')) {
    return {
      rows: [
        {
          total_clubs: 20,
          active_memberships: 42,
          approved_events: 6,
          total_income: 15000,
          total_expense: 4500,
        },
      ],
    };
  }

  if (normalized.includes('AS new_members')) {
    return { rows: [{ month: '2026-12', new_members: 18 }] };
  }

  if (normalized.includes('AS rsvp_count')) {
    return {
      rows: [
        {
          club_name: 'Science and Technology Club',
          event_count: 3,
          rsvp_count: 95,
          attended_count: 80,
        },
      ],
    };
  }

  if (normalized.includes('AS approved_budget')) {
    return {
      rows: [
        {
          club_name: 'Science and Technology Club',
          approved_budget: 7500,
          income: 7500,
          expense: 2400,
        },
      ],
    };
  }

  if (normalized.includes('c.compliance_status, c.last_semester_updated_at')) {
    return {
      rows: [
        {
          club_id: CLUB_ID,
          club_name: 'Science and Technology Club',
          compliance_status: 'compliant',
          member_count: 15,
          last_semester_updated_at: '2026-12-10T10:00:00Z',
        },
      ],
    };
  }

  if (normalized.startsWith('SELECT COUNT(*)::text AS count FROM audit_logs')) {
    return { rows: [{ count: '1' }] };
  }

  if (normalized.includes('FROM audit_logs al LEFT JOIN users u')) {
    return {
      rows: [
        {
          id: 1,
          actor_id: ADMIN_ID,
          actor_name: 'JUSU Admin',
          actor_email: 'admin@ju.edu.et',
          action: 'CLUB_CREATED',
          entity_type: 'club',
          entity_id: CLUB_ID,
          metadata: { name: 'Science and Technology Club' },
          ip_address: '127.0.0.1',
          created_at: '2026-12-10T10:00:00Z',
        },
      ],
    };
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

describe('Phase 8: Reports, PDF/Excel Exports & Audit Logs', () => {
  const app = createApp();

  it('returns overview analytics for Student Union Admin and blocks regular students', async () => {
    const adminToken = signToken(users[0]);
    const studentToken = signToken(users[1]);

    const forbidden = await request(app)
      .get('/api/reports/overview')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);

    const res = await request(app)
      .get('/api/reports/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.kpis.totalClubs).toBe(20);
    expect(res.body.clubCompliance).toHaveLength(1);
  });

  it('exports valid PDF and Excel (.xlsx) report streams', async () => {
    const adminToken = signToken(users[0]);

    const pdfRes = await request(app)
      .get('/api/reports/export/pdf?type=summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect((pdfRes.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const excelRes = await request(app)
      .get('/api/reports/export/excel?type=summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(excelRes.status).toBe(200);
    expect(excelRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    // XLSX files are ZIP archives starting with PK
    expect((excelRes.body as Buffer).subarray(0, 2).toString()).toBe('PK');
  });

  it('restricts /api/audit-logs to Student Union Admin', async () => {
    const adminToken = signToken(users[0]);
    const studentToken = signToken(users[1]);

    const forbidden = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);

    const ok = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data[0].action).toBe('CLUB_CREATED');
  });
});
