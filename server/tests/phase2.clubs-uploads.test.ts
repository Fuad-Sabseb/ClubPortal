import fs from 'node:fs';
import path from 'node:path';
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

interface MockClub {
  id: string;
  name: string;
  slug: string;
  description: string;
  mission: string | null;
  logo_url: string | null;
  category_id: number;
  is_umbrella: boolean;
  is_active: boolean;
  compliance_status: 'compliant' | 'pending_review' | 'overdue';
  last_semester_updated_at: string | null;
  created_at: string;
  updated_at: string;
}

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ADVISOR_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_ID = '33333333-3333-4333-8333-333333333333';
const CLUB_ID = '44444444-4444-4444-8444-444444444444';

const state = {
  categories: [
    { id: 1, name: 'Science & Technology', slug: 'science-technology' },
    { id: 2, name: 'Sports', slug: 'sports' },
  ],
  users: [] as MockUser[],
  clubs: [] as MockClub[],
  clubAdvisors: [] as Array<{ club_id: string; advisor_user_id: string }>,
  memberships: [] as Array<{
    id: string;
    user_id: string;
    club_id: string;
    club_role: string;
    status: string;
    requested_at: string;
    joined_at: string | null;
  }>,
};

function signAccessToken(user: MockUser) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    env.jwtAccessSecret
  );
}

function runMockQuery(sql: string, params: unknown[] = []) {
  const normalized = sql.replace(/\s+/g, ' ').trim();

  if (normalized.startsWith('SELECT id, email, role, username, student_id, full_name, is_active FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const u = state.users.find((usr) => usr.id === id);
    return { rows: u ? [u] : [] };
  }

  if (normalized.startsWith('SELECT id, name, slug FROM categories ORDER BY name ASC')) {
    return { rows: [...state.categories].sort((a, b) => a.name.localeCompare(b.name)) };
  }

  if (normalized.startsWith('SELECT id FROM categories WHERE id = $1')) {
    const [id] = params as [number];
    return { rows: state.categories.filter((c) => c.id === id) };
  }

  if (normalized.includes('FROM users WHERE id = ANY($1::uuid[]) AND role = \'faculty_advisor\'')) {
    const [ids] = params as [string[]];
    return {
      rows: state.users
        .filter((u) => ids.includes(u.id) && u.role === 'faculty_advisor' && u.is_active)
        .map((u) => ({ id: u.id })),
    };
  }

  if (normalized.startsWith('SELECT id FROM clubs WHERE LOWER(name) = LOWER($1) OR slug = $2')) {
    const [name, slug] = params as [string, string];
    return {
      rows: state.clubs
        .filter((c) => c.name.toLowerCase() === name.toLowerCase() || c.slug === slug)
        .map((c) => ({ id: c.id })),
    };
  }

  if (normalized.startsWith('INSERT INTO clubs')) {
    const [name, slug, description, mission, category_id, logo_url] = params as [
      string,
      string,
      string,
      string | null,
      number,
      string | null,
    ];
    const club: MockClub = {
      id: `55555555-5555-4555-8555-${String(state.clubs.length + 1).padStart(12, '0')}`,
      name,
      slug,
      description,
      mission,
      logo_url,
      category_id,
      is_umbrella: false,
      is_active: true,
      compliance_status: 'compliant',
      last_semester_updated_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    state.clubs.push(club);
    return { rows: [{ id: club.id }] };
  }

  if (normalized.startsWith('DELETE FROM club_advisors WHERE club_id = $1')) {
    const [clubId] = params as [string];
    state.clubAdvisors = state.clubAdvisors.filter((a) => a.club_id !== clubId);
    return { rows: [] };
  }

  if (normalized.startsWith('INSERT INTO club_advisors')) {
    const [club_id, advisor_user_id] = params as [string, string];
    state.clubAdvisors.push({ club_id, advisor_user_id });
    return { rows: [] };
  }

  if (normalized.includes('FROM clubs c LEFT JOIN categories cat') && normalized.startsWith('SELECT COUNT(*)::text AS count')) {
    let list = [...state.clubs];
    if (normalized.includes('c.is_active = TRUE')) {
      list = list.filter((c) => c.is_active);
    }
    if (normalized.includes('cat.slug = ANY')) {
      const slugs = params.find((p) => Array.isArray(p)) as string[] | undefined;
      if (slugs) {
        list = list.filter((c) => {
          const cat = state.categories.find((ct) => ct.id === c.category_id);
          return cat && slugs.includes(cat.slug);
        });
      }
    }
    return { rows: [{ count: String(list.length) }] };
  }

  if (normalized.includes('FROM clubs c LEFT JOIN categories cat') && normalized.includes('GROUP BY c.id')) {
    let list = [...state.clubs];
    if (normalized.includes('WHERE c.id = $1') || normalized.includes('WHERE c.slug = $1')) {
      const [idOrSlug] = params as [string];
      list = list.filter((c) => c.id === idOrSlug || c.slug === idOrSlug);
    } else {
      if (normalized.includes('c.is_active = TRUE')) {
        list = list.filter((c) => c.is_active);
      }
      if (normalized.includes('cat.slug = ANY')) {
        const slugs = params.find((p) => Array.isArray(p)) as string[] | undefined;
        if (slugs) {
          list = list.filter((c) => {
            const cat = state.categories.find((ct) => ct.id === c.category_id);
            return cat && slugs.includes(cat.slug);
          });
        }
      }
    }

    return {
      rows: list.map((c) => {
        const cat = state.categories.find((ct) => ct.id === c.category_id);
        const memberCount = state.memberships.filter(
          (m) => m.club_id === c.id && m.status === 'active'
        ).length;
        return {
          ...c,
          category_name: cat?.name ?? null,
          category_slug: cat?.slug ?? null,
          member_count: memberCount,
        };
      }),
    };
  }

  if (normalized.includes('FROM club_advisors ca JOIN users u')) {
    const [clubIds] = params as [string[]];
    const rows = state.clubAdvisors
      .filter((ca) => clubIds.includes(ca.club_id))
      .map((ca) => {
        const u = state.users.find((usr) => usr.id === ca.advisor_user_id)!;
        return {
          club_id: ca.club_id,
          id: u.id,
          full_name: u.full_name,
          email: u.email,
          department: u.department,
        };
      });
    return { rows };
  }

  if (normalized.includes('FROM memberships WHERE club_id = $1 AND user_id = $2')) {
    const [clubId, userId] = params as [string, string];
    return {
      rows: state.memberships.filter((m) => m.club_id === clubId && m.user_id === userId),
    };
  }

  if (normalized.includes('FROM memberships WHERE user_id = $1 AND club_id = $2')) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) =>
          m.user_id === userId &&
          m.club_id === clubId &&
          m.status === 'active' &&
          ['president', 'vice_president', 'secretary', 'treasurer'].includes(m.club_role)
      ),
    };
  }

  if (normalized.startsWith('SELECT id FROM clubs WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.clubs.filter((c) => c.id === id).map((c) => ({ id: c.id })) };
  }

  if (normalized.startsWith('UPDATE clubs SET')) {
    const [name, description, mission, categoryId, logoUrl, complianceStatus, isActive, clubId] =
      params as [
        string | null,
        string | null,
        string | null,
        number | null,
        string | null,
        MockClub['compliance_status'] | null,
        boolean | null,
        string,
      ];
    const club = state.clubs.find((c) => c.id === clubId);
    if (!club) return { rows: [] };
    if (name !== null) club.name = name;
    if (description !== null) club.description = description;
    if (mission !== null) club.mission = mission;
    if (categoryId !== null) club.category_id = categoryId;
    if (logoUrl !== null) club.logo_url = logoUrl;
    if (complianceStatus !== null) club.compliance_status = complianceStatus;
    if (isActive !== null) club.is_active = isActive;
    return { rows: [{ id: club.id }] };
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

describe('Phase 2: Categories, Clubs, Advisors & Uploads', () => {
  const app = createApp();

  beforeEach(() => {
    state.users = [
      {
        id: ADMIN_ID,
        email: 'admin@ju.edu.et',
        role: 'student_union_admin',
        username: 'jusu_admin',
        student_id: null,
        full_name: 'JUSU Admin',
        department: 'JUSU',
        is_active: true,
      },
      {
        id: ADVISOR_ID,
        email: 'kuma@ju.edu.et',
        role: 'faculty_advisor',
        username: 'advisor_kuma',
        student_id: null,
        full_name: 'Mr. Kuma L.',
        department: 'Software Engineering',
        is_active: true,
      },
      {
        id: STUDENT_ID,
        email: 'fuad@ju.edu.et',
        role: 'student',
        username: 'fuad_s',
        student_id: 'RU0908/17',
        full_name: 'Fuad Sabseb',
        department: 'Software Engineering',
        is_active: true,
      },
    ];

    state.clubs = [
      {
        id: CLUB_ID,
        name: 'Science and Technology Club',
        slug: 'science-and-technology-club',
        description: 'Coding bootcamps, hackathons, and robotics.',
        mission: 'Accelerate innovation at JiT.',
        logo_url: null,
        category_id: 1,
        is_umbrella: false,
        is_active: true,
        compliance_status: 'compliant',
        last_semester_updated_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    state.clubAdvisors = [{ club_id: CLUB_ID, advisor_user_id: ADVISOR_ID }];
    state.memberships = [
      {
        id: 'mem-1',
        user_id: STUDENT_ID,
        club_id: CLUB_ID,
        club_role: 'president',
        status: 'active',
        requested_at: new Date().toISOString(),
        joined_at: new Date().toISOString(),
      },
    ];
  });

  it('lists public categories and filters clubs by category slug', async () => {
    const catRes = await request(app).get('/api/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.categories).toHaveLength(2);

    const clubsRes = await request(app).get('/api/clubs?category=science-technology');
    expect(clubsRes.status).toBe(200);
    expect(clubsRes.body.data).toHaveLength(1);
    expect(clubsRes.body.data[0].advisors).toHaveLength(1);
    expect(clubsRes.body.data[0].memberCount).toBe(1);

    const emptyRes = await request(app).get('/api/clubs?category=sports');
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data).toHaveLength(0);
  });

  it('returns club detail with optional myMembership when authenticated', async () => {
    const anonRes = await request(app).get('/api/clubs/science-and-technology-club');
    expect(anonRes.status).toBe(200);
    expect(anonRes.body.myMembership).toBeNull();

    const studentToken = signAccessToken(state.users[2]);
    const authRes = await request(app)
      .get('/api/clubs/science-and-technology-club')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(authRes.status).toBe(200);
    expect(authRes.body.myMembership.clubRole).toBe('president');
  });

  it('enforces RBAC and BR-2 (>=1 Faculty Advisor) on club creation', async () => {
    const studentToken = signAccessToken(state.users[2]);
    const adminToken = signAccessToken(state.users[0]);

    const forbidden = await request(app)
      .post('/api/clubs')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Robotics Club',
        description: 'Student robotics society at JiT.',
        categoryId: 1,
        advisorUserIds: [ADVISOR_ID],
      });
    expect(forbidden.status).toBe(403);

    const noAdvisor = await request(app)
      .post('/api/clubs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Robotics Club',
        description: 'Student robotics society at JiT.',
        categoryId: 1,
        advisorUserIds: [],
      });
    expect(noAdvisor.status).toBe(400);

    const nonAdvisorUser = await request(app)
      .post('/api/clubs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Robotics Club',
        description: 'Student robotics society at JiT.',
        categoryId: 1,
        advisorUserIds: [STUDENT_ID],
      });
    expect(nonAdvisorUser.status).toBe(400);

    const created = await request(app)
      .post('/api/clubs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Robotics Club',
        description: 'Student robotics society at JiT.',
        categoryId: 1,
        advisorUserIds: [ADVISOR_ID],
      });
    expect(created.status).toBe(201);
    expect(created.body.club.slug).toBe('robotics-club');
    expect(created.body.club.advisors).toHaveLength(1);
  });

  it('restricts complianceStatus updates to Student Union Admins while allowing leaders to edit info', async () => {
    const leaderToken = signAccessToken(state.users[2]);
    const adminToken = signAccessToken(state.users[0]);

    const leaderForbidden = await request(app)
      .patch(`/api/clubs/${CLUB_ID}`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ complianceStatus: 'overdue' });
    expect(leaderForbidden.status).toBe(403);

    const leaderOk = await request(app)
      .patch(`/api/clubs/${CLUB_ID}`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ mission: 'Updated innovation mission.' });
    expect(leaderOk.status).toBe(200);
    expect(leaderOk.body.club.mission).toBe('Updated innovation mission.');

    const adminOk = await request(app)
      .patch(`/api/clubs/${CLUB_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ complianceStatus: 'pending_review' });
    expect(adminOk.status).toBe(200);
    expect(adminOk.body.club.complianceStatus).toBe('pending_review');
  });

  it('handles authenticated image uploads and rejects unsupported MIME types', async () => {
    const studentToken = signAccessToken(state.users[2]);

    const unauth = await request(app).post('/api/uploads');
    expect(unauth.status).toBe(401);

    const badType = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('folder', 'logos')
      .attach('file', Buffer.from('hello'), { filename: 'test.txt', contentType: 'text/plain' });
    expect(badType.status).toBe(400);

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const okUpload = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('folder', 'logos')
      .attach('file', pngHeader, { filename: 'logo.png', contentType: 'image/png' });
    expect(okUpload.status).toBe(201);
    expect(okUpload.body.url).toMatch(/^\/uploads\/logos\/.+\.png$/);

    // Clean up uploaded test file
    const savedPath = path.resolve(env.uploadDir, 'logos', okUpload.body.filename);
    if (fs.existsSync(savedPath)) {
      fs.unlinkSync(savedPath);
    }
  });
});
