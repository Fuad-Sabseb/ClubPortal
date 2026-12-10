import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireClubLeader,
  requireClubLeaderOrAdvisor,
  requireClubPresident,
  requireRole,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as membershipsService from '../services/memberships.service.js';

const statusEnum = z.enum(['pending', 'active', 'rejected', 'inactive']);
const clubRoleEnum = z.enum(['member', 'president', 'vice_president', 'secretary', 'treasurer']);

const myMembershipsQuerySchema = z.object({
  status: statusEnum.optional(),
});

const clubIdParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
});

const membershipParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
  membershipId: z.string().uuid('Invalid membership ID'),
});

const clubMembershipsQuerySchema = z.object({
  status: statusEnum.optional(),
  role: clubRoleEnum.optional(),
  search: z.string().trim().optional(),
});

const applySchema = z.object({
  motivation: z.string().trim().max(1000).optional(),
});

const reviewSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  rejectionReason: z.string().trim().max(500).optional(),
});

const updateRoleSchema = z.object({
  clubRole: clubRoleEnum,
});

export const membershipsRouter = Router();
export const clubMembershipsRouter = Router({ mergeParams: true });

membershipsRouter.get(
  '/my',
  requireAuth,
  validate({ query: myMembershipsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status } = req.query as z.infer<typeof myMembershipsQuerySchema>;
      const result = await membershipsService.getMyMemberships(req.user!.id, status);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

clubMembershipsRouter.get(
  '/',
  requireAuth,
  validate({ params: clubIdParamsSchema, query: clubMembershipsQuerySchema }),
  requireClubLeaderOrAdvisor('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status, role, search } = req.query as z.infer<typeof clubMembershipsQuerySchema>;
      const memberships = await membershipsService.listClubMemberships(req.params.clubId, {
        status,
        role,
        search,
      });
      res.status(200).json({ memberships });
    } catch (err) {
      next(err);
    }
  }
);

clubMembershipsRouter.post(
  '/',
  requireAuth,
  requireRole('student'),
  validate({ params: clubIdParamsSchema, body: applySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const membership = await membershipsService.applyForMembership(
        req.user!.id,
        req.params.clubId,
        req.body.motivation,
        req.ip
      );
      res.status(201).json({ membership });
    } catch (err) {
      next(err);
    }
  }
);

clubMembershipsRouter.patch(
  '/:membershipId/review',
  requireAuth,
  validate({ params: membershipParamsSchema, body: reviewSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const membership = await membershipsService.reviewMembership(
        req.params.clubId,
        req.params.membershipId,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(200).json({ membership });
    } catch (err) {
      next(err);
    }
  }
);

clubMembershipsRouter.patch(
  '/:membershipId/role',
  requireAuth,
  validate({ params: membershipParamsSchema, body: updateRoleSchema }),
  requireClubPresident('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const membership = await membershipsService.updateMembershipRole(
        req.params.clubId,
        req.params.membershipId,
        req.body.clubRole,
        req.user!.id,
        req.ip
      );
      res.status(200).json({ membership });
    } catch (err) {
      next(err);
    }
  }
);

clubMembershipsRouter.post(
  '/leave',
  requireAuth,
  validate({ params: clubIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const membership = await membershipsService.leaveClub(
        req.params.clubId,
        req.user!.id,
        req.ip
      );
      res.status(200).json({ membership });
    } catch (err) {
      next(err);
    }
  }
);
