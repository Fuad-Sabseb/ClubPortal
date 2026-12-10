import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export type GlobalRole = 'student' | 'faculty_advisor' | 'student_union_admin';
export type ClubRole = 'member' | 'president' | 'vice_president' | 'secretary' | 'treasurer';

export interface AuthUser {
  id: string;
  email: string;
  role: GlobalRole;
  username: string | null;
  studentId: string | null;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtAccessPayload {
  sub: string;
  email: string;
  role: GlobalRole;
  type: 'access';
}

/**
 * Verifies the Bearer JWT access token and attaches the active user to req.user.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = header.slice(7).trim();
    const decoded = jwt.verify(token, env.jwtAccessSecret) as JwtAccessPayload;
    if (decoded.type !== 'access' || !decoded.sub) {
      throw new UnauthorizedError('Invalid access token');
    }

    const { rows } = await query<{
      id: string;
      email: string;
      role: GlobalRole;
      username: string | null;
      student_id: string | null;
      full_name: string;
      is_active: boolean;
    }>(
      `SELECT id, email, role, username, student_id, full_name, is_active
       FROM users
       WHERE id = $1`,
      [decoded.sub]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      throw new UnauthorizedError('Account not found or deactivated');
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      username: user.username,
      studentId: user.student_id,
      fullName: user.full_name,
    };

    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

/**
 * Attaches req.user if a valid Bearer access token is provided; otherwise continues anonymously.
 */
export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next();
    return;
  }

  try {
    const token = header.slice(7).trim();
    const decoded = jwt.verify(token, env.jwtAccessSecret) as JwtAccessPayload;
    if (decoded.type === 'access' && decoded.sub) {
      const { rows } = await query<{
        id: string;
        email: string;
        role: GlobalRole;
        username: string | null;
        student_id: string | null;
        full_name: string;
        is_active: boolean;
      }>(
        `SELECT id, email, role, username, student_id, full_name, is_active
         FROM users
         WHERE id = $1`,
        [decoded.sub]
      );
      const user = rows[0];
      if (user && user.is_active) {
        req.user = {
          id: user.id,
          email: user.email,
          role: user.role,
          username: user.username,
          studentId: user.student_id,
          fullName: user.full_name,
        };
      }
    }
  } catch {
    // Ignore invalid/expired optional tokens on public endpoints
  }
  next();
}

/**
 * Restricts route access to users with one of the allowed global RBAC roles.
 */
export function requireRole(...allowedRoles: GlobalRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('You do not have permission to perform this action'));
      return;
    }
    next();
  };
}

/**
 * Allows Student Union Admins or active Club Leaders (non-member officeholders) of the target club.
 */
export function requireClubLeader(clubIdParam = 'clubId') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      if (req.user.role === 'student_union_admin') {
        next();
        return;
      }

      const clubId = req.params[clubIdParam];
      if (!clubId) {
        throw new ForbiddenError('Club context is required');
      }

      const { rows } = await query<{ club_role: ClubRole }>(
        `SELECT club_role
         FROM memberships
         WHERE user_id = $1
           AND club_id = $2
           AND status = 'active'
           AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
         LIMIT 1`,
        [req.user.id, clubId]
      );

      if (rows.length === 0) {
        throw new ForbiddenError('Club leader privileges required for this club');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Allows Student Union Admins or Faculty Advisors assigned to the target club.
 */
export function requireAssignedAdvisor(clubIdParam = 'clubId') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      if (req.user.role === 'student_union_admin') {
        next();
        return;
      }
      if (req.user.role !== 'faculty_advisor') {
        throw new ForbiddenError('Faculty advisor privileges required');
      }

      const clubId = req.params[clubIdParam];
      if (!clubId) {
        throw new ForbiddenError('Club context is required');
      }

      const { rows } = await query<{ id: string }>(
        `SELECT id
         FROM club_advisors
         WHERE club_id = $1 AND advisor_user_id = $2
         LIMIT 1`,
        [clubId, req.user.id]
      );

      if (rows.length === 0) {
        throw new ForbiddenError('You are not assigned as a Faculty Advisor for this club');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Allows Student Union Admins, active Club Leaders of the club, or assigned Faculty Advisors.
 */
export function requireClubLeaderOrAdvisor(clubIdParam = 'clubId') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      if (req.user.role === 'student_union_admin') {
        next();
        return;
      }

      const clubId = req.params[clubIdParam];
      if (!clubId) {
        throw new ForbiddenError('Club context is required');
      }

      if (req.user.role === 'faculty_advisor') {
        const { rows } = await query<{ id: string }>(
          `SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2 LIMIT 1`,
          [clubId, req.user.id]
        );
        if (rows.length > 0) {
          next();
          return;
        }
      }

      const { rows: leaderRows } = await query<{ club_role: ClubRole }>(
        `SELECT club_role
         FROM memberships
         WHERE user_id = $1
           AND club_id = $2
           AND status = 'active'
           AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
         LIMIT 1`,
        [req.user.id, clubId]
      );

      if (leaderRows.length === 0) {
        throw new ForbiddenError('Club leader or assigned advisor privileges required');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Allows Student Union Admins or the active Club President of the target club.
 */
export function requireClubPresident(clubIdParam = 'clubId') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      if (req.user.role === 'student_union_admin') {
        next();
        return;
      }

      const clubId = req.params[clubIdParam];
      if (!clubId) {
        throw new ForbiddenError('Club context is required');
      }

      const { rows } = await query<{ id: string }>(
        `SELECT id
         FROM memberships
         WHERE user_id = $1
           AND club_id = $2
           AND status = 'active'
           AND club_role = 'president'
         LIMIT 1`,
        [req.user.id, clubId]
      );

      if (rows.length === 0) {
        throw new ForbiddenError('Club President or Student Union Admin privileges required');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
