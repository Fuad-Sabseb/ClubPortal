import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  optionalAuth,
  requireAuth,
  requireClubLeader,
  requireRole,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as clubsService from '../services/clubs.service.js';

const listClubsQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  activeOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v !== 'false'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

const clubIdParamsSchema = z.object({
  id: z.string().uuid('Invalid club ID'),
});

const createClubSchema = z.object({
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().max(150).optional(),
  description: z.string().trim().min(10),
  mission: z.string().trim().optional(),
  categoryId: z.coerce.number().int().positive(),
  logoUrl: z.string().trim().optional(),
  advisorUserIds: z.array(z.string().uuid()).min(1, 'At least one Faculty Advisor is required'),
});

const updateClubSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().min(10).optional(),
  mission: z.string().trim().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  logoUrl: z.string().trim().optional(),
  complianceStatus: z.enum(['compliant', 'pending_review', 'overdue']).optional(),
  isActive: z.boolean().optional(),
});

const setAdvisorsSchema = z.object({
  advisorUserIds: z.array(z.string().uuid()).min(1, 'At least one Faculty Advisor is required'),
});

export const clubsRouter = Router();

clubsRouter.get(
  '/',
  validate({ query: listClubsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { search, category, activeOnly, page, limit } = req.query as unknown as z.infer<
        typeof listClubsQuerySchema
      >;
      const result = await clubsService.listClubs({
        search,
        category,
        activeOnly,
        page,
        limit,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

clubsRouter.get(
  '/:idOrSlug',
  optionalAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await clubsService.getClubDetail(req.params.idOrSlug, req.user?.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

clubsRouter.post(
  '/',
  requireAuth,
  requireRole('student_union_admin'),
  validate({ body: createClubSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const club = await clubsService.createClub(req.body, req.user!.id, req.ip);
      res.status(201).json({ club });
    } catch (err) {
      next(err);
    }
  }
);

clubsRouter.patch(
  '/:id',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: updateClubSchema }),
  requireClubLeader('id'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const club = await clubsService.updateClub(
        req.params.id,
        req.body,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ club });
    } catch (err) {
      next(err);
    }
  }
);

clubsRouter.put(
  '/:id/advisors',
  requireAuth,
  requireRole('student_union_admin'),
  validate({ params: clubIdParamsSchema, body: setAdvisorsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const advisors = await clubsService.setClubAdvisors(
        req.params.id,
        req.body.advisorUserIds,
        req.user!.id,
        req.ip
      );
      res.status(200).json({ advisors });
    } catch (err) {
      next(err);
    }
  }
);
