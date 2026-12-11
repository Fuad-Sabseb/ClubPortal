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

interface MockEvent {
  id: string;
  club_id: string;
  created_by: string;
  title: string;
  description: string;
  location: string;
  start_time: string;
  end_time: string;
  banner_url: string | null;
  is_major: boolean;
  capacity: number | null;
  status: 'draft' | 'pending_advisor' | 'pending_union' | 'approved' | 'rejected' | 'cancelled';
  advisor_reviewed_by: string | null;
  advisor_reviewed_at: string | null;
  union_reviewed_by: string | null;
  union_reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
}

interface MockRegistration {
  id: string;
  event_id: string;
  user_id: string;
  rsvp_status: 'registered' | 'cancelled';
  attended: boolean;
  checked_in_at: string | null;
  registered_at: string;
}

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ADVISOR_ID = '22222222-2222-4222-8222-222222222222';
const LEADER_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT1_ID = '44444444-4444-4444-8444-444444444444';
const STUDENT2_ID = '55555555-5555-4555-8555-555555555555';
const CLUB_ID = 'aaaaaaa1-1111-4111-8111-111111111111';

const state = {
  users: [] as MockUser[],
  clubs: [{ id: CLUB_ID, name: 'SciTech Club', slug: 'scitech-club' }],
  clubAdvisors: [{ club_id: CLUB_ID, advisor_user_id: ADVISOR_ID }],
  memberships: [
    { user_id: LEADER_ID, club_id: CLUB_ID, club_role: 'president', status: 'active' },
  ],
  events: [] as MockEvent[],
  registrations: [] as MockRegistration[],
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

  if (normalized.startsWith('INSERT INTO events')) {
    const [
      club_id,
      created_by,
      title,
      description,
      location,
      start_time,
      end_time,
      banner_url,
      is_major,
      capacity,
      status,
    ] = params as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string | null,
      boolean,
      number | null,
      MockEvent['status'],
    ];
    const ev: MockEvent = {
      id: `eeeeeee${state.events.length + 1}-1111-4111-8111-111111111111`,
      club_id,
      created_by,
      title,
      description,
      location,
      start_time,
      end_time,
      banner_url,
      is_major,
      capacity,
      status,
      advisor_reviewed_by: null,
      advisor_reviewed_at: null,
      union_reviewed_by: null,
      union_reviewed_at: null,
      review_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    state.events.push(ev);
    return { rows: [ev] };
  }

  if (normalized.startsWith('SELECT * FROM events WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.events.filter((e) => e.id === id) };
  }

  if (normalized.startsWith('UPDATE events SET title = COALESCE')) {
    const [title, description, location, startTime, endTime, isMajor, capSet, capVal, bannerUrl, id] =
      params as [
        string | null,
        string | null,
        string | null,
        string | null,
        string | null,
        boolean | null,
        boolean,
        number | null,
        string | null,
        string,
      ];
    const ev = state.events.find((e) => e.id === id)!;
    if (title !== null) ev.title = title;
    if (description !== null) ev.description = description;
    if (location !== null) ev.location = location;
    if (startTime !== null) ev.start_time = startTime;
    if (endTime !== null) ev.end_time = endTime;
    if (isMajor !== null) ev.is_major = isMajor;
    if (capSet) ev.capacity = capVal;
    if (bannerUrl !== null) ev.banner_url = bannerUrl;
    return { rows: [ev] };
  }

  if (normalized.startsWith("UPDATE events SET status = 'pending_advisor'")) {
    const [id] = params as [string];
    const ev = state.events.find((e) => e.id === id)!;
    ev.status = 'pending_advisor';
    ev.review_notes = null;
    return { rows: [ev] };
  }

  if (normalized.startsWith('UPDATE events SET status = $1, advisor_reviewed_by = $2')) {
    const [status, reviewerId, notes, id] = params as [
      MockEvent['status'],
      string,
      string | null,
      string,
    ];
    const ev = state.events.find((e) => e.id === id)!;
    ev.status = status;
    ev.advisor_reviewed_by = reviewerId;
    ev.advisor_reviewed_at = new Date().toISOString();
    ev.review_notes = notes;
    return { rows: [ev] };
  }

  if (normalized.startsWith('UPDATE events SET status = $1, union_reviewed_by = $2')) {
    const [status, reviewerId, notes, id] = params as [
      MockEvent['status'],
      string,
      string | null,
      string,
    ];
    const ev = state.events.find((e) => e.id === id)!;
    ev.status = status;
    ev.union_reviewed_by = reviewerId;
    ev.union_reviewed_at = new Date().toISOString();
    ev.review_notes = notes;
    return { rows: [ev] };
  }

  if (normalized.includes('FROM event_registrations WHERE event_id = $1 AND rsvp_status')) {
    const [eventId, userId] = params as [string, string];
    const count = state.registrations.filter(
      (r) => r.event_id === eventId && r.rsvp_status === 'registered' && r.user_id !== userId
    ).length;
    return { rows: [{ count }] };
  }

  if (normalized.startsWith('INSERT INTO event_registrations')) {
    const [event_id, user_id, rsvp_status] = params as [
      string,
      string,
      MockRegistration['rsvp_status'],
    ];
    const existing = state.registrations.find(
      (r) => r.event_id === event_id && r.user_id === user_id
    );
    if (existing) {
      existing.rsvp_status = rsvp_status;
      return { rows: [existing] };
    }
    const created: MockRegistration = {
      id: `rrrrrrr${state.registrations.length + 1}`,
      event_id,
      user_id,
      rsvp_status,
      attended: false,
      checked_in_at: null,
      registered_at: new Date().toISOString(),
    };
    state.registrations.push(created);
    return { rows: [created] };
  }

  if (normalized.startsWith('UPDATE event_registrations SET attended = $1')) {
    const [attended, eventId, userId] = params as [boolean, string, string];
    const reg = state.registrations.find(
      (r) => r.event_id === eventId && r.user_id === userId && r.rsvp_status === 'registered'
    );
    if (!reg) return { rows: [] };
    reg.attended = attended;
    reg.checked_in_at = attended ? new Date().toISOString() : null;
    return { rows: [reg] };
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

describe('Phase 4: Events, BR-5 Multi-Stage Approval, RSVP & Attendance', () => {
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
        id: LEADER_ID,
        email: 'leader@ju.edu.et',
        role: 'student',
        username: 'leader',
        student_id: 'RU0001/17',
        full_name: 'Leader',
        is_active: true,
      },
      {
        id: STUDENT1_ID,
        email: 's1@ju.edu.et',
        role: 'student',
        username: 's1',
        student_id: 'RU0002/17',
        full_name: 'Student 1',
        is_active: true,
      },
      {
        id: STUDENT2_ID,
        email: 's2@ju.edu.et',
        role: 'student',
        username: 's2',
        student_id: 'RU0003/17',
        full_name: 'Student 2',
        is_active: true,
      },
    ];
    state.events = [];
    state.registrations = [];
  });

  it('publishes minor events directly upon Faculty Advisor approval', async () => {
    const leaderToken = signToken(state.users[2]);
    const advisorToken = signToken(state.users[1]);

    const createRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/events`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: 'Weekly Study Jam',
        description: 'Peer study circle in JiT lab 2.',
        location: 'JiT Lab 2',
        startTime: '2026-12-20T14:00:00Z',
        endTime: '2026-12-20T16:00:00Z',
        isMajor: false,
        submit: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.event.status).toBe('pending_advisor');

    const approveRes = await request(app)
      .patch(`/api/events/${createRes.body.event.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve', reviewNotes: 'Looks good' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.event.status).toBe('approved');
  });

  it('escalates major events (BR-5) from Advisor to Student Union and supports rejection revision', async () => {
    const leaderToken = signToken(state.users[2]);
    const advisorToken = signToken(state.users[1]);
    const adminToken = signToken(state.users[0]);

    const createRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/events`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: 'Annual JiT Hackathon',
        description: 'University-wide 48-hour coding competition.',
        location: 'Main Auditorium',
        startTime: '2026-12-25T08:00:00Z',
        endTime: '2026-12-27T17:00:00Z',
        isMajor: true,
        submit: false,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.event.status).toBe('draft');

    const submitRes = await request(app)
      .post(`/api/events/${createRes.body.event.id}/submit`)
      .set('Authorization', `Bearer ${leaderToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.event.status).toBe('pending_advisor');

    // Advisor rejects first
    const rejectRes = await request(app)
      .patch(`/api/events/${createRes.body.event.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'reject', reviewNotes: 'Clarify safety plan' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.event.status).toBe('rejected');

    // Leader revises and resubmits
    await request(app)
      .patch(`/api/events/${createRes.body.event.id}`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ description: 'Updated with full campus security and safety plan.' });
    await request(app)
      .post(`/api/events/${createRes.body.event.id}/submit`)
      .set('Authorization', `Bearer ${leaderToken}`);

    // Advisor approves -> pending_union
    const advApprove = await request(app)
      .patch(`/api/events/${createRes.body.event.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve' });
    expect(advApprove.status).toBe(200);
    expect(advApprove.body.event.status).toBe('pending_union');

    // Advisor cannot self-approve at union stage
    const advForbidden = await request(app)
      .patch(`/api/events/${createRes.body.event.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve' });
    expect(advForbidden.status).toBe(403);

    // Student Union Admin approves -> approved
    const unionApprove = await request(app)
      .patch(`/api/events/${createRes.body.event.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve' });
    expect(unionApprove.status).toBe(200);
    expect(unionApprove.body.event.status).toBe('approved');
  });

  it('enforces RSVP capacity and leader-only attendance check-in', async () => {
    const leaderToken = signToken(state.users[2]);
    const advisorToken = signToken(state.users[1]);
    const s1Token = signToken(state.users[3]);
    const s2Token = signToken(state.users[4]);

    const evRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/events`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: 'Workshop',
        description: 'Hands-on TypeScript workshop.',
        location: 'Room 101',
        startTime: '2026-12-22T09:00:00Z',
        endTime: '2026-12-22T12:00:00Z',
        isMajor: false,
        capacity: 1,
        submit: true,
      });

    await request(app)
      .patch(`/api/events/${evRes.body.event.id}/review`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({ decision: 'approve' });

    const rsvp1 = await request(app)
      .post(`/api/events/${evRes.body.event.id}/rsvp`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ rsvpStatus: 'registered' });
    expect(rsvp1.status).toBe(200);

    const rsvp2 = await request(app)
      .post(`/api/events/${evRes.body.event.id}/rsvp`)
      .set('Authorization', `Bearer ${s2Token}`)
      .send({ rsvpStatus: 'registered' });
    expect(rsvp2.status).toBe(409);

    const studentCheckin = await request(app)
      .patch(`/api/events/${evRes.body.event.id}/attendance/${STUDENT1_ID}`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ attended: true });
    expect(studentCheckin.status).toBe(403);

    const leaderCheckin = await request(app)
      .patch(`/api/events/${evRes.body.event.id}/attendance/${STUDENT1_ID}`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ attended: true });
    expect(leaderCheckin.status).toBe(200);
    expect(leaderCheckin.body.registration.attended).toBe(true);
  });
});
