import { query, withTransaction } from '../config/db.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

export type EventStatus =
  | 'draft'
  | 'pending_advisor'
  | 'pending_union'
  | 'approved'
  | 'rejected'
  | 'cancelled';

interface EventRow {
  id: string;
  club_id: string;
  club_name?: string;
  club_slug?: string;
  created_by: string;
  title: string;
  description: string;
  location: string;
  start_time: string;
  end_time: string;
  banner_url: string | null;
  is_major: boolean;
  capacity: number | null;
  status: EventStatus;
  advisor_reviewed_by: string | null;
  advisor_reviewed_at: string | null;
  union_reviewed_by: string | null;
  union_reviewed_at: string | null;
  review_notes: string | null;
  rsvp_count?: string | number;
  created_at: string;
  updated_at: string;
}

function mapEvent(row: EventRow) {
  return {
    id: row.id,
    clubId: row.club_id,
    clubName: row.club_name ?? null,
    clubSlug: row.club_slug ?? null,
    createdBy: row.created_by,
    title: row.title,
    description: row.description,
    location: row.location,
    startTime: row.start_time,
    endTime: row.end_time,
    bannerUrl: row.banner_url,
    isMajor: row.is_major,
    capacity: row.capacity,
    status: row.status,
    advisorReviewedBy: row.advisor_reviewed_by,
    advisorReviewedAt: row.advisor_reviewed_at,
    unionReviewedBy: row.union_reviewed_by,
    unionReviewedAt: row.union_reviewed_at,
    reviewNotes: row.review_notes,
    rsvpCount: Number(row.rsvp_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function isClubLeaderOrAdmin(user: { id: string; role: GlobalRole }, clubId: string) {
  if (user.role === 'student_union_admin') return true;
  const { rows } = await query<{ id: string }>(
    `SELECT id
     FROM memberships
     WHERE user_id = $1
       AND club_id = $2
       AND status = 'active'
       AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
     LIMIT 1`,
    [user.id, clubId]
  );
  return rows.length > 0;
}

async function isAssignedAdvisor(userId: string, clubId: string) {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2 LIMIT 1`,
    [clubId, userId]
  );
  return rows.length > 0;
}

export async function listEvents(
  params: {
    clubId?: string;
    status?: EventStatus;
    from?: string;
    to?: string;
    isMajor?: boolean;
    search?: string;
    page: number;
    limit: number;
  },
  actor?: { id: string; role: GlobalRole }
) {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (params.clubId) {
    values.push(params.clubId);
    conditions.push(`e.club_id = $${values.length}`);
  }
  if (params.from) {
    values.push(params.from);
    conditions.push(`e.start_time >= $${values.length}`);
  }
  if (params.to) {
    values.push(params.to);
    conditions.push(`e.end_time <= $${values.length}`);
  }
  if (params.isMajor !== undefined) {
    values.push(params.isMajor);
    conditions.push(`e.is_major = $${values.length}`);
  }
  if (params.search && params.search.trim()) {
    values.push(`%${params.search.trim()}%`);
    const idx = values.length;
    conditions.push(`(e.title ILIKE $${idx} OR e.description ILIKE $${idx} OR e.location ILIKE $${idx})`);
  }

  if (params.status) {
    values.push(params.status);
    conditions.push(`e.status = $${values.length}`);
  }

  // Visibility scoping for non-approved events
  if (!actor) {
    conditions.push(`e.status = 'approved'`);
  } else if (actor.role !== 'student_union_admin') {
    values.push(actor.id);
    const uidIdx = values.length;
    conditions.push(`(
      e.status = 'approved'
      OR EXISTS (
        SELECT 1 FROM memberships m
        WHERE m.club_id = e.club_id AND m.user_id = $${uidIdx}
          AND m.status = 'active'
          AND m.club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
      )
      OR EXISTS (
        SELECT 1 FROM club_advisors ca
        WHERE ca.club_id = e.club_id AND ca.advisor_user_id = $${uidIdx}
      )
    )`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (params.page - 1) * params.limit;

  const countRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM events e ${whereClause}`,
    values
  );
  const total = Number.parseInt(countRes.rows[0]?.count ?? '0', 10);

  const dataValues = [...values, params.limit, offset];
  const { rows } = await query<EventRow>(
    `SELECT e.*, c.name AS club_name, c.slug AS club_slug,
            COUNT(er.id) FILTER (WHERE er.rsvp_status = 'registered')::int AS rsvp_count
     FROM events e
     JOIN clubs c ON c.id = e.club_id
     LEFT JOIN event_registrations er ON er.event_id = e.id
     ${whereClause}
     GROUP BY e.id, c.name, c.slug
     ORDER BY e.start_time ASC
     LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
    dataValues
  );

  return {
    data: rows.map(mapEvent),
    pagination: { page: params.page, limit: params.limit, total },
  };
}

export async function getEventDetail(eventId: string, actor?: { id: string; role: GlobalRole }) {
  const { rows } = await query<EventRow>(
    `SELECT e.*, c.name AS club_name, c.slug AS club_slug,
            COUNT(er.id) FILTER (WHERE er.rsvp_status = 'registered')::int AS rsvp_count
     FROM events e
     JOIN clubs c ON c.id = e.club_id
     LEFT JOIN event_registrations er ON er.event_id = e.id
     WHERE e.id = $1
     GROUP BY e.id, c.name, c.slug`,
    [eventId]
  );

  const row = rows[0];
  if (!row) {
    throw new NotFoundError('Event not found');
  }

  if (row.status !== 'approved') {
    if (!actor) {
      throw new ForbiddenError('This event is not yet published');
    }
    const leaderOrAdmin = await isClubLeaderOrAdmin(actor, row.club_id);
    const advisor = actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, row.club_id));
    if (!leaderOrAdmin && !advisor) {
      throw new ForbiddenError('You do not have permission to view this event');
    }
  }

  let myRsvp: { rsvpStatus: string; attended: boolean; registeredAt: string } | null = null;
  if (actor) {
    const rsvpRes = await query<{ rsvp_status: string; attended: boolean; registered_at: string }>(
      `SELECT rsvp_status, attended, registered_at
       FROM event_registrations
       WHERE event_id = $1 AND user_id = $2`,
      [eventId, actor.id]
    );
    if (rsvpRes.rows[0]) {
      myRsvp = {
        rsvpStatus: rsvpRes.rows[0].rsvp_status,
        attended: rsvpRes.rows[0].attended,
        registeredAt: rsvpRes.rows[0].registered_at,
      };
    }
  }

  return {
    event: mapEvent(row),
    rsvpCount: Number(row.rsvp_count ?? 0),
    myRsvp,
  };
}

export async function createEvent(
  clubId: string,
  input: {
    title: string;
    description: string;
    location: string;
    startTime: string;
    endTime: string;
    isMajor: boolean;
    capacity?: number | null;
    bannerUrl?: string;
    submit?: boolean;
  },
  actorId: string,
  ipAddress?: string
) {
  if (new Date(input.endTime) <= new Date(input.startTime)) {
    throw new BadRequestError('End time must be after start time');
  }

  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  const initialStatus: EventStatus = input.submit ? 'pending_advisor' : 'draft';

  const { rows } = await query<EventRow>(
    `INSERT INTO events (
       club_id, created_by, title, description, location,
       start_time, end_time, banner_url, is_major, capacity, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      clubId,
      actorId,
      input.title.trim(),
      input.description.trim(),
      input.location.trim(),
      input.startTime,
      input.endTime,
      input.bannerUrl?.trim() ?? null,
      input.isMajor,
      input.capacity ?? null,
      initialStatus,
    ]
  );

  await recordAuditLog({
    actorId,
    action: 'EVENT_CREATED',
    entityType: 'event',
    entityId: rows[0].id,
    metadata: { clubId, isMajor: input.isMajor, status: initialStatus },
    ipAddress,
  });

  return mapEvent(rows[0]);
}

export async function updateEvent(
  eventId: string,
  input: {
    title?: string;
    description?: string;
    location?: string;
    startTime?: string;
    endTime?: string;
    isMajor?: boolean;
    capacity?: number | null;
    bannerUrl?: string | null;
  },
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const existingRes = await query<EventRow>(`SELECT * FROM events WHERE id = $1`, [eventId]);
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new NotFoundError('Event not found');
  }

  if (!(await isClubLeaderOrAdmin(actor, existing.club_id))) {
    throw new ForbiddenError('Only club leaders or Student Union Admins can edit this event');
  }

  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw new BadRequestError('Only draft or rejected events can be edited');
  }

  const nextStart = input.startTime ?? existing.start_time;
  const nextEnd = input.endTime ?? existing.end_time;
  if (new Date(nextEnd) <= new Date(nextStart)) {
    throw new BadRequestError('End time must be after start time');
  }

  const { rows } = await query<EventRow>(
    `UPDATE events
     SET title = COALESCE($1, title),
         description = COALESCE($2, description),
         location = COALESCE($3, location),
         start_time = COALESCE($4, start_time),
         end_time = COALESCE($5, end_time),
         is_major = COALESCE($6, is_major),
         capacity = CASE WHEN $7::boolean THEN $8 ELSE capacity END,
         banner_url = COALESCE($9, banner_url),
         updated_at = NOW()
     WHERE id = $10
     RETURNING *`,
    [
      input.title?.trim() ?? null,
      input.description?.trim() ?? null,
      input.location?.trim() ?? null,
      input.startTime ?? null,
      input.endTime ?? null,
      input.isMajor ?? null,
      input.capacity !== undefined,
      input.capacity ?? null,
      input.bannerUrl ?? null,
      eventId,
    ]
  );

  await recordAuditLog({
    actorId: actor.id,
    action: 'EVENT_UPDATED',
    entityType: 'event',
    entityId: eventId,
    metadata: input,
    ipAddress,
  });

  return mapEvent(rows[0]);
}

export async function submitEvent(
  eventId: string,
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const existingRes = await query<EventRow>(`SELECT * FROM events WHERE id = $1`, [eventId]);
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new NotFoundError('Event not found');
  }

  if (!(await isClubLeaderOrAdmin(actor, existing.club_id))) {
    throw new ForbiddenError('Only club leaders or Student Union Admins can submit this event');
  }

  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw new BadRequestError('Only draft or rejected events can be submitted for approval');
  }

  const { rows } = await query<EventRow>(
    `UPDATE events
     SET status = 'pending_advisor',
         review_notes = NULL,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [eventId]
  );

  await recordAuditLog({
    actorId: actor.id,
    action: 'EVENT_SUBMITTED',
    entityType: 'event',
    entityId: eventId,
    ipAddress,
  });

  return mapEvent(rows[0]);
}

export async function reviewEvent(
  eventId: string,
  input: { decision: 'approve' | 'reject'; reviewNotes?: string },
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const existingRes = await query<EventRow>(`SELECT * FROM events WHERE id = $1`, [eventId]);
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new NotFoundError('Event not found');
  }

  let nextStatus: EventStatus;
  let updateSql: string;
  let params: unknown[];

  if (existing.status === 'pending_advisor') {
    const isAdmin = actor.role === 'student_union_admin';
    const isAdvisor =
      actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, existing.club_id));
    if (!isAdmin && !isAdvisor) {
      throw new ForbiddenError('Assigned Faculty Advisor or Student Union Admin required');
    }

    nextStatus =
      input.decision === 'reject'
        ? 'rejected'
        : existing.is_major
          ? 'pending_union'
          : 'approved';

    updateSql = `UPDATE events
                 SET status = $1,
                     advisor_reviewed_by = $2,
                     advisor_reviewed_at = NOW(),
                     review_notes = $3,
                     updated_at = NOW()
                 WHERE id = $4
                 RETURNING *`;
    params = [nextStatus, actor.id, input.reviewNotes?.trim() ?? null, eventId];
  } else if (existing.status === 'pending_union') {
    if (actor.role !== 'student_union_admin') {
      throw new ForbiddenError('Student Union Admin approval is required for major events (BR-5)');
    }

    nextStatus = input.decision === 'approve' ? 'approved' : 'rejected';
    updateSql = `UPDATE events
                 SET status = $1,
                     union_reviewed_by = $2,
                     union_reviewed_at = NOW(),
                     review_notes = $3,
                     updated_at = NOW()
                 WHERE id = $4
                 RETURNING *`;
    params = [nextStatus, actor.id, input.reviewNotes?.trim() ?? null, eventId];
  } else {
    throw new BadRequestError(`Event with status '${existing.status}' is not awaiting review`);
  }

  const { rows } = await query<EventRow>(updateSql, params);

  await recordAuditLog({
    actorId: actor.id,
    action: 'EVENT_REVIEWED',
    entityType: 'event',
    entityId: eventId,
    metadata: { decision: input.decision, nextStatus, reviewNotes: input.reviewNotes },
    ipAddress,
  });

  return mapEvent(rows[0]);
}

export async function rsvpEvent(
  eventId: string,
  userId: string,
  rsvpStatus: 'registered' | 'cancelled'
) {
  return withTransaction(async (client) => {
    const evRes = await client.query<EventRow>(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const ev = evRes.rows[0];
    if (!ev) {
      throw new NotFoundError('Event not found');
    }
    if (ev.status !== 'approved') {
      throw new BadRequestError('RSVP is only open for approved events');
    }

    if (rsvpStatus === 'registered' && ev.capacity !== null) {
      const countRes = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
         FROM event_registrations
         WHERE event_id = $1 AND rsvp_status = 'registered' AND user_id <> $2`,
        [eventId, userId]
      );
      if (Number(countRes.rows[0]?.count ?? 0) >= ev.capacity) {
        throw new ConflictError('Event has reached maximum capacity');
      }
    }

    const { rows } = await client.query<{
      id: string;
      event_id: string;
      user_id: string;
      rsvp_status: string;
      attended: boolean;
      checked_in_at: string | null;
      registered_at: string;
    }>(
      `INSERT INTO event_registrations (event_id, user_id, rsvp_status)
       VALUES ($1, $2, $3)
       ON CONFLICT (event_id, user_id) DO UPDATE
         SET rsvp_status = EXCLUDED.rsvp_status
       RETURNING *`,
      [eventId, userId, rsvpStatus]
    );

    const r = rows[0];
    return {
      id: r.id,
      eventId: r.event_id,
      userId: r.user_id,
      rsvpStatus: r.rsvp_status,
      attended: r.attended,
      checkedInAt: r.checked_in_at,
      registeredAt: r.registered_at,
    };
  });
}

export async function getEventAttendance(
  eventId: string,
  actor: { id: string; role: GlobalRole }
) {
  const evRes = await query<EventRow>(`SELECT * FROM events WHERE id = $1`, [eventId]);
  const ev = evRes.rows[0];
  if (!ev) {
    throw new NotFoundError('Event not found');
  }

  const leaderOrAdmin = await isClubLeaderOrAdmin(actor, ev.club_id);
  const advisor =
    actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, ev.club_id));
  if (!leaderOrAdmin && !advisor) {
    throw new ForbiddenError('Club leader, assigned advisor, or admin access required');
  }

  const { rows } = await query<{
    id: string;
    event_id: string;
    user_id: string;
    rsvp_status: string;
    attended: boolean;
    checked_in_at: string | null;
    registered_at: string;
    full_name: string;
    email: string;
    student_id: string | null;
  }>(
    `SELECT er.*, u.full_name, u.email, u.student_id
     FROM event_registrations er
     JOIN users u ON u.id = er.user_id
     WHERE er.event_id = $1
     ORDER BY er.registered_at ASC`,
    [eventId]
  );

  return rows.map((r) => ({
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    rsvpStatus: r.rsvp_status,
    attended: r.attended,
    checkedInAt: r.checked_in_at,
    registeredAt: r.registered_at,
    user: {
      fullName: r.full_name,
      email: r.email,
      studentId: r.student_id,
    },
  }));
}

export async function markEventAttendance(
  eventId: string,
  targetUserId: string,
  attended: boolean,
  actor: { id: string; role: GlobalRole }
) {
  const evRes = await query<EventRow>(`SELECT * FROM events WHERE id = $1`, [eventId]);
  const ev = evRes.rows[0];
  if (!ev) {
    throw new NotFoundError('Event not found');
  }

  if (!(await isClubLeaderOrAdmin(actor, ev.club_id))) {
    throw new ForbiddenError('Only club leaders or Student Union Admins can mark attendance');
  }

  const { rows } = await query<{
    id: string;
    event_id: string;
    user_id: string;
    rsvp_status: string;
    attended: boolean;
    checked_in_at: string | null;
    registered_at: string;
  }>(
    `UPDATE event_registrations
     SET attended = $1,
         checked_in_at = CASE WHEN $1 THEN NOW() ELSE NULL END
     WHERE event_id = $2 AND user_id = $3 AND rsvp_status = 'registered'
     RETURNING *`,
    [attended, eventId, targetUserId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Registered attendee not found for this event');
  }

  const r = rows[0];
  return {
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    rsvpStatus: r.rsvp_status,
    attended: r.attended,
    checkedInAt: r.checked_in_at,
    registeredAt: r.registered_at,
  };
}
