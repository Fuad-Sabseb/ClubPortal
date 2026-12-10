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
  department: string | null;
  is_active: boolean;
}

interface MockMembership {
  id: string;
  user_id: string;
  club_id: string;
  club_role: 'member' | 'president' | 'vice_president' | 'secretary' | 'treasurer';
  status: 'pending' | 'active' | 'rejected' | 'inactive';
  motivation: string | null;
  requested_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  joined_at: string | null;
  deactivated_at: string | null;
}

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const PRESIDENT_ID = '22222222-2222-4222-8222-222222222222';
const VP_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT_ID = '44444444-4444-4444-8444-444444444444';

const CLUB_IDS = [
  'aaaaaaa1-1111-4111-8111-111111111111',
  'aaaaaaa2-1111-4111-8111-111111111111',
  'aaaaaaa3-1111-4111-8111-111111111111',
  'aaaaaaa4-1111-4111-8111-111111111111',
  'aaaaaaa5-1111-4111-8111-111111111111',
  'aaaaaaa6-1111-4111-8111-111111111111',
];

const state = {
  users: [] as MockUser[],
  clubs: [] as Array<{ id: string; name: string; slug: string; logo_url: string | null; category_id: number; is_active: boolean }>,
  memberships: [] as MockMembership[],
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

  if (normalized.startsWith('SELECT id FROM users WHERE id = $1 FOR UPDATE')) {
    const [id] = params as [string];
    return { rows: state.users.filter((u) => u.id === id).map((u) => ({ id: u.id })) };
  }

  if (normalized.startsWith('SELECT id, is_active FROM clubs WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.clubs.filter((c) => c.id === id).map((c) => ({ id: c.id, is_active: c.is_active })) };
  }

  if (normalized.startsWith('SELECT id FROM clubs WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.clubs.filter((c) => c.id === id).map((c) => ({ id: c.id })) };
  }

  if (normalized.includes('FROM memberships WHERE user_id = $1 AND club_id = $2 AND status IN')) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) => m.user_id === userId && m.club_id === clubId && (m.status === 'pending' || m.status === 'active')
      ),
    };
  }

  if (normalized.includes("FROM memberships WHERE user_id = $1 AND status = 'active'")) {
    const [userId] = params as [string];
    const count = state.memberships.filter((m) => m.user_id === userId && m.status === 'active').length;
    return { rows: [{ count }] };
  }

  if (normalized.startsWith('INSERT INTO memberships')) {
    const [user_id, club_id, motivation] = params as [string, string, string | null];
    const created: MockMembership = {
      id: `bbbbbbb${state.memberships.length + 1}-1111-4111-8111-111111111111`,
      user_id,
      club_id,
      club_role: 'member',
      status: 'pending',
      motivation,
      requested_at: new Date().toISOString(),
      reviewed_by: null,
      reviewed_at: null,
      rejection_reason: null,
      joined_at: null,
      deactivated_at: null,
    };
    state.memberships.push(created);
    return { rows: [created] };
  }

  if (normalized.startsWith('SELECT * FROM memberships WHERE id = $1 AND club_id = $2')) {
    const [id, clubId] = params as [string, string];
    return { rows: state.memberships.filter((m) => m.id === id && m.club_id === clubId) };
  }

  if (normalized.startsWith("UPDATE memberships SET status = 'active'")) {
    const [actorId, membershipId] = params as [string, string];
    const m = state.memberships.find((x) => x.id === membershipId)!;
    m.status = 'active';
    m.reviewed_by = actorId;
    m.reviewed_at = new Date().toISOString();
    m.joined_at = new Date().toISOString();
    m.rejection_reason = null;
    return { rows: [m] };
  }

  if (normalized.startsWith("UPDATE memberships SET status = 'rejected'")) {
    const [actorId, reason, membershipId] = params as [string, string | null, string];
    const m = state.memberships.find((x) => x.id === membershipId)!;
    m.status = 'rejected';
    m.reviewed_by = actorId;
    m.reviewed_at = new Date().toISOString();
    m.rejection_reason = reason;
    return { rows: [m] };
  }

  if (normalized.startsWith('UPDATE memberships SET club_role = $1 WHERE id = $2')) {
    const [clubRole, membershipId] = params as [MockMembership['club_role'], string];
    const m = state.memberships.find((x) => x.id === membershipId)!;
    m.club_role = clubRole;
    return { rows: [m] };
  }

  if (normalized.startsWith("UPDATE memberships SET status = 'inactive'")) {
    const [clubId, userId] = params as [string, string];
    const m = state.memberships.find(
      (x) => x.club_id === clubId && x.user_id === userId && x.status === 'active'
    );
    if (!m) return { rows: [] };
    m.status = 'inactive';
    m.club_role = 'member';
    m.deactivated_at = new Date().toISOString();
    return { rows: [m] };
  }

  if (normalized.includes("AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')")) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) =>
          m.user_id === userId &&
          m.club_id === clubId &&
          m.status === 'active' &&
          m.club_role !== 'member'
      ),
    };
  }

  if (normalized.includes("AND club_role = 'president'")) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) =>
          m.user_id === userId &&
          m.club_id === clubId &&
          m.status === 'active' &&
          m.club_role === 'president'
      ),
    };
  }

  if (normalized.includes('FROM memberships m JOIN clubs c')) {
    const [userId] = params as [string];
    return {
      rows: state.memberships
        .filter((m) => m.user_id === userId)
        .map((m) => {
          const c = state.clubs.find((cl) => cl.id === m.club_id)!;
          return {
            ...m,
            club_name: c.name,
            club_slug: c.slug,
            club_logo_url: c.logo_url,
            category_name: 'General',
          };
        }),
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

describe('Phase 3: Memberships, 5-Club Cap (BR-3), Approval (BR-4) & Roles (BR-6)', () => {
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
        department: 'JUSU',
        is_active: true,
      },
      {
        id: PRESIDENT_ID,
        email: 'pres@ju.edu.et',
        role: 'student',
        username: 'pres',
        student_id: 'RU0001/17',
        full_name: 'President',
        department: 'SE',
        is_active: true,
      },
      {
        id: VP_ID,
        email: 'vp@ju.edu.et',
        role: 'student',
        username: 'vp',
        student_id: 'RU0002/17',
        full_name: 'Vice President',
        department: 'SE',
        is_active: true,
      },
      {
        id: STUDENT_ID,
        email: 'stud@ju.edu.et',
        role: 'student',
        username: 'stud',
        student_id: 'RU0003/17',
        full_name: 'Student',
        department: 'SE',
        is_active: true,
      },
    ];

    state.clubs = CLUB_IDS.map((id, idx) => ({
      id,
      name: `Club ${idx + 1}`,
      slug: `club-${idx + 1}`,
      logo_url: null,
      category_id: 1,
      is_active: true,
    }));

    state.memberships = [
      {
        id: 'm-pres',
        user_id: PRESIDENT_ID,
        club_id: CLUB_IDS[0],
        club_role: 'president',
        status: 'active',
        motivation: null,
        requested_at: new Date().toISOString(),
        reviewed_by: ADMIN_ID,
        reviewed_at: new Date().toISOString(),
        rejection_reason: null,
        joined_at: new Date().toISOString(),
        deactivated_at: null,
      },
      {
        id: 'm-vp',
        user_id: VP_ID,
        club_id: CLUB_IDS[0],
        club_role: 'vice_president',
        status: 'active',
        motivation: null,
        requested_at: new Date().toISOString(),
        reviewed_by: PRESIDENT_ID,
        reviewed_at: new Date().toISOString(),
        rejection_reason: null,
        joined_at: new Date().toISOString(),
        deactivated_at: null,
      },
    ];
  });

  it('enforces BR-3 max 5 active clubs at application, approval, and after leaving', async () => {
    const studentToken = signToken(state.users[3]);
    const adminToken = signToken(state.users[0]);

    // Seed 4 active memberships for student (clubs 1..4)
    for (let i = 0; i < 4; i++) {
      state.memberships.push({
        id: `m-act-${i}`,
        user_id: STUDENT_ID,
        club_id: CLUB_IDS[i],
        club_role: 'member',
        status: 'active',
        motivation: null,
        requested_at: new Date().toISOString(),
        reviewed_by: ADMIN_ID,
        reviewed_at: new Date().toISOString(),
        rejection_reason: null,
        joined_at: new Date().toISOString(),
        deactivated_at: null,
      });
    }

    // Student submits pending requests for club 5 and club 6 while at 4 active
    const req5 = await request(app)
      .post(`/api/clubs/${CLUB_IDS[4]}/memberships`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ motivation: 'Passionate about Club 5' });
    expect(req5.status).toBe(201);

    const req6 = await request(app)
      .post(`/api/clubs/${CLUB_IDS[5]}/memberships`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ motivation: 'Passionate about Club 6' });
    expect(req6.status).toBe(201);

    // Approve club 5 -> student now has 5 active clubs
    const approve5 = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[4]}/memberships/${req5.body.membership.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve' });
    expect(approve5.status).toBe(200);
    expect(approve5.body.membership.status).toBe('active');

    // Approving club 6 must fail with 409 Conflict (BR-3)
    const approve6 = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[5]}/memberships/${req6.body.membership.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve' });
    expect(approve6.status).toBe(409);

    // Student leaves club 1 -> active count drops to 4
    const leaveRes = await request(app)
      .post(`/api/clubs/${CLUB_IDS[0]}/memberships/leave`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(leaveRes.status).toBe(200);
    expect(leaveRes.body.membership.status).toBe('inactive');

    // Now approving club 6 succeeds
    const approve6Retry = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[5]}/memberships/${req6.body.membership.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve' });
    expect(approve6Retry.status).toBe(200);

    // Trying to apply to club 1 again while at 5 active clubs fails with 409
    const applyAgain = await request(app)
      .post(`/api/clubs/${CLUB_IDS[0]}/memberships`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({});
    expect(applyAgain.status).toBe(409);
  });

  it('allows club leaders to reject requests with a reason and blocks non-leaders', async () => {
    const studentToken = signToken(state.users[3]);
    const vpToken = signToken(state.users[2]);

    const applyRes = await request(app)
      .post(`/api/clubs/${CLUB_IDS[0]}/memberships`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({});
    expect(applyRes.status).toBe(201);

    // Student cannot approve their own request
    const studentReview = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[0]}/memberships/${applyRes.body.membership.id}/review`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ decision: 'approve' });
    expect(studentReview.status).toBe(403);

    // VP (club leader) rejects with reason
    const vpReject = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[0]}/memberships/${applyRes.body.membership.id}/review`)
      .set('Authorization', `Bearer ${vpToken}`)
      .send({ decision: 'reject', rejectionReason: 'Incomplete motivation' });
    expect(vpReject.status).toBe(200);
    expect(vpReject.body.membership.status).toBe('rejected');
    expect(vpReject.body.membership.rejectionReason).toBe('Incomplete motivation');
  });

  it('enforces BR-6 (only active members can hold leadership roles) and president-only role assignment', async () => {
    const presToken = signToken(state.users[1]);
    const vpToken = signToken(state.users[2]);
    const studentToken = signToken(state.users[3]);

    const applyRes = await request(app)
      .post(`/api/clubs/${CLUB_IDS[0]}/memberships`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({});
    const membershipId = applyRes.body.membership.id;

    // Cannot assign role while status is 'pending' (BR-6)
    const pendingRoleRes = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[0]}/memberships/${membershipId}/role`)
      .set('Authorization', `Bearer ${presToken}`)
      .send({ clubRole: 'treasurer' });
    expect(pendingRoleRes.status).toBe(400);

    // Approve first
    await request(app)
      .patch(`/api/clubs/${CLUB_IDS[0]}/memberships/${membershipId}/review`)
      .set('Authorization', `Bearer ${presToken}`)
      .send({ decision: 'approve' });

    // VP cannot assign leadership roles (requires Club President or Admin)
    const vpAssign = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[0]}/memberships/${membershipId}/role`)
      .set('Authorization', `Bearer ${vpToken}`)
      .send({ clubRole: 'treasurer' });
    expect(vpAssign.status).toBe(403);

    // President assigns treasurer role
    const presAssign = await request(app)
      .patch(`/api/clubs/${CLUB_IDS[0]}/memberships/${membershipId}/role`)
      .set('Authorization', `Bearer ${presToken}`)
      .send({ clubRole: 'treasurer' });
    expect(presAssign.status).toBe(200);
    expect(presAssign.body.membership.clubRole).toBe('treasurer');
  });
});
