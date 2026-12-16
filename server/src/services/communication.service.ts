import { query } from '../config/db.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { createNotification, createNotificationsForUsers } from './notifications.service.js';

export type AnnouncementAudience = 'public' | 'members_only' | 'leaders_only';
export type TaskStatus = 'todo' | 'in_progress' | 'completed';

interface AnnouncementRow {
  id: string;
  club_id: string | null;
  club_name?: string | null;
  author_id: string;
  author_name?: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  created_at: string;
}

interface TaskRow {
  id: string;
  club_id: string;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  created_by: string;
  created_by_name?: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
}

function mapAnnouncement(row: AnnouncementRow) {
  return {
    id: row.id,
    clubId: row.club_id,
    clubName: row.club_name ?? null,
    authorId: row.author_id,
    authorName: row.author_name ?? null,
    title: row.title,
    body: row.body,
    audience: row.audience,
    createdAt: row.created_at,
  };
}

function mapTask(row: TaskRow) {
  return {
    id: row.id,
    clubId: row.club_id,
    assignedTo: row.assigned_to,
    assignedToName: row.assigned_to_name ?? null,
    createdBy: row.created_by,
    createdByName: row.created_by_name ?? null,
    title: row.title,
    description: row.description,
    status: row.status,
    dueDate: row.due_date,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

async function getMembershipRole(userId: string, clubId: string) {
  const { rows } = await query<{ club_role: string }>(
    `SELECT club_role FROM memberships WHERE user_id = $1 AND club_id = $2 AND status = 'active' LIMIT 1`,
    [userId, clubId]
  );
  return rows[0]?.club_role ?? null;
}

async function isAssignedAdvisor(userId: string, clubId: string) {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2 LIMIT 1`,
    [clubId, userId]
  );
  return rows.length > 0;
}

export async function listAnnouncements(
  params: { clubId?: string; page: number; limit: number },
  actor?: { id: string; role: GlobalRole }
) {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (params.clubId) {
    values.push(params.clubId);
    conditions.push(`a.club_id = $${values.length}`);
  }

  if (!actor) {
    conditions.push(`a.audience = 'public'`);
  } else if (actor.role !== 'student_union_admin') {
    values.push(actor.id);
    const uidIdx = values.length;
    conditions.push(`(
      a.audience = 'public'
      OR (a.audience = 'members_only' AND (
        a.club_id IS NULL
        OR EXISTS (SELECT 1 FROM memberships m WHERE m.club_id = a.club_id AND m.user_id = $${uidIdx} AND m.status = 'active')
        OR EXISTS (SELECT 1 FROM club_advisors ca WHERE ca.club_id = a.club_id AND ca.advisor_user_id = $${uidIdx})
      ))
      OR (a.audience = 'leaders_only' AND (
        EXISTS (
          SELECT 1 FROM memberships m
          WHERE m.club_id = a.club_id AND m.user_id = $${uidIdx}
            AND m.status = 'active'
            AND m.club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
        )
        OR EXISTS (SELECT 1 FROM club_advisors ca WHERE ca.club_id = a.club_id AND ca.advisor_user_id = $${uidIdx})
      ))
    )`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (params.page - 1) * params.limit;

  const countRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM announcements a ${whereClause}`,
    values
  );
  const total = Number.parseInt(countRes.rows[0]?.count ?? '0', 10);

  const dataValues = [...values, params.limit, offset];
  const { rows } = await query<AnnouncementRow>(
    `SELECT a.*, c.name AS club_name, u.full_name AS author_name
     FROM announcements a
     LEFT JOIN clubs c ON c.id = a.club_id
     JOIN users u ON u.id = a.author_id
     ${whereClause}
     ORDER BY a.created_at DESC
     LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
    dataValues
  );

  return {
    data: rows.map(mapAnnouncement),
    pagination: { page: params.page, limit: params.limit, total },
  };
}

export async function createAnnouncement(
  input: {
    clubId?: string | null;
    title: string;
    body: string;
    audience: AnnouncementAudience;
  },
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  if (!input.clubId) {
    if (actor.role !== 'student_union_admin') {
      throw new ForbiddenError('Only Student Union Admins can post global announcements');
    }
  } else {
    const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [
      input.clubId,
    ]);
    if (clubCheck.rows.length === 0) {
      throw new NotFoundError('Club not found');
    }

    if (actor.role !== 'student_union_admin') {
      const clubRole = await getMembershipRole(actor.id, input.clubId);
      if (!clubRole || clubRole === 'member') {
        throw new ForbiddenError('Club leader or Student Union Admin privileges required');
      }
    }
  }

  const { rows } = await query<AnnouncementRow>(
    `INSERT INTO announcements (club_id, author_id, title, body, audience)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [input.clubId ?? null, actor.id, input.title.trim(), input.body.trim(), input.audience]
  );

  const created = mapAnnouncement(rows[0]);

  if (input.clubId) {
    const roleFilter =
      input.audience === 'leaders_only'
        ? `AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')`
        : '';
    const { rows: recipients } = await query<{ user_id: string }>(
      `SELECT user_id FROM memberships WHERE club_id = $1 AND status = 'active' ${roleFilter}`,
      [input.clubId]
    );
    await createNotificationsForUsers(
      recipients.map((r) => r.user_id).filter((id) => id !== actor.id),
      {
        type: 'announcement',
        title: created.title,
        message: created.body.slice(0, 140),
        linkUrl: `/clubs/${input.clubId}`,
      }
    );
  }

  await recordAuditLog({
    actorId: actor.id,
    action: 'ANNOUNCEMENT_CREATED',
    entityType: 'announcement',
    entityId: created.id,
    metadata: { clubId: input.clubId ?? null, audience: input.audience },
    ipAddress,
  });

  return created;
}

export async function listClubTasks(
  clubId: string,
  status: TaskStatus | undefined,
  actor: { id: string; role: GlobalRole }
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  if (actor.role !== 'student_union_admin') {
    const advisor = actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, clubId));
    const clubRole = await getMembershipRole(actor.id, clubId);
    if (!advisor && !clubRole) {
      throw new ForbiddenError('Active club membership, assigned advisor, or admin required');
    }
  }

  const conditions = [`t.club_id = $1`];
  const values: unknown[] = [clubId];
  if (status) {
    values.push(status);
    conditions.push(`t.status = $${values.length}`);
  }

  const { rows } = await query<TaskRow>(
    `SELECT t.*, a.full_name AS assigned_to_name, c.full_name AS created_by_name
     FROM club_tasks t
     LEFT JOIN users a ON a.id = t.assigned_to
     JOIN users c ON c.id = t.created_by
     WHERE ${conditions.join(' AND ')}
     ORDER BY t.created_at DESC`,
    values
  );

  return rows.map(mapTask);
}

export async function createClubTask(
  clubId: string,
  input: {
    title: string;
    description?: string;
    assignedTo?: string;
    dueDate?: string;
  },
  actorId: string,
  ipAddress?: string
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  if (input.assignedTo) {
    const mem = await getMembershipRole(input.assignedTo, clubId);
    if (!mem) {
      throw new BadRequestError('Assignee must be an active member of this club');
    }
  }

  const { rows } = await query<TaskRow>(
    `INSERT INTO club_tasks (club_id, assigned_to, created_by, title, description, due_date)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      clubId,
      input.assignedTo ?? null,
      actorId,
      input.title.trim(),
      input.description?.trim() ?? null,
      input.dueDate ?? null,
    ]
  );

  const task = mapTask(rows[0]);

  if (input.assignedTo && input.assignedTo !== actorId) {
    await createNotification({
      userId: input.assignedTo,
      type: 'task_assigned',
      title: `New Club Task: ${task.title}`,
      message: task.description ?? 'You have been assigned a new task.',
      linkUrl: `/clubs/${clubId}`,
    });
  }

  await recordAuditLog({
    actorId,
    action: 'TASK_CREATED',
    entityType: 'club_task',
    entityId: task.id,
    metadata: { clubId, assignedTo: input.assignedTo ?? null },
    ipAddress,
  });

  return task;
}

export async function updateClubTask(
  clubId: string,
  taskId: string,
  input: {
    status?: TaskStatus;
    title?: string;
    description?: string;
    assignedTo?: string | null;
    dueDate?: string | null;
  },
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const { rows: existingRows } = await query<TaskRow>(
    `SELECT * FROM club_tasks WHERE id = $1 AND club_id = $2`,
    [taskId, clubId]
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError('Task not found');
  }

  const isAdmin = actor.role === 'student_union_admin';
  const clubRole = await getMembershipRole(actor.id, clubId);
  const isLeader = isAdmin || Boolean(clubRole && clubRole !== 'member');
  const isAssignee = existing.assigned_to === actor.id;

  if (!isLeader && !isAssignee) {
    throw new ForbiddenError('Only club leaders or the task assignee can update this task');
  }

  if (!isLeader && (input.title || input.description || input.assignedTo !== undefined || input.dueDate !== undefined)) {
    throw new ForbiddenError('Assignees may only update task status');
  }

  const nextStatus = input.status ?? existing.status;

  const { rows } = await query<TaskRow>(
    `UPDATE club_tasks
     SET status = $1,
         title = COALESCE($2, title),
         description = COALESCE($3, description),
         assigned_to = CASE WHEN $4::boolean THEN $5 ELSE assigned_to END,
         due_date = CASE WHEN $6::boolean THEN $7 ELSE due_date END,
         completed_at = CASE WHEN $1 = 'completed' THEN COALESCE(completed_at, NOW()) ELSE NULL END
     WHERE id = $8
     RETURNING *`,
    [
      nextStatus,
      input.title?.trim() ?? null,
      input.description?.trim() ?? null,
      input.assignedTo !== undefined,
      input.assignedTo ?? null,
      input.dueDate !== undefined,
      input.dueDate ?? null,
      taskId,
    ]
  );

  await recordAuditLog({
    actorId: actor.id,
    action: 'TASK_UPDATED',
    entityType: 'club_task',
    entityId: taskId,
    metadata: { clubId, status: nextStatus },
    ipAddress,
  });

  return mapTask(rows[0]);
}
