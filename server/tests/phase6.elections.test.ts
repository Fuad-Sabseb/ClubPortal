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

interface MockElection {
  id: string;
  club_id: string;
  created_by: string;
  title: string;
  description: string | null;
  nomination_start: string;
  nomination_end: string;
  voting_start: string;
  voting_end: string;
  status: 'draft' | 'nomination' | 'voting' | 'closed' | 'results_published';
  created_at: string;
}

interface MockCandidate {
  id: string;
  election_id: string;
  user_id: string;
  position: 'president' | 'vice_president' | 'secretary' | 'treasurer';
  manifesto: string | null;
  validation_status: 'pending' | 'validated' | 'rejected';
  validated_by: string | null;
  created_at: string;
}

interface MockVote {
  id: string;
  election_id: string;
  candidate_id: string;
  voter_id: string;
  position: 'president' | 'vice_president' | 'secretary' | 'treasurer';
  cast_at: string;
}

const LEADER_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER_ID = '22222222-2222-4222-8222-222222222222';
const OUTSIDER_ID = '33333333-3333-4333-8333-333333333333';
const CLUB_ID = 'aaaaaaa1-1111-4111-8111-111111111111';

const state = {
  users: [] as MockUser[],
  clubs: [{ id: CLUB_ID, name: 'SciTech Club' }],
  memberships: [
    { user_id: LEADER_ID, club_id: CLUB_ID, club_role: 'president', status: 'active' },
    { user_id: MEMBER_ID, club_id: CLUB_ID, club_role: 'member', status: 'active' },
  ],
  elections: [] as MockElection[],
  candidates: [] as MockCandidate[],
  votes: [] as MockVote[],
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
        (m) =>
          m.user_id === userId &&
          m.club_id === clubId &&
          m.status === 'active' &&
          m.club_role !== 'member'
      ),
    };
  }

  if (normalized.startsWith('SELECT club_role FROM memberships WHERE user_id = $1 AND club_id = $2 AND status = \'active\'')) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) => m.user_id === userId && m.club_id === clubId && m.status === 'active'
      ),
    };
  }

  if (normalized.startsWith('SELECT id FROM memberships WHERE user_id = $1 AND club_id = $2 AND status = \'active\'')) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships
        .filter((m) => m.user_id === userId && m.club_id === clubId && m.status === 'active')
        .map((m) => ({ id: m.user_id })),
    };
  }

  if (normalized.startsWith('SELECT id FROM clubs WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.clubs.filter((c) => c.id === id).map((c) => ({ id: c.id })) };
  }

  if (normalized.startsWith('INSERT INTO elections')) {
    const [
      club_id,
      created_by,
      title,
      description,
      nomination_start,
      nomination_end,
      voting_start,
      voting_end,
    ] = params as [string, string, string, string | null, string, string, string, string];
    const el: MockElection = {
      id: `eeeeeee${state.elections.length + 1}-1111-4111-8111-111111111111`,
      club_id,
      created_by,
      title,
      description,
      nomination_start,
      nomination_end,
      voting_start,
      voting_end,
      status: 'draft',
      created_at: new Date().toISOString(),
    };
    state.elections.push(el);
    return { rows: [el] };
  }

  if (normalized.startsWith('SELECT * FROM elections WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.elections.filter((e) => e.id === id) };
  }

  if (normalized.startsWith('UPDATE elections SET status = $1 WHERE id = $2')) {
    const [status, id] = params as [MockElection['status'], string];
    const el = state.elections.find((e) => e.id === id)!;
    el.status = status;
    return { rows: [el] };
  }

  if (normalized.startsWith('SELECT id FROM election_candidates WHERE election_id = $1 AND user_id = $2 AND position = $3')) {
    const [electionId, userId, position] = params as [string, string, string];
    return {
      rows: state.candidates
        .filter((c) => c.election_id === electionId && c.user_id === userId && c.position === position)
        .map((c) => ({ id: c.id })),
    };
  }

  if (normalized.startsWith('INSERT INTO election_candidates')) {
    const [election_id, user_id, position, manifesto] = params as [
      string,
      string,
      MockCandidate['position'],
      string,
    ];
    const c: MockCandidate = {
      id: `ccccccc${state.candidates.length + 1}-1111-4111-8111-111111111111`,
      election_id,
      user_id,
      position,
      manifesto,
      validation_status: 'pending',
      validated_by: null,
      created_at: new Date().toISOString(),
    };
    state.candidates.push(c);
    return { rows: [c] };
  }

  if (normalized.startsWith('UPDATE election_candidates SET validation_status = $1')) {
    const [validationStatus, validatedBy, candidateId, electionId] = params as [
      MockCandidate['validation_status'],
      string,
      string,
      string,
    ];
    const c = state.candidates.find(
      (x) => x.id === candidateId && x.election_id === electionId
    );
    if (!c) return { rows: [] };
    c.validation_status = validationStatus;
    c.validated_by = validatedBy;
    return { rows: [c] };
  }

  if (normalized.startsWith('SELECT * FROM election_candidates WHERE id = $1 AND election_id = $2 AND position = $3')) {
    const [candidateId, electionId, position] = params as [string, string, string];
    return {
      rows: state.candidates.filter(
        (c) => c.id === candidateId && c.election_id === electionId && c.position === position
      ),
    };
  }

  if (normalized.startsWith('SELECT id FROM votes WHERE election_id = $1 AND position = $2 AND voter_id = $3')) {
    const [electionId, position, voterId] = params as [string, string, string];
    return {
      rows: state.votes
        .filter(
          (v) => v.election_id === electionId && v.position === position && v.voter_id === voterId
        )
        .map((v) => ({ id: v.id })),
    };
  }

  if (normalized.startsWith('INSERT INTO votes')) {
    const [election_id, candidate_id, voter_id, position] = params as [
      string,
      string,
      string,
      MockVote['position'],
    ];
    const v: MockVote = {
      id: `vvvvvvv${state.votes.length + 1}`,
      election_id,
      candidate_id,
      voter_id,
      position,
      cast_at: new Date().toISOString(),
    };
    state.votes.push(v);
    return { rows: [v] };
  }

  if (normalized.includes('FROM election_candidates ec JOIN users u') && normalized.includes('COUNT(v.id)')) {
    const [electionId] = params as [string];
    return {
      rows: state.candidates
        .filter((c) => c.election_id === electionId && c.validation_status === 'validated')
        .map((c) => {
          const u = state.users.find((usr) => usr.id === c.user_id)!;
          const voteCount = state.votes.filter((v) => v.candidate_id === c.id).length;
          return {
            candidate_id: c.id,
            user_id: c.user_id,
            full_name: u.full_name,
            position: c.position,
            vote_count: voteCount,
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

describe('Phase 6: Club Elections, Nominations, Validation & Voting (BR-6, BR-10)', () => {
  const app = createApp();

  beforeEach(() => {
    state.users = [
      {
        id: LEADER_ID,
        email: 'leader@ju.edu.et',
        role: 'student',
        username: 'leader',
        student_id: 'RU0908/17',
        full_name: 'Fuad Sabseb',
        is_active: true,
      },
      {
        id: MEMBER_ID,
        email: 'member@ju.edu.et',
        role: 'student',
        username: 'member',
        student_id: 'RU0021/17',
        full_name: 'Abdi Demeke',
        is_active: true,
      },
      {
        id: OUTSIDER_ID,
        email: 'outsider@ju.edu.et',
        role: 'student',
        username: 'outsider',
        student_id: 'RU0999/17',
        full_name: 'Outsider Student',
        is_active: true,
      },
    ];
    state.elections = [];
    state.candidates = [];
    state.votes = [];
  });

  it('validates BR-10 election timeline and phase transitions', async () => {
    const leaderToken = signToken(state.users[0]);

    // Invalid timeline (votingStart before nominationEnd)
    const badRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/elections`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: '2026 Executive Election',
        nominationStart: '2026-12-20T08:00:00Z',
        nominationEnd: '2026-12-22T17:00:00Z',
        votingStart: '2026-12-21T08:00:00Z',
        votingEnd: '2026-12-24T17:00:00Z',
      });
    expect(badRes.status).toBe(400);

    const createRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/elections`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: '2026 Executive Election',
        nominationStart: '2026-12-20T08:00:00Z',
        nominationEnd: '2026-12-22T17:00:00Z',
        votingStart: '2026-12-23T08:00:00Z',
        votingEnd: '2026-12-24T17:00:00Z',
      });
    expect(createRes.status).toBe(201);

    // Cannot skip draft -> voting directly
    const skipRes = await request(app)
      .patch(`/api/elections/${createRes.body.election.id}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'voting' });
    expect(skipRes.status).toBe(400);
  });

  it('enforces BR-6 active-member-only nomination, validation, 1-vote-per-position, and results', async () => {
    const leaderToken = signToken(state.users[0]);
    const memberToken = signToken(state.users[1]);
    const outsiderToken = signToken(state.users[2]);

    const elRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/elections`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: '2026 Executive Election',
        nominationStart: '2026-12-20T08:00:00Z',
        nominationEnd: '2026-12-22T17:00:00Z',
        votingStart: '2026-12-23T08:00:00Z',
        votingEnd: '2026-12-24T17:00:00Z',
      });
    const electionId = elRes.body.election.id;

    await request(app)
      .patch(`/api/elections/${electionId}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'nomination' });

    // Non-member cannot nominate (BR-6)
    const outsiderNom = await request(app)
      .post(`/api/elections/${electionId}/nominate`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({
        position: 'president',
        manifesto: 'I want to lead this club despite not being a member.',
      });
    expect(outsiderNom.status).toBe(403);

    // Active member nominates
    const memberNom = await request(app)
      .post(`/api/elections/${electionId}/nominate`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        position: 'president',
        manifesto: 'Expand weekly coding workshops and mentorship.',
      });
    expect(memberNom.status).toBe(201);
    const candidateId = memberNom.body.candidate.id;

    // Validate candidate
    const valRes = await request(app)
      .patch(`/api/elections/${electionId}/candidates/${candidateId}/validate`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ validationStatus: 'validated' });
    expect(valRes.status).toBe(200);
    expect(valRes.body.candidate.validationStatus).toBe('validated');

    // Open voting
    await request(app)
      .patch(`/api/elections/${electionId}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'voting' });

    // Outsider cannot vote (BR-6)
    const outsiderVote = await request(app)
      .post(`/api/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ position: 'president', candidateId });
    expect(outsiderVote.status).toBe(403);

    // Member casts vote
    const vote1 = await request(app)
      .post(`/api/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ position: 'president', candidateId });
    expect(vote1.status).toBe(201);

    // Duplicate vote for same position returns 409 Conflict
    const dupVote = await request(app)
      .post(`/api/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ position: 'president', candidateId });
    expect(dupVote.status).toBe(409);

    // Close & publish results
    await request(app)
      .patch(`/api/elections/${electionId}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'closed' });
    await request(app)
      .patch(`/api/elections/${electionId}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'results_published' });

    const resultsRes = await request(app)
      .get(`/api/elections/${electionId}/results`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(resultsRes.status).toBe(200);
    expect(resultsRes.body.resultsByPosition.president[0].voteCount).toBe(1);
  });
});
