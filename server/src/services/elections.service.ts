import { query, withTransaction } from '../config/db.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

export type ElectionStatus =
  | 'draft'
  | 'nomination'
  | 'voting'
  | 'closed'
  | 'results_published';

export type ElectionPosition =
  | 'president'
  | 'vice_president'
  | 'secretary'
  | 'treasurer';

export type CandidateValidationStatus = 'pending' | 'validated' | 'rejected';

interface ElectionRow {
  id: string;
  club_id: string;
  club_name?: string;
  created_by: string;
  title: string;
  description: string | null;
  nomination_start: string;
  nomination_end: string;
  voting_start: string;
  voting_end: string;
  status: ElectionStatus;
  created_at: string;
}

interface CandidateRow {
  id: string;
  election_id: string;
  user_id: string;
  full_name?: string;
  student_id?: string | null;
  position: ElectionPosition;
  manifesto: string | null;
  validation_status: CandidateValidationStatus;
  validated_by: string | null;
  created_at: string;
}

function mapElection(row: ElectionRow) {
  return {
    id: row.id,
    clubId: row.club_id,
    clubName: row.club_name ?? null,
    createdBy: row.created_by,
    title: row.title,
    description: row.description,
    nominationStart: row.nomination_start,
    nominationEnd: row.nomination_end,
    votingStart: row.voting_start,
    votingEnd: row.voting_end,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapCandidate(row: CandidateRow) {
  return {
    id: row.id,
    electionId: row.election_id,
    userId: row.user_id,
    fullName: row.full_name ?? null,
    studentId: row.student_id ?? null,
    position: row.position,
    manifesto: row.manifesto,
    validationStatus: row.validation_status,
    validatedBy: row.validated_by,
    createdAt: row.created_at,
  };
}

async function isActiveClubMember(userId: string, clubId: string) {
  const { rows } = await query<{ club_role: string }>(
    `SELECT club_role
     FROM memberships
     WHERE user_id = $1 AND club_id = $2 AND status = 'active'
     LIMIT 1`,
    [userId, clubId]
  );
  return rows[0] ?? null;
}

async function isAssignedAdvisor(userId: string, clubId: string) {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2 LIMIT 1`,
    [clubId, userId]
  );
  return rows.length > 0;
}

async function assertCanViewClubElections(
  clubId: string,
  actor: { id: string; role: GlobalRole }
) {
  if (actor.role === 'student_union_admin') return;
  if (actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, clubId))) {
    return;
  }
  const membership = await isActiveClubMember(actor.id, clubId);
  if (!membership) {
    throw new ForbiddenError('Only active club members, assigned advisors, or admins can access club elections (BR-6)');
  }
}

async function assertCanManageClubElection(
  clubId: string,
  actor: { id: string; role: GlobalRole }
) {
  if (actor.role === 'student_union_admin') return;
  const membership = await isActiveClubMember(actor.id, clubId);
  if (!membership || membership.club_role === 'member') {
    throw new ForbiddenError('Club leader or Student Union Admin privileges required');
  }
}

export async function listClubElections(
  clubId: string,
  actor: { id: string; role: GlobalRole }
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  await assertCanViewClubElections(clubId, actor);

  const { rows } = await query<ElectionRow>(
    `SELECT e.*, c.name AS club_name
     FROM elections e
     JOIN clubs c ON c.id = e.club_id
     WHERE e.club_id = $1
     ORDER BY e.created_at DESC`,
    [clubId]
  );

  return rows.map(mapElection);
}

export async function getElectionDetail(
  electionId: string,
  actor: { id: string; role: GlobalRole }
) {
  const { rows } = await query<ElectionRow>(
    `SELECT e.*, c.name AS club_name
     FROM elections e
     JOIN clubs c ON c.id = e.club_id
     WHERE e.id = $1`,
    [electionId]
  );
  const election = rows[0];
  if (!election) {
    throw new NotFoundError('Election not found');
  }

  await assertCanViewClubElections(election.club_id, actor);

  const { rows: candidateRows } = await query<CandidateRow>(
    `SELECT ec.*, u.full_name, u.student_id
     FROM election_candidates ec
     JOIN users u ON u.id = ec.user_id
     WHERE ec.election_id = $1
     ORDER BY ec.position ASC, ec.created_at ASC`,
    [electionId]
  );

  const { rows: votedRows } = await query<{ position: ElectionPosition }>(
    `SELECT position FROM votes WHERE election_id = $1 AND voter_id = $2`,
    [electionId, actor.id]
  );

  return {
    election: mapElection(election),
    candidates: candidateRows.map(mapCandidate),
    hasVotedPositions: votedRows.map((v) => v.position),
  };
}

export async function createElection(
  clubId: string,
  input: {
    title: string;
    description?: string;
    nominationStart: string;
    nominationEnd: string;
    votingStart: string;
    votingEnd: string;
  },
  actorId: string,
  ipAddress?: string
) {
  const nomStart = new Date(input.nominationStart);
  const nomEnd = new Date(input.nominationEnd);
  const voteStart = new Date(input.votingStart);
  const voteEnd = new Date(input.votingEnd);

  if (!(nomStart < nomEnd && nomEnd <= voteStart && voteStart < voteEnd)) {
    throw new BadRequestError(
      'Invalid election timeline: nominationStart < nominationEnd <= votingStart < votingEnd (BR-10)'
    );
  }

  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  const { rows } = await query<ElectionRow>(
    `INSERT INTO elections (
       club_id, created_by, title, description,
       nomination_start, nomination_end, voting_start, voting_end, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft')
     RETURNING *`,
    [
      clubId,
      actorId,
      input.title.trim(),
      input.description?.trim() ?? null,
      input.nominationStart,
      input.nominationEnd,
      input.votingStart,
      input.votingEnd,
    ]
  );

  await recordAuditLog({
    actorId,
    action: 'ELECTION_CREATED',
    entityType: 'election',
    entityId: rows[0].id,
    metadata: { clubId, title: input.title.trim() },
    ipAddress,
  });

  return mapElection(rows[0]);
}

const VALID_TRANSITIONS: Record<ElectionStatus, ElectionStatus[]> = {
  draft: ['nomination'],
  nomination: ['voting'],
  voting: ['closed'],
  closed: ['results_published'],
  results_published: [],
};

export async function updateElectionStatus(
  electionId: string,
  nextStatus: Exclude<ElectionStatus, 'draft'>,
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const { rows: existingRows } = await query<ElectionRow>(
    `SELECT * FROM elections WHERE id = $1`,
    [electionId]
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError('Election not found');
  }

  await assertCanManageClubElection(existing.club_id, actor);

  if (!VALID_TRANSITIONS[existing.status].includes(nextStatus)) {
    throw new BadRequestError(
      `Cannot transition election from '${existing.status}' to '${nextStatus}' (BR-10)`
    );
  }

  const { rows } = await query<ElectionRow>(
    `UPDATE elections SET status = $1 WHERE id = $2 RETURNING *`,
    [nextStatus, electionId]
  );

  await recordAuditLog({
    actorId: actor.id,
    action: 'ELECTION_STATUS_UPDATED',
    entityType: 'election',
    entityId: electionId,
    metadata: { from: existing.status, to: nextStatus },
    ipAddress,
  });

  return mapElection(rows[0]);
}

export async function nominateSelf(
  electionId: string,
  input: { position: ElectionPosition; manifesto: string },
  actorId: string,
  ipAddress?: string
) {
  const { rows: elRows } = await query<ElectionRow>(
    `SELECT * FROM elections WHERE id = $1`,
    [electionId]
  );
  const election = elRows[0];
  if (!election) {
    throw new NotFoundError('Election not found');
  }

  if (election.status !== 'nomination') {
    throw new BadRequestError('Nominations are only open during the nomination period (BR-10)');
  }

  const membership = await isActiveClubMember(actorId, election.club_id);
  if (!membership) {
    throw new ForbiddenError('Only active club members can run for club leadership (BR-6)');
  }

  const dup = await query<{ id: string }>(
    `SELECT id FROM election_candidates
     WHERE election_id = $1 AND user_id = $2 AND position = $3`,
    [electionId, actorId, input.position]
  );
  if (dup.rows.length > 0) {
    throw new ConflictError('You have already nominated yourself for this position');
  }

  const { rows } = await query<CandidateRow>(
    `INSERT INTO election_candidates (election_id, user_id, position, manifesto, validation_status)
     VALUES ($1, $2, $3, $4, 'pending')
     RETURNING *`,
    [electionId, actorId, input.position, input.manifesto.trim()]
  );

  await recordAuditLog({
    actorId,
    action: 'ELECTION_CANDIDATE_NOMINATED',
    entityType: 'election_candidate',
    entityId: rows[0].id,
    metadata: { electionId, position: input.position },
    ipAddress,
  });

  return mapCandidate(rows[0]);
}

export async function validateCandidate(
  electionId: string,
  candidateId: string,
  validationStatus: 'validated' | 'rejected',
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const { rows: elRows } = await query<ElectionRow>(
    `SELECT * FROM elections WHERE id = $1`,
    [electionId]
  );
  const election = elRows[0];
  if (!election) {
    throw new NotFoundError('Election not found');
  }

  const isAdmin = actor.role === 'student_union_admin';
  const isAdvisor =
    actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, election.club_id));
  const membership = await isActiveClubMember(actor.id, election.club_id);
  const isLeader = Boolean(membership && membership.club_role !== 'member');

  if (!isAdmin && !isAdvisor && !isLeader) {
    throw new ForbiddenError('Club leader, assigned advisor, or admin required to validate candidates');
  }

  const { rows } = await query<CandidateRow>(
    `UPDATE election_candidates
     SET validation_status = $1, validated_by = $2
     WHERE id = $3 AND election_id = $4
     RETURNING *`,
    [validationStatus, actor.id, candidateId, electionId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Candidate not found in this election');
  }

  await recordAuditLog({
    actorId: actor.id,
    action: 'ELECTION_CANDIDATE_VALIDATED',
    entityType: 'election_candidate',
    entityId: candidateId,
    metadata: { electionId, validationStatus },
    ipAddress,
  });

  return mapCandidate(rows[0]);
}

export async function castVote(
  electionId: string,
  input: { position: ElectionPosition; candidateId: string },
  voterId: string,
  ipAddress?: string
) {
  const vote = await withTransaction(async (client) => {
    const elRes = await client.query<ElectionRow>(
      `SELECT * FROM elections WHERE id = $1`,
      [electionId]
    );
    const election = elRes.rows[0];
    if (!election) {
      throw new NotFoundError('Election not found');
    }
    if (election.status !== 'voting') {
      throw new BadRequestError('Voting is only open during the voting period (BR-10)');
    }

    const memRes = await client.query<{ id: string }>(
      `SELECT id FROM memberships WHERE user_id = $1 AND club_id = $2 AND status = 'active' LIMIT 1`,
      [voterId, election.club_id]
    );
    if (memRes.rows.length === 0) {
      throw new ForbiddenError('Only active club members can vote in elections (BR-6)');
    }

    const candRes = await client.query<CandidateRow>(
      `SELECT * FROM election_candidates
       WHERE id = $1 AND election_id = $2 AND position = $3`,
      [input.candidateId, electionId, input.position]
    );
    const candidate = candRes.rows[0];
    if (!candidate) {
      throw new NotFoundError('Candidate not found for this election and position');
    }
    if (candidate.validation_status !== 'validated') {
      throw new BadRequestError('Cannot vote for an unvalidated candidate');
    }

    const existingVote = await client.query<{ id: string }>(
      `SELECT id FROM votes
       WHERE election_id = $1 AND position = $2 AND voter_id = $3
       LIMIT 1`,
      [electionId, input.position, voterId]
    );
    if (existingVote.rows.length > 0) {
      throw new ConflictError(`You have already cast a vote for ${input.position}`);
    }

    const { rows } = await client.query<{
      id: string;
      election_id: string;
      candidate_id: string;
      voter_id: string;
      position: ElectionPosition;
      cast_at: string;
    }>(
      `INSERT INTO votes (election_id, candidate_id, voter_id, position)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [electionId, input.candidateId, voterId, input.position]
    );

    const v = rows[0];
    return {
      id: v.id,
      electionId: v.election_id,
      candidateId: v.candidate_id,
      voterId: v.voter_id,
      position: v.position,
      castAt: v.cast_at,
    };
  });

  await recordAuditLog({
    actorId: voterId,
    action: 'ELECTION_VOTE_CAST',
    entityType: 'vote',
    entityId: vote.id,
    metadata: { electionId, position: input.position },
    ipAddress,
  });

  return vote;
}

export async function getElectionResults(
  electionId: string,
  actor: { id: string; role: GlobalRole }
) {
  const { rows: elRows } = await query<ElectionRow>(
    `SELECT * FROM elections WHERE id = $1`,
    [electionId]
  );
  const election = elRows[0];
  if (!election) {
    throw new NotFoundError('Election not found');
  }

  await assertCanViewClubElections(election.club_id, actor);

  const isManager =
    actor.role === 'student_union_admin' ||
    (actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, election.club_id))) ||
    Boolean((await isActiveClubMember(actor.id, election.club_id))?.club_role !== 'member');

  if (
    !isManager &&
    election.status !== 'results_published' &&
    election.status !== 'closed'
  ) {
    throw new ForbiddenError('Results are not yet published');
  }

  const { rows } = await query<{
    candidate_id: string;
    user_id: string;
    full_name: string;
    position: ElectionPosition;
    vote_count: string | number;
  }>(
    `SELECT ec.id AS candidate_id, ec.user_id, u.full_name, ec.position,
            COUNT(v.id)::int AS vote_count
     FROM election_candidates ec
     JOIN users u ON u.id = ec.user_id
     LEFT JOIN votes v ON v.candidate_id = ec.id
     WHERE ec.election_id = $1 AND ec.validation_status = 'validated'
     GROUP BY ec.id, ec.user_id, u.full_name, ec.position
     ORDER BY ec.position ASC, vote_count DESC`,
    [electionId]
  );

  const resultsByPosition: Record<
    string,
    Array<{ candidateId: string; userId: string; fullName: string; voteCount: number }>
  > = {};

  for (const r of rows) {
    const list = resultsByPosition[r.position] ?? [];
    list.push({
      candidateId: r.candidate_id,
      userId: r.user_id,
      fullName: r.full_name,
      voteCount: Number(r.vote_count ?? 0),
    });
    resultsByPosition[r.position] = list;
  }

  return { resultsByPosition };
}
