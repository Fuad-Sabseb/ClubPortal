import { query, withTransaction } from '../config/db.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

export interface ClubAdvisorSummary {
  id: string;
  fullName: string;
  email: string;
  department: string | null;
}

export interface ClubItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  mission: string | null;
  logoUrl: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categorySlug: string | null;
  isUmbrella: boolean;
  isActive: boolean;
  complianceStatus: 'compliant' | 'pending_review' | 'overdue';
  lastSemesterUpdatedAt: string | null;
  memberCount: number;
  advisors: ClubAdvisorSummary[];
  createdAt: string;
  updatedAt: string;
}

interface ClubRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  mission: string | null;
  logo_url: string | null;
  category_id: number | null;
  category_name: string | null;
  category_slug: string | null;
  is_umbrella: boolean;
  is_active: boolean;
  compliance_status: 'compliant' | 'pending_review' | 'overdue';
  last_semester_updated_at: string | null;
  member_count: string | number;
  created_at: string;
  updated_at: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapClubRow(row: ClubRow, advisors: ClubAdvisorSummary[]): ClubItem {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    mission: row.mission,
    logoUrl: row.logo_url,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    isUmbrella: row.is_umbrella,
    isActive: row.is_active,
    complianceStatus: row.compliance_status,
    lastSemesterUpdatedAt: row.last_semester_updated_at,
    memberCount: Number(row.member_count ?? 0),
    advisors,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function fetchAdvisorsByClubIds(clubIds: string[]) {
  const map = new Map<string, ClubAdvisorSummary[]>();
  if (clubIds.length === 0) return map;

  const { rows } = await query<{
    club_id: string;
    id: string;
    full_name: string;
    email: string;
    department: string | null;
  }>(
    `SELECT ca.club_id, u.id, u.full_name, u.email, u.department
     FROM club_advisors ca
     JOIN users u ON u.id = ca.advisor_user_id
     WHERE ca.club_id = ANY($1::uuid[])
     ORDER BY u.full_name ASC`,
    [clubIds]
  );

  for (const row of rows) {
    const list = map.get(row.club_id) ?? [];
    list.push({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      department: row.department,
    });
    map.set(row.club_id, list);
  }

  return map;
}

export async function listClubs(params: {
  search?: string;
  category?: string;
  activeOnly: boolean;
  page: number;
  limit: number;
}) {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (params.activeOnly) {
    conditions.push(`c.is_active = TRUE`);
  }

  if (params.search && params.search.trim().length > 0) {
    values.push(`%${params.search.trim()}%`);
    const idx = values.length;
    conditions.push(
      `(c.name ILIKE $${idx} OR c.description ILIKE $${idx} OR COALESCE(c.mission, '') ILIKE $${idx})`
    );
  }

  if (params.category && params.category.trim().length > 0) {
    const tokens = params.category
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (tokens.length > 0) {
      if (tokens.every((t) => /^\d+$/.test(t))) {
        values.push(tokens.map((t) => Number.parseInt(t, 10)));
        conditions.push(`c.category_id = ANY($${values.length}::int[])`);
      } else {
        values.push(tokens);
        conditions.push(`cat.slug = ANY($${values.length}::text[])`);
      }
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (params.page - 1) * params.limit;

  const countRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM clubs c
     LEFT JOIN categories cat ON cat.id = c.category_id
     ${whereClause}`,
    values
  );
  const total = Number.parseInt(countRes.rows[0]?.count ?? '0', 10);

  const dataValues = [...values, params.limit, offset];
  const { rows } = await query<ClubRow>(
    `SELECT c.id, c.name, c.slug, c.description, c.mission, c.logo_url,
            c.category_id, cat.name AS category_name, cat.slug AS category_slug,
            c.is_umbrella, c.is_active, c.compliance_status, c.last_semester_updated_at,
            c.created_at, c.updated_at,
            COUNT(m.id) FILTER (WHERE m.status = 'active')::int AS member_count
     FROM clubs c
     LEFT JOIN categories cat ON cat.id = c.category_id
     LEFT JOIN memberships m ON m.club_id = c.id
     ${whereClause}
     GROUP BY c.id, cat.name, cat.slug
     ORDER BY c.is_umbrella DESC, c.name ASC
     LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
    dataValues
  );

  const advisorMap = await fetchAdvisorsByClubIds(rows.map((r) => r.id));

  return {
    data: rows.map((row) => mapClubRow(row, advisorMap.get(row.id) ?? [])),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
    },
  };
}

export async function getClubDetail(idOrSlug: string, currentUserId?: string) {
  const isUuid = UUID_REGEX.test(idOrSlug);
  const { rows } = await query<ClubRow>(
    `SELECT c.id, c.name, c.slug, c.description, c.mission, c.logo_url,
            c.category_id, cat.name AS category_name, cat.slug AS category_slug,
            c.is_umbrella, c.is_active, c.compliance_status, c.last_semester_updated_at,
            c.created_at, c.updated_at,
            COUNT(m.id) FILTER (WHERE m.status = 'active')::int AS member_count
     FROM clubs c
     LEFT JOIN categories cat ON cat.id = c.category_id
     LEFT JOIN memberships m ON m.club_id = c.id
     WHERE ${isUuid ? 'c.id = $1' : 'c.slug = $1'}
     GROUP BY c.id, cat.name, cat.slug
     LIMIT 1`,
    [idOrSlug]
  );

  const row = rows[0];
  if (!row) {
    throw new NotFoundError('Club not found');
  }

  const advisorMap = await fetchAdvisorsByClubIds([row.id]);
  const advisors = advisorMap.get(row.id) ?? [];

  let myMembership: {
    id: string;
    clubRole: string;
    status: string;
    requestedAt: string;
    joinedAt: string | null;
  } | null = null;

  if (currentUserId) {
    const memRes = await query<{
      id: string;
      club_role: string;
      status: string;
      requested_at: string;
      joined_at: string | null;
    }>(
      `SELECT id, club_role, status, requested_at, joined_at
       FROM memberships
       WHERE club_id = $1 AND user_id = $2
       ORDER BY requested_at DESC
       LIMIT 1`,
      [row.id, currentUserId]
    );
    if (memRes.rows[0]) {
      const m = memRes.rows[0];
      myMembership = {
        id: m.id,
        clubRole: m.club_role,
        status: m.status,
        requestedAt: m.requested_at,
        joinedAt: m.joined_at,
      };
    }
  }

  return {
    club: mapClubRow(row, advisors),
    advisors,
    memberCount: Number(row.member_count ?? 0),
    myMembership,
  };
}

async function assertValidAdvisors(advisorUserIds: string[]) {
  const uniqueIds = [...new Set(advisorUserIds)];
  if (uniqueIds.length === 0) {
    throw new BadRequestError('Every club must have at least one assigned Faculty Advisor (BR-2)');
  }

  const { rows } = await query<{ id: string }>(
    `SELECT id
     FROM users
     WHERE id = ANY($1::uuid[])
       AND role = 'faculty_advisor'
       AND is_active = TRUE`,
    [uniqueIds]
  );

  if (rows.length !== uniqueIds.length) {
    throw new BadRequestError(
      'All assigned advisors must be active users with the faculty_advisor role'
    );
  }

  return uniqueIds;
}

export async function createClub(
  input: {
    name: string;
    slug?: string;
    description: string;
    mission?: string;
    categoryId: number;
    logoUrl?: string;
    advisorUserIds: string[];
  },
  actorId: string,
  ipAddress?: string
) {
  const uniqueAdvisors = await assertValidAdvisors(input.advisorUserIds);
  const slug = input.slug?.trim() ? slugify(input.slug) : slugify(input.name);
  if (!slug) {
    throw new BadRequestError('Invalid club name or slug');
  }

  const dupCheck = await query<{ id: string }>(
    `SELECT id FROM clubs WHERE LOWER(name) = LOWER($1) OR slug = $2 LIMIT 1`,
    [input.name.trim(), slug]
  );
  if (dupCheck.rows.length > 0) {
    throw new ConflictError('A club with this name or slug already exists');
  }

  const catCheck = await query<{ id: number }>(`SELECT id FROM categories WHERE id = $1`, [
    input.categoryId,
  ]);
  if (catCheck.rows.length === 0) {
    throw new BadRequestError('Invalid categoryId');
  }

  const created = await withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO clubs (name, slug, description, mission, category_id, logo_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        input.name.trim(),
        slug,
        input.description.trim(),
        input.mission?.trim() ?? null,
        input.categoryId,
        input.logoUrl?.trim() ?? null,
      ]
    );
    const clubId = rows[0].id;

    for (const advisorId of uniqueAdvisors) {
      await client.query(
        `INSERT INTO club_advisors (club_id, advisor_user_id) VALUES ($1, $2)`,
        [clubId, advisorId]
      );
    }

    return clubId;
  });

  await recordAuditLog({
    actorId,
    action: 'CLUB_CREATED',
    entityType: 'club',
    entityId: created,
    metadata: { name: input.name.trim(), slug, advisorUserIds: uniqueAdvisors },
    ipAddress,
  });

  const detail = await getClubDetail(created);
  return detail.club;
}

export async function updateClub(
  clubId: string,
  input: {
    name?: string;
    description?: string;
    mission?: string;
    categoryId?: number;
    logoUrl?: string;
    complianceStatus?: 'compliant' | 'pending_review' | 'overdue';
    isActive?: boolean;
  },
  actor: { id: string; role: string },
  ipAddress?: string
) {
  if (
    actor.role !== 'student_union_admin' &&
    (input.complianceStatus !== undefined || input.isActive !== undefined)
  ) {
    throw new ForbiddenError(
      'Only Student Union Admins can update club compliance status or active state'
    );
  }

  const { rows } = await query<{ id: string }>(
    `UPDATE clubs
     SET name = COALESCE($1, name),
         description = COALESCE($2, description),
         mission = COALESCE($3, mission),
         category_id = COALESCE($4, category_id),
         logo_url = COALESCE($5, logo_url),
         compliance_status = COALESCE($6, compliance_status),
         is_active = COALESCE($7, is_active),
         updated_at = NOW()
     WHERE id = $8
     RETURNING id`,
    [
      input.name?.trim() ?? null,
      input.description?.trim() ?? null,
      input.mission?.trim() ?? null,
      input.categoryId ?? null,
      input.logoUrl?.trim() ?? null,
      input.complianceStatus ?? null,
      input.isActive ?? null,
      clubId,
    ]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  await recordAuditLog({
    actorId: actor.id,
    action: 'CLUB_UPDATED',
    entityType: 'club',
    entityId: clubId,
    metadata: input,
    ipAddress,
  });

  const detail = await getClubDetail(clubId);
  return detail.club;
}

export async function setClubAdvisors(
  clubId: string,
  advisorUserIds: string[],
  actorId: string,
  ipAddress?: string
) {
  const clubExists = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubExists.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  const uniqueAdvisors = await assertValidAdvisors(advisorUserIds);

  await withTransaction(async (client) => {
    await client.query(`DELETE FROM club_advisors WHERE club_id = $1`, [clubId]);
    for (const advisorId of uniqueAdvisors) {
      await client.query(
        `INSERT INTO club_advisors (club_id, advisor_user_id) VALUES ($1, $2)`,
        [clubId, advisorId]
      );
    }
  });

  await recordAuditLog({
    actorId,
    action: 'CLUB_ADVISORS_UPDATED',
    entityType: 'club',
    entityId: clubId,
    metadata: { advisorUserIds: uniqueAdvisors },
    ipAddress,
  });

  const advisorMap = await fetchAdvisorsByClubIds([clubId]);
  return advisorMap.get(clubId) ?? [];
}
