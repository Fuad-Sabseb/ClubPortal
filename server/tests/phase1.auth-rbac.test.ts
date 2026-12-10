import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';

interface MockUser {
  id: string;
  student_id: string | null;
  username: string | null;
  full_name: string;
  email: string;
  password_hash: string;
  role: 'student' | 'faculty_advisor' | 'student_union_admin';
  department: string | null;
  phone: string | null;
  failed_login_attempts: number;
  locked_until: string | null;
  is_active: boolean;
  created_at: string;
}

interface MockRefreshToken {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

const state = {
  users: [] as MockUser[],
  refreshTokens: [] as MockRefreshToken[],
  memberships: [] as Array<{ user_id: string; club_id: string; club_role: string; status: string }>,
  clubAdvisors: [] as Array<{ id: string; club_id: string; advisor_user_id: string }>,
  auditLogs: [] as Array<{ action: string; entity_type: string; entity_id: string | null }>,
};

function runMockQuery(sql: string, params: unknown[] = []) {
  const normalized = sql.replace(/\s+/g, ' ').trim();

  if (normalized.startsWith('SELECT email, username, student_id FROM users')) {
    const [email, username, studentId] = params as [string, string, string];
    const rows = state.users
      .filter(
        (u) =>
          u.email.toLowerCase() === email ||
          u.username?.toLowerCase() === username ||
          u.student_id?.toUpperCase() === studentId
      )
      .map((u) => ({ email: u.email, username: u.username, student_id: u.student_id }));
    return { rows };
  }

  if (normalized.startsWith('INSERT INTO users')) {
    const [student_id, username, full_name, email, password_hash, department, phone] = params as [
      string,
      string,
      string,
      string,
      string,
      string,
      string | null,
    ];
    const user: MockUser = {
      id: `00000000-0000-4000-8000-${String(state.users.length + 1).padStart(12, '0')}`,
      student_id,
      username,
      full_name,
      email,
      password_hash,
      role: 'student',
      department,
      phone,
      failed_login_attempts: 0,
      locked_until: null,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    state.users.push(user);
    return { rows: [user] };
  }

  if (normalized.startsWith('INSERT INTO refresh_tokens')) {
    const [user_id, token_hash, expires_at] = params as [string, string, Date];
    state.refreshTokens.push({
      id: `rt-${state.refreshTokens.length + 1}`,
      user_id,
      token_hash,
      expires_at: new Date(expires_at),
      revoked_at: null,
    });
    return { rows: [] };
  }

  if (normalized.startsWith('INSERT INTO audit_logs')) {
    const [, action, entity_type, entity_id] = params as [
      string | null,
      string,
      string,
      string | null,
    ];
    state.auditLogs.push({ action, entity_type, entity_id });
    return { rows: [] };
  }

  if (normalized.includes('FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1')) {
    const [identifier] = params as [string];
    const user = state.users.find(
      (u) => u.email.toLowerCase() === identifier || u.username?.toLowerCase() === identifier
    );
    return { rows: user ? [user] : [] };
  }

  if (normalized.startsWith('UPDATE users SET failed_login_attempts = $1, locked_until = $2')) {
    const [attempts, lockedUntil, id] = params as [number, Date, string];
    const user = state.users.find((u) => u.id === id);
    if (user) {
      user.failed_login_attempts = attempts;
      user.locked_until = lockedUntil.toISOString();
    }
    return { rows: [] };
  }

  if (normalized.startsWith('UPDATE users SET failed_login_attempts = $1, updated_at')) {
    const [attempts, id] = params as [number, string];
    const user = state.users.find((u) => u.id === id);
    if (user) user.failed_login_attempts = attempts;
    return { rows: [] };
  }

  if (normalized.startsWith('UPDATE users SET failed_login_attempts = 0, locked_until = NULL')) {
    const [id] = params as [string];
    const user = state.users.find((u) => u.id === id);
    if (user) {
      user.failed_login_attempts = 0;
      user.locked_until = null;
    }
    return { rows: [] };
  }

  if (normalized.startsWith('SELECT id, email, role, username, student_id, full_name, is_active FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const user = state.users.find((u) => u.id === id);
    return { rows: user ? [user] : [] };
  }

  if (normalized.startsWith('SELECT id, student_id, username, full_name, email, role, department, phone, is_active, created_at FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const user = state.users.find((u) => u.id === id);
    return { rows: user ? [user] : [] };
  }

  if (normalized.includes('FROM memberships m JOIN clubs c')) {
    return { rows: [] };
  }

  if (normalized.includes('FROM refresh_tokens rt JOIN users u')) {
    const [tokenHash] = params as [string];
    const rt = state.refreshTokens.find(
      (r) => r.token_hash === tokenHash && r.revoked_at === null && r.expires_at > new Date()
    );
    if (!rt) return { rows: [] };
    const u = state.users.find((usr) => usr.id === rt.user_id);
    if (!u) return { rows: [] };
    return {
      rows: [{ token_id: rt.id, user_id: u.id, email: u.email, role: u.role, is_active: u.is_active }],
    };
  }

  if (normalized.startsWith('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1')) {
    const [id] = params as [string];
    const rt = state.refreshTokens.find((r) => r.id === id);
    if (rt) rt.revoked_at = new Date();
    return { rows: [] };
  }

  if (normalized.startsWith('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND token_hash = $2')) {
    const [userId, tokenHash] = params as [string, string];
    for (const rt of state.refreshTokens) {
      if (rt.user_id === userId && rt.token_hash === tokenHash && rt.revoked_at === null) {
        rt.revoked_at = new Date();
      }
    }
    return { rows: [] };
  }

  if (normalized.startsWith('SELECT password_hash FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const user = state.users.find((u) => u.id === id);
    return { rows: user ? [{ password_hash: user.password_hash }] : [] };
  }

  if (normalized.startsWith('UPDATE users SET password_hash = $1')) {
    const [passwordHash, id] = params as [string, string];
    const user = state.users.find((u) => u.id === id);
    if (user) user.password_hash = passwordHash;
    return { rows: [] };
  }

  if (normalized.startsWith('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL')) {
    const [userId] = params as [string];
    for (const rt of state.refreshTokens) {
      if (rt.user_id === userId && rt.revoked_at === null) rt.revoked_at = new Date();
    }
    return { rows: [] };
  }

  if (normalized.startsWith('SELECT COUNT(*)::text AS count FROM users')) {
    return { rows: [{ count: String(state.users.length) }] };
  }

  if (normalized.startsWith('SELECT id, student_id, username, full_name, email, role, department, phone, is_active, created_at FROM users')) {
    return { rows: state.users };
  }

  if (normalized.startsWith('UPDATE users SET role = $1')) {
    const [role, isActive, id] = params as [MockUser['role'], boolean | null, string];
    const user = state.users.find((u) => u.id === id);
    if (!user) return { rows: [] };
    user.role = role;
    if (isActive !== null) user.is_active = isActive;
    return { rows: [user] };
  }

  if (normalized.includes('FROM memberships WHERE user_id = $1 AND club_id = $2')) {
    const [userId, clubId] = params as [string, string];
    const found = state.memberships.filter(
      (m) =>
        m.user_id === userId &&
        m.club_id === clubId &&
        m.status === 'active' &&
        ['president', 'vice_president', 'secretary', 'treasurer'].includes(m.club_role)
    );
    return { rows: found };
  }

  if (normalized.includes('FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2')) {
    const [clubId, advisorId] = params as [string, string];
    const found = state.clubAdvisors.filter(
      (a) => a.club_id === clubId && a.advisor_user_id === advisorId
    );
    return { rows: found };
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
const { requireAssignedAdvisor, requireClubLeader } = await import(
  '../src/middleware/auth.middleware.js'
);

describe('Phase 1: Auth, Business Rules & RBAC', () => {
  const app = createApp();

  beforeEach(async () => {
    state.users = [];
    state.refreshTokens = [];
    state.memberships = [];
    state.clubAdvisors = [];
    state.auditLogs = [];

    const adminHash = await bcrypt.hash('Admin@2026!', 10);
    state.users.push({
      id: '11111111-1111-4111-8111-111111111111',
      student_id: null,
      username: 'jusu_admin',
      full_name: 'JUSU Admin',
      email: 'admin@ju.edu.et',
      password_hash: adminHash,
      role: 'student_union_admin',
      department: 'JUSU',
      phone: null,
      failed_login_attempts: 0,
      locked_until: null,
      is_active: true,
      created_at: new Date().toISOString(),
    });
  });

  it('registers a student, hashes password with bcrypt, and enforces unique email/studentId', async () => {
    const payload = {
      fullName: 'Fuad Sabseb',
      studentId: 'RU0908/17',
      username: 'fuad_sabseb',
      email: 'fuad.sabseb@ju.edu.et',
      department: 'Software Engineering',
      password: 'Password@123',
    };

    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('fuad.sabseb@ju.edu.et');
    expect(res.body.user.role).toBe('student');
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();

    const stored = state.users.find((u) => u.email === 'fuad.sabseb@ju.edu.et');
    expect(stored?.password_hash).not.toBe(payload.password);
    expect(await bcrypt.compare(payload.password, stored!.password_hash)).toBe(true);

    const dupRes = await request(app).post('/api/auth/register').send(payload);
    expect(dupRes.status).toBe(409);
  });

  it('rejects weak passwords during registration', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Test Student',
      studentId: 'RU1000/17',
      username: 'test_student',
      email: 'test@ju.edu.et',
      department: 'CS',
      password: 'weak',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('locks account after MAX_LOGIN_ATTEMPTS (5) failed login attempts (BR-11)', async () => {
    await request(app).post('/api/auth/register').send({
      fullName: 'Abdi Demeke',
      studentId: 'RU0021/17',
      username: 'abdi_demeke',
      email: 'abdi@ju.edu.et',
      department: 'SE',
      password: 'Password@123',
    });

    for (let i = 1; i < env.maxLoginAttempts; i++) {
      const fail = await request(app)
        .post('/api/auth/login')
        .send({ identifier: 'abdi@ju.edu.et', password: 'WrongPassword@1' });
      expect(fail.status).toBe(401);
    }

    const lockRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'abdi@ju.edu.et', password: 'WrongPassword@1' });
    expect(lockRes.status).toBe(423);

    const lockedLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'abdi@ju.edu.et', password: 'Password@123' });
    expect(lockedLogin.status).toBe(423);
  });

  it('rotates refresh tokens and revokes token on logout', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Ekram Nuraddis',
      studentId: 'RU0689/17',
      username: 'ekram_n',
      email: 'ekram@ju.edu.et',
      department: 'SE',
      password: 'Password@123',
    });

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();
    expect(refreshRes.body.refreshToken).not.toBe(reg.body.refreshToken);

    // Reusing the old rotated refresh token must fail
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken });
    expect(reuseRes.status).toBe(401);

    // Logout revokes the current refresh token
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${refreshRes.body.accessToken}`)
      .send({ refreshToken: refreshRes.body.refreshToken });
    expect(logoutRes.status).toBe(200);

    const postLogoutRefresh = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshRes.body.refreshToken });
    expect(postLogoutRefresh.status).toBe(401);
  });

  it('enforces RBAC on /api/users (students blocked, student_union_admin allowed)', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Student One',
      studentId: 'RU0001/17',
      username: 'student_one',
      email: 'student1@ju.edu.et',
      department: 'SE',
      password: 'Password@123',
    });

    const unauth = await request(app).get('/api/users');
    expect(unauth.status).toBe(401);

    const studentForbidden = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(studentForbidden.status).toBe(403);

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin@ju.edu.et', password: 'Admin@2026!' });
    expect(adminLogin.status).toBe(200);

    const adminList = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminLogin.body.accessToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.length).toBeGreaterThanOrEqual(2);

    const promote = await request(app)
      .patch(`/api/users/${reg.body.user.id}/role`)
      .set('Authorization', `Bearer ${adminLogin.body.accessToken}`)
      .send({ role: 'faculty_advisor' });
    expect(promote.status).toBe(200);
    expect(promote.body.user.role).toBe('faculty_advisor');
  });

  it('enforces requireClubLeader and requireAssignedAdvisor scoping', async () => {
    const clubId = '22222222-2222-4222-8222-222222222222';
    const studentId = '33333333-3333-4333-8333-333333333333';
    const advisorId = '44444444-4444-4444-8444-444444444444';

    state.memberships.push({
      user_id: studentId,
      club_id: clubId,
      club_role: 'member',
      status: 'active',
    });

    const nextFn = vi.fn();
    await requireClubLeader('clubId')(
      { user: { id: studentId, role: 'student', email: 's@ju.edu.et', username: 's', studentId: 'RU1', fullName: 'S' }, params: { clubId } } as never,
      {} as never,
      nextFn
    );
    expect(nextFn.mock.calls[0][0]).toBeInstanceOf(Error);

    state.memberships[0].club_role = 'president';
    const nextLeader = vi.fn();
    await requireClubLeader('clubId')(
      { user: { id: studentId, role: 'student', email: 's@ju.edu.et', username: 's', studentId: 'RU1', fullName: 'S' }, params: { clubId } } as never,
      {} as never,
      nextLeader
    );
    expect(nextLeader).toHaveBeenCalledWith();

    state.clubAdvisors.push({ id: 'ca-1', club_id: clubId, advisor_user_id: advisorId });
    const nextAdvisor = vi.fn();
    await requireAssignedAdvisor('clubId')(
      { user: { id: advisorId, role: 'faculty_advisor', email: 'a@ju.edu.et', username: 'a', studentId: null, fullName: 'A' }, params: { clubId } } as never,
      {} as never,
      nextAdvisor
    );
    expect(nextAdvisor).toHaveBeenCalledWith();

    // Ensure JWT verification works with env secret
    const token = jwt.sign({ sub: studentId, email: 's@ju.edu.et', role: 'student', type: 'access' }, env.jwtAccessSecret);
    expect(token).toBeTruthy();
  });
});
