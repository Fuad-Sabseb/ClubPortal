import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import type { ClubRole } from '../middleware/auth.middleware.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

export type MembershipStatus = 'pending' | 'active' | 'rejected' | 'inactive';

interface MembershipRow {
  id: string;
  user_id: string;
  club_id: string;
  club_role: ClubRole;
  status: MembershipStatus;
  motivation: string | null;
  requested_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  joined_at: string | null;
  deactivated_at: string | null;
}

function mapMembership(row: MembershipRow) {
  return {
    id: row.id,
    userId: row.user_id,
    clubId: row.club_id,
    clubRole: row.club_role,
    status: row.status,
    motivation: row.motivation,
    requestedAt: row.requested_at,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    rejectionReason: row.rejection_reason,
    joinedAt: row.joined_at,
    deactivatedAt: row.deactivated_at,
  };
}

export async function getMyMemberships(userId: string, status?: MembershipStatus) {
  const values: unknown[] = [userId];
  let statusFilter = '';
  if (status) {
    values.push(status);
    statusFilter = `AND m.status = $2`;
  }

  const { rows } = await query<
    MembershipRow & {
      club_name: string;
      club_slug: string;
      club_logo_url: string | null;
      category_name: string | null;
    }
  >(
    `SELECT m.*, c.name AS club_name, c.slug AS club_slug, c.logo_url AS club_logo_url,
            cat.name AS category_name
     FROM memberships m
     JOIN clubs c ON c.id = m.club_id
     LEFT JOIN categories cat ON cat.id = c.category_id
     WHERE m.user_id = $1 ${statusFilter}
     ORDER BY m.requested_at DESC`,
    values
  );

  const countRes = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM memberships
     WHERE user_id = $1 AND status = 'active'`,
    [userId]
  );

  return {
    memberships: rows.map((r) => ({
      ...mapMembership(r),
      clubName: r.club_name,
      clubSlug: r.club_slug,
      clubLogoUrl: r.club_logo_url,
      categoryName: r.category_name,
    })),
    activeCount: Number(countRes.rows[0]?.count ?? 0),
    maxAllowed: env.maxActiveClubs,
  };
}

export async function listClubMemberships(
  clubId: string,
  filters: { status?: MembershipStatus; role?: ClubRole; search?: string }
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  const conditions = [`m.club_id = $1`];
  const values: unknown[] = [clubId];

  if (filters.status) {
    values.push(filters.status);
    conditions.push(`m.status = $${values.length}`);
  }
  if (filters.role) {
    values.push(filters.role);
    conditions.push(`m.club_role = $${values.length}`);
  }
  if (filters.search && filters.search.trim()) {
    values.push(`%${filters.search.trim()}%`);
    const idx = values.length;
    conditions.push(
      `(u.full_name ILIKE $${idx} OR u.email ILIKE $${idx} OR COALESCE(u.student_id, '') ILIKE $${idx})`
    );
  }

  const { rows } = await query<
    MembershipRow & {
      full_name: string;
      email: string;
      student_id: string | null;
      department: string | null;
    }
  >(
    `SELECT m.*, u.full_name, u.email, u.student_id, u.department
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY m.requested_at DESC`,
    values
  );

  return rows.map((r) => ({
    ...mapMembership(r),
    user: {
      id: r.user_id,
      fullName: r.full_name,
      email: r.email,
      studentId: r.student_id,
      department: r.department,
    },
  }));
}

export async function applyForMembership(
  userId: string,
  clubId: string,
  motivation?: string,
  ipAddress?: string
) {
  const membership = await withTransaction(async (client) => {
    const clubRes = await client.query<{ id: string; is_active: boolean }>(
      `SELECT id, is_active FROM clubs WHERE id = $1`,
      [clubId]
    );
    const club = clubRes.rows[0];
    if (!club) {
      throw new NotFoundError('Club not found');
    }
    if (!club.is_active) {
      throw new BadRequestError('Cannot join an inactive club');
    }

    // Serialize per-student membership cap checks (BR-3)
    await client.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [userId]);

    const openRes = await client.query<{ id: string; status: MembershipStatus }>(
      `SELECT id, status
       FROM memberships
       WHERE user_id = $1 AND club_id = $2 AND status IN ('pending', 'active')
       LIMIT 1`,
      [userId, clubId]
    );
    if (openRes.rows.length > 0) {
      const existing = openRes.rows[0];
      throw new ConflictError(
        existing.status === 'active'
          ? 'You are already an active member of this club'
          : 'You already have a pending membership request for this club'
      );
    }

    const activeCountRes = await client.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM memberships
       WHERE user_id = $1 AND status = 'active'`,
      [userId]
    );
    const activeCount = Number(activeCountRes.rows[0]?.count ?? 0);
    if (activeCount >= env.maxActiveClubs) {
      throw new ConflictError(
        `Limit Reached: You cannot join more than ${env.maxActiveClubs} active clubs simultaneously`
      );
    }

    const { rows } = await client.query<MembershipRow>(
      `INSERT INTO memberships (user_id, club_id, club_role, status, motivation)
       VALUES ($1, $2, 'member', 'pending', $3)
       RETURNING *`,
      [userId, clubId, motivation?.trim() ?? null]
    );
    return mapMembership(rows[0]);
  });

  await recordAuditLog({
    actorId: userId,
    action: 'MEMBERSHIP_REQUESTED',
    entityType: 'membership',
    entityId: membership.id,
    metadata: { clubId },
    ipAddress,
  });

  return membership;
}

export async function reviewMembership(
  clubId: string,
  membershipId: string,
  input: { decision: 'approve' | 'reject'; rejectionReason?: string },
  actorId: string,
  ipAddress?: string
) {
  const updated = await withTransaction(async (client) => {
    const existingRes = await client.query<MembershipRow>(
      `SELECT * FROM memberships WHERE id = $1 AND club_id = $2 FOR UPDATE`,
      [membershipId, clubId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotFoundError('Membership request not found');
    }
    if (existing.status !== 'pending') {
      throw new BadRequestError(`Membership request has already been ${existing.status}`);
    }

    if (input.decision === 'approve') {
      // Serialize concurrent approvals for the same student across different clubs (BR-3)
      await client.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [existing.user_id]);

      const activeCountRes = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
         FROM memberships
         WHERE user_id = $1 AND status = 'active'`,
        [existing.user_id]
      );
      const activeCount = Number(activeCountRes.rows[0]?.count ?? 0);
      if (activeCount >= env.maxActiveClubs) {
        throw new ConflictError(
          `Student has already reached the maximum of ${env.maxActiveClubs} active clubs`
        );
      }

      const { rows } = await client.query<MembershipRow>(
        `UPDATE memberships
         SET status = 'active',
             reviewed_by = $1,
             reviewed_at = NOW(),
             joined_at = NOW(),
             rejection_reason = NULL
         WHERE id = $2
         RETURNING *`,
        [actorId, membershipId]
      );
      return mapMembership(rows[0]);
    }

    const { rows } = await client.query<MembershipRow>(
      `UPDATE memberships
       SET status = 'rejected',
           reviewed_by = $1,
           reviewed_at = NOW(),
           rejection_reason = $2
       WHERE id = $3
       RETURNING *`,
      [actorId, input.rejectionReason?.trim() ?? null, membershipId]
    );
    return mapMembership(rows[0]);
  });

  await recordAuditLog({
    actorId,
    action: input.decision === 'approve' ? 'MEMBERSHIP_APPROVED' : 'MEMBERSHIP_REJECTED',
    entityType: 'membership',
    entityId: updated.id,
    metadata: { clubId, applicantId: updated.userId, rejectionReason: updated.rejectionReason },
    ipAddress,
  });

  return updated;
}

export async function updateMembershipRole(
  clubId: string,
  membershipId: string,
  clubRole: ClubRole,
  actorId: string,
  ipAddress?: string
) {
  const { rows: existingRows } = await query<MembershipRow>(
    `SELECT * FROM memberships WHERE id = $1 AND club_id = $2`,
    [membershipId, clubId]
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError('Membership not found');
  }
  if (existing.status !== 'active') {
    throw new BadRequestError('Only active club members can hold leadership positions (BR-6)');
  }

  const { rows } = await query<MembershipRow>(
    `UPDATE memberships SET club_role = $1 WHERE id = $2 RETURNING *`,
    [clubRole, membershipId]
  );

  await recordAuditLog({
    actorId,
    action: 'MEMBERSHIP_ROLE_UPDATED',
    entityType: 'membership',
    entityId: membershipId,
    metadata: { clubId, userId: existing.user_id, clubRole },
    ipAddress,
  });

  return mapMembership(rows[0]);
}

export async function leaveClub(clubId: string, userId: string, ipAddress?: string) {
  const { rows } = await query<MembershipRow>(
    `UPDATE memberships
     SET status = 'inactive',
         club_role = 'member',
         deactivated_at = NOW()
     WHERE club_id = $1 AND user_id = $2 AND status = 'active'
     RETURNING *`,
    [clubId, userId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('No active membership found for this club');
  }

  const updated = mapMembership(rows[0]);

  await recordAuditLog({
    actorId: userId,
    action: 'MEMBERSHIP_LEFT',
    entityType: 'membership',
    entityId: updated.id,
    metadata: { clubId },
    ipAddress,
  });

  return updated;
}
