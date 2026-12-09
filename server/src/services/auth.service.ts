import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import {
  ConflictError,
  ForbiddenError,
  LockedError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

export interface PublicUser {
  id: string;
  studentId: string | null;
  username: string | null;
  fullName: string;
  email: string;
  role: GlobalRole;
  department: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
}

interface UserRow {
  id: string;
  student_id: string | null;
  username: string | null;
  full_name: string;
  email: string;
  password_hash: string;
  role: GlobalRole;
  department: string | null;
  phone: string | null;
  failed_login_attempts: number;
  locked_until: string | null;
  is_active: boolean;
  created_at: string;
}

function toPublicUser(row: Omit<UserRow, 'password_hash' | 'failed_login_attempts' | 'locked_until'>): PublicUser {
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

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseDurationMs(spec: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(spec.trim());
  if (!match) return fallbackMs;
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return amount * multipliers[unit];
}

function signTokens(user: { id: string; email: string; role: GlobalRole }) {
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  const refreshToken = jwt.sign(
    { sub: user.id, jti: crypto.randomUUID(), type: 'refresh' },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  const refreshExpiresAt = new Date(
    Date.now() + parseDurationMs(env.jwtRefreshExpiresIn, 7 * 86_400_000)
  );

  return { accessToken, refreshToken, refreshExpiresAt };
}

export async function registerStudent(
  input: {
    fullName: string;
    studentId: string;
    username: string;
    email: string;
    department: string;
    phone?: string;
    password: string;
  },
  ipAddress?: string
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedUsername = input.username.trim().toLowerCase();
  const normalizedStudentId = input.studentId.trim().toUpperCase();

  const existing = await query<{ email: string; username: string | null; student_id: string | null }>(
    `SELECT email, username, student_id
     FROM users
     WHERE LOWER(email) = $1 OR LOWER(username) = $2 OR UPPER(student_id) = $3`,
    [normalizedEmail, normalizedUsername, normalizedStudentId]
  );

  if (existing.rows.length > 0) {
    const dup = existing.rows[0];
    if (dup.email.toLowerCase() === normalizedEmail) {
      throw new ConflictError('Email is already registered');
    }
    if (dup.username?.toLowerCase() === normalizedUsername) {
      throw new ConflictError('Username is already taken');
    }
    throw new ConflictError('Student ID is already registered');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const createdUser = await withTransaction(async (client) => {
    const { rows } = await client.query<UserRow>(
      `INSERT INTO users (student_id, username, full_name, email, password_hash, role, department, phone)
       VALUES ($1, $2, $3, $4, $5, 'student', $6, $7)
       RETURNING id, student_id, username, full_name, email, role, department, phone, is_active, created_at`,
      [
        normalizedStudentId,
        normalizedUsername,
        input.fullName.trim(),
        normalizedEmail,
        passwordHash,
        input.department.trim(),
        input.phone?.trim() ?? null,
      ]
    );

    const user = rows[0];
    const tokens = signTokens({ id: user.id, email: user.email, role: user.role });

    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, hashToken(tokens.refreshToken), tokens.refreshExpiresAt]
    );

    return { user: toPublicUser(user), ...tokens };
  });

  await recordAuditLog({
    actorId: createdUser.user.id,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: createdUser.user.id,
    metadata: { email: createdUser.user.email, studentId: createdUser.user.studentId },
    ipAddress,
  });

  return {
    user: createdUser.user,
    accessToken: createdUser.accessToken,
    refreshToken: createdUser.refreshToken,
  };
}

export async function loginUser(
  input: { identifier: string; password: string },
  ipAddress?: string
) {
  const identifier = input.identifier.trim().toLowerCase();

  const { rows } = await query<UserRow>(
    `SELECT id, student_id, username, full_name, email, password_hash, role, department, phone,
            failed_login_attempts, locked_until, is_active, created_at
     FROM users
     WHERE LOWER(email) = $1 OR LOWER(username) = $1
     LIMIT 1`,
    [identifier]
  );

  const user = rows[0];
  if (!user) {
    throw new UnauthorizedError('Invalid credentials');
  }

  if (!user.is_active) {
    throw new ForbiddenError('Account has been deactivated');
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new LockedError('Account is temporarily locked due to multiple failed login attempts', {
      lockedUntil: user.locked_until,
    });
  }

  const passwordValid = await bcrypt.compare(input.password, user.password_hash);
  if (!passwordValid) {
    const nextAttempts = user.failed_login_attempts + 1;
    if (nextAttempts >= env.maxLoginAttempts) {
      const lockedUntil = new Date(Date.now() + env.lockoutMinutes * 60_000);
      await query(
        `UPDATE users
         SET failed_login_attempts = $1, locked_until = $2, updated_at = NOW()
         WHERE id = $3`,
        [nextAttempts, lockedUntil, user.id]
      );
      await recordAuditLog({
        actorId: user.id,
        action: 'ACCOUNT_LOCKED',
        entityType: 'user',
        entityId: user.id,
        metadata: { attempts: nextAttempts, lockedUntil: lockedUntil.toISOString() },
        ipAddress,
      });
      throw new LockedError('Account is temporarily locked due to multiple failed login attempts', {
        lockedUntil: lockedUntil.toISOString(),
      });
    }

    await query(
      `UPDATE users
       SET failed_login_attempts = $1, updated_at = NOW()
       WHERE id = $2`,
      [nextAttempts, user.id]
    );
    await recordAuditLog({
      actorId: user.id,
      action: 'LOGIN_FAILED',
      entityType: 'user',
      entityId: user.id,
      metadata: { attempts: nextAttempts },
      ipAddress,
    });
    throw new UnauthorizedError('Invalid credentials');
  }

  const tokens = signTokens({ id: user.id, email: user.email, role: user.role });

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE users
       SET failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
       WHERE id = $1`,
      [user.id]
    );
    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, hashToken(tokens.refreshToken), tokens.refreshExpiresAt]
    );
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user.id,
    ipAddress,
  });

  return {
    user: toPublicUser(user),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

export async function refreshAuthTokens(refreshToken: string) {
  let decoded: { sub?: string; type?: string };
  try {
    decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as { sub?: string; type?: string };
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  if (decoded.type !== 'refresh' || !decoded.sub) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  const tokenHash = hashToken(refreshToken);

  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      token_id: string;
      user_id: string;
      email: string;
      role: GlobalRole;
      is_active: boolean;
    }>(
      `SELECT rt.id AS token_id, u.id AS user_id, u.email, u.role, u.is_active
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = $1
         AND rt.revoked_at IS NULL
         AND rt.expires_at > NOW()
       FOR UPDATE`,
      [tokenHash]
    );

    const record = rows[0];
    if (!record || !record.is_active) {
      throw new UnauthorizedError('Refresh token is invalid or revoked');
    }

    await client.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`, [
      record.token_id,
    ]);

    const nextTokens = signTokens({
      id: record.user_id,
      email: record.email,
      role: record.role,
    });

    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [record.user_id, hashToken(nextTokens.refreshToken), nextTokens.refreshExpiresAt]
    );

    return {
      accessToken: nextTokens.accessToken,
      refreshToken: nextTokens.refreshToken,
    };
  });
}

export async function logoutUser(userId: string, refreshToken: string, ipAddress?: string) {
  await query(
    `UPDATE refresh_tokens
     SET revoked_at = NOW()
     WHERE user_id = $1 AND token_hash = $2 AND revoked_at IS NULL`,
    [userId, hashToken(refreshToken)]
  );

  await recordAuditLog({
    actorId: userId,
    action: 'USER_LOGOUT',
    entityType: 'user',
    entityId: userId,
    ipAddress,
  });
}

export async function getCurrentUserProfile(userId: string) {
  const { rows: userRows } = await query<UserRow>(
    `SELECT id, student_id, username, full_name, email, role, department, phone, is_active, created_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  if (userRows.length === 0) {
    throw new NotFoundError('User not found');
  }

  const { rows: memberships } = await query<{
    id: string;
    club_id: string;
    club_name: string;
    club_slug: string;
    club_logo_url: string | null;
    club_role: string;
    status: string;
    requested_at: string;
    joined_at: string | null;
  }>(
    `SELECT m.id, m.club_id, c.name AS club_name, c.slug AS club_slug, c.logo_url AS club_logo_url,
            m.club_role, m.status, m.requested_at, m.joined_at
     FROM memberships m
     JOIN clubs c ON c.id = m.club_id
     WHERE m.user_id = $1
     ORDER BY m.requested_at DESC`,
    [userId]
  );

  return {
    user: toPublicUser(userRows[0]),
    memberships: memberships.map((m) => ({
      id: m.id,
      clubId: m.club_id,
      clubName: m.club_name,
      clubSlug: m.club_slug,
      clubLogoUrl: m.club_logo_url,
      clubRole: m.club_role,
      status: m.status,
      requestedAt: m.requested_at,
      joinedAt: m.joined_at,
    })),
  };
}

export async function changeUserPassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
  ipAddress?: string
) {
  const { rows } = await query<{ password_hash: string }>(
    `SELECT password_hash FROM users WHERE id = $1`,
    [userId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('User not found');
  }

  const valid = await bcrypt.compare(input.currentPassword, rows[0].password_hash);
  if (!valid) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const nextHash = await bcrypt.hash(input.newPassword, 10);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [nextHash, userId]
    );
    await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
    );
  });

  await recordAuditLog({
    actorId: userId,
    action: 'PASSWORD_CHANGED',
    entityType: 'user',
    entityId: userId,
    ipAddress,
  });
}
