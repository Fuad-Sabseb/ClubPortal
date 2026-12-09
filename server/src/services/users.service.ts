import { query } from '../config/db.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import type { PublicUser } from './auth.service.js';

interface UserRow {
  id: string;
  student_id: string | null;
  username: string | null;
  full_name: string;
  email: string;
  role: GlobalRole;
  department: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
}

function mapUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    studentId: row.student_id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    department: row.department,
    phone: row.phone,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export async function listUsers(params: {
  role?: GlobalRole;
  search?: string;
  page: number;
  limit: number;
}) {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (params.role) {
    values.push(params.role);
    conditions.push(`role = $${values.length}`);
  }

  if (params.search && params.search.trim().length > 0) {
    values.push(`%${params.search.trim()}%`);
    const idx = values.length;
    conditions.push(
      `(full_name ILIKE $${idx} OR email ILIKE $${idx} OR username ILIKE $${idx} OR student_id ILIKE $${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (params.page - 1) * params.limit;

  const countResult = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM users ${whereClause}`,
    values
  );
  const total = Number.parseInt(countResult.rows[0]?.count ?? '0', 10);

  const dataValues = [...values, params.limit, offset];
  const { rows } = await query<UserRow>(
    `SELECT id, student_id, username, full_name, email, role, department, phone, is_active, created_at
     FROM users
     ${whereClause}
     ORDER BY created_at DESC
     LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
    dataValues
  );

  return {
    data: rows.map(mapUser),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
    },
  };
}

export async function updateUserRole(
  targetUserId: string,
  input: { role: GlobalRole; isActive?: boolean },
  actorId: string,
  ipAddress?: string
) {
  if (targetUserId === actorId && input.isActive === false) {
    throw new BadRequestError('You cannot deactivate your own account');
  }

  const { rows } = await query<UserRow>(
    `UPDATE users
     SET role = $1,
         is_active = COALESCE($2, is_active),
         updated_at = NOW()
     WHERE id = $3
     RETURNING id, student_id, username, full_name, email, role, department, phone, is_active, created_at`,
    [input.role, input.isActive ?? null, targetUserId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('User not found');
  }

  await recordAuditLog({
    actorId,
    action: 'USER_ROLE_UPDATED',
    entityType: 'user',
    entityId: targetUserId,
    metadata: { role: input.role, isActive: rows[0].is_active },
    ipAddress,
  });

  return mapUser(rows[0]);
}
